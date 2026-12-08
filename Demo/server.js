'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const Rules = require('../Conception/js/rules.js');
const Seed = require('../Conception/js/seed.js');

const PUBLIC_DIR = path.join(__dirname, 'public');
const DEFAULT_DATA_DIR = path.join(__dirname, 'data');
const SESSION_TTL_MS = 4 * 60 * 60 * 1000;
const MAX_JSON_BYTES = 1_000_000;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_UPLOAD_BODY_BYTES = Math.ceil(MAX_UPLOAD_BYTES * 4 / 3) + 200_000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_FILE_TYPES = new Map([
  ['.pdf', 'application/pdf'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.dxf', 'application/dxf'],
  ['.step', 'application/step'],
  ['.stp', 'application/step'],
]);

const ROLES = Object.freeze({
  sales: 'Търговец',
  rd: 'R&D / технолог',
  procurement: 'Снабдяване',
  engineering: 'Инженер / калкулант',
  production: 'Ръководител производство',
  admin: 'Администратор',
});

const DEMO_USERS = Object.freeze([
  { email: 'sales@demo.local', name: 'Елена Петрова', role: 'sales' },
  { email: 'rd@demo.local', name: 'Никола Георгиев', role: 'rd' },
  { email: 'procurement@demo.local', name: 'Мария Иванова', role: 'procurement' },
  { email: 'engineering@demo.local', name: 'Иван Димитров', role: 'engineering' },
  { email: 'production@demo.local', name: 'Петър Стоянов', role: 'production' },
  { email: 'admin@demo.local', name: 'Администратор', role: 'admin' },
]);

const DECISIONS = Object.freeze({
  accept: { status: 'accepted', label: 'Прието' },
  accept_extended: { status: 'accepted', label: 'Прието с удължен срок' },
  clarify: { status: 'waiting', label: 'Нужно уточнение' },
  reject: { status: 'rejected', label: 'Отказано' },
  contact: { status: null, label: 'Нужен е личен контакт' },
});

const EXT_TO_MIME = ALLOWED_FILE_TYPES;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function hashPassword(password, salt = crypto.randomBytes(16)) {
  const digest = crypto.scryptSync(password, salt, 64);
  return `${salt.toString('hex')}:${digest.toString('hex')}`;
}

function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const [saltHex, digestHex] = storedHash.split(':');
  if (!saltHex || !digestHex || !/^[0-9a-f]{32}$/i.test(saltHex) || !/^[0-9a-f]{128}$/i.test(digestHex)) return false;
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64);
  const expected = Buffer.from(digestHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function publicUser(user) {
  return { id: user.id, email: user.email, name: user.name, role: user.role, roleLabel: ROLES[user.role] };
}

function departmentKey(role) {
  if (role === 'procurement') return 'proc';
  if (role === 'engineering') return 'eng';
  return role;
}

function initDatabase(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      sid_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS inquiries (
      id INTEGER PRIMARY KEY,
      payload TEXT NOT NULL,
      public_token TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      payload TEXT NOT NULL
    );
  `);

  if (db.prepare('SELECT COUNT(*) AS count FROM users').get().count === 0) {
    const insert = db.prepare(`
      INSERT INTO users (id, email, name, role, password_hash, active, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `);
    const password = process.env.DEMO_PASSWORD || 'Demo2026!';
    for (const user of DEMO_USERS) {
      insert.run(crypto.randomUUID(), user.email, user.name, user.role, hashPassword(password), new Date().toISOString());
    }
  }

  if (db.prepare('SELECT COUNT(*) AS count FROM inquiries').get().count === 0) {
    const insertInquiry = db.prepare('INSERT INTO inquiries (id, payload, public_token) VALUES (?, ?, ?)');
    for (const inquiry of Seed.inquiries()) {
      for (const file of inquiry.files || []) file.id = file.id || crypto.randomUUID();
      insertInquiry.run(inquiry.id, JSON.stringify(inquiry), crypto.randomBytes(24).toString('base64url'));
    }
  }

  if (!db.prepare('SELECT 1 FROM settings WHERE key = ?').get('plant')) {
    db.prepare('INSERT INTO settings (key, payload) VALUES (?, ?)').run('plant', JSON.stringify(Seed.settings()));
  }
}

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((part) => {
    const separator = part.indexOf('=');
    if (separator < 0) return ['', ''];
    const key = part.slice(0, separator).trim();
    try {
      return [key, decodeURIComponent(part.slice(separator + 1).trim())];
    } catch {
      return [key, ''];
    }
  }).filter(([key]) => key));
}

function sendJson(res, status, value, headers = {}) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(body);
}

function setSessionCookie(res, token, maxAge) {
  const secure = process.env.DEMO_HTTPS === '1' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `demo_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

function readBody(req, limit = MAX_JSON_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return reject(new HttpError(413, 'Формулярът е твърде голям.'));
      if (!chunks.length) return resolve({});
      try {
        const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('Invalid JSON object');
        resolve(value);
      } catch {
        reject(new HttpError(400, 'Невалидни данни.'));
      }
    });
    req.on('error', reject);
  });
}

function getInquiry(db, id) {
  const row = db.prepare('SELECT payload FROM inquiries WHERE id = ?').get(Number(id));
  if (!row) throw new HttpError(404, 'Запитването не е намерено.');
  return JSON.parse(row.payload);
}

function saveInquiry(db, inquiry) {
  inquiry.updatedAt = new Date().toISOString();
  db.prepare('UPDATE inquiries SET payload = ? WHERE id = ?').run(JSON.stringify(inquiry), inquiry.id);
}

function getPlantSettings(db) {
  const row = db.prepare('SELECT payload FROM settings WHERE key = ?').get('plant');
  return row ? JSON.parse(row.payload) : Seed.settings();
}

function savePlantSettings(db, settings) {
  db.prepare('INSERT OR REPLACE INTO settings (key, payload) VALUES (?, ?)').run('plant', JSON.stringify(settings));
}

function getSession(db, req) {
  const token = parseCookies(req.headers.cookie).demo_session;
  if (!token || token.length > 128) return null;
  const sidHash = crypto.createHash('sha256').update(token).digest('hex');
  const row = db.prepare(`
    SELECT sessions.csrf_token, sessions.expires_at, users.id, users.email, users.name, users.role, users.active
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.sid_hash = ?
  `).get(sidHash);
  if (!row || row.expires_at <= Date.now() || !row.active) {
    if (row) db.prepare('DELETE FROM sessions WHERE sid_hash = ?').run(sidHash);
    return null;
  }
  return { token, sidHash, csrfToken: row.csrf_token, user: publicUser(row) };
}

function requireUser(session) {
  if (!session) throw new HttpError(401, 'Влезте в системата, за да продължите.');
  return session.user;
}

function requireCsrf(req, session) {
  const value = req.headers['x-csrf-token'];
  if (!session || typeof value !== 'string') throw new HttpError(403, 'Сесията изтече. Влезте отново.');
  const provided = Buffer.from(value);
  const expected = Buffer.from(session.csrfToken);
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    throw new HttpError(403, 'Заявката не може да бъде потвърдена. Обновете страницата.');
  }
}

function inquirySummary(inquiry, role, settings) {
  const state = role === 'sales' ? 'review' : Rules.deptState(inquiry, departmentKey(role));
  const computed = Rules.autoCheck(inquiry, settings);
  return {
    id: inquiry.id,
    title: Rules.title(inquiry),
    createdAt: inquiry.createdAt,
    status: inquiry.status,
    priority: Rules.priorityOf(inquiry, settings),
    complexity: computed.complexity.level,
    completeness: computed.completeness.pct,
    progress: Rules.progress(inquiry),
    taskState: state,
    company: role === 'sales' ? inquiry.contact.company : undefined,
    quantity: inquiry.commercial.quantity,
    leadWeeks: inquiry.commercial.leadWeeks,
  };
}

function canReadInquiry(role, inquiry) {
  if (role === 'sales') return true;
  if (!['rd', 'procurement', 'engineering'].includes(role)) return false;
  return Rules.deptState(inquiry, departmentKey(role)) !== 'none';
}

function shapeInquiry(role, inquiry, settings) {
  const summary = inquirySummary(inquiry, role, settings);
  if (role === 'sales') {
    return {
      ...summary,
      details: inquiry,
      computed: {
        questions: Rules.questions(inquiry),
        calculation: Rules.calc(inquiry),
        capacity: Rules.capacityAdvice(inquiry, settings),
      },
    };
  }

  const shared = {
    ...summary,
    commercial: {
      quantity: inquiry.commercial.quantity,
      leadWeeks: inquiry.commercial.leadWeeks,
      certificate: inquiry.commercial.certificate,
      report: inquiry.commercial.report,
    },
  };

  if (role === 'rd') {
    return {
      ...shared,
      geometry: inquiry.geometry,
      material: inquiry.material,
      processing: inquiry.processing,
      checklist: inquiry.checklist,
      files: inquiry.files.map(({ id, name, kind, size }) => ({ id, name, kind, size })),
      rd: inquiry.rd,
      steps: { rdRoute: inquiry.steps.rdRoute },
    };
  }
  if (role === 'procurement') {
    return {
      ...shared,
      geometry: { length: inquiry.geometry.length, maxDiameter: inquiry.geometry.maxDiameter },
      material: { ...inquiry.material, other: undefined },
      delivery: inquiry.commercial.delivery,
      rd: {
        blankD: inquiry.rd.blankD,
        blankL: inquiry.rd.blankL,
        route: inquiry.rd.route.filter((row) => row.group === 'outsourced'),
      },
      proc: inquiry.proc,
      steps: { procSupplier: inquiry.steps.procSupplier, procPrice: inquiry.steps.procPrice },
    };
  }
  if (role === 'engineering') {
    return {
      ...shared,
      geometry: inquiry.geometry,
      material: inquiry.material,
      processing: inquiry.processing,
      files: inquiry.files.map(({ id, name, kind, size }) => ({ id, name, kind, size })),
      rd: inquiry.rd,
      proc: {
        pricePerKg: inquiry.proc.pricePerKg,
        certCost: inquiry.proc.certCost,
        services: inquiry.proc.services,
      },
      eng: inquiry.eng,
      steps: {
        rdRoute: inquiry.steps.rdRoute,
        engModel: inquiry.steps.engModel,
        engTimes: inquiry.steps.engTimes,
        engPrice: inquiry.steps.engPrice,
      },
      calculation: Rules.calc(inquiry),
    };
  }
  throw new HttpError(403, 'Нямате достъп до това запитване.');
}

function listInquiries(db) {
  return db.prepare('SELECT payload FROM inquiries ORDER BY id DESC').all().map((row) => JSON.parse(row.payload));
}

function addHistory(inquiry, who, text) {
  inquiry.history = inquiry.history || [];
  inquiry.history.push({ at: new Date().toISOString(), who, text });
  if (inquiry.history.length > 100) inquiry.history = inquiry.history.slice(-100);
}

function safeNumber(value, label, min = 0, max = 1_000_000) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) throw new HttpError(422, `Проверете полето „${label}“.`);
  return number;
}

function safeText(value, label, max = 500) {
  if (typeof value !== 'string' || value.trim().length > max) throw new HttpError(422, `Проверете полето „${label}“.`);
  return value.trim();
}

function uploadedFiles(files, uploadDir) {
  if (files === undefined) return [];
  if (!Array.isArray(files) || files.length > 5) throw new HttpError(422, 'Може да прикачите до 5 файла.');
  let total = 0;
  const pending = [];
  for (const file of files) {
    if (!file || typeof file !== 'object' || typeof file.base64 !== 'string') throw new HttpError(422, 'Невалиден прикачен файл.');
    const originalName = path.basename(safeText(file.name, 'име на файл', 160));
    const extension = path.extname(originalName).toLowerCase();
    const mimeType = EXT_TO_MIME.get(extension);
    if (!mimeType) throw new HttpError(422, `Форматът на „${originalName}“ не се поддържа.`);
    const buffer = Buffer.from(file.base64, 'base64');
    if (!buffer.length || buffer.length > MAX_FILE_BYTES || buffer.toString('base64').replace(/=+$/, '') !== file.base64.replace(/=+$/, '')) {
      throw new HttpError(422, `Файлът „${originalName}“ е невалиден или над 5 MB.`);
    }
    total += buffer.length;
    if (total > MAX_UPLOAD_BYTES) throw new HttpError(422, 'Общият размер на файловете надвишава 10 MB.');
    pending.push({ originalName, extension, mimeType, buffer });
  }
  fs.mkdirSync(uploadDir, { recursive: true });
  const saved = [];
  try {
    for (const item of pending) {
      const { originalName, extension, mimeType, buffer } = item;
      const storageName = `${crypto.randomUUID()}${extension}`;
      fs.writeFileSync(path.join(uploadDir, storageName), buffer, { flag: 'wx' });
      saved.push({ id: crypto.randomUUID(), name: originalName, kind: ['.pdf', '.dxf', '.step', '.stp'].includes(extension) ? 'drawing' : 'image', size: buffer.length, mimeType, storageName });
    }
  } catch (error) {
    for (const file of saved) fs.rmSync(path.join(uploadDir, file.storageName), { force: true });
    throw error;
  }
  return saved;
}

function createCustomerInquiry(db, body, uploadDir) {
  const contact = body.contact || {};
  const commercial = body.commercial || {};
  const material = body.material || {};
  const email = safeText(contact.email, 'имейл', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(422, 'Въведете валиден имейл адрес.');
  if (!body.privacy || body.privacy.consent !== true) throw new HttpError(422, 'Необходимо е съгласие за обработка на данните.');

  const inquiry = Rules.emptyInquiry();
  inquiry.id = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM inquiries').get().nextId;
  inquiry.createdAt = new Date().toISOString();
  inquiry.updatedAt = inquiry.createdAt;
  inquiry.contact = {
    company: safeText(contact.company, 'фирма', 160),
    person: safeText(contact.person, 'лице за контакт', 120),
    email,
    phone: safeText(contact.phone, 'телефон', 60),
    country: safeText(contact.country || 'България', 'държава', 80),
  };
  inquiry.files = [];
  inquiry.geometry = {
    length: body.geometry && body.geometry.length ? safeNumber(body.geometry.length, 'обща дължина', 1, 100000) : null,
    maxDiameter: body.geometry && body.geometry.maxDiameter ? safeNumber(body.geometry.maxDiameter, 'най-голям диаметър', 1, 100000) : null,
    diameters: safeText((body.geometry && body.geometry.diameters) || '', 'диаметри', 1000),
    keyways: safeText((body.geometry && body.geometry.keyways) || '', 'шпонкови канали', 100),
    threads: safeText((body.geometry && body.geometry.threads) || '', 'резби', 300),
    centerHoles: safeText((body.geometry && body.geometry.centerHoles) || '', 'центрови отвори', 100),
    boreD: body.geometry && body.geometry.boreD ? safeNumber(body.geometry.boreD, 'диаметър на отвора', 1, 100000) : null,
    boreL: body.geometry && body.geometry.boreL ? safeNumber(body.geometry.boreL, 'дълбочина на отвора', 1, 100000) : null,
  };
  inquiry.accuracy = {
    tolerance: safeText((body.accuracy && body.accuracy.tolerance) || '', 'допуск', 120),
    roughness: safeText((body.accuracy && body.accuracy.roughness) || '', 'грапавост', 120),
    runout: safeText((body.accuracy && body.accuracy.runout) || '', 'биене', 200),
  };
  inquiry.material = {
    grade: safeText(material.grade || '', 'материал', 120),
    other: safeText(material.other || '', 'друг материал', 120),
    equivalent: safeText(material.equivalent || '', 'еквивалент', 20),
    accepted: '',
  };
  inquiry.processing = {
    heat: safeText((body.processing && body.processing.heat) || '', 'термообработка', 120),
    hardness: safeText((body.processing && body.processing.hardness) || '', 'твърдост', 120),
    grinding: safeText((body.processing && body.processing.grinding) || '', 'шлифоване', 40),
    coating: safeText((body.processing && body.processing.coating) || '', 'покритие', 120),
  };
  inquiry.commercial = {
    quantity: safeNumber(commercial.quantity, 'количество', 1, 1_000_000),
    repeat: safeText(commercial.repeat || 'once', 'повторяемост', 40),
    leadWeeks: safeNumber(commercial.leadWeeks, 'желан срок', 1, 520),
    delivery: safeText(commercial.delivery || '', 'доставка', 200),
    certificate: safeText(commercial.certificate || 'none', 'сертификат', 40),
    report: commercial.report === true,
  };
  inquiry.privacy = { consent: true, nda: body.privacy.nda === true };
  inquiry.note = safeText(body.note || '', 'допълнителна информация', 2000);
  inquiry.files = uploadedFiles(body.files, uploadDir);
  if (!inquiry.files.length) throw new HttpError(422, 'Прикачете чертеж, скица или снимка на детайла.');
  inquiry.status = 'new';
  inquiry.checklist = { views: false, dims: false, tolerances: false, roughness: false, titleBlock: false };
  inquiry.messages.push({ from: 'client', at: inquiry.createdAt, text: inquiry.note || 'Запитването е изпратено през формата.' });
  addHistory(inquiry, 'system', `Ново запитване през формата. Пълнота ${Rules.completeness(inquiry).pct}%.`);

  const publicToken = crypto.randomBytes(24).toString('base64url');
  db.prepare('INSERT INTO inquiries (id, payload, public_token) VALUES (?, ?, ?)').run(inquiry.id, JSON.stringify(inquiry), publicToken);
  return { id: inquiry.id, token: publicToken, completeness: Rules.completeness(inquiry).pct };
}

function updateCustomerInquiry(db, token, body, uploadDir) {
  const row = db.prepare('SELECT payload FROM inquiries WHERE public_token = ?').get(token);
  if (!row) throw new HttpError(404, 'Линкът не е валиден.');
  const inquiry = JSON.parse(row.payload);
  const changed = [];
  const geometry = body.geometry || {};
  const accuracy = body.accuracy || {};
  const material = body.material || {};
  const processing = body.processing || {};

  const nullableNumber = (value, label) => value === '' || value === null
    ? null
    : safeNumber(value, label, 0, 100000);
  for (const [key, label] of [['length', 'обща дължина'], ['maxDiameter', 'най-голям диаметър'], ['boreD', 'диаметър на отвора'], ['boreL', 'дълбочина на отвора']]) {
    if (Object.hasOwn(geometry, key)) {
      inquiry.geometry[key] = nullableNumber(geometry[key], label);
      changed.push(label);
    }
  }
  for (const [key, label] of [['diameters', 'диаметри'], ['keyways', 'шпонкови канали'], ['threads', 'резби'], ['centerHoles', 'центрови отвори']]) {
    if (Object.hasOwn(geometry, key)) {
      inquiry.geometry[key] = safeText(geometry[key], label, 1000);
      changed.push(label);
    }
  }
  for (const [key, label] of [['tolerance', 'допуск'], ['roughness', 'грапавост'], ['runout', 'биене']]) {
    if (Object.hasOwn(accuracy, key)) {
      inquiry.accuracy[key] = safeText(accuracy[key], label, 200);
      changed.push(label);
    }
  }
  for (const [key, label] of [['grade', 'материал'], ['other', 'друг материал'], ['equivalent', 'еквивалент']]) {
    if (Object.hasOwn(material, key)) {
      inquiry.material[key] = safeText(material[key], label, 120);
      changed.push(label);
    }
  }
  for (const [key, label] of [['heat', 'термообработка'], ['hardness', 'твърдост'], ['grinding', 'шлифоване'], ['coating', 'покритие']]) {
    if (Object.hasOwn(processing, key)) {
      inquiry.processing[key] = safeText(processing[key], label, 160);
      changed.push(label);
    }
  }
  if (Object.hasOwn(body, 'note')) {
    inquiry.note = safeText(body.note, 'допълнителна информация', 2000);
    changed.push('допълнителна информация');
  }
  const files = uploadedFiles(body.files, uploadDir);
  if (files.length) {
    inquiry.files.push(...files);
    changed.push('прикачени файлове');
  }
  if (!changed.length) throw new HttpError(422, 'Няма промени за запазване.');

  const alerts = Rules.afterClientChange(inquiry, changed);
  inquiry.alerts = [...(inquiry.alerts || []), ...alerts];
  const text = `Клиентът допълни данни: ${changed.join(', ')}.`;
  inquiry.messages.push({ from: 'client', at: new Date().toISOString(), text });
  addHistory(inquiry, 'client', text);
  saveInquiry(db, inquiry);
  return {
    id: inquiry.id,
    completeness: Rules.completeness(inquiry),
    questions: Rules.questions(inquiry),
  };
}

function applyDecision(db, inquiry, body) {
  const decision = DECISIONS[body.decision];
  if (!decision) throw new HttpError(422, 'Изберете валидно решение.');
  if (decision.status) inquiry.status = decision.status;
  inquiry.extended = body.decision === 'accept_extended';
  if (body.decision === 'accept' || body.decision === 'accept_extended') {
    inquiry.steps.salesAccepted = true;
  }
  const note = safeText(body.note || '', 'коментар', 1000);
  const text = `${decision.label}${note ? `: ${note}` : ''}`;
  addHistory(inquiry, 'sales', text);
  inquiry.messages.push({ from: 'sales', at: new Date().toISOString(), text });
  saveInquiry(db, inquiry);
  return inquiry;
}

function applyDepartmentUpdate(db, inquiry, role, body) {
  const complete = body.complete === true;
  if (role === 'rd') {
    if (body.blankD !== undefined) inquiry.rd.blankD = safeNumber(body.blankD, 'диаметър на заготовката', 1, 100000);
    if (body.blankL !== undefined) inquiry.rd.blankL = safeNumber(body.blankL, 'дължина на заготовката', 1, 100000);
    if (body.confirmed !== undefined) inquiry.rd.confirmed = body.confirmed === true;
    if (body.route !== undefined) {
      if (!Array.isArray(body.route) || body.route.length > 20) throw new HttpError(422, 'Маршрутът може да съдържа до 20 операции.');
      const groups = new Set(Seed.settings().groups.map((group) => group.key));
      const route = body.route.map((row) => ({
        op: safeText(row.op, 'операция', 120),
        group: groups.has(row.group) ? row.group : 'lathe',
        note: safeText(row.note || '', 'бележка', 400),
      }));
      Rules.routeSet(inquiry, route);
      Rules.syncServices(inquiry);
    }
    if (complete) {
      const result = Rules.canComplete(inquiry, 'rdRoute');
      if (!result.ok) throw new HttpError(422, result.why);
      inquiry.steps.rdRoute = true;
      inquiry.status = Rules.workStatus(inquiry);
    }
  } else if (role === 'procurement') {
    if (body.supplier !== undefined) inquiry.proc.supplier = safeText(body.supplier, 'доставчик', 160);
    if (body.deliveryWeeks !== undefined) inquiry.proc.deliveryWeeks = safeNumber(body.deliveryWeeks, 'срок на доставка', 0, 520);
    if (body.pricePerKg !== undefined) inquiry.proc.pricePerKg = safeNumber(body.pricePerKg, 'цена на материала за kg', 0, 1_000_000);
    if (body.certCost !== undefined) inquiry.proc.certCost = safeNumber(body.certCost, 'цена на сертификата', 0, 1_000_000);
    if (body.services !== undefined) {
      if (!Array.isArray(body.services) || body.services.length > 20) throw new HttpError(422, 'Невалиден списък с услуги.');
      inquiry.proc.services = body.services.map((service) => ({
        name: safeText(service.name, 'услуга', 120),
        perPiece: service.perPiece === null || service.perPiece === '' ? null : safeNumber(service.perPiece, 'цена на услуга', 0, 1_000_000),
        perLot: service.perLot === null || service.perLot === '' ? null : safeNumber(service.perLot, 'цена на партида', 0, 1_000_000),
        fromRoute: service.fromRoute === true,
      }));
    }
    if (complete) {
      for (const step of ['procSupplier', 'procPrice']) {
        const result = Rules.canComplete(inquiry, step);
        if (!result.ok) throw new HttpError(422, result.why);
      }
      inquiry.steps.procSupplier = true;
      inquiry.steps.procPrice = true;
      inquiry.status = Rules.workStatus(inquiry);
    }
  } else if (role === 'engineering') {
    if (body.modelReady === true) {
      const result = Rules.canComplete(inquiry, 'engModel');
      if (!result.ok) throw new HttpError(422, result.why);
      inquiry.steps.engModel = true;
    }
    if (body.times !== undefined) {
      if (!Array.isArray(body.times) || body.times.length > 20) throw new HttpError(422, 'Невалиден списък с времена.');
      inquiry.eng.times = body.times.map((time) => time === null ? null : ({
        setup: safeNumber(time.setup, 'време за настройка', 0, 100000),
        run: safeNumber(time.run, 'време за брой', 0, 100000),
        rate: safeNumber(time.rate, 'часова ставка', 0, 100000),
      }));
    }
    if (body.leadWeeks !== undefined) inquiry.eng.leadWeeks = safeNumber(body.leadWeeks, 'срок за изработка', 0, 520);
    if (body.marginPct !== undefined) inquiry.eng.marginPct = safeNumber(body.marginPct, 'марж', 0, 500);
    if (body.rangePct !== undefined) inquiry.eng.rangePct = safeNumber(body.rangePct, 'диапазон', 0, 100);
    if (body.times !== undefined && body.completeTimes === true) {
      const result = Rules.canComplete(inquiry, 'engTimes');
      if (!result.ok) throw new HttpError(422, result.why);
      inquiry.steps.engTimes = true;
    }
    if (body.completePrice === true) {
      const result = Rules.canComplete(inquiry, 'engPrice');
      if (!result.ok) throw new HttpError(422, result.why);
      inquiry.steps.engPrice = true;
    }
  }
  addHistory(inquiry, role, 'Данните по задачата са обновени.');
  saveInquiry(db, inquiry);
  return inquiry;
}

function buildWorkspace(db, user) {
  const settings = getPlantSettings(db);
  const inquiries = listInquiries(db);
  if (user.role === 'production') {
    return {
      user,
      inquiries: [],
      capacity: settings.groups.map((group) => ({ key: group.key, label: group.label, load: group.load, level: Rules.capacityLevel(group.load) })),
    };
  }
  if (user.role === 'admin') {
    const count = db.prepare('SELECT COUNT(*) AS count FROM users WHERE active = 1').get().count;
    return { user, inquiries: [], admin: { activeUsers: count } };
  }
  const visible = inquiries.filter((inquiry) => user.role === 'sales' || canReadInquiry(user.role, inquiry));
  const summaries = visible.map((inquiry) => inquirySummary(inquiry, user.role, settings));
  const counts = {
    total: summaries.length,
    waiting: summaries.filter((item) => item.taskState === 'todo' || item.status === 'new' || item.status === 'waiting').length,
    completed: summaries.filter((item) => item.taskState === 'done').length,
  };
  return {
    user,
    inquiries: summaries,
    counts,
    capacity: user.role === 'sales'
      ? settings.groups.map((group) => ({ key: group.key, label: group.label, load: group.load, level: Rules.capacityLevel(group.load) }))
      : undefined,
  };
}

function createServer(options = {}) {
  const dataDir = options.dataDir || process.env.DEMO_DATA_DIR || DEFAULT_DATA_DIR;
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = options.dbPath || path.join(dataDir, 'demo.sqlite');
  const db = new DatabaseSync(dbPath);
  initDatabase(db);
  const uploadDir = path.join(dataDir, 'uploads');
  const loginAttempts = new Map();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const pathname = url.pathname;
    const session = getSession(db, req);
    try {
      if (req.method === 'GET' && pathname === '/api/me') {
        return sendJson(res, 200, { user: session ? session.user : null, csrfToken: session ? session.csrfToken : null });
      }

      if (req.method === 'POST' && pathname === '/api/login') {
        const now = Date.now();
        const key = req.socket.remoteAddress || 'local';
        const history = (loginAttempts.get(key) || []).filter((entry) => now - entry < 15 * 60 * 1000);
        if (history.length >= 10) throw new HttpError(429, 'Твърде много опити. Изчакайте 15 минути.');
        const body = await readBody(req);
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const user = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
        if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
          history.push(now);
          loginAttempts.set(key, history);
          throw new HttpError(401, 'Имейлът или паролата не са верни.');
        }
        loginAttempts.delete(key);
        const token = crypto.randomBytes(32).toString('base64url');
        const csrfToken = crypto.randomBytes(24).toString('base64url');
        const expiresAt = now + SESSION_TTL_MS;
        const sidHash = crypto.createHash('sha256').update(token).digest('hex');
        db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
        db.prepare('INSERT INTO sessions (sid_hash, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)')
          .run(sidHash, user.id, csrfToken, expiresAt);
        setSessionCookie(res, token, SESSION_TTL_MS / 1000);
        return sendJson(res, 200, { user: publicUser(user), csrfToken });
      }

      if (req.method === 'POST' && pathname === '/api/customer/inquiries') {
        const body = await readBody(req, MAX_UPLOAD_BODY_BYTES);
        const result = createCustomerInquiry(db, body, uploadDir);
        return sendJson(res, 201, {
          id: result.id,
          completeness: result.completeness,
          followUpUrl: `/index.html?view=customer&token=${encodeURIComponent(result.token)}`,
        });
      }

      const customerMatch = pathname.match(/^\/api\/customer\/([A-Za-z0-9_-]{20,80})$/);
      if (req.method === 'GET' && customerMatch) {
        const row = db.prepare('SELECT payload FROM inquiries WHERE public_token = ?').get(customerMatch[1]);
        if (!row) throw new HttpError(404, 'Линкът не е валиден.');
        const inquiry = JSON.parse(row.payload);
        return sendJson(res, 200, {
          inquiry: {
            id: inquiry.id,
            status: inquiry.status,
            contact: { company: inquiry.contact.company, person: inquiry.contact.person, email: inquiry.contact.email },
            geometry: inquiry.geometry,
            accuracy: inquiry.accuracy,
            material: inquiry.material,
            note: inquiry.note,
            completeness: Rules.completeness(inquiry),
            questions: Rules.questions(inquiry),
          },
        });
      }
      if (req.method === 'PUT' && customerMatch) {
        const body = await readBody(req, MAX_UPLOAD_BODY_BYTES);
        const result = updateCustomerInquiry(db, customerMatch[1], body, uploadDir);
        return sendJson(res, 200, result);
      }

      if (pathname.startsWith('/api/')) {
        const user = requireUser(session);
        if (req.method !== 'GET') requireCsrf(req, session);

        if (req.method === 'POST' && pathname === '/api/logout') {
          db.prepare('DELETE FROM sessions WHERE sid_hash = ?').run(session.sidHash);
          setSessionCookie(res, '', 0);
          return sendJson(res, 200, { ok: true });
        }

        if (req.method === 'GET' && pathname === '/api/workspace') {
          return sendJson(res, 200, buildWorkspace(db, user));
        }

        if (pathname === '/api/users') {
          if (user.role !== 'admin') throw new HttpError(403, 'Само администраторът управлява потребителите.');
          if (req.method === 'GET') {
            const users = db.prepare('SELECT id, email, name, role, active, created_at AS createdAt FROM users ORDER BY name')
              .all().map((row) => ({ ...row, active: Boolean(row.active), roleLabel: ROLES[row.role] }));
            return sendJson(res, 200, { users });
          }
          if (req.method === 'POST') {
            const body = await readBody(req);
            const name = safeText(body.name, 'име', 120);
            const email = safeText(body.email, 'имейл', 254).toLowerCase();
            const password = safeText(body.password, 'парола', 200);
            const role = body.role;
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(422, 'Въведете валиден имейл адрес.');
            if (password.length < 10) throw new HttpError(422, 'Паролата трябва да съдържа поне 10 знака.');
            if (!Object.hasOwn(ROLES, role)) throw new HttpError(422, 'Изберете валидна роля.');
            const id = crypto.randomUUID();
            try {
              db.prepare(`
                INSERT INTO users (id, email, name, role, password_hash, active, created_at)
                VALUES (?, ?, ?, ?, ?, 1, ?)
              `).run(id, email, name, role, hashPassword(password), new Date().toISOString());
            } catch (error) {
              if (String(error.message).includes('UNIQUE')) throw new HttpError(409, 'Този имейл вече е регистриран.');
              throw error;
            }
            return sendJson(res, 201, { user: publicUser({ id, email, name, role }) });
          }
        }

        if (pathname === '/api/capacity' && req.method === 'PATCH') {
          if (user.role !== 'production') throw new HttpError(403, 'Само ръководителят на производството променя капацитета.');
          const body = await readBody(req);
          if (!Array.isArray(body.groups)) throw new HttpError(422, 'Невалиден капацитет.');
          const settings = getPlantSettings(db);
          const known = new Map(settings.groups.map((group) => [group.key, group]));
          for (const item of body.groups) {
            const group = known.get(item.key);
            if (!group) throw new HttpError(422, 'Непозната група машини.');
            group.load = item.load === null ? null : safeNumber(item.load, group.label, 0, 200);
          }
          savePlantSettings(db, settings);
          return sendJson(res, 200, { capacity: settings.groups.map((group) => ({ key: group.key, label: group.label, load: group.load, level: Rules.capacityLevel(group.load) })) });
        }

        const fileMatch = pathname.match(/^\/api\/files\/(\d+)\/([0-9a-f-]{36})$/i);
        if (fileMatch && req.method === 'GET') {
          const inquiry = getInquiry(db, fileMatch[1]);
          if (!['sales', 'rd', 'engineering'].includes(user.role) || !canReadInquiry(user.role, inquiry)) {
            throw new HttpError(403, 'Нямате достъп до този файл.');
          }
          const file = (inquiry.files || []).find((item) => item.id === fileMatch[2] && item.storageName);
          if (!file) throw new HttpError(404, 'Файлът не е намерен.');
          const storageName = path.basename(file.storageName);
          const filePath = path.join(uploadDir, storageName);
          if (!fs.existsSync(filePath)) throw new HttpError(404, 'Файлът не е намерен.');
          const data = fs.readFileSync(filePath);
          res.writeHead(200, {
            'Content-Type': file.mimeType || 'application/octet-stream',
            'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'private, no-store',
          });
          return res.end(data);
        }

        const inquiryMatch = pathname.match(/^\/api\/inquiries\/(\d+)(?:\/(decision|offer|rd|procurement|engineering))?$/);
        if (inquiryMatch) {
          const inquiry = getInquiry(db, inquiryMatch[1]);
          const endpoint = inquiryMatch[2];
          if (req.method === 'GET' && !endpoint) {
            if (!canReadInquiry(user.role, inquiry)) throw new HttpError(403, 'Нямате достъп до това запитване.');
            const shaped = shapeInquiry(user.role, inquiry, getPlantSettings(db));
            if (user.role === 'sales') {
              const tokenRow = db.prepare('SELECT public_token FROM inquiries WHERE id = ?').get(inquiry.id);
              shaped.details.customerFollowup = `/index.html?view=customer&token=${encodeURIComponent(tokenRow.public_token)}`;
            }
            return sendJson(res, 200, { inquiry: shaped });
          }
          if (req.method !== 'POST' || !endpoint) throw new HttpError(405, 'Методът не се поддържа.');
          const body = await readBody(req, endpoint === 'offer' ? MAX_JSON_BYTES : MAX_JSON_BYTES);
          if (endpoint === 'decision' || endpoint === 'offer') {
            if (user.role !== 'sales') throw new HttpError(403, 'Само търговецът управлява решенията и офертите.');
            if (endpoint === 'decision') {
              applyDecision(db, inquiry, body);
              const shaped = shapeInquiry(user.role, inquiry, getPlantSettings(db));
              const tokenRow = db.prepare('SELECT public_token FROM inquiries WHERE id = ?').get(inquiry.id);
              shaped.details.customerFollowup = `/index.html?view=customer&token=${encodeURIComponent(tokenRow.public_token)}`;
              return sendJson(res, 200, { inquiry: shaped });
            }
            if (Rules.progress(inquiry) < 95) throw new HttpError(422, 'Офертата може да се изпрати след приключване на задачите на отделите.');
            const settings = getPlantSettings(db);
            const text = Rules.offerText(inquiry, settings);
            inquiry.steps.salesSent = true;
            inquiry.status = 'sent';
            inquiry.messages.push({ from: 'sales', at: new Date().toISOString(), text });
            addHistory(inquiry, 'sales', 'Офертата е отбелязана като изпратена (демо; имейл не е изпратен).');
            saveInquiry(db, inquiry);
            const shaped = shapeInquiry(user.role, inquiry, settings);
            const tokenRow = db.prepare('SELECT public_token FROM inquiries WHERE id = ?').get(inquiry.id);
            shaped.details.customerFollowup = `/index.html?view=customer&token=${encodeURIComponent(tokenRow.public_token)}`;
            return sendJson(res, 200, { inquiry: shaped });
          }
          const expectedRole = endpoint === 'procurement' ? 'procurement' : endpoint;
          if (user.role !== expectedRole) throw new HttpError(403, 'Нямате право да променяте задачите на този отдел.');
          if (!canReadInquiry(user.role, inquiry)) throw new HttpError(403, 'Запитването още не е достъпно за вашия отдел.');
          applyDepartmentUpdate(db, inquiry, user.role, body);
          return sendJson(res, 200, { inquiry: shapeInquiry(user.role, inquiry, getPlantSettings(db)) });
        }

      }

      if (req.method === 'GET') return serveStatic(pathname, res);
      return sendJson(res, 404, { error: 'Страницата не е намерена.' });
    } catch (error) {
      if (res.headersSent || res.destroyed) return;
      const status = error instanceof HttpError ? error.status : 500;
      const message = error instanceof HttpError ? error.message : 'Възникна вътрешна грешка.';
      if (status >= 500) console.error(error);
      return sendJson(res, status, { error: message });
    }
  });

  return { server, db, dataDir };
}

function serveStatic(urlPath, res) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    throw new HttpError(400, 'Невалиден адрес.');
  }
  const requested = decoded === '/' ? '/index.html' : decoded;
  const resolved = path.resolve(PUBLIC_DIR, `.${requested}`);
  if (!resolved.startsWith(`${PUBLIC_DIR}${path.sep}`)) throw new HttpError(404, 'Страницата не е намерена.');
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) throw new HttpError(404, 'Страницата не е намерена.');
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.woff2': 'font/woff2',
  }[path.extname(resolved).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': mime,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    'Referrer-Policy': 'same-origin',
  });
  fs.createReadStream(resolved).pipe(res);
}

if (require.main === module) {
  const { server } = createServer();
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 4173);
  server.listen(port, host, () => {
    console.log(`Demo running at http://${host}:${port}`);
    console.log(`Demo accounts use password: ${process.env.DEMO_PASSWORD || 'Demo2026!'}`);
  });
}

module.exports = {
  createServer,
  hashPassword,
  verifyPassword,
  canReadInquiry,
  shapeInquiry,
  publicUser,
  ROLES,
  DEMO_USERS,
};
