/* FIN AURA — savings goals with animated circular progress. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var Store = FA.Store;
  var UI = FA.UI;
  var RADIUS = 52;
  var CIRCUMFERENCE = 2 * Math.PI * RADIUS;

  function defaultTargetDate() {
    return U.toISO(new Date(Date.now() + 30 * 86400000));
  }

  function openGoalModal(existing) {
    var body =
      UI.field('name', 'Goal name', { required: true, rules: 'required', value: existing ? existing.name : '', placeholder: 'e.g. Emergency fund' }) +
      UI.field('target', 'Target amount', {
        type: 'number', required: true, rules: 'required positive', min: '0.01',
        value: existing ? existing.target : '', placeholder: '0.00'
      }) +
      UI.field('saved', existing ? 'Current saved amount' : 'Initial saved amount', {
        type: 'number', rules: 'nonnegative lte', min: '0', lte: 'target',
        value: existing ? existing.saved : 0, hint: 'Cannot exceed the target amount.'
      }) +
      UI.field('targetDate', 'Target date', {
        type: 'date', required: true, rules: 'required date',
        value: existing ? existing.targetDate : defaultTargetDate()
      }) +
      UI.field('description', 'Description', {
        type: 'textarea', span: true, value: existing ? existing.description : '',
        placeholder: 'What are you saving for?'
      });

    UI.openModal({
      title: existing ? 'Edit savings goal' : 'Create savings goal',
      body: '<div class="form-grid">' + body + '</div>',
      submitText: existing ? 'Save changes' : 'Create goal',
      onSubmit: function (form) {
        var data = {
          name: String(form.elements.name.value).trim(),
          target: U.round2(Number(form.elements.target.value)),
          saved: U.round2(Number(form.elements.saved.value || 0)),
          targetDate: form.elements.targetDate.value,
          description: String(form.elements.description.value).trim()
        };
        if (!(data.target > 0) || data.saved < 0 || data.saved > data.target || !U.isValidISODate(data.targetDate)) {
          UI.toast('Please check the highlighted fields.', 'error');
          return false;
        }
        var wasComplete = existing && existing.saved >= existing.target;
        if (existing) Store.updateGoal(existing.id, data);
        else Store.addGoal(data);
        UI.toast(existing ? 'Goal updated.' : 'Savings goal created.', 'success');
        if (!wasComplete && data.saved >= data.target) {
          UI.toast('Congratulations! You reached "' + data.name + '".', 'warning');
        }
      }
    });
  }

  function openDepositModal(goal) {
    var remaining = U.round2(goal.target - goal.saved);
    UI.openModal({
      title: 'Add money to ' + goal.name,
      body: '<div class="form-grid">' +
        UI.field('amount', 'Amount to add', {
          type: 'number', required: true, rules: 'required positive max', min: '0.01', max: String(remaining),
          placeholder: remaining.toFixed(2), span: true, hint: 'Remaining to target: ' + U.money(remaining)
        }) + '</div>',
      submitText: 'Add money',
      onSubmit: function (form) {
        var amount = U.round2(Number(form.elements.amount.value));
        if (!(amount > 0) || amount > remaining) {
          UI.toast('Enter an amount up to ' + U.money(remaining) + '.', 'error');
          return false;
        }
        var result = Store.addGoalMoney(goal.id, amount);
        if (!result.ok) { UI.toast('Could not add money to this goal.', 'error'); return false; }
        UI.toast(U.money(result.added) + ' added to ' + goal.name + '.', 'success');
        if (result.completed) UI.toast('Goal completed: ' + goal.name + '!', 'warning');
      }
    });
  }

  function ringHTML(goal, pct) {
    var offset = CIRCUMFERENCE * (1 - U.clamp(pct, 0, 100) / 100);
    return '<div class="goal-ring' + (pct >= 100 ? ' complete' : '') + '">' +
      '<svg viewBox="0 0 120 120" aria-hidden="true">' +
      '<circle class="ring-track" cx="60" cy="60" r="' + RADIUS + '" stroke-width="10"></circle>' +
      '<circle class="ring-value" cx="60" cy="60" r="' + RADIUS + '" stroke-width="10" ' +
      'stroke-dasharray="' + CIRCUMFERENCE.toFixed(2) + '" stroke-dashoffset="' + CIRCUMFERENCE.toFixed(2) + '" ' +
      'data-offset="' + offset.toFixed(2) + '"></circle></svg>' +
      '<div class="goal-ring-label"><strong data-count="' + pct.toFixed(1) + '">0.0%</strong><small>complete</small></div></div>';
  }

  function render(container) {
    var goals = Store.get().goals.slice();
    var filter = FA.UIState.goalFilter || 'all';
    var completed = goals.filter(function (g) { return g.saved >= g.target; });
    var totalTarget = U.sumBy(goals, function (g) { return g.target; });
    var totalSaved = U.sumBy(goals, function (g) { return g.saved; });
    var visible = goals.filter(function (g) {
      return filter === 'all' || (filter === 'completed' ? g.saved >= g.target : g.saved < g.target);
    });

    container.innerHTML =
      '<div class="view-header"><div><h2>Savings Goals</h2><p>Set a target, add money, and watch your progress grow.</p></div>' +
      '<div class="header-actions"><button class="btn btn-primary" type="button" data-add-goal>Create goal</button></div></div>' +
      '<div class="grid grid-4">' +
        card('Total goals', String(goals.length)) +
        card('Total saved', U.money(totalSaved)) +
        card('Total target', U.money(totalTarget)) +
        card('Completed', String(completed.length)) +
      '</div>' +
      '<div class="section-title"><div class="chip-row">' +
        ['all', 'active', 'completed'].map(function (key) {
          return '<button class="chip' + (filter === key ? ' active' : '') + '" type="button" data-goal-filter="' + key + '">' +
            (key === 'all' ? 'All goals' : key === 'active' ? 'Active' : 'Completed') + '</button>';
        }).join('') + '</div></div>' +
      (visible.length ? '<div class="goal-grid">' + visible.map(function (goal) {
        var pct = U.percent(goal.saved, goal.target);
        var remaining = U.round2(Math.max(goal.target - goal.saved, 0));
        return '<div class="card goal-card">' +
          '<div class="card-header" style="justify-content:center">' +
          (pct >= 100 ? '<span class="badge success">Completed</span>' : '<span class="badge accent">In progress</span>') + '</div>' +
          ringHTML(goal, pct) +
          '<div class="goal-name">' + U.escapeHTML(goal.name) + '</div>' +
          '<div class="goal-desc">' + U.escapeHTML(goal.description || 'No description added') + '</div>' +
          '<div class="goal-stats">' +
            '<div><span>Saved</span><strong>' + U.money(goal.saved) + '</strong></div>' +
            '<div><span>Target</span><strong>' + U.money(goal.target) + '</strong></div>' +
            '<div><span>Left</span><strong>' + U.money(remaining) + '</strong></div>' +
          '</div>' +
          '<div class="hint">Target date: ' + U.escapeHTML(U.formatDate(goal.targetDate)) + ' · Created: ' + U.escapeHTML(U.formatDate(goal.createdAt)) + '</div>' +
          '<div class="goal-actions mt-4">' +
            (pct < 100 ? '<button class="btn btn-success btn-sm" type="button" data-deposit="' + U.escapeHTML(goal.id) + '">Add money</button>' : '') +
            '<button class="btn btn-ghost btn-sm" type="button" data-edit-goal="' + U.escapeHTML(goal.id) + '">Edit</button>' +
            '<button class="btn btn-danger btn-sm" type="button" data-delete-goal="' + U.escapeHTML(goal.id) + '">Delete</button>' +
          '</div></div>';
      }).join('') + '</div>' : '<div class="card"><div class="empty-state"><div class="empty-icon">◎</div>' +
        '<strong>No goals in this view</strong><p>Create a savings goal or switch filters to see your goals.</p></div></div>');
    // Animate rings and percentages after layout.
    window.requestAnimationFrame(function () {
      Array.prototype.forEach.call(container.querySelectorAll('.ring-value'), function (ring) {
        ring.setAttribute('stroke-dashoffset', ring.dataset.offset);
      });
      Array.prototype.forEach.call(container.querySelectorAll('[data-count]'), function (el) {
        U.countUp(el, Number(el.dataset.count), function (n) { return n.toFixed(1) + '%'; });
      });
    });

    container.onclick = function (event) {
      var add = event.target.closest('[data-add-goal]');
      var chip = event.target.closest('[data-goal-filter]');
      var deposit = event.target.closest('[data-deposit]');
      var edit = event.target.closest('[data-edit-goal]');
      var remove = event.target.closest('[data-delete-goal]');
      var id, goal;

      if (add) { openGoalModal(); return; }
      if (chip) { FA.UIState.goalFilter = chip.dataset.goalFilter; render(container); return; }
      if (deposit || edit || remove) {
        id = (deposit || edit || remove).dataset;
        id = id.deposit || id.editGoal || id.deleteGoal;
        goal = Store.get().goals.find(function (g) { return g.id === id; });
        if (!goal) return;
        if (deposit) openDepositModal(goal);
        else if (edit) openGoalModal(goal);
        else UI.confirm('Delete goal "' + goal.name + '"?', function () {
          Store.removeGoal(id);
          UI.toast('Goal deleted.', 'success');
        });
      }
    };
  }

  function card(label, value) {
    return '<div class="stat-card"><div class="stat-top"><span class="stat-label">' + U.escapeHTML(label) + '</span></div>' +
      '<div class="stat-value">' + U.escapeHTML(value) + '</div></div>';
  }

  FA.Goals = { render: render, openModal: openGoalModal };
})(window.FinAura);
