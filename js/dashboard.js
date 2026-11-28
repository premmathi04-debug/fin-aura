/* FIN AURA — dynamic dashboard. All values are derived from
   saved transaction, budget and goal records. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var Store = FA.Store;
  var UI = FA.UI;

  function month() { return FA.UIState.dashboardMonth || U.monthKey(U.todayISO()); }

  function statCard(label, value, kind, icon, index) {
    return '<div class="stat-card ' + kind + '" style="--i:' + index + '">' +
      '<div class="stat-top"><span class="stat-label">' + U.escapeHTML(label) + '</span>' +
      '<span class="stat-icon">' + icon + '</span></div>' +
      '<div class="stat-value" data-count="' + value + '">' + U.money(0) + '</div>' +
      '<div class="stat-meta">Calculated from ' + U.escapeHTML(U.monthLabel(month())) + ' records</div></div>';
  }

  function render(container) {
    var m = month();
    var t = FA.Analytics.totals(m);
    var previous = FA.Analytics.totals(U.addMonths(m, -1));
    var categories = FA.Analytics.categoryTotals(m);
    var budget = FA.Budgets.summary(m);
    var goals = Store.get().goals.slice();
    var recent = Store.get().transactions.slice().sort(function (a, b) {
      return b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt));
    }).slice(0, 6);
    var maxCompare = Math.max(t.income, t.expense, 1);
    var expenseChange = previous.expense > 0 ? U.percent(t.expense - previous.expense, previous.expense) : null;

    container.innerHTML =
      '<div class="view-header"><div><h2>Financial Dashboard</h2>' +
      '<p>Your money at a glance — updated as soon as records change.</p></div>' +
      '<div class="header-actions">' +
      '<input class="input" type="month" data-dashboard-month value="' + U.escapeHTML(m) + '" style="width:160px" aria-label="Dashboard month" />' +
      '<button class="btn btn-ghost" type="button" data-goto="analytics">View analytics</button>' +
      '<button class="btn btn-primary" type="button" data-quick-add>Add transaction</button>' +
      '</div></div>' +

      '<div class="grid grid-4">' +
        statCard('Total Balance', t.savings, 'balance', '₳', 0) +
        statCard('Total Income', t.income, 'income', '↑', 1) +
        statCard('Total Expenses', t.expense, 'expense', '↓', 2) +
        statCard('Total Savings', t.savings, 'savings', '◎', 3) +
      '</div>' +

      '<div class="grid grid-main-side mt-6">' +
        '<div class="stack">' +
          '<div class="card" style="--i:4"><div class="card-header"><h3>Income vs. expense</h3>' +
            '<span class="subtle">' + U.escapeHTML(U.monthLabel(m)) + '</span></div>' +
            '<div class="compare-bars">' +
              compareRow('Income', t.income, maxCompare, 'in') +
              compareRow('Expenses', t.expense, maxCompare, 'out') +
            '</div>' +
            '<div class="kv-list mt-6">' +
              kv('Savings', U.money(t.savings)) +
              kv('Savings rate', t.savingsRate.toFixed(1) + '%') +
              kv('Compared with last month', expenseChange === null ? 'No previous data' :
                (expenseChange > 0 ? '+' : '') + expenseChange.toFixed(1) + '% expenses') +
            '</div>' +
          '</div>' +
          '<div class="card" style="--i:5"><div class="card-header"><h3>Recent transactions</h3>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-goto="transactions">View all</button></div>' +
            (recent.length ? '<div class="mini-list">' + recent.map(function (tx) {
              return '<div class="mini-row">' +
                '<span class="mini-dot" style="background:' + (tx.type === 'income' ? 'var(--success)' : 'var(--danger)') + '"></span>' +
                '<span class="mini-name">' + U.escapeHTML(tx.title) + '<br><small class="text-muted">' +
                U.escapeHTML(tx.category) + ' · ' + U.escapeHTML(U.formatDate(tx.date)) + '</small></span>' +
                '<span class="mini-value ' + (tx.type === 'income' ? 'text-success' : 'text-danger') + '">' +
                (tx.type === 'income' ? '+' : '−') + U.money(tx.amount) + '</span></div>';
            }).join('') + '</div>' : emptyMini('No transactions yet', 'Add income or an expense to get started.')) +
          '</div>' +
        '</div>' +
        '<div class="stack">' +
          '<div class="card" style="--i:6"><div class="card-header"><h3>Monthly spending overview</h3>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-goto="expenses">Details</button></div>' +
            (categories.length ? '<div class="mini-list">' + categories.slice(0, 6).map(function (c) {
              var pct = U.percent(c.value, t.expense);
              return '<div><div class="mini-row"><span class="mini-dot" style="background:' + U.categoryColor(c.name) + '"></span>' +
                '<span class="mini-name">' + U.escapeHTML(c.name) + '</span>' +
                '<span class="mini-value">' + U.money(c.value) + '</span></div>' +
                '<div class="mini-bar"><span data-width="' + pct.toFixed(1) + '" style="width:0"></span></div></div>';
            }).join('') + '</div>' : emptyMini('No expenses this month', 'Your spending categories will appear here.')) +
          '</div>' +
          '<div class="card" style="--i:7"><div class="card-header"><h3>Budget status</h3>' +
            '<span class="badge ' + (budget.percentage >= 100 ? 'danger' : budget.percentage >= 75 ? 'warning' : 'success') + '">' +
            budget.percentage.toFixed(0) + '% used</span></div>' +
            '<div class="kv-list">' +
              kv('Budget', U.money(budget.totalBudget)) +
              kv('Spent', U.money(budget.spent)) +
              kv('Remaining', U.money(budget.remaining)) +
            '</div>' +
            '<div class="progress-track mt-4"><div class="progress-fill ' +
            (budget.percentage >= 100 ? 'danger' : budget.percentage >= 75 ? 'warning' : 'success') +
            '" data-width="' + Math.min(budget.percentage, 100).toFixed(1) + '"></div></div>' +
            '<button class="btn btn-ghost btn-sm mt-4" type="button" data-goto="budget">Open budget planner</button>' +
          '</div>' +
          '<div class="card" style="--i:8"><div class="card-header"><h3>Savings goals</h3>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-goto="goals">View all</button></div>' +
            (goals.length ? '<div class="mini-list">' + goals.slice(0, 3).map(function (g) {
              var pct = U.percent(g.saved, g.target);
              return '<div><div class="mini-row"><span class="mini-name">' + U.escapeHTML(g.name) + '</span>' +
                '<span class="mini-value">' + pct.toFixed(0) + '%</span></div>' +
                '<div class="mini-bar"><span data-width="' + pct.toFixed(1) + '" style="width:0;background:' +
                (pct >= 100 ? 'var(--success)' : 'var(--accent)') + '"></span></div></div>';
            }).join('') + '</div>' : emptyMini('No savings goals', 'Create a goal and track your progress.')) +
          '</div>' +
        '</div>' +
      '</div>';

    var monthInput = container.querySelector('[data-dashboard-month]');
    monthInput.addEventListener('change', function () {
      FA.UIState.dashboardMonth = monthInput.value;
      FA.App.render();
    });

    container.onclick = function (event) {
      var goto = event.target.closest('[data-goto]');
      var quick = event.target.closest('[data-quick-add]');
      if (goto) FA.App.go(goto.dataset.goto);
      if (quick) FA.Transactions.formModal('both');
    };

    window.requestAnimationFrame(function () {
      Array.prototype.forEach.call(container.querySelectorAll('[data-count]'), function (el) {
        U.countUp(el, Number(el.dataset.count), function (n) { return U.money(n); });
      });
      Array.prototype.forEach.call(container.querySelectorAll('[data-width]'), function (el) {
        el.style.width = Math.min(Number(el.dataset.width), 100) + '%';
      });
      Array.prototype.forEach.call(container.querySelectorAll('.compare-fill'), function (el) {
        el.style.width = el.dataset.width + '%';
      });
    });
  }

  function compareRow(label, value, max, cssClass) {
    var pct = U.percent(value, max);
    return '<div class="compare-row"><span>' + label + '</span>' +
      '<div class="compare-track"><div class="compare-fill ' + cssClass + '" data-width="' + pct.toFixed(1) + '"></div></div>' +
      '<span class="compare-value">' + U.money(value) + '</span></div>';
  }

  function kv(label, value) {
    return '<div class="kv-row"><span>' + U.escapeHTML(label) + '</span><strong>' + U.escapeHTML(value) + '</strong></div>';
  }

  function emptyMini(title, text) {
    return '<div class="empty-state" style="padding:var(--space-6)"><div class="empty-icon">◇</div>' +
      '<strong>' + U.escapeHTML(title) + '</strong><p>' + U.escapeHTML(text) + '</p></div>';
  }

  FA.Dashboard = { render: render };
})(window.FinAura);
