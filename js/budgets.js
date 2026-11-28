/* FIN AURA — monthly budget planner with category allocations. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var Store = FA.Store;
  var UI = FA.UI;

  function month() { return FA.UIState.budgetMonth || U.monthKey(U.todayISO()); }

  function expensesFor(monthKey, category) {
    return Store.get().transactions.filter(function (t) {
      return t.type === 'expense' && t.date.slice(0, 7) === monthKey &&
        (!category || t.category === category);
    });
  }

  function summary(monthKey) {
    monthKey = monthKey || month();
    var budgets = Store.get().budgets.filter(function (b) { return b.month === monthKey; });
    var overallRow = budgets.find(function (b) { return b.category === '__overall__'; });
    var categoryRows = budgets.filter(function (b) { return b.category !== '__overall__'; });
    var overall = overallRow ? overallRow.amount : 0;
    var categoryTotal = U.sumBy(categoryRows, function (b) { return b.amount; });
    var totalBudget = overall > 0 ? overall : categoryTotal;
    var spent = U.sumBy(expensesFor(monthKey), function (t) { return t.amount; });
    var remaining = U.round2(totalBudget - spent);
    var pct = U.percent(spent, totalBudget);

    var categories = categoryRows.map(function (row) {
      var catSpent = U.sumBy(expensesFor(monthKey, row.category), function (t) { return t.amount; });
      return {
        id: row.id,
        category: row.category,
        amount: row.amount,
        spent: catSpent,
        remaining: U.round2(row.amount - catSpent),
        percentage: U.percent(catSpent, row.amount)
      };
    }).sort(function (a, b) { return b.percentage - a.percentage; });

    return {
      month: monthKey,
      overallRow: overallRow,
      overall: overall,
      categories: categories,
      totalBudget: U.round2(totalBudget),
      spent: U.round2(spent),
      remaining: remaining,
      percentage: pct,
      warnings: warningsFor({ category: 'Overall', amount: totalBudget, spent: spent, percentage: pct })
        .concat(categories.reduce(function (acc, c) {
          return acc.concat(warningsFor(c));
        }, []))
    };
  }

  function warningsFor(item) {
    var pct = Number(item.percentage) || 0;
    if (!item.amount || item.amount <= 0) return [];
    if (pct >= 100) {
      return [{
        level: 'danger', scope: item.category,
        message: item.category + ' budget exceeded by ' + U.money(Math.abs(item.remaining || 0)) + '.'
      }];
    }
    if (pct >= 90) {
      return [{ level: 'warning', scope: item.category, message: item.category + ' budget is 90% used. Only ' + U.money(item.remaining) + ' left.' }];
    }
    if (pct >= 75) {
      return [{ level: 'warning', scope: item.category, message: item.category + ' budget has reached 75% usage.' }];
    }
    return [];
  }

  function notifyWarningsForDate(date) {
    var report = summary(U.monthKey(date));
    var warnings = report.warnings;
    if (!warnings.length) return;
    var chosen = warnings.find(function (w) { return w.level === 'danger'; }) || warnings[0];
    UI.toast(chosen.message, chosen.level);
  }

  function statusBadge(pct) {
    if (pct >= 100) return '<span class="badge danger warning-pulse">Budget exceeded</span>';
    if (pct >= 90) return '<span class="badge warning warning-pulse">90% used</span>';
    if (pct >= 75) return '<span class="badge warning">75% used</span>';
    return '<span class="badge success">On track</span>';
  }

  function barClass(pct) {
    return pct >= 100 ? 'danger' : pct >= 75 ? 'warning' : 'success';
  }

  function openModal(monthKey, existing, scope) {
    scope = scope || (existing && existing.category !== '__overall__' ? 'category' : 'overall');
    var body = '';
    if (scope === 'category') {
      var used = Store.get().budgets.filter(function (b) {
        return b.month === monthKey && b.category !== '__overall__' && (!existing || b.id !== existing.id);
      }).map(function (b) { return b.category; });
      var options = U.categories('expense').filter(function (c) { return used.indexOf(c) === -1; });
      body = UI.field('category', 'Expense category', {
        type: 'select', required: true, rules: 'required', options: options,
        value: existing ? existing.category : options[0],
        placeholder: options.length ? '' : 'No categories available'
      });
    }
    body += UI.field('amount', scope === 'overall' ? 'Monthly budget amount' : 'Category budget amount', {
      type: 'number', required: true, rules: 'required positive', min: '0.01',
      value: existing ? existing.amount : '', placeholder: '0.00'
    });
    body += UI.field('month', 'Month', {
      type: 'month', required: true, rules: 'required month', value: monthKey
    });

    UI.openModal({
      title: existing ? 'Edit budget' : (scope === 'overall' ? 'Set monthly budget' : 'Add category budget'),
      body: '<div class="form-grid">' + body + '</div>',
      submitText: existing ? 'Save changes' : 'Save budget',
      onSubmit: function (form) {
        var data = {
          month: form.elements.month.value,
          amount: U.round2(Number(form.elements.amount.value)),
          category: scope === 'overall' ? '__overall__' : form.elements.category.value
        };
        var duplicate = Store.get().budgets.some(function (b) {
          return b.month === data.month && b.category === data.category && (!existing || b.id !== existing.id);
        });
        if (duplicate) {
          UI.toast('A budget already exists for this month and category.', 'error');
          return false;
        }
        if (scope === 'category' && !data.category) {
          UI.toast('Choose a category for this budget.', 'error');
          return false;
        }
        if (existing) Store.updateBudget(existing.id, data);
        else Store.addBudget(data);
        UI.toast(existing ? 'Budget updated.' : 'Budget saved successfully.', 'success');
        FA.App.render();
      }
    });
  }

  function render(container) {
    var report = summary();
    container.innerHTML =
      '<div class="view-header"><div><h2>Budget Planner</h2><p>Plan monthly spending and watch category limits in real time.</p></div>' +
      '<div class="header-actions">' +
      '<input class="input" type="month" data-budget-month value="' + U.escapeHTML(report.month) + '" style="width:160px" aria-label="Budget month" />' +
      '<button class="btn btn-ghost" type="button" data-action="add-category">Add category budget</button>' +
      '<button class="btn btn-primary" type="button" data-action="add-overall">' +
      (report.overallRow ? 'Edit monthly budget' : 'Set monthly budget') + '</button></div></div>' +
      '<div class="grid grid-main-side">' +
        '<div class="stack">' +
          '<div class="card" style="background:var(--gradient-balance);color:var(--text-white);border-color:transparent">' +
            '<div class="card-header"><h3 style="color:var(--text-white)">' + U.escapeHTML(U.monthLabel(report.month)) + ' overview</h3>' + statusBadge(report.percentage) + '</div>' +
            '<div class="grid grid-3">' +
              '<div><div class="stat-label" style="color:var(--lavender-light)">Budget amount</div><div class="stat-value">' + U.money(report.totalBudget) + '</div></div>' +
              '<div><div class="stat-label" style="color:var(--lavender-light)">Amount spent</div><div class="stat-value">' + U.money(report.spent) + '</div></div>' +
              '<div><div class="stat-label" style="color:var(--lavender-light)">Remaining</div><div class="stat-value">' + U.money(report.remaining) + '</div></div>' +
            '</div>' +
            '<div class="mt-6"><div class="progress-row"><span>Budget usage</span><strong>' + report.percentage.toFixed(1) + '%</strong></div>' +
            '<div class="progress-track"><div class="progress-fill ' + barClass(report.percentage) + '" data-width="' + Math.min(report.percentage, 100).toFixed(1) + '"></div></div></div>' +
          '</div>' +
          '<div class="section-title"><h3>Category budgets</h3><p>Calculated from this month\'s expenses</p></div>' +
          (report.categories.length ? '<div class="grid grid-2">' + report.categories.map(function (c) {
            return '<div class="card"><div class="card-header"><h3>' + U.escapeHTML(c.category) + '</h3>' + statusBadge(c.percentage) + '</div>' +
              '<div class="kv-list">' +
              '<div class="kv-row"><span>Budget</span><strong>' + U.money(c.amount) + '</strong></div>' +
              '<div class="kv-row"><span>Spent</span><strong>' + U.money(c.spent) + '</strong></div>' +
              '<div class="kv-row"><span>Remaining</span><strong class="' + (c.remaining < 0 ? 'text-danger' : '') + '">' + U.money(c.remaining) + '</strong></div>' +
              '</div>' +
              '<div class="mt-4"><div class="progress-row"><span>Used</span><strong>' + c.percentage.toFixed(1) + '%</strong></div>' +
              '<div class="progress-track"><div class="progress-fill ' + barClass(c.percentage) + '" data-width="' + Math.min(c.percentage, 100).toFixed(1) + '"></div></div></div>' +
              '<div class="mt-4" style="display:flex;gap:var(--space-2)">' +
              '<button class="btn btn-ghost btn-sm" type="button" data-edit-budget="' + U.escapeHTML(c.id) + '">Edit</button>' +
              '<button class="btn btn-danger btn-sm" type="button" data-delete-budget="' + U.escapeHTML(c.id) + '">Delete</button>' +
              '</div></div>';
          }).join('') + '</div>' : '<div class="card"><div class="empty-state"><div class="empty-icon">◎</div><strong>No category budgets yet</strong><p>Add a category budget to see detailed spend tracking.</p></div></div>') +
        '</div>' +
        '<div class="stack">' +
          '<div class="card"><div class="card-header"><h3>Budget health</h3></div>' +
            (report.warnings.length ? '<div class="insight-list">' + report.warnings.map(function (w) {
              return '<div class="insight ' + w.level + '"><span class="insight-icon">' + (w.level === 'danger' ? '!' : '△') + '</span><span>' + U.escapeHTML(w.message) + '</span></div>';
            }).join('') + '</div>' : '<div class="insight success"><span class="insight-icon">✓</span><span>Your spending is within all budget limits for this month.</span></div>') +
          '</div>' +
          '<div class="card"><div class="card-header"><h3>Quick setup</h3></div>' +
            '<div class="kv-list">' +
            '<div class="kv-row"><span>Monthly budget</span><strong>' + (report.overallRow ? U.money(report.overall) : 'Not set') + '</strong></div>' +
            '<div class="kv-row"><span>Category budgets</span><strong>' + report.categories.length + '</strong></div>' +
            '<div class="kv-row"><span>Total expenses</span><strong>' + U.money(report.spent) + '</strong></div>' +
            '<div class="kv-row"><span>Usage</span><strong>' + report.percentage.toFixed(1) + '%</strong></div>' +
            '</div>' +
            (report.overallRow ? '<button class="btn btn-danger btn-sm mt-4" type="button" data-delete-budget="' + U.escapeHTML(report.overallRow.id) + '">Remove monthly budget</button>' : '') +
          '</div>' +
        '</div>' +
      '</div>';

    var monthInput = container.querySelector('[data-budget-month]');
    monthInput.addEventListener('change', function () {
      FA.UIState.budgetMonth = monthInput.value;
      FA.App.render();
    });

    window.requestAnimationFrame(function () {
      Array.prototype.forEach.call(container.querySelectorAll('[data-width]'), function (el) {
        el.style.width = el.dataset.width + '%';
      });
    });

    container.onclick = function (event) {
      var addOverall = event.target.closest('[data-action="add-overall"]');
      var addCategory = event.target.closest('[data-action="add-category"]');
      var edit = event.target.closest('[data-edit-budget]');
      var remove = event.target.closest('[data-delete-budget]');
      var id;

      if (addOverall) {
        openModal(report.month, report.overallRow, 'overall');
      } else if (addCategory) {
        if (!U.categories('expense').length) { UI.toast('Add an expense category in Settings first.', 'warning'); return; }
        openModal(report.month, null, 'category');
      } else if (edit) {
        id = edit.dataset.editBudget;
        openModal(report.month, Store.get().budgets.find(function (b) { return b.id === id; }));
      } else if (remove) {
        id = remove.dataset.deleteBudget;
        UI.confirm('Delete this budget?', function () {
          Store.removeBudget(id);
          UI.toast('Budget deleted.', 'success');
        });
      }
    };
  }

  FA.Budgets = {
    summary: summary,
    notifyWarningsForDate: notifyWarningsForDate,
    render: render,
    openModal: openModal
  };
})(window.FinAura);
