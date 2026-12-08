/*
 * inquiry.js: формата за запитване (клиент).
 * Без параметри в адреса създава ново запитване. С ?id=N клиентът допълва съществуващо.
 */
(function () {
  'use strict';
  var R = window.Rules, E = R.esc, $ = UI.$, $$ = UI.$$;
  var settings = Store.settings();
  var form = $('#form');

  var editId = UI.qs('id');
  var existing = editId ? Store.get(editId) : null;
  var base = existing ? JSON.parse(JSON.stringify(existing)) : R.emptyInquiry();
  var files = (base.files || []).slice();

  UI.mountTopbar('client');

  // ---------- помощни ----------

  function getPath(obj, path) {
    return path.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, obj);
  }
  function setPath(obj, path, value) {
    var keys = path.split('.');
    var last = keys.pop();
    var o = keys.reduce(function (acc, k) { if (acc[k] == null) acc[k] = {}; return acc[k]; }, obj);
    o[last] = value;
  }

  function collect() {
    var q = JSON.parse(JSON.stringify(base));
    $$('[data-path]', form).forEach(function (el) {
      var v;
      if (el.type === 'checkbox') v = el.checked;
      else if (el.hasAttribute('data-num')) v = R.parseNum(el.value);
      else v = el.value.trim();
      setPath(q, el.getAttribute('data-path'), v);
    });
    $$('[data-seg]', form).forEach(function (seg) {
      var on = seg.querySelector('input:checked');
      setPath(q, seg.getAttribute('data-seg'), on ? on.value : '');
    });
    q.files = files.slice();
    return q;
  }

  function fillForm(q) {
    $$('[data-path]', form).forEach(function (el) {
      var v = getPath(q, el.getAttribute('data-path'));
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.hasAttribute('data-num')) el.value = v === null || v === undefined ? '' : R.plain(v);
      else el.value = v === null || v === undefined ? '' : v;
    });
    $$('[data-seg]', form).forEach(function (seg) {
      var v = getPath(q, seg.getAttribute('data-seg'));
      $$('input', seg).forEach(function (i) { i.checked = i.value === v; });
    });
  }

  // ---------- материал ----------

  var grade = $('#grade');
  grade.innerHTML = '<option value="">Изберете</option>' +
    R.MATERIALS.map(function (m) { return '<option value="' + E(m.value) + '">' + E(m.label) + '</option>'; }).join('') +
    '<option value="other">Друго (напишете го)</option>';

  function syncConditional() {
    var isOther = grade.value === 'other';
    $('#otherWrap').hidden = !isOther;
    var hint = '';
    if (isOther) {
      var text = $('#other').value;
      var hit = R.materialCheck(text);
      if (hit) hint = '„' + text.trim() + '“ е старо означение. ' + (hit.approx ? 'Близък съвременен еквивалент е ' : 'Съвременният еквивалент е ') + hit.grade + ' по ' + hit.standard + '. Ще го потвърдим с вас.';
    }
    $('#materialHint').textContent = hint;
    var heat = $('#heat').value;
    $('#hardnessWrap').hidden = !(heat && heat !== 'none' && heat !== 'unknown');
    var noDrawing = files.length > 0 && !files.some(function (f) { return f.kind === 'drawing'; });
    $$('[data-req-nodrawing]').forEach(function (el) { el.hidden = !noDrawing; });
  }

  // ---------- файлове ----------

  function renderFiles() {
    $('#fileList').innerHTML = files.length ? UI.files(files, true) : '';
  }

  function preview(file, done) {
    if (!/^image\//.test(file.type)) return done(null);
    var reader = new FileReader();
    reader.onerror = function () { done(null); };
    reader.onload = function () {
      var img = new Image();
      img.onerror = function () { done(null); };
      img.onload = function () {
        try {
          var k = Math.min(1, 900 / Math.max(img.width, img.height));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * k));
          c.height = Math.max(1, Math.round(img.height * k));
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          var url = c.toDataURL('image/jpeg', 0.72);
          done(url.length < 400000 ? url : null);
        } catch (e) { done(null); }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function addFiles(list) {
    var kind = ($('#kind input:checked') || {}).value || 'drawing';
    Array.prototype.forEach.call(list, function (file) {
      var entry = { name: file.name, size: file.size, kind: kind };
      files.push(entry);
      preview(file, function (src) { if (src) { entry.src = src; renderFiles(); } });
    });
    renderFiles();
    refresh();
  }

  $('#fileInput').addEventListener('change', function (e) { addFiles(e.target.files); e.target.value = ''; });
  var dz = $('.dropzone');
  dz.addEventListener('dragover', function (e) { e.preventDefault(); });
  dz.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files); });
  $('#fileList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-remove]');
    if (!b) return;
    files.splice(Number(b.getAttribute('data-remove')), 1);
    renderFiles();
    refresh();
  });

  // ---------- пълнота ----------

  var FIELD_OF = { file: ['file'], dims: ['length', 'maxDiameter'], material: ['material'], quantity: ['quantity'], lead: ['lead'], contact: ['person', 'email'], equivalent: ['equivalent'], tolerance: ['tolerance'], roughness: ['roughness'], heat: ['heat'] };

  function refresh() {
    syncConditional();
    var c = R.completeness(collect());
    $('#pct').textContent = c.pct + '%';
    var bar = $('#pctBar');
    bar.style.width = c.pct + '%';
    bar.classList.toggle('is-done', c.pct >= 100);
    $('#missing').innerHTML = c.missing.length
      ? '<span>За по-бърз отговор добавете:</span>' + c.missing.map(function (m) {
        return '<button type="button" class="goto' + (m.unknown ? ' is-unknown' : '') + '" data-goto="' + m.key + '" title="' + E(m.label) + (m.unknown ? ' (избрано е „Не знам“)' : '') + '">' + E(m.short) + '</button>';
      }).join('')
      : '<span>Запитването е пълно.</span>';
    return c;
  }

  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);

  // бутоните в долната лента водят до полето, което липсва
  $('#missing').addEventListener('click', function (e) {
    var b = e.target.closest('[data-goto]');
    if (!b) return;
    var f = $('[data-field="' + (FIELD_OF[b.getAttribute('data-goto')] || [])[0] + '"]', form);
    if (!f) return;
    f.scrollIntoView({ behavior: 'smooth', block: 'center' });
    var input = f.querySelector('input:not([type="radio"]):not([type="file"]), select, textarea');
    if (input) input.focus({ preventScroll: true });
  });

  // ---------- проверка преди изпращане ----------

  function clearErrors() {
    $$('.field.has-error', form).forEach(function (f) { f.classList.remove('has-error'); });
    $$('.field .error', form).forEach(function (e) { e.remove(); });
  }

  function fieldError(key, text) {
    var f = $('[data-field="' + key + '"]', form);
    if (!f) return;
    f.classList.add('has-error');
    var s = document.createElement('span');
    s.className = 'error';
    s.textContent = text;
    f.appendChild(s);
  }

  function validate(q) {
    var errors = [];
    function err(key, text) { errors.push(key); fieldError(key, text); }
    if (!q.contact.person) err('person', 'Напишете лице за контакт.');
    if (!q.contact.email) err('email', 'Напишете имейл, на който да отговорим.');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(q.contact.email)) err('email', 'Имейлът изглежда непълен.');
    if (!q.files.length) err('file', 'Прикачете поне един чертеж, скица или снимка.');
    if (q.files.length && !R.hasDrawing(q)) {
      if (!(q.geometry.length > 0)) err('length', 'Без чертеж ни трябва общата дължина.');
      if (!(q.geometry.maxDiameter > 0)) err('maxDiameter', 'Без чертеж ни трябва най-големият диаметър.');
    }
    if (!q.material.grade) err('material', 'Изберете материал или „Друго“.');
    else if (q.material.grade === 'other' && !q.material.other) err('materialOther', 'Напишете марката на материала.');
    if (!(q.commercial.quantity > 0)) err('quantity', 'Напишете колко броя са ви нужни.');
    else if (Math.round(q.commercial.quantity) !== q.commercial.quantity) err('quantity', 'Количеството трябва да е цяло число.');
    if (!(q.commercial.leadWeeks > 0)) err('lead', 'Напишете желания срок в седмици.');
    if (!q.privacy.consent) err('consent', 'Нужно е съгласието ви, за да разгледаме запитването.');
    // число, написано с букви
    $$('[data-num]', form).forEach(function (el) {
      if (el.value.trim() !== '' && R.parseNum(el.value) === null) {
        var f = el.closest('.field');
        if (f && !f.classList.contains('has-error')) {
          f.classList.add('has-error');
          var s = document.createElement('span');
          s.className = 'error';
          s.textContent = 'Въведете число, напр. 12,5.';
          f.appendChild(s);
          errors.push(el.id);
        }
      }
    });
    return errors;
  }

  // ---------- изпращане ----------

  function plainText(html) {
    var d = document.createElement('div');
    d.innerHTML = html;
    return d.textContent;
  }

  function changes(before, after) {
    var out = [];
    ['geometry', 'accuracy', 'material', 'processing', 'commercial'].forEach(function (g) {
      var a = UI.groupRows(before, g), b = UI.groupRows(after, g);
      b.forEach(function (row, i) { if (row[1] !== a[i][1]) out.push(row[0] + ': ' + plainText(row[1])); });
    });
    if (after.files.length > before.files.length) out.push('Нови файлове: ' + after.files.slice(before.files.length).map(function (f) { return f.name; }).join(', '));
    return out;
  }

  function showDone(html) {
    $('#formView').hidden = true;
    $('#sendbar').hidden = true;
    var d = $('#doneView');
    d.innerHTML = html;
    d.hidden = false;
    UI.mountTopbar('client');
    window.scrollTo(0, 0);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    clearErrors();
    var q = collect();
    var errors = validate(q);
    if (errors.length) {
      UI.toast('Проверете отбелязаните полета (' + errors.length + ').');
      var first = $('.field.has-error', form);
      if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (existing) {
      var accept = $('input[name="acceptMaterial"]:checked');
      var hit = q.material.grade === 'other' ? R.materialCheck(q.material.other) : null;
      if (accept && hit && accept.value === 'yes') q.material.accepted = hit.grade;
      var reply = ($('#reply') || { value: '' }).value.trim();
      var diff = changes(existing, q);
      if (accept && hit && accept.value === 'no') diff.push('Материал: клиентът не приема ' + hit.grade + ' вместо „' + q.material.other + '“');
      // ако запитването вече е при отделите, те научават за промяната
      R.afterClientChange(q, diff).forEach(function (a) { Store.alertDept(q, a.dept, a.text); });
      var text = reply;
      if (diff.length) text += (text ? '\n\n' : '') + 'Допълнени данни:\n' + diff.map(function (d) { return '• ' + d; }).join('\n');
      if (!text) text = 'Потвърждавам данните без промени.';
      Store.message(q, 'client', text);
      if (q.status === 'waiting') q.status = 'review';
      var pct = R.completeness(q).pct;
      Store.log(q, 'client', 'Клиентът допълни данните през формата. Пълнота ' + pct + '%.');
      Store.put(q);
      showDone(
        '<div class="tick-big">✓</div><h1>Благодарим, допълнихте запитване №' + q.id + '</h1>' +
        '<p>Пълнотата вече е ' + pct + '%. Ще се свържем с вас, когато офертата е готова.</p>' +
        '<div class="btn-row" style="justify-content:center;margin-top:16px"><a class="btn btn--primary" href="dashboard.html?id=' + q.id + '&amp;tab=chat">Към таблото</a></div>'
      );
      return;
    }

    q.status = 'new';
    var saved = Store.add(q);
    var deadline = R.dateBg(R.addWorkdays(new Date(), settings.reply.firstDays));
    Store.message(saved, 'client', saved.note || 'Запитване за ' + R.title(saved) + ', ' + saved.commercial.quantity + ' бр., изпратено през формата.');
    Store.message(saved, 'system', R.fill(settings.templates.received, { 'номер': saved.id, 'срок': deadline }));
    var auto = R.autoCheck(saved, settings);
    Store.log(saved, 'system', 'Запитването е получено през формата. Пълнота ' + auto.completeness.pct + '%, сложност ' + R.LABELS.complexity[auto.complexity.level].toLowerCase() + '.');
    Store.put(saved);
    showDone(
      '<div class="tick-big">✓</div><h1>Благодарим за запитването №' + saved.id + '</h1>' +
      '<p>Ще ви отговорим до ' + E(deadline) + '.' + (auto.completeness.pct < 100 ? ' Запитването е попълнено на ' + auto.completeness.pct + '%, затова може да ви зададем няколко въпроса.' : '') + '</p>' +
      '<div class="btn-row" style="justify-content:center;margin-top:16px">' +
        '<a class="btn btn--primary" href="dashboard.html?id=' + saved.id + '">Към таблото</a>' +
        '<a class="btn" href="inquiry.html">Ново запитване</a>' +
      '</div>'
    );
  });

  // ---------- пример ----------

  $('#loadExample').addEventListener('click', function () {
    var ex = Seed.exampleSubmission();
    var q = R.emptyInquiry();
    Object.keys(ex).forEach(function (k) { q[k] = ex[k]; });
    files = q.files.slice();
    $$('#kind input').forEach(function (i) { i.checked = i.value === 'drawing'; });
    fillForm(q);
    renderFiles();
    clearErrors();
    refresh();
    UI.toast('Зареден е примерът: вал Ø240×670.');
  });

  // ---------- режим „допълване“ ----------

  function setupClarify() {
    $('#pageTitle').textContent = 'Допълване на запитване №' + existing.id;
    $('#pageLead').textContent = 'Изпратените данни са попълнени. Добавете липсващото.';
    $('#loadExample').hidden = true;
    $('#submitBtn').textContent = 'Изпрати допълнението';
    document.title = 'Допълване на запитване №' + existing.id;

    var qs = R.questions(existing, settings);
    var hit = existing.material.grade === 'other' && !existing.material.accepted ? R.materialCheck(existing.material.other) : null;
    var html = '<b>За офертата ни трябват още:</b>';
    if (qs.length) html += '<ol>' + qs.map(function (x) { return '<li>' + E(x) + '</li>'; }).join('') + '</ol>';
    html += '<p style="margin:10px 0 0">Липсващите полета са в жълто.</p>';
    if (hit) {
      html += '<div class="field" style="margin:12px 0 0"><span class="label">Приемате ли ' + E(hit.grade) + ' по ' + E(hit.standard) + ' вместо „' + E(existing.material.other) + '“?</span>' +
        '<div class="seg"><label><input type="radio" name="acceptMaterial" value="yes"><span>Да</span></label><label><input type="radio" name="acceptMaterial" value="no"><span>Не</span></label></div></div>';
    }
    html += '<div class="field" style="margin:12px 0 0"><label for="reply">Отговор към търговеца (по желание)</label><textarea id="reply" form="form" placeholder="Каквото не се побира в полетата"></textarea></div>';
    var box = $('#clarify');
    box.innerHTML = html;
    box.hidden = false;

    R.completeness(existing).missing.forEach(function (m) {
      (FIELD_OF[m.key] || []).forEach(function (key) {
        var f = $('[data-field="' + key + '"]', form);
        if (f) f.classList.add('is-missing');
      });
    });
  }

  // ---------- старт ----------

  fillForm(base);
  renderFiles();
  if (existing) setupClarify();
  else if (editId) UI.toast('Няма запитване №' + editId + ' в този браузър. Отворена е празна форма.');
  refresh();
})();
