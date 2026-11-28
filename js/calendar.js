/* FIN AURA — interactive monthly financial calendar. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var Store = FA.Store;
  var UI = FA.UI;

  function month() { return FA.UIState.calendarMonth || U.monthKey(U.todayISO()); }

  function selectedDate(m) {
    var saved = FA.UIState.calendarSelectedDate;
    if (saved && saved.slice(0, 7) === m) return saved;
    var today = U.todayISO();
    return today.slice(0, 7) === m ? today : m + '-01';
  }

  function render(container) {
    var m = month();
    var selected = selectedDate(m);
    var parts = m.split('-');
    var year = Number(parts[0]), monthIndex = Number(parts[1]) - 1;
    var firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
    var start = new Date(year, monthIndex, 1 - firstWeekday);
    var byDate = U.groupBy(Store.get().transactions, function (t) { return t.date; });
    var weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    var today = U.todayISO();

    var cells = '';
    for (var i = 0; i < 42; i++) {
      var date = U.toISO(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
      var dayTx = byDate[date] || [];
      var income = U.sumBy(dayTx.filter(function (t) { return t.type === 'income'; }), function (t) { return t.amount; });
      var expense = U.sumBy(dayTx.filter(function (t) { return t.type === 'expense'; }), function (t) { return t.amount; });
      var classes = ['calendar-day'];
      if (date.slice(0, 7) !== m) classes.push('other-month');
      if (date === today) classes.push('today');
      if (date === selected) classes.push('selected');
      if (dayTx.length) classes.push('has-data');

      cells += '<button class="' + classes.join(' ') + '" type="button" data-date="' + date + '" aria-label="'
        + U.escapeHTML(U.formatDate(date)) + ', ' + dayTx.length + ' transactions">' +
        '<span class="day-num">' + Number(date.slice(8, 10)) + '</span>' +
        (income || expense ? '<div class="day-total">' + (income ? '+' + U.compactMoney(income) : '') +
          (income && expense ? ' / ' : '') + (expense ? '−' + U.compactMoney(expense) : '') + '</div>' : '') +
        '<div class="calendar-dots">' +
        (income ? '<i class="in" title="Income"></i>' : '') +
        (expense ? '<i class="out" title="Expense"></i>' : '') +
        '</div></button>';
    }

    var dayList = byDate[selected] || [];
    var dayIncome = U.sumBy(dayList.filter(function (t) { return t.type === 'income'; }), function (t) { return t.amount; });
    var dayExpense = U.sumBy(dayList.filter(function (t) { return t.type === 'expense'; }), function (t) { return t.amount; });

    container.innerHTML =
      '<div class="view-header"><div><h2>Financial Calendar</h2><p>Review income and expenses day by day.</p></div>' +
      '<div class="header-actions">' +
      '<button class="btn btn-ghost" type="button" data-add-on-date>Add transaction on selected date</button>' +
      '</div></div>' +
      '<div class="grid grid-main-side">' +
        '<div class="card"><div class="card-header">' +
          '<button class="icon-btn" type="button" data-prev aria-label="Previous month">‹</button>' +
          '<h3>' + U.escapeHTML(U.monthLabel(m)) + '</h3>' +
          '<div style="display:flex;gap:var(--space-2)">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-today>Today</button>' +
          '<button class="icon-btn" type="button" data-next aria-label="Next month">›</button></div>' +
        '</div>' +
        '<div class="calendar-grid">' +
        weekdays.map(function (w) { return '<div class="calendar-weekday">' + w + '</div>'; }).join('') +
        cells + '</div></div>' +
        '<div class="stack">' +
          '<div class="card"><div class="card-header"><h3>' + U.escapeHTML(U.formatDate(selected)) + '</h3>' +
          '<span class="badge accent">' + dayList.length + ' records</span></div>' +
          '<div class="grid grid-2" style="gap:var(--space-3)">' +
            '<div class="stat-card income" style="padding:var(--space-3)"><div class="stat-label">Income</div><div class="stat-value" style="font-size:18px">' + U.money(dayIncome) + '</div></div>' +
            '<div class="stat-card expense" style="padding:var(--space-3)"><div class="stat-label">Expenses</div><div class="stat-value" style="font-size:18px">' + U.money(dayExpense) + '</div></div>' +
          '</div>' +
          '<div class="mt-4">' +
          (dayList.length ? '<div class="mini-list">' + dayList.map(function (t) {
            return '<div class="mini-row"><span class="mini-dot" style="background:' +
              (t.type === 'income' ? 'var(--success)' : 'var(--danger)') + '"></span>' +
              '<span class="mini-name">' + U.escapeHTML(t.title) + '<br><small class="text-muted">' + U.escapeHTML(t.category) + '</small></span>' +
              '<span class="mini-value ' + (t.type === 'income' ? 'text-success' : 'text-danger') + '">' +
              (t.type === 'income' ? '+' : '−') + U.money(t.amount) + '</span></div>';
          }).join('') + '</div>' : '<div class="empty-state" style="padding:var(--space-6)"><div class="empty-icon">▦</div>' +
            '<strong>No transactions on this date</strong><p>Select a highlighted date or add a new transaction.</p></div>') +
          '</div></div>' +
          '<div class="card"><div class="card-header"><h3>Month totals</h3></div><div class="kv-list">' +
            monthTotalRow('Income', m, 'income') + monthTotalRow('Expenses', m, 'expense') +
            '<div class="kv-row"><span>Days with activity</span><strong>' + Object.keys(byDate).filter(function (d) {
              return d.slice(0, 7) === m;
            }).length + '</strong></div>' +
          '</div></div>' +
        '</div>' +
      '</div>';

    container.onclick = function (event) {
      var day = event.target.closest('[data-date]');
      var prev = event.target.closest('[data-prev]');
      var next = event.target.closest('[data-next]');
      var todayBtn = event.target.closest('[data-today]');
      var add = event.target.closest('[data-add-on-date]');

      if (day) {
        FA.UIState.calendarSelectedDate = day.dataset.date;
        if (day.classList.contains('other-month')) {
          FA.UIState.calendarMonth = day.dataset.date.slice(0, 7);
        }
        render(container);
      } else if (prev) {
        FA.UIState.calendarMonth = U.addMonths(m, -1);
        FA.UIState.calendarSelectedDate = '';
        render(container);
      } else if (next) {
        FA.UIState.calendarMonth = U.addMonths(m, 1);
        FA.UIState.calendarSelectedDate = '';
        render(container);
      } else if (todayBtn) {
        FA.UIState.calendarMonth = U.monthKey(U.todayISO());
        FA.UIState.calendarSelectedDate = U.todayISO();
        render(container);
      } else if (add) {
        FA.Transactions.formModal('both', null, { date: selected });
      }
    };
  }

  function monthTotalRow(label, m, type) {
    var value = U.sumBy(Store.get().transactions.filter(function (t) {
      return t.type === type && t.date.slice(0, 7) === m;
    }), function (t) { return t.amount; });
    return '<div class="kv-row"><span>' + label + '</span><strong>' + U.money(value) + '</strong></div>';
  }

  FA.Calendar = { render: render };
})(window.FinAura);
