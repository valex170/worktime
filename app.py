from datetime import datetime, timezone
from typing import Optional

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, String, DateTime, ForeignKey, select
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, Session, sessionmaker, relationship

DATABASE_URL = "sqlite:///./worktime.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


class Employee(Base):
    __tablename__ = "employees"
    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    full_name: Mapped[str] = mapped_column(String(160), index=True)
    department: Mapped[str] = mapped_column(String(120), default="Не указан")
    position: Mapped[str] = mapped_column(String(120), default="Не указана")
    phone: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="active")
    events: Mapped[list["Attendance"]] = relationship(back_populates="employee", cascade="all, delete-orphan")


class Attendance(Base):
    __tablename__ = "attendance"
    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id"))
    event_type: Mapped[str] = mapped_column(String(20))
    occurred_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))
    source: Mapped[str] = mapped_column(String(40), default="manual")
    employee: Mapped[Employee] = relationship(back_populates="events")


Base.metadata.create_all(bind=engine)
app = FastAPI(title="WorkTime API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


class EmployeeCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    department: str = Field(default="Не указан", max_length=120)
    position: str = Field(default="Не указана", max_length=120)
    phone: Optional[str] = None


class AttendanceCreate(BaseModel):
    employee_id: int
    event_type: str = Field(pattern="^(check_in|check_out)$")
    source: str = "manual"


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "WorkTime API"}


@app.get("/api/employees")
def list_employees(db: Session = Depends(get_db)):
    rows = db.scalars(select(Employee).order_by(Employee.full_name)).all()
    return [
        {"id": e.id, "full_name": e.full_name, "department": e.department,
         "position": e.position, "phone": e.phone, "status": e.status}
        for e in rows
    ]


@app.post("/api/employees", status_code=201)
def create_employee(payload: EmployeeCreate, db: Session = Depends(get_db)):
    employee = Employee(**payload.model_dump())
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return {"id": employee.id, "full_name": employee.full_name,
            "department": employee.department, "position": employee.position,
            "phone": employee.phone, "status": employee.status}


@app.delete("/api/employees/{employee_id}", status_code=204)
def delete_employee(employee_id: int, db: Session = Depends(get_db)):
    employee = db.get(Employee, employee_id)
    if not employee:
        raise HTTPException(status_code=404, detail="Сотрудник не найден")
    db.delete(employee)
    db.commit()


@app.post("/api/attendance", status_code=201)
def create_attendance(payload: AttendanceCreate, db: Session = Depends(get_db)):
    employee = db.get(Employee, payload.employee_id)
    if not employee:
        raise HTTPException(status_code=404, detail="Сотрудник не найден")
    event = Attendance(employee_id=payload.employee_id, event_type=payload.event_type,
                       source=payload.source)
    db.add(event)
    db.commit()
    db.refresh(event)
    return {"id": event.id, "employee_id": event.employee_id,
            "event_type": event.event_type, "occurred_at": event.occurred_at,
            "source": event.source}


@app.get("/api/attendance")
def list_attendance(limit: int = 100, db: Session = Depends(get_db)):
    limit = max(1, min(limit, 500))
    rows = db.scalars(select(Attendance).order_by(Attendance.occurred_at.desc()).limit(limit)).all()
    return [
        {"id": a.id, "employee_id": a.employee_id,
         "employee_name": a.employee.full_name,
         "event_type": a.event_type, "occurred_at": a.occurred_at,
         "source": a.source}
        for a in rows
    ]
