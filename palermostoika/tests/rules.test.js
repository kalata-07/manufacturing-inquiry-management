// Tests for js/rules.js. Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../js/rules.js');

const SETTINGS = { hardMaterials: ['34CrNiMo6'], hardBlankD: 250, bigBlankD: 200, bigBlankKg: 100 };

function merge(target, over) {
  for (const k of Object.keys(over)) {
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k])) {
      target[k] = merge(target[k] || {}, over[k]);
    } else {
      target[k] = over[k];
    }
  }
  return target;
}
function mk(over) { return merge(R.emptyInquiry(), over || {}); }
const round2 = (n) => Math.round(n * 100) / 100;

// Запитване №24 така, както клиентът го изпраща в точка 10.1 на концепцията.
function submission24() {
  return mk({
    contact: { company: 'Хидро Пример ООД', person: 'Иван Петров', email: 'ivan@example.com' },
    files: [{ name: 'val_izgled.pdf', kind: 'drawing' }, { name: 'val_razrez.pdf', kind: 'drawing' }],
    geometry: { length: 670, maxDiameter: 240, threads: 'M80×1,5', boreD: 40, boreL: 450 },
    material: { grade: 'other', other: 'Ст45', equivalent: 'yes' },
    processing: { heat: 'unknown' },
    commercial: { quantity: 10, repeat: 'once', leadWeeks: 8 },
  });
}

// Същото запитване след като отделите са си свършили работата (точки 10.3 и 10.4).
function worked24() {
  const q = submission24();
  merge(q, {
    material: { accepted: 'C45' },
    commercial: { certificate: '3.1' },
    rd: {
      blankD: 250, blankL: 680,
      route: [
        { op: 'Рязане на заготовката', group: 'outsourced' },
        { op: 'Струговане отвън', group: 'lathe' },
        { op: 'Пробиване Ø40 и Ø18', group: 'drill' },
        { op: 'Разстъргване Ø100 H8', group: 'lathe' },
        { op: 'Резба M80×1,5', group: 'lathe' },
        { op: 'Контрол и протокол', group: 'qc' },
      ],
    },
    proc: { pricePerKg: 1.8, certCost: 20, services: [{ name: 'Рязане (подизпълнител)', perPiece: 25, perLot: 60 }] },
    eng: {
      marginPct: 20, rangePct: 10,
      times: [null, { setup: 120, run: 180, rate: 55 }, { setup: 60, run: 50, rate: 70 },
        { setup: 30, run: 25, rate: 55 }, { setup: 20, run: 15, rate: 55 }, { setup: 0, run: 20, rate: 35 }],
    },
  });
  return q;
}

test('parseNum reads a decimal comma', () => {
  assert.equal(R.parseNum('1,80'), 1.8);
  assert.equal(R.parseNum(' 12 '), 12);
  assert.equal(R.parseNum(''), null);
  assert.equal(R.parseNum('abc'), null);
});

test('esc neutralises HTML in user text', () => {
  assert.equal(R.esc('<b>"A&B"</b>'), '&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;');
  assert.equal(R.esc(null), '');
});

test('fmt uses Bulgarian number format', () => {
  assert.equal(R.fmt(1054.5, 2), '1 054,50');
  assert.equal(R.fmt(262.03, 0), '262');
});

test('blank for the big shaft is bar Ø250 × 680, about 262 kg', () => {
  const b = R.blank(submission24());
  assert.equal(b.d, 250);
  assert.equal(b.l, 680);
  assert.equal(round2(b.massKg), 262.03);
});

test('blank for a small shaft Ø40 × 200 is bar Ø45 × 205, about 2,56 kg', () => {
  const b = R.blank(mk({ geometry: { length: 200, maxDiameter: 40 } }));
  assert.deepEqual([b.d, b.l], [45, 205]);
  assert.equal(round2(b.massKg), 2.56);
});

test('blank above the biggest standard bar is rounded up to 10 mm', () => {
  const b = R.blank(mk({ geometry: { length: 300, maxDiameter: 500 } }));
  assert.equal(b.d, 510);
});

test('blank is null without dimensions', () => {
  assert.equal(R.blank(mk()), null);
});

test('completeness of the №24 submission is 70 with three open items', () => {
  const c = R.completeness(submission24());
  assert.equal(c.pct, 70);
  assert.deepEqual(c.missing.map((m) => m.key), ['tolerance', 'roughness', 'heat']);
  assert.equal(c.missing.find((m) => m.key === 'heat').unknown, true);
});

test('completeness is 100 when everything is answered', () => {
  const q = submission24();
  merge(q, { accuracy: { tolerance: 'IT6', roughness: '1.6' }, processing: { heat: 'none' } });
  assert.equal(R.completeness(q).pct, 100);
});

test('completeness of an empty form is 0', () => {
  assert.equal(R.completeness(mk()).pct, 0);
});

test('materialCheck recognises old designations of C45', () => {
  for (const text of ['Ст45', 'ст 45', 'Ст.45', 'CT45', 'Ст45 БДС']) {
    assert.deepEqual(R.materialCheck(text), { grade: 'C45', standard: 'EN ISO 683-1', approx: false }, text);
  }
});

test('materialCheck leaves modern grades alone', () => {
  assert.equal(R.materialCheck('C45'), null);
  assert.equal(R.materialCheck('42CrMo4'), null);
  assert.equal(R.materialCheck(''), null);
});

test('questions are built from the missing items and the old material name', () => {
  const qs = R.questions(submission24(), SETTINGS);
  assert.equal(qs.length, 4);
  assert.ok(qs.some((q) => q.includes('допуски')));
  assert.ok(qs.some((q) => q.includes('грапавост')));
  assert.ok(qs.some((q) => q.includes('термообработка')));
  assert.ok(qs.some((q) => q.includes('C45') && q.includes('Ст45')));
});

test('questions include drawing checklist items marked as missing', () => {
  const q = submission24();
  q.checklist = { titleBlock: false, dims: true };
  const qs = R.questions(q, SETTINGS);
  assert.ok(qs.some((x) => x.includes('щампа')));
  assert.equal(qs.length, 5);
});

test('complexity of №24 is high because of the deep hole', () => {
  const c = R.complexity(submission24(), SETTINGS);
  assert.equal(c.level, 'high');
  assert.ok(c.reasons.some((r) => r.includes('дълбоко пробиване')));
  assert.ok(c.operations.includes('Дълбоко пробиване'));
});

test('complexity of a plain pin with a drawing is low', () => {
  const q = mk({
    files: [{ name: 'pin.pdf', kind: 'drawing' }],
    geometry: { length: 100, maxDiameter: 30 },
    accuracy: { tolerance: 'free' },
    material: { grade: 'C45' },
  });
  assert.equal(R.complexity(q, SETTINGS).level, 'low');
});

test('complexity of a journal shaft with keyway, grinding and hardening is medium', () => {
  const q = mk({
    files: [{ name: 'shaft.pdf', kind: 'drawing' }],
    geometry: { length: 200, maxDiameter: 40, keyways: 'yes', threads: 'M20' },
    accuracy: { tolerance: 'IT6', roughness: '0.8' },
    material: { grade: 'C45' },
    processing: { heat: 'induction', grinding: 'yes' },
  });
  const c = R.complexity(q, SETTINGS);
  assert.equal(c.level, 'medium');
  assert.deepEqual(c.operations, ['Струговане', 'Фрезоване', 'Шлифоване', 'Термообработка']);
});

test('complexity is high when there is only a sketch or a photo', () => {
  const q = mk({ files: [{ name: 'skica.jpg', kind: 'sketch' }], geometry: { length: 100, maxDiameter: 30 }, accuracy: { tolerance: 'free' } });
  assert.equal(R.complexity(q, SETTINGS).level, 'high');
});

test('complexity is high for a hard-to-source grade', () => {
  const q = mk({ files: [{ name: 'a.pdf', kind: 'drawing' }], geometry: { length: 100, maxDiameter: 30 }, accuracy: { tolerance: 'free' }, material: { grade: '34CrNiMo6' } });
  assert.equal(R.complexity(q, SETTINGS).level, 'high');
});

test('priority follows the sums from the concept', () => {
  assert.equal(R.priority({ value: 3, chance: 3, fit: 2, urgency: 2 }), 'A');
  assert.equal(R.priority({ value: 3, chance: 2, fit: 2, urgency: 2 }), 'B');
  assert.equal(R.priority({ value: 2, chance: 2, fit: 2, urgency: 1 }), 'B');
  assert.equal(R.priority({ value: 1, chance: 2, fit: 2, urgency: 1 }), 'C');
});

test('suggested scores for №24 give priority B', () => {
  const s = R.suggestScores(submission24(), SETTINGS);
  assert.deepEqual(s, { value: 3, chance: 1, fit: 2, urgency: 2 });
  assert.equal(R.priority(s), 'B');
});

test('capacity levels switch at 60 and 85 percent', () => {
  assert.equal(R.capacityLevel(60), 'green');
  assert.equal(R.capacityLevel(61), 'yellow');
  assert.equal(R.capacityLevel(85), 'yellow');
  assert.equal(R.capacityLevel(86), 'red');
});

test('progress weights sum to 100 and follow the concept table', () => {
  assert.equal(R.STEPS.reduce((s, x) => s + x.weight, 0), 100);
  const q = mk();
  assert.equal(R.progress(q), 0);
  q.steps.salesAccepted = true; q.steps.rdRoute = true;
  assert.equal(R.progress(q), 30);
  for (const s of R.STEPS) q.steps[s.key] = true;
  assert.equal(R.progress(q), 100);
});

test('calculation of №24 matches table 10.4 of the concept', () => {
  const c = R.calc(worked24());
  assert.equal(c.ready, true);
  assert.deepEqual(c.rows.map((r) => round2(r.perPiece)), [471.65, 2, 31, 176, 65.33, 25.67, 15.58, 11.67]);
  assert.equal(round2(c.cost), 798.9);
  assert.equal(round2(c.price), 958.68);
  assert.equal(c.low, 860);
  assert.equal(c.high, 1060);
});

test('calculation is not ready without a quantity', () => {
  const q = worked24();
  q.commercial.quantity = 0;
  const c = R.calc(q);
  assert.equal(c.ready, false);
  assert.ok(c.rows.every((r) => Number.isFinite(r.perPiece)));
});

test('calculation is not ready while a price or a time is missing', () => {
  const q = worked24();
  q.proc.pricePerKg = null;
  assert.equal(R.calc(q).ready, false);
  const q2 = worked24();
  q2.eng.times[2] = null;
  const c2 = R.calc(q2);
  assert.equal(c2.ready, false);
  assert.ok(c2.pending.some((p) => p.includes('Пробиване')));
});

test('a cheap part gets a range rounded to 1 euro', () => {
  const q = mk({
    geometry: { length: 200, maxDiameter: 40 },
    commercial: { quantity: 50 },
    rd: { route: [{ op: 'Струговане', group: 'lathe' }] },
    proc: { pricePerKg: 2.4 },
    eng: { marginPct: 20, rangePct: 20, times: [{ setup: 60, run: 12, rate: 40 }] },
  });
  const c = R.calc(q);
  assert.equal(c.ready, true);
  // материал 2,56 kg × 2,40 = 6,14; струговане 13,2 мин × 40 €/ч = 8,80; общо 14,94; × 1,2 = 17,93
  assert.equal(round2(c.cost), 14.94);
  assert.equal(c.low, 14);
  assert.equal(c.high, 22);
});

test('usedGroups come from the route when there is one, otherwise from the detected operations', () => {
  assert.deepEqual(R.usedGroups(submission24(), SETTINGS), ['lathe', 'drill']);
  assert.deepEqual(R.usedGroups(worked24(), SETTINGS), ['outsourced', 'lathe', 'drill', 'qc']);
});

test('fill replaces placeholders in a ready reply', () => {
  assert.equal(R.fill('Запитване №{номер} до {срок}. {друго}', { 'номер': 24, 'срок': '03.12.2026' }), 'Запитване №24 до 03.12.2026. {друго}');
});

test('addWorkdays skips the weekend', () => {
  const fri = new Date(2026, 11, 4); // петък, 4 декември 2026
  assert.equal(R.dateBg(R.addWorkdays(fri, 2)), '08.12.2026');
});

test('title is built from the main dimensions', () => {
  assert.equal(R.title(submission24()), 'Вал Ø240×670');
  assert.equal(R.title(mk()), 'Вал');
});

test('autoCheck of №24 proposes C45 and flags the blank as hard to source', () => {
  const a = R.autoCheck(submission24(), SETTINGS);
  assert.equal(a.completeness.pct, 70);
  assert.equal(a.complexity.level, 'high');
  assert.equal(a.material.grade, 'C45');
  assert.equal(a.blank.d, 250);
  assert.ok(a.hardToSource.includes('Ø250'));
});

test('autoCheck has no material proposal and no flag for a small C45 shaft', () => {
  const a = R.autoCheck(mk({ geometry: { length: 200, maxDiameter: 40 }, material: { grade: 'C45' } }), SETTINGS);
  assert.equal(a.material, null);
  assert.equal(a.hardToSource, null);
});

test('deptState tells each department whether the inquiry waits for it', () => {
  const q = mk({ status: 'accepted' });
  q.steps.salesAccepted = true;
  assert.equal(R.deptState(q, 'rd'), 'todo');
  assert.equal(R.deptState(q, 'proc'), 'todo');
  assert.equal(R.deptState(q, 'eng'), 'wait');
  assert.equal(R.deptState(q, 'sales'), 'wait');
  q.steps.rdRoute = true;
  assert.equal(R.deptState(q, 'rd'), 'done');
  assert.equal(R.deptState(q, 'eng'), 'todo');
  for (const s of R.STEPS) if (s.key !== 'salesSent') q.steps[s.key] = true;
  assert.equal(R.deptState(q, 'sales'), 'todo');
  assert.equal(R.deptState(mk({ status: 'new' }), 'rd'), 'none');
});

test('workStatus moves from accepted to research to pricing', () => {
  const q = mk({ status: 'accepted' });
  assert.equal(R.workStatus(q), 'accepted');
  q.rd.route = [{ op: 'Струговане', group: 'lathe' }];
  assert.equal(R.workStatus(q), 'research');
  q.steps.rdRoute = true;
  assert.equal(R.workStatus(q), 'pricing');
});

test('suggestRoute proposes operations in a sensible order', () => {
  const q = mk({
    files: [{ name: 'shaft.pdf', kind: 'drawing' }],
    geometry: { length: 200, maxDiameter: 40, keyways: 'yes' },
    accuracy: { tolerance: 'IT6', roughness: '0.8' },
    processing: { heat: 'induction', grinding: 'yes' },
  });
  assert.deepEqual(R.suggestRoute(q, SETTINGS).map((r) => [r.op, r.group]), [
    ['Рязане на заготовката', 'saw'],
    ['Струговане', 'lathe'],
    ['Фрезоване на шпонков канал', 'mill'],
    ['Термообработка', 'outsourced'],
    ['Шлифоване', 'grind'],
    ['Контрол', 'qc'],
  ]);
});

// ---------- решения на търговеца ----------
const Seed = require('../js/seed.js');

function complete25() {
  return mk({
    id: 25,
    contact: { person: 'Мария', email: 'm@example.com' },
    files: [{ name: 'os.pdf', kind: 'drawing' }],
    geometry: { length: 220, maxDiameter: 35 },
    accuracy: { tolerance: 'IT8', roughness: '3.2' },
    material: { grade: 'C45', equivalent: 'yes' },
    processing: { heat: 'none' },
    commercial: { quantity: 40, repeat: 'series', leadWeeks: 4 },
  });
}

test('capacityAdvice reports the most loaded group the part needs', () => {
  const s = Seed.settings();
  const a = R.capacityAdvice(submission24(), s);
  assert.equal(a.level, 'red');
  assert.equal(a.group.key, 'lathe');
  s.groups.find((g) => g.key === 'lathe').load = 40;
  assert.equal(R.capacityAdvice(submission24(), s).level, 'green');
});

test('suggestDecision prefers clarification, then an extended deadline, then acceptance', () => {
  const s = Seed.settings();
  assert.equal(R.suggestDecision(submission24(), s), 'clarify');
  assert.equal(R.suggestDecision(complete25(), s), 'extended');
  s.groups.find((g) => g.key === 'lathe').load = 50;
  assert.equal(R.suggestDecision(complete25(), s), 'accept');
});

test('replyText for clarification numbers the questions and keeps the form link', () => {
  const q = submission24();
  q.id = 24;
  const text = R.replyText('clarify', q, Seed.settings(), { today: new Date(2026, 10, 23) });
  assert.ok(text.includes('№24'));
  assert.ok(text.includes('1. Кои повърхности'));
  assert.ok(text.includes('4. Приемате ли C45'));
  assert.ok(text.includes('[линк към формата]'));
  assert.ok(!/\{[^}]+\}/.test(text), 'no unfilled placeholders');
});

test('replyText for acceptance counts working days for the offer date', () => {
  const q = complete25();
  const tue = new Date(2026, 11, 1);
  assert.ok(R.replyText('accept', q, Seed.settings(), { today: tue }).includes('04.12.2026'));
  assert.ok(R.replyText('extended', q, Seed.settings(), { today: tue }).includes('08.12.2026'));
});

test('replyText for rejection carries the chosen reason', () => {
  const text = R.replyText('reject', complete25(), Seed.settings(), { reason: 'срокът е твърде кратък' });
  assert.ok(text.includes('(срокът е твърде кратък)'));
});

test('offerText quotes the range, the quantity and the lead time', () => {
  const q = worked24();
  q.id = 24;
  q.eng.leadWeeks = 7;
  const text = R.offerText(q, Seed.settings());
  assert.ok(text.includes('860-1 060 €'));
  assert.ok(text.includes('10 броя'));
  assert.ok(text.includes('7 седмици'));
});

test('bucket groups the statuses for the list filter', () => {
  assert.deepEqual(['new', 'review', 'waiting', 'accepted', 'research', 'pricing', 'sent', 'won', 'lost', 'rejected'].map(R.bucket),
    ['new', 'new', 'waiting', 'work', 'work', 'work', 'closed', 'closed', 'closed', 'closed']);
});

test('sortInquiries orders by priority, then newest first', () => {
  const s = Seed.settings();
  const list = Seed.inquiries();
  const ids = R.sortInquiries(list, 'priority', s).map((q) => q.id);
  assert.deepEqual(ids, [27, 25, 24, 26]); // A, B (по-ново), B, C
  assert.deepEqual(R.sortInquiries(list, 'date', s).map((q) => q.id), [25, 26, 27, 24]);
  assert.deepEqual(R.sortInquiries(list, 'complexity', s).map((q) => q.id).slice(0, 2).sort(), [24, 26]);
  assert.equal(list[0].id, 27, 'the original list is not reordered');
});

// ---------- работа на отделите ----------

test('routeAdd, routeRemove and routeSet keep the engineers\' times next to their operations', () => {
  const q = worked24();
  R.routeRemove(q, 2); // махаме „Пробиване Ø40 и Ø18“
  assert.equal(q.rd.route.length, 5);
  assert.equal(q.rd.route[2].op, 'Разстъргване Ø100 H8');
  assert.deepEqual(q.eng.times[2], { setup: 30, run: 25, rate: 55 });
  R.routeAdd(q, { op: 'Шлифоване', group: 'grind', note: '' });
  assert.equal(q.rd.route.length, 6);
  assert.equal(q.eng.times.length, 6);
  assert.equal(q.eng.times[5], null);
  R.routeSet(q, [{ op: 'Струговане', group: 'lathe', note: '' }]);
  assert.deepEqual(q.eng.times, [null]);
});

test('canComplete guards the R&D route step', () => {
  const q = mk({ status: 'accepted' });
  assert.equal(R.canComplete(q, 'rdRoute').ok, false);
  q.rd.route = [{ op: '  ', group: 'lathe' }];
  assert.equal(R.canComplete(q, 'rdRoute').ok, false);
  q.rd.route = [{ op: 'Струговане', group: 'lathe' }];
  assert.equal(R.canComplete(q, 'rdRoute').ok, true);
});

test('canComplete guards the procurement steps', () => {
  const q = worked24();
  assert.equal(R.canComplete(q, 'procSupplier').ok, false, 'no supplier yet');
  q.proc.supplier = 'Стомана Демо АД';
  q.proc.deliveryWeeks = 1;
  assert.equal(R.canComplete(q, 'procSupplier').ok, true);
  assert.equal(R.canComplete(q, 'procPrice').ok, true);
  q.proc.services[0] = { name: 'Рязане (подизпълнител)', perPiece: null, perLot: null };
  assert.ok(R.canComplete(q, 'procPrice').why.includes('Рязане'));
  q.proc.services = [];
  q.proc.certCost = null;
  assert.ok(R.canComplete(q, 'procPrice').why.includes('сертификат'), 'certificate 3.1 was requested');
  q.proc.certCost = 0;
  assert.equal(R.canComplete(q, 'procPrice').ok, true);
  q.proc.pricePerKg = 0;
  assert.equal(R.canComplete(q, 'procPrice').ok, false);
});

test('canComplete makes the engineers wait for the route and for the prices', () => {
  const q = worked24();
  assert.equal(R.canComplete(q, 'engModel').ok, false, 'route not marked ready');
  q.steps.rdRoute = true;
  assert.equal(R.canComplete(q, 'engModel').ok, true);
  assert.equal(R.canComplete(q, 'engTimes').ok, true);
  assert.equal(R.canComplete(q, 'engPrice').ok, false, 'times not marked ready');
  q.steps.engTimes = true;
  assert.equal(R.canComplete(q, 'engPrice').ok, true);
  q.eng.times[3] = { setup: 0, run: 0, rate: 55 };
  assert.ok(R.canComplete(q, 'engTimes').why.includes('Разстъргване'));
  const q2 = worked24();
  q2.steps.rdRoute = true; q2.steps.engTimes = true;
  q2.proc.pricePerKg = null;
  assert.ok(R.canComplete(q2, 'engPrice').why.includes('Цена на материала'));
});

// ---------- връзки между частите ----------

test('invalidate resets only the steps that were done and reports them', () => {
  const q = worked24();
  q.steps.engTimes = true; q.steps.engPrice = true;
  assert.deepEqual(R.invalidate(q, ['engModel', 'engTimes', 'engPrice']), ['engTimes', 'engPrice']);
  assert.equal(q.steps.engPrice, false);
  assert.deepEqual(R.invalidate(q, ['engPrice']), []);
});

test('syncServices adds outsourced operations for pricing and drops the ones R&D removed', () => {
  const q = worked24(); // има ръчно добавена услуга „Рязане (подизпълнител)“
  let r = R.syncServices(q);
  assert.deepEqual(r.added, ['Рязане на заготовката']);
  assert.deepEqual(r.removed, []);
  assert.equal(q.proc.services.length, 2);
  assert.equal(q.proc.services[1].fromRoute, true);
  assert.deepEqual(R.syncServices(q), { added: [], removed: [] }, 'second run changes nothing');
  q.rd.route[0].group = 'saw'; // R&D решава да реже вътрешно
  r = R.syncServices(q);
  assert.deepEqual(r.removed, ['Рязане на заготовката']);
  assert.deepEqual(q.proc.services.map((s) => s.name), ['Рязане (подизпълнител)'], 'a service procurement added by hand stays');
});

test('afterBlankChange tells procurement and makes the engineers confirm the price again', () => {
  const q = worked24();
  assert.deepEqual(R.afterBlankChange(q), [], 'nobody has finished anything yet');
  q.steps.procPrice = true; q.steps.engPrice = true;
  const alerts = R.afterBlankChange(q);
  assert.deepEqual(alerts.map((a) => a.dept), ['proc', 'eng']);
  assert.ok(alerts[0].text.includes('Ø250 × 680'));
  assert.equal(q.steps.engPrice, false);
  assert.equal(q.steps.procPrice, true, 'the price per kg is still valid');
});

test('afterClientChange alerts every department when the client edits an accepted inquiry', () => {
  const q = worked24();
  q.status = 'pricing';
  q.steps.engPrice = true;
  const alerts = R.afterClientChange(q, ['Количество: 20 бр.']);
  assert.deepEqual(alerts.map((a) => a.dept), ['rd', 'proc', 'eng']);
  assert.ok(alerts[0].text.includes('Количество: 20 бр.'));
  assert.equal(q.steps.engPrice, false);
  assert.deepEqual(R.afterClientChange(q, []), [], 'no changes, no alerts');
  q.status = 'waiting';
  assert.deepEqual(R.afterClientChange(q, ['Количество: 20 бр.']), [], 'not with the departments yet');
});

test('autoCheck flags an NDA request and a ban on centre holes', () => {
  const a = R.autoCheck(mk({ privacy: { nda: true }, geometry: { centerHoles: 'no' } }), SETTINGS);
  assert.equal(a.flags.length, 2);
  assert.ok(a.flags.some((f) => f.includes('NDA')));
  assert.ok(a.flags.some((f) => f.includes('центрови отвори')));
  assert.deepEqual(R.autoCheck(mk(), SETTINGS).flags, []);
});

test('suggestRoute ends with a report when the client asked for an inspection report', () => {
  const q = mk({ geometry: { length: 100, maxDiameter: 30 }, commercial: { report: true } });
  const route = R.suggestRoute(q, SETTINGS);
  assert.equal(route[route.length - 1].op, 'Контрол и протокол');
});

// ---------- ориентиране в картата ----------

test('missing items carry a short name for the bar under the form', () => {
  assert.deepEqual(R.completeness(submission24()).missing.map((m) => m.short), ['допуски', 'грапавост', 'термообработка']);
});

test('pathSteps shows where the inquiry is on its way', () => {
  const states = (q) => R.pathSteps(q).map((s) => s.state);
  const labels = (q) => R.pathSteps(q).map((s) => s.label);
  const q = mk({ status: 'new' });
  assert.deepEqual(labels(q), ['Получено', 'Преглед', 'Отдели', 'Оферта', 'Резултат']);
  assert.deepEqual(states(q), ['done', 'current', 'todo', 'todo', 'todo']);
  q.status = 'waiting';
  assert.equal(labels(q)[1], 'Чака уточнение');
  assert.equal(states(q)[1], 'current');
  q.status = 'rejected';
  assert.deepEqual([labels(q)[1], states(q)[1], states(q)[2]], ['Отказано', 'stopped', 'todo']);
  q.status = 'accepted';
  assert.deepEqual(states(q), ['done', 'done', 'current', 'todo', 'todo']);
  for (const s of R.STEPS) if (s.key !== 'salesSent') q.steps[s.key] = true;
  q.status = 'pricing';
  assert.deepEqual(states(q), ['done', 'done', 'done', 'current', 'todo']);
  q.status = 'sent';
  assert.deepEqual(states(q), ['done', 'done', 'done', 'done', 'current']);
  q.status = 'won';
  assert.deepEqual([labels(q)[4], states(q)[4]], ['Спечелено', 'done']);
  q.status = 'lost';
  assert.deepEqual([labels(q)[4], states(q)[4]], ['Загубено', 'stopped']);
});

test('pendingDepts lists the departments that still owe something', () => {
  const q = mk({ status: 'accepted' });
  assert.deepEqual(R.pendingDepts(q), ['rd', 'proc', 'eng']);
  q.steps.rdRoute = true;
  assert.deepEqual(R.pendingDepts(q), ['proc', 'eng']);
  assert.deepEqual(R.pendingDepts(mk({ status: 'new' })), []);
});

test('nextStep names the one thing the salesperson has to do', () => {
  const s = Seed.settings();
  const q = submission24();
  assert.equal(R.nextStep(q, s), 'decide');
  q.status = 'waiting';
  assert.equal(R.nextStep(q, s), 'client');
  q.status = 'accepted';
  assert.equal(R.nextStep(q, s), 'depts');
  for (const st of R.STEPS) if (st.key !== 'salesSent') q.steps[st.key] = true;
  assert.equal(R.nextStep(q, s), 'offer');
  q.status = 'sent';
  assert.equal(R.nextStep(q, s), 'result');
  q.status = 'won';
  assert.equal(R.nextStep(q, s), 'closed');
});
