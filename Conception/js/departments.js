/*
 * departments.js: изглед за R&D, снабдяване и инженери (точка 7 от концепцията).
 * В картата са задачите на отдела като номерирани стъпки, а до тях са входните му данни.
 */
(function () {
  'use strict';
  var R = window.Rules, E = R.esc, L = R.LABELS, NB = R.NB, $ = UI.$;
  var settings = Store.settings();
  var DEPTS = [['rd', 'R&D'], ['proc', 'Снабдяване'], ['eng', 'Инженери']];
  var LIST_STATE = { todo: ['Чака мен', 'yellow'], wait: ['Чака R&D', ''], done: ['Готово', 'green'] };
  var TASK_STATE = { done: 'Готово', current: 'Сега', todo: 'Предстои', locked: 'Чака R&D' };
  var state = { dept: 'rd', id: null };

  function current() { return state.id ? Store.get(state.id) : null; }
  function closed(q) { return ['sent', 'won', 'lost'].indexOf(q.status) !== -1; }
  function group(key) { return settings.groups.filter(function (x) { return x.key === key; })[0]; }
  function groupLabel(key) { var g = group(key); return g ? g.label : key; }
  function groupRate(key) { var g = group(key); return g ? g.rate : 0; }
  function numVal(v) { return v === null || v === undefined || v === '' ? '' : R.plain(v); }
  function dis(cond) { return cond ? ' disabled' : ''; }

  function items() {
    var order = { todo: 0, wait: 1, done: 2 };
    var list = Store.all().filter(function (q) { return R.deptState(q, state.dept) !== 'none'; });
    return R.sortInquiries(list, 'priority', settings).sort(function (a, b) {
      return order[R.deptState(a, state.dept)] - order[R.deptState(b, state.dept)];
    });
  }

  // ---------- ляво ----------

  function renderTabs() {
    var c = UI.counts();
    $('#deptTabs').innerHTML = DEPTS.map(function (d) {
      return '<a class="dept-tab' + (state.dept === d[0] ? ' is-on' : '') + '" href="departments.html?dept=' + d[0] + (state.id ? '&amp;id=' + state.id : '') + '">' + E(d[1]) + (c[d[0]] ? '<span class="n" title="Чакат действие">' + c[d[0]] + '</span>' : '') + '</a>';
    }).join('');
  }

  function renderList() {
    var list = items();
    $('#listCount').textContent = list.length + (list.length === 1 ? ' запитване' : ' запитвания');
    $('#list').innerHTML = list.length ? list.map(function (q) {
      var ds = LIST_STATE[R.deptState(q, state.dept)];
      var pct = R.progress(q);
      var hasAlert = (q.alerts || []).some(function (a) { return a.dept === state.dept; });
      return '<li><button type="button" class="inq' + (q.id === state.id ? ' is-on' : '') + '" data-id="' + q.id + '">' +
        '<span class="inq__title"><span>№' + q.id + '</span>' + E(R.title(q)) + '</span>' +
        UI.prio(R.priorityOf(q, settings)) +
        '<span class="inq__client">' + E(q.contact.company || 'Клиент') + ', ' + (q.commercial.quantity || '?') + NB + 'бр.</span>' +
        '<span class="inq__state"><span class="state"><i class="dot' + (ds[1] ? ' dot--' + ds[1] : '') + '"></i>' + ds[0] + '</span>' + (hasAlert ? '<span class="inq__flag">има промяна</span>' : '') + '</span>' +
        '<span class="progress" title="Прогрес ' + pct + '%"><span class="progress__fill' + (pct >= 100 ? ' is-done' : '') + '" style="display:block;width:' + pct + '%"></span></span>' +
        '</button></li>';
    }).join('') : '<li class="empty">Няма приети запитвания.</li>';
  }

  // ---------- общи парчета ----------

  function blankLine(q) {
    var b = R.blank(q);
    if (!b) return '<span class="none">няма размери</span>';
    return 'прът Ø' + R.plain(b.d) + ' × ' + R.plain(b.l) + NB + 'mm, около ' + R.fmt(b.massKg, b.massKg < 20 ? 1 : 0) + NB + 'kg на брой' + (q.rd.confirmed ? ' (потвърдена от R&amp;D)' : ' (предложена от приложението)');
  }

  function outsourcedList(q) {
    var route = q.rd.route || [];
    if (route.length) {
      var names = route.filter(function (r) { return r.group === 'outsourced'; }).map(function (r) { return E(r.op) + (r.note ? ' (' + E(r.note) + ')' : ''); });
      return names.length ? names.join('; ') : '<span class="none">няма</span>';
    }
    var guess = [];
    var p = q.processing;
    if (p.heat && p.heat !== 'none' && p.heat !== 'unknown') guess.push(E(L.heat[p.heat]) + (p.hardness ? ', ' + E(p.hardness) : ''));
    if (p.coating && p.coating !== 'none' && p.coating !== 'unknown') guess.push(E(L.coating[p.coating]));
    return guess.length ? guess.join('; ') + ' <span class="muted">(по формата, още няма маршрут)</span>' : '<span class="none">още няма маршрут</span>';
  }

  function routeTable(q) {
    var route = q.rd.route || [];
    if (!route.length) return '<p class="muted">Още няма маршрут.</p>';
    return '<div class="table-scroll"><table class="table"><thead><tr><th>№</th><th>Операция</th><th>Група машини</th></tr></thead><tbody>' +
      route.map(function (r, i) { return '<tr><td>' + (i + 1) + '</td><td>' + E(r.op) + (r.note ? '<br><span class="muted small">' + E(r.note) + '</span>' : '') + '</td><td>' + E(groupLabel(r.group)) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }

  // Една задача на отдела: номер в кръгче, име, състояние, полета, бутон.
  function task(n, title, st, body, foot) {
    return '<section class="task is-' + st + '"><div class="task__head"><span class="balloon">' + (st === 'done' ? '✓' : n) + '</span><h2>' + title + '</h2><span class="task__state">' + TASK_STATE[st] + '</span></div>' +
      '<div class="task__body">' + body + '</div>' + (foot ? '<div class="task__foot">' + foot + '</div>' : '') + '</section>';
  }

  // първата неготова задача е „Сега“, следващите са „Предстои“
  function taskStates(done) {
    var seenCurrent = false;
    return done.map(function (d) {
      if (d) return 'done';
      if (!seenCurrent) { seenCurrent = true; return 'current'; }
      return 'todo';
    });
  }

  function stepFoot(q, key, label, st) {
    if (closed(q)) return '';
    if (q.steps[key]) return '<button type="button" class="btn btn--small" data-reopen="' + key + '">Отвори отново</button>';
    return '<button type="button" class="btn' + (st === 'current' ? ' btn--primary' : '') + '" data-step="' + key + '">' + E(label) + '</button>';
  }

  // ---------- R&D ----------

  function rdRef(q) {
    var a = R.autoCheck(q, settings);
    var signals = [];
    signals.push('<li class="' + (a.complexity.level === 'high' ? 'is-bad' : a.complexity.level === 'medium' ? 'is-warn' : 'is-ok') + '">Сложност ' + L.complexity[a.complexity.level].toLowerCase() + (a.complexity.reasons.length ? ': ' + E(a.complexity.reasons.join('; ')) : '') + '.</li>');
    if (a.hardToSource) signals.push('<li class="is-bad">' + E(a.hardToSource) + '</li>');
    a.flags.forEach(function (f) { signals.push('<li class="is-warn">' + E(f) + '</li>'); });
    R.CHECKLIST.forEach(function (c) { if ((q.checklist || {})[c.key] === false) signals.push('<li class="is-warn">Чертеж: липсва „' + E(c.label.replace(/^Има /, '').replace(/^Всички /, 'всички ')) + '“.</li>'); });
    return '<div class="kv-group"><h3>Чертежи' + (q.revision ? ', ревизия ' + E(q.revision) : '') + '</h3>' + UI.drawings(q.files) + '</div>' +
      '<div class="kv-group"><h3>Сигнали от проверката</h3><ul class="signals" style="margin-top:0">' + signals.join('') + '</ul></div>' +
      UI.summary(q, ['geometry', 'accuracy', 'material', 'processing']) +
      '<div class="kv-group"><h3>Количество</h3>' + UI.kv([['Количество', (q.commercial.quantity || '?') + NB + 'бр.'], ['Повторяемост', UI.pick(L.repeat, q.commercial.repeat)]]) + '</div>';
  }

  function rdTasks(q) {
    var c = closed(q);
    var lock = q.steps.rdRoute || c;
    var st = taskStates([!!q.rd.confirmed, !!q.steps.rdRoute]);
    var b = R.blank(q);
    var route = q.rd.route || [];
    var rows = route.map(function (r, i) {
      return '<tr class="route-row"><td>' + (i + 1) + '</td>' +
        '<td><input type="text" list="ops" value="' + E(r.op) + '" data-route="op" data-i="' + i + '" aria-label="Операция ' + (i + 1) + '"' + dis(lock) + '></td>' +
        '<td><select data-route="group" data-i="' + i + '" aria-label="Група машини за операция ' + (i + 1) + '"' + dis(lock) + '>' + settings.groups.map(function (g) { return '<option value="' + g.key + '"' + (g.key === r.group ? ' selected' : '') + '>' + E(g.label) + '</option>'; }).join('') + '</select></td>' +
        '<td><input type="text" value="' + E(r.note || '') + '" data-route="note" data-i="' + i + '" aria-label="Бележка за операция ' + (i + 1) + '"' + dis(lock) + '></td>' +
        '<td>' + (lock ? '' : '<button type="button" class="icon-btn" data-remove-op="' + i + '" aria-label="Махни операция ' + (i + 1) + '">×</button>') + '</td></tr>';
    }).join('');

    var t1 = task(1, 'Заготовка', st[0],
      '<div class="inline-fields">' +
        '<div class="field"><label for="blankD">Диаметър на пръта, mm</label><input type="text" inputmode="decimal" id="blankD" data-blank="d" value="' + (b ? numVal(b.d) : '') + '"' + dis(c) + '></div>' +
        '<div class="field"><label for="blankL">Дължина, mm</label><input type="text" inputmode="decimal" id="blankL" data-blank="l" value="' + (b ? numVal(b.l) : '') + '"' + dis(c) + '></div>' +
      '</div><p id="blankInfo">' + blankLine(q) + '</p>',
      c || q.rd.confirmed ? '' : '<button type="button" class="btn' + (st[0] === 'current' ? ' btn--primary' : '') + '" data-act="confirmBlank">Потвърди заготовката</button>');

    var t2 = task(2, 'Маршрут', st[1],
      '<div class="table-scroll"><table class="table"><thead><tr><th>№</th><th>Операция</th><th>Група машини</th><th>Бележка</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="5" class="muted">Още няма операции.</td></tr>') + '</tbody></table></div>' +
      (lock ? '' : '<div class="btn-row" style="margin:10px 0 16px"><button type="button" class="btn btn--small" data-act="addOp">Добави операция</button><button type="button" class="btn btn--small" data-act="suggest">Предложи маршрут</button></div>') +
      '<div class="field" style="margin-top:14px"><label for="rdNote">Бележка към колегите</label><textarea id="rdNote" data-f="rd.note"' + dis(c) + '>' + E(q.rd.note || '') + '</textarea></div>',
      stepFoot(q, 'rdRoute', 'Маршрутът е готов', st[1]));
    return t1 + t2;
  }

  // ---------- Снабдяване ----------

  function procRef(q) {
    var a = R.autoCheck(q, settings);
    var b = R.blank(q);
    var qty = q.commercial.quantity;
    return (a.hardToSource ? '<div class="notice notice--red" style="margin-bottom:14px">' + E(a.hardToSource) + '</div>' : '') + UI.kv([
      ['Материал', UI.txt(R.materialLabel(q))],
      ['Еквивалент допустим', UI.pick(L.yn, q.material.equivalent)],
      ['Заготовка', blankLine(q)],
      ['Общо материал', b && qty > 0 ? 'около ' + R.fmt(b.massKg * qty, 0) + NB + 'kg за ' + qty + NB + 'бр.' : UI.txt('')],
      ['Количество', (qty || '?') + NB + 'бр.'],
      ['Желан срок на клиента', q.commercial.leadWeeks ? R.plain(q.commercial.leadWeeks) + NB + 'седмици' : UI.txt('')],
      ['Сертификат за материала', UI.pick(L.certificate, q.commercial.certificate)],
      ['Кооперирани операции', outsourcedList(q)],
    ]);
  }

  function matInfo(q) {
    var b = R.blank(q), p = q.proc.pricePerKg;
    if (!b) return '';
    if (!(p > 0)) return 'Материал на брой: около ' + R.fmt(b.massKg, b.massKg < 20 ? 2 : 0) + NB + 'kg.';
    return 'Материал на брой: ' + R.fmt(b.massKg, b.massKg < 20 ? 2 : 0) + NB + 'kg × ' + R.fmt(p, 2) + NB + '€/kg = ' + R.fmt(b.massKg * p, 2) + NB + '€';
  }

  function procTasks(q) {
    var c = closed(q);
    var lockS = q.steps.procSupplier || c, lockP = q.steps.procPrice || c;
    var st = taskStates([!!q.steps.procSupplier, !!q.steps.procPrice]);
    var needCert = q.commercial.certificate && q.commercial.certificate !== 'none';
    var rows = (q.proc.services || []).map(function (s, i) {
      return '<tr><td><input type="text" value="' + E(s.name) + '" data-svc="name" data-i="' + i + '" aria-label="Услуга ' + (i + 1) + '"' + dis(lockP) + '></td>' +
        '<td><input type="text" inputmode="decimal" value="' + numVal(s.perPiece) + '" data-svc="perPiece" data-i="' + i + '" aria-label="Цена на брой за услуга ' + (i + 1) + '"' + dis(lockP) + '></td>' +
        '<td><input type="text" inputmode="decimal" value="' + numVal(s.perLot) + '" data-svc="perLot" data-i="' + i + '" aria-label="Цена за партидата за услуга ' + (i + 1) + '"' + dis(lockP) + '></td>' +
        '<td>' + (lockP ? '' : '<button type="button" class="icon-btn" data-remove-svc="' + i + '" aria-label="Махни услуга ' + (i + 1) + '">×</button>') + '</td></tr>';
    }).join('');

    var t1 = task(1, 'Доставчик и срок', st[0],
      '<div class="inline-fields">' +
        '<div class="field"><label for="supplier">Доставчик</label><input type="text" id="supplier" data-f="proc.supplier" value="' + E(q.proc.supplier || '') + '"' + dis(lockS) + '></div>' +
        '<div class="field"><label for="deliveryWeeks">Срок на доставка, седмици</label><input type="text" inputmode="decimal" id="deliveryWeeks" data-f="proc.deliveryWeeks" data-num value="' + numVal(q.proc.deliveryWeeks) + '"' + dis(lockS) + '></div>' +
      '</div>',
      stepFoot(q, 'procSupplier', 'Доставчикът и срокът са готови', st[0]));

    var t2 = task(2, 'Цени', st[1],
      '<div class="inline-fields">' +
        '<div class="field"><label for="pricePerKg">Цена на материала, €/kg</label><input type="text" inputmode="decimal" id="pricePerKg" data-f="proc.pricePerKg" data-num value="' + numVal(q.proc.pricePerKg) + '"' + dis(lockP) + '></div>' +
        (needCert ? '<div class="field"><label for="certCost">' + E(L.certificate[q.commercial.certificate]) + ', € за партидата</label><input type="text" inputmode="decimal" id="certCost" data-f="proc.certCost" data-num value="' + numVal(q.proc.certCost) + '"' + dis(lockP) + '></div>' : '') +
      '</div><p id="matInfo">' + matInfo(q) + '</p>' +
      '<h3 style="margin:16px 0 6px">Външни услуги и подизпълнители</h3>' +
      '<div class="table-scroll"><table class="table"><thead><tr><th>Услуга</th><th>€ на брой</th><th>€ за партидата</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="4" class="muted">Няма.</td></tr>') + '</tbody></table></div>' +
      (lockP ? '' : '<div class="btn-row" style="margin:10px 0 16px"><button type="button" class="btn btn--small" data-act="addSvc">Добави услуга</button></div>') +
      '<div class="field" style="margin-top:14px"><label for="procNote">Бележка към колегите</label><textarea id="procNote" data-f="proc.note"' + dis(c) + '>' + E(q.proc.note || '') + '</textarea></div>',
      stepFoot(q, 'procPrice', 'Цените са готови', st[1]));
    return t1 + t2;
  }

  // ---------- Инженери ----------

  function engRef(q) {
    var p = q.proc;
    var services = (p.services || []).map(function (s) {
      var parts = [];
      if (s.perPiece > 0) parts.push(R.plain(s.perPiece) + NB + '€ на брой');
      if (s.perLot > 0) parts.push(R.plain(s.perLot) + NB + '€ за партидата');
      return E(s.name) + ': ' + (parts.length ? parts.join(' + ') : '<span class="none">чака цена</span>');
    });
    return '<div class="kv-group"><h3>Чертежи' + (q.revision ? ', ревизия ' + E(q.revision) : '') + '</h3>' + UI.drawings(q.files) + '</div>' +
      '<div class="kv-group"><h3>Маршрут от R&amp;D</h3><p style="margin:0 0 8px">Заготовка: ' + blankLine(q) + '.</p>' + routeTable(q) +
        (q.rd.note ? '<p class="small muted" style="margin-top:8px">' + E(q.rd.note) + '</p>' : '') + '</div>' +
      '<div class="kv-group"><h3>Цени от снабдяването</h3>' + UI.kv([
        ['Материал', UI.txt(R.materialLabel(q))],
        ['Цена на материала', p.pricePerKg > 0 ? R.fmt(p.pricePerKg, 2) + NB + '€/kg' : '<span class="none">чака снабдяването</span>'],
        ['Външни услуги', services.length ? services.join('<br>') : '<span class="none">няма</span>'],
        ['Срок на доставка', p.deliveryWeeks > 0 ? R.plain(p.deliveryWeeks) + NB + 'седм.' : '<span class="none">чака снабдяването</span>'],
      ]) + '</div>' +
      '<div class="kv-group"><h3>Количество и контрол</h3>' + UI.kv([
        ['Количество', (q.commercial.quantity || '?') + NB + 'бр., ' + (L.repeat[q.commercial.repeat] || '').toLowerCase()],
        ['Желан срок на клиента', q.commercial.leadWeeks ? R.plain(q.commercial.leadWeeks) + NB + 'седмици' : UI.txt('')],
        ['Най-тесен допуск', UI.pick(L.tolerance, q.accuracy.tolerance)],
        ['Грапавост', UI.pick(L.roughness, q.accuracy.roughness)],
        ['Биене', UI.txt(q.accuracy.runout)],
        ['Контролен протокол', q.commercial.report ? 'Да' : 'Не'],
      ]) + '</div>';
  }

  function ensureTimes(q) {
    var route = q.rd.route || [];
    q.eng.times = q.eng.times || [];
    route.forEach(function (r, i) {
      if (r.group !== 'outsourced' && !q.eng.times[i]) q.eng.times[i] = { setup: null, run: null, rate: groupRate(r.group) || null };
      if (q.eng.times[i] === undefined) q.eng.times[i] = null;
    });
  }

  function calcBox(q) {
    var c = R.calc(q);
    return UI.calcTable(c) + (c.pending.length ? '<p class="small muted" style="margin-top:8px">Още липсва: ' + E(c.pending.join(', ')) + '.</p>' : '');
  }

  function engTasks(q) {
    if (!q.steps.rdRoute) {
      return task(1, 'Модел, времена и цена', 'locked', '<p>Инженерите започват, когато R&amp;D отбележи маршрута като готов.</p>', '');
    }
    ensureTimes(q);
    var c = closed(q);
    var lockT = q.steps.engTimes || c, lockP = q.steps.engPrice || c;
    var st = taskStates([!!q.steps.engModel, !!q.steps.engTimes, !!q.steps.engPrice]);
    var rows = q.rd.route.map(function (r, i) {
      if (r.group === 'outsourced') return '<tr><td>' + (i + 1) + '. ' + E(r.op) + '</td><td colspan="3" class="muted">кооперирана, цената идва от снабдяването</td></tr>';
      var t = q.eng.times[i] || {};
      return '<tr><td>' + (i + 1) + '. ' + E(r.op) + '<br><span class="muted small">' + E(groupLabel(r.group)) + '</span></td>' +
        '<td><input type="text" inputmode="decimal" value="' + numVal(t.setup) + '" data-time="setup" data-i="' + i + '" aria-label="Настройка в минути за ' + E(r.op) + '"' + dis(lockT) + '></td>' +
        '<td><input type="text" inputmode="decimal" value="' + numVal(t.run) + '" data-time="run" data-i="' + i + '" aria-label="Време за един брой в минути за ' + E(r.op) + '"' + dis(lockT) + '></td>' +
        '<td><input type="text" inputmode="decimal" value="' + numVal(t.rate) + '" data-time="rate" data-i="' + i + '" aria-label="Ставка в евро на час за ' + E(r.op) + '"' + dis(lockT) + '></td></tr>';
    }).join('');

    var t1 = task(1, 'Модел', st[0], '<p>Моделът се прави по чертежите и маршрута от „Входни данни“.</p>', stepFoot(q, 'engModel', 'Моделът е готов', st[0]));
    var t2 = task(2, 'Време по операции', st[1],
      '<div class="table-scroll"><table class="table"><thead><tr><th>Операция</th><th>Настройка, мин</th><th>За един брой, мин</th><th>Ставка, €/ч</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="muted small" style="margin-top:8px">Сметка: (настройка / ' + (q.commercial.quantity || '?') + NB + 'бр. + време за брой) × ставка.</p>',
      stepFoot(q, 'engTimes', 'Времената са готови', st[1]));
    var t3 = task(3, 'Цена', st[2],
      '<div id="calcBox">' + calcBox(q) + '</div>' +
      '<div class="inline-fields" style="margin-top:16px">' +
        '<div class="field"><label for="marginPct">Марж, %</label><input type="text" inputmode="decimal" id="marginPct" data-f="eng.marginPct" data-num value="' + numVal(q.eng.marginPct) + '"' + dis(lockP) + '></div>' +
        '<div class="field"><label for="rangePct">Диапазон, ± %</label><input type="text" inputmode="decimal" id="rangePct" data-f="eng.rangePct" data-num value="' + numVal(q.eng.rangePct) + '"' + dis(lockP) + '></div>' +
        '<div class="field"><label for="leadWeeks">Срок за изработка, седмици</label><input type="text" inputmode="decimal" id="leadWeeks" data-f="eng.leadWeeks" data-num value="' + numVal(q.eng.leadWeeks) + '"' + dis(lockP) + '></div>' +
      '</div>',
      stepFoot(q, 'engPrice', 'Цената е готова', st[2]));
    return t1 + t2 + t3;
  }

  // ---------- карта ----------

  function headHtml(q) {
    return UI.titleBlock(q) + '<div style="margin-top:14px">' + UI.progressLine(R.progress(q)) + '</div>';
  }

  function renderDetail() {
    var q = current();
    var host = $('#detail');
    if (!q) { host.innerHTML = '<p class="empty">Изберете запитване от списъка. Тук идват запитванията, които търговецът е приел.</p>'; return; }
    var alerts = (q.alerts || []).filter(function (a) { return a.dept === state.dept; });
    var tasks = state.dept === 'rd' ? rdTasks(q) : state.dept === 'proc' ? procTasks(q) : engTasks(q);
    var ref = state.dept === 'rd' ? rdRef(q) : state.dept === 'proc' ? procRef(q) : engRef(q);
    host.innerHTML =
      '<div id="head">' + headHtml(q) + '</div>' +
      (closed(q) ? '<div class="notice" style="margin-top:14px">Офертата е изпратена, само за преглед.</div>' : '') +
      (alerts.length ? '<div class="notice notice--amber" style="margin-top:14px"><b>Промени от други отдели</b><ul>' + alerts.map(function (a) { return '<li>' + E(a.text) + ' <span class="small">(' + E(R.dateTimeBg(a.at)) + ')</span></li>'; }).join('') + '</ul><div class="btn-row" style="margin-top:8px"><button type="button" class="btn btn--small" data-act="seen">Видях</button></div></div>' : '') +
      '<div class="work-layout"><div class="tasks">' + tasks + '</div><aside class="ref"><h2>Входни данни</h2>' + ref + '</aside></div>' +
      '<div class="folds"><details class="fold"><summary>Цялата карта<span class="sum">данни, разговор, история</span></summary><div class="fold__body">' +
        '<div class="cols"><div>' + UI.summary(q, ['geometry', 'accuracy', 'material']) + '</div><div>' + UI.summary(q, ['processing', 'commercial']) + '</div></div>' +
        '<h3 style="margin:20px 0 8px">Разговор с клиента</h3>' + UI.chat(q) +
        '<h3 style="margin:20px 0 8px">История</h3>' + UI.timeline(q) +
      '</div></details></div>';
  }

  function renderAll() {
    UI.mountTopbar(state.dept);
    renderTabs();
    renderList();
    renderDetail();
    try { window.history.replaceState(null, '', 'departments.html?dept=' + state.dept + (state.id ? '&id=' + state.id : '')); } catch (e) { /* от диска адресът не се сменя */ }
  }

  // Обновява само изчислените части, без да пипа полетата, в които човек пише.
  function refreshDerived() {
    var q = current();
    if (!q) return;
    var el;
    if ((el = $('#head'))) el.innerHTML = headHtml(q);
    if ((el = $('#blankInfo'))) el.innerHTML = blankLine(q);
    if ((el = $('#matInfo'))) el.innerHTML = matInfo(q);
    if ((el = $('#calcBox'))) el.innerHTML = calcBox(q);
    UI.mountTopbar(state.dept);
    renderTabs();
    renderList();
  }

  function save(q) {
    if (R.bucket(q.status) === 'work') q.status = R.workStatus(q);
    Store.put(q);
  }

  // ---------- действия ----------

  var STEP_DONE = {
    rdRoute: function (q) { return 'Маршрутът е готов (' + q.rd.route.length + ' операции).'; },
    procSupplier: function (q) { return 'Доставчик и срок: ' + q.proc.supplier + ', ' + R.plain(q.proc.deliveryWeeks) + ' седм.'; },
    procPrice: function (q) { return 'Цена на материала ' + R.fmt(q.proc.pricePerKg, 2) + ' €/kg' + (q.proc.services.length ? ', външни услуги: ' + q.proc.services.map(function (s) { return s.name; }).join(', ') : '') + '.'; },
    engModel: function () { return 'Моделът е готов.'; },
    engTimes: function () { return 'Времената по операции са въведени.'; },
    engPrice: function (q) { var c = R.calc(q); return 'Цената е готова: ' + R.fmt(c.price, 2) + ' € на брой, диапазон ' + UI.range(c) + ' €.'; },
  };
  var STEP_DEPT = { rdRoute: 'rd', procSupplier: 'proc', procPrice: 'proc', engModel: 'eng', engTimes: 'eng', engPrice: 'eng' };

  function invalidate(q, keys, dept, text) {
    if (R.invalidate(q, keys).length) Store.alertDept(q, dept, text);
  }

  function completeStep(key) {
    var q = current();
    var check = R.canComplete(q, key);
    if (!check.ok) { UI.toast(check.why); return; }
    q.steps[key] = true;
    if (key === 'rdRoute') {
      // кооперираните операции отиват при снабдяването за цена, а махнатите се махат и оттам
      var sync = R.syncServices(q);
      sync.added.forEach(function (n) { Store.alertDept(q, 'proc', 'R&D добави кооперирана операция „' + n + '“. Нужна е цена.'); });
      sync.removed.forEach(function (n) { Store.alertDept(q, 'proc', 'R&D махна кооперираната операция „' + n + '“.'); });
      if (sync.added.length) invalidate(q, ['procPrice'], 'proc', 'Цените трябва да се потвърдят отново заради новата операция.');
      ensureTimes(q);
      Store.alertDept(q, 'eng', 'Маршрутът от R&D е готов.');
    }
    Store.log(q, STEP_DEPT[key], STEP_DONE[key](q));
    save(q);
    renderAll();
    UI.toast(R.nextStep(q) === 'offer' ? 'Всички отдели са готови. Търговецът може да изпрати офертата.' : 'Отбелязано. Прогрес ' + R.progress(q) + '%.');
  }

  function reopenStep(key) {
    var q = current();
    q.steps[key] = false;
    if (key === 'rdRoute') invalidate(q, ['engTimes', 'engPrice'], 'eng', 'R&D отвори маршрута за промяна. Времената и цената трябва да се потвърдят отново.');
    if (key === 'procPrice') invalidate(q, ['engPrice'], 'eng', 'Снабдяването отвори цените за промяна. Цената трябва да се потвърди отново.');
    if (key === 'engTimes') invalidate(q, ['engPrice'], 'eng', 'Времената са отворени за промяна. Цената трябва да се потвърди отново.');
    Store.log(q, STEP_DEPT[key], 'Отворено отново: „' + R.STEPS.filter(function (s) { return s.key === key; })[0].label + '“.');
    save(q);
    renderAll();
  }

  function setPath(obj, path, value) {
    var keys = path.split('.');
    var last = keys.pop();
    keys.reduce(function (o, k) { return o[k]; }, obj)[last] = value;
  }

  document.addEventListener('click', function (e) {
    var t = e.target, el;
    if ((el = t.closest('.inq[data-id]'))) { state.id = Number(el.getAttribute('data-id')); renderAll(); if (window.innerWidth < 1100) $('#detail').scrollIntoView({ behavior: 'smooth' }); return; }
    var q = current();
    if (!q) return;
    if ((el = t.closest('[data-step]'))) { completeStep(el.getAttribute('data-step')); return; }
    if ((el = t.closest('[data-reopen]'))) { reopenStep(el.getAttribute('data-reopen')); return; }
    if ((el = t.closest('[data-remove-op]'))) { R.routeRemove(q, Number(el.getAttribute('data-remove-op'))); save(q); renderAll(); return; }
    if ((el = t.closest('[data-remove-svc]'))) { q.proc.services.splice(Number(el.getAttribute('data-remove-svc')), 1); save(q); renderAll(); return; }
    if ((el = t.closest('[data-act]'))) {
      var act = el.getAttribute('data-act');
      if (act === 'addOp') { R.routeAdd(q, { op: '', group: 'lathe', note: '' }); save(q); renderAll(); var inputs = UI.$$('[data-route="op"]'); if (inputs.length) inputs[inputs.length - 1].focus(); }
      if (act === 'suggest') {
        if (q.rd.route.length && !window.confirm('Сегашният маршрут ще се замени с предложения. Продължаваме ли?')) return;
        R.routeSet(q, R.suggestRoute(q, settings));
        save(q); renderAll(); UI.toast('Маршрутът е предложен по данните от формата.');
      }
      if (act === 'addSvc') { q.proc.services.push({ name: '', perPiece: null, perLot: null }); save(q); renderAll(); var s = UI.$$('[data-svc="name"]'); if (s.length) s[s.length - 1].focus(); }
      if (act === 'confirmBlank') {
        var b = R.blank(q);
        if (!b) { UI.toast('Въведете диаметър и дължина на заготовката.'); return; }
        q.rd.blankD = b.d; q.rd.blankL = b.l; q.rd.confirmed = true;
        Store.log(q, 'rd', 'Заготовката е потвърдена: прът Ø' + R.plain(b.d) + ' × ' + R.plain(b.l) + ' mm.');
        save(q); renderAll(); UI.toast('Заготовката е потвърдена.');
      }
      if (act === 'seen') { q.alerts = (q.alerts || []).filter(function (a) { return a.dept !== state.dept; }); save(q); renderAll(); }
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target, q = current();
    if (!q || closed(q)) return;
    var i = Number(t.getAttribute('data-i'));
    var rerender = false;
    if (t.hasAttribute('data-f')) {
      setPath(q, t.getAttribute('data-f'), t.hasAttribute('data-num') ? R.parseNum(t.value) : t.value.trim());
    } else if (t.hasAttribute('data-blank')) {
      var cur = R.blank(q) || { d: null, l: null };
      var d = t.getAttribute('data-blank') === 'd' ? R.parseNum(t.value) : cur.d;
      var l = t.getAttribute('data-blank') === 'l' ? R.parseNum(t.value) : cur.l;
      var changed = d !== cur.d || l !== cur.l;
      rerender = changed && q.rd.confirmed; // задачата „Заготовка“ пак става за потвърждение
      q.rd.blankD = d; q.rd.blankL = l; q.rd.confirmed = false;
      if (changed && d > 0 && l > 0) {
        q.alerts = (q.alerts || []).filter(function (a) { return a.text.indexOf('R&D промени заготовката') !== 0; });
        R.afterBlankChange(q).forEach(function (a) { Store.alertDept(q, a.dept, a.text); });
      }
    } else if (t.hasAttribute('data-route')) {
      q.rd.route[i][t.getAttribute('data-route')] = t.value.trim();
    } else if (t.hasAttribute('data-svc')) {
      var key = t.getAttribute('data-svc');
      q.proc.services[i][key] = key === 'name' ? t.value.trim() : R.parseNum(t.value);
    } else if (t.hasAttribute('data-time')) {
      q.eng.times[i] = q.eng.times[i] || { setup: null, run: null, rate: null };
      q.eng.times[i][t.getAttribute('data-time')] = R.parseNum(t.value);
    } else {
      return;
    }
    if (t.hasAttribute('data-num') || t.hasAttribute('data-blank') || t.hasAttribute('data-time') || (t.hasAttribute('data-svc') && t.getAttribute('data-svc') !== 'name')) {
      if (t.value.trim() !== '' && R.parseNum(t.value) === null) UI.toast('„' + t.value + '“ не е число. Напишете например 12,5.');
    }
    save(q);
    if (rerender) {
      // изчакваме фокусът да се премести и го връщаме на същото поле след прерисуването
      setTimeout(function () {
        var id = document.activeElement && document.activeElement.id;
        renderAll();
        if (id && document.getElementById(id)) document.getElementById(id).focus();
      }, 0);
    } else refreshDerived();
  });

  // ---------- старт ----------

  var wantedDept = UI.qs('dept');
  if (DEPTS.some(function (d) { return d[0] === wantedDept; })) state.dept = wantedDept;
  var wantedId = UI.qs('id');
  var list = items();
  if (wantedId && Store.get(wantedId) && R.deptState(Store.get(wantedId), state.dept) !== 'none') state.id = Number(wantedId);
  else if (list.length) state.id = list[0].id;
  renderAll();
})();
