/* FIN AURA — analytics, smart insights and printable reports. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var Store = FA.Store;
  var UI = FA.UI;

  function month() { return FA.UIState.analyticsMonth || U.monthKey(U.todayISO()); }

  function txIn(monthKey) {
    return Store.get().transactions.filter(function (t) { return t.date.slice(0, 7) === monthKey; });
  }

  function totals(monthKey) {
    var list = txIn(monthKey);
    var income = U.sumBy(list.filter(function (t) { return t.type === 'income'; }), function (t) { return t.amount; });
    var expense = U.sumBy(list.filter(function (t) { return t.type === 'expense'; }), function (t) { return t.amount; });
    return {
      income: U.round2(income),
      expense: U.round2(expense),
      savings: U.round2(income - expense),
      savingsRate: U.percent(income - expense, income),
      count: list.length
    };
  }

  function series(monthKey, count) {
    var result = [];
    for (var i = count - 1; i >= 0; i--) {
      var key = U.addMonths(monthKey, -i);
      var t = totals(key);
      result.push(Object.assign({ month: key, label: U.monthShort(key) }, t));
    }
    return result;
  }

  function categoryTotals(monthKey, categoryFilter) {
    var expenses = txIn(monthKey).filter(function (t) {
      return t.type === 'expense' && (!categoryFilter || t.category === categoryFilter);
    });
    var grouped = U.groupBy(expenses, function (t) { return t.category; });
    return Object.keys(grouped).map(function (name) {
      return { name: name, value: U.sumBy(grouped[name], function (t) { return t.amount; }), count: grouped[name].length };
    }).sort(function (a, b) { return b.value - a.value; });
  }

  function weeklyTotals(monthKey, categoryFilter) {
    var weeks = [0, 0, 0, 0, 0];
    txIn(monthKey).forEach(function (t) {
      if (t.type !== 'expense' || (categoryFilter && t.category !== categoryFilter)) return;
      var day = Number(t.date.slice(8, 10));
      weeks[Math.min(Math.floor((day - 1) / 7), 4)] += Number(t.amount);
    });
    return weeks.map(function (v, i) { return { label: 'Week ' + (i + 1), value: U.round2(v) }; });
  }

  /* ---------- charts ---------- */

  function groupedBarChart(data) {
    var width = 640, height = 250, left = 46, right = 16, top = 18, bottom = 40;
    var plotW = width - left - right, plotH = height - top - bottom;
    var max = Math.max(1, data.reduce(function (m, d) { return Math.max(m, d.income, d.expense); }, 0)) * 1.12;
    var step = plotW / data.length;
    var barW = Math.min(24, step / 3);
    var svg = '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Income and expense comparison by month">';

    for (var i = 0; i <= 4; i++) {
      var y = top + plotH - (plotH * i / 4);
      svg += '<line class="chart-grid-line" x1="' + left + '" y1="' + y + '" x2="' + (width - right) + '" y2="' + y + '" />' +
        '<text class="chart-label" x="' + (left - 8) + '" y="' + (y + 3) + '" text-anchor="end">' + U.compactMoney(max * i / 4) + '</text>';
    }

    data.forEach(function (d, index) {
      var center = left + step * index + step / 2;
      [
        { key: 'income', color: 'var(--chart-income)', offset: -barW - 2 },
        { key: 'expense', color: 'var(--chart-expense)', offset: 2 }
      ].forEach(function (seriesDef) {
        var value = d[seriesDef.key];
        var h = Math.max(0, (value / max) * plotH);
        var x = center + seriesDef.offset;
        var y = top + plotH - h;
        svg += '<rect class="chart-bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) +
          '" height="' + h.toFixed(1) + '" rx="4" fill="' + seriesDef.color + '" data-y="' + y.toFixed(1) +
          '" data-h="' + h.toFixed(1) + '"><title>' + U.escapeHTML(d.label + ' ' + seriesDef.key + ': ' + U.money(value)) + '</title></rect>';
      });
      svg += '<text class="chart-label" x="' + center.toFixed(1) + '" y="' + (height - 14) + '" text-anchor="middle">' + U.escapeHTML(d.label) + '</text>';
    });
    return svg + '</svg>' +
      '<div class="legend"><span><i style="background:var(--chart-income)"></i>Income</span>' +
      '<span><i style="background:var(--chart-expense)"></i>Expenses</span></div>';
  }

  function savingsBars(data) {
    var width = 640, height = 220, left = 46, right = 16, top = 16, bottom = 36;
    var plotW = width - left - right, plotH = height - top - bottom;
    var rawMax = Math.max(1, data.reduce(function (m, d) { return Math.max(m, Math.abs(d.savings)); }, 0)) * 1.15;
    var step = plotW / data.length;
    var barW = Math.min(38, step * 0.55);
    var svg = '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Monthly savings analysis">';

    for (var i = 0; i <= 4; i++) {
      var y = top + plotH - plotH * i / 4;
      svg += '<line class="chart-grid-line" x1="' + left + '" y1="' + y + '" x2="' + (width - right) + '" y2="' + y + '" />' +
        '<text class="chart-label" x="' + (left - 8) + '" y="' + (y + 3) + '" text-anchor="end">' + U.compactMoney(rawMax * i / 4) + '</text>';
    }

    data.forEach(function (d, index) {
      var h = Math.abs(d.savings) / rawMax * plotH;
      var x = left + step * index + (step - barW) / 2;
      var y = top + plotH - h;
      svg += '<rect class="chart-bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) +
        '" height="' + h.toFixed(1) + '" rx="4" fill="' + (d.savings >= 0 ? 'var(--chart-savings)' : 'var(--danger)') +
        '" data-y="' + y.toFixed(1) + '" data-h="' + h.toFixed(1) + '"><title>' + U.escapeHTML(d.label + ' savings: ' + U.money(d.savings)) + '</title></rect>' +
        '<text class="chart-label" x="' + (x + barW / 2).toFixed(1) + '" y="' + (height - 12) + '" text-anchor="middle">' + U.escapeHTML(d.label) + '</text>';
    });
    return svg + '</svg>';
  }

  function weeklyLineChart(points) {
    var width = 640, height = 220, left = 46, right = 20, top = 18, bottom = 36;
    var plotW = width - left - right, plotH = height - top - bottom;
    var max = Math.max(1, points.reduce(function (m, p) { return Math.max(m, p.value); }, 0)) * 1.15;
    var coords = points.map(function (p, i) {
      return {
        x: left + (plotW / Math.max(points.length - 1, 1)) * i,
        y: top + plotH - (p.value / max) * plotH,
        label: p.label,
        value: p.value
      };
    });

    var gridHTML = '';
    for (var i = 0; i <= 4; i++) {
      var y = top + plotH - plotH * i / 4;
      gridHTML += '<line class="chart-grid-line" x1="' + left + '" y1="' + y + '" x2="' + (width - right) + '" y2="' + y + '" />' +
        '<text class="chart-label" x="' + (left - 8) + '" y="' + (y + 3) + '" text-anchor="end">' + U.compactMoney(max * i / 4) + '</text>';
    }

    var pointsString = coords.map(function (c) { return c.x.toFixed(1) + ',' + c.y.toFixed(1); }).join(' ');
    var area = 'M ' + coords[0].x.toFixed(1) + ' ' + (top + plotH) + ' L ' +
      pointsString.split(' ').join(' L ') + ' L ' + coords[coords.length - 1].x.toFixed(1) + ' ' + (top + plotH) + ' Z';
    var svg = '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Weekly spending analysis">' +
      gridHTML +
      '<path class="chart-area" d="' + area + '"></path>' +
      '<polyline class="chart-line" points="' + pointsString + '"></polyline>';

    coords.forEach(function (c) {
      svg += '<circle cx="' + c.x.toFixed(1) + '" cy="' + c.y.toFixed(1) + '" r="4" fill="var(--accent)">' +
        '<title>' + U.escapeHTML(c.label + ': ' + U.money(c.value)) + '</title></circle>' +
        '<text class="chart-label" x="' + c.x.toFixed(1) + '" y="' + (height - 12) + '" text-anchor="middle">' + U.escapeHTML(c.label.replace('Week ', 'W')) + '</text>';
    });
    return svg + '</svg>';
  }

  function donutChart(items) {
    var total = U.sumBy(items, function (i) { return i.value; });
    if (!total) {
      return '<div class="empty-state"><div class="empty-icon">◔</div><strong>No expenses to chart</strong><p>Add expenses to see category distribution.</p></div>';
    }
    var radius = 64, circumference = 2 * Math.PI * radius, cumulative = 0;
    var svg = '<svg viewBox="0 0 180 180" style="max-width:220px;margin:0 auto" role="img" aria-label="Expense distribution by category">' +
      '<circle class="donut-track" cx="90" cy="90" r="' + radius + '" stroke-width="18"></circle>';

    items.forEach(function (item, index) {
      var length = (item.value / total) * circumference;
      var dash = Math.max(length - 2, 0);
      svg += '<circle class="donut-segment" cx="90" cy="90" r="' + radius + '" stroke-width="18" ' +
        'stroke="' + U.categoryColor(item.name) + '" stroke-dasharray="0 ' + circumference.toFixed(2) + '" ' +
        'stroke-dashoffset="' + (-cumulative).toFixed(2) + '" data-dash="' + dash.toFixed(2) + ' ' + (circumference - dash).toFixed(2) + '">' +
        '<title>' + U.escapeHTML(item.name + ': ' + U.money(item.value)) + '</title></circle>';
      cumulative += length;
    });

    svg += '<text class="donut-center" x="90" y="92">' + U.escapeHTML(U.compactMoney(total)) + '</text>' +
      '<text class="donut-sub" x="90" y="110">total spent</text></svg>';

    var legend = '<div class="legend">' + items.map(function (item) {
      return '<span><i style="background:' + U.categoryColor(item.name) + '"></i>' +
        U.escapeHTML(item.name) + ' ' + U.percent(item.value, total).toFixed(0) + '%</span>';
    }).join('') + '</div>';

    return svg + legend;
  }

  function animateCharts(container) {
    window.requestAnimationFrame(function () {
      Array.prototype.forEach.call(container.querySelectorAll('.chart-bar[data-h]'), function (bar) {
        bar.setAttribute('height', bar.dataset.h);
        bar.setAttribute('y', bar.dataset.y);
      });
      Array.prototype.forEach.call(container.querySelectorAll('.donut-segment[data-dash]'), function (segment) {
        segment.setAttribute('stroke-dasharray', segment.dataset.dash);
      });
      Array.prototype.forEach.call(container.querySelectorAll('[data-count]'), function (el) {
        U.countUp(el, Number(el.dataset.count), function (n) { return U.money(n); });
      });
    });
  }

  /* ---------- insights ---------- */

  function insightsFor(monthKey) {
    var current = totals(monthKey);
    var previous = totals(U.addMonths(monthKey, -1));
    var categories = categoryTotals(monthKey);
    var previousCategories = U.groupBy(txIn(U.addMonths(monthKey, -1)).filter(function (t) { return t.type === 'expense'; }), function (t) { return t.category; });
    var budget = FA.Budgets.summary(monthKey);
    var weekly = weeklyTotals(monthKey);
    var insights = [];

    if (!current.count && !previous.count) {
      return '<div class="empty-state"><div class="empty-icon">✦</div><strong>Not enough data yet</strong>' +
        '<p>Add a few transactions for this month and last month to unlock personalised spending insights.</p></div>';
    }

    if (categories.length) {
      insights.push(makeInsight('info', '△', 'Highest spending category: <strong>' + U.escapeHTML(categories[0].name) +
        '</strong> at ' + U.money(categories[0].value) + ' (' + U.percent(categories[0].value, current.expense).toFixed(0) + '% of expenses).'));
      var lowest = categories[categories.length - 1];
      insights.push(makeInsight('info', '◇', 'Lowest spending category: <strong>' + U.escapeHTML(lowest.name) + '</strong> at ' + U.money(lowest.value) + '.'));
    }

    insights.push(makeInsight('info', '₳', 'Total expenses this month: <strong>' + U.money(current.expense) +
      '</strong>. Monthly savings rate: <strong>' + current.savingsRate.toFixed(1) + '%</strong>.'));

    if (previous.expense > 0) {
      var change = U.percent(current.expense - previous.expense, previous.expense);
      if (change > 0) {
        insights.push(makeInsight('warning', '↑', 'Spending increased by <strong>' + change.toFixed(1) + '%</strong> compared with the previous month.'));
      } else if (change < 0) {
        insights.push(makeInsight('success', '↓', 'Spending decreased by <strong>' + Math.abs(change).toFixed(1) + '%</strong> compared with the previous month. Nice work!'));
      }
    }

    if (current.savings > previous.savings && previous.count) {
      insights.push(makeInsight('success', '✓', 'Your savings increased compared with the previous month (' + U.money(current.savings - previous.savings) + ' more).'));
    }

    categories.forEach(function (cat) {
      var prevTotal = U.sumBy(previousCategories[cat.name] || [], function (t) { return t.amount; });
      if (prevTotal > 0 && cat.value > prevTotal) {
        insights.push(makeInsight('warning', '△', 'Your ' + cat.name + ' expenses are higher than last month by ' + U.money(cat.value - prevTotal) + '.'));
      }
    });

    if (budget.totalBudget > 0) {
      insights.push(makeInsight(budget.percentage >= 90 ? 'danger' : budget.percentage >= 75 ? 'warning' : 'success', '◎',
        'Overall budget usage is <strong>' + budget.percentage.toFixed(1) + '%</strong> (' + U.money(budget.remaining) + ' remaining).'));
      budget.categories.forEach(function (c) {
        if (c.percentage >= 75) {
          insights.push(makeInsight(c.percentage >= 100 ? 'danger' : 'warning', '!',
            'Your ' + c.category + ' budget is ' + (c.percentage >= 100 ? 'exceeded' : 'almost exhausted') + ' (' + c.percentage.toFixed(0) + '% used).'));
        }
      });
    } else {
      insights.push(makeInsight('info', 'i', 'Set a monthly budget to get alerts before you overspend.'));
    }

    var topWeek = weekly.reduce(function (best, w, index) { return w.value > weekly[best].value ? index : best; }, 0);
    if (weekly[topWeek].value > 0) {
      insights.push(makeInsight('info', '↗', 'Your highest spending week was <strong>' + weekly[topWeek].label + '</strong> at ' + U.money(weekly[topWeek].value) + '.'));
    }

    return '<div class="insight-list">' + insights.map(function (html, i) {
      return '<div class="insight ' + html.type + '" style="animation-delay:' + (i * 40) + 'ms">' +
        '<span class="insight-icon">' + html.icon + '</span><span>' + html.text + '</span></div>';
    }).join('') + '</div>';
  }

  function makeInsight(type, icon, text) { return { type: type, icon: icon, text: text }; }

  /* ---------- report ---------- */

  function reportHTML(monthKey) {
    var t = totals(monthKey);
    var categories = categoryTotals(monthKey);
    var budget = FA.Budgets.summary(monthKey);
    var goals = Store.get().goals;
    var completed = goals.filter(function (g) { return g.saved >= g.target; }).length;
    var row = function (label, value) {
      return '<div class="kv-row"><span>' + U.escapeHTML(label) + '</span><strong>' + U.escapeHTML(value) + '</strong></div>';
    };

    return '<div id="printReport" class="grid grid-2">' +
      '<div class="card"><div class="card-header"><h3>Income &amp; expenses</h3></div><div class="kv-list">' +
      row('Month', U.monthLabel(monthKey)) +
      row('Total income', U.money(t.income)) +
      row('Total expenses', U.money(t.expense)) +
      row('Total savings', U.money(t.savings)) +
      row('Savings rate', t.savingsRate.toFixed(1) + '%') +
      row('Highest spending category', categories.length ? categories[0].name + ' (' + U.money(categories[0].value) + ')' : '—') +
      '</div></div>' +
      '<div class="card"><div class="card-header"><h3>Budget &amp; goals</h3></div><div class="kv-list">' +
      row('Total budget', U.money(budget.totalBudget)) +
      row('Spent', U.money(budget.spent)) +
      row('Remaining', U.money(budget.remaining)) +
      row('Budget usage', budget.percentage.toFixed(1) + '%') +
      row('Savings goals', String(goals.length)) +
      row('Completed goals', String(completed)) +
      row('Total goal savings', U.money(U.sumBy(goals, function (g) { return g.saved; }))) +
      '</div></div></div>' +
      '<p class="print-only" style="margin-top:16px;font-size:11px;color:#555">Generated by FIN AURA from locally stored records on ' +
      U.escapeHTML(U.formatDate(U.todayISO())) + '.</p>';
  }

  /* ---------- view ---------- */

  function render(container) {
    var m = month();
    var category = FA.UIState.analyticsCategory || '';
    var t = totals(m);
    var data = series(m, 6);
    var categories = categoryTotals(m, category);
    var weekly = weeklyTotals(m, category);
    var prev = totals(U.addMonths(m, -1));

    container.innerHTML =
      '<div class="view-header"><div><h2>Financial Analytics</h2><p>Every figure below is calculated from your saved transactions.</p></div>' +
      '<div class="header-actions">' +
      '<input class="input" type="month" data-analytics-month value="' + U.escapeHTML(m) + '" style="width:160px" aria-label="Analytics month" />' +
      '<select class="input" data-analytics-category style="width:180px" aria-label="Filter category">' +
      '<option value="">All categories</option>' + UI.optionsHTML(U.categories('expense'), category) + '</select>' +
      '</div></div>' +

      '<div class="grid grid-4">' +
        statCard('Income', t.income, 'data-count') +
        statCard('Expenses', t.expense, 'data-count') +
        statCard('Savings', t.savings, 'data-count') +
        '<div class="stat-card"><div class="stat-top"><span class="stat-label">Savings rate</span></div><div class="stat-value">' + t.savingsRate.toFixed(1) + '%</div>' +
        '<div class="stat-meta">' + U.escapeHTML(U.monthLabel(m)) + '</div></div>' +
      '</div>' +

      '<div class="section-title"><h3>Income vs. expense comparison</h3><p>Last six months</p></div>' +
      '<div class="card"><div class="chart-box">' + groupedBarChart(data) + '</div></div>' +

      '<div class="grid grid-2 mt-6">' +
        '<div class="card"><div class="card-header"><h3>Category-wise expense distribution</h3><span class="subtle">' + U.escapeHTML(U.monthLabel(m)) + '</span></div>' +
        '<div class="chart-box">' + donutChart(categories) + '</div></div>' +
        '<div class="card"><div class="card-header"><h3>Weekly spending</h3><span class="subtle">' + U.escapeHTML(U.monthLabel(m)) + '</span></div>' +
        '<div class="chart-box">' + weeklyLineChart(weekly) + '</div></div>' +
      '</div>' +

      '<div class="grid grid-2 mt-6">' +
        '<div class="card"><div class="card-header"><h3>Monthly savings analysis</h3></div><div class="chart-box">' + savingsBars(data) + '</div></div>' +
        '<div class="card"><div class="card-header"><h3>Previous month comparison</h3></div><div class="kv-list">' +
          kv('Income', U.money(t.income), U.money(prev.income), t.income - prev.income) +
          kv('Expenses', U.money(t.expense), U.money(prev.expense), prev.expense - t.expense) +
          kv('Savings', U.money(t.savings), U.money(prev.savings), t.savings - prev.savings) +
        '</div><p class="hint mt-4">Compared with ' + U.escapeHTML(U.monthLabel(U.addMonths(m, -1))) + '</p></div>' +
      '</div>' +

      '<div class="section-title"><h3>Smart Spending Insights</h3><p>Rule-based suggestions from your own data</p></div>' +
      '<div class="card">' + insightsFor(m) + '</div>' +

      '<div class="section-title"><h3>Monthly report</h3><div class="header-actions no-print">' +
        '<button class="btn btn-ghost btn-sm" type="button" data-export-report>Export summary CSV</button>' +
        '<button class="btn btn-primary btn-sm" type="button" data-print>Print report</button></div></div>' +
      reportHTML(m);

    var monthInput = container.querySelector('[data-analytics-month]');
    var catSelect = container.querySelector('[data-analytics-category]');
    monthInput.addEventListener('change', function () {
      FA.UIState.analyticsMonth = monthInput.value;
      FA.App.render();
    });
    catSelect.addEventListener('change', function () {
      FA.UIState.analyticsCategory = catSelect.value;
      FA.App.render();
    });

    container.onclick = function (event) {
      if (event.target.closest('[data-print]')) window.print();
      if (event.target.closest('[data-export-report]')) {
        FA.Reports.exportMonthlyReport(m);
      }
    };
    animateCharts(container);
  }

  function statCard(label, value, countAttr) {
    return '<div class="stat-card"><div class="stat-top"><span class="stat-label">' + U.escapeHTML(label) + '</span></div>' +
      '<div class="stat-value"' + (countAttr ? ' data-count="' + value + '"' : '') + '>' +
      (countAttr ? U.money(0) : U.escapeHTML(value)) + '</div></div>';
  }

  function kv(label, current, previous, delta) {
    var className = delta > 0 ? 'text-success' : delta < 0 ? 'text-danger' : 'text-muted';
    var sign = delta > 0 ? '+' : '';
    return '<div class="kv-row"><span>' + U.escapeHTML(label) + '</span><strong>' + U.escapeHTML(current) +
      ' <small class="' + className + '">(' + sign + U.money(delta) + ' vs ' + U.escapeHTML(previous) + ')</small></strong></div>';
  }

  FA.Analytics = {
    render: render,
    totals: totals,
    categoryTotals: categoryTotals,
    weeklyTotals: weeklyTotals,
    reportHTML: reportHTML,
    series: series
  };
})(window.FinAura);
