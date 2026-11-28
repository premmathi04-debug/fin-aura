/* FIN AURA — recurring expenses. Due occurrences are materialised
   once into the single transaction ledger, with deterministic keys. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var Store = FA.Store;
  var UI = FA.UI;

  function nextDate(dateStr, frequency) {
    var parts = String(dateStr).split('-');
    var y = Number(parts[0]);
    var m = Number(parts[1]);
    var d = Number(parts[2]);
    if (frequency === 'daily') return U.toISO(new Date(y, m - 1, d + 1));
    if (frequency === 'weekly') return U.toISO(new Date(y, m - 1, d + 7));
    if (frequency === 'monthly') {
      var target = new Date(y, m, 1);
      var lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
      return U.toISO(new Date(y, m, Math.min(d, lastDay)));
    }
    var days = new Date(y + 1, m - 1, 0).getDate();
    return U.toISO(new Date(y + 1, m - 1, Math.min(d, days)));
  }

  function occurrenceKey(item, date) {
    return 'rec:' + item.id + ':' + date;
  }

  function processDue() {
    var today = U.todayISO();
    var generated = 0;
    var changed = false;

    Store.mutate(function (s) {
      s.recurring.forEach(function (item) {
        if (item.paused) return;
        var guard = 0;
        while (item.nextDueDate <= today && guard < 240) {
          var key = occurrenceKey(item, item.nextDueDate);
          var duplicate = s.transactions.some(function (t) {
            return t.recurringKey === key || t.id === 'rc-' + U.slug(item.id) + '-' + item.nextDueDate;
          });
          if (!duplicate) {
            var tx = Store.normaliseTransaction({
              id: 'rc-' + U.slug(item.id) + '-' + item.nextDueDate,
              type: 'expense',
              title: item.name,
              amount: item.amount,
              category: item.category,
              date: item.nextDueDate,
              description: 'Recurring ' + item.frequency + ' expense',
              createdAt: new Date().toISOString(),
              recurringKey: key
            });
            if (tx) { s.transactions.unshift(tx); generated++; }
          }
          item.nextDueDate = nextDate(item.nextDueDate, item.frequency);
          changed = true;
          guard++;
        }
      });
      return changed ? undefined : false;
    }, { scope: 'recurring', action: 'generate' });

    if (generated > 0) {
      UI.toast(generated + ' recurring ' + (generated === 1 ? 'expense' : 'expenses') + ' added to your ledger.', 'success');
      if (FA.Budgets) FA.Budgets.notifyWarningsForDate(today);
    }
    return generated;
  }

  function openModal(existing) {
    var frequency = existing ? existing.frequency : 'monthly';
    var startDate = existing ? existing.startDate : U.todayISO();
    var body =
      UI.field('name', 'Expense name', { required: true, rules: 'required', value: existing ? existing.name : '', placeholder: 'e.g. House rent' }) +
      UI.field('amount', 'Amount', { type: 'number', required: true, rules: 'required positive', min: '0.01', value: existing ? existing.amount : '', placeholder: '0.00' }) +
      UI.field('category', 'Category', {
        type: 'select', required: true, rules: 'required',
        options: U.categories('expense'), value: existing ? existing.category : 'Bills'
      }) +
      UI.field('frequency', 'Frequency', {
        type: 'select', required: true, rules: 'required',
        options: [
          { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' },
          { value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }
        ], value: frequency
      }) +
      UI.field('startDate', 'Start date', { type: 'date', required: true, rules: 'required date', value: startDate }) +
      UI.field('nextDueDate', 'Next due date', {
        type: 'date', required: true, rules: 'required date',
        value: existing ? existing.nextDueDate : startDate,
        hint: 'Due dates on or before today are generated when the app opens.'
      });

    UI.openModal({
      title: existing ? 'Edit recurring expense' : 'Create recurring expense',
      body: '<div class="form-grid">' + body + '</div>',
      submitText: existing ? 'Save changes' : 'Create recurring expense',
      onSubmit: function (form) {
        var data = {
          name: String(form.elements.name.value).trim(),
          amount: U.round2(Number(form.elements.amount.value)),
          category: form.elements.category.value,
          frequency: form.elements.frequency.value,
          startDate: form.elements.startDate.value,
          nextDueDate: form.elements.nextDueDate.value
        };
        if (data.nextDueDate < data.startDate) {
          UI.toast('Next due date cannot be before the start date.', 'error');
          return false;
        }
        if (existing) Store.updateRecurring(existing.id, data);
        else Store.addRecurring(data);
        UI.toast(existing ? 'Recurring expense updated.' : 'Recurring expense created.', 'success');
        processDue();
      }
    });
  }

  function render(container) {
    var items = Store.get().recurring.slice();
    var today = U.todayISO();
    var soon = items.filter(function (r) { return !r.paused && r.nextDueDate <= U.toISO(new Date(Date.now() + 7 * 86400000)); });
    var monthlyEstimate = U.sumBy(items.filter(function (r) { return !r.paused; }), function (r) {
      if (r.frequency === 'daily') return r.amount * 30;
      if (r.frequency === 'weekly') return r.amount * 4;
      if (r.frequency === 'yearly') return r.amount / 12;
      return r.amount;
    });

    container.innerHTML =
      '<div class="view-header"><div><h2>Recurring Expenses</h2><p>Automatic expenses are generated into your ledger on each app open.</p></div>' +
      '<div class="header-actions"><button class="btn btn-ghost" type="button" data-generate>Generate due now</button>' +
      '<button class="btn btn-primary" type="button" data-add-rec>Add recurring expense</button></div></div>' +
      '<div class="grid grid-4">' +
        miniStat('Active rules', String(items.filter(function (r) { return !r.paused; }).length)) +
        miniStat('Paused rules', String(items.filter(function (r) { return r.paused; }).length)) +
        miniStat('Due in 7 days', String(soon.length)) +
        miniStat('Est. monthly', U.money(monthlyEstimate)) +
      '</div>' +
      '<div class="card mt-6"><div class="card-header"><h3>Recurring rules</h3><span class="subtle">Duplicate occurrences are never created</span></div>' +
      (items.length ? '<div class="table-wrap"><table class="data-table"><thead><tr>' +
        '<th>Name</th><th>Category</th><th>Amount</th><th>Frequency</th><th>Next due</th><th>Status</th><th></th>' +
        '</tr></thead><tbody>' + items.map(function (r) {
          var overdue = !r.paused && r.nextDueDate <= today;
          return '<tr><td><span class="row-title">' + U.escapeHTML(r.name) + '</span>' +
            '<div class="row-sub">Started ' + U.escapeHTML(U.formatDate(r.startDate)) + '</div></td>' +
            '<td><span class="badge accent">' + U.escapeHTML(r.category) + '</span></td>' +
            '<td class="num">' + U.money(r.amount) + '</td>' +
            '<td>' + U.escapeHTML(r.frequency.charAt(0).toUpperCase() + r.frequency.slice(1)) + '</td>' +
            '<td class="nowrap">' + U.escapeHTML(U.formatDate(r.nextDueDate)) + (overdue ? ' <span class="badge warning">due</span>' : '') + '</td>' +
            '<td><span class="badge ' + (r.paused ? 'warning' : 'success') + '">' + (r.paused ? 'Paused' : 'Active') + '</span></td>' +
            '<td class="actions">' +
            '<button class="btn btn-ghost btn-sm" type="button" data-toggle="' + U.escapeHTML(r.id) + '">' + (r.paused ? 'Resume' : 'Pause') + '</button>' +
            '<button class="icon-action" type="button" data-edit-rec="' + U.escapeHTML(r.id) + '" title="Edit">✎</button>' +
            '<button class="icon-action danger" type="button" data-delete-rec="' + U.escapeHTML(r.id) + '" title="Delete">🗑</button>' +
            '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty-state"><div class="empty-icon">↻</div>' +
        '<strong>No recurring expenses</strong><p>Create a rule for rent, subscriptions or regular bills.</p></div>') +
      '</div>';

    container.onclick = function (event) {
      var add = event.target.closest('[data-add-rec]');
      var generate = event.target.closest('[data-generate]');
      var toggle = event.target.closest('[data-toggle]');
      var edit = event.target.closest('[data-edit-rec]');
      var remove = event.target.closest('[data-delete-rec]');
      var id, item;
      if (add) { openModal(); return; }
      if (generate) {
        var count = processDue();
        UI.toast(count ? count + ' due expense(s) generated.' : 'Nothing due right now.', count ? 'success' : 'info');
        return;
      }
      if (toggle) {
        id = toggle.dataset.toggle;
        item = Store.get().recurring.find(function (r) { return r.id === id; });
        if (item) {
          Store.setRecurringPaused(id, !item.paused);
          UI.toast(item.paused ? 'Recurring expense resumed.' : 'Recurring expense paused.', 'success');
        }
      } else if (edit || remove) {
        id = edit ? edit.dataset.editRec : remove.dataset.deleteRec;
        item = Store.get().recurring.find(function (r) { return r.id === id; });
        if (!item) return;
        if (edit) openModal(item);
        else UI.confirm('Delete recurring expense "' + item.name + '"? Generated transactions will be kept.', function () {
          Store.removeRecurring(id);
          UI.toast('Recurring expense deleted.', 'success');
        });
      }
    };
  }

  function miniStat(label, value) {
    return '<div class="stat-card"><div class="stat-top"><span class="stat-label">' + U.escapeHTML(label) + '</span></div>' +
      '<div class="stat-value">' + U.escapeHTML(value) + '</div></div>';
  }

  FA.Recurring = { processDue: processDue, render: render, openModal: openModal, nextDate: nextDate };
})(window.FinAura);
