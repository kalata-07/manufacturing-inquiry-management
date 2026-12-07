/*
 * seed.js: настройки на примерното предприятие и примерни запитвания.
 * Всички фирми, хора и цени са измислени. №24 е примерът от точка 10 на концепцията.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rules.js'));
  else root.Seed = factory(root.Rules);
})(typeof self !== 'undefined' ? self : this, function (Rules) {
  'use strict';

  function merge(target, over) {
    Object.keys(over).forEach(function (k) {
      var v = over[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) target[k] = merge(target[k] || {}, v);
      else target[k] = v;
    });
    return target;
  }

  function mk(over) {
    var q = merge(Rules.emptyInquiry(), over);
    q.updatedAt = q.updatedAt || q.createdAt;
    return q;
  }

  function settings() {
    return {
      company: 'Примерен завод ООД',
      // Натоварването се задава „на око“ от ръководителя на производството (точка 6.2).
      groups: [
        { key: 'saw', label: 'Рязане', load: null, rate: 35 },
        { key: 'lathe', label: 'Стругове', load: 90, rate: 55 },
        { key: 'mill', label: 'Фрези', load: 55, rate: 60 },
        { key: 'drill', label: 'Пробиване и разстъргване', load: 45, rate: 70 },
        { key: 'grind', label: 'Шлифоване', load: 70, rate: 65 },
        { key: 'outsourced', label: 'Кооперирани операции', load: 40, rate: 0 },
        { key: 'qc', label: 'Контрол', load: null, rate: 35 },
      ],
      hardMaterials: ['34CrNiMo6', '1.4541'],
      hardBlankD: 250,
      bigBlankD: 200,
      bigBlankKg: 100,
      reply: { firstDays: 2, offerDays: 3, offerDaysExtended: 5 },
      marginPct: 20,
      rangePct: 10,
      // Готови отговори (точка 6.4). Полетата в {скоби} се попълват автоматично.
      templates: {
        received: 'Благодарим за запитването №{номер}. Ще ви отговорим до {срок}.',
        clarify: 'Здравейте,\nза да изготвим оферта по запитване №{номер}, ни трябват още:\n{списък}\nМожете да ги добавите тук: {линк}',
        accept: 'Здравейте,\nзапитване №{номер} е прието за оценка. Ще получите оферта до {срок}.',
        extended: 'Здравейте,\nзапитване №{номер} е прието за оценка. Поради висока натовареност ще ви изпратим оферта до {срок}. Благодарим за търпението.',
        reject: 'Здравейте,\nза съжаление детайлът по запитване №{номер} е извън нашите възможности ({причина}). Благодарим ви за интереса.',
        contact: 'Здравейте,\nбихме искали да обсъдим запитване №{номер} по телефона. Кога ви е удобно?',
        offer: 'Здравейте,\nориентировъчната цена по запитване №{номер} е {цена} € на брой при {количество} броя, без ДДС, срок за изработка {седмици} седмици. Цената е ориентировъчна и ще бъде потвърдена окончателно след преглед.',
      },
      rejectReasons: ['размерите са над възможностите на машините', 'количеството е под минималното', 'срокът е твърде кратък', 'материалът не се обработва при нас'],
    };
  }

  function inquiry24() {
    return mk({
      id: 24,
      createdAt: '2026-11-23T09:12:00',
      updatedAt: '2026-11-30T14:20:00',
      status: 'sent',
      contact: { company: 'Хидро Пример ООД', person: 'Иван Петров', email: 'ivan.petrov@example.com', phone: '+359 88 000 0024', country: 'България' },
      files: [
        { name: 'val_izgled.png', kind: 'drawing', size: 68000, src: 'img/shaft-view.png' },
        { name: 'val_razrez.png', kind: 'drawing', size: 74000, src: 'img/shaft-section.png' },
      ],
      geometry: { length: 670, maxDiameter: 240, diameters: 'Ø120 h6; Ø160 h7; отвор Ø100 H8, дълбочина 100', keyways: 'no', threads: 'M80×1,5, дължина 90', centerHoles: 'no', boreD: 40, boreL: 450 },
      accuracy: { tolerance: 'IT6', roughness: '1.6', runout: '' },
      material: { grade: 'other', other: 'Ст45', equivalent: 'yes', accepted: 'C45' },
      processing: { heat: 'none', hardness: '', grinding: 'no', coating: 'none' },
      commercial: { quantity: 10, repeat: 'once', leadWeeks: 8, delivery: '', certificate: '3.1', report: false },
      privacy: { consent: true, nda: false },
      note: 'Здравейте, търсим цена за 10 броя вал по приложените чертежи. Материал Ст45, срок 8 седмици.',
      checklist: { views: true, dims: false, tolerances: false, roughness: false, titleBlock: false },
      scores: { value: 3, chance: 1, fit: 2, urgency: 2 },
      extended: true,
      messages: [
        { from: 'client', at: '2026-11-23T09:12:00', text: 'Здравейте, търсим цена за 10 броя вал по приложените чертежи. Материал Ст45, срок 8 седмици.' },
        { from: 'system', at: '2026-11-23T09:12:00', text: 'Благодарим за запитването №24. Ще ви отговорим до 25.11.2026.' },
        { from: 'sales', at: '2026-11-23T11:40:00', text: 'Здравейте,\nза да изготвим оферта по запитване №24, ни трябват още:\n1. Кои повърхности са функционални и с какви допуски и грапавост са?\n2. Дължината на фланеца Ø240 не е оразмерена (по чертежа излиза 100 mm). Моля потвърдете.\n3. Нужна ли е термообработка?\n4. Приемате ли C45 по EN ISO 683-1 вместо „Ст45“?\nПоради натоварване офертата ще е готова до 5 работни дни след вашия отговор.\nМожете да ги добавите тук: [линк към формата]' },
        { from: 'client', at: '2026-11-24T10:05:00', text: 'Ø120 h6 и Ø160 h7 с Ra 1,6; отворът Ø100 H8 с Ra 3,2; останалите повърхности Ra 6,3. Фланецът е 100 mm. Без термообработка. C45 е добре, искаме сертификат 3.1 за материала.' },
        { from: 'sales', at: '2026-11-24T10:30:00', text: 'Здравейте,\nзапитване №24 е прието за оценка. Поради висока натовареност ще ви изпратим оферта до 01.12.2026. Благодарим за търпението.' },
        { from: 'sales', at: '2026-11-30T14:20:00', text: 'Благодарим за уточненията. Ориентировъчната цена е 860-1 060 € на брой при 10 броя, без ДДС, срок за изработка 7 седмици. Окончателната цена ще потвърдим до 2 работни дни, след като доставчикът потвърди цената на материала.' },
      ],
      history: [
        { at: '2026-11-23T09:12:00', who: 'system', text: 'Запитването е получено през формата. Пълнота 70%, сложност висока.' },
        { at: '2026-11-23T11:40:00', who: 'sales', text: 'Изпратено „Нужно уточнение“ с 4 въпроса.' },
        { at: '2026-11-24T10:05:00', who: 'client', text: 'Клиентът допълни данните през формата. Пълнота 100%.' },
        { at: '2026-11-24T10:30:00', who: 'sales', text: 'Прието с удължен срок. Създадени са задачи към R&D, инженерите и снабдяването.' },
        { at: '2026-11-25T09:40:00', who: 'rd', text: 'Заготовката е потвърдена: прът Ø250 × 680 mm.' },
        { at: '2026-11-25T15:10:00', who: 'rd', text: 'Маршрутът е готов (6 операции). Дълбокото пробиване остава вътрешна операция.' },
        { at: '2026-11-26T11:20:00', who: 'proc', text: 'Доставчик и срок: Стомана Демо АД, 1 седмица.' },
        { at: '2026-11-26T16:05:00', who: 'proc', text: 'Цена на материала 1,80 €/kg. Добавен подизпълнител за рязането: трионът реже до Ø200.' },
        { at: '2026-11-27T10:00:00', who: 'eng', text: 'Моделът е готов.' },
        { at: '2026-11-27T14:30:00', who: 'eng', text: 'Времената по операции са въведени.' },
        { at: '2026-11-27T16:45:00', who: 'eng', text: 'Цената е готова: 958,68 € на брой, диапазон 860-1 060 €.' },
        { at: '2026-11-30T14:20:00', who: 'sales', text: 'Офертата е изпратена на клиента.' },
      ],
      steps: { salesAccepted: true, rdRoute: true, engModel: true, engTimes: true, engPrice: true, procSupplier: true, procPrice: true, salesSent: true },
      rd: {
        blankD: 250, blankL: 680, confirmed: true,
        route: [
          { op: 'Рязане на заготовката', group: 'outsourced', note: 'собственият трион реже до Ø200' },
          { op: 'Струговане отвън', group: 'lathe', note: 'от двете страни' },
          { op: 'Пробиване Ø40 и Ø18', group: 'drill', note: 'Ø40 е дълбоко пробиване, L/D = 11,3' },
          { op: 'Разстъргване Ø100 H8', group: 'lathe', note: '' },
          { op: 'Резба M80×1,5', group: 'lathe', note: '' },
          { op: 'Контрол и протокол', group: 'qc', note: '' },
        ],
        note: 'При следваща поръчка да се провери кована заготовка: материалът е около 59% от себестойността.',
      },
      proc: {
        supplier: 'Стомана Демо АД', pricePerKg: 1.8, deliveryWeeks: 1, certCost: 20,
        services: [{ name: 'Рязане (подизпълнител)', perPiece: 25, perLot: 60 }],
        note: 'Питани са две фирми от списъка с партньори, избрана е по-бързата.',
      },
      eng: {
        times: [null, { setup: 120, run: 180, rate: 55 }, { setup: 60, run: 50, rate: 70 }, { setup: 30, run: 25, rate: 55 }, { setup: 20, run: 15, rate: 55 }, { setup: 0, run: 20, rate: 35 }],
        marginPct: 20, rangePct: 10, leadWeeks: 7, note: '',
      },
    });
  }

  function inquiry25() {
    return mk({
      id: 25,
      createdAt: '2026-12-04T15:20:00',
      status: 'new',
      contact: { company: 'Агро Тест ЕООД', person: 'Мария Георгиева', email: 'm.georgieva@example.com', phone: '+359 88 000 0025', country: 'България' },
      files: [{ name: 'os-35x220.pdf', kind: 'drawing', size: 184000 }],
      revision: 'A',
      geometry: { length: 220, maxDiameter: 35, diameters: 'Ø30 h9 в двата края', keyways: 'no', threads: '', centerHoles: 'yes', boreD: null, boreL: null },
      accuracy: { tolerance: 'IT8', roughness: '3.2', runout: '' },
      material: { grade: 'C45', other: '', equivalent: 'yes', accepted: '' },
      processing: { heat: 'none', hardness: '', grinding: 'no', coating: 'none' },
      commercial: { quantity: 40, repeat: 'series', leadWeeks: 4, delivery: 'До склад в Пловдив', certificate: 'none', report: false },
      privacy: { consent: true, nda: false },
      note: 'Оси за ремонт на транспортни ленти. Ако цената е добра, ще поръчваме на всеки три месеца.',
      messages: [
        { from: 'client', at: '2026-12-04T15:20:00', text: 'Оси за ремонт на транспортни ленти. Ако цената е добра, ще поръчваме на всеки три месеца.' },
        { from: 'system', at: '2026-12-04T15:20:00', text: 'Благодарим за запитването №25. Ще ви отговорим до 08.12.2026.' },
      ],
      history: [{ at: '2026-12-04T15:20:00', who: 'system', text: 'Запитването е получено през формата. Пълнота 100%, сложност ниска.' }],
    });
  }

  function inquiry26() {
    return mk({
      id: 26,
      createdAt: '2026-12-02T10:40:00',
      updatedAt: '2026-12-02T13:15:00',
      status: 'waiting',
      contact: { company: 'Помпи Демо АД', person: 'Георги Николов', email: 'g.nikolov@example.com', phone: '+359 88 000 0026', country: 'България' },
      files: [{ name: 'val-pompa-skica.jpg', kind: 'sketch', size: 412000 }],
      geometry: { length: 450, maxDiameter: 60, diameters: '', keyways: 'yes', threads: 'M30×2', centerHoles: 'unknown', boreD: null, boreL: null },
      accuracy: { tolerance: 'unknown', roughness: 'unknown', runout: '' },
      material: { grade: '42CrMo4', other: '', equivalent: 'no', accepted: '' },
      processing: { heat: 'qt', hardness: '28-32 HRC', grinding: 'unknown', coating: 'none' },
      commercial: { quantity: 20, repeat: 'once', leadWeeks: 6, delivery: '', certificate: '3.1', report: true },
      privacy: { consent: true, nda: true },
      note: 'Нямаме чертеж, пращам скица на ръка по стария вал. Мострата можем да ви я донесем.',
      checklist: { views: false, dims: false, tolerances: false, roughness: false, titleBlock: false },
      messages: [
        { from: 'client', at: '2026-12-02T10:40:00', text: 'Нямаме чертеж, пращам скица на ръка по стария вал. Мострата можем да ви я донесем.' },
        { from: 'system', at: '2026-12-02T10:40:00', text: 'Благодарим за запитването №26. Ще ви отговорим до 04.12.2026.' },
        { from: 'sales', at: '2026-12-02T13:15:00', text: 'Здравейте,\nза да изготвим оферта по запитване №26, ни трябват още:\n1. Кои повърхности са функционални и с какви допуски са (напр. Ø30 k6)?\n2. Каква грапавост се изисква на функционалните повърхности (Ra)?\n3. Нужен е допълнителен изглед или разрез на детайла.\n4. Чертежът не е напълно оразмерен. Моля изпратете липсващите размери.\nМожете да ги добавите тук: [линк към формата]' },
      ],
      history: [
        { at: '2026-12-02T10:40:00', who: 'system', text: 'Запитването е получено през формата. Пълнота 80%, сложност висока.' },
        { at: '2026-12-02T13:15:00', who: 'sales', text: 'Изпратено „Нужно уточнение“ с 4 въпроса.' },
      ],
    });
  }

  function inquiry27() {
    return mk({
      id: 27,
      createdAt: '2026-12-01T08:55:00',
      updatedAt: '2026-12-01T11:05:00',
      status: 'accepted',
      contact: { company: 'Редуктор Проба ООД', person: 'Петър Стоянов', email: 'p.stoyanov@example.com', phone: '+359 88 000 0027', country: 'България' },
      files: [{ name: 'val-reduktor-rev-B.pdf', kind: 'drawing', size: 236000 }],
      revision: 'B',
      geometry: { length: 320, maxDiameter: 50, diameters: 'Ø45 k6 лагерни шийки; Ø50 h7', keyways: 'yes', threads: 'M42×1,5', centerHoles: 'yes', boreD: null, boreL: null },
      accuracy: { tolerance: 'IT6', roughness: '0.8', runout: '0,02 между шийките' },
      material: { grade: 'C45', other: '', equivalent: 'yes', accepted: '' },
      processing: { heat: 'induction', hardness: '50-55 HRC на шийките', grinding: 'yes', coating: 'none' },
      commercial: { quantity: 100, repeat: 'yearly', leadWeeks: 5, delivery: '', certificate: '2.2', report: true },
      privacy: { consent: true, nda: false },
      note: 'Годишна нужда около 400 броя, на четири доставки.',
      checklist: { views: true, dims: true, tolerances: true, roughness: true, titleBlock: true },
      scores: { value: 2, chance: 3, fit: 3, urgency: 2 },
      messages: [
        { from: 'client', at: '2026-12-01T08:55:00', text: 'Годишна нужда около 400 броя, на четири доставки.' },
        { from: 'system', at: '2026-12-01T08:55:00', text: 'Благодарим за запитването №27. Ще ви отговорим до 03.12.2026.' },
        { from: 'sales', at: '2026-12-01T11:05:00', text: 'Здравейте,\nзапитване №27 е прието за оценка. Ще получите оферта до 04.12.2026.' },
      ],
      history: [
        { at: '2026-12-01T08:55:00', who: 'system', text: 'Запитването е получено през формата. Пълнота 100%, сложност средна.' },
        { at: '2026-12-01T11:05:00', who: 'sales', text: 'Прието. Създадени са задачи към R&D, инженерите и снабдяването.' },
      ],
      steps: { salesAccepted: true },
    });
  }

  function inquiries() {
    return [inquiry27(), inquiry26(), inquiry25(), inquiry24()];
  }

  // Данните, с които бутонът „Зареди примера“ попълва формата: запитване №24 така, както го праща клиентът.
  function exampleSubmission() {
    return {
      contact: { company: 'Хидро Пример ООД', person: 'Иван Петров', email: 'ivan.petrov@example.com', phone: '+359 88 000 0024', country: 'България' },
      files: [
        { name: 'val_izgled.png', kind: 'drawing', size: 68000, src: 'img/shaft-view.png' },
        { name: 'val_razrez.png', kind: 'drawing', size: 74000, src: 'img/shaft-section.png' },
      ],
      geometry: { length: 670, maxDiameter: 240, diameters: '', keyways: 'no', threads: 'M80×1,5, дължина 90', centerHoles: '', boreD: 40, boreL: 450 },
      accuracy: { tolerance: '', roughness: '', runout: '' },
      material: { grade: 'other', other: 'Ст45', equivalent: 'yes', accepted: '' },
      processing: { heat: 'unknown', hardness: '', grinding: '', coating: '' },
      commercial: { quantity: 10, repeat: 'once', leadWeeks: 8, delivery: '', certificate: 'none', report: false },
      privacy: { consent: true, nda: false },
      note: 'Здравейте, търсим цена за 10 броя вал по приложените чертежи. Материал Ст45, срок 8 седмици.',
    };
  }

  return { settings: settings, inquiries: inquiries, exampleSubmission: exampleSubmission, SEQ: 27 };
});
