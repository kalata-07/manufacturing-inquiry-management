/*
 * store.js: единственото място, което чете и пише данните.
 * Сега данните са в localStorage на браузъра. Когато добавим обща база данни,
 * се сменя само този файл, а страниците остават същите.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rules.js'), require('./seed.js'));
  else root.Store = factory(root.Rules, root.Seed);
})(typeof self !== 'undefined' ? self : this, function (Rules, Seed) {
  'use strict';

  var KEY = 'mim.v1';
  // При промяна на формата на данните увеличете VERSION: старите данни в браузъра се заменят с примерните.
  var VERSION = 1;
  var storage = null;
  var db = null;
  var lastSaveOk = false;

  function fresh() {
    return { v: VERSION, seq: Seed.SEQ, inquiries: Seed.inquiries(), settings: Seed.settings() };
  }

  function valid(x) {
    return x && x.v === VERSION && Array.isArray(x.inquiries) && x.settings && Array.isArray(x.settings.groups) && typeof x.seq === 'number';
  }

  function read() {
    try {
      var raw = storage && storage.getItem(KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return valid(parsed) ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function write() {
    try {
      if (storage) storage.setItem(KEY, JSON.stringify(db));
      return true;
    } catch (e) {
      return false;
    }
  }

  // Прегледите на снимки (data: адреси) заемат най-много място. Ако хранилището е пълно, махаме тях.
  function dropPreviews() {
    db.inquiries.forEach(function (q) {
      (q.files || []).forEach(function (f) {
        if (typeof f.src === 'string' && f.src.indexOf('data:') === 0) delete f.src;
      });
    });
  }

  function save() {
    lastSaveOk = !!storage && write();
    if (!lastSaveOk && storage) {
      dropPreviews();
      lastSaveOk = write(); // ако и това не мине (блокирано хранилище), продължаваме само в паметта
    }
    return lastSaveOk;
  }

  // false означава, че браузърът не пази данните и те ще се загубят при смяна на страницата.
  function persistent() { ensure(); return lastSaveOk; }

  function init(customStorage) {
    storage = customStorage || null;
    db = read();
    if (!db) db = fresh();
    save();
    return api;
  }

  function ensure() {
    if (!db) {
      var ls = null;
      try { ls = typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { ls = null; }
      init(ls);
    }
  }

  function now() { return new Date().toISOString(); }

  function all() { ensure(); return db.inquiries; }

  function get(id) {
    ensure();
    var n = Number(id);
    for (var i = 0; i < db.inquiries.length; i++) if (db.inquiries[i].id === n) return db.inquiries[i];
    return null;
  }

  function put(inq) {
    ensure();
    inq.updatedAt = now();
    var found = false;
    for (var i = 0; i < db.inquiries.length; i++) if (db.inquiries[i].id === inq.id) { db.inquiries[i] = inq; found = true; }
    if (!found) db.inquiries.unshift(inq);
    save();
    return inq;
  }

  function nextId() { ensure(); db.seq += 1; save(); return db.seq; }

  function add(inq) {
    ensure();
    inq.id = nextId();
    inq.createdAt = now();
    return put(inq);
  }

  function reset() { ensure(); db = fresh(); save(); }

  function settings() { ensure(); return db.settings; }

  function saveSettings() { ensure(); return save(); }

  function log(inq, who, text) {
    inq.history = inq.history || [];
    inq.history.push({ at: now(), who: who, text: text });
  }

  function message(inq, from, text) {
    inq.messages = inq.messages || [];
    inq.messages.push({ from: from, at: now(), text: text });
  }

  function alertDept(inq, dept, text) {
    inq.alerts = inq.alerts || [];
    inq.alerts.push({ dept: dept, at: now(), text: text });
  }

  var api = {
    init: init, all: all, get: get, put: put, add: add, nextId: nextId, reset: reset,
    settings: settings, saveSettings: saveSettings, log: log, message: message, alertDept: alertDept, persistent: persistent,
  };
  return api;
});
