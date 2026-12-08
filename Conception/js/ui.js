/*
 * ui.js: общи парчета за всички страници: горната лента, щампата на запитването, пътят му,
 * обобщение на данните, разговор, история, калкулация. Всеки текст от потребител минава през Rules.esc.
 */
(function () {
  'use strict';
  var R = window.Rules, E = R.esc, L = R.LABELS, NB = R.NB;
  var UI = {};

  UI.qs = function (name) { return new URLSearchParams(window.location.search).get(name); };
  UI.$ = function (sel, root) { return (root || document).querySelector(sel); };
  UI.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var toastTimer = null;
  UI.toast = function (text) {
    var old = UI.$('.toast');
    if (old) old.remove();
    var t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.textContent = text;
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.remove(); }, 3200);
  };

  UI.badge = function (text, tone, dot) {
    return '<span class="badge' + (tone ? ' badge--' + tone : '') + (dot ? ' badge--dot' : '') + '">' + E(text) + '</span>';
  };

  var STATUS_DOT = { new: 'blue', review: 'blue', waiting: 'yellow', accepted: 'green', research: 'green', pricing: 'green', sent: '', won: 'green', lost: '', rejected: 'red' };
  UI.status = function (inq) {
    var tone = STATUS_DOT[inq.status];
    return '<span class="state" data-status><i class="dot' + (tone ? ' dot--' + tone : '') + '"></i>' + E(R.STATUS[inq.status] || inq.status) + '</span>';
  };

  var CX_DOT = { low: 'green', medium: 'yellow', high: 'red' };
  UI.complexity = function (level) {
    return '<span class="state"><i class="dot dot--' + CX_DOT[level] + '"></i>' + L.complexity[level] + '</span>';
  };

  UI.priorityOf = function (inq) { return R.priorityOf(inq, Store.settings()); };
  UI.prio = function (letter) { return '<span class="prio prio--' + E(letter) + '" title="Приоритет ' + E(letter) + '">' + E(letter) + '</span>'; };

  UI.progressLine = function (pct) {
    return '<div class="progress-line"><div class="progress"><div class="progress__fill' + (pct >= 100 ? ' is-done' : '') + '" style="width:' + pct + '%"></div></div><b>' + pct + '%</b></div>';
  };

  // Колко запитвания чакат всяка роля.
  UI.counts = function () {
    var c = { sales: 0, rd: 0, proc: 0, eng: 0 };
    Store.all().forEach(function (q) {
      if (q.status === 'new' || q.status === 'review') c.sales++;
      ['sales', 'rd', 'proc', 'eng'].forEach(function (d) {
        if (R.deptState(q, d) === 'todo' && R.bucket(q.status) === 'work') c[d]++;
      });
    });
    return c;
  };

  var ROLE_URL = { client: 'inquiry.html', sales: 'dashboard.html', rd: 'departments.html?dept=rd', proc: 'departments.html?dept=proc', eng: 'departments.html?dept=eng' };

  // active: 'home' | 'client' | 'sales' | 'rd' | 'proc' | 'eng'
  UI.mountTopbar = function (active) {
    var host = document.getElementById('topbar');
    if (!host) return;
    var c = UI.counts();
    var deptCount = c.rd + c.proc + c.eng;
    var isDept = active === 'rd' || active === 'proc' || active === 'eng';
    function link(href, on, text, n) {
      return '<a href="' + href + '"' + (on ? ' class="is-active"' : '') + '>' + text + (n ? '<span class="count" title="Чакат действие">' + n + '</span>' : '') + '</a>';
    }
    function opt(key) {
      return '<option value="' + key + '"' + (active === key ? ' selected' : '') + '>' + E(L.role[key]) + (c[key] ? ' (' + c[key] + ')' : '') + '</option>';
    }
    host.innerHTML =
      '<div class="topbar">' +
        '<a class="topbar__brand" href="index.html">Входящ контрол</a>' +
        '<nav class="topbar__nav" aria-label="Страници">' +
          link('index.html', active === 'home', 'Наръчник') +
          link('inquiry.html', active === 'client', 'Форма за запитване') +
          link('dashboard.html', active === 'sales', 'Табло на търговеца', c.sales) +
          link('departments.html', isDept, 'Отдели', deptCount) +
        '</nav>' +
        '<label class="topbar__role"><span class="topbar__role-text">Гледам като</span> ' +
          '<select id="roleSwitch">' + (active === 'home' ? '<option value="" selected>изберете роля</option>' : '') +
            opt('client') + opt('sales') + opt('rd') + opt('proc') + opt('eng') +
          '</select>' +
        '</label>' +
      '</div>' +
      (Store.persistent() ? '' : '<div class="topbar-warn" role="alert">Браузърът не пази данните и промените се губят при смяна на страницата. Отворете в Chrome.</div>');
    document.getElementById('roleSwitch').addEventListener('change', function (e) {
      if (ROLE_URL[e.target.value]) window.location.href = ROLE_URL[e.target.value];
    });
  };

  // ---------- показване на стойности ----------

  var NONE = '<span class="none">не е посочено</span>';
  function txt(x) { return x === '' || x === null || x === undefined ? NONE : E(x); }
  function pick(dict, x) {
    if (x === 'unknown') return UI.badge('Не знам', 'amber');
    return x ? E(dict[x] || x) : NONE;
  }
  function mm(x) { return x > 0 ? E(R.plain(x)) + NB + 'mm' : NONE; }
  UI.txt = txt;
  UI.pick = pick;

  // Щампа: едни и същи данни на едно и също място във всяка карта.
  UI.titleBlock = function (inq) {
    var c = inq.commercial;
    function cell(label, value, cls) {
      return '<div class="tb__cell' + (cls ? ' ' + cls : '') + '"><span class="tb__label">' + label + '</span><span class="tb__value">' + value + '</span></div>';
    }
    return '<div class="tb">' +
      cell('Запитване', '№' + inq.id, 'tb__cell--main') +
      '<div class="tb__cell tb__cell--main"><span class="tb__label">Детайл</span><h1 class="tb__value">' + E(R.title(inq)) + '</h1></div>' +
      cell('Статус', UI.status(inq), 'tb__cell--status') +
      '<div class="tb__row">' +
        cell('Клиент', E(inq.contact.company || inq.contact.person) || NONE) +
        cell('Количество', c.quantity > 0 ? c.quantity + NB + 'бр.' : NONE) +
        cell('Желан срок', c.leadWeeks > 0 ? E(R.plain(c.leadWeeks)) + NB + 'седм.' : NONE) +
        cell('Материал', E(R.effectiveGrade(inq)) || NONE) +
        cell('Сложност', UI.complexity(R.complexity(inq, Store.settings()).level)) +
        cell('Приоритет', UI.prio(UI.priorityOf(inq))) +
      '</div></div>';
  };

  UI.path = function (inq) {
    return '<ol class="path" aria-label="Път на запитването">' + R.pathSteps(inq).map(function (s) {
      return '<li class="is-' + s.state + '"' + (s.state === 'current' ? ' aria-current="step"' : '') + '>' + E(s.label) + '</li>';
    }).join('') + '</ol>';
  };

  UI.kv = function (rows) {
    return '<dl class="kv">' + rows.map(function (r) { return '<dt>' + E(r[0]) + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl>';
  };

  var GROUP_TITLE = { contact: 'Контакт', geometry: 'Геометрия', accuracy: 'Точност', material: 'Материал', processing: 'Обработка', commercial: 'Количество и срок' };

  function groupRows(inq, key) {
    var g = inq.geometry, a = inq.accuracy, m = inq.material, p = inq.processing, c = inq.commercial, k = inq.contact;
    if (key === 'contact') return [['Фирма', txt(k.company)], ['Лице', txt(k.person)], ['Имейл', txt(k.email)], ['Телефон', txt(k.phone)], ['Държава', txt(k.country)]];
    if (key === 'geometry') {
      return [
        ['Обща дължина', mm(g.length)],
        ['Най-голям диаметър', g.maxDiameter > 0 ? 'Ø' + E(R.plain(g.maxDiameter)) + NB + 'mm' : NONE],
        ['Диаметри с допуск', txt(g.diameters)],
        ['Шпонкови канали', pick(L.yn, g.keyways)],
        ['Резби', txt(g.threads)],
        ['Центрови отвори допустими', pick(L.yn, g.centerHoles)],
        ['Осов отвор', g.boreD > 0 ? 'Ø' + E(R.plain(g.boreD)) + (g.boreL > 0 ? ' × ' + E(R.plain(g.boreL)) : '') + NB + 'mm' : '<span class="none">няма</span>'],
      ];
    }
    if (key === 'accuracy') return [['Най-тесен допуск', pick(L.tolerance, a.tolerance)], ['Грапавост', pick(L.roughness, a.roughness)], ['Биене', txt(a.runout)]];
    if (key === 'material') return [['Материал', txt(R.materialLabel(inq))], ['Еквивалент допустим', pick(L.yn, m.equivalent)]];
    if (key === 'processing') {
      return [
        ['Термообработка', pick(L.heat, p.heat) + (p.hardness ? ', ' + E(p.hardness) : '')],
        ['Шлифоване', pick(L.yn, p.grinding)],
        ['Покритие', pick(L.coating, p.coating)],
      ];
    }
    if (key === 'commercial') {
      return [
        ['Количество', c.quantity > 0 ? E(c.quantity) + NB + 'бр.' : NONE],
        ['Повторяемост', pick(L.repeat, c.repeat)],
        ['Желан срок', c.leadWeeks > 0 ? E(R.plain(c.leadWeeks)) + NB + 'седмици' : NONE],
        ['Доставка', txt(c.delivery)],
        ['Сертификат за материала', pick(L.certificate, c.certificate)],
        ['Контролен протокол', c.report ? 'Да' : 'Не'],
        ['NDA', inq.privacy && inq.privacy.nda ? 'Иска се' : 'Не'],
      ];
    }
    return [];
  }
  UI.groupRows = groupRows;

  UI.summary = function (inq, groups) {
    return groups.map(function (key) {
      return '<div class="kv-group"><h3>' + E(GROUP_TITLE[key]) + '</h3>' + UI.kv(groupRows(inq, key)) + '</div>';
    }).join('');
  };

  function ext(name) {
    var m = /\.([a-z0-9]+)$/i.exec(name || '');
    return m ? m[1].toUpperCase() : 'ФАЙЛ';
  }
  function kb(size) { return size > 0 ? (size >= 1048576 ? R.fmt(size / 1048576, 1) + NB + 'MB' : Math.max(1, Math.round(size / 1024)) + NB + 'KB') : ''; }

  // removable: добавя бутон за махане (само във формата)
  UI.files = function (files, removable) {
    if (!files || !files.length) return '<p class="none">Няма прикачени файлове.</p>';
    return '<ul class="files">' + files.map(function (f, i) {
      var pic = f.src ? '<img class="thumb" src="' + E(f.src) + '" alt="">' : '<span class="ext">' + E(ext(f.name)) + '</span>';
      var name = f.src ? '<a class="name" href="' + E(f.src) + '" target="_blank" rel="noopener">' + E(f.name) + '</a>' : '<span class="name">' + E(f.name) + '</span>';
      return '<li>' + pic + name + UI.badge(L.kind[f.kind] || 'Файл') + '<span class="muted small nowrap">' + kb(f.size) + '</span>' +
        (removable ? '<button type="button" data-remove="' + i + '" aria-label="Махни ' + E(f.name) + '">×</button>' : '') + '</li>';
    }).join('') + '</ul>';
  };

  UI.drawings = function (files) {
    var pics = (files || []).filter(function (f) { return f.src; });
    if (!pics.length) return UI.files(files);
    var rest = (files || []).filter(function (f) { return !f.src; });
    return '<div class="drawings">' + pics.map(function (f) {
      return '<a href="' + E(f.src) + '" target="_blank" rel="noopener" title="' + E(f.name) + '"><img src="' + E(f.src) + '" alt="' + E(f.name) + '"></a>';
    }).join('') + '</div>' + (rest.length ? UI.files(rest) : '');
  };

  UI.chat = function (inq) {
    var msgs = inq.messages || [];
    if (!msgs.length) return '<p class="empty">Още няма съобщения.</p>';
    return '<div class="chat">' + msgs.map(function (m) {
      var who = m.from === 'client' ? 'Клиент' : m.from === 'sales' ? 'Търговец' : 'Автоматично';
      return '<div class="msg msg--' + E(m.from) + '"><div class="msg__meta">' + who + ', ' + E(R.dateTimeBg(m.at)) + '</div><div class="msg__body">' + E(m.text) + '</div></div>';
    }).join('') + '</div>';
  };

  UI.timeline = function (inq) {
    var h = (inq.history || []).slice().reverse();
    if (!h.length) return '<p class="empty">Няма записи.</p>';
    return '<ul class="timeline">' + h.map(function (x) {
      return '<li><span class="when">' + E(R.dateTimeBg(x.at)) + '</span><span class="who">' + E(L.role[x.who] || x.who) + '</span><span>' + E(x.text) + '</span></li>';
    }).join('') + '</ul>';
  };

  // Осемте стъпки на прогреса като списък с отметки.
  UI.stepsTable = function (inq) {
    return '<table class="table steps-table"><thead><tr><th></th><th>Отдел</th><th>Стъпка</th><th class="num">Тегло</th></tr></thead><tbody>' +
      R.STEPS.map(function (s) {
        var done = inq.steps && inq.steps[s.key];
        return '<tr><td><span class="tick' + (done ? ' is-done' : '') + '">' + (done ? '✓' : '') + '</span></td><td>' + E(L.role[s.dept]) + '</td><td>' + E(s.label) + '</td><td class="num">' + s.weight + '%</td></tr>';
      }).join('') + '</tbody></table>';
  };

  UI.range = function (c) { return R.fmt(c.low, 0) + '-' + R.fmt(c.high, 0); };

  UI.calcTable = function (c) {
    var rows = c.rows.map(function (r) {
      return '<tr><td>' + E(r.label) + '</td><td>' + E(r.formula) + '</td><td class="num">' + R.fmt(r.perPiece, 2) + NB + '€</td></tr>';
    }).join('');
    if (!rows) rows = '<tr><td colspan="3" class="muted">Още няма въведени стойности.</td></tr>';
    var totals = '';
    if (c.rows.length) {
      totals = '<tr class="total"><td>Себестойност</td><td>' + (c.ready ? '' : '<span class="muted">непълна, липсват данни</span>') + '</td><td class="num">' + R.fmt(c.cost, 2) + NB + '€</td></tr>';
      if (c.ready) {
        totals += '<tr class="total"><td>Цена с марж ' + R.plain(c.marginPct) + '%</td><td>' + R.fmt(c.cost, 2) + ' × ' + R.fmt(1 + c.marginPct / 100, 2) + '</td><td class="num">' + R.fmt(c.price, 2) + NB + '€</td></tr>' +
          '<tr class="range"><td>Диапазон ±' + R.plain(c.rangePct) + '% към клиента</td><td>' + R.fmt(c.price * (1 - c.rangePct / 100), 2) + ' до ' + R.fmt(c.price * (1 + c.rangePct / 100), 2) + ', закръглено</td><td class="num">≈ ' + UI.range(c) + NB + '€</td></tr>';
      }
    }
    return '<div class="table-scroll"><table class="table"><thead><tr><th>Позиция</th><th>Сметка</th><th class="num">На брой</th></tr></thead><tbody>' + rows + totals + '</tbody></table></div>';
  };

  window.UI = UI;
})();
