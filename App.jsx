import { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard, Users, CalendarCheck, Clock3, FileBarChart2,
  ScanFace, Settings, Search, Plus, Trash2, LogIn, LogOut,
  Menu, Bell, ChevronDown, Building2, CircleAlert
} from "lucide-react";

const API = "http://127.0.0.1:8000/api";
const nav = [
  ["Обзор", LayoutDashboard], ["Сотрудники", Users], ["Посещаемость", CalendarCheck],
  ["Рабочее время", Clock3], ["Отчёты", FileBarChart2], ["Терминалы", ScanFace], ["Настройки", Settings]
];

function App() {
  const [page, setPage] = useState("Обзор");
  const [employees, setEmployees] = useState([]);
  const [events, setEvents] = useState([]);
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ full_name: "", department: "", position: "", phone: "" });

  async function load() {
    try {
      const [e, a] = await Promise.all([
        fetch(`${API}/employees`), fetch(`${API}/attendance?limit=100`)
      ]);
      if (!e.ok || !a.ok) throw new Error("Не удалось загрузить данные API");
      setEmployees(await e.json());
      setEvents(await a.json());
      setError("");
    } catch {
      setError("Нет соединения с сервером. Запустите backend по инструкции README.");
    }
  }
  useEffect(() => { load(); }, []);

  async function addEmployee(ev) {
    ev.preventDefault();
    try {
      const res = await fetch(`${API}/employees`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      if (!res.ok) throw new Error("Проверьте заполнение полей");
      setForm({ full_name: "", department: "", position: "", phone: "" });
      setModal(false); await load();
    } catch (e) { setError(e.message); }
  }

  async function removeEmployee(id) {
    if (!confirm("Удалить сотрудника и связанные с ним отметки?")) return;
    await fetch(`${API}/employees/${id}`, { method: "DELETE" });
    await load();
  }

  async function mark(id, event_type) {
    const res = await fetch(`${API}/attendance`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employee_id: id, event_type, source: "manual" })
    });
    if (!res.ok) setError("Не удалось сохранить отметку");
    await load();
  }

  const filtered = useMemo(() => employees.filter(e =>
    `${e.full_name} ${e.department} ${e.position}`.toLowerCase().includes(query.toLowerCase())
  ), [employees, query]);

  const today = new Date().toLocaleDateString("ru-RU");
  const todayEvents = events.filter(e => new Date(e.occurred_at).toLocaleDateString("ru-RU") === today);
  const present = new Set(todayEvents.filter(e => e.event_type === "check_in").map(e => e.employee_id)).size;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><ScanFace size={22}/></div><div><b>WorkTime</b><small>TIME MANAGEMENT</small></div></div>
      <div className="org"><Building2 size={16}/><span>Моя организация</span><ChevronDown size={15}/></div>
      <div className="nav-caption">РАБОЧЕЕ ПРОСТРАНСТВО</div>
      <nav>{nav.map(([label, Icon]) => <button key={label} className={`nav-item ${page === label ? "active" : ""}`} onClick={() => setPage(label)}><Icon size={18}/><span>{label}</span></button>)}</nav>
      <div className="sidebar-bottom"><div className="avatar">А</div><div><b>Администратор</b><small>Управление системой</small></div><Settings size={17}/></div>
    </aside>

    <main className="main">
      <header className="topbar"><button className="mobile-menu"><Menu/></button><div className="crumb">Рабочее пространство <span>/</span> {page}</div><div className="top-actions"><button className="icon-button"><Bell size={18}/></button><div className="user-chip"><div className="avatar small">А</div><span>Администратор</span><ChevronDown size={15}/></div></div></header>
      <section className="content">
        <div className="page-heading"><div><div className="eyebrow">ПАНЕЛЬ УПРАВЛЕНИЯ</div><h1>{page}</h1><p>Управление персоналом и рабочим временем</p></div>{page === "Сотрудники" && <button className="primary" onClick={() => setModal(true)}><Plus size={17}/> Добавить сотрудника</button>}</div>
        {error && <div className="alert"><CircleAlert size={18}/>{error}</div>}

        {page === "Обзор" && <>
          <div className="stats">
            <Stat icon={Users} label="Всего сотрудников" value={employees.length} note="В базе организации"/>
            <Stat icon={CalendarCheck} label="Отметки сегодня" value={todayEvents.length} note="События за текущий день"/>
            <Stat icon={Clock3} label="Зафиксировали приход" value={present} note="По событиям check-in"/>
            <Stat icon={CircleAlert} label="Требуют внимания" value="—" note="Расчёт появится после настройки графиков"/>
          </div>
          <div className="panel-grid">
            <section className="panel"><div className="panel-title"><div><h3>Последние отметки</h3><p>События терминалов и ручные отметки</p></div><button className="text-button" onClick={() => setPage("Посещаемость")}>Все события</button></div><Events events={events.slice(0,6)}/></section>
            <section className="panel"><div className="panel-title"><div><h3>Сотрудники</h3><p>Недавно добавленные</p></div><button className="text-button" onClick={() => setPage("Сотрудники")}>Открыть список</button></div>{employees.slice(0,5).map(e => <div className="person-row" key={e.id}><div className="person-avatar">{initials(e.full_name)}</div><div className="person-info"><b>{e.full_name}</b><small>{e.department}</small></div><span className="status">Активен</span></div>)}{!employees.length && <Empty text="Пока нет сотрудников"/>}</section>
          </div>
        </>}

        {page === "Сотрудники" && <section className="panel"><div className="toolbar"><div className="search"><Search size={17}/><input placeholder="Поиск по имени, отделу или должности" value={query} onChange={e => setQuery(e.target.value)}/></div><span className="muted">{filtered.length} сотрудников</span></div><div className="table-wrap"><table><thead><tr><th>СОТРУДНИК</th><th>ОТДЕЛ</th><th>ДОЛЖНОСТЬ</th><th>ТЕЛЕФОН</th><th>СТАТУС</th><th></th></tr></thead><tbody>{filtered.map(e => <tr key={e.id}><td><div className="table-person"><div className="person-avatar">{initials(e.full_name)}</div><b>{e.full_name}</b></div></td><td>{e.department}</td><td>{e.position}</td><td>{e.phone || "—"}</td><td><span className="status">Активен</span></td><td><button className="danger-icon" title="Удалить" onClick={() => removeEmployee(e.id)}><Trash2 size={16}/></button></td></tr>)}</tbody></table>{!filtered.length && <Empty text="Сотрудники не найдены"/>}</div></section>}

        {page === "Посещаемость" && <section className="panel"><div className="panel-title"><div><h3>Журнал посещаемости</h3><p>История зарегистрированных событий</p></div><span className="muted">{events.length} записей</span></div><Events events={events}/></section>}

        {page === "Рабочее время" && <section className="panel"><h3>Рабочее время</h3><p className="muted">Следующий этап: графики смен, нормы часов, переработки и автоматический расчёт опозданий.</p></section>}
        {page === "Отчёты" && <section className="panel"><h3>Отчёты</h3><p className="muted">Следующий этап: табель, сводка по сотрудникам, Excel и PDF.</p></section>}
        {page === "Терминалы" && <section className="panel"><h3>Терминалы Hikvision</h3><p className="muted">Пока терминалы не подключены. Для интеграции потребуется точная модель устройства, версия прошивки и проверка доступных интерфейсов ISAPI / SDK.</p><div className="device-placeholder"><ScanFace size={32}/><b>Нет подключённых терминалов</b><small>Подключение настроим отдельным этапом.</small></div></section>}
        {page === "Настройки" && <section className="panel"><h3>Настройки организации</h3><p className="muted">Здесь появятся рабочие дни, часовой пояс, правила опозданий, роли и права доступа.</p></section>}
      </section>
    </main>

    {modal && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setModal(false)}><form className="modal" onSubmit={addEmployee}><div className="modal-head"><div><h2>Новый сотрудник</h2><p>Добавьте данные сотрудника в систему</p></div><button type="button" className="close" onClick={() => setModal(false)}>×</button></div><label>ФИО<input required minLength="2" value={form.full_name} onChange={e => setForm({...form, full_name:e.target.value})} placeholder="Иванов Иван Иванович"/></label><label>Отдел<input value={form.department} onChange={e => setForm({...form, department:e.target.value})} placeholder="Например, Бухгалтерия"/></label><label>Должность<input value={form.position} onChange={e => setForm({...form, position:e.target.value})} placeholder="Например, Бухгалтер"/></label><label>Телефон<input value={form.phone} onChange={e => setForm({...form, phone:e.target.value})} placeholder="+7 ..."/></label><div className="modal-actions"><button type="button" className="secondary" onClick={() => setModal(false)}>Отмена</button><button className="primary" type="submit">Сохранить сотрудника</button></div></form></div>}
  </div>;
}

function Stat({icon: Icon,label,value,note}) { return <div className="stat-card"><div className="stat-top"><span>{label}</span><div className="stat-icon"><Icon size={18}/></div></div><strong>{value}</strong><small>{note}</small></div>; }
function initials(name) { return name.split(" ").slice(0,2).map(x => x[0]).join("").toUpperCase(); }
function Empty({text}) { return <div className="empty">{text}</div>; }
function Events({events}) { return <div className="events">{events.map(e => <div className="event-row" key={e.id}><div className={`event-icon ${e.event_type}`} >{e.event_type === "check_in" ? <LogIn size={17}/> : <LogOut size={17}/>}</div><div className="event-info"><b>{e.employee_name}</b><small>{e.source === "manual" ? "Ручная отметка" : e.source}</small></div><div className="event-time"><b>{e.event_type === "check_in" ? "Приход" : "Уход"}</b><small>{new Date(e.occurred_at).toLocaleString("ru-RU")}</small></div></div>)}{!events.length && <Empty text="Событий пока нет"/>}</div>; }
export default App;
