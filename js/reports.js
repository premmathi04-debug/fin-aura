/* FIN AURA — CSV exports and report data. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var Store = FA.Store;

  function exportTransactions(list, filenameBase) {
    var rows = [[
      'Transaction ID', 'Title', 'Type', 'Category', 'Amount', 'Date', 'Description'
    ]];
    (list || []).forEach(function (t) {
      rows.push([
        t.id, t.title, t.type, t.category, U.round2(t.amount).toFixed(2), t.date, t.description
      ]);
    });
    U.downloadCSV((filenameBase || 'transactions') + '-' + U.todayISO() + '.csv', rows);
    FA.UI.toast('CSV export completed (' + (list || []).length + ' records).', 'success');
  }

  function exportByType(type) {
    var list = Store.get().transactions.filter(function (t) { return t.type === type; });
    exportTransactions(list, type);
  }

  function exportMonthlyReport(monthKey) {
    var t = FA.Analytics.totals(monthKey);
    var categories = FA.Analytics.categoryTotals(monthKey);
    var budget = FA.Budgets.summary(monthKey);
    var goals = Store.get().goals;
    var rows = [['FIN AURA Monthly Report', U.monthLabel(monthKey)], []];
    rows.push(['Metric', 'Value']);
    rows.push(['Total income', t.income.toFixed(2)]);
    rows.push(['Total expenses', t.expense.toFixed(2)]);
    rows.push(['Total savings', t.savings.toFixed(2)]);
    rows.push(['Savings rate (%)', t.savingsRate.toFixed(2)]);
    rows.push(['Highest spending category', categories.length ? categories[0].name : '—']);
    rows.push(['Highest category amount', categories.length ? categories[0].value.toFixed(2) : '0.00']);
    rows.push([]);
    rows.push(['Budget', 'Value']);
    rows.push(['Total budget', budget.totalBudget.toFixed(2)]);
    rows.push(['Amount spent', budget.spent.toFixed(2)]);
    rows.push(['Remaining', budget.remaining.toFixed(2)]);
    rows.push(['Usage (%)', budget.percentage.toFixed(2)]);
    rows.push([]);
    rows.push(['Savings goals', 'Value']);
    rows.push(['Goal count', String(goals.length)]);
    rows.push(['Total target', U.sumBy(goals, function (g) { return g.target; }).toFixed(2)]);
    rows.push(['Total saved', U.sumBy(goals, function (g) { return g.saved; }).toFixed(2)]);
    rows.push(['Completed goals', String(goals.filter(function (g) { return g.saved >= g.target; }).length)]);
    rows.push([]);
    rows.push(['Category', 'Amount', 'Transactions']);
    categories.forEach(function (c) { rows.push([c.name, c.value.toFixed(2), String(c.count)]); });
    U.downloadCSV('finaura-report-' + monthKey + '.csv', rows);
    FA.UI.toast('Monthly report exported.', 'success');
  }

  FA.Reports = {
    exportTransactions: exportTransactions,
    exportByType: exportByType,
    exportMonthlyReport: exportMonthlyReport
  };
})(window.FinAura);
