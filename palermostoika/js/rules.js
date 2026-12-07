/*
 * rules.js: всички правила на прототипа на едно място.
 * Чисти функции без достъп до страницата, за да се тестват с `node --test tests/*.test.js`.
 * Числата идват от концепцията (точки 4-10). Ако предприятието иска други, сменят се тук.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Rules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var NB = ' ';

  // ---------- помощни ----------

  function parseNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (v === null || v === undefined) return null;
    var s = String(v).replace(/\s| /g, '').replace(',', '.');
    if (s === '') return null;
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  function esc(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // 1054.5 -> "1 054,50"
  function fmt(n, decimals) {
    if (n === null || n === undefined || !isFinite(n)) return '';
    var d = decimals === undefined ? 2 : decimals;
    var parts = Math.abs(n).toFixed(d).split('.');
    var int = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, NB);
    return (n < 0 ? '-' : '') + int + (d > 0 ? ',' + parts[1] : '');
  }

  // число без излишни нули: 1.8 -> "1,8", 55 -> "55"
  function plain(n) {
    if (n === null || n === undefined || !isFinite(n)) return '';
    return String(Math.round(n * 100) / 100).replace('.', ',');
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function dateBg(d) {
    var x = d instanceof Date ? d : new Date(d);
    if (isNaN(x.getTime())) return '';
    return pad(x.getDate()) + '.' + pad(x.getMonth() + 1) + '.' + x.getFullYear();
  }

  function dateTimeBg(d) {
    var x = d instanceof Date ? d : new Date(d);
    if (isNaN(x.getTime())) return '';
    return dateBg(x) + ', ' + pad(x.getHours()) + ':' + pad(x.getMinutes());
  }

  function addWorkdays(from, n) {
    var d = new Date(from.getTime());
    var left = n;
    while (left > 0) {
      d.setDate(d.getDate() + 1);
      var wd = d.getDay();
      if (wd !== 0 && wd !== 6) left--;
    }
    return d;
  }

  function fill(template, vars) {
    return String(template).replace(/\{([^}]+)\}/g, function (m, key) {
      return Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : m;
    });
  }

  // ---------- речници ----------

  var STATUS = {
    new: 'Ново',
    review: 'В преглед',
    waiting: 'Чака уточнение',
    accepted: 'Прието',
    research: 'В проучване',
    pricing: 'Ценообразуване',
    sent: 'Оферта изпратена',
    won: 'Спечелено',
    lost: 'Загубено',
    rejected: 'Отказано',
  };

  var LABELS = {
    complexity: { low: 'Ниска', medium: 'Средна', high: 'Висока' },
    kind: { drawing: 'Чертеж', sketch: 'Скица', photo: 'Снимка на мостра' },
    tolerance: {
      IT5: 'IT5 и по-тесни',
      IT6: 'IT6 (напр. h6, k6)',
      IT7: 'IT7 (напр. h7, H7)',
      IT8: 'IT8-IT9',
      free: 'Свободни (±0,1 mm и по-широки)',
      unknown: 'Не знам',
    },
    roughness: { '0.4': 'Ra 0,4', '0.8': 'Ra 0,8', '1.6': 'Ra 1,6', '3.2': 'Ra 3,2', '6.3': 'Ra 6,3', unknown: 'Не знам' },
    heat: {
      none: 'Не е нужна',
      qt: 'Подобряване',
      quench: 'Обемно закаляване',
      induction: 'Индукционно закаляване',
      case: 'Цементация',
      nitride: 'Азотиране',
      unknown: 'Не знам',
    },
    coating: { none: 'Без покритие', zinc: 'Поцинковане', oxide: 'Оксидиране', other: 'Друго', unknown: 'Не знам' },
    yn: { yes: 'Да', no: 'Не', unknown: 'Не знам' },
    repeat: { once: 'Еднократна поръчка', series: 'Серия', yearly: 'Годишна поръчка' },
    certificate: { none: 'Не е нужен', '2.2': 'Сертификат 2.2', '3.1': 'Сертификат 3.1' },
    role: { client: 'Клиент', sales: 'Търговец', rd: 'R&D', proc: 'Снабдяване', eng: 'Инженери', system: 'Приложението' },
  };

  var MATERIALS = [
    { value: 'C45', label: 'C45 (EN ISO 683-1)', density: 7.85 },
    { value: '42CrMo4', label: '42CrMo4 (EN ISO 683-2)', density: 7.85 },
    { value: '16MnCr5', label: '16MnCr5 (EN ISO 683-3)', density: 7.85 },
    { value: 'S355J2', label: 'S355J2 (EN 10025-2)', density: 7.85 },
    { value: '34CrNiMo6', label: '34CrNiMo6 (EN ISO 683-2)', density: 7.85 },
    { value: '1.4301', label: 'X5CrNi18-10 / 1.4301 (EN 10088-3)', density: 7.9 },
  ];

  // Стари означения -> съвременен еквивалент. Само предложение, потвърждава се от технолог.
  var OLD_GRADES = {
    CT45: { grade: 'C45', standard: 'EN ISO 683-1', approx: false },
    ST45: { grade: 'C45', standard: 'EN ISO 683-1', approx: false },
    '45': { grade: 'C45', standard: 'EN ISO 683-1', approx: false },
    CT3: { grade: 'S235JR', standard: 'EN 10025-2', approx: false },
    '40X': { grade: '41Cr4', standard: 'EN ISO 683-2', approx: false },
    '18XGT': { grade: '20MnCr5', standard: 'EN ISO 683-3', approx: true },
    '09G2C': { grade: 'S355J2', standard: 'EN 10025-2', approx: true },
    '12X18H10T': { grade: 'X6CrNiTi18-10 (1.4541)', standard: 'EN 10088-3', approx: false },
    SHX15: { grade: '100Cr6', standard: 'EN ISO 683-17', approx: false },
  };

  var CYR = {
    'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P', 'С': 'C', 'Т': 'T',
    'Х': 'X', 'У': 'Y', 'Г': 'G', 'Ш': 'SH', 'И': 'I', 'Л': 'L', 'Д': 'D', 'Ф': 'F', 'З': 'Z',
  };

  var STEPS = [
    { key: 'salesAccepted', dept: 'sales', label: 'Прието и потвърдено към клиента', weight: 10 },
    { key: 'rdRoute', dept: 'rd', label: 'Технологичен маршрут и операции', weight: 20 },
    { key: 'engModel', dept: 'eng', label: 'Модел', weight: 15 },
    { key: 'engTimes', dept: 'eng', label: 'Време по операции', weight: 15 },
    { key: 'engPrice', dept: 'eng', label: 'Цена', weight: 15 },
    { key: 'procSupplier', dept: 'proc', label: 'Доставчик и срок', weight: 10 },
    { key: 'procPrice', dept: 'proc', label: 'Цена на материала', weight: 10 },
    { key: 'salesSent', dept: 'sales', label: 'Офертата е изпратена', weight: 5 },
  ];

  var STANDARD_BARS = [10, 12, 14, 16, 18, 20, 22, 25, 28, 30, 32, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90,
    100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 220, 250, 280, 300, 350, 400];

  // Тегла за пълнота, сбор 100.
  var COMPLETENESS = [
    { key: 'file', weight: 20, label: 'Чертеж, скица или снимка', short: 'файл' },
    { key: 'dims', weight: 10, label: 'Обща дължина и най-голям диаметър', short: 'размери' },
    { key: 'material', weight: 15, label: 'Материал', short: 'материал' },
    { key: 'quantity', weight: 10, label: 'Количество', short: 'количество' },
    { key: 'lead', weight: 5, label: 'Желан срок', short: 'срок' },
    { key: 'contact', weight: 5, label: 'Лице за контакт и имейл', short: 'контакт' },
    { key: 'equivalent', weight: 5, label: 'Допуска ли се еквивалентен материал', short: 'еквивалент' },
    { key: 'tolerance', weight: 10, label: 'Допуски на функционалните повърхности', short: 'допуски' },
    { key: 'roughness', weight: 10, label: 'Грапавост на функционалните повърхности', short: 'грапавост' },
    { key: 'heat', weight: 10, label: 'Термообработка', short: 'термообработка' },
  ];

  // ---------- запитване ----------

  function emptyInquiry() {
    var steps = {};
    STEPS.forEach(function (s) { steps[s.key] = false; });
    return {
      id: null,
      createdAt: null,
      updatedAt: null,
      partType: 'shaft',
      status: 'new',
      contact: { company: '', person: '', email: '', phone: '', country: 'България' },
      files: [],
      revision: '',
      geometry: { length: null, maxDiameter: null, diameters: '', keyways: '', threads: '', centerHoles: '', boreD: null, boreL: null },
      accuracy: { tolerance: '', roughness: '', runout: '' },
      material: { grade: '', other: '', equivalent: '', accepted: '' },
      processing: { heat: '', hardness: '', grinding: '', coating: '' },
      commercial: { quantity: null, repeat: 'once', leadWeeks: null, delivery: '', certificate: 'none', report: false },
      privacy: { consent: false, nda: false },
      note: '',
      checklist: {},
      scores: null,
      priorityOverride: '',
      extended: false,
      messages: [],
      history: [],
      alerts: [],
      steps: steps,
      rd: { blankD: null, blankL: null, confirmed: false, route: [], note: '' },
      proc: { supplier: '', pricePerKg: null, deliveryWeeks: null, certCost: null, services: [], note: '' },
      eng: { times: [], marginPct: 20, rangePct: 10, leadWeeks: null, note: '' },
    };
  }

  function title(inq) {
    var g = inq.geometry || {};
    if (g.maxDiameter > 0 && g.length > 0) return 'Вал Ø' + plain(g.maxDiameter) + '×' + plain(g.length);
    return 'Вал';
  }

  function hasDrawing(inq) {
    return (inq.files || []).some(function (f) { return f.kind === 'drawing'; });
  }

  function gradeInfo(value) {
    for (var i = 0; i < MATERIALS.length; i++) if (MATERIALS[i].value === value) return MATERIALS[i];
    return null;
  }

  // Кратко име на материала, с което се работи: приетият еквивалент, иначе каквото е дал клиентът.
  function effectiveGrade(inq) {
    var m = inq.material || {};
    if (m.accepted) return m.accepted;
    if (m.grade === 'other') return (m.other || '').trim();
    return m.grade || '';
  }

  function materialLabel(inq) {
    var m = inq.material || {};
    var g = effectiveGrade(inq);
    if (!g) return '';
    var info = gradeInfo(g);
    var label = info ? info.label : g;
    if (m.accepted && m.grade === 'other' && m.other) label += ', по запитване „' + m.other.trim() + '“';
    return label;
  }

  function density(inq) {
    var g = effectiveGrade(inq);
    var info = gradeInfo(g);
    if (info) return info.density;
    return /CrNi|1\.4\d{3}/i.test(g) ? 7.9 : 7.85;
  }

  function normGrade(text) {
    var s = String(text || '').toUpperCase().replace(/БДС|ГОСТ|BDS|GOST/g, '');
    s = s.replace(/[А-Я]/g, function (ch) { return CYR[ch] || ch; });
    return s.replace(/[\s.\-_()„“"']/g, '');
  }

  function materialCheck(text) {
    var key = normGrade(text);
    if (!key) return null;
    var hit = OLD_GRADES[key];
    return hit ? { grade: hit.grade, standard: hit.standard, approx: hit.approx } : null;
  }

  // ---------- заготовка ----------

  function barFor(maxD) {
    var allowance = maxD <= 50 ? 3 : maxD <= 150 ? 5 : 8;
    var need = maxD + allowance;
    for (var i = 0; i < STANDARD_BARS.length; i++) if (STANDARD_BARS[i] >= need) return STANDARD_BARS[i];
    return Math.ceil(need / 10) * 10;
  }

  function massKg(d, l, rho) {
    return Math.PI / 4 * Math.pow(d / 1000, 2) * (l / 1000) * rho * 1000;
  }

  // Заготовката, която приложението предлага само. R&D може да я смени (inq.rd.blankD / blankL).
  function blank(inq) {
    var g = inq.geometry || {};
    var rd = inq.rd || {};
    var d, l;
    if (rd.blankD > 0 && rd.blankL > 0) {
      d = rd.blankD; l = rd.blankL;
    } else if (g.maxDiameter > 0 && g.length > 0) {
      d = barFor(g.maxDiameter);
      l = g.length + (g.length <= 300 ? 5 : 10);
    } else {
      return null;
    }
    return { d: d, l: l, massKg: massKg(d, l, density(inq)) };
  }

  // ---------- пълнота и въпроси ----------

  function answered(v) { return v !== '' && v !== null && v !== undefined && v !== 'unknown'; }

  function completeness(inq) {
    var g = inq.geometry || {}, m = inq.material || {}, c = inq.commercial || {};
    var a = inq.accuracy || {}, p = inq.processing || {}, k = inq.contact || {};
    var ok = {
      file: (inq.files || []).length > 0,
      dims: g.length > 0 && g.maxDiameter > 0,
      material: !!m.grade && (m.grade !== 'other' || !!(m.other || '').trim()),
      quantity: c.quantity > 0,
      lead: c.leadWeeks > 0,
      contact: !!(k.person || '').trim() && !!(k.email || '').trim(),
      equivalent: m.equivalent === 'yes' || m.equivalent === 'no',
      tolerance: answered(a.tolerance),
      roughness: answered(a.roughness),
      heat: answered(p.heat),
    };
    var unknown = { tolerance: a.tolerance === 'unknown', roughness: a.roughness === 'unknown', heat: p.heat === 'unknown' };
    var pct = 0, missing = [];
    COMPLETENESS.forEach(function (item) {
      if (ok[item.key]) pct += item.weight;
      else missing.push({ key: item.key, label: item.label, short: item.short, unknown: !!unknown[item.key] });
    });
    return { pct: pct, missing: missing };
  }

  var QUESTION = {
    file: 'Моля изпратете чертеж, скица или снимка на детайла.',
    dims: 'Каква е общата дължина и най-големият диаметър на вала?',
    material: 'От какъв материал трябва да е детайлът?',
    quantity: 'Колко броя са ви нужни?',
    lead: 'В какъв срок ви трябват детайлите?',
    equivalent: 'Допуска ли се еквивалентен материал?',
    tolerance: 'Кои повърхности са функционални и с какви допуски са (напр. Ø30 k6)?',
    roughness: 'Каква грапавост се изисква на функционалните повърхности (Ra)?',
    heat: 'Нужна ли е термообработка? Ако да, какъв вид и каква твърдост?',
  };

  var CHECKLIST = [
    { key: 'views', label: 'Има достатъчно изгледи и разрези', question: 'Нужен е допълнителен изглед или разрез на детайла.' },
    { key: 'dims', label: 'Всички размери са оразмерени', question: 'Чертежът не е напълно оразмерен. Моля изпратете липсващите размери.' },
    { key: 'tolerances', label: 'Има допуски', question: null },
    { key: 'roughness', label: 'Има грапавост', question: null },
    { key: 'titleBlock', label: 'Има щампа (материал, мащаб, ревизия)', question: 'Чертежът няма щампа: моля потвърдете материала, мащаба и ревизията.' },
  ];

  function questions(inq) {
    var out = [];
    completeness(inq).missing.forEach(function (m) { if (QUESTION[m.key]) out.push(QUESTION[m.key]); });
    var mat = inq.material || {};
    if (mat.grade === 'other' && !mat.accepted) {
      var hit = materialCheck(mat.other);
      if (hit) out.push('Приемате ли ' + hit.grade + ' по ' + hit.standard + ' вместо „' + mat.other.trim() + '“?');
    }
    var cl = inq.checklist || {};
    CHECKLIST.forEach(function (c) { if (c.question && cl[c.key] === false) out.push(c.question); });
    return out;
  }

  // ---------- сложност ----------

  function isHardGrade(inq, settings) {
    var label = (effectiveGrade(inq) + ' ' + materialLabel(inq)).toLowerCase();
    return ((settings && settings.hardMaterials) || []).some(function (h) { return label.indexOf(String(h).toLowerCase()) !== -1; });
  }

  function operations(inq) {
    var g = inq.geometry || {}, a = inq.accuracy || {}, p = inq.processing || {};
    var ops = ['Струговане'];
    if (g.keyways === 'yes') ops.push('Фрезоване');
    if (g.boreD > 0) ops.push(g.boreL > 0 && g.boreL / g.boreD > 10 ? 'Дълбоко пробиване' : 'Пробиване');
    var fine = (a.tolerance === 'IT5' || a.tolerance === 'IT6') && (a.roughness === '0.4' || a.roughness === '0.8');
    if (p.grinding === 'yes' || fine) ops.push('Шлифоване');
    if (answered(p.heat) && p.heat !== 'none') ops.push('Термообработка');
    if (answered(p.coating) && p.coating !== 'none') ops.push('Покритие');
    return ops;
  }

  function complexity(inq, settings) {
    var s = settings || {};
    var g = inq.geometry || {}, a = inq.accuracy || {};
    var ops = operations(inq);
    var b = blank(inq);
    var reasons = [], strong = false;

    if (ops.indexOf('Дълбоко пробиване') !== -1) {
      strong = true;
      reasons.push('дълбоко пробиване на отвор Ø' + plain(g.boreD) + ' × ' + plain(g.boreL) + NB + 'mm (L/D = ' + fmt(g.boreL / g.boreD, 1) + ')');
    }
    if ((inq.files || []).length > 0 && !hasDrawing(inq)) {
      strong = true;
      reasons.push('само скица или снимка, няма чертеж');
    }
    if (isHardGrade(inq, s)) {
      strong = true;
      reasons.push('труден за набавяне материал');
    }
    var big = b && (b.d >= (s.bigBlankD || 200) || b.massKg >= (s.bigBlankKg || 100));
    if (big) {
      reasons.push('голяма заготовка, около ' + fmt(b.massKg, 0) + NB + 'kg');
      if (ops.length >= 2) strong = true;
    }
    if (ops.length >= 5) strong = true;
    if (ops.length > 1) reasons.push(ops.length + ' вида операции (' + ops.join(', ').toLowerCase() + ')');
    if (a.tolerance === 'IT5' || a.tolerance === 'IT6') reasons.push('тесен допуск ' + a.tolerance);
    if ((g.threads || '').trim()) reasons.push('резба ' + g.threads.trim());

    var level;
    if (strong) level = 'high';
    else if (ops.length === 1 && (a.tolerance === 'free' || a.tolerance === 'IT8') && hasDrawing(inq)) level = 'low';
    else level = 'medium';
    if (level === 'low' && reasons.length === 0) reasons.push('една основна операция, свободни допуски, има чертеж');
    return { level: level, reasons: reasons, operations: ops };
  }

  var OP_GROUP = {
    'Струговане': 'lathe', 'Фрезоване': 'mill', 'Пробиване': 'drill', 'Дълбоко пробиване': 'drill',
    'Шлифоване': 'grind', 'Термообработка': 'outsourced', 'Покритие': 'outsourced',
  };

  function uniq(list) {
    var out = [];
    list.forEach(function (x) { if (x && out.indexOf(x) === -1) out.push(x); });
    return out;
  }

  // Кои групи машини засяга запитването: от маршрута, ако има, иначе от разпознатите операции.
  function usedGroups(inq) {
    var route = (inq.rd && inq.rd.route) || [];
    if (route.length) return uniq(route.map(function (r) { return r.group; }));
    return uniq(operations(inq).map(function (op) { return OP_GROUP[op]; }));
  }

  function suggestRoute(inq) {
    var g = inq.geometry || {};
    var ops = operations(inq);
    var has = function (op) { return ops.indexOf(op) !== -1; };
    var route = [{ op: 'Рязане на заготовката', group: 'saw', note: '' }, { op: 'Струговане', group: 'lathe', note: '' }];
    if (has('Дълбоко пробиване')) route.push({ op: 'Дълбоко пробиване Ø' + plain(g.boreD), group: 'drill', note: '' });
    if (has('Пробиване')) route.push({ op: 'Пробиване Ø' + plain(g.boreD), group: 'drill', note: '' });
    if (has('Фрезоване')) route.push({ op: 'Фрезоване на шпонков канал', group: 'mill', note: '' });
    if (has('Термообработка')) route.push({ op: 'Термообработка', group: 'outsourced', note: '' });
    if (has('Шлифоване')) route.push({ op: 'Шлифоване', group: 'grind', note: '' });
    if (has('Покритие')) route.push({ op: 'Покритие', group: 'outsourced', note: '' });
    route.push({ op: (inq.commercial || {}).report ? 'Контрол и протокол' : 'Контрол', group: 'qc', note: '' });
    return route;
  }

  // ---------- автоматична проверка ----------

  function autoCheck(inq, settings) {
    var s = settings || {};
    var b = blank(inq);
    var mat = inq.material || {};
    var material = mat.grade === 'other' ? materialCheck(mat.other) : null;
    var hard = null;
    if (isHardGrade(inq, s)) hard = 'Материалът ' + effectiveGrade(inq) + ' е в списъка с трудни за набавяне.';
    else if (b && s.hardBlankD && b.d >= s.hardBlankD) hard = 'Прът Ø' + plain(b.d) + ' е в списъка с трудни за набавяне размери.';
    var flags = [];
    if (inq.privacy && inq.privacy.nda) flags.push('Клиентът иска NDA, преди да се разглеждат чертежите.');
    if ((inq.geometry || {}).centerHoles === 'no') flags.push('Клиентът не допуска центрови отвори.');
    return { completeness: completeness(inq), complexity: complexity(inq, s), blank: b, material: material, hardToSource: hard, flags: flags };
  }

  // ---------- приоритет и капацитет ----------

  function suggestScores(inq, settings) {
    var c = inq.commercial || {};
    var b = blank(inq);
    var value = 2;
    if (b && c.quantity > 0) {
      var total = b.massKg * c.quantity;
      value = total < 200 ? 1 : total < 2000 ? 2 : 3;
    }
    var chance = c.repeat === 'yearly' ? 3 : c.repeat === 'series' ? 2 : 1;
    var onlySketch = (inq.files || []).length > 0 && !hasDrawing(inq);
    var fit = onlySketch || isHardGrade(inq, settings) ? 1 : 2;
    var urgency = !(c.leadWeeks > 0) ? 1 : c.leadWeeks <= 3 ? 3 : 2;
    return { value: value, chance: chance, fit: fit, urgency: urgency };
  }

  function priority(scores) {
    var sum = scores.value + scores.chance + scores.fit + scores.urgency;
    return sum >= 10 ? 'A' : sum >= 7 ? 'B' : 'C';
  }

  function capacityLevel(pct) {
    return pct > 85 ? 'red' : pct > 60 ? 'yellow' : 'green';
  }

  // ---------- прогрес и състояние по отдели ----------

  function progress(inq) {
    var steps = inq.steps || {};
    return STEPS.reduce(function (sum, s) { return sum + (steps[s.key] ? s.weight : 0); }, 0);
  }

  var IN_WORK = ['accepted', 'research', 'pricing'];

  function deptState(inq, dept) {
    var st = inq.steps || {};
    if (['sent', 'won', 'lost'].indexOf(inq.status) !== -1) return 'done';
    if (IN_WORK.indexOf(inq.status) === -1) return 'none';
    if (dept === 'rd') return st.rdRoute ? 'done' : 'todo';
    if (dept === 'proc') return st.procSupplier && st.procPrice ? 'done' : 'todo';
    if (dept === 'eng') {
      if (!st.rdRoute) return 'wait';
      return st.engModel && st.engTimes && st.engPrice ? 'done' : 'todo';
    }
    if (dept === 'sales') {
      var allDepts = STEPS.every(function (s) { return s.dept === 'sales' || st[s.key]; });
      return allDepts ? 'todo' : 'wait';
    }
    return 'none';
  }

  function workStatus(inq) {
    var st = inq.steps || {}, rd = inq.rd || {};
    if (st.rdRoute) return 'pricing';
    if (rd.confirmed || (rd.route || []).length) return 'research';
    return 'accepted';
  }

  // ---------- калкулация ----------

  function roundOut(low, high, price) {
    var step = price >= 200 ? 10 : 1;
    return { low: Math.floor(low / step) * step, high: Math.ceil(high / step) * step };
  }

  function calc(inq) {
    var qty = (inq.commercial || {}).quantity;
    var proc = inq.proc || {}, eng = inq.eng || {}, rd = inq.rd || {};
    var out = { ready: false, rows: [], pending: [], cost: 0, price: 0, low: 0, high: 0 };
    if (!(qty > 0)) { out.pending.push('Количество'); return out; }

    var b = blank(inq);
    if (b && proc.pricePerKg > 0) {
      out.rows.push({
        label: 'Материал',
        formula: 'Прът Ø' + plain(b.d) + ' × ' + plain(b.l) + NB + 'mm, ' + effectiveGrade(inq) + ' ≈ ' + fmt(b.massKg, b.massKg < 20 ? 2 : 0) + NB + 'kg × ' + fmt(proc.pricePerKg, 2) + NB + '€/kg',
        perPiece: b.massKg * proc.pricePerKg,
      });
    } else {
      out.pending.push(b ? 'Цена на материала' : 'Размери на заготовката');
    }
    if (proc.certCost > 0) {
      out.rows.push({
        label: LABELS.certificate[(inq.commercial || {}).certificate] && (inq.commercial || {}).certificate !== 'none' ? LABELS.certificate[inq.commercial.certificate] : 'Сертификат за материала',
        formula: plain(proc.certCost) + NB + '€ за партидата / ' + qty + NB + 'бр.',
        perPiece: proc.certCost / qty,
      });
    }
    (proc.services || []).forEach(function (s) {
      var pp = s.perPiece > 0 ? s.perPiece : 0, pl = s.perLot > 0 ? s.perLot : 0;
      if (!pp && !pl) { out.pending.push('Цена за „' + s.name + '“'); return; }
      var parts = [];
      if (pp) parts.push(plain(pp) + NB + '€ на брой');
      if (pl) parts.push(plain(pl) + NB + '€ за партидата / ' + qty + NB + 'бр.');
      out.rows.push({ label: s.name, formula: parts.join(' + '), perPiece: pp + pl / qty });
    });
    (rd.route || []).forEach(function (r, i) {
      if (r.group === 'outsourced') return;
      var t = (eng.times || [])[i];
      var setup = t && t.setup > 0 ? t.setup : 0, run = t && t.run > 0 ? t.run : 0, rate = t && t.rate > 0 ? t.rate : 0;
      if (!t || !rate || (!setup && !run)) { out.pending.push('Време за „' + r.op + '“'); return; }
      var minutes = setup / qty + run;
      out.rows.push({
        label: r.op,
        formula: (setup ? '(' + plain(setup) + ' / ' + qty + ' + ' + plain(run) + NB + 'мин) = ' + plain(minutes) + NB + 'мин' : plain(run) + NB + 'мин') + ' × ' + plain(rate) + NB + '€/ч',
        perPiece: minutes / 60 * rate,
      });
    });
    if (!(rd.route || []).length) out.pending.push('Маршрут от R&D');

    out.cost = out.rows.reduce(function (sum, r) { return sum + r.perPiece; }, 0);
    var margin = eng.marginPct >= 0 ? eng.marginPct : 20;
    var range = eng.rangePct >= 0 ? eng.rangePct : 10;
    out.price = out.cost * (1 + margin / 100);
    var r = roundOut(out.price * (1 - range / 100), out.price * (1 + range / 100), out.price);
    out.low = r.low; out.high = r.high;
    out.marginPct = margin; out.rangePct = range;
    out.ready = out.pending.length === 0 && out.rows.length > 0;
    return out;
  }

  // ---------- решения на търговеца ----------

  function priorityOf(inq, settings) {
    return inq.priorityOverride || priority(inq.scores || suggestScores(inq, settings));
  }

  // Най-натоварената група машини, през която детайлът минава.
  function capacityAdvice(inq, settings) {
    var used = usedGroups(inq);
    var worst = null;
    ((settings && settings.groups) || []).forEach(function (g) {
      if (g.load === null || g.load === undefined || used.indexOf(g.key) === -1) return;
      if (!worst || g.load > worst.load) worst = g;
    });
    return { level: worst ? capacityLevel(worst.load) : 'green', group: worst };
  }

  function suggestDecision(inq, settings) {
    if (questions(inq).length) return 'clarify';
    if (capacityAdvice(inq, settings).level === 'red') return 'extended';
    return 'accept';
  }

  // Готов отговор към клиента (точка 6.4). kind: clarify | accept | extended | reject | contact
  function replyText(kind, inq, settings, opts) {
    var o = opts || {};
    var today = o.today || new Date();
    var t = settings.templates, r = settings.reply;
    var vars = { 'номер': inq.id, 'линк': '[линк към формата]' };
    if (kind === 'clarify') {
      var qs = questions(inq);
      vars['списък'] = qs.length ? qs.map(function (q, i) { return (i + 1) + '. ' + q; }).join('\n') : '1. (напишете въпроса си тук)';
      return fill(t.clarify, vars);
    }
    if (kind === 'accept') { vars['срок'] = dateBg(addWorkdays(today, r.offerDays)); return fill(t.accept, vars); }
    if (kind === 'extended') { vars['срок'] = dateBg(addWorkdays(today, r.offerDaysExtended)); return fill(t.extended, vars); }
    if (kind === 'reject') { vars['причина'] = o.reason || settings.rejectReasons[0]; return fill(t.reject, vars); }
    if (kind === 'contact') return fill(t.contact, vars);
    return '';
  }

  function offerText(inq, settings) {
    var c = calc(inq);
    var weeks = (inq.eng && inq.eng.leadWeeks) || (inq.commercial || {}).leadWeeks;
    return fill(settings.templates.offer, {
      'номер': inq.id,
      'цена': fmt(c.low, 0) + '-' + fmt(c.high, 0),
      'количество': (inq.commercial || {}).quantity,
      'седмици': plain(weeks),
    });
  }

  function bucket(status) {
    if (status === 'new' || status === 'review') return 'new';
    if (status === 'waiting') return 'waiting';
    if (IN_WORK.indexOf(status) !== -1) return 'work';
    return 'closed';
  }

  function sortInquiries(list, by, settings) {
    var PR = { A: 0, B: 1, C: 2 }, CX = { high: 0, medium: 1, low: 2 };
    function newest(a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); }
    var key = {
      priority: function (q) { return PR[priorityOf(q, settings)]; },
      complexity: function (q) { return CX[complexity(q, settings).level]; },
      lead: function (q) { var w = (q.commercial || {}).leadWeeks; return w > 0 ? w : 9999; },
      date: function () { return 0; },
    }[by] || function () { return 0; };
    return list.slice().sort(function (a, b) { return key(a) - key(b) || newest(a, b); });
  }

  // ---------- работа на отделите ----------

  // Времената на инженерите (eng.times) вървят по номер на операцията, затова маршрутът се пипа само оттук.
  function routeAdd(inq, row) {
    inq.rd.route.push(row);
    inq.eng.times = (inq.eng.times || []).slice(0, inq.rd.route.length - 1);
    while (inq.eng.times.length < inq.rd.route.length) inq.eng.times.push(null);
  }

  function routeRemove(inq, index) {
    inq.rd.route.splice(index, 1);
    if (inq.eng.times && inq.eng.times.length > index) inq.eng.times.splice(index, 1);
  }

  function routeSet(inq, rows) {
    inq.rd.route = rows;
    inq.eng.times = rows.map(function () { return null; });
  }

  // Може ли стъпката да се отметне като готова. Връща { ok, why }.
  function canComplete(inq, stepKey) {
    var st = inq.steps || {}, rd = inq.rd || {}, proc = inq.proc || {}, eng = inq.eng || {};
    var no = function (why) { return { ok: false, why: why }; };
    var yes = { ok: true, why: '' };
    var route = rd.route || [];

    if (stepKey === 'rdRoute') {
      if (!route.length) return no('Добавете поне една операция.');
      if (route.some(function (r) { return !(r.op || '').trim(); })) return no('Има операция без име.');
      return yes;
    }
    if (stepKey === 'procSupplier') {
      if (!(proc.supplier || '').trim()) return no('Напишете доставчик.');
      if (!(proc.deliveryWeeks > 0)) return no('Напишете срок на доставка.');
      return yes;
    }
    if (stepKey === 'procPrice') {
      if (!(proc.pricePerKg > 0)) return no('Напишете цена на материала за kg.');
      var cert = (inq.commercial || {}).certificate;
      if (cert && cert !== 'none' && !(proc.certCost >= 0 && proc.certCost !== null && proc.certCost !== '')) return no('Клиентът иска сертификат: напишете цената му (може и 0).');
      var unpriced = (proc.services || []).filter(function (s) { return !(s.perPiece > 0) && !(s.perLot > 0); })[0];
      if (unpriced) return no('Няма цена за „' + unpriced.name + '“.');
      return yes;
    }
    if (stepKey === 'engModel') return st.rdRoute ? yes : no('Чака маршрута от R&D.');
    if (stepKey === 'engTimes') {
      if (!st.rdRoute) return no('Чака маршрута от R&D.');
      for (var i = 0; i < route.length; i++) {
        if (route[i].group === 'outsourced') continue;
        var t = (eng.times || [])[i];
        if (!t || !(t.rate > 0) || (!(t.setup > 0) && !(t.run > 0))) return no('Няма време за „' + route[i].op + '“.');
      }
      return yes;
    }
    if (stepKey === 'engPrice') {
      if (!st.engTimes) return no('Първо отбележете времената като готови.');
      var c = calc(inq);
      return c.ready ? yes : no('Още липсва: ' + c.pending.join(', ') + '.');
    }
    return no('Непозната стъпка.');
  }

  // ---------- връзки между частите ----------

  // Връща като неготови изброените стъпки, ако са били отметнати. Резултат: кои са върнати.
  function invalidate(inq, keys) {
    var hit = [];
    keys.forEach(function (k) { if (inq.steps[k]) { inq.steps[k] = false; hit.push(k); } });
    return hit;
  }

  // Кооперираните операции от маршрута стават услуги, които снабдяването оценява.
  // Услугите, добавени на ръка от снабдяването (без fromRoute), не се пипат.
  function syncServices(inq) {
    var out = { added: [], removed: [] };
    var names = (inq.rd.route || [])
      .filter(function (r) { return r.group === 'outsourced' && (r.op || '').trim(); })
      .map(function (r) { return r.op.trim(); });
    inq.proc.services = (inq.proc.services || []).filter(function (s) {
      if (s.fromRoute && names.indexOf(s.name) === -1) { out.removed.push(s.name); return false; }
      return true;
    });
    names.forEach(function (n) {
      if (inq.proc.services.some(function (s) { return s.name === n; })) return;
      inq.proc.services.push({ name: n, perPiece: null, perLot: null, fromRoute: true });
      out.added.push(n);
    });
    return out;
  }

  // R&D е сменил заготовката: масата и цената на материала вече са други.
  function afterBlankChange(inq) {
    var st = inq.steps || {}, alerts = [];
    var b = blank(inq);
    var size = b ? 'прът Ø' + plain(b.d) + ' × ' + plain(b.l) + ' mm' : 'друг размер';
    if (st.procSupplier || st.procPrice) alerts.push({ dept: 'proc', text: 'R&D промени заготовката на ' + size + '. Проверете наличността и цената.' });
    if (invalidate(inq, ['engPrice']).length) alerts.push({ dept: 'eng', text: 'R&D промени заготовката на ' + size + '. Цената трябва да се потвърди отново.' });
    return alerts;
  }

  // Клиентът е променил данни, докато запитването е при отделите.
  function afterClientChange(inq, changes) {
    if (!changes || !changes.length || IN_WORK.indexOf(inq.status) === -1) return [];
    var text = 'Клиентът промени данните: ' + changes.join('; ') + '.';
    var priceReset = invalidate(inq, ['engPrice']).length > 0;
    return ['rd', 'proc', 'eng'].map(function (d) {
      return { dept: d, text: text + (d === 'eng' && priceReset ? ' Цената трябва да се потвърди отново.' : '') };
    });
  }

  // ---------- ориентиране в картата ----------

  // Петте спирки по пътя на запитването. state: done | current | todo | stopped
  function pathSteps(inq) {
    var st = inq.status;
    var steps = [
      { key: 'received', label: 'Получено', state: 'done' },
      { key: 'review', label: 'Преглед', state: 'todo' },
      { key: 'depts', label: 'Отдели', state: 'todo' },
      { key: 'offer', label: 'Оферта', state: 'todo' },
      { key: 'result', label: 'Резултат', state: 'todo' },
    ];
    function upTo(n) { for (var i = 0; i < n; i++) steps[i].state = 'done'; }
    if (st === 'new' || st === 'review') { steps[1].state = 'current'; }
    else if (st === 'waiting') { steps[1].label = 'Чака уточнение'; steps[1].state = 'current'; }
    else if (st === 'rejected') { steps[1].label = 'Отказано'; steps[1].state = 'stopped'; }
    else if (IN_WORK.indexOf(st) !== -1) {
      if (deptState(inq, 'sales') === 'todo') { upTo(3); steps[3].state = 'current'; }
      else { upTo(2); steps[2].state = 'current'; }
    }
    else if (st === 'sent') { upTo(4); steps[4].state = 'current'; }
    else if (st === 'won') { upTo(5); steps[4].label = 'Спечелено'; }
    else if (st === 'lost') { upTo(4); steps[4].label = 'Загубено'; steps[4].state = 'stopped'; }
    return steps;
  }

  function pendingDepts(inq) {
    if (IN_WORK.indexOf(inq.status) === -1) return [];
    return ['rd', 'proc', 'eng'].filter(function (d) { return deptState(inq, d) !== 'done'; });
  }

  // Какво се очаква от търговеца сега: decide | client | depts | offer | result | closed
  function nextStep(inq) {
    var st = inq.status;
    if (st === 'new' || st === 'review') return 'decide';
    if (st === 'waiting') return 'client';
    if (IN_WORK.indexOf(st) !== -1) return deptState(inq, 'sales') === 'todo' ? 'offer' : 'depts';
    if (st === 'sent') return 'result';
    return 'closed';
  }

  return {
    pathSteps: pathSteps, pendingDepts: pendingDepts, nextStep: nextStep,
    invalidate: invalidate, syncServices: syncServices, afterBlankChange: afterBlankChange, afterClientChange: afterClientChange,
    routeAdd: routeAdd, routeRemove: routeRemove, routeSet: routeSet, canComplete: canComplete,
    priorityOf: priorityOf, capacityAdvice: capacityAdvice, suggestDecision: suggestDecision,
    replyText: replyText, offerText: offerText, bucket: bucket, sortInquiries: sortInquiries,
    NB: NB,
    parseNum: parseNum, esc: esc, fmt: fmt, plain: plain, fill: fill,
    dateBg: dateBg, dateTimeBg: dateTimeBg, addWorkdays: addWorkdays,
    STATUS: STATUS, LABELS: LABELS, MATERIALS: MATERIALS, STEPS: STEPS, CHECKLIST: CHECKLIST, COMPLETENESS: COMPLETENESS,
    emptyInquiry: emptyInquiry, title: title, hasDrawing: hasDrawing,
    effectiveGrade: effectiveGrade, materialLabel: materialLabel, materialCheck: materialCheck,
    blank: blank, barFor: barFor, massKg: massKg, density: density,
    completeness: completeness, questions: questions,
    operations: operations, complexity: complexity, usedGroups: usedGroups, suggestRoute: suggestRoute,
    autoCheck: autoCheck,
    suggestScores: suggestScores, priority: priority, capacityLevel: capacityLevel,
    progress: progress, deptState: deptState, workStatus: workStatus,
    calc: calc,
  };
});
