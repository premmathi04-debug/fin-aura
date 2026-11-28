/* FIN AURA — centralised LocalStorage layer.
   All reads and writes go through this module so missing or
   corrupted data can never break the application. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var PREFIX = 'finaura.v1.';

  var KEYS = {
    transactions: 'transactions',
    budgets: 'budgets',
    goals: 'goals',
    recurring: 'recurring',
    categories: 'categories',
    settings: 'settings',
    theme: 'theme'
  };

  function available() {
    try {
      var probe = PREFIX + '__probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return true;
    } catch (e) {
      return false;
    }
  }

  function read(key, fallback) {
    try {
      var raw = window.localStorage.getItem(PREFIX + key);
      if (raw === null || raw === undefined) return fallback;
      var parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (e) {
      console.warn('[FIN AURA] Could not read "' + key + '" from storage.', e);
      return fallback;
    }
  }

  function write(key, value) {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error('[FIN AURA] Could not save "' + key + '" to storage.', e);
      if (FA.UI && FA.UI.toast) {
        FA.UI.toast('Your browser could not save data. Check storage settings.', 'error');
      }
      return false;
    }
  }

  function remove(key) {
    try { window.localStorage.removeItem(PREFIX + key); return true; }
    catch (e) { console.warn('[FIN AURA] Could not remove "' + key + '".', e); return false; }
  }

  function clearAll() {
    Object.keys(KEYS).forEach(function (name) { remove(KEYS[name]); });
  }

  FA.Storage = {
    PREFIX: PREFIX,
    KEYS: KEYS,
    available: available,
    read: read,
    write: write,
    remove: remove,
    clearAll: clearAll
  };
})(window.FinAura);
