/* FIN AURA — settings, custom categories and data management. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var Store = FA.Store;
  var UI = FA.UI;
  var S = FA.Storage;

  function render(container) {
    var state = Store.get();
    var theme = document.documentElement.getAttribute('data-theme') || 'light';
    var currencyRow = function (code, label) {
      return '<option value="' + code + '"' + (state.settings.currency === code ? ' selected' : '') + '>' + label + '</option>';
    };

    container.innerHTML =
      '<div class="view-header"><div><h2>Settings</h2><p>Appearance, categories, exports and local data controls.</p></div></div>' +
      '<div class="grid grid-2">' +
        '<div class="card"><div class="card-header"><h3>Appearance</h3><span class="badge accent">Saved locally</span></div>' +
          '<div class="form-grid">' +
          UI.field('theme', 'Theme', { type: 'select', options: [{ value: 'light', label: '☾ Light mode' }, { value: 'dark', label: '☀ Dark mode' }], value: theme }) +
          UI.field('currency', 'Display currency', {
            type: 'select', value: state.settings.currency,
            options: [
              { value: 'USD', label: 'USD — US Dollar' },
              { value: 'EUR', label: 'EUR — Euro' },
              { value: 'GBP', label: 'GBP — British Pound' },
              { value: 'INR', label: 'INR — Indian Rupee' },
              { value: 'AUD', label: 'AUD — Australian Dollar' },
              { value: 'CAD', label: 'CAD — Canadian Dollar' },
              { value: 'SGD', label: 'SGD — Singapore Dollar' }
            ]
          }) +
          '</div><p class="hint mt-4">Theme choice is restored automatically after refreshing or restarting the browser.</p>' +
        '</div>' +
        '<div class="card"><div class="card-header"><h3>Data &amp; privacy</h3></div>' +
          '<div class="kv-list">' +
          row('Storage status', S.available() ? 'Available' : 'Unavailable') +
          row('Transactions', String(state.transactions.length)) +
          row('Budgets', String(state.budgets.length)) +
          row('Savings goals', String(state.goals.length)) +
          row('Recurring rules', String(state.recurring.length)) +
          '</div>' +
          '<p class="hint mt-4">FIN AURA stores everything in this browser\'s LocalStorage. No bank credentials or sensitive information are stored.</p>' +
        '</div>' +
      '</div>' +

      '<div class="grid grid-2 mt-6">' +
        '<div class="card"><div class="card-header"><h3>Custom categories</h3></div>' +
          '<div class="form-grid">' +
          UI.field('catType', 'Category type', { type: 'select', options: [{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }], value: 'expense' }) +
          UI.field('catName', 'Category name', { placeholder: 'e.g. Pet care' }) +
          '</div>' +
          '<button class="btn btn-primary btn-sm mt-4" type="button" data-add-category>Add category</button>' +
          ['income', 'expense'].map(function (type) {
            var custom = state.categories[type];
            return '<div class="mt-6"><div class="section-title" style="margin-top:0"><h3>' +
              (type === 'income' ? 'Custom income categories' : 'Custom expense categories') + '</h3></div>' +
              (custom.length ? '<div class="chip-row">' + custom.map(function (name) {
                return '<span class="chip active">' + U.escapeHTML(name) +
                  ' <button class="icon-action danger" type="button" data-remove-category="' + type + '|' + U.escapeHTML(name) + '" title="Remove" aria-label="Remove ' + U.escapeHTML(name) + '">✕</button></span>';
              }).join('') + '</div>' : '<p class="hint">No custom categories yet. Defaults are available in every form.</p>') +
              '</div>';
          }).join('') +
        '</div>' +
        '<div class="stack">' +
          '<div class="card"><div class="card-header"><h3>Export data</h3></div>' +
            '<div class="chip-row">' +
            '<button class="btn btn-ghost btn-sm" type="button" data-export="all">All transactions</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-export="income">Income only</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-export="expense">Expenses only</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-export="report">Monthly report</button>' +
            '</div>' +
            '<p class="hint mt-4">CSV files open in Excel, Sheets and most spreadsheet apps.</p>' +
          '</div>' +
          '<div class="card"><div class="card-header"><h3>Reset options</h3></div>' +
            '<div class="chip-row">' +
            '<button class="btn btn-secondary btn-sm" type="button" data-reset-demo>Reset demo data</button>' +
            '<button class="btn btn-danger btn-sm" type="button" data-clear-all>Clear all data</button>' +
            '</div>' +
            '<p class="hint mt-4">Reset demo data replaces current records with sample data. Clear all data permanently removes every saved record.</p>' +
          '</div>' +
        '</div>' +
      '</div>';

    container.querySelector('[name="theme"]').addEventListener('change', function (event) {
      UI.applyTheme(event.target.value, true);
      UI.toast('Theme updated and saved.', 'success');
    });
    container.querySelector('[name="currency"]').addEventListener('change', function (event) {
      Store.updateSettings({ currency: event.target.value });
      UI.toast('Display currency updated.', 'success');
    });

    container.onclick = function (event) {
      var addCat = event.target.closest('[data-add-category]');
      var removeCat = event.target.closest('[data-remove-category]');
      var exportBtn = event.target.closest('[data-export]');
      var reset = event.target.closest('[data-reset-demo]');
      var clear = event.target.closest('[data-clear-all]');

      if (addCat) {
        var type = container.querySelector('[name="catType"]').value;
        var name = String(container.querySelector('[name="catName"]').value).trim();
        if (!name) { UI.toast('Enter a category name.', 'error'); return; }
        if (!Store.addCategory(type, name)) {
          UI.toast('That category already exists or is built in.', 'warning');
          return;
        }
        UI.toast('Category "' + name + '" added.', 'success');
      } else if (removeCat) {
        var parts = removeCat.dataset.removeCategory.split('|');
        Store.removeCategory(parts[0], parts[1]);
        UI.toast('Category removed.', 'success');
      } else if (exportBtn) {
        var which = exportBtn.dataset.export;
        if (which === 'report') FA.Reports.exportMonthlyReport(U.monthKey(U.todayISO()));
        else if (which === 'all') FA.Reports.exportTransactions(Store.get().transactions, 'all-transactions');
        else FA.Reports.exportByType(which);
      } else if (reset) {
        UI.confirm('Replace all current records with fresh demo data?', function () {
          Store.resetDemoData();
          UI.toast('Demo data restored.', 'success');
        }, { title: 'Reset demo data', submitText: 'Reset data' });
      } else if (clear) {
        UI.confirm('Permanently delete all transactions, budgets, goals and recurring rules?', function () {
          Store.clearAllData();
          UI.toast('All local data cleared.', 'warning');
        }, { title: 'Clear all data', submitText: 'Clear everything' });
      }
    };
  }

  function row(label, value) {
    return '<div class="kv-row"><span>' + U.escapeHTML(label) + '</span><strong>' + U.escapeHTML(value) + '</strong></div>';
  }

  FA.Settings = { render: render };
})(window.FinAura);
