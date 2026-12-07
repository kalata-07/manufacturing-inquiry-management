/*
 * dashboard.js: табло на търговеца (точка 6 от концепцията).
 * Ляво: списък и капацитет. Дясно: картата на избраното запитване.
 * Картата започва с щампата и пътя, после казва коя е следващата стъпка.
 */
(function () {
  'use strict';
  var R = window.Rules, E = R.esc, L = R.LABELS, NB = R.NB, $ = UI.$;
  var settings = Store.settings();
  var state = { id: null, filter: 'all', sort: 'priority', tab: 'overview', composer: null, open: {} };

  var FILTERS = [['all', 'Всички'], ['new', 'Нови'], ['waiting', 'Чакат уточнение'], ['work', 'В работа'], ['closed', 'Приключени']];
  var TABS = [['overview', 'Преглед'], ['data', 'Данни'], ['chat', 'Разговор'], ['work', 'Отдели и оферта'], ['history', 'История']];
  var DECISIONS = [
    ['accept', 'Приеми', 'запитването отива към отделите'],
    ['extended', 'Приеми с удължен срок', 'клиентът е предупреден'],
    ['clarify', 'Нужно уточнение', 'въпросите се съставят от липсващите данни'],
    ['contact', 'Личен контакт', 'разговор по телефона'],
    ['reject', 'Откажи', 'с причина'],
  ];
  var SCORES = [
    ['value', 'Стойност на поръчката', ['малка', 'средна', 'голяма']],
    ['chance', 'Шанс за поръчка', ['нов клиент, еднократно', 'познат клиент', 'постоянен клиент или годишна серия']],
    ['fit', 'Съвпадение с възможностите', ['частично, нужна кооперация', 'добро', 'точно нашият профил']],
    ['urgency', 'Срочност', ['без срок', 'нормален', 'спешно']],
  ];

  function current() { return state.id ? Store.get(state.id) : null; }

  function visible() {
    var all = Store.all();
    var list = state.filter === 'all' ? all : all.filter(function (q) { return R.bucket(q.status) === state.filter; });
    return R.sortInquiries(list, state.sort, settings);
  }

  function flag(q) {
    var msgs = q.messages || [];
    var last = msgs[msgs.length - 1];
    if (q.status === 'review' && last && last.from === 'client' && msgs.some(function (m) { return m.from === 'sales'; })) return 'Клиентът отговори';
    if (R.nextStep(q) === 'offer') return 'Готово за оферта';
    return '';
  }

  function groupLabel(key) {
    var g = settings.groups.filter(function (x) { return x.key === key; })[0];
    return g ? g.label : key;
  }

  function blankText(b) {
    return 'прът Ø' + R.plain(b.d) + ' × ' + R.plain(b.l) + NB + 'mm, около ' + R.fmt(b.massKg, b.massKg < 20 ? 1 : 0) + NB + 'kg на брой';
  }

  // ---------- ляво: списък и капацитет ----------

  function renderList() {
    var all = Store.all();
    $('#filters').innerHTML = FILTERS.map(function (f) {
      var n = f[0] === 'all' ? all.length : all.filter(function (q) { return R.bucket(q.status) === f[0]; }).length;
      return '<button type="button" class="chip' + (state.filter === f[0] ? ' is-on' : '') + '" data-filter="' + f[0] + '">' + f[1] + '<span class="n">' + n + '</span></button>';
    }).join('');
    var list = visible();
    $('#listCount').textContent = list.length + (list.length === 1 ? ' запитване' : ' запитвания');
    $('#list').innerHTML = list.length ? list.map(function (q) {
      var cx = R.complexity(q, settings).level;
      var fl = flag(q);
      var pct = R.progress(q);
      return '<li><button type="button" class="inq' + (q.id === state.id ? ' is-on' : '') + '" data-id="' + q.id + '">' +
        '<span class="inq__title"><span>№' + q.id + '</span>' + E(R.title(q)) + '</span>' +
        UI.prio(R.priorityOf(q, settings)) +
        '<span class="inq__client">' + E(q.contact.company || q.contact.person) + ', ' + (q.commercial.quantity || '?') + NB + 'бр.</span>' +
        '<span class="inq__state">' + UI.status(q) + '<span class="inq__cx">сложност ' + L.complexity[cx].toLowerCase() + '</span>' + (fl ? '<span class="inq__flag">' + fl + '</span>' : '') + '</span>' +
        (pct > 0 ? '<span class="progress" title="Прогрес ' + pct + '%"><span class="progress__fill' + (pct >= 100 ? ' is-done' : '') + '" style="display:block;width:' + pct + '%"></span></span>' : '') +
        '</button></li>';
    }).join('') : '<li class="empty">Няма запитвания в този филтър.</li>';
  }

  function renderCapacity() {
    $('#capacity').innerHTML = '<div class="cap">' + settings.groups.filter(function (g) { return g.load !== null && g.load !== undefined; }).map(function (g) {
      var lvl = R.capacityLevel(g.load);
      return '<div class="cap__name"><i class="dot dot--' + lvl + '"></i>' + E(g.label) + '</div>' +
        '<input type="text" inputmode="numeric" value="' + g.load + '" data-cap="' + g.key + '" aria-label="Натоварване на ' + E(g.label) + ' в проценти">' +
        '<div class="cap__bar"><i class="is-' + lvl + '" style="width:' + Math.min(100, g.load) + '%"></i></div>';
    }).join('') + '</div><p class="muted small" style="margin:0 0 8px">До 60% зелено, 60-85% жълто, над 85% червено.</p>';
  }

  // ---------- следваща стъпка ----------

  function capacityLine(q) {
    var a = R.capacityAdvice(q, settings);
    if (!a.group) return '';
    var text = a.level === 'green'
      ? 'Има свободен капацитет (' + E(a.group.label) + ' ' + a.group.load + '%)'
      : E(a.group.label) + ': ' + a.group.load + '% натоварване';
    return '<p class="next__cap"><i class="dot dot--' + a.level + '"></i>' + text + '</p>';
  }

  function decisionButtons(q, kinds, suggested) {
    var order = DECISIONS.filter(function (d) { return kinds.indexOf(d[0]) !== -1; });
    order.sort(function (a, b) { return (b[0] === suggested) - (a[0] === suggested); });
    return order.map(function (d) {
      var cls = d[0] === suggested ? 'btn btn--primary is-suggested' : d[0] === 'reject' ? 'btn btn--danger' : 'btn';
      return '<button type="button" class="' + cls + '" data-decide="' + d[0] + '" title="' + d[2] + '">' + d[1] + '</button>';
    }).join('');
  }

  function composerHtml() {
    var c = state.composer;
    if (!c) return '';
    var label = (DECISIONS.filter(function (d) { return d[0] === c.kind; })[0] || [])[1] || 'Съобщение';
    var reason = c.kind === 'reject'
      ? '<div class="field"><label for="rejectReason">Причина</label><select id="rejectReason">' + settings.rejectReasons.map(function (r) { return '<option' + (r === c.reason ? ' selected' : '') + '>' + E(r) + '</option>'; }).join('') + '</select></div>'
      : '';
    return '<div class="composer" id="composer"><h3 style="margin-bottom:8px">Отговор към клиента: ' + E(label) + '</h3>' + reason +
      '<textarea id="composerText" aria-label="Текст на отговора">' + E(c.text) + '</textarea>' +
      '<div class="composer__row"><button type="button" class="btn" data-composer-cancel>Отказ</button><button type="button" class="btn btn--primary" data-composer-send>Изпрати към клиента</button></div></div>';
  }

  function nextBox(q) {
    var kind = R.nextStep(q, settings);
    var h = '<section class="next"><h2>Следваща стъпка</h2>';
    if (kind === 'decide') {
      var sug = R.suggestDecision(q, settings);
      var n = R.questions(q).length;
      var text = sug === 'clarify'
        ? (n === 1 ? 'Липсва едно нещо за оценката.' : 'Липсват ' + n + ' неща за оценката.') + ' Поискайте уточнение от клиента.'
        : sug === 'extended' ? 'Данните са пълни, но машините са натоварени. Приемете с удължен срок.'
        : 'Данните са пълни и има капацитет. Приемете запитването.';
      h += '<p class="next__text">' + text + '</p>' + capacityLine(q) +
        '<div class="next__actions">' + decisionButtons(q, ['accept', 'extended', 'clarify', 'contact', 'reject'], sug) + '</div>' + composerHtml();
    } else if (kind === 'client') {
      h += '<p class="next__text">Чака се отговор от клиента.</p>' +
        '<div class="next__actions"><a class="btn btn--primary" href="inquiry.html?id=' + q.id + '">Отвори формата като клиент</a>' +
        decisionButtons(q, ['accept', 'extended', 'clarify', 'reject'], '') + '</div>' + composerHtml();
    } else if (kind === 'depts') {
      var who = R.pendingDepts(q).map(function (d) { return L.role[d]; });
      h += '<p class="next__text">Запитването е при отделите.</p>' +
        (who.length ? '<p class="next__cap">Още работят: ' + E(who.join(', ')) + '.</p>' : '') +
        UI.progressLine(R.progress(q)) +
        '<div class="next__actions"><a class="btn btn--primary" href="departments.html?id=' + q.id + '">Отвори в „Отдели“</a><button type="button" class="btn" data-tab="work">Виж калкулацията</button></div>';
    } else if (kind === 'offer') {
      var c = R.calc(q);
      h += '<p class="next__text">Отделите са готови. Диапазонът е ' + UI.range(c) + NB + '€ на брой.</p>' +
        '<div class="next__actions"><button type="button" class="btn btn--primary" data-tab="work">Към офертата</button></div>';
    } else if (kind === 'result') {
      h += '<p class="next__text">Офертата е изпратена. Отбележете резултата.</p>' +
        '<div class="next__actions"><button type="button" class="btn btn--success" data-result="won">Спечелено</button><button type="button" class="btn" data-result="lost">Загубено</button></div>';
    } else {
      h += '<p class="next__text" style="margin:0">Няма. Запитването е приключено: ' + E(R.STATUS[q.status].toLowerCase()) + '.</p>';
    }
    return h + '</section>';
  }

  // ---------- проверка ----------

  function fact(label, value, sub) {
    return '<div class="fact"><span class="fact__label">' + label + '</span><span class="fact__value">' + value + '</span>' + (sub || '') + '</div>';
  }

  function checkSection(q) {
    var a = R.autoCheck(q, settings);
    var pct = a.completeness.pct;
    var s = q.scores || R.suggestScores(q, settings);
    var items = [];
    a.completeness.missing.forEach(function (m) {
      items.push('<li class="is-warn">' + (m.unknown ? 'Клиентът не знае: ' : 'Липсва: ') + E(m.label.charAt(0).toLowerCase() + m.label.slice(1)) + '</li>');
    });
    if (a.material && !q.material.accepted) {
      items.push('<li class="is-warn">Материал: „' + E(q.material.other) + '“ е старо означение. Предложение: ' + E(a.material.grade) + ' по ' + E(a.material.standard) + (a.material.approx ? ' (близък еквивалент)' : '') + '.</li>');
    } else if (q.material.accepted) {
      items.push('<li class="is-ok">Материал: клиентът прие ' + E(q.material.accepted) + ' вместо „' + E(q.material.other) + '“.</li>');
    }
    if (a.hardToSource) items.push('<li class="is-bad">' + E(a.hardToSource) + '</li>');
    a.flags.forEach(function (f) { items.push('<li class="is-warn">' + E(f) + '</li>'); });
    var cx = a.complexity;
    if (cx.reasons.length) items.push('<li class="' + (cx.level === 'high' ? 'is-bad' : cx.level === 'medium' ? 'is-warn' : 'is-ok') + '">Сложност ' + L.complexity[cx.level].toLowerCase() + ': ' + E(cx.reasons.join('; ')) + '.</li>');
    if (!items.length) items.push('<li class="is-ok">Няма забележки.</li>');
    return '<section class="sec"><h2>Проверка</h2><div class="facts">' +
      fact('Пълнота', '<span class="big-pct">' + pct + '%</span>', '<div class="progress"><div class="progress__fill' + (pct >= 100 ? ' is-done' : '') + '" style="width:' + pct + '%"></div></div>') +
      fact('Сложност', UI.complexity(cx.level)) +
      fact('Приоритет', UI.prio(R.priority(s)), '<span class="fact__sub">сбор ' + (s.value + s.chance + s.fit + s.urgency) + ' от 12</span>') +
      fact('Заготовка', a.blank ? 'Ø' + R.plain(a.blank.d) + ' × ' + R.plain(a.blank.l) : '<span class="none">няма</span>', a.blank ? '<span class="fact__sub">около ' + R.fmt(a.blank.massKg, a.blank.massKg < 20 ? 1 : 0) + NB + 'kg на брой</span>' : '') +
      '</div><ul class="signals">' + items.join('') + '</ul></section>';
  }

  function fold(key, title, sum, body) {
    return '<details class="fold" data-fold="' + key + '"' + (state.open[key] ? ' open' : '') + '><summary>' + title + '<span class="sum">' + sum + '</span></summary><div class="fold__body">' + body + '</div></details>';
  }

  function checklistFold(q) {
    var cl = q.checklist || {};
    var yes = 0, no = 0;
    R.CHECKLIST.forEach(function (c) { if (cl[c.key] === true) yes++; else if (cl[c.key] === false) no++; });
    var sum = yes + no === 0 ? 'не е правена' : yes + ' да, ' + no + ' не';
    var body = '<ul class="check-rows">' + R.CHECKLIST.map(function (c) {
      var v = cl[c.key] === true ? 'yes' : cl[c.key] === false ? 'no' : '';
      return '<li><span>' + E(c.label) + '</span><div class="seg" role="radiogroup" aria-label="' + E(c.label) + '">' +
        '<label><input type="radio" name="cl-' + c.key + '" value="yes" data-check="' + c.key + '"' + (v === 'yes' ? ' checked' : '') + '><span>Да</span></label>' +
        '<label><input type="radio" name="cl-' + c.key + '" value="no" data-check="' + c.key + '"' + (v === 'no' ? ' checked' : '') + '><span>Не</span></label></div></li>';
    }).join('') + '</ul>';
    return fold('checklist', 'Проверка на чертежа', sum, body);
  }

  function priorityFold(q) {
    var s = q.scores || R.suggestScores(q, settings);
    var sum = R.priority(s) + ', сбор ' + (s.value + s.chance + s.fit + s.urgency) + ' от 12';
    var body = '<div class="score-grid">' + SCORES.map(function (row) {
      return '<label for="score-' + row[0] + '">' + row[1] + '</label><select id="score-' + row[0] + '" data-score="' + row[0] + '">' +
        row[2].map(function (text, i) { return '<option value="' + (i + 1) + '"' + (s[row[0]] === i + 1 ? ' selected' : '') + '>' + (i + 1) + ': ' + text + '</option>'; }).join('') + '</select>';
    }).join('') + '</div>';
    return fold('priority', 'Приоритет', sum, body);
  }

  // ---------- раздели ----------

  function overviewTab(q) {
    var open = R.bucket(q.status) !== 'closed';
    return nextBox(q) + checkSection(q) + (open ? '<div class="folds">' + checklistFold(q) + priorityFold(q) + '</div>' : '');
  }

  function dataTab(q) {
    return '<div class="kv-group"><h3>Документация' + (q.revision ? ', ревизия ' + E(q.revision) : '') + '</h3>' + UI.drawings(q.files) + '</div>' +
      (q.note ? '<div class="kv-group"><h3>Бележка от клиента</h3><p style="margin:0">' + E(q.note) + '</p></div>' : '') +
      '<div class="cols"><div>' + UI.summary(q, ['contact', 'geometry', 'accuracy']) + '</div><div>' + UI.summary(q, ['material', 'processing', 'commercial']) + '</div></div>';
  }

  function chatTab(q) {
    var open = R.bucket(q.status) !== 'closed' || q.status === 'sent';
    return UI.chat(q) +
      (open ? '<div class="sec"><h3 style="margin-bottom:8px">Ново съобщение към клиента</h3><textarea id="freeText" placeholder="Напишете съобщение"></textarea>' +
        '<div class="composer__row"><a class="btn" href="inquiry.html?id=' + q.id + '">Отвори формата като клиент</a><button type="button" class="btn btn--primary" data-free-send>Изпрати</button></div></div>' : '');
  }

  function workTab(q) {
    var b = R.bucket(q.status);
    if (b === 'new' || b === 'waiting' || q.status === 'rejected') return '<p class="empty">Отделите започват след приемането.</p>';
    var c = R.calc(q);
    var rd = q.rd, proc = q.proc;
    var bl = R.blank(q);
    var html = '';
    if (R.nextStep(q) === 'offer') {
      html += '<section class="next" id="offer"><h2>Оферта към клиента</h2>' +
        '<textarea id="offerText" aria-label="Текст на офертата" style="min-height:130px">' + E(R.offerText(q, settings)) + '</textarea>' +
        '<div class="composer__row"><button type="button" class="btn btn--primary" data-offer-send>Изпрати офертата</button></div></section>';
    }
    html += '<section class="sec"><h2>Прогрес</h2>' + UI.progressLine(R.progress(q)) + UI.stepsTable(q) + '</section>';

    html += '<section class="sec"><h2>Заготовка и маршрут</h2>';
    if (bl) html += '<p>Заготовка: ' + blankText(bl) + (rd.confirmed ? ' (потвърдена от R&amp;D)' : ' (предложена от приложението)') + '.</p>';
    if (rd.route.length) {
      html += '<div class="table-scroll"><table class="table"><thead><tr><th>№</th><th>Операция</th><th>Група машини</th><th>Бележка</th></tr></thead><tbody>' +
        rd.route.map(function (r, i) { return '<tr><td>' + (i + 1) + '</td><td>' + E(r.op) + '</td><td>' + E(groupLabel(r.group)) + '</td><td>' + E(r.note || '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    } else html += '<p class="muted">Още няма маршрут.</p>';
    if (rd.note) html += '<p class="small muted" style="margin-top:8px">' + E(rd.note) + '</p>';
    html += '</section>';

    html += '<section class="sec"><h2>Снабдяване</h2>' + UI.kv([
      ['Доставчик', UI.txt(proc.supplier)],
      ['Цена на материала', proc.pricePerKg > 0 ? R.fmt(proc.pricePerKg, 2) + NB + '€/kg' : UI.txt('')],
      ['Срок на доставка', proc.deliveryWeeks > 0 ? R.plain(proc.deliveryWeeks) + NB + 'седм.' : UI.txt('')],
      ['Външни услуги', proc.services.length ? proc.services.map(function (s) { return E(s.name); }).join(', ') : '<span class="none">няма</span>'],
    ]) + (proc.note ? '<p class="small muted" style="margin-top:8px">' + E(proc.note) + '</p>' : '') + '</section>';

    html += '<section class="sec"><h2>Калкулация</h2>' + UI.calcTable(c) +
      (c.pending.length ? '<p class="small muted" style="margin-top:8px">Още липсва: ' + E(c.pending.join(', ')) + '.</p>' : '') + '</section>';
    html += '<div class="btn-row" style="margin-top:18px"><a class="btn" href="departments.html?id=' + q.id + '">Отвори в „Отдели“</a></div>';
    return html;
  }

  // ---------- карта ----------

  function renderDetail() {
    var q = current();
    var host = $('#detail');
    if (!q) { host.innerHTML = '<p class="empty">Изберете запитване от списъка.</p>'; return; }
    var body = state.tab === 'data' ? dataTab(q) : state.tab === 'chat' ? chatTab(q) : state.tab === 'work' ? workTab(q) : state.tab === 'history' ? UI.timeline(q) : overviewTab(q);
    host.innerHTML = UI.titleBlock(q) + UI.path(q) +
      '<div class="tabs" role="tablist">' + TABS.map(function (t) {
        var n = t[0] === 'chat' ? '<span class="n">' + (q.messages || []).length + '</span>' : '';
        return '<button type="button" role="tab" aria-selected="' + (state.tab === t[0]) + '" class="tab' + (state.tab === t[0] ? ' is-on' : '') + '" data-tab="' + t[0] + '">' + t[1] + n + '</button>';
      }).join('') + '</div><div class="narrow">' + body + '</div>';
  }

  function renderAll() {
    UI.mountTopbar('sales');
    renderList();
    renderCapacity();
    renderDetail();
    try { window.history.replaceState(null, '', 'dashboard.html' + (state.id ? '?id=' + state.id + (state.tab !== 'overview' ? '&tab=' + state.tab : '') : '')); } catch (e) { /* от диска адресът не се сменя */ }
  }

  // ---------- действия ----------

  function select(id, byUser) {
    var q = Store.get(id);
    if (!q) return;
    state.id = q.id;
    state.composer = null;
    state.open = {};
    if (byUser && q.status === 'new') {
      q.status = 'review';
      Store.log(q, 'sales', 'Отворено от търговеца.');
      Store.put(q);
    }
  }

  function openComposer(kind) {
    var q = current();
    var reason = settings.rejectReasons[0];
    state.composer = { kind: kind, reason: reason, dirty: false, text: R.replyText(kind, q, settings, { reason: reason }) };
    renderDetail();
    var box = $('#composer');
    if (box) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function refreshComposerText() {
    var c = state.composer, q = current();
    if (c && !c.dirty) c.text = R.replyText(c.kind, q, settings, { reason: c.reason });
  }

  function send() {
    var q = current(), c = state.composer;
    var text = (c.text || '').trim();
    if (!text) { UI.toast('Отговорът е празен.'); return; }
    Store.message(q, 'sales', text);
    var note = 'Съобщението е изпратено.';
    if (c.kind === 'accept' || c.kind === 'extended') {
      q.status = 'accepted';
      q.steps.salesAccepted = true;
      q.extended = c.kind === 'extended';
      if (!q.scores) q.scores = R.suggestScores(q, settings);
      q.eng.marginPct = settings.marginPct;
      q.eng.rangePct = settings.rangePct;
      Store.log(q, 'sales', (q.extended ? 'Прието с удължен срок.' : 'Прието.') + ' Създадени са задачи към R&D, инженерите и снабдяването.');
      note = 'Прието. Създадени са задачи към R&D, инженерите и снабдяването.';
    } else if (c.kind === 'clarify') {
      q.status = 'waiting';
      var n = R.questions(q).length;
      Store.log(q, 'sales', 'Изпратено „Нужно уточнение“' + (n ? ' с ' + n + (n === 1 ? ' въпрос.' : ' въпроса.') : '.'));
      note = 'Въпросите са изпратени. Статус „Чака уточнение“.';
    } else if (c.kind === 'reject') {
      q.status = 'rejected';
      Store.log(q, 'sales', 'Отказано: ' + c.reason + '.');
      note = 'Запитването е отказано.';
    } else if (c.kind === 'contact') {
      Store.log(q, 'sales', 'Поискан е личен контакт по телефона.');
    }
    state.composer = null;
    Store.put(q);
    renderAll();
    UI.toast(note);
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    var el;
    // сгънатите части: помним състоянието веднага, събитието toggle идва със закъснение
    if ((el = t.closest('details.fold > summary'))) { var fold = el.parentNode; state.open[fold.getAttribute('data-fold')] = !fold.open; return; }
    if ((el = t.closest('[data-filter]'))) { state.filter = el.getAttribute('data-filter'); renderList(); return; }
    if ((el = t.closest('.inq[data-id]'))) { select(el.getAttribute('data-id'), true); renderAll(); if (window.innerWidth < 1100) $('#detail').scrollIntoView({ behavior: 'smooth' }); return; }
    if ((el = t.closest('[data-tab]'))) { state.tab = el.getAttribute('data-tab'); state.composer = null; renderAll(); if (el.closest('.next')) $('#detail').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if ((el = t.closest('[data-decide]'))) { openComposer(el.getAttribute('data-decide')); return; }
    if (t.closest('[data-composer-cancel]')) { state.composer = null; renderDetail(); return; }
    if (t.closest('[data-composer-send]')) { send(); return; }
    var q = current();
    if (!q) return;
    if ((el = t.closest('[data-result]'))) {
      q.status = el.getAttribute('data-result');
      Store.log(q, 'sales', q.status === 'won' ? 'Офертата е спечелена.' : 'Офертата е загубена.');
      Store.put(q); renderAll(); return;
    }
    if (t.closest('[data-free-send]')) {
      var text = $('#freeText').value.trim();
      if (!text) { UI.toast('Съобщението е празно.'); return; }
      Store.message(q, 'sales', text);
      Store.put(q); renderAll(); UI.toast('Съобщението е изпратено.'); return;
    }
    if (t.closest('[data-offer-send]')) {
      var offer = $('#offerText').value.trim();
      if (!offer) { UI.toast('Офертата е празна.'); return; }
      var c = R.calc(q);
      Store.message(q, 'sales', offer);
      q.steps.salesSent = true;
      q.status = 'sent';
      Store.log(q, 'sales', 'Офертата е изпратена на клиента: ' + UI.range(c) + ' € на брой.');
      Store.put(q); state.tab = 'chat'; renderAll(); UI.toast('Офертата е изпратена. Прогрес 100%.');
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'composerText' && state.composer) { state.composer.text = e.target.value; state.composer.dirty = true; }
  });

  document.addEventListener('change', function (e) {
    var t = e.target, q = current();
    if (t.id === 'sort') { state.sort = t.value; renderList(); return; }
    if (t.hasAttribute('data-cap')) {
      var g = settings.groups.filter(function (x) { return x.key === t.getAttribute('data-cap'); })[0];
      var n = R.parseNum(t.value);
      if (g && n !== null) { g.load = Math.max(0, Math.min(100, Math.round(n))); Store.saveSettings(); }
      renderCapacity(); renderDetail(); return;
    }
    if (!q) return;
    if (t.id === 'rejectReason' && state.composer) {
      state.composer.reason = t.value;
      refreshComposerText();
      renderDetail(); return;
    }
    if (t.hasAttribute('data-check')) {
      q.checklist = q.checklist || {};
      q.checklist[t.getAttribute('data-check')] = t.value === 'yes';
      Store.put(q);
      refreshComposerText();
      renderDetail(); return;
    }
    if (t.hasAttribute('data-score')) {
      var s = q.scores || R.suggestScores(q, settings);
      s[t.getAttribute('data-score')] = Number(t.value);
      q.scores = s;
      Store.put(q); renderList(); renderDetail();
    }
  });

  // ---------- старт ----------

  var wanted = UI.qs('id');
  var tab = UI.qs('tab');
  if (tab && TABS.some(function (t) { return t[0] === tab; })) state.tab = tab;
  if (wanted && Store.get(wanted)) select(wanted, true);
  else { var first = visible()[0]; if (first) select(first.id, false); }
  renderAll();
})();
