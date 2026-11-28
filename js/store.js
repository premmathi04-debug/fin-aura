/* FIN AURA — application state + persistence.
   Every mutation is written to LocalStorage immediately and then
   broadcast so every visible module recalculates from real data. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var S = FA.Storage;
  var listeners = [];

  function blankState(alreadyInitialised) {
    return {
      transactions: [],
      budgets: [],
      goals: [],
      recurring: [],
      categories: { income: [], expense: [] },
      settings: { currency: 'USD', seeded: !!alreadyInitialised, version: 1 }
    };
  }

  function isObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function cleanArray(value) { return Array.isArray(value) ? value : []; }

  function normaliseTransaction(t) {
    if (!isObject(t)) return null;
    var amount = Number(t.amount);
    var type = t.type === 'income' ? 'income' : t.type === 'expense' ? 'expense' : null;
    if (!type || !isFinite(amount) || amount <= 0 || !U.isValidISODate(t.date)) return null;
    return {
      id: String(t.id || U.uid('tx')),
      type: type,
      title: String(t.title || 'Untitled').trim() || 'Untitled',
      amount: U.round2(amount),
      category: String(t.category || 'Other'),
      date: t.date,
      description: String(t.description || ''),
      createdAt: t.createdAt || new Date().toISOString(),
      recurringKey: t.recurringKey || '',
      isDemo: !!t.isDemo
    };
  }

  function normaliseBudget(b) {
    if (!isObject(b)) return null;
    var amount = Number(b.amount);
    if (!isFinite(amount) || amount <= 0 || !/^\d{4}-\d{2}$/.test(String(b.month || ''))) return null;
    return {
      id: String(b.id || U.uid('bg')),
      month: b.month,
      category: String(b.category || '__overall__'),
      amount: U.round2(amount),
      createdAt: b.createdAt || new Date().toISOString(),
      isDemo: !!b.isDemo
    };
  }

  function normaliseGoal(g) {
    if (!isObject(g)) return null;
    var target = Number(g.target);
    var saved = Number(g.saved);
    if (!isFinite(target) || target <= 0 || !U.isValidISODate(g.targetDate)) return null;
    return {
      id: String(g.id || U.uid('goal')),
      name: String(g.name || 'Untitled goal'),
      target: U.round2(target),
      saved: U.round2(U.clamp(isFinite(saved) ? saved : 0, 0, target)),
      targetDate: g.targetDate,
      createdAt: g.createdAt || U.todayISO(),
      description: String(g.description || ''),
      isDemo: !!g.isDemo
    };
  }

  function normaliseRecurring(r) {
    if (!isObject(r)) return null;
    var amount = Number(r.amount);
    var freq = String(r.frequency || '').toLowerCase();
    if (!isFinite(amount) || amount <= 0 || ['daily', 'weekly', 'monthly', 'yearly'].indexOf(freq) === -1) return null;
    if (!U.isValidISODate(r.startDate) || !U.isValidISODate(r.nextDueDate)) return null;
    return {
      id: String(r.id || U.uid('rec')),
      name: String(r.name || 'Recurring expense'),
      amount: U.round2(amount),
      category: String(r.category || 'Other'),
      startDate: r.startDate,
      frequency: freq,
      nextDueDate: r.nextDueDate,
      paused: !!r.paused,
      isDemo: !!r.isDemo
    };
  }

  function sanitise(raw) {
    var state = blankState(true);
    var source = isObject(raw) ? raw : {};
    state.transactions = cleanArray(source.transactions).map(normaliseTransaction).filter(Boolean);
    state.budgets = cleanArray(source.budgets).map(normaliseBudget).filter(Boolean);
    state.goals = cleanArray(source.goals).map(normaliseGoal).filter(Boolean);
    state.recurring = cleanArray(source.recurring).map(normaliseRecurring).filter(Boolean);

    var cats = isObject(source.categories) ? source.categories : {};
    ['income', 'expense'].forEach(function (type) {
      state.categories[type] = cleanArray(cats[type])
        .filter(function (c) { return typeof c === 'string' && c.trim(); })
        .map(function (c) { return c.trim(); })
        .filter(function (c, i, arr) { return arr.indexOf(c) === i; });
    });

    var settings = isObject(source.settings) ? source.settings : {};
    state.settings = {
      currency: typeof settings.currency === 'string' && settings.currency.length === 3 ? settings.currency : 'USD',
      seeded: settings.seeded !== false,
      version: 1
    };
    return state;
  }

  function rawState() {
    return {
      transactions: S.read(S.KEYS.transactions, null),
      budgets: S.read(S.KEYS.budgets, null),
      goals: S.read(S.KEYS.goals, null),
      recurring: S.read(S.KEYS.recurring, null),
      categories: S.read(S.KEYS.categories, null),
      settings: S.read(S.KEYS.settings, null)
    };
  }

  function hasStoredData(raw) {
    return raw.transactions !== null || raw.budgets !== null || raw.goals !== null ||
      raw.recurring !== null || raw.settings !== null;
  }

  function demoState() {
    var state = blankState(true);
    var now = new Date();
    var thisMonth = U.monthKey(U.toISO(now));
    var prevMonth = U.addMonths(thisMonth, -1);
    var tomorrow = U.toISO(new Date(now.getTime() + 86400000));
    var in90 = U.toISO(new Date(now.getTime() + 90 * 86400000));
    var in180 = U.toISO(new Date(now.getTime() + 180 * 86400000));

    function date(month, day) {
      return month + '-' + String(Math.min(day, U.daysInMonth(month))).padStart(2, '0');
    }

    function tx(type, title, amount, category, day, month, description) {
      var d = date(month, day);
      return normaliseTransaction({
        id: U.uid('tx'), type: type, title: title, amount: amount, category: category,
        date: d, description: description || '', createdAt: d + 'T09:00:00.000Z', isDemo: true
      });
    }

    state.transactions = [
      tx('income', 'Monthly Salary', 52000, 'Salary', 2, thisMonth, 'Regular monthly salary'),
      tx('income', ' freelance project', 12500, 'Freelancing', 9, thisMonth, 'Website UI work'),
      tx('income', 'Monthly Salary', 52000, 'Salary', 2, prevMonth, 'Regular monthly salary'),
      tx('income', 'Investment Returns', 3200, 'Investment Returns', 18, prevMonth, 'Quarterly dividend'),
      tx('expense', 'Groceries', 4200, 'Food', 3, thisMonth, 'Weekly groceries'),
      tx('expense', 'New headphones', 6800, 'Shopping', 6, thisMonth, 'Over-ear headphones'),
      tx('expense', 'Electricity bill', 3100, 'Bills', 8, thisMonth, 'Monthly electricity'),
      tx('expense', 'Metro card', 1800, 'Transportation', 12, thisMonth, 'Monthly commute'),
      tx('expense', 'Movie night', 2400, 'Entertainment', 15, thisMonth, 'Weekend movies'),
      tx('expense', 'Groceries', 5100, 'Food', 5, prevMonth, 'Weekly groceries'),
      tx('expense', 'Weekend trip', 9200, 'Travel', 14, prevMonth, 'Short getaway'),
      tx('expense', ' pharmacy', 2600, 'Healthcare', 20, prevMonth, 'Medicines')
    ].filter(Boolean);

    state.budgets = [
      normaliseBudget({ id: U.uid('bg'), month: thisMonth, category: '__overall__', amount: 30000, isDemo: true }),
      normaliseBudget({ id: U.uid('bg'), month: thisMonth, category: 'Food', amount: 6000, isDemo: true }),
      normaliseBudget({ id: U.uid('bg'), month: thisMonth, category: 'Shopping', amount: 7000, isDemo: true }),
      normaliseBudget({ id: U.uid('bg'), month: prevMonth, category: '__overall__', amount: 28000, isDemo: true })
    ].filter(Boolean);

    state.goals = [
      normaliseGoal({
        id: U.uid('goal'), name: 'Emergency Fund', target: 100000, saved: 42000,
        targetDate: in180, description: 'Six months of essential expenses', isDemo: true
      }),
      normaliseGoal({
        id: U.uid('goal'), name: 'New Laptop', target: 25000, saved: 21000,
        targetDate: in90, description: 'Upgrade for work and study', isDemo: true
      })
    ].filter(Boolean);

    state.recurring = [
      normaliseRecurring({
        id: U.uid('rec'), name: 'House Rent', amount: 12000, category: 'Bills',
        startDate: date(thisMonth, 1), frequency: 'monthly', nextDueDate: tomorrow, isDemo: true
      }),
      normaliseRecurring({
        id: U.uid('rec'), name: 'Streaming Plan', amount: 499, category: 'Entertainment',
        startDate: U.todayISO(), frequency: 'weekly', nextDueDate: U.toISO(new Date(now.getTime() + 7 * 86400000)), isDemo: true
      })
    ].filter(Boolean);

    state.settings.seeded = true;
    return state;
  }

  function save() {
    S.write(S.KEYS.transactions, state.transactions);
    S.write(S.KEYS.budgets, state.budgets);
    S.write(S.KEYS.goals, state.goals);
    S.write(S.KEYS.recurring, state.recurring);
    S.write(S.KEYS.categories, state.categories);
    S.write(S.KEYS.settings, state.settings);
  }

  function notify(meta) {
    listeners.slice().forEach(function (fn) {
      try { fn(state, meta || {}); }
      catch (e) { console.error('[FIN AURA] A subscriber failed after a data change.', e); }
    });
  }

  var raw = rawState();
  var isFirstRun = !hasStoredData(raw);
  var state = isFirstRun && S.available() ? demoState() : sanitise(raw);
  save();

  function get() { return state; }

  function subscribe(fn) {
    if (typeof fn === 'function') listeners.push(fn);
    return function () {
      var i = listeners.indexOf(fn);
      if (i !== -1) listeners.splice(i, 1);
    };
  }

  function mutate(fn, meta) {
    var result = fn(state);
    if (result === false) return false;
    save();
    notify(meta);
    return true;
  }

  /* ---------- transactions ---------- */

  function addTransaction(data) {
    var tx = normaliseTransaction(Object.assign({}, data, { id: data.id || U.uid('tx') }));
    if (!tx) return null;
    mutate(function (s) { s.transactions.unshift(tx); }, { scope: 'transactions', action: 'add' });
    return tx;
  }

  function updateTransaction(id, data) {
    var updated = null;
    mutate(function (s) {
      var i = s.transactions.findIndex(function (t) { return t.id === id; });
      if (i === -1) return false;
      var next = normaliseTransaction(Object.assign({}, s.transactions[i], data, { id: id }));
      if (!next) return false;
      next.createdAt = s.transactions[i].createdAt;
      next.recurringKey = s.transactions[i].recurringKey || next.recurringKey;
      s.transactions[i] = next;
      updated = next;
    }, { scope: 'transactions', action: 'update' });
    return updated;
  }

  function removeTransaction(id) {
    return mutate(function (s) {
      var before = s.transactions.length;
      s.transactions = s.transactions.filter(function (t) { return t.id !== id; });
      return s.transactions.length !== before;
    }, { scope: 'transactions', action: 'delete' });
  }

  /* ---------- budgets ---------- */

  function addBudget(data) {
    var budget = normaliseBudget(Object.assign({}, data, { id: data.id || U.uid('bg') }));
    if (!budget) return null;
    mutate(function (s) { s.budgets.unshift(budget); }, { scope: 'budgets', action: 'add' });
    return budget;
  }

  function updateBudget(id, data) {
    var updated = null;
    mutate(function (s) {
      var i = s.budgets.findIndex(function (b) { return b.id === id; });
      if (i === -1) return false;
      var next = normaliseBudget(Object.assign({}, s.budgets[i], data, { id: id }));
      if (!next) return false;
      next.createdAt = s.budgets[i].createdAt;
      s.budgets[i] = next;
      updated = next;
    }, { scope: 'budgets', action: 'update' });
    return updated;
  }

  function removeBudget(id) {
    return mutate(function (s) {
      var before = s.budgets.length;
      s.budgets = s.budgets.filter(function (b) { return b.id !== id; });
      return s.budgets.length !== before;
    }, { scope: 'budgets', action: 'delete' });
  }

  /* ---------- goals ---------- */

  function addGoal(data) {
    var goal = normaliseGoal(Object.assign({}, data, { id: data.id || U.uid('goal') }));
    if (!goal) return null;
    mutate(function (s) { s.goals.unshift(goal); }, { scope: 'goals', action: 'add' });
    return goal;
  }

  function updateGoal(id, data) {
    var updated = null;
    mutate(function (s) {
      var i = s.goals.findIndex(function (g) { return g.id === id; });
      if (i === -1) return false;
      var next = normaliseGoal(Object.assign({}, s.goals[i], data, { id: id }));
      if (!next) return false;
      next.createdAt = s.goals[i].createdAt;
      next.saved = U.clamp(Number(data.saved !== undefined ? data.saved : next.saved), 0, next.target);
      s.goals[i] = next;
      updated = next;
    }, { scope: 'goals', action: 'update' });
    return updated;
  }

  function addGoalMoney(id, amount) {
    var result = { ok: false, completed: false, goal: null };
    var value = Number(amount);
    if (!isFinite(value) || value <= 0) return result;
    mutate(function (s) {
      var goal = s.goals.find(function (g) { return g.id === id; });
      if (!goal) return false;
      var remaining = U.round2(goal.target - goal.saved);
      if (remaining <= 0) return false;
      var add = U.round2(Math.min(value, remaining));
      goal.saved = U.round2(goal.saved + add);
      result = { ok: true, completed: goal.saved >= goal.target, goal: goal, added: add };
    }, { scope: 'goals', action: 'deposit' });
    return result;
  }

  function removeGoal(id) {
    return mutate(function (s) {
      var before = s.goals.length;
      s.goals = s.goals.filter(function (g) { return g.id !== id; });
      return s.goals.length !== before;
    }, { scope: 'goals', action: 'delete' });
  }

  /* ---------- recurring expenses ---------- */

  function addRecurring(data) {
    var item = normaliseRecurring(Object.assign({}, data, { id: data.id || U.uid('rec') }));
    if (!item) return null;
    mutate(function (s) { s.recurring.unshift(item); }, { scope: 'recurring', action: 'add' });
    return item;
  }

  function updateRecurring(id, data) {
    var updated = null;
    mutate(function (s) {
      var i = s.recurring.findIndex(function (r) { return r.id === id; });
      if (i === -1) return false;
      var next = normaliseRecurring(Object.assign({}, s.recurring[i], data, { id: id }));
      if (!next) return false;
      s.recurring[i] = next;
      updated = next;
    }, { scope: 'recurring', action: 'update' });
    return updated;
  }

  function setRecurringPaused(id, paused) {
    return mutate(function (s) {
      var item = s.recurring.find(function (r) { return r.id === id; });
      if (!item) return false;
      item.paused = !!paused;
    }, { scope: 'recurring', action: 'pause' });
  }

  function removeRecurring(id) {
    return mutate(function (s) {
      var before = s.recurring.length;
      s.recurring = s.recurring.filter(function (r) { return r.id !== id; });
      return s.recurring.length !== before;
    }, { scope: 'recurring', action: 'delete' });
  }

  /* ---------- categories, settings, resets ---------- */

  function addCategory(type, name) {
    var value = String(name || '').trim();
    if (!value || ['income', 'expense'].indexOf(type) === -1) return false;
    if (U.DEFAULT_CATEGORIES[type].indexOf(value) !== -1) return false;
    return mutate(function (s) {
      if (s.categories[type].indexOf(value) !== -1) return false;
      s.categories[type].push(value);
    }, { scope: 'categories', action: 'add' });
  }

  function removeCategory(type, name) {
    return mutate(function (s) {
      s.categories[type] = s.categories[type].filter(function (c) { return c !== name; });
    }, { scope: 'categories', action: 'delete' });
  }

  function updateSettings(patch) {
    return mutate(function (s) { Object.assign(s.settings, patch || {}); }, { scope: 'settings', action: 'update' });
  }

  function resetDemoData() {
    state = demoState();
    save();
    notify({ scope: 'all', action: 'reset-demo' });
  }

  function clearAllData() {
    state = blankState(true);
    save();
    notify({ scope: 'all', action: 'clear' });
  }

  FA.Store = {
    get: get,
    subscribe: subscribe,
    mutate: mutate,
    normaliseTransaction: normaliseTransaction,
    normaliseBudget: normaliseBudget,
    normaliseGoal: normaliseGoal,
    normaliseRecurring: normaliseRecurring,
    addTransaction: addTransaction,
    updateTransaction: updateTransaction,
    removeTransaction: removeTransaction,
    addBudget: addBudget,
    updateBudget: updateBudget,
    removeBudget: removeBudget,
    addGoal: addGoal,
    updateGoal: updateGoal,
    addGoalMoney: addGoalMoney,
    removeGoal: removeGoal,
    addRecurring: addRecurring,
    updateRecurring: updateRecurring,
    setRecurringPaused: setRecurringPaused,
    removeRecurring: removeRecurring,
    addCategory: addCategory,
    removeCategory: removeCategory,
    updateSettings: updateSettings,
    resetDemoData: resetDemoData,
    clearAllData: clearAllData,
    isFirstRun: isFirstRun
  };
})(window.FinAura);
