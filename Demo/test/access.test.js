'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { createServer } = require('../server.js');

let app;
let origin;
let dataDir;

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'manufacturing-demo-'));
  app = createServer({ dataDir, dbPath: path.join(dataDir, 'test.sqlite') });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${app.server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => app.server.close(resolve));
  app.db.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

async function login(email, password = 'Demo2026!') {
  const response = await fetch(`${origin}/api/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json();
  const cookie = response.headers.get('set-cookie');
  return {
    response,
    body,
    headers: {
      cookie: cookie ? cookie.split(';')[0] : '',
      'x-csrf-token': body.csrfToken || '',
      'content-type': 'application/json',
    },
  };
}

test('invalid credentials do not create an authenticated session', async () => {
  const result = await login('sales@demo.local', 'wrong password');
  assert.equal(result.response.status, 401);
  const response = await fetch(`${origin}/api/workspace`);
  assert.equal(response.status, 401);
});

test('procurement sees only its task fields and cannot open unaccepted inquiries', async () => {
  const session = await login('procurement@demo.local');
  assert.equal(session.response.status, 200);

  const response = await fetch(`${origin}/api/inquiries/27`, { headers: session.headers });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.inquiry.contact, undefined);
  assert.equal(payload.inquiry.details, undefined);
  assert.equal(payload.inquiry.material.other, undefined);
  const seedInquiry = JSON.parse(app.db.prepare('SELECT payload FROM inquiries WHERE id = ?').get(27).payload);
  const drawingId = seedInquiry.files[0].id;
  const privateFile = await fetch(`${origin}/api/files/27/${drawingId}`, { headers: session.headers });
  assert.equal(privateFile.status, 403);

  const hidden = await fetch(`${origin}/api/inquiries/25`, { headers: session.headers });
  assert.equal(hidden.status, 403);
});

test('engineering sees accepted work while it waits for the R&D route', async () => {
  const session = await login('engineering@demo.local');
  const workspace = await fetch(`${origin}/api/workspace`, { headers: session.headers });
  const payload = await workspace.json();
  const inquiry = payload.inquiries.find((item) => item.id === 27);
  assert.ok(inquiry);
  assert.equal(inquiry.taskState, 'wait');

  const detail = await fetch(`${origin}/api/inquiries/27`, { headers: session.headers });
  assert.equal(detail.status, 200);

  const hidden = await fetch(`${origin}/api/inquiries/25`, { headers: session.headers });
  assert.equal(hidden.status, 403);
});

test('department accounts cannot make sales decisions or access administration', async () => {
  const session = await login('rd@demo.local');
  const decision = await fetch(`${origin}/api/inquiries/27/decision`, {
    method: 'POST',
    headers: session.headers,
    body: JSON.stringify({ decision: 'accept' }),
  });
  assert.equal(decision.status, 403);

  const users = await fetch(`${origin}/api/users`, { headers: session.headers });
  assert.equal(users.status, 403);
});

test('mutating staff requests require a session CSRF token', async () => {
  const session = await login('production@demo.local');
  const response = await fetch(`${origin}/api/capacity`, {
    method: 'PATCH',
    headers: { cookie: session.headers.cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ groups: [] }),
  });
  assert.equal(response.status, 403);
});

test('sales sees full inquiry details and can accept it', async () => {
  const session = await login('sales@demo.local');
  const detail = await fetch(`${origin}/api/inquiries/27`, { headers: session.headers });
  const payload = await detail.json();
  assert.equal(payload.inquiry.details.contact.company, 'Редуктор Проба ООД');
  assert.match(payload.inquiry.details.customerFollowup, /token=/);

  const decision = await fetch(`${origin}/api/inquiries/27/decision`, {
    method: 'POST',
    headers: session.headers,
    body: JSON.stringify({ decision: 'accept' }),
  });
  assert.equal(decision.status, 200);
  const updated = await decision.json();
  assert.equal(updated.inquiry.details.status, 'accepted');
});

test('sales can generate and mark an offer as sent', async () => {
  const session = await login('sales@demo.local');
  const row = app.db.prepare('SELECT payload FROM inquiries WHERE id = ?').get(27);
  const originalPayload = row.payload;
  const inquiry = JSON.parse(originalPayload);
  inquiry.status = 'pricing';
  Object.assign(inquiry.steps, {
    salesAccepted: true,
    rdRoute: true,
    engModel: true,
    engTimes: true,
    engPrice: true,
    procSupplier: true,
    procPrice: true,
    salesSent: false,
  });
  inquiry.rd = { ...inquiry.rd, blankD: 60, blankL: 340, route: [{ op: 'Струговане', group: 'lathe', note: '' }] };
  inquiry.proc = { ...inquiry.proc, pricePerKg: 2, certCost: 0, services: [] };
  inquiry.eng = { ...inquiry.eng, times: [{ setup: 30, run: 2, rate: 55 }], marginPct: 20, rangePct: 10, leadWeeks: 4 };

  try {
    app.db.prepare('UPDATE inquiries SET payload = ? WHERE id = ?').run(JSON.stringify(inquiry), 27);
    const response = await fetch(`${origin}/api/inquiries/27/offer`, {
      method: 'POST',
      headers: session.headers,
      body: JSON.stringify({}),
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.inquiry.details.status, 'sent');
    assert.equal(payload.inquiry.details.steps.salesSent, true);
    assert.match(payload.inquiry.details.messages.at(-1).text, /ориентировъчната цена/);
  } finally {
    app.db.prepare('UPDATE inquiries SET payload = ? WHERE id = ?').run(originalPayload, 27);
  }
});

test('customer intake is public and the returned follow-up token exposes only customer data', async () => {
  const response = await fetch(`${origin}/api/customer/inquiries`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      contact: { company: 'Пример ООД', person: 'Иван Примеров', email: 'ivan@example.com', phone: '+359 88 000 0000' },
      files: [{ name: 'shaft.pdf', base64: Buffer.from('sample drawing').toString('base64') }],
      geometry: { length: 220, maxDiameter: 35, diameters: 'Ø30 h9' },
      material: { grade: 'C45' },
      commercial: { quantity: 10, leadWeeks: 4 },
      privacy: { consent: true },
    }),
  });
  assert.equal(response.status, 201);
  const submitted = await response.json();
  assert.equal(submitted.id, 28);
  assert.ok(submitted.followUpUrl.includes('token='));

  const token = new URL(submitted.followUpUrl, origin).searchParams.get('token');
  const followUp = await fetch(`${origin}/api/customer/${token}`);
  assert.equal(followUp.status, 200);
  const customerView = await followUp.json();
  assert.equal(customerView.inquiry.contact.email, 'ivan@example.com');
  assert.equal(customerView.inquiry.history, undefined);
  assert.equal(customerView.inquiry.procurement, undefined);

  const updated = await fetch(`${origin}/api/customer/${token}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      geometry: { boreD: 18, boreL: 60 },
      accuracy: { roughness: '1.6' },
      files: [{ name: 'detail.png', base64: Buffer.from('customer detail').toString('base64') }],
    }),
  });
  assert.equal(updated.status, 200);
  const updateBody = await updated.json();
  assert.ok(updateBody.completeness.pct > customerView.inquiry.completeness.pct);
  const savedInquiry = JSON.parse(app.db.prepare('SELECT payload FROM inquiries WHERE id = ?').get(submitted.id).payload);
  assert.ok(savedInquiry.files.some((file) => file.name === 'detail.png'));
});
