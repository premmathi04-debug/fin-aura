/* FIN AURA — shared utilities (no external dependencies) */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var DEFAULT_CATEGORIES = {
    income: ['Salary', 'Freelancing', 'Scholarship', 'Business', 'Investment Returns', 'Other'],
    expense: ['Food', 'Shopping', 'Education', 'Transportation', 'Entertainment', 'Healthcare', 'Bills', 'Travel', 'Personal Care', 'Other']
  };

  // Chart colours reference the existing design tokens only.
  var CHART_COLORS = [
    'var(--chart-food)', 'var(--chart-shopping)', 'var(--chart-travel)',
    'var(--chart-other)', 'var(--chart-income)', 'var(--chart-expense)',
    'var(--chart-savings)'
  ];

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function currencyCode() {
    try {
      var s = FA.Store && FA.Store.get().settings;
      return (s && s.currency) || 'USD';
    } catch (e) {
      return 'USD';
    }
  }

  function money(value) {
    var n = Number(value);
    if (!isFinite(n)) n = 0;
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: currencyCode(),
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(n);
    } catch (e) {
      return currencyCode() + ' ' + n.toFixed(2);
    }
  }

  function compactMoney(value) {
    var n = Number(value) || 0;
    var abs = Math.abs(n);
    if (abs >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (abs >= 1000) return (n / 1000).toFixed(abs >= 10000 ? 0 : 1) + 'k';
    return n.toFixed(0);
  }

  function isValidISODate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
    var d = new Date(value + 'T00:00:00');
    if (isNaN(d.getTime())) return false;
    return d.getFullYear() === Number(value.slice(0, 4)) &&
      d.getMonth() === Number(value.slice(5, 7)) - 1 &&
      d.getDate() === Number(value.slice(8, 10));
  }

  function toISO(date) {
    var d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '';
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function todayISO() { return toISO(new Date()); }

  function monthKey(value) {
    var v = value || todayISO();
    if (/^\d{4}-\d{2}/.test(String(v))) return String(v).slice(0, 7);
    var d = new Date(v);
    return isNaN(d.getTime()) ? todayISO().slice(0, 7) : d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function addMonths(key, delta) {
    var parts = String(key).split('-');
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1 + Number(delta || 0), 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function monthLabel(key) {
    var parts = String(key).split('-');
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
    try {
      return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(d);
    } catch (e) {
      return String(key);
    }
  }

  function monthShort(key) {
    var parts = String(key).split('-');
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
    try {
      return new Intl.DateTimeFormat(undefined, { month: 'short' }).format(d);
    } catch (e) {
      return String(key);
    }
  }

  function daysInMonth(key) {
    var parts = String(key).split('-');
    return new Date(Number(parts[0]), Number(parts[1]), 0).getDate();
  }

  function formatDate(value) {
    var v = String(value || '');
    if (/^\d{4}-\d{2}-\d{2}T/.test(v)) v = v.slice(0, 10);
    if (!isValidISODate(v)) return String(value || '—');
    var d = new Date(v + 'T00:00:00');
    try {
      return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
    } catch (e) {
      return v;
    }
  }

  function percent(part, total) {
    var t = Number(total);
    if (!t || t <= 0) return 0;
    return round2((Number(part) / t) * 100);
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(Number(value) || 0, min), max);
  }

  function sumBy(list, getter) {
    return (list || []).reduce(function (acc, item) {
      return acc + (Number(getter(item)) || 0);
    }, 0);
  }

  function groupBy(list, getter) {
    return (list || []).reduce(function (acc, item) {
      var key = getter(item);
      (acc[key] = acc[key] || []).push(item);
      return acc;
    }, {});
  }

  function categories(type) {
    var base = DEFAULT_CATEGORIES[type] ? DEFAULT_CATEGORIES[type].slice() : [];
    try {
      var custom = (FA.Store && FA.Store.get().categories && FA.Store.get().categories[type]) || [];
      custom.forEach(function (c) { if (c && base.indexOf(c) === -1) base.push(c); });
    } catch (e) { /* store not ready yet */ }
    return base;
  }

  function categoryColor(name) {
    var all = DEFAULT_CATEGORIES.expense.concat(DEFAULT_CATEGORIES.income);
    var index = all.indexOf(name);
    if (index === -1) {
      var hash = 0;
      String(name || '').split('').forEach(function (ch) { hash = (hash * 31 + ch.charCodeAt(0)) % 997; });
      index = hash;
    }
    return CHART_COLORS[index % CHART_COLORS.length];
  }

  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function slug(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
  }

  function csvCell(value) {
    var s = String(value == null ? '' : value);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function downloadCSV(filename, rows) {
    var csv = (rows || []).map(function (row) {
      return (row || []).map(csvCell).join(',');
    }).join('\r\n');
    var blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function countUp(el, target, formatter) {
    if (!el) return;
    var end = Number(target) || 0;
    var format = formatter || function (n) { return n.toFixed(2); };
    if (el._faAnim) cancelAnimationFrame(el._faAnim);
    if (prefersReducedMotion()) { el.textContent = format(end); return; }
    var startValue = Number(el.dataset.value || 0);
    var startTime = null;
    var duration = 650;

    function step(timestamp) {
      if (startTime === null) startTime = timestamp;
      var p = Math.min((timestamp - startTime) / duration, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = format(startValue + (end - startValue) * eased);
      if (p < 1) el._faAnim = requestAnimationFrame(step);
      else { el.dataset.value = String(end); el._faAnim = null; }
    }
    el._faAnim = requestAnimationFrame(step);
  }

  FA.Utils = {
    DEFAULT_CATEGORIES: DEFAULT_CATEGORIES,
    escapeHTML: escapeHTML,
    round2: round2,
    money: money,
    compactMoney: compactMoney,
    isValidISODate: isValidISODate,
    toISO: toISO,
    todayISO: todayISO,
    monthKey: monthKey,
    addMonths: addMonths,
    monthLabel: monthLabel,
    monthShort: monthShort,
    daysInMonth: daysInMonth,
    formatDate: formatDate,
    percent: percent,
    clamp: clamp,
    sumBy: sumBy,
    groupBy: groupBy,
    categories: categories,
    categoryColor: categoryColor,
    uid: uid,
    slug: slug,
    downloadCSV: downloadCSV,
    prefersReducedMotion: prefersReducedMotion,
    countUp: countUp
  };
})(window.FinAura);
