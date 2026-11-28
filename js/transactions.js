/* FIN AURA — single transaction model shared by Income, Expenses
   and the central Transactions ledger. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var Store = FA.Store;
  var UI = FA.UI;

  function categoryOptions(type, selected) {
    return UI.optionsHTML(U.categories(type), selected || U.categories(type)[0]);
  }

  function formModal(type, existing, defaults) {
    defaults = defaults || {};
    var isEdit = !!existing;
    var txType = existing ? existing.type : (type === 'both' ? 'expense' : type);
    var categories = U.categories(txType);
    var body =
      (type === 'both' ? UI.field('type', 'Transaction type', {
        type: 'select', required: true,
        options: [{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }],
        value: txType
      }) : '') +
      UI.field('title', isEdit ? 'Transaction title' : (txType === 'income' ? 'Income title' : 'Expense title'), {
        required: true, rules: 'required', value: existing ? existing.title : '',
        placeholder: txType === 'income' ? 'e.g. Monthly salary' : 'e.g. Groceries'
      }) +
      UI.field('amount', 'Amount', {
        type: 'number', required: true, rules: 'required positive', min: '0.01',
        value: existing ? existing.amount : '', placeholder: '0.00'
      }) +
      UI.field('category', 'Category', {
        type: 'select', required: true, rules: 'required',
        options: categories, value: existing ? existing.category : categories[0]
      }) +
      UI.field('date', 'Date', {
        type: 'date', required: true, rules: 'required date',
        value: existing ? existing.date : (defaults.date || U.todayISO())
      }) +
      UI.field('description', 'Description', {
        type: 'textarea', span: true, value: existing ? existing.description : '',
        placeholder: 'Optional details about this transaction'
      });

    UI.openModal({
      title: isEdit ? 'Edit transaction' : (type === 'both' ? 'Add transaction' : 'Add ' + txType),
      body: '<div class="form-grid">' + body + '</div>',
      submitText: isEdit ? 'Save changes' : 'Add ' + (type === 'both' ? 'transaction' : txType),
      onOpen: function (form) {
        var typeSelect = form.elements.type;
        if (!typeSelect) return;
        typeSelect.addEventListener('change', function () {
          var list = U.categories(typeSelect.value);
          form.elements.category.innerHTML = UI.optionsHTML(list, list[0]);
        });
      },
      onSubmit: function (form) {
        var data = {
          type: form.elements.type ? form.elements.type.value : txType,
          title: String(form.elements.title.value).trim(),
          amount: U.round2(Number(form.elements.amount.value)),
          category: form.elements.category.value,
          date: form.elements.date.value,
          description: String(form.elements.description.value).trim()
        };
        if (!data.title || !(data.amount > 0) || !U.isValidISODate(data.date)) {
          UI.toast('Please check the highlighted fields.', 'error');
          return false;
        }
        var saved;
        if (isEdit) {
          saved = Store.updateTransaction(existing.id, data);
          UI.toast('Transaction updated successfully.', 'success');
        } else {
          saved = Store.addTransaction(data);
          UI.toast((data.type === 'income' ? 'Income' : 'Expense') + ' added successfully.', 'success');
        }
        if (!saved) return false;
        if (data.type === 'expense' && FA.Budgets) FA.Budgets.notifyWarningsForDate(data.date);
      }
    });
  }

  function tableHTML(items, options) {
    options = options || {};
    if (!items.length) {
      return '<div class="empty-state">' +
        '<div class="empty-icon" aria-hidden="true">◇</div>' +
        '<strong>' + U.escapeHTML(options.emptyTitle || 'No records yet') + '</strong>' +
        '<p>' + U.escapeHTML(options.emptyText || 'Add your first record to see it here.') + '</p>' +
        '</div>';
    }
    var rows = items.map(function (t) {
      var isIncome = t.type === 'income';
      var desc = t.description ? U.escapeHTML(t.description) : '—';
      return '<tr>' +
        (options.showType ? '<td><span class="badge ' + t.type + '">' + (isIncome ? 'Income' : 'Expense') + '</span></td>' : '') +
        '<td><span class="row-title">' + U.escapeHTML(t.title) + '</span><div class="row-sub">' + desc + '</div></td>' +
        '<td><span class="badge accent">' + U.escapeHTML(t.category) + '</span></td>' +
        '<td class="nowrap">' + U.escapeHTML(U.formatDate(t.date)) + '</td>' +
        '<td class="num ' + (isIncome ? 'amount-in' : 'amount-out') + '">' +
          (isIncome ? '+' : '−') + U.money(t.amount) + '</td>' +
        '<td class="actions">' +
          '<button class="icon-action" type="button" data-action="edit" data-id="' + U.escapeHTML(t.id) + '" title="Edit" aria-label="Edit ' + U.escapeHTML(t.title) + '">✎</button>' +
          '<button class="icon-action danger" type="button" data-action="delete" data-id="' + U.escapeHTML(t.id) + '" title="Delete" aria-label="Delete ' + U.escapeHTML(t.title) + '">🗑</button>' +
        '</td></tr>';
    }).join('');

    return '<div class="table-wrap"><table class="data-table"><thead><tr>' +
      (options.showType ? '<th>Type</th>' : '') +
      '<th>Title</th><th>Category</th><th>Date</th><th class="num">Amount</th><th></th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function bindActions(container, refresh) {
    container.onclick = function (event) {
      var button = event.target.closest('[data-action]');
      if (!button) return;
      var action = button.dataset.action;
      var id = button.dataset.id;
      var tx = Store.get().transactions.find(function (t) { return t.id === id; });
      if (!tx) return;

      if (action === 'edit') {
        formModal(tx.type, tx);
      } else if (action === 'delete') {
        UI.confirm('Delete "' + tx.title + '"? This cannot be undone.', function () {
          Store.removeTransaction(id);
          UI.toast('Transaction deleted.', 'success');
          if (refresh) refresh();
        });
      }
    };
  }

  function summaryHTML(items) {
    var income = U.sumBy(items.filter(function (t) { return t.type === 'income'; }), function (t) { return t.amount; });
    var expense = U.sumBy(items.filter(function (t) { return t.type === 'expense'; }), function (t) { return t.amount; });
    return '<div class="grid grid-3">' +
      stat('Records', String(items.length), 'Total in view') +
      stat('Income', U.money(income), 'In current view') +
      stat('Expenses', U.money(expense), 'In current view') +
      '</div>';
  }

  function stat(label, value, meta) {
    return '<div class="stat-card"><div class="stat-top"><span class="stat-label">' + U.escapeHTML(label) + '</span></div>' +
      '<div class="stat-value">' + U.escapeHTML(value) + '</div>' +
      '<div class="stat-meta">' + U.escapeHTML(meta) + '</div></div>';
  }

  function render(type, container) {
    var config = {
      search: true,
      category: true,
      date: true,
      amount: true,
      sort: true,
      type: type === 'both',
      searchPlaceholder: 'Search records by title or note'
    };
    var stateKey = type === 'both' ? 'transactions' : type;
    var addLabel = type === 'both' ? 'Add Transaction' : 'Add ' + (type === 'income' ? 'Income' : 'Expense');

    container.innerHTML =
      '<div class="view-header"><div><h2>' + (type === 'both' ? 'All Transactions' : type === 'income' ? 'Income Management' : 'Expense Management') + '</h2>' +
      '<p>' + (type === 'both' ? 'One ledger for every income and expense record.' : 'Track, search and manage your ' + type + ' records.') + '</p></div>' +
      '<div class="header-actions">' +
      (type === 'both' ? '<button class="btn btn-ghost" type="button" data-export="filtered">Export filtered CSV</button>' : '') +
      '<button class="btn btn-primary" type="button" data-add>' + U.escapeHTML(addLabel) + '</button></div></div>' +
      '<div id="recordSummary"></div>' +
      '<div id="filterMount"></div>' +
      '<div class="card"><div class="card-header"><h3>' +
      (type === 'both' ? 'Transaction history' : type === 'income' ? 'Income history' : 'Expense history') +
      '</h3><span class="subtle" id="recordCount"></span></div><div id="recordTable"></div></div>' +
      (type === 'expense' ? '<div class="card mt-6" id="categorySummary"></div>' : '');

    var summaryEl = container.querySelector('#recordSummary');
    var filterEl = container.querySelector('#filterMount');
    var tableEl = container.querySelector('#recordTable');
    var countEl = container.querySelector('#recordCount');
    var categoryEl = container.querySelector('#categorySummary');

    filterEl.innerHTML = FA.Filters.html(config, FA.UIState.filters[stateKey]);

    function refresh() {
      var all = Store.get().transactions.filter(function (t) {
        return type === 'both' || t.type === type;
      });
      var filters = FA.UIState.filters[stateKey];
      var visible = FA.Filters.apply(all, filters);

      summaryEl.innerHTML = summaryHTML(all);
      tableEl.innerHTML = tableHTML(visible, {
        showType: type === 'both',
        emptyTitle: 'No matching records',
        emptyText: 'Try adjusting your filters or add a new record.'
      });
      countEl.textContent = visible.length + ' of ' + all.length + ' records';

      if (categoryEl) {
        var byCategory = U.groupBy(all, function (t) { return t.category; });
        var rows = Object.keys(byCategory).map(function (name) {
          var total = U.sumBy(byCategory[name], function (t) { return t.amount; });
          return { name: name, total: total, count: byCategory[name].length };
        }).sort(function (a, b) { return b.total - a.total; });
        categoryEl.innerHTML = '<div class="card-header"><h3>Category-wise expense summary</h3></div>' +
          (rows.length ? '<div class="mini-list">' + rows.map(function (row) {
            var pct = U.percent(row.total, U.sumBy(all, function (t) { return t.amount; }));
            return '<div><div class="mini-row"><span class="mini-dot" style="background:' + U.categoryColor(row.name) + '"></span>' +
              '<span class="mini-name">' + U.escapeHTML(row.name) + ' (' + row.count + ')</span>' +
              '<span class="mini-value">' + U.money(row.total) + '</span></div>' +
              '<div class="mini-bar"><span data-width="' + pct.toFixed(1) + '" style="width:0"></span></div></div>';
          }).join('') + '</div>' : '<div class="empty-state"><strong>No expenses to summarise</strong></div>');
        window.requestAnimationFrame(function () {
          Array.prototype.forEach.call(categoryEl.querySelectorAll('[data-width]'), function (bar) {
            bar.style.width = bar.dataset.width + '%';
          });
        });
      }
    }

    FA.Filters.mount(filterEl, config, stateKey, refresh);
    bindActions(container, refresh);
    container.onclick = (function (previous) {
      return function (event) {
        if (event.target.closest('[data-add]')) { formModal(type); return; }
        if (event.target.closest('[data-export="filtered"]')) {
          var records = FA.Filters.apply(
            Store.get().transactions.filter(function (t) { return type === 'both' || t.type === type; }),
            FA.UIState.filters[stateKey]
          );
          FA.Reports.exportTransactions(records, 'filtered-transactions');
          return;
        }
        if (previous) previous(event);
      };
    })(container.onclick);
    refresh();
  }

  FA.Transactions = {
    formModal: formModal,
    tableHTML: tableHTML,
    render: function (view, container) {
      if (view === 'transactions') render('both', container);
      else if (view === 'income') render('income', container);
      else if (view === 'expenses') render('expense', container);
    },
    all: function () { return Store.get().transactions; }
  };
})(window.FinAura);
