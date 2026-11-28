/* FIN AURA — reusable search / filter / sort system. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;

  function allCategories() {
    var list = U.categories('income').concat(U.categories('expense'));
    return list.filter(function (c, i) { return list.indexOf(c) === i; }).sort();
  }

  function defaultState() {
    return { search: '', type: '', category: '', from: '', to: '', min: '', max: '', sort: 'newest' };
  }

  function html(config, state) {
    config = config || {};
    state = Object.assign(defaultState(), state || {});
    var parts = [];

    if (config.search !== false) {
      parts.push(
        '<div class="field"><label>Search</label>' +
        '<input class="input" type="search" data-f="search" placeholder="' +
        U.escapeHTML(config.searchPlaceholder || 'Search by title or description') + '" value="' + U.escapeHTML(state.search) + '" />' +
        '<div class="field-error"></div></div>'
      );
    }
    if (config.type !== false) {
      parts.push('<div class="field"><label>Type</label><select class="input" data-f="type">' +
        '<option value="">All types</option>' +
        '<option value="income"' + (state.type === 'income' ? ' selected' : '') + '>Income</option>' +
        '<option value="expense"' + (state.type === 'expense' ? ' selected' : '') + '>Expense</option>' +
        '</select><div class="field-error"></div></div>');
    }
    if (config.category !== false) {
      parts.push('<div class="field"><label>Category</label><select class="input" data-f="category">' +
        '<option value="">All categories</option>' +
        FA.UI.optionsHTML(allCategories(), state.category) +
        '</select><div class="field-error"></div></div>');
    }
    if (config.date !== false) {
      parts.push('<div class="field"><label>From</label><input class="input" type="date" data-f="from" value="' + U.escapeHTML(state.from) + '" /><div class="field-error"></div></div>');
      parts.push('<div class="field"><label>To</label><input class="input" type="date" data-f="to" value="' + U.escapeHTML(state.to) + '" /><div class="field-error"></div></div>');
    }
    if (config.amount !== false) {
      parts.push('<div class="field"><label>Min amount</label><input class="input" type="number" step="0.01" min="0" data-f="min" placeholder="0.00" value="' + U.escapeHTML(state.min) + '" /><div class="field-error"></div></div>');
      parts.push('<div class="field"><label>Max amount</label><input class="input" type="number" step="0.01" min="0" data-f="max" placeholder="Any" value="' + U.escapeHTML(state.max) + '" /><div class="field-error"></div></div>');
    }
    if (config.sort !== false) {
      var options = config.sortOptions || [
        { value: 'newest', label: 'Newest first' },
        { value: 'oldest', label: 'Oldest first' },
        { value: 'highest', label: 'Highest amount' },
        { value: 'lowest', label: 'Lowest amount' }
      ];
      parts.push('<div class="field"><label>Sort by</label><select class="input" data-f="sort">' +
        FA.UI.optionsHTML(options, state.sort) + '</select><div class="field-error"></div></div>');
    }

    parts.push('<div class="filter-actions">' +
      '<button class="btn btn-ghost btn-sm" type="button" data-f="clear">Clear filters</button>' +
      '</div>');

    return '<div class="filter-bar no-print">' + parts.join('') + '</div>';
  }

  function read(container) {
    var result = defaultState();
    Array.prototype.forEach.call(container.querySelectorAll('[data-f]'), function (el) {
      var key = el.dataset.f;
      if (key && key !== 'clear' && key in result) result[key] = String(el.value || '').trim();
    });
    return result;
  }

  function mount(container, config, stateKey, onChange) {
    FA.UIState.filters[stateKey] = Object.assign(defaultState(), FA.UIState.filters[stateKey] || {});
    var state = FA.UIState.filters[stateKey];

    // Restore values after the markup has been inserted.
    Array.prototype.forEach.call(container.querySelectorAll('[data-f]'), function (el) {
      var key = el.dataset.f;
      if (key && key !== 'clear' && state[key] !== undefined) el.value = state[key];
    });

    container.addEventListener('input', handle);
    container.addEventListener('change', handle);
    container.addEventListener('click', handle);

    function handle(event) {
      var key = event.target.dataset && event.target.dataset.f;
      if (!key) return;
      if (key === 'clear') {
        state = FA.UIState.filters[stateKey] = defaultState();
        mountValues(state);
        onChange();
        return;
      }
      state[key] = String(event.target.value || '').trim();
      onChange();
    }

    function mountValues(values) {
      Array.prototype.forEach.call(container.querySelectorAll('[data-f]'), function (el) {
        var key = el.dataset.f;
        if (key && key !== 'clear' && values[key] !== undefined) el.value = values[key];
      });
    }
  }

  function apply(items, filters) {
    var f = Object.assign(defaultState(), filters || {});
    var query = f.search.toLowerCase();

    var result = (items || []).filter(function (item) {
      if (query && String(item.title || '').toLowerCase().indexOf(query) === -1 &&
          String(item.description || '').toLowerCase().indexOf(query) === -1) return false;
      if (f.type && item.type !== f.type) return false;
      if (f.category && item.category !== f.category) return false;
      if (f.from && item.date < f.from) return false;
      if (f.to && item.date > f.to) return false;
      if (f.min !== '' && f.min !== null && Number(item.amount) < Number(f.min)) return false;
      if (f.max !== '' && f.max !== null && Number(item.amount) > Number(f.max)) return false;
      return true;
    });

    result.sort(function (a, b) {
      switch (f.sort) {
        case 'oldest': return a.date.localeCompare(b.date) || String(a.createdAt).localeCompare(String(b.createdAt));
        case 'highest': return Number(b.amount) - Number(a.amount) || b.date.localeCompare(a.date);
        case 'lowest': return Number(a.amount) - Number(b.amount) || b.date.localeCompare(a.date);
        case 'title': return String(a.title).localeCompare(String(b.title));
        default: return b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt));
      }
    });

    return result;
  }

  FA.Filters = {
    html: html,
    mount: mount,
    read: read,
    apply: apply,
    defaults: defaultState
  };
})(window.FinAura);
