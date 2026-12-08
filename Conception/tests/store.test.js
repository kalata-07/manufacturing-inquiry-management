// Tests for js/seed.js and js/store.js. Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../js/rules.js');
const Store = require('../js/store.js');

function fakeStorage(initial) {
  const data = Object.assign({}, initial || {});
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}
const round2 = (n) => Math.round(n * 100) / 100;

test('first load returns the four sample inquiries and the settings', () => {
  Store.init(fakeStorage());
  assert.deepEqual(Store.all().map((q) => q.id).sort(), [24, 25, 26, 27]);
  assert.ok(Store.settings().groups.some((g) => g.key === 'lathe'));
  assert.ok(Store.settings().templates.clarify.includes('{списък}'));
});

test('a saved change is there after the page is opened again', () => {
  const s = fakeStorage();
  Store.init(s);
  const q = Store.get(25);
  q.note = 'промяна';
  Store.put(q);
  Store.init(s);
  assert.equal(Store.get(25).note, 'промяна');
  assert.ok(Store.get(25).updatedAt);
});

test('corrupt data in the browser falls back to the sample data', () => {
  Store.init(fakeStorage({ 'mim.v1': '{not json' }));
  assert.equal(Store.all().length, 4);
});

test('data from another version falls back to the sample data', () => {
  Store.init(fakeStorage({ 'mim.v1': JSON.stringify({ v: 0, inquiries: [], settings: {} }) }));
  assert.equal(Store.all().length, 4);
});

test('a browser that blocks storage still works in memory', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() {} };
  Store.init(broken);
  const q = Store.get(25);
  q.note = 'x';
  assert.doesNotThrow(() => Store.put(q));
  assert.equal(Store.get(25).note, 'x');
});

test('nextId continues after the sample inquiries', () => {
  Store.init(fakeStorage());
  assert.equal(Store.nextId(), 28);
  assert.equal(Store.nextId(), 29);
});

test('add stores a new inquiry with a number and a date', () => {
  Store.init(fakeStorage());
  const q = R.emptyInquiry();
  q.contact.person = 'Тест';
  const saved = Store.add(q);
  assert.equal(saved.id, 28);
  assert.ok(saved.createdAt);
  assert.equal(Store.get(28).contact.person, 'Тест');
  assert.equal(Store.all()[0].id, 28, 'newest first');
});

test('reset brings the sample data back', () => {
  const s = fakeStorage();
  Store.init(s);
  Store.add(R.emptyInquiry());
  Store.reset();
  assert.equal(Store.all().length, 4);
  Store.init(s);
  assert.equal(Store.all().length, 4);
});

test('log and message add entries with time and author', () => {
  Store.init(fakeStorage());
  const q = Store.get(25);
  const before = [q.history.length, q.messages.length];
  Store.log(q, 'sales', 'Отворено');
  Store.message(q, 'sales', 'Здравейте');
  assert.equal(q.history.length, before[0] + 1);
  assert.equal(q.messages.length, before[1] + 1);
  const last = q.messages[q.messages.length - 1];
  assert.equal(last.from, 'sales');
  assert.equal(last.text, 'Здравейте');
  assert.ok(last.at);
});

test('sample №24 is the worked example from the concept', () => {
  Store.init(fakeStorage());
  const q = Store.get(24);
  assert.equal(q.status, 'sent');
  assert.equal(R.title(q), 'Вал Ø240×670');
  assert.equal(R.completeness(q).pct, 100);
  assert.equal(R.progress(q), 100);
  const c = R.calc(q);
  assert.equal(c.ready, true);
  assert.equal(round2(c.cost), 798.9);
  assert.deepEqual([c.low, c.high], [860, 1060]);
  assert.equal(R.priority(q.scores), 'B');
  assert.equal(R.complexity(q, Store.settings()).level, 'high');
});

test('the other samples cover new, waiting and accepted with three complexity levels', () => {
  Store.init(fakeStorage());
  const s = Store.settings();
  const level = (id) => R.complexity(Store.get(id), s).level;
  assert.deepEqual([Store.get(25).status, level(25)], ['new', 'low']);
  assert.deepEqual([Store.get(26).status, level(26)], ['waiting', 'high']);
  assert.deepEqual([Store.get(27).status, level(27)], ['accepted', 'medium']);
  assert.equal(R.completeness(Store.get(25)).pct, 100);
  assert.ok(R.completeness(Store.get(26)).pct < 100);
  assert.equal(R.deptState(Store.get(27), 'rd'), 'todo');
});

test('sample data uses only example.com addresses', () => {
  Store.init(fakeStorage());
  for (const q of Store.all()) assert.match(q.contact.email, /@example\.com$/);
});

test('when the browser storage is full, photo previews are dropped and the inquiry is still saved', () => {
  const s = fakeStorage();
  const limit = 200000;
  const strict = {
    getItem: s.getItem,
    removeItem: s.removeItem,
    setItem: (k, v) => { if (String(v).length > limit) throw new Error('QuotaExceededError'); s.setItem(k, v); },
  };
  Store.init(strict);
  const q = R.emptyInquiry();
  q.files = [{ name: 'snimka.jpg', kind: 'photo', size: 900000, src: 'data:image/jpeg;base64,' + 'A'.repeat(limit) }];
  const saved = Store.add(q);
  Store.init(strict);
  const again = Store.get(saved.id);
  assert.ok(again, 'the inquiry survived a reload');
  assert.equal(again.files[0].name, 'snimka.jpg');
  assert.equal(again.files[0].src, undefined);
  assert.equal(Store.get(24).files[0].src, 'img/shaft-view.png', 'bundled drawings keep their path');
});

test('persistent tells the page whether changes survive a page change', () => {
  Store.init(fakeStorage());
  assert.equal(Store.persistent(), true);
  Store.init({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() {} });
  assert.equal(Store.persistent(), false);
  Store.init(null);
  assert.equal(Store.persistent(), false);
});
