/* استمارة بيانات المسجد — مشتركة بين بوابة المسؤول وشاشة الإدارة. يُحمَّل بعد app.js. */

var MOSQUE_DETAILS_STATUS = {
  none: { label: 'لم تبدأ', badge: 'badge-off' },
  draft: { label: 'محفوظة ولم تُسلَّم', badge: 'badge-excused' },
  changed: { label: 'معدّلة بعد التسليم', badge: 'badge-excused' },
  submitted: { label: 'تم التسليم', badge: 'badge-volunteer' },
};

function mosqueStatusBadge(status) {
  var s = MOSQUE_DETAILS_STATUS[status] || MOSQUE_DETAILS_STATUS.none;
  return '<span class="badge ' + s.badge + '">' + s.label + '</span>';
}

function mosqueMapUrl(d) {
  if (!d) return '';
  if (d.lat != null && d.lng != null) return 'https://www.google.com/maps?q=' + d.lat + ',' + d.lng;
  return d.mapLink || '';
}

function createMosqueDetailsForm(box, initial) {
  var d = initial || {};
  var point = d.lat != null ? { lat: d.lat, lng: d.lng, accuracy: d.accuracy } : null;
  var dirty = false;
  var seq = 0;

  function input(key, label, mode) {
    return '<div class="field"><label for="md_' + key + '">' + label + '</label>' +
      '<input type="text" id="md_' + key + '"' + (mode ? ' inputmode="' + mode + '"' : '') +
      ' value="' + esc(d[key] == null ? '' : d[key]) + '"></div>';
  }

  function choice(name, label, value, yes, no) {
    function radio(v, text, checked) {
      return '<label><input type="radio" name="' + name + '" value="' + v + '"' + (checked ? ' checked' : '') + '> ' + text + '</label>';
    }
    return '<div class="field"><label>' + label + '</label><div class="radio-row">' +
      radio('1', yes || 'نعم', value === true) + radio('0', no || 'لا', value === false) + '</div></div>';
  }

  function annexHtml(a) {
    var n = ++seq;
    return '<div class="md-annex" data-n="' + n + '">' +
      '<div class="field"><label>وصف الملحق بالتفصيل</label><textarea class="md-annex-desc" maxlength="500">' + esc(a.description || '') + '</textarea></div>' +
      choice('md_closed_' + n, 'حالة الملحق', a.closed, 'مغلق', 'مستغَل') +
      '<div class="field md-annex-user-field"' + (a.closed === true ? ' hidden' : '') + '><label>اسم الذي يستغله</label>' +
      '<input type="text" class="md-annex-user" maxlength="120" value="' + esc(a.user || '') + '"></div>' +
      '<button type="button" class="btn btn-sm btn-plain" data-md="remove-annex">حذف هذا الملحق</button></div>';
  }

  function section(title, body) {
    return '<fieldset class="md-section"><legend>' + title + '</legend><div class="form-grid">' + body + '</div></fieldset>';
  }

  box.innerHTML =
    section('المساحات والأدوار',
      input('totalArea', 'المساحة الكلية للأرض (متر مربع)', 'decimal') +
      input('hallArea', 'مساحة صحن المسجد (متر مربع)', 'decimal') +
      '<div class="notice notice-warn" id="md_areaWarn" hidden>مساحة الصحن أكبر من المساحة الكلية للأرض. راجع الرقمين.</div>' +
      input('floors', 'عدد الأدوار (كلها، شاملة البدروم)', 'numeric')) +
    section('مصلى السيدات',
      choice('md_hasWomenArea', 'هل يوجد مصلى للسيدات؟', d.hasWomenArea) +
      '<div id="md_womenBox"' + (d.hasWomenArea === true ? '' : ' hidden') + '>' + input('womenArea', 'مساحة مصلى السيدات (متر مربع)', 'decimal') + '</div>') +
    section('حول المسجد',
      choice('md_hasOpenSpace', 'هل توجد مساحة فضاء حول المسجد؟', d.hasOpenSpace) +
      choice('md_hasEidYard', 'هل بالمسجد ساحة للعيد؟', d.hasEidYard)) +
    section('الحدود (إجبارية عند التسليم)',
      input('boundaryEast', 'الحد الشرقي *') + input('boundaryWest', 'الحد الغربي *') +
      input('boundaryNorth', 'الحد البحري *') + input('boundarySouth', 'الحد القبلي *')) +
    section('الملحقات',
      choice('md_hasAnnexes', 'هل يوجد للمسجد ملحقات؟', d.hasAnnexes) +
      '<div id="md_annexBox"' + (d.hasAnnexes === true ? '' : ' hidden') + '>' +
        '<div id="md_annexes">' + ((d.annexes && d.annexes.length) ? d.annexes : [{}]).map(annexHtml).join('') + '</div>' +
        '<button type="button" class="btn btn-sm btn-plain" data-md="add-annex">➕ إضافة ملحق آخر</button>' +
      '</div>') +
    section('موقع المسجد',
      '<button type="button" class="btn" data-md="locate">📍 حدد موقعي (وأنا عند المسجد)</button>' +
      '<div id="md_point" class="notice notice-info" hidden></div>' +
      '<div class="field"><label for="md_mapLink">أو الصق لينك الموقع من خرائط جوجل</label>' +
      '<input type="url" id="md_mapLink" dir="ltr" maxlength="500" value="' + esc(d.mapLink || '') + '"></div>');

  function find(selector) { return box.querySelector(selector); }

  function picked(name) {
    var r = find('input[name="' + name + '"]:checked');
    return r ? r.value === '1' : null;
  }

  function showPoint(message) {
    var node = find('#md_point');
    node.hidden = !message && !point;
    if (message) { node.textContent = message; return; }
    if (!point) return;
    node.innerHTML = 'تم حفظ موقع' + (point.accuracy ? ' بدقة حوالي ' + esc(point.accuracy) + ' متر' : '') + '. ' +
      '<a href="' + esc(mosqueMapUrl(point)) + '" target="_blank" rel="noopener">اتأكد على الخريطة</a> ' +
      '<button type="button" class="btn btn-sm btn-plain" data-md="clear-point">مسح الموقع</button>';
  }

  function areaWarning() {
    var total = Number(toLatinDigits(find('#md_totalArea').value));
    var hall = Number(toLatinDigits(find('#md_hallArea').value));
    find('#md_areaWarn').hidden = !(total > 0 && hall > total);
  }

  box.oninput = function () { dirty = true; areaWarning(); };

  box.onchange = function (ev) {
    dirty = true;
    var name = ev.target.name || '';
    if (name === 'md_hasWomenArea') find('#md_womenBox').hidden = picked(name) !== true;
    if (name === 'md_hasAnnexes') find('#md_annexBox').hidden = picked(name) !== true;
    if (name.indexOf('md_closed_') === 0) {
      ev.target.closest('.md-annex').querySelector('.md-annex-user-field').hidden = picked(name) === true;
    }
  };

  box.onclick = function (ev) {
    var button = ev.target.closest('[data-md]');
    if (!button) return;
    var action = button.getAttribute('data-md');
    if (action === 'add-annex') find('#md_annexes').insertAdjacentHTML('beforeend', annexHtml({}));
    if (action === 'remove-annex') button.closest('.md-annex').remove();
    if (action === 'clear-point') { point = null; showPoint(); }
    if (action === 'locate') {
      if (!navigator.geolocation) { showPoint('جهازك لا يدعم تحديد الموقع. الصق لينك خرائط جوجل.'); return; }
      showPoint('جاري تحديد الموقع...');
      navigator.geolocation.getCurrentPosition(function (pos) {
        point = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) };
        dirty = true;
        showPoint();
      }, function () {
        showPoint('تعذّر تحديد الموقع. اسمح للمتصفح باستخدام الموقع وحاول تاني، أو الصق لينك خرائط جوجل.');
      }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
      return;
    }
    dirty = true;
  };

  showPoint();
  areaWarning();

  return {
    read: function () {
      var out = {
        hasWomenArea: picked('md_hasWomenArea'),
        hasOpenSpace: picked('md_hasOpenSpace'),
        hasEidYard: picked('md_hasEidYard'),
        hasAnnexes: picked('md_hasAnnexes'),
        lat: point ? point.lat : null,
        lng: point ? point.lng : null,
        accuracy: point ? point.accuracy : null,
      };
      ['totalArea', 'hallArea', 'floors', 'womenArea', 'boundaryEast', 'boundaryWest',
        'boundaryNorth', 'boundarySouth', 'mapLink'].forEach(function (key) {
        out[key] = find('#md_' + key).value.trim();
      });
      out.annexes = Array.prototype.map.call(box.querySelectorAll('.md-annex'), function (row) {
        return {
          description: row.querySelector('.md-annex-desc').value.trim(),
          closed: picked('md_closed_' + row.getAttribute('data-n')),
          user: row.querySelector('.md-annex-user').value.trim(),
        };
      });
      return out;
    },
    isDirty: function () { return dirty; },
    markSaved: function () { dirty = false; },
  };
}

function toLatinDigits(value) {
  return String(value || '')
    .replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); })
    .replace(/[۰-۹]/g, function (c) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(c); })
    .replace(/٫/g, '.');
}

/** صف التقرير لمسجد: من آخر نسخة مُسلَّمة فقط. */
function mosqueReportRow(m, index) {
  var d = m.submitted;
  var state = (MOSQUE_DETAILS_STATUS[m.status] || MOSQUE_DETAILS_STATUS.none).label;
  var head = [String(m.sortOrder || index + 1), m.name || '', m.mujawra || '', state];
  if (!d) return head.concat(['', '', '', '', '', '', '', '', '', '', '', '']);
  function yes(v) { return v === true ? 'نعم' : v === false ? 'لا' : ''; }
  function num(v) { return v == null ? '' : String(v); }
  var annexes = (d.annexes || []).map(function (a) {
    var who = a.closed === true ? 'مغلق' : (a.user ? 'يستغله: ' + a.user : '');
    return [a.description, who].filter(Boolean).join(' — ');
  }).join(' | ');
  return head.concat([
    num(d.totalArea), num(d.hallArea), num(d.floors),
    d.hasWomenArea === true ? (d.womenArea == null ? 'نعم' : d.womenArea + ' م²') : yes(d.hasWomenArea),
    yes(d.hasOpenSpace), yes(d.hasEidYard),
    d.hasAnnexes === true ? (annexes || 'نعم') : yes(d.hasAnnexes),
    d.boundaryEast || '', d.boundaryWest || '', d.boundaryNorth || '', d.boundarySouth || '',
    mosqueMapUrl(d),
  ]);
}

/** ملف CSV يفتح في Excel. النص اللي يبدأ بعلامة معادلة بيتعطّل. */
function toExcelCsv(headers, rows) {
  function cell(value) {
    var s = String(value == null ? '' : value);
    if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return '﻿' + [headers].concat(rows).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
}
