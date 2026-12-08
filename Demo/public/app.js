'use strict';

const app = document.getElementById('app');
const state = {
  user: null,
  csrfToken: null,
  workspace: null,
  inquiry: null,
  selectedId: null,
  page: 'work',
  filter: 'all',
  routeDraft: null,
  customerRecord: null,
};

const roleNames = {
  sales: 'Търговец',
  rd: 'R&D / технолог',
  procurement: 'Снабдяване',
  engineering: 'Инженер / калкулант',
  production: 'Ръководител производство',
  admin: 'Администратор',
};

const statuses = {
  new: ['Ново', 'state-blue'],
  waiting: ['Чака уточнение', 'state-amber'],
  accepted: ['Прието', 'state-green'],
  research: ['В проучване', 'state-blue'],
  pricing: ['Ценообразуване', 'state-blue'],
  sent: ['Оферта изпратена', 'state-green'],
  won: ['Спечелено', 'state-green'],
  lost: ['Загубено', 'state-amber'],
  rejected: ['Отказано', 'state-red'],
};

const navByRole = {
  sales: [{ key: 'work', label: 'Входящ поток', icon: 'inbox' }],
  rd: [{ key: 'work', label: 'Моята опашка', icon: 'route' }],
  procurement: [{ key: 'work', label: 'Моята опашка', icon: 'box' }],
  engineering: [{ key: 'work', label: 'Моята опашка', icon: 'measure' }],
  production: [{ key: 'capacity', label: 'Капацитет', icon: 'capacity' }],
  admin: [{ key: 'users', label: 'Потребители', icon: 'people' }],
};

const routeNames = [
  ['salesAccepted', 'Приемане'],
  ['rdRoute', 'R&D маршрут'],
  ['procSupplier', 'Снабдяване'],
  ['engModel', 'Модел'],
  ['engTimes', 'Времена'],
  ['procPrice', 'Материал'],
  ['engPrice', 'Калкулация'],
  ['salesSent', 'Оферта'],
];

const machineGroups = [
  ['saw', 'Рязане'],
  ['lathe', 'Стругове'],
  ['mill', 'Фрези'],
  ['drill', 'Пробиване'],
  ['grind', 'Шлифоване'],
  ['outsourced', 'Кооперирани операции'],
  ['qc', 'Контрол'],
];

const sampleAccounts = [
  ['sales@demo.local', 'Търговец'],
  ['rd@demo.local', 'R&D'],
  ['procurement@demo.local', 'Снабдяване'],
  ['engineering@demo.local', 'Инженер'],
  ['production@demo.local', 'Производство'],
  ['admin@demo.local', 'Администратор'],
];

function esc(value) {
  return String(value === null || value === undefined ? '' : value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function icon(name) {
  const paths = {
    inbox: '<path d="M3 5.5h18v13H3z"/><path d="M3 13h5l2 3h4l2-3h5M7 9h10"/>',
    route: '<circle cx="6" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 6h5a3 3 0 0 1 3 3v3a3 3 0 0 0 3 3h1M6 8v8a2 2 0 0 0 2 2h8"/>',
    box: '<path d="m3 7 9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10M7.5 5l9 4"/>',
    measure: '<path d="M4 20 20 4M7 4h13v13M3 7v14h14M8 16l2 2m1-5 2 2m1-5 2 2"/>',
    capacity: '<path d="M4 20V10m5 10V4m6 16v-7m5 7V7M2 20h20"/>',
    people: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1zM16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1h-3"/>',
    signout: '<path d="M10 17l5-5-5-5M15 12H3M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/>',
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.inbox}</svg>`;
}

function formatDate(value, withTime = false) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return esc(value);
  return new Intl.DateTimeFormat('bg-BG', withTime
    ? { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

function formatNumber(value, digits = 0) {
  if (value === null || value === undefined || value === '') return '—';
  return new Intl.NumberFormat('bg-BG', { maximumFractionDigits: digits }).format(Number(value));
}

function statusMarkup(status) {
  const [label, tone] = statuses[status] || ['В обработка', 'state-blue'];
  return `<span class="state-tag ${tone}">${esc(label)}</span>`;
}

function complexityLabel(level) {
  return ({ low: 'Ниска', medium: 'Средна', high: 'Висока' })[level] || '—';
}

function showToast(message, isError = false) {
  document.querySelector('.toast')?.remove();
  const toast = document.createElement('div');
  toast.className = `toast${isError ? ' is-error' : ''}`;
  toast.setAttribute('role', isError ? 'alert' : 'status');
  toast.textContent = message;
  document.body.append(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

async function request(url, options = {}) {
  const method = options.method || 'GET';
  const headers = new Headers(options.headers || {});
  const isJsonBody = options.body && typeof options.body === 'object' && !(options.body instanceof FormData);
  if (isJsonBody) {
    headers.set('content-type', 'application/json');
    options.body = JSON.stringify(options.body);
  }
  if (method !== 'GET' && state.csrfToken && !url.startsWith('/api/customer/')) {
    headers.set('x-csrf-token', state.csrfToken);
  }
  const response = await fetch(url, { ...options, method, headers, credentials: 'same-origin' });
  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) {
    if (response.status === 401 && state.user) {
      state.user = null;
      state.csrfToken = null;
      renderLogin();
    }
    throw new Error(body && body.error ? body.error : 'Заявката не беше изпълнена.');
  }
  return body;
}

function brandMarkup() {
  return `<a class="brand" href="/" aria-label="Начало">
    <span class="brand-mark" aria-hidden="true">МИ</span>
    <span class="brand-copy"><strong>Входящ контрол</strong><span>Производствени запитвания</span></span>
  </a>`;
}

function shaftSketch() {
  return `<div class="shaft-sketch" aria-hidden="true">
    <svg viewBox="0 0 620 205" role="presentation">
      <g fill="none" stroke="currentColor" stroke-width="1.25">
        <path d="M48 91h46v-19h94v19h61v-31h126v31h66v-18h89v18h42v24h-42v18h-89v-18h-66v31H249v-31h-61v18H94v-18H48z"/>
        <path d="M49 103h523M48 44v28m522-27v28M94 61v-17m94 16V35m61 26V43m126 2v16m66-16v16m89-17v17"/>
        <path d="M48 47h522M94 37h94m61-2h126m66 2h89M48 160v18m522-18v18M48 169h522"/>
        <path d="M260 32v-14m-7 7h14m-71 4v-13m-7 7h14m-81 9v-14m-7 7h14m324 0v-14m-7 7h14m83 7v-14m-7 7h14"/>
        <path d="M48 84H23m25 38H23m9-38v38m-5-19h-8m563-19h25m-25 38h25m-9-38v38m5-19h8"/>
        <path d="M87 71l7-7 7 7m-7-7v-20m94 18 7-7 7 7m-7-7V38m54 20 7-7 7 7m-7-7v-9m126 9 7-7 7 7m-7-7v-9m59 9 7-7 7 7m-7-7V43"/>
      </g>
      <g fill="currentColor" font-family="Sofia Sans, sans-serif" font-size="11">
        <text x="281" y="29">Ø 240</text>
        <text x="126" y="31">Ø 160 h7</text>
        <text x="39" y="193">ОБЩА ДЪЛЖИНА · 670 mm</text>
        <text x="486" y="193">ИЗГЛЕД A—A</text>
      </g>
    </svg>
  </div>`;
}

function renderLogin(errorMessage = '') {
  state.user = null;
  app.innerHTML = `<main class="login-page">
    <section class="login-story" aria-labelledby="customer-entry-heading">
      ${brandMarkup()}
      <div class="login-copy">
        <h1 id="customer-entry-heading">Запитване за изработка на детайл (вал)</h1>
        <p>Изпратете чертежа и известните параметри. Ако не знаете технически отговор, оставете полето празно — екипът ще уточни.</p>
        <a class="button button-primary customer-start" href="/?view=customer">Започни клиентското запитване ${icon('arrow')}</a>
      </div>
      <div class="login-art" aria-hidden="true">${shaftSketch()}</div>
      <p class="login-footnote">Демонстрационни данни · Локално приложение</p>
    </section>
    <section class="login-panel" aria-labelledby="staff-entry-heading">
      <div class="login-card">
        <div class="staff-heading">
          <span class="demo-chip">Вътрешен достъп</span>
          <h2 id="staff-entry-heading">Входове за екипа</h2>
          <p>Изберете профила на вашата роля или въведете фирмените си данни.</p>
        </div>
        <div class="staff-access-layout">
        <div class="demo-access">
          <h3>Входове по роли</h3>
          <p>Демо профилите попълват полетата за вход; натиснете „Влез“ за достъп.</p>
          <div class="demo-accounts">${sampleAccounts.map(([email, role]) => `<button class="demo-account" type="button" data-action="fill-login" data-email="${esc(email)}">${esc(role)}</button>`).join('')}</div>
        </div>
        <div class="staff-form-area">
          ${errorMessage ? `<div class="notice error" role="alert">${esc(errorMessage)}</div>` : ''}
          <form class="login-form" id="login-form">
            <label for="login-email">Имейл адрес
              <input id="login-email" name="email" type="email" autocomplete="username" required>
            </label>
            <label for="login-password">Парола
              <input id="login-password" name="password" type="password" autocomplete="current-password" required>
            </label>
            <button class="button button-primary" type="submit">Влез в работната карта ${icon('arrow')}</button>
          </form>
        </div>
        </div>
      </div>
    </section>
  </main>`;
}

function renderShell() {
  const nav = navByRole[state.user.role] || [];
  const initials = state.user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('');
  const currentLabel = nav.find((item) => item.key === state.page)?.label || nav[0]?.label || 'Работна карта';
  app.innerHTML = `<div class="app-shell">
    <aside class="side-rail">
      ${brandMarkup()}
      <p class="rail-caption">Работно място</p>
      <nav class="side-nav" aria-label="Основна навигация">
        ${nav.map((item) => `<a class="nav-link${state.page === item.key ? ' is-active' : ''}" href="#" data-action="navigate" data-page="${item.key}" ${state.page === item.key ? 'aria-current="page"' : ''}>
          <span class="nav-icon">${icon(item.icon)}</span><span>${esc(item.label)}</span>
          ${item.key === 'work' && state.workspace?.counts?.waiting ? `<span class="nav-count">${state.workspace.counts.waiting}</span>` : ''}
        </a>`).join('')}
      </nav>
      <div class="rail-footer">
        <div class="session-person">
          <span class="avatar">${esc(initials)}</span>
          <span class="person-copy"><strong>${esc(state.user.name)}</strong><span>${esc(roleNames[state.user.role])}</span></span>
        </div>
        <button class="nav-link" type="button" data-action="logout"><span class="nav-icon">${icon('signout')}</span><span>Изход</span></button>
        <span class="rail-footnote">Локална демонстрация · Данните са примерни</span>
      </div>
    </aside>
    <div class="main-shell">
      <header class="topbar">
        <div class="breadcrumbs"><span>Работна карта</span><span class="crumb-divider">/</span><strong>${esc(currentLabel)}</strong></div>
        <div class="topbar-actions"><span class="role-chip">${esc(roleNames[state.user.role])}</span><span class="demo-chip">Демо</span></div>
      </header>
      <main class="content" id="content"></main>
    </div>
  </div>`;
  renderPage();
}

function renderPage() {
  if (!state.user || !state.workspace) return;
  if (state.user.role === 'production') return renderCapacityPage();
  if (state.user.role === 'admin') return renderUsersPage();
  return renderWorkPage();
}

function renderWorkPage() {
  const content = document.getElementById('content');
  const role = state.user.role;
  const copy = {
    sales: ['Входящ поток', 'Прегледайте данните, подредете риска и насочете всяко запитване към правилния екип.'],
    rd: ['Технологичен маршрут', 'Потвърдете заготовката и опишете изпълнимия път през производството.'],
    procurement: ['Материали и доставчици', 'Проверете наличност, срок, сертификати и кооперирани операции.'],
    engineering: ['Модел и калкулация', 'Работете по потвърдения маршрут и подгответе времената и себестойността.'],
  }[role];
  const inquiries = state.workspace.inquiries || [];
  if (!state.selectedId && inquiries.length) state.selectedId = inquiries[0].id;
  const filtered = inquiries.filter((item) => state.filter === 'all'
    || (state.filter === 'todo' && ['todo', 'review', 'wait'].includes(item.taskState))
    || (state.filter === 'done' && item.taskState === 'done'));

  content.innerHTML = `<div class="page-heading">
    <div><h1>${esc(copy[0])}</h1><p>${esc(copy[1])}</p></div>
    <div class="heading-meta"><span>${formatDate(new Date().toISOString())}</span><span class="crumb-divider">·</span><span>Промените се записват веднага</span></div>
  </div>
  <div class="summary-strip">
    <div class="summary-item"><span>${role === 'sales' ? 'Всички запитвания' : 'Във вашия обхват'}</span><strong>${state.workspace.counts?.total || 0}</strong></div>
    <div class="summary-item"><span>Изискват внимание</span><strong>${state.workspace.counts?.waiting || 0}</strong></div>
    <div class="summary-item"><span>Приключени задачи</span><strong>${state.workspace.counts?.completed || 0}</strong></div>
  </div>
  ${role === 'sales' && state.workspace.capacity ? `<div class="capacity-ribbon" aria-label="Капацитет по групи машини">${state.workspace.capacity.map((group) => `<span class="capacity-token"><i class="load-mark ${group.level === 'red' ? 'red' : group.level === 'yellow' ? 'amber' : ''}"></i><b>${esc(group.label)}</b><span>${group.load === null ? '—' : `${group.load}%`}</span></span>`).join('')}</div>` : ''}
  <div class="workbench">
    <aside class="queue" aria-label="Опашка със запитвания">
      <div class="queue-head"><div><h2>${role === 'sales' ? 'Регистър' : 'Моята опашка'}</h2><p>${role === 'sales' ? 'По приоритет и следващо действие' : 'Показани са само разрешените задачи'}</p></div><span class="queue-total">${filtered.length}</span></div>
      <div class="queue-filter" role="group" aria-label="Филтър на запитвания">
        <button class="filter-button${state.filter === 'all' ? ' is-active' : ''}" type="button" data-action="filter" data-filter="all">Всички</button>
        <button class="filter-button${state.filter === 'todo' ? ' is-active' : ''}" type="button" data-action="filter" data-filter="todo">За работа</button>
        <button class="filter-button${state.filter === 'done' ? ' is-active' : ''}" type="button" data-action="filter" data-filter="done">Готови</button>
      </div>
      <div class="queue-list">${filtered.length ? filtered.map((item) => queueItem(item)).join('') : `<div class="empty-state"><strong>Няма такива задачи</strong><span>Изберете друг филтър или проверете по-късно.</span></div>`}</div>
    </aside>
    <section id="traveler-slot" aria-live="polite">
      ${state.inquiry ? renderTraveler(state.inquiry) : `<div class="traveler empty-state"><strong>${inquiries.length ? 'Зареждаме работната карта…' : 'Опашката е празна'}</strong><span>${inquiries.length ? 'Данните се зареждат от локалния сървър.' : 'Няма запитвания, които да са достъпни за тази роля.'}</span></div>`}
    </section>
  </div>`;
  content.querySelectorAll('[data-progress]').forEach((fill) => {
    fill.style.width = `${Math.max(0, Math.min(100, Number(fill.dataset.progress) || 0))}%`;
  });
  if (state.selectedId && (!state.inquiry || state.inquiry.id !== state.selectedId)) selectInquiry(state.selectedId);
}

function queueItem(item) {
  const selected = state.selectedId === item.id;
  const isDone = item.taskState === 'done';
  return `<button class="queue-item${selected ? ' is-selected' : ''}" type="button" data-action="select-inquiry" data-id="${item.id}" aria-pressed="${selected}">
    <span class="queue-item-title">№${item.id} · ${esc(item.title)}</span>
    ${item.company ? `<span class="queue-item-company">${esc(item.company)}</span>` : `<span class="queue-item-company">${esc(complexityLabel(item.complexity))} сложност</span>`}
    <span class="priority-mark priority-${esc(String(item.priority || 'C').toLowerCase())}">${esc(item.priority || '—')}</span>
    <span class="queue-item-meta">${statusMarkup(item.status)}<span>${formatNumber(item.quantity)} бр.</span><span>${isDone ? 'Готово' : `Оферта: ${formatNumber(item.leadWeeks)} седм.`}</span></span>
    <span class="queue-progress"><span class="progress-track"><span class="progress-fill" data-progress="${Math.max(0, Math.min(100, item.progress))}"></span></span><span>${item.progress}%</span></span>
  </button>`;
}

function routeProgress(inquiry) {
  const steps = inquiry.details?.steps || inquiry.steps || {};
  const current = state.user.role === 'sales'
    ? (!steps.salesAccepted ? 0 : (!steps.rdRoute ? 1 : (!steps.procSupplier ? 2 : (!steps.engModel ? 3 : (!steps.engTimes ? 4 : (!steps.procPrice ? 5 : (!steps.engPrice ? 6 : 7)))))))
    : state.user.role === 'rd' ? (steps.rdRoute ? 2 : 1)
      : state.user.role === 'procurement' ? (steps.procPrice ? 5 : 2)
        : state.user.role === 'engineering' ? (!steps.rdRoute ? 1 : (!steps.engModel ? 3 : (!steps.engTimes ? 4 : 6)))
          : 0;
  return routeNames.map(([key, label], index) => {
    const done = Boolean(steps[key]);
    const isCurrent = !done && index === current;
    return `<span class="route-stop${done ? ' is-done' : ''}${isCurrent ? ' is-current' : ''}"><span>${esc(label)}</span></span>`;
  }).join('');
}

function roleNextAction(inquiry) {
  const steps = inquiry.details?.steps || inquiry.steps || {};
  if (state.user.role === 'sales') {
    if (inquiry.status === 'new') return ['Проверете преди приемане', 'Съпоставете чертежа, входните данни и капацитета.'];
    if (inquiry.status === 'waiting') return ['Очакваме уточнение', 'Клиентът може да допълни данните през защитения линк.'];
    if (inquiry.progress >= 95) return ['Офертата е готова за преглед', 'Проверете сметката и изпратете отговора на клиента.'];
    return ['Проследете работата на отделите', 'Следващата стъпка се отключва, когато входните данни са готови.'];
  }
  if (state.user.role === 'rd') return steps.rdRoute
    ? ['Маршрутът е потвърден', 'Снабдяването и инженерите продължават по своите задачи.']
    : ['Потвърдете заготовката и маршрута', 'Инженерната работа започва след потвърждение от R&D.'];
  if (state.user.role === 'procurement') return steps.procPrice
    ? ['Цената на материала е потвърдена', 'Проверете отново при промяна на заготовката или количеството.']
    : ['Проверете доставчик, срок и цена', 'Търсенето на материал се извършва паралелно с маршрута от R&D.'];
  if (state.user.role === 'engineering') return !steps.rdRoute
    ? ['Изчаква се технологичният маршрут', 'След потвърждение от R&D ще можете да въведете времена.']
    : ['Подгответе модела и времената', 'Калкулацията се отключва след необходимите данни от снабдяването.'];
  return ['Работната карта', ''];
}

function renderTraveler(inquiry) {
  const role = state.user.role;
  const isSales = role === 'sales';
  const detail = inquiry.details || inquiry;
  const next = roleNextAction(inquiry);
  return `<article class="traveler">
    <header class="traveler-head">
      <div class="traveler-topline">
        <div><h2 class="traveler-title">${esc(inquiry.title)}</h2><p class="traveler-company">${isSales ? esc(detail.contact.company) : `Задача на отдел · ${esc(roleNames[role])}`}</p></div>
        <div class="traveler-id"><span>Работна карта</span><strong>№${inquiry.id}</strong></div>
      </div>
      <div class="traveler-stamps">${statusMarkup(inquiry.status)}<span class="stamp">Сложност <strong>${esc(complexityLabel(inquiry.complexity))}</strong></span><span class="stamp">Пълнота <strong>${inquiry.completeness}%</strong></span><span class="stamp">Прогрес <strong>${inquiry.progress}%</strong></span></div>
    </header>
    <div class="route-track" aria-label="Етапи на запитването">${routeProgress(inquiry)}</div>
    <div class="next-action"><div><h3>${esc(next[0])}</h3><p>${esc(next[1])}</p></div>    ${isSales && inquiry.progress >= 95 && !detail.steps.salesSent ? `<button class="button button-primary" type="button" data-action="send-offer" data-id="${inquiry.id}">Отбележи изпратена оферта ${icon('arrow')}</button>` : ''}</div>
    <div class="traveler-body">${isSales ? renderSalesDetail(inquiry, detail) : renderDepartmentDetail(inquiry)}</div>
  </article>`;
}

function detailRows(rows) {
  return `<dl class="detail-grid">${rows.map(([label, value]) => `<div class="detail-row"><dt>${esc(label)}</dt><dd>${value === null || value === undefined || value === '' ? '<span class="muted">Не е посочено</span>' : value}</dd></div>`).join('')}</dl>`;
}

function fileList(files, canDownload, inquiryId) {
  if (!files || !files.length) return '<p class="muted">Няма приложени файлове.</p>';
  return `<div class="file-list">${files.map((file) => canDownload && file.id
    ? `<a class="file-link" href="/api/files/${inquiryId}/${encodeURIComponent(file.id)}"><span class="document-glyph">${esc(file.name.split('.').pop())}</span><span>${esc(file.name)}</span>${icon('download')}</a>`
    : `<span class="file-chip"><span class="document-glyph">${esc(file.name.split('.').pop())}</span>${esc(file.name)}</span>`).join('')}</div>`;
}

function renderSalesDetail(inquiry, detail) {
  const contact = detail.contact || {};
  const geometry = detail.geometry || {};
  const material = detail.material || {};
  const commercial = detail.commercial || {};
  const computed = inquiry.computed || {};
  const questions = computed.questions || [];
  const history = detail.history || [];
  const messages = detail.messages || [];
  const calc = computed.calculation || {};
  const canDecide = ['new', 'waiting'].includes(detail.status);
  return `<section class="sheet-section">
    <div class="section-rule"><h3>Входни данни</h3><span>Данни за клиента и детайла</span></div>
    ${detailRows([
      ['Фирма', esc(contact.company)],
      ['Лице за контакт', esc(contact.person)],
      ['Имейл', `<a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a>`],
      ['Телефон', `<a href="tel:${esc(contact.phone)}">${esc(contact.phone)}</a>`],
      ['Количество', `${formatNumber(commercial.quantity)} бр.`],
      ['Желан срок', `${formatNumber(commercial.leadWeeks)} седмици`],
      ['Материал', esc(material.accepted || material.other || material.grade)],
      ['Размер', `Ø${formatNumber(geometry.maxDiameter)} × ${formatNumber(geometry.length)} mm`],
      ['Допуски / грапавост', `${esc(geometry.diameters)} · ${esc(detail.accuracy?.tolerance)} / Ra ${esc(detail.accuracy?.roughness)}`],
      ['Сертификат', esc(commercial.certificate)],
    ])}
  </section>
  <section class="sheet-section">
    <div class="section-rule"><h3>Чертежи и бележки</h3><span>${(detail.files || []).length} файла</span></div>
    ${fileList(detail.files, true, inquiry.id)}
    ${detail.note ? `<p>${esc(detail.note)}</p>` : ''}
    ${detail.privacy?.nda ? '<div class="notice warning">Клиентът е поискал NDA. Споделяйте чертежите само с необходимите участници.</div>' : ''}
  </section>
  ${questions.length ? `<section class="sheet-section"><div class="section-rule"><h3>Липсващи данни</h3><span>Преди решение</span></div><div class="notice warning"><ul>${questions.map((question) => `<li>${esc(question.text || question)}</li>`).join('')}</ul></div></section>` : ''}
  ${computed.capacity?.group ? `<section class="sheet-section"><div class="section-rule"><h3>Натоварване по маршрута</h3><span>Ориентир за решението</span></div><p class="notice${computed.capacity.level === 'red' ? ' warning' : ''}">Най-натоварена група: <b>${esc(computed.capacity.group.label)}</b> · ${formatNumber(computed.capacity.group.load)}%. ${computed.capacity.level === 'red' ? 'Обмислете удължен срок.' : computed.capacity.level === 'yellow' ? 'Проверете срока преди приемане.' : 'Капацитетът позволява стандартен срок.'}</p></section>` : ''}
  <section class="sheet-section">
    <div class="section-rule"><h3>Решение на търговеца</h3><span>Човекът остава отговорен за решението</span></div>
    ${detail.status === 'waiting' && detail.customerFollowup ? `<div class="notice warning">За клиента е наличен линк за допълване на липсващите данни. <button class="button button-small" type="button" data-action="copy-link" data-link="${esc(detail.customerFollowup)}">Копирай линка</button></div>` : ''}
    ${canDecide ? `<div class="action-row">
      <button class="button button-primary" data-action="decision" data-decision="accept" data-id="${inquiry.id}">Приеми</button>
      <button class="button" data-action="decision" data-decision="accept_extended" data-id="${inquiry.id}">Приеми с удължен срок</button>
      <button class="button" data-action="decision" data-decision="clarify" data-id="${inquiry.id}">Нужно уточнение</button>
      <button class="button" data-action="decision" data-decision="contact" data-id="${inquiry.id}">Личен контакт</button>
      <button class="button button-danger" data-action="decision" data-decision="reject" data-id="${inquiry.id}">Откажи</button>
    </div>` : `<p class="notice">${esc(statuses[detail.status]?.[0] || 'Запитването е в обработка')} · Решението е записано в историята.</p>`}
  </section>
  ${calc.rows?.length ? `<section class="sheet-section"><div class="section-rule"><h3>Калкулация</h3><span>${calc.ready ? 'Готова за преглед' : `Липсва: ${(calc.pending || []).map(esc).join(', ')}`}</span></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Компонент</th><th>Изчисление</th><th>€/бр.</th></tr></thead><tbody>${calc.rows.map((row) => `<tr><td>${esc(row.label)}</td><td>${esc(row.formula)}</td><td>${formatNumber(row.perPiece, 2)}</td></tr>`).join('')}</tbody></table></div>${calc.ready ? `<p class="notice success">Ориентировъчен диапазон: ${formatNumber(calc.low)}–${formatNumber(calc.high)} € / брой.</p>` : ''}</section>` : ''}
  <section class="sheet-section">
    <div class="section-rule"><h3>История и разговор</h3><span>${history.length} събития</span></div>
    <ul class="activity-list">${history.slice(-6).reverse().map((entry) => `<li><time>${formatDate(entry.at, true)}</time><span>${esc(entry.text)}</span></li>`).join('')}</ul>
    ${messages.length ? `<details><summary>Показване на съобщенията към клиента</summary><ul class="activity-list">${messages.slice(-5).reverse().map((message) => `<li><time>${formatDate(message.at, true)}</time><span><b>${esc(message.from)}</b> · ${esc(message.text)}</span></li>`).join('')}</ul></details>` : ''}
  </section>`;
}

function renderDepartmentDetail(inquiry) {
  const role = state.user.role;
  const summary = detailRows([
    ['Количество', `${formatNumber(inquiry.commercial?.quantity)} бр.`],
    ['Желан срок', `${formatNumber(inquiry.commercial?.leadWeeks)} седмици`],
    ['Материал', esc(inquiry.material?.accepted || inquiry.material?.grade || inquiry.material?.other)],
    ['Геометрия', `Ø${formatNumber(inquiry.geometry?.maxDiameter)} × ${formatNumber(inquiry.geometry?.length)} mm`],
    ['Точност', `${esc(inquiry.accuracy?.tolerance)} · Ra ${esc(inquiry.accuracy?.roughness)}`],
    ['Сертификат', esc(inquiry.commercial?.certificate)],
  ]);
  if (role === 'rd') return `${summary}<section class="sheet-section"><div class="section-rule"><h3>Чертежи за технологична проверка</h3><span>${(inquiry.files || []).length} файла</span></div>${fileList(inquiry.files, true, inquiry.id)}</section>${renderRdForm(inquiry)}`;
  if (role === 'procurement') return `${summary}${renderProcurementForm(inquiry)}`;
  if (role === 'engineering') return `${summary}<section class="sheet-section"><div class="section-rule"><h3>Чертежи за инженерна работа</h3><span>${(inquiry.files || []).length} файла</span></div>${fileList(inquiry.files, true, inquiry.id)}</section>${renderEngineeringForm(inquiry)}`;
  return '<p class="notice">Няма работни данни за тази роля.</p>';
}

function renderRdForm(inquiry) {
  const rd = inquiry.rd || {};
  const route = state.routeDraft || rd.route || [];
  const routeRows = route.map((row, index) => `<tr>
    <td>${index + 1}</td>
    <td><input data-route-index="${index}" data-route-key="op" value="${esc(row.op)}" aria-label="Операция ${index + 1}"></td>
    <td><select data-route-index="${index}" data-route-key="group" aria-label="Група машини ${index + 1}">${machineGroups.map(([key, label]) => `<option value="${key}"${row.group === key ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select></td>
    <td><input data-route-index="${index}" data-route-key="note" value="${esc(row.note || '')}" aria-label="Бележка ${index + 1}"></td>
    <td><button class="button button-small button-danger" type="button" data-action="remove-route" data-index="${index}" aria-label="Премахни операция ${index + 1}">×</button></td>
  </tr>`).join('');
  return `<section class="sheet-section"><div class="section-rule"><h3>Заготовка и технологичен маршрут</h3><span>Достъп само за R&D</span></div>
    ${inquiry.steps?.rdRoute ? '<p class="notice success">Маршрутът е потвърден. При промяна инженерните времена трябва да се въведат отново.</p>' : ''}
    <form class="department-form" data-form="rd" data-id="${inquiry.id}">
      <div class="field-grid three">
        <div class="field"><label for="blank-d">Заготовка Ø, mm</label><input id="blank-d" name="blankD" type="number" min="1" step="1" value="${esc(rd.blankD ?? '')}"></div>
        <div class="field"><label for="blank-l">Дължина, mm</label><input id="blank-l" name="blankL" type="number" min="1" step="1" value="${esc(rd.blankL ?? '')}"></div>
        <label class="field-check"><input name="confirmed" type="checkbox"${rd.confirmed ? ' checked' : ''}>Заготовката е потвърдена</label>
      </div>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>Операция</th><th>Група машини</th><th>Бележка</th><th></th></tr></thead><tbody id="route-rows">${routeRows || '<tr><td colspan="5" class="muted">Добавете първата операция към маршрута.</td></tr>'}</tbody></table></div>
      <div class="action-row"><button class="button" type="button" data-action="add-route">Добави операция</button><button class="button button-primary" type="submit" name="complete" value="false">Запази маршрута</button><button class="button" type="submit" name="complete" value="true">Потвърди и предай</button></div>
    </form>
  </section>`;
}

function renderProcurementForm(inquiry) {
  const proc = inquiry.proc || {};
  const services = proc.services || [];
  return `<section class="sheet-section"><div class="section-rule"><h3>Доставчик и материал</h3><span>Достъп само за снабдяване</span></div>
    ${inquiry.steps?.procPrice ? '<p class="notice success">Цената е потвърдена. Ако размерът на заготовката се промени, проверете я отново.</p>' : ''}
    <form class="department-form" data-form="procurement" data-id="${inquiry.id}">
      <div class="field-grid">
        <div class="field"><label for="supplier">Доставчик</label><input id="supplier" name="supplier" value="${esc(proc.supplier || '')}" required></div>
        <div class="field"><label for="delivery-weeks">Срок за доставка, седмици</label><input id="delivery-weeks" name="deliveryWeeks" type="number" min="1" step="1" value="${esc(proc.deliveryWeeks ?? '')}" required></div>
        <div class="field"><label for="price-kg">Цена на материала, €/kg</label><input id="price-kg" name="pricePerKg" type="number" min="0" step="0.01" value="${esc(proc.pricePerKg ?? '')}" required></div>
        <div class="field"><label for="cert-cost">Цена на сертификата, € / партида</label><input id="cert-cost" name="certCost" type="number" min="0" step="0.01" value="${esc(proc.certCost ?? '')}"></div>
      </div>
      <div class="section-rule"><h3>Кооперирани операции</h3><span>${services.length} услуги</span></div>
      ${services.length ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>Услуга</th><th>€/бр.</th><th>€/партида</th></tr></thead><tbody>${services.map((service, index) => `<tr><td>${esc(service.name)}</td><td><input name="service-piece-${index}" type="number" min="0" step="0.01" value="${esc(service.perPiece ?? '')}" aria-label="Цена на брой за ${esc(service.name)}"></td><td><input name="service-lot-${index}" type="number" min="0" step="0.01" value="${esc(service.perLot ?? '')}" aria-label="Цена за партида за ${esc(service.name)}"></td></tr>`).join('')}</tbody></table></div>` : '<p class="notice">В маршрута няма кооперирани операции.</p>'}
      <div class="action-row"><button class="button button-primary" type="submit" name="complete" value="false">Запази данните</button><button class="button" type="submit" name="complete" value="true">Потвърди снабдяването</button></div>
    </form>
  </section>`;
}

function renderEngineeringForm(inquiry) {
  const eng = inquiry.eng || {};
  const route = inquiry.rd?.route || [];
  const times = eng.times || [];
  const routeRows = route.map((row, index) => {
    const time = times[index] || {};
    const outsourced = row.group === 'outsourced';
    return `<tr><td>${index + 1}</td><td>${esc(row.op)}${outsourced ? '<small class="muted"> · външна услуга</small>' : ''}</td><td>${esc(machineGroups.find(([key]) => key === row.group)?.[1] || row.group)}</td>
      <td>${outsourced ? '—' : `<input name="setup-${index}" type="number" min="0" value="${esc(time.setup ?? '')}" aria-label="Настройка за ${esc(row.op)}">`}</td>
      <td>${outsourced ? '—' : `<input name="run-${index}" type="number" min="0" value="${esc(time.run ?? '')}" aria-label="Време за брой за ${esc(row.op)}">`}</td>
      <td>${outsourced ? '—' : `<input name="rate-${index}" type="number" min="0" value="${esc(time.rate ?? '')}" aria-label="Ставка за ${esc(row.op)}">`}</td></tr>`;
  }).join('');
  const calculation = inquiry.calculation || {};
  return `<section class="sheet-section"><div class="section-rule"><h3>Модел и времена</h3><span>Инженерната задача следва маршрута от R&D</span></div>
    ${!inquiry.steps?.rdRoute ? '<p class="notice warning">Очаква се потвърден маршрут от R&D. Можете да прегледате входните данни, но не и да приключите задачата.</p>' : ''}
    <form class="department-form" data-form="engineering" data-id="${inquiry.id}">
      <label class="field-check"><input name="modelReady" type="checkbox"${eng.modelReady || inquiry.steps?.engModel ? ' checked' : ''}>Моделът е готов</label>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>Операция</th><th>Група</th><th>Настройка, min</th><th>За брой, min</th><th>€/час</th></tr></thead><tbody>${routeRows || '<tr><td colspan="6">Маршрутът все още не е зададен.</td></tr>'}</tbody></table></div>
      <div class="field-grid three">
        <div class="field"><label for="eng-lead">Срок за изработка, седмици</label><input id="eng-lead" name="leadWeeks" type="number" min="1" value="${esc(eng.leadWeeks ?? '')}"></div>
        <div class="field"><label for="margin">Марж, %</label><input id="margin" name="marginPct" type="number" min="0" max="500" value="${esc(eng.marginPct ?? 20)}"></div>
        <div class="field"><label for="range">Диапазон, %</label><input id="range" name="rangePct" type="number" min="0" max="100" value="${esc(eng.rangePct ?? 10)}"></div>
      </div>
      ${calculation.rows?.length ? `<div class="notice${calculation.ready ? ' success' : ' warning'}">${calculation.ready ? `Калкулацията е готова: ${formatNumber(calculation.price, 2)} € / бр. · диапазон ${formatNumber(calculation.low)}–${formatNumber(calculation.high)} €.` : `Остава да се въведе: ${(calculation.pending || []).map(esc).join(', ')}.`}</div>` : ''}
      <div class="action-row"><button class="button" type="submit" name="step" value="model">Запази модела</button><button class="button" type="submit" name="step" value="times">Потвърди времената</button><button class="button button-primary" type="submit" name="step" value="price">Потвърди калкулацията</button></div>
    </form>
  </section>`;
}

function renderCapacityPage() {
  const content = document.getElementById('content');
  const capacity = state.workspace.capacity || [];
  content.innerHTML = `<div class="page-heading"><div><h1>Капацитет на производството</h1><p>Задайте ориентировъчното натоварване по групи машини. Търговецът използва тези стойности при избора на срок.</p></div><span class="demo-chip">Роля: производство</span></div>
    <section class="capacity-sheet">
      <div class="traveler-head"><div class="section-rule"><h2>Натоварване по групи</h2><span>Примерни стойности · 0–100%</span></div><p class="muted">До 60% — нормално · 60–85% — натоварено · над 85% — критично</p></div>
      <form id="capacity-form" class="traveler-body"><div class="capacity-grid">
        ${capacity.map((group) => `<div class="capacity-row"><label for="cap-${esc(group.key)}">${esc(group.label)}</label><input id="cap-${esc(group.key)}" name="${esc(group.key)}" type="range" min="0" max="100" step="1" value="${esc(group.load ?? 0)}" data-capacity-range><span class="capacity-value"><i class="load-mark ${group.level === 'red' ? 'red' : group.level === 'yellow' ? 'amber' : ''}"></i><output for="cap-${esc(group.key)}">${group.load === null ? '—' : `${group.load}%`}</output></span></div>`).join('')}
      </div><div class="action-row"><button class="button button-primary" type="submit">Запази капацитета</button></div></form>
    </section>`;
}

async function renderUsersPage() {
  const content = document.getElementById('content');
  content.innerHTML = `<div class="page-heading"><div><h1>Потребителски достъп</h1><p>Създавайте профили за екипа. Всяка роля има отделни API разрешения; административният профил не вижда клиентските запитвания.</p></div><span class="demo-chip">Роля: администратор</span></div><section class="traveler"><div class="traveler-body" id="users-slot"><p class="muted">Зареждаме профилите…</p></div></section>`;
  try {
    const result = await request('/api/users');
    const slot = document.getElementById('users-slot');
    if (!slot) return;
    slot.innerHTML = `<div class="section-rule"><h3>Екип</h3><span>${result.users.length} профила</span></div>
      <form id="user-form" class="user-form">
        <label>Име<input name="name" required autocomplete="name"></label>
        <label>Роля<select name="role" required>${Object.entries(roleNames).filter(([role]) => role !== 'admin').map(([role, label]) => `<option value="${role}">${esc(label)}</option>`).join('')}</select></label>
        <label>Имейл<input name="email" type="email" required autocomplete="email"></label>
        <label>Временна парола<input name="password" type="password" minlength="10" required autocomplete="new-password"></label>
        <button class="button button-primary" type="submit">Създай профил</button>
      </form>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>Служител</th><th>Имейл</th><th>Роля</th><th>Статус</th><th>Създаден</th></tr></thead><tbody>
      ${result.users.map((user) => `<tr><td><b>${esc(user.name)}</b></td><td>${esc(user.email)}</td><td>${esc(user.roleLabel)}</td><td><span class="user-status${user.active ? '' : ' inactive'}">${user.active ? 'Активен' : 'Изключен'}</span></td><td>${formatDate(user.createdAt)}</td></tr>`).join('')}
      </tbody></table></div>`;
  } catch (error) {
    showToast(error.message, true);
  }
}

function customerFormMarkup(token, record) {
  const inFollowUp = Boolean(token);
  const inquiry = record?.inquiry || {};
  const geometry = inquiry.geometry || {};
  const material = inquiry.material || {};
  return `<div class="customer-page">
    <header class="customer-topbar">${brandMarkup()}<a class="button button-small" href="/">Вход за екипа</a></header>
    ${state.customerSuccess ? successMarkup(state.customerSuccess) : `<div class="customer-heading"><h1>${inFollowUp ? `Допълване на запитване №${inquiry.id}` : 'Запитване за изработка на вал'}</h1><p>${inFollowUp ? 'Попълнете липсващите технически данни. Търговецът ще ги получи в същата работна карта.' : 'Изпратете чертежа и основните параметри. Ако не знаете технически отговор, оставете полето празно — екипът ще уточни.'}</p></div>
      <div class="customer-layout">
        <form class="customer-form-sheet" id="customer-form" data-token="${esc(token || '')}" data-completeness="${inFollowUp ? esc(inquiry.completeness?.pct ?? 0) : ''}">
          ${!inFollowUp ? `<div class="sample-fill"><div><b>Демо пример №24</b><p>Заявка на вал от „Хидро Пример ООД“. Данните са примерни.</p></div><button class="button button-small" type="button" data-action="fill-customer-sample">Зареди примерните данни</button></div><p class="visually-hidden" id="sample-fill-status" aria-live="polite"></p>` : ''}
          ${!inFollowUp ? `<section class="form-section"><h2>Контакт за отговор</h2><p>Задължителни са фирмата, лицето, имейлът и телефонът.</p><div class="field-grid">
            <div class="field"><label for="customer-company">Фирма *</label><input id="customer-company" name="company" required maxlength="160" autocomplete="organization"></div>
            <div class="field"><label for="customer-person">Лице за контакт *</label><input id="customer-person" name="person" required maxlength="120" autocomplete="name"></div>
            <div class="field"><label for="customer-email">Имейл *</label><input id="customer-email" name="email" type="email" required autocomplete="email"></div>
            <div class="field"><label for="customer-phone">Телефон *</label><input id="customer-phone" name="phone" type="tel" required autocomplete="tel"></div>
          </div></section>
          <section class="form-section"><h2>Чертеж или снимка *</h2><p>PDF, PNG, JPG, WEBP, DXF или STEP · до 5 файла · максимум 5 MB на файл.</p><div class="file-picker"><p>Прикачете чертеж, скица или снимка на детайла.</p><input type="file" name="files" accept=".pdf,.png,.jpg,.jpeg,.webp,.dxf,.step,.stp" multiple required></div><div id="selected-files" class="file-list"></div></section>` : `<section class="form-section"><h2>Текущо запитване</h2><p>${esc(inquiry.contact?.company || '')} · статус ${esc(statuses[inquiry.status]?.[0] || inquiry.status || '')}</p><p class="notice">${inquiry.completeness?.pct ?? 0}% пълно</p>${(inquiry.questions || []).length ? `<div class="notice warning"><b>Нужни уточнения</b><ul>${inquiry.questions.map((question) => `<li>${esc(question.text || question)}</li>`).join('')}</ul></div>` : '<p class="notice success">Няма отворени въпроси.</p>'}</section>`}
          <section class="form-section"><h2>Размери и геометрия</h2><p>Въведете известните размери в mm. Неизвестните може да останат празни.</p><div class="field-grid three">
            <div class="field"><label for="geometry-length">Обща дължина, mm</label><input id="geometry-length" name="length" type="number" min="1" step="0.1" value="${esc(geometry.length ?? '')}"></div>
            <div class="field"><label for="geometry-diameter">Най-голям диаметър, mm</label><input id="geometry-diameter" name="maxDiameter" type="number" min="1" step="0.1" value="${esc(geometry.maxDiameter ?? '')}"></div>
            <div class="field"><label for="geometry-diameters">Диаметри и допуски</label><input id="geometry-diameters" name="diameters" value="${esc(geometry.diameters || '')}" placeholder="напр. Ø30 h6; Ø45 h7"></div>
            <div class="field"><label for="geometry-bore">Осов отвор, Ø mm</label><input id="geometry-bore" name="boreD" type="number" min="1" step="0.1" value="${esc(geometry.boreD ?? '')}"></div>
            <div class="field"><label for="geometry-depth">Дълбочина на отвора, mm</label><input id="geometry-depth" name="boreL" type="number" min="1" step="0.1" value="${esc(geometry.boreL ?? '')}"></div>
            <div class="field"><label for="geometry-keyways">Шпонков канал</label><select id="geometry-keyways" name="keyways">${choiceOptions(geometry.keyways, [['', 'Не е посочено'], ['yes', 'Да'], ['no', 'Не'], ['unknown', 'Не знам']])}</select></div>
            <div class="field"><label for="geometry-threads">Резби</label><input id="geometry-threads" name="threads" value="${esc(geometry.threads || '')}" placeholder="напр. M30×2"></div>
            <div class="field"><label for="geometry-centers">Центрови отвори</label><select id="geometry-centers" name="centerHoles">${choiceOptions(geometry.centerHoles, [['', 'Не е посочено'], ['yes', 'Да'], ['no', 'Не'], ['unknown', 'Не знам']])}</select></div>
          </div></section>
          <section class="form-section"><h2>Материал и точност</h2><p>Ако не знаете точния клас, напишете го както е посочен в документацията.</p><div class="field-grid">
            <div class="field"><label for="material-grade">Материал</label><select id="material-grade" name="grade">${choiceOptions(material.grade, [['', 'Изберете или оставете празно'], ['C45', 'C45'], ['42CrMo4', '42CrMo4'], ['34CrNiMo6', '34CrNiMo6'], ['other', 'Друг материал']])}</select></div>
            <div class="field"><label for="material-other">Друго означение</label><input id="material-other" name="other" value="${esc(material.other || '')}" placeholder="напр. Ст45"></div>
            <div class="field"><label for="tolerance">Общ допуск</label><input id="tolerance" name="tolerance" value="${esc(inquiry.accuracy?.tolerance || '')}" placeholder="напр. IT8"></div>
            <div class="field"><label for="roughness">Грапавост Ra</label><input id="roughness" name="roughness" value="${esc(inquiry.accuracy?.roughness || '')}" placeholder="напр. 1,6"></div>
            <div class="field full"><label for="runout">Биене / допълнителни изисквания</label><input id="runout" name="runout" value="${esc(inquiry.accuracy?.runout || '')}"></div>
          </div></section>
          ${!inFollowUp ? `<section class="form-section"><h2>Обработка и количество</h2><p>Това помага на екипа да прецени срок и маршрут.</p><div class="field-grid three">
            <div class="field"><label for="heat">Термообработка</label><select id="heat" name="heat">${choiceOptions('', [['', 'Не е посочено'], ['none', 'Не'], ['qt', 'Закаляване и отвръщане'], ['induction', 'Индукционно закаляване'], ['other', 'Друга']])}</select></div>
            <div class="field"><label for="hardness">Твърдост</label><input id="hardness" name="hardness" placeholder="напр. 28–32 HRC"></div>
            <div class="field"><label for="grinding">Шлифоване</label><select id="grinding" name="grinding">${choiceOptions('', [['', 'Не е посочено'], ['yes', 'Да'], ['no', 'Не'], ['unknown', 'Не знам']])}</select></div>
            <div class="field"><label for="coating">Покритие</label><input id="coating" name="coating" placeholder="напр. цинк"></div>
            <div class="field"><label for="quantity">Количество, бр. *</label><input id="quantity" name="quantity" type="number" min="1" step="1" required></div>
            <div class="field"><label for="lead-weeks">Желан срок, седмици *</label><input id="lead-weeks" name="leadWeeks" type="number" min="1" step="1" required></div>
            <div class="field"><label for="repeat">Повторяемост</label><select id="repeat" name="repeat">${choiceOptions('once', [['once', 'Еднократна поръчка'], ['series', 'Серия'], ['yearly', 'Повтаря се ежегодно']])}</select></div>
            <div class="field"><label for="certificate">Сертификат за материала</label><select id="certificate" name="certificate">${choiceOptions('none', [['none', 'Не е необходим'], ['2.2', 'EN 10204 · 2.2'], ['3.1', 'EN 10204 · 3.1']])}</select></div>
            <div class="field"><label for="delivery">Място на доставка</label><input id="delivery" name="delivery" placeholder="Град или адрес"></div>
          </div><label class="field-check"><input name="report" type="checkbox">Необходим е контролен протокол</label></section>` : ''}
          ${!inFollowUp ? `<section class="form-section"><h2>Допълнителна информация</h2><div class="field"><label for="customer-note">Бележка</label><textarea id="customer-note" name="note" maxlength="2000" placeholder="Опишете предназначението, критичните повърхности или друг важен контекст."></textarea></div><label class="field-check"><input name="nda" type="checkbox">Нуждаем се от NDA преди преглед на чертежа</label><label class="field-check"><input name="consent" type="checkbox" required>Съгласен/на съм данните да бъдат използвани за обработка на запитването. *</label></section>` : `<section class="form-section"><h2>Уточнение</h2><div class="field"><label for="customer-note">Бележка към екипа</label><textarea id="customer-note" name="note" maxlength="2000" placeholder="Добавете отговор или допълнителен контекст.">${esc(inquiry.note || '')}</textarea></div><div class="field"><label for="followup-files">Допълнителни чертежи или документи</label><input id="followup-files" name="files" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.dxf,.step,.stp" multiple><small>До 5 файла по 5 MB. Можете да изпратите само отговор без нов файл.</small></div></section>`}
          <footer class="form-footer"><p>Използваме информацията само за оценка на производствената възможност и подготовка на отговор.</p><button class="button button-primary" type="submit">${inFollowUp ? 'Изпрати уточнението' : 'Изпрати запитването'} ${icon('arrow')}</button></footer>
        </form>
        <aside class="customer-aside"><h2>Нека започнем с известното</h2><p>Не е нужно да знаете всеки технически параметър. Чертежът и основните размери помагат на екипа да зададе точните въпроси.</p><div class="customer-progress"><span id="form-progress"></span></div><p id="form-progress-label">0% готово</p><p>Файлът се съхранява локално в демонстрацията и се вижда само от търговеца, R&D и инженерите.</p></aside>
      </div>`}
  </div>`;
}

function fillCustomerSample(form) {
  const values = {
    company: 'Хидро Пример ООД',
    person: 'Иван Петров',
    email: 'ivan.petrov@example.com',
    phone: '+359 88 000 0024',
    length: 670,
    maxDiameter: 240,
    diameters: 'Ø120 h6; Ø160 h7; отвор Ø100 H8, дълбочина 100',
    boreD: 40,
    boreL: 450,
    keyways: 'no',
    threads: 'M80×1,5, дължина 90',
    centerHoles: 'no',
    grade: 'other',
    other: 'Ст45',
    tolerance: 'IT6',
    roughness: '1.6',
    runout: '',
    heat: 'none',
    hardness: '',
    grinding: 'no',
    coating: 'Не е необходимо',
    quantity: 10,
    leadWeeks: 8,
    repeat: 'once',
    certificate: '3.1',
    delivery: '',
    note: 'Здравейте, търсим цена за 10 броя вал по приложените чертежи. Материал Ст45, срок 8 седмици.',
  };
  for (const [name, value] of Object.entries(values)) {
    const field = form.elements.namedItem(name);
    if (!field) throw new Error(`Полето „${name}“ не е намерено във формата.`);
    field.value = String(value);
  }
  for (const name of ['report', 'nda', 'consent']) {
    const field = form.elements.namedItem(name);
    if (!field) throw new Error(`Полето „${name}“ не е намерено във формата.`);
    field.checked = false;
  }
  const fileInput = form.querySelector('input[type="file"]');
  if (fileInput) fileInput.value = '';
  updateFormProgress();
  document.getElementById('sample-fill-status').textContent = 'Примерът е зареден. Прикачете свой чертеж и потвърдете съгласието преди изпращане.';
}

function choiceOptions(current, choices) {
  return choices.map(([value, label]) => `<option value="${esc(value)}"${String(current ?? '') === value ? ' selected' : ''}>${esc(label)}</option>`).join('');
}

function successMarkup(result) {
  const link = result.followUpUrl ? `${location.origin}${result.followUpUrl}` : '';
  return `<section class="success-panel" aria-live="polite">
    <span class="demo-chip">Записано локално</span>
    <h1>${result.followUpUrl ? 'Запитването е записано' : 'Уточнението е изпратено'}</h1>
    <p>${result.followUpUrl ? 'Работната карта е създадена и ще бъде прегледана от търговския екип.' : 'Новите данни са добавени към работната карта.'}</p>
    <span class="success-number">Запитване №${esc(result.id)}</span>
    <p>Пълнота на данните: <b>${esc(result.completeness?.pct ?? result.completeness)}%</b></p>
    ${link ? `<div class="notice">Запазете този линк, за да допълните техническите данни:<br><a href="${esc(link)}">${esc(link)}</a></div><button class="button" type="button" data-action="copy-link" data-link="${esc(link)}">Копирай линка</button>` : ''}
    <p><a href="/">Към началната страница</a></p>
  </section>`;
}

function renderCustomer(token = '') {
  state.customerSuccess = null;
  state.customerRecord = null;
  if (!token) {
    app.innerHTML = customerFormMarkup('', null);
    updateFormProgress();
    return;
  }
  app.innerHTML = `<div class="boot-screen"><span class="boot-mark">МИ</span><p>Зареждаме запитването…</p></div>`;
  request(`/api/customer/${encodeURIComponent(token)}`)
    .then((record) => {
      state.customerRecord = record;
      app.innerHTML = customerFormMarkup(token, record);
      updateFormProgress();
    })
    .catch((error) => {
      app.innerHTML = `<div class="customer-page">${brandMarkup()}<section class="success-panel"><h1>Линкът не е валиден</h1><p>${esc(error.message)}</p><a href="/?view=customer">Създайте ново запитване</a></section></div>`;
    });
}

function updateFormProgress() {
  const form = document.getElementById('customer-form');
  if (!form) return;
  const required = [...form.querySelectorAll('[required]')];
  const complete = required.filter((field) => field.type === 'checkbox' ? field.checked : field.type === 'file' ? field.files.length > 0 : field.value.trim() !== '');
  const isFollowUp = Boolean(form.dataset.token);
  const percent = isFollowUp ? Number(form.dataset.completeness) || 0
    : required.length ? Math.round((complete.length / required.length) * 100) : 0;
  const bar = document.getElementById('form-progress');
  const label = document.getElementById('form-progress-label');
  if (bar) bar.style.transform = `scaleX(${percent / 100})`;
  if (label) label.textContent = isFollowUp ? `${percent}% пълно запитване` : `${percent}% от задължителните полета`;
  const fileInput = form.querySelector('input[type="file"]');
  const selected = document.getElementById('selected-files');
  if (fileInput && selected) {
    selected.innerHTML = [...fileInput.files].map((file) => `<span class="file-chip"><span class="document-glyph">${esc(file.name.split('.').pop())}</span>${esc(file.name)} · ${formatNumber(file.size / 1024)} KB</span>`).join('');
  }
}

async function filePayload(files) {
  return Promise.all([...files].map((file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({
      name: file.name,
      base64: String(reader.result).split(',')[1] || '',
    });
    reader.onerror = () => reject(new Error(`Не успяхме да прочетем файла „${file.name}“.`));
    reader.readAsDataURL(file);
  })));
}

async function submitCustomer(form) {
  const data = new FormData(form);
  const token = form.dataset.token;
  const files = await filePayload(form.querySelector('input[type="file"]')?.files || []);
  const body = token ? {
    geometry: {
      length: data.get('length') || null,
      maxDiameter: data.get('maxDiameter') || null,
      diameters: data.get('diameters') || '',
      boreD: data.get('boreD') || null,
      boreL: data.get('boreL') || null,
      keyways: data.get('keyways') || '',
      threads: data.get('threads') || '',
      centerHoles: data.get('centerHoles') || '',
    },
    accuracy: { tolerance: data.get('tolerance') || '', roughness: data.get('roughness') || '', runout: data.get('runout') || '' },
    material: { grade: data.get('grade') || '', other: data.get('other') || '' },
    note: data.get('note') || '',
    files,
  } : {
    contact: { company: data.get('company'), person: data.get('person'), email: data.get('email'), phone: data.get('phone'), country: 'България' },
    geometry: {
      length: data.get('length') || null,
      maxDiameter: data.get('maxDiameter') || null,
      diameters: data.get('diameters') || '',
      boreD: data.get('boreD') || null,
      boreL: data.get('boreL') || null,
      keyways: data.get('keyways') || '',
      threads: data.get('threads') || '',
      centerHoles: data.get('centerHoles') || '',
    },
    accuracy: { tolerance: data.get('tolerance') || '', roughness: data.get('roughness') || '', runout: data.get('runout') || '' },
    material: { grade: data.get('grade') || '', other: data.get('other') || '', equivalent: '' },
    processing: { heat: data.get('heat') || '', hardness: data.get('hardness') || '', grinding: data.get('grinding') || '', coating: data.get('coating') || '' },
    commercial: {
      quantity: data.get('quantity'),
      repeat: data.get('repeat') || 'once',
      leadWeeks: data.get('leadWeeks'),
      delivery: data.get('delivery') || '',
      certificate: data.get('certificate') || 'none',
      report: data.has('report'),
    },
    privacy: { consent: data.has('consent'), nda: data.has('nda') },
    note: data.get('note') || '',
    files,
  };
  const result = await request(token ? `/api/customer/${encodeURIComponent(token)}` : '/api/customer/inquiries', {
    method: token ? 'PUT' : 'POST',
    body,
  });
  state.customerSuccess = result;
  app.innerHTML = customerFormMarkup('', null);
  const savedLink = result.followUpUrl;
  app.innerHTML = `<div class="customer-page"><header class="customer-topbar">${brandMarkup()}<a class="button button-small" href="/">Вход за екипа</a></header>${successMarkup({ ...result, followUpUrl: savedLink })}</div>`;
}

function collectRouteDraft() {
  const rows = [...document.querySelectorAll('#route-rows tr')].filter((row) => row.querySelector('[data-route-key="op"]'));
  state.routeDraft = rows.map((row) => {
    const value = (key) => row.querySelector(`[data-route-key="${key}"]`)?.value || '';
    return { op: value('op'), group: value('group'), note: value('note') };
  });
}

function selectedInquiryData() {
  const form = document.querySelector('.department-form');
  if (!form) return {};
  const data = new FormData(form);
  const result = Object.fromEntries(data.entries());
  if (state.user.role === 'rd') {
    collectRouteDraft();
    result.route = state.routeDraft;
    result.confirmed = data.has('confirmed');
  }
  if (state.user.role === 'procurement') {
    result.services = (state.inquiry.proc?.services || []).map((service, index) => ({
      name: service.name,
      perPiece: data.get(`service-piece-${index}`) || null,
      perLot: data.get(`service-lot-${index}`) || null,
      fromRoute: service.fromRoute === true,
    }));
  }
  if (state.user.role === 'engineering') {
    const route = state.inquiry.rd?.route || [];
    result.modelReady = data.has('modelReady');
    result.times = route.map((row, index) => row.group === 'outsourced' ? null : ({
      setup: data.get(`setup-${index}`) || 0,
      run: data.get(`run-${index}`) || 0,
      rate: data.get(`rate-${index}`) || 0,
    }));
  }
  return result;
}

async function selectInquiry(id) {
  state.selectedId = Number(id);
  state.routeDraft = null;
  document.querySelectorAll('.queue-item').forEach((item) => {
    const selected = Number(item.dataset.id) === state.selectedId;
    item.classList.toggle('is-selected', selected);
    item.setAttribute('aria-pressed', String(selected));
  });
  const slot = document.getElementById('traveler-slot');
  if (slot) slot.innerHTML = '<div class="traveler empty-state"><strong>Зареждаме работната карта…</strong><span>Данните се проверяват според ролята на профила.</span></div>';
  try {
    const result = await request(`/api/inquiries/${state.selectedId}`);
    state.inquiry = result.inquiry;
    const currentSlot = document.getElementById('traveler-slot');
    if (currentSlot) currentSlot.innerHTML = renderTraveler(state.inquiry);
  } catch (error) {
    state.inquiry = null;
    const currentSlot = document.getElementById('traveler-slot');
    if (currentSlot) currentSlot.innerHTML = `<div class="traveler empty-state"><strong>Не успяхме да отворим картата</strong><span>${esc(error.message)}</span></div>`;
  }
}

async function refreshWorkspace(keepId = state.selectedId) {
  state.workspace = await request('/api/workspace');
  if (keepId && !state.workspace.inquiries.some((inquiry) => inquiry.id === keepId)) {
    state.selectedId = null;
    state.inquiry = null;
  }
  if (!state.selectedId && state.workspace.inquiries.length) state.selectedId = state.workspace.inquiries[0].id;
  renderShell();
  if (state.selectedId) await selectInquiry(state.selectedId);
}

async function saveDepartment(form, submitter) {
  const id = form.dataset.id;
  const body = selectedInquiryData();
  if (state.user.role === 'rd' || state.user.role === 'procurement') {
    body.complete = submitter?.value === 'true';
  } else {
    const step = submitter?.value;
    if (step === 'model') body.modelReady = body.modelReady === true;
    if (step === 'times') body.completeTimes = true;
    if (step === 'price') body.completePrice = true;
  }
  await request(`/api/inquiries/${id}/${state.user.role}`, { method: 'POST', body });
  showToast('Промените са записани в работната карта.');
  state.routeDraft = null;
  await refreshWorkspace(id);
}

async function submitCapacity(form) {
  const groups = [...form.querySelectorAll('input[type="range"]')].map((input) => ({ key: input.name, load: Number(input.value) }));
  await request('/api/capacity', { method: 'PATCH', body: { groups } });
  showToast('Натоварването е обновено.');
  await refreshWorkspace();
}

async function submitNewUser(form) {
  const data = new FormData(form);
  await request('/api/users', {
    method: 'POST',
    body: { name: data.get('name'), role: data.get('role'), email: data.get('email'), password: data.get('password') },
  });
  showToast('Профилът е създаден.');
  await renderUsersPage();
}

document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  try {
    if (action === 'fill-login') {
      document.getElementById('login-email').value = button.dataset.email;
      document.getElementById('login-password').value = 'Demo2026!';
      document.getElementById('login-password').focus();
    } else if (action === 'fill-customer-sample') {
      const form = button.closest('#customer-form');
      if (!form) throw new Error('Клиентската форма не е намерена.');
      fillCustomerSample(form);
    } else if (action === 'navigate') {
      event.preventDefault();
      state.page = button.dataset.page;
      state.inquiry = null;
      renderShell();
      if (state.page === 'work' && state.selectedId) await selectInquiry(state.selectedId);
    } else if (action === 'logout') {
      await request('/api/logout', { method: 'POST', body: {} });
      state.user = null;
      state.csrfToken = null;
      state.workspace = null;
      state.inquiry = null;
      state.selectedId = null;
      renderLogin();
    } else if (action === 'filter') {
      state.filter = button.dataset.filter;
      renderWorkPage();
    } else if (action === 'select-inquiry') {
      await selectInquiry(button.dataset.id);
    } else if (action === 'decision') {
      const decision = button.dataset.decision;
      await request(`/api/inquiries/${button.dataset.id}/decision`, { method: 'POST', body: { decision } });
      showToast('Решението е записано.');
      await refreshWorkspace(Number(button.dataset.id));
    } else if (action === 'send-offer') {
      await request(`/api/inquiries/${button.dataset.id}/offer`, { method: 'POST', body: {} });
      showToast('Офертата е отбелязана като изпратена. Имейл не е изпратен от демонстрацията.');
      await refreshWorkspace(Number(button.dataset.id));
    } else if (action === 'add-route') {
      collectRouteDraft();
      state.routeDraft = state.routeDraft || [];
      state.routeDraft.push({ op: '', group: 'lathe', note: '' });
      const slot = document.getElementById('traveler-slot');
      if (slot) slot.innerHTML = renderTraveler(state.inquiry);
    } else if (action === 'remove-route') {
      collectRouteDraft();
      state.routeDraft.splice(Number(button.dataset.index), 1);
      const slot = document.getElementById('traveler-slot');
      if (slot) slot.innerHTML = renderTraveler(state.inquiry);
    } else if (action === 'copy-link') {
      await navigator.clipboard.writeText(new URL(button.dataset.link, location.origin).href);
      showToast('Линкът е копиран.');
    }
  } catch (error) {
    showToast(error.message, true);
  }
});

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!form.matches('form')) return;
  event.preventDefault();
  try {
    if (form.id === 'login-form') {
      const data = new FormData(form);
      const result = await request('/api/login', { method: 'POST', body: { email: data.get('email'), password: data.get('password') } });
      state.user = result.user;
      state.csrfToken = result.csrfToken;
      state.page = navByRole[state.user.role]?.[0]?.key || 'work';
      state.filter = 'all';
      await refreshWorkspace(null);
    } else if (form.id === 'customer-form') {
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      await submitCustomer(form);
    } else if (form.matches('[data-form="rd"], [data-form="procurement"], [data-form="engineering"]')) {
      await saveDepartment(form, event.submitter);
    } else if (form.id === 'capacity-form') {
      await submitCapacity(form);
    } else if (form.id === 'user-form') {
      await submitNewUser(form);
    }
  } catch (error) {
    showToast(error.message, true);
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = false;
  }
});

document.addEventListener('input', (event) => {
  if (event.target.closest('#customer-form')) updateFormProgress();
  if (event.target.matches('[data-capacity-range]')) {
    const output = document.querySelector(`output[for="${CSS.escape(event.target.id)}"]`);
    if (output) output.value = `${event.target.value}%`;
    const mark = output?.previousElementSibling;
    if (mark) mark.className = `load-mark${Number(event.target.value) > 85 ? ' red' : Number(event.target.value) > 60 ? ' amber' : ''}`;
  }
});

document.addEventListener('change', (event) => {
  if (event.target.closest('#customer-form')) updateFormProgress();
  if (event.target.matches('[data-route-index]')) collectRouteDraft();
});

async function init() {
  const params = new URLSearchParams(location.search);
  if (params.get('view') === 'customer') {
    renderCustomer(params.get('token') || '');
    return;
  }
  try {
    const session = await request('/api/me');
    if (!session.user) return renderLogin();
    state.user = session.user;
    state.csrfToken = session.csrfToken;
    state.page = navByRole[state.user.role]?.[0]?.key || 'work';
    await refreshWorkspace(null);
  } catch {
    renderLogin();
  }
}

init();
