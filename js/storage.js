// ===== Хранилище данных (localStorage) =====
// Чтобы изменить состав команды — отредактируйте массив DEFAULT_USERS ниже.

const K = {
  USERS:   'pk_users',
  TASKS:   'pk_tasks',
  DOCS:    'pk_docs',
  MSGS:    'pk_msgs',
  ISSUES:  'pk_issues',
  SESSION: 'pk_session',
  SEEDED:  'pk_seeded',
};

const DEFAULT_USERS = [
  { id: 'u1', name: 'Иванов И.И.',   role: 'manager'  },
  { id: 'u2', name: 'Петров П.П.',   role: 'employee' },
  { id: 'u3', name: 'Сидоров С.С.', role: 'employee' },
  { id: 'u4', name: 'Козлова А.В.', role: 'employee' },
];

function read(key) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; }
}
function write(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

export const Storage = {
  // --- Users ---
  getUsers()          { return read(K.USERS) || DEFAULT_USERS; },
  setUsers(u)         { write(K.USERS, u); },
  addUser(u)          { const arr = Storage.getUsers(); arr.push(u); write(K.USERS, arr); },
  deleteUser(id)      { write(K.USERS, Storage.getUsers().filter(u => u.id !== id)); },

  // --- Session ---
  getSession()        { return read(K.SESSION); },
  setSession(u)       { write(K.SESSION, u); },
  clearSession()      { localStorage.removeItem(K.SESSION); },

  // --- Tasks ---
  getTasks()          { return read(K.TASKS) || []; },
  addTask(t)          { const a = Storage.getTasks(); a.push(t); write(K.TASKS, a); },
  updateTask(id, upd) { write(K.TASKS, Storage.getTasks().map(t => t.id === id ? { ...t, ...upd } : t)); },

  // --- Documents ---
  getDocs()           { return read(K.DOCS) || []; },
  addDoc(d)           { const a = Storage.getDocs(); a.push(d); write(K.DOCS, a); },
  deleteDoc(id)       { write(K.DOCS, Storage.getDocs().filter(d => d.id !== id)); },

  // --- Chat messages ---
  getMsgs()           { return read(K.MSGS) || []; },
  addMsg(m)           { const a = Storage.getMsgs(); a.push(m); write(K.MSGS, a); },

  // --- Issues ---
  getIssues()         { return read(K.ISSUES) || []; },
  addIssue(i)         { const a = Storage.getIssues(); a.push(i); write(K.ISSUES, a); },
  updateIssue(id, upd){ write(K.ISSUES, Storage.getIssues().map(i => i.id === id ? { ...i, ...upd } : i)); },

  // --- Seed demo data on first launch ---
  seedIfNeeded() {
    if (read(K.SEEDED)) return;
    const today = new Date();
    const d = (offset) => {
      const dt = new Date(today);
      dt.setDate(dt.getDate() + offset);
      return dt.toISOString().split('T')[0];
    };
    const tasks = [
      { id: 't1', title: 'Подготовить отчёт за квартал', description: 'Сводный отчёт по выполненным работам, включая таблицы показателей.', authorId: 'u1', assigneeId: 'u2', deadline: d(-2), status: 'В работе', comments: [], createdAt: new Date(today - 5*86400000).toISOString() },
      { id: 't2', title: 'Провести инструктаж по ТБ', description: 'Плановый инструктаж для всех сотрудников подразделения.', authorId: 'u1', assigneeId: 'u3', deadline: d(0), status: 'Не начато', comments: [], createdAt: new Date(today - 3*86400000).toISOString() },
      { id: 't3', title: 'Обновить базу контрактов', description: '', authorId: 'u1', assigneeId: 'u2', deadline: d(3), status: 'В работе', comments: [{ id: 'c1', authorId: 'u2', text: 'Приступил, осталось 3 контракта.', createdAt: new Date(today - 1*86400000).toISOString() }], createdAt: new Date(today - 7*86400000).toISOString() },
      { id: 't4', title: 'Согласовать план закупок', description: 'Передать руководителю на подпись финальную версию плана.', authorId: 'u1', assigneeId: 'u4', deadline: d(7), status: 'Не начато', comments: [], createdAt: new Date(today - 1*86400000).toISOString() },
      { id: 't5', title: 'Архивировать документы за прошлый год', description: '', authorId: 'u1', assigneeId: 'u3', deadline: d(-10), status: 'Выполнено', comments: [], createdAt: new Date(today - 20*86400000).toISOString() },
    ];
    const docs = [
      { id: 'd1', title: 'Положение о структурном подразделении', type: 'Положение', date: '2024-01-15', description: 'Регулирует состав, функции и порядок работы подразделения.', url: '', createdAt: new Date().toISOString() },
      { id: 'd2', title: 'Инструкция по охране труда №12', type: 'Инструкция', date: '2024-03-01', description: 'Требования безопасности при выполнении работ на рабочем месте.', url: '', createdAt: new Date().toISOString() },
    ];
    const msgs = [
      { id: 'm1', authorId: 'u1', text: 'Коллеги, добро пожаловать в систему! Здесь будем вести рабочую переписку.', createdAt: new Date(today - 86400000*2).toISOString() },
      { id: 'm2', authorId: 'u2', text: 'Принял, спасибо!', createdAt: new Date(today - 86400000*2 + 60000).toISOString() },
    ];
    const issues = [
      { id: 'i1', title: 'Нет доступа к архивной системе', description: 'При попытке открыть архивные документы выдаёт ошибку авторизации. Мешает выполнению поручения по архивации.', authorId: 'u3', status: 'Открыт', resolution: '', createdAt: new Date(today - 86400000).toISOString() },
    ];

    write(K.TASKS, tasks);
    write(K.DOCS, docs);
    write(K.MSGS, msgs);
    write(K.ISSUES, issues);
    write(K.SEEDED, true);
  },
};
