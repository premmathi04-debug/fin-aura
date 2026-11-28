/* FIN AURA — application boot, navigation and module coordination. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var UI = FA.UI;
  var Store = FA.Store;

  // Transient UI state (filters, selected months) deliberately excluded
  // from LocalStorage: financial data is persisted, view state is not.
  FA.UIState = {
    dashboardMonth: null,
    analyticsMonth: null,
    analyticsCategory: '',
    budgetMonth: null,
    calendarMonth: null,
    calendarSelectedDate: '',
    goalFilter: 'all',
    filters: {}
  };

  var VIEWS = {
    dashboard: { title: 'Dashboard', eyebrow: 'Overview', module: 'Dashboard' },
    income: { title: 'Income', eyebrow: 'Money in', module: 'Transactions' },
    expenses: { title: 'Expenses', eyebrow: 'Money out', module: 'Transactions' },
    recurring: { title: 'Recurring Expenses', eyebrow: 'Automatic bills', module: 'Recurring' },
    transactions: { title: 'Transactions', eyebrow: 'Complete ledger', module: 'Transactions' },
    budget: { title: 'Budget Planner', eyebrow: 'Spending limits', module: 'Budgets' },
    goals: { title: 'Savings Goals', eyebrow: 'Future plans', module: 'Goals' },
    analytics: { title: 'Analytics', eyebrow: 'Financial insight', module: 'Analytics' },
    calendar: { title: 'Calendar', eyebrow: 'Daily view', module: 'Calendar' },
    settings: { title: 'Settings', eyebrow: 'Preferences & data', module: 'Settings' }
  };

  var currentView = 'dashboard';
  var initialised = false;

  function containerFor(view) { return document.getElementById('view-' + view); }

  function setSidebar(open) {
    var sidebar = document.getElementById('sidebar');
    var overlay = document.getElementById('sidebarOverlay');
    var button = document.getElementById('menuBtn');
    if (!sidebar || !overlay) return;
    sidebar.classList.toggle('open', open);
    overlay.hidden = !open;
    if (button) button.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function render() {
    if (!initialised) return;
    var config = VIEWS[currentView];
    var container = containerFor(currentView);
    var module = FA[config.module];
    if (!container || !module || typeof module.render !== 'function') return;
    if (config.module === 'Transactions') module.render(currentView, container);
    else module.render(container);
  }

  function go(view, updateHash) {
    if (!VIEWS[view]) view = 'dashboard';
    currentView = view;
    var config = VIEWS[view];

    Object.keys(VIEWS).forEach(function (key) {
      var section = containerFor(key);
      if (section) section.hidden = key !== view;
    });

    Array.prototype.forEach.call(document.querySelectorAll('.nav-item'), function (item) {
      item.classList.toggle('active', item.dataset.view === view);
      if (item.dataset.view === view) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });

    var title = document.getElementById('pageTitle');
    var eyebrow = document.getElementById('pageEyebrow');
    if (title) title.textContent = config.title;
    if (eyebrow) eyebrow.textContent = config.eyebrow;
    document.title = config.title + ' — FIN AURA';

    setSidebar(false);
    render();

    if (updateHash !== false && location.hash !== '#' + view) {
      location.hash = view;
    }
    if (window.innerWidth > 980) window.scrollTo({ top: 0, behavior: U.prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function viewFromHash() {
    var value = String(location.hash || '').replace(/^#/, '');
    return VIEWS[value] ? value : 'dashboard';
  }

  function init() {
    if (initialised) return;

    var savedTheme = FA.Storage.read(FA.Storage.KEYS.theme, 'light');
    UI.applyTheme(savedTheme === 'dark' ? 'dark' : 'light', false);

    initialised = true;
    Store.subscribe(function () { render(); });

    Array.prototype.forEach.call(document.querySelectorAll('.nav-item'), function (item) {
      item.addEventListener('click', function () { go(item.dataset.view); });
    });

    var menuBtn = document.getElementById('menuBtn');
    var sidebarClose = document.getElementById('sidebarClose');
    var overlay = document.getElementById('sidebarOverlay');
    if (menuBtn) menuBtn.addEventListener('click', function () {
      var sidebar = document.getElementById('sidebar');
      setSidebar(!sidebar.classList.contains('open'));
    });
    if (sidebarClose) sidebarClose.addEventListener('click', function () { setSidebar(false); });
    if (overlay) overlay.addEventListener('click', function () { setSidebar(false); });

    var themeBtn = document.getElementById('themeBtn');
    if (themeBtn) themeBtn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      UI.applyTheme(next, true);
    });

    var quickAdd = document.getElementById('quickAddBtn');
    if (quickAdd) quickAdd.addEventListener('click', function () { FA.Transactions.formModal('both'); });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        if (UI.isModalOpen()) UI.closeModal();
        else setSidebar(false);
      }
    });

    window.addEventListener('hashchange', function () { go(viewFromHash(), false); });

    // Materialise any recurring expenses that became due while the app was closed.
    FA.Recurring.processDue();
    go(viewFromHash(), false);
  }

  FA.App = {
    go: go,
    render: render,
    currentView: function () { return currentView; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.FinAura);
