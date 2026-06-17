import { Storage } from './storage.js';

// ===== State =====
let me = null; // текущий пользователь
let taskFilter = { status: 'all', assignee: 'all' };

// ===== Утилиты =====
function esc(s) {
  return String(s ?? '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }
function fmtDate(s) {
  if (!s) return '—';
  const [y,m,d] = s.split('-');
  return `${d}.${m}.${y}`;
}
function fmtDT(s) {
  if (!s) return '';
  const d = new Date(s);
  return d.toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
}
function initials(name) {
  return (name || '').split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();
}
function roleLabel(r) { return r === 'manager' ? 'Руководитель' : 'Сотрудник'; }

// Вычисляемый статус поручения
function taskStatus(t) {
  if (t.status === 'Выполнено') return 'Выполнено';
  const today = new Date(); today.setHours(0,0,0,0);
  const dl = new Date(t.deadline); dl.setHours(0,0,0,0);
  return dl < today ? 'Просрочено' : t.status;
}

function badge(status) {
  const map = {
    'Не начато': 'b-gray',
    'В работе':  'b-blue',
    'Выполнено': 'b-green',
    'Просрочено':'b-red',
    'Открыт':    'b-orange',
    'Закрыт':    'b-green',
  };
  return `<span class="badge ${map[status]||'b-gray'}">${esc(status)}</span>`;
}

function userName(id) {
  const u = Storage.getUsers().find(u=>u.id===id);
  return u ? u.name : '—';
}

// ===== Modal =====
function modal(title, bodyHTML, confirmLabel, onConfirm) {
  const root = document.getElementById('modal-root');
  const hasFooter = !!onConfirm;
  root.innerHTML = `
    <div class="modal-overlay" id="mo">
      <div class="modal">
        <div class="modal-header">
          <h3>${esc(title)}</h3>
          <button class="modal-close" id="mc">✕</button>
        </div>
        <div class="modal-body">${bodyHTML}</div>
        ${hasFooter ? `
        <div class="modal-footer">
          <button class="btn btn-secondary" id="mcancel">Отмена</button>
          <button class="btn btn-primary" id="mok">${esc(confirmLabel||'Сохранить')}</button>
        </div>` : ''}
      </div>
    </div>`;

  const close = () => { root.innerHTML = ''; };
  document.getElementById('mc').onclick = close;
  document.getElementById('mo').addEventListener('click', e => { if (e.target.id==='mo') close(); });
  document.getElementById('mcancel')?.addEventListener('click', close);

  if (onConfirm) {
    document.getElementById('mok').addEventListener('click', () => {
      const form = root.querySelector('form');
      if (form && !form.reportValidity()) return;
      onConfirm(form ? new FormData(form) : null);
      close();
    });
  }
  return close;
}

// ===== Навигация =====
const PAGE_TITLES = {
  dashboard: 'Сводка дня',
  tasks:     'Поручения',
  documents: 'Нормативные документы',
  chat:      'Переписка',
  issues:    'Проблемные вопросы',
  team:      'Команда',
};

function nav(page) {
  document.querySelectorAll('.nav-link').forEach(a => a.classList.toggle('active', a.dataset.page===page));
  document.getElementById('page-title').textContent = PAGE_TITLES[page] || '';
  document.getElementById('content').innerHTML = '';
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebar-backdrop').classList.remove('show');
  ({ dashboard, tasks, documents, chat, issues, team })[page]?.();
}

// ===== Login =====
function renderLogin() {
  const users = Storage.getUsers();
  const ul = document.getElementById('user-list');
  ul.innerHTML = users.map(u => `
    <button class="user-btn ${u.role==='manager'?'manager-btn':''}" data-uid="${u.id}">
      <div class="ub-avatar">${initials(u.name)}</div>
      <div>
        <div class="ub-name">${esc(u.name)}</div>
        <div class="ub-role">${roleLabel(u.role)}</div>
      </div>
    </button>`).join('');
  ul.onclick = e => {
    const btn = e.target.closest('[data-uid]');
    if (btn) login(users.find(u=>u.id===btn.dataset.uid));
  };
}

function login(user) {
  me = user;
  Storage.setSession(user);
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('app').removeAttribute('hidden');

  const av = document.getElementById('nav-avatar');
  av.textContent = initials(user.name);
  av.style.background = user.role==='manager' ? '#7c3aed' : '';
  document.getElementById('nav-name').textContent = user.name;
  document.getElementById('nav-role').textContent = roleLabel(user.role);

  if (user.role === 'manager') {
    document.getElementById('app').classList.add('is-manager');
  } else {
    document.getElementById('app').classList.remove('is-manager');
  }
  nav('dashboard');
}

function logout() {
  Storage.clearSession();
  me = null;
  document.getElementById('app').setAttribute('hidden', '');
  document.getElementById('login-screen').style.display = '';
  renderLogin();
}

// ===== DASHBOARD =====
function dashboard() {
  const tasks  = Storage.getTasks();
  const issues = Storage.getIssues();
  const today  = new Date(); today.setHours(0,0,0,0);

  const active   = tasks.filter(t => t.status !== 'Выполнено');
  const overdue  = active.filter(t => { const d=new Date(t.deadline); d.setHours(0,0,0,0); return d<today; });
  const dueToday = active.filter(t => { const d=new Date(t.deadline); d.setHours(0,0,0,0); return d.getTime()===today.getTime(); });
  const done     = tasks.filter(t => t.status === 'Выполнено');
  const openIss  = issues.filter(i => i.status === 'Открыт');

  const upcoming = [...active].sort((a,b)=>new Date(a.deadline)-new Date(b.deadline)).slice(0,7);

  const c = document.getElementById('content');
  c.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card s-info">  <div class="stat-num">${active.length}</div>  <div class="stat-label">Активных поручений</div></div>
      <div class="stat-card s-danger"><div class="stat-num">${overdue.length}</div> <div class="stat-label">Просрочено</div></div>
      <div class="stat-card s-warning"><div class="stat-num">${dueToday.length}</div><div class="stat-label">Срок сегодня</div></div>
      <div class="stat-card s-success"><div class="stat-num">${done.length}</div>   <div class="stat-label">Выполнено</div></div>
    </div>
    <div class="dash-cols">
      <div class="card">
        <div class="card-header">
          <h3>Ближайшие поручения</h3>
          <button class="btn btn-secondary btn-sm" data-go="tasks">Все →</button>
        </div>
        ${upcoming.length === 0
          ? '<div class="empty-state"><div class="empty-icon">✅</div><p>Нет активных поручений</p></div>'
          : upcoming.map(t => {
              const ds = taskStatus(t);
              const dl = new Date(t.deadline); dl.setHours(0,0,0,0);
              const days = Math.round((dl-today)/86400000);
              let dlHTML = fmtDate(t.deadline);
              if (ds !== 'Выполнено') {
                if (days < 0)      dlHTML = `<span class="dl-over">${dlHTML}</span>`;
                else if (days===0) dlHTML = `<span class="dl-today">${dlHTML} · сегодня</span>`;
              }
              return `<div class="list-item" style="cursor:pointer" data-tid="${t.id}">
                <div class="list-item-main">
                  <div class="li-title">${esc(t.title)}</div>
                  <div class="li-meta">${esc(userName(t.assigneeId))} · ${dlHTML}</div>
                </div>
                <div class="list-item-side">${badge(ds)}</div>
              </div>`;
            }).join('')
        }
      </div>
      <div class="card">
        <div class="card-header">
          <h3>Открытые вопросы</h3>
          <button class="btn btn-secondary btn-sm" data-go="issues">Все →</button>
        </div>
        ${openIss.length === 0
          ? '<div class="empty-state"><div class="empty-icon">👍</div><p>Открытых вопросов нет</p></div>'
          : openIss.slice(0,3).map(i => `
              <div class="list-item" style="cursor:pointer" data-iid="${i.id}">
                <div class="list-item-main">
                  <div class="li-title">${esc(i.title)}</div>
                  <div class="li-meta">${esc(userName(i.authorId))} · ${fmtDate(i.createdAt.split('T')[0])}</div>
                </div>
                <div class="list-item-side">${badge(i.status)}</div>
              </div>`).join('')
        }
      </div>
    </div>`;

  c.querySelectorAll('[data-go]').forEach(b => b.onclick = ()=>nav(b.dataset.go));
  c.querySelectorAll('[data-tid]').forEach(el => el.onclick = ()=>{ nav('tasks'); setTimeout(()=>openTask(el.dataset.tid),40); });
  c.querySelectorAll('[data-iid]').forEach(el => el.onclick = ()=>{ nav('issues'); setTimeout(()=>openIssue(el.dataset.iid),40); });
}

// ===== TASKS =====
function tasks() {
  const c = document.getElementById('content');
  const users = Storage.getUsers();
  c.innerHTML = `
    <div class="section-top">
      <h2>Поручения</h2>
      ${me.role==='manager' ? '<button class="btn btn-primary" id="new-task-btn">+ Новое поручение</button>' : ''}
    </div>
    <div class="filters-row">
      <select class="f-select" id="fs">
        <option value="all">Все статусы</option>
        <option value="Не начато">Не начато</option>
        <option value="В работе">В работе</option>
        <option value="Просрочено">Просрочено</option>
        <option value="Выполнено">Выполнено</option>
      </select>
      <select class="f-select" id="fa">
        <option value="all">Все исполнители</option>
        ${users.map(u=>`<option value="${u.id}">${esc(u.name)}</option>`).join('')}
      </select>
    </div>
    <div id="tlist"></div>`;

  const fs = c.querySelector('#fs'); fs.value = taskFilter.status;
  const fa = c.querySelector('#fa'); fa.value = taskFilter.assignee;
  fs.onchange = ()=>{ taskFilter.status=fs.value; renderTaskList(); };
  fa.onchange = ()=>{ taskFilter.assignee=fa.value; renderTaskList(); };
  c.querySelector('#new-task-btn')?.addEventListener('click', newTaskModal);
  renderTaskList();
}

function renderTaskList() {
  const today = new Date(); today.setHours(0,0,0,0);
  let arr = Storage.getTasks();
  if (taskFilter.status !== 'all')   arr = arr.filter(t => taskStatus(t) === taskFilter.status);
  if (taskFilter.assignee !== 'all') arr = arr.filter(t => t.assigneeId === taskFilter.assignee);
  arr.sort((a,b)=>{
    const sa=taskStatus(a), sb=taskStatus(b);
    if (sa==='Просрочено'&&sb!=='Просрочено') return -1;
    if (sb==='Просрочено'&&sa!=='Просрочено') return 1;
    return new Date(a.deadline)-new Date(b.deadline);
  });

  const el = document.getElementById('tlist');
  if (!el) return;
  if (arr.length===0) {
    el.innerHTML='<div class="empty-state"><div class="empty-icon">📋</div><p>Нет поручений по выбранным фильтрам</p></div>';
    return;
  }
  el.innerHTML = `<div class="card"><div class="tbl-wrap"><table>
    <thead><tr><th>Поручение</th><th>Исполнитель</th><th>Срок</th><th>Статус</th><th></th></tr></thead>
    <tbody>${arr.map(t=>{
      const ds = taskStatus(t);
      const dl = new Date(t.deadline); dl.setHours(0,0,0,0);
      const days = Math.round((dl-today)/86400000);
      let dlCell = fmtDate(t.deadline);
      if (ds!=='Выполнено') {
        if (days<0)      dlCell=`<span class="dl-over">${dlCell}</span>`;
        else if(days===0)dlCell=`<span class="dl-today">${dlCell}</span>`;
      }
      return `<tr>
        <td><div style="font-weight:600">${esc(t.title)}</div>${t.description?`<div style="font-size:12px;color:#64748b;margin-top:2px">${esc(t.description.slice(0,80))}${t.description.length>80?'…':''}</div>`:''}</td>
        <td>${esc(userName(t.assigneeId))}</td>
        <td style="white-space:nowrap">${dlCell}</td>
        <td>${badge(ds)}</td>
        <td><button class="btn btn-secondary btn-sm" data-open="${t.id}">Открыть</button></td>
      </tr>`;
    }).join('')}</tbody>
  </table></div></div>`;
  el.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openTask(b.dataset.open));
}

function newTaskModal() {
  const users = Storage.getUsers();
  const today = new Date().toISOString().split('T')[0];
  modal('Новое поручение', `
    <form>
      <div class="form-group"><label>Формулировка задачи *</label>
        <input class="f-control" type="text" name="title" required placeholder="Краткое описание поручения"></div>
      <div class="form-group"><label>Описание</label>
        <textarea class="f-control" name="description" placeholder="Подробности, контекст, требования…"></textarea></div>
      <div class="form-row">
        <div class="form-group"><label>Исполнитель *</label>
          <select class="f-control" name="assigneeId" required>
            <option value="">— выберите —</option>
            ${users.map(u=>`<option value="${u.id}">${esc(u.name)}</option>`).join('')}
          </select></div>
        <div class="form-group"><label>Срок исполнения *</label>
          <input class="f-control" type="date" name="deadline" required min="${today}"></div>
      </div>
    </form>`, 'Создать поручение',
    fd => {
      Storage.addTask({
        id: uid(), title: fd.get('title').trim(), description: fd.get('description').trim(),
        authorId: me.id, assigneeId: fd.get('assigneeId'), deadline: fd.get('deadline'),
        status: 'Не начато', comments: [], createdAt: new Date().toISOString(),
      });
      renderTaskList();
      dashboard_refresh_hint();
    });
}

function openTask(id) {
  const t = Storage.getTasks().find(t=>t.id===id);
  if (!t) return;
  const ds = taskStatus(t);
  const canEdit = me.role==='manager' || t.assigneeId===me.id;
  const statuses = ['Не начато','В работе','Выполнено'];

  const close = modal(t.title, `
    <div class="detail-title">${esc(t.title)}</div>
    ${t.description?`<div class="detail-desc">${esc(t.description)}</div>`:''}
    <div class="detail-grid">
      <div class="detail-cell"><div class="dc-label">Автор</div><div class="dc-value">${esc(userName(t.authorId))}</div></div>
      <div class="detail-cell"><div class="dc-label">Исполнитель</div><div class="dc-value">${esc(userName(t.assigneeId))}</div></div>
      <div class="detail-cell"><div class="dc-label">Срок</div><div class="dc-value">${fmtDate(t.deadline)}</div></div>
      <div class="detail-cell"><div class="dc-label">Статус</div><div class="dc-value">${badge(ds)}</div></div>
    </div>
    ${canEdit ? `
    <hr class="section-divider">
    <div class="sub-heading">Изменить статус</div>
    <div class="status-btns" id="sbts">
      ${statuses.map(s=>`<button class="btn btn-sm ${t.status===s?'btn-primary':'btn-secondary'}" data-st="${s}" ${t.status===s?'disabled':''}>${s}</button>`).join('')}
    </div>` : ''}
    <hr class="section-divider">
    <div class="sub-heading">Комментарии (${t.comments.length})</div>
    <div class="comments-list">
      ${t.comments.length===0
        ? '<p style="color:#94a3b8;font-size:13px">Комментариев нет</p>'
        : t.comments.map(c=>`
          <div class="comment-item">
            <div class="comment-meta">${esc(userName(c.authorId))} · ${fmtDT(c.createdAt)}</div>
            <div class="comment-text">${esc(c.text)}</div>
          </div>`).join('')}
    </div>
    <div class="comment-input-row">
      <input type="text" id="cmt-in" placeholder="Написать комментарий…">
      <button class="btn btn-primary btn-sm" id="cmt-btn">Отправить</button>
    </div>`, null, null);

  // Смена статуса
  document.querySelectorAll('[data-st]').forEach(b=>{
    b.onclick = ()=>{
      Storage.updateTask(id,{status:b.dataset.st});
      close(); openTask(id); renderTaskList_if_open();
    };
  });

  // Добавить комментарий
  const addCmt = () => {
    const inp = document.getElementById('cmt-in');
    const text = inp?.value.trim(); if(!text) return;
    const task = Storage.getTasks().find(t=>t.id===id);
    Storage.updateTask(id,{comments:[...(task.comments||[]),{id:uid(),authorId:me.id,text,createdAt:new Date().toISOString()}]});
    close(); openTask(id);
  };
  document.getElementById('cmt-btn').onclick = addCmt;
  document.getElementById('cmt-in').onkeydown = e=>{ if(e.key==='Enter') addCmt(); };
}

function renderTaskList_if_open() {
  if (document.getElementById('tlist')) renderTaskList();
  if (document.getElementById('content').querySelector('.stats-grid')) dashboard();
}

function dashboard_refresh_hint() {
  if (document.getElementById('content').querySelector('.stats-grid')) dashboard();
}

// ===== DOCUMENTS =====
function documents() {
  const c = document.getElementById('content');
  c.innerHTML = `
    <div class="section-top">
      <h2>Нормативные документы</h2>
      ${me.role==='manager'?'<button class="btn btn-primary" id="new-doc-btn">+ Добавить документ</button>':''}
    </div>
    <div class="filters-row">
      <input class="f-input" type="text" id="dsearch" placeholder="🔍 Поиск по названию или описанию…">
      <select class="f-select" id="dtype">
        <option value="all">Все типы</option>
        <option>Приказ</option><option>Положение</option>
        <option>Инструкция</option><option>Регламент</option><option>Другое</option>
      </select>
    </div>
    <div id="dlist"></div>`;

  c.querySelector('#new-doc-btn')?.addEventListener('click', newDocModal);
  c.querySelector('#dsearch').oninput = renderDocList;
  c.querySelector('#dtype').onchange  = renderDocList;
  renderDocList();
}

function renderDocList() {
  const search = (document.getElementById('dsearch')?.value||'').toLowerCase();
  const type   =  document.getElementById('dtype')?.value||'all';
  let docs = Storage.getDocs();
  if (search) docs = docs.filter(d=>(d.title+' '+(d.description||'')).toLowerCase().includes(search));
  if (type!=='all') docs = docs.filter(d=>d.type===type);
  docs.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));

  const el = document.getElementById('dlist');
  if (!el) return;
  if (docs.length===0) { el.innerHTML='<div class="empty-state"><div class="empty-icon">📁</div><p>Документы не найдены</p></div>'; return; }

  el.innerHTML = `<div class="card"><div class="tbl-wrap"><table>
    <thead><tr><th>Название</th><th>Тип</th><th>Дата</th><th>Описание</th><th></th></tr></thead>
    <tbody>${docs.map(d=>`<tr>
      <td style="font-weight:600;min-width:180px">${esc(d.title)}</td>
      <td>${badge_type(d.type)}</td>
      <td style="white-space:nowrap">${fmtDate(d.date)}</td>
      <td style="color:#64748b;font-size:13px">${esc((d.description||'').slice(0,90))}${(d.description||'').length>90?'…':''}</td>
      <td style="white-space:nowrap">
        ${d.url?`<a href="${esc(d.url)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" style="margin-right:4px">Открыть →</a>`:''}
        ${me.role==='manager'?`<button class="btn btn-danger btn-sm" data-ddoc="${d.id}">✕</button>`:''}
      </td>
    </tr>`).join('')}</tbody>
  </table></div></div>`;

  el.querySelectorAll('[data-ddoc]').forEach(b=>b.onclick=()=>{
    if(confirm('Удалить документ?')){ Storage.deleteDoc(b.dataset.ddoc); renderDocList(); }
  });
}

function badge_type(t) {
  const m = {Приказ:'b-blue',Положение:'b-purple',Инструкция:'b-orange',Регламент:'b-gray',Другое:'b-gray'};
  return `<span class="badge ${m[t]||'b-gray'}">${esc(t)}</span>`;
}

function newDocModal() {
  const today = new Date().toISOString().split('T')[0];
  modal('Добавить документ', `
    <form>
      <div class="form-group"><label>Название *</label>
        <input class="f-control" type="text" name="title" required placeholder="Например: Приказ №123 об утверждении…"></div>
      <div class="form-row">
        <div class="form-group"><label>Тип *</label>
          <select class="f-control" name="type" required>
            <option value="">— выберите —</option>
            <option>Приказ</option><option>Положение</option>
            <option>Инструкция</option><option>Регламент</option><option>Другое</option>
          </select></div>
        <div class="form-group"><label>Дата документа</label>
          <input class="f-control" type="date" name="date" value="${today}"></div>
      </div>
      <div class="form-group"><label>Описание</label>
        <textarea class="f-control" name="description" placeholder="О чём документ…"></textarea></div>
      <div class="form-group"><label>Ссылка (URL)</label>
        <input class="f-control" type="url" name="url" placeholder="https://…"></div>
    </form>`, 'Добавить',
    fd => {
      Storage.addDoc({
        id:uid(), title:fd.get('title').trim(), type:fd.get('type'),
        date:fd.get('date'), description:fd.get('description').trim(),
        url:fd.get('url').trim(), createdAt:new Date().toISOString(),
      });
      renderDocList();
    });
}

// ===== CHAT =====
function chat() {
  const c = document.getElementById('content');
  c.innerHTML = `
    <div class="chat-wrap">
      <div class="chat-messages" id="chat-msgs"></div>
      <div class="chat-input-row">
        <input type="text" id="chat-input" placeholder="Написать сообщение…" autocomplete="off">
        <button class="chat-send-btn" id="chat-send">Отправить</button>
      </div>
    </div>`;
  renderChatMsgs();

  const inp = document.getElementById('chat-input');
  document.getElementById('chat-send').onclick = sendMsg;
  inp.onkeydown = e=>{ if(e.key==='Enter'&&!e.shiftKey) sendMsg(); };
}

function renderChatMsgs() {
  const box = document.getElementById('chat-msgs');
  if (!box) return;
  const msgs = Storage.getMsgs();
  if (msgs.length===0) {
    box.innerHTML='<div class="empty-state"><div class="empty-icon">💬</div><p>Начните переписку</p></div>';
    return;
  }
  box.innerHTML = msgs.map(m=>`
    <div class="chat-msg ${m.authorId===me.id?'own':''}">
      <div class="msg-bubble">${esc(m.text)}</div>
      <div class="msg-meta">${esc(userName(m.authorId))} · ${fmtDT(m.createdAt)}</div>
    </div>`).join('');
  box.scrollTop = box.scrollHeight;
}

function sendMsg() {
  const inp = document.getElementById('chat-input');
  const text = inp?.value.trim(); if(!text) return;
  Storage.addMsg({id:uid(),authorId:me.id,text,createdAt:new Date().toISOString()});
  inp.value='';
  renderChatMsgs();
}

// ===== ISSUES =====
function issues() {
  const c = document.getElementById('content');
  c.innerHTML = `
    <div class="section-top">
      <h2>Проблемные вопросы</h2>
      <button class="btn btn-primary" id="new-issue-btn">+ Добавить вопрос</button>
    </div>
    <div class="filters-row">
      <select class="f-select" id="isf">
        <option value="all">Все</option>
        <option value="Открыт">Открытые</option>
        <option value="Закрыт">Закрытые</option>
      </select>
    </div>
    <div id="ilist"></div>`;

  c.querySelector('#new-issue-btn').onclick = newIssueModal;
  c.querySelector('#isf').onchange = e => renderIssueList(e.target.value);
  renderIssueList('all');
}

function renderIssueList(sf) {
  let arr = Storage.getIssues();
  if (sf && sf!=='all') arr = arr.filter(i=>i.status===sf);
  arr.sort((a,b)=>{
    if(a.status==='Открыт'&&b.status!=='Открыт') return -1;
    if(b.status==='Открыт'&&a.status!=='Открыт') return 1;
    return new Date(b.createdAt)-new Date(a.createdAt);
  });

  const el = document.getElementById('ilist');
  if (!el) return;
  if (arr.length===0) {
    el.innerHTML='<div class="empty-state"><div class="empty-icon">✅</div><p>Нет вопросов по выбранному фильтру</p></div>';
    return;
  }
  el.innerHTML = `<div class="card">${arr.map(i=>`
    <div class="list-item" style="cursor:pointer" data-iid="${i.id}">
      <div class="list-item-main">
        <div class="li-title">${esc(i.title)}</div>
        ${i.description?`<div class="li-meta" style="margin-top:2px">${esc(i.description.slice(0,110))}${i.description.length>110?'…':''}</div>`:''}
        <div class="li-meta" style="margin-top:3px">${esc(userName(i.authorId))} · ${fmtDate(i.createdAt.split('T')[0])}</div>
      </div>
      <div class="list-item-side">
        ${badge(i.status)}
        <button class="btn btn-secondary btn-sm" data-iid="${i.id}">Открыть</button>
      </div>
    </div>`).join('')}</div>`;

  el.querySelectorAll('[data-iid]').forEach(el=>el.addEventListener('click',()=>openIssue(el.dataset.iid)));
}

function newIssueModal() {
  modal('Новый проблемный вопрос', `
    <form>
      <div class="form-group"><label>Суть вопроса *</label>
        <input class="f-control" type="text" name="title" required placeholder="Кратко опишите проблему"></div>
      <div class="form-group"><label>Описание</label>
        <textarea class="f-control" name="description" placeholder="Подробности, контекст…"></textarea></div>
    </form>`, 'Добавить вопрос',
    fd => {
      Storage.addIssue({
        id:uid(), title:fd.get('title').trim(), description:fd.get('description').trim(),
        authorId:me.id, status:'Открыт', resolution:'', createdAt:new Date().toISOString(),
      });
      const sf = document.getElementById('isf');
      renderIssueList(sf?.value||'all');
    });
}

function openIssue(id) {
  const i = Storage.getIssues().find(x=>x.id===id);
  if (!i) return;

  const close = modal(i.title, `
    <div class="detail-title">${esc(i.title)}</div>
    ${i.description?`<div class="detail-desc">${esc(i.description)}</div>`:''}
    <div class="detail-grid">
      <div class="detail-cell"><div class="dc-label">Кто поднял</div><div class="dc-value">${esc(userName(i.authorId))}</div></div>
      <div class="detail-cell"><div class="dc-label">Дата</div><div class="dc-value">${fmtDate(i.createdAt.split('T')[0])}</div></div>
      <div class="detail-cell" style="grid-column:span 2"><div class="dc-label">Статус</div><div class="dc-value">${badge(i.status)}</div></div>
    </div>
    ${i.status==='Закрыт'&&i.resolution?`
      <hr class="section-divider">
      <div class="sub-heading">Решение</div>
      <div class="resolution-box">${esc(i.resolution)}</div>`:''}
    ${me.role==='manager'&&i.status==='Открыт'?`
      <hr class="section-divider">
      <div class="sub-heading">Закрыть вопрос</div>
      <div class="form-group">
        <textarea class="f-control" id="res-in" placeholder="Опишите, как был решён вопрос…"></textarea>
      </div>
      <button class="btn btn-success" id="close-issue-btn">Закрыть вопрос</button>`:''}`,
    null, null);

  document.getElementById('close-issue-btn')?.addEventListener('click', ()=>{
    const res = document.getElementById('res-in').value.trim();
    Storage.updateIssue(id,{status:'Закрыт',resolution:res});
    close(); openIssue(id);
    const sf = document.getElementById('isf');
    renderIssueList(sf?.value||'all');
  });
}

// ===== TEAM =====
function team() {
  if (me.role !== 'manager') { nav('dashboard'); return; }
  const c = document.getElementById('content');
  renderTeamPage(c);
}

function renderTeamPage(c) {
  const users = Storage.getUsers();
  c.innerHTML = `
    <div class="section-top">
      <h2>Состав команды</h2>
      <button class="btn btn-primary" id="add-member-btn">+ Добавить</button>
    </div>
    <div class="team-grid" id="team-grid">
      ${users.map(u=>`
        <div class="team-card">
          <div class="team-avatar ${u.role==='manager'?'mgr':''}">${initials(u.name)}</div>
          <div>
            <div class="team-name">${esc(u.name)}</div>
            <div class="team-role">${roleLabel(u.role)}</div>
          </div>
          ${u.id!==me.id?`<div class="team-actions"><button class="btn btn-danger btn-sm" data-del="${u.id}">Удалить</button></div>`:''}
        </div>`).join('')}
    </div>
    <p style="margin-top:12px; font-size:12px; color:#94a3b8">Изменения вступают в силу сразу. Пользователь удаляется из списка входа, но его поручения остаются.</p>`;

  c.querySelector('#add-member-btn').onclick = () => {
    modal('Добавить участника команды', `
      <form>
        <div class="form-group"><label>Имя и инициалы *</label>
          <input class="f-control" type="text" name="name" required placeholder="Фамилия И.О."></div>
        <div class="form-group"><label>Роль *</label>
          <select class="f-control" name="role" required>
            <option value="employee">Сотрудник</option>
            <option value="manager">Руководитель</option>
          </select></div>
      </form>`, 'Добавить',
      fd => {
        Storage.addUser({id:uid(), name:fd.get('name').trim(), role:fd.get('role')});
        renderTeamPage(document.getElementById('content'));
      });
  };

  c.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{
    const u = Storage.getUsers().find(x=>x.id===b.dataset.del);
    if(confirm(`Удалить ${u?.name} из команды?`)){ Storage.deleteUser(b.dataset.del); renderTeamPage(document.getElementById('content')); }
  });
}

// ===== Init =====
function init() {
  Storage.seedIfNeeded();

  const saved = Storage.getSession();
  // Проверяем, что сохранённый пользователь ещё существует в списке
  const exists = saved && Storage.getUsers().find(u=>u.id===saved.id);
  if (exists) {
    login(exists);
  } else {
    renderLogin();
  }

  document.querySelectorAll('.nav-link').forEach(a=>{
    a.addEventListener('click', e=>{ e.preventDefault(); nav(a.dataset.page); });
  });

  document.getElementById('logout-btn').onclick = logout;

  const menuBtn = document.getElementById('menu-btn');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  menuBtn.onclick = ()=>{
    sidebar.classList.toggle('open');
    backdrop.classList.toggle('show');
  };
  backdrop.onclick = ()=>{
    sidebar.classList.remove('open');
    backdrop.classList.remove('show');
  };
}

init();
