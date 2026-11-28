/* FIN AURA — shared interface helpers: forms, modals, toasts, theme. */
window.FinAura = window.FinAura || {};

(function (FA) {
  'use strict';

  var U = FA.Utils;
  var S = FA.Storage;
  var modalOpen = false;

  /* ---------- notifications ---------- */

  function toast(message, type) {
    var root = document.getElementById('toastRoot');
    if (!root) return;
    var kind = ['success', 'warning', 'error', 'info'].indexOf(type) === -1 ? 'info' : type;
    var icons = { success: '✓', warning: '!', error: '✕', info: 'i' };

    var el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = '<span class="toast-icon" aria-hidden="true">' + icons[kind] + '</span>' +
      '<span>' + U.escapeHTML(message) + '</span>';
    root.appendChild(el);

    while (root.children.length > 4) root.removeChild(root.firstElementChild);

    window.setTimeout(function () {
      if (!el.parentNode) return;
      el.classList.add('closing');
      window.setTimeout(function () { if (el.parentNode) el.remove(); }, 220);
    }, 3800);
  }

  /* ---------- form fields ---------- */

  function optionsHTML(options, selected, placeholder) {
    var html = placeholder ? '<option value="">' + U.escapeHTML(placeholder) + '</option>' : '';
    (options || []).forEach(function (opt) {
      var value = typeof opt === 'object' ? opt.value : opt;
      var label = typeof opt === 'object' ? opt.label : opt;
      html += '<option value="' + U.escapeHTML(value) + '"' +
        (String(value) === String(selected) ? ' selected' : '') + '>' + U.escapeHTML(label) + '</option>';
    });
    return html;
  }

  function field(name, label, opts) {
    opts = opts || {};
    var rules = opts.rules || (opts.required ? 'required' : '');
    var attrs = 'id="f-' + U.escapeHTML(name) + '" name="' + U.escapeHTML(name) + '"';
    if (rules) attrs += ' data-rules="' + U.escapeHTML(rules) + '"';
    if (opts.min !== undefined) attrs += ' min="' + U.escapeHTML(opts.min) + '" data-min="' + U.escapeHTML(opts.min) + '"';
    if (opts.max !== undefined) attrs += ' max="' + U.escapeHTML(opts.max) + '" data-max="' + U.escapeHTML(opts.max) + '"';
    if (opts.lte !== undefined) attrs += ' data-lte="' + U.escapeHTML(opts.lte) + '"';
    if (opts.placeholder) attrs += ' placeholder="' + U.escapeHTML(opts.placeholder) + '"';
    if (opts.step) attrs += ' step="' + U.escapeHTML(opts.step) + '"';

    var control;
    if (opts.type === 'select') {
      control = '<select ' + attrs + '>' + optionsHTML(opts.options, opts.value, opts.placeholder) + '</select>';
    } else if (opts.type === 'textarea') {
      control = '<textarea ' + attrs + ' rows="' + (opts.rows || 3) + '">' + U.escapeHTML(opts.value || '') + '</textarea>';
    } else {
      var type = opts.type || 'text';
      if (type === 'number') attrs += ' step="0.01" inputmode="decimal"';
      control = '<input type="' + type + '" ' + attrs + ' value="' + U.escapeHTML(opts.value === undefined || opts.value === null ? '' : opts.value) + '" />';
    }

    return '<div class="field' + (opts.span ? ' span-2' : '') + '">' +
      '<label for="f-' + U.escapeHTML(name) + '">' + U.escapeHTML(label) +
      (opts.required ? ' <span class="req" aria-hidden="true">*</span>' : '') + '</label>' +
      control +
      (opts.hint ? '<div class="hint">' + U.escapeHTML(opts.hint) + '</div>' : '') +
      '<div class="field-error" data-error-for="' + U.escapeHTML(name) + '"></div>' +
      '</div>';
  }

  function setFieldError(form, name, message) {
    var control = form.elements[name];
    var error = form.querySelector('[data-error-for="' + name + '"]');
    if (control) control.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (error) error.textContent = message || '';
  }

  function validate(form) {
    var fields = Array.prototype.slice.call(form.querySelectorAll('[data-rules]'));
    var firstInvalid = null;
    var messages = {
      required: 'This field is required.',
      positive: 'Enter an amount greater than zero.',
      nonnegative: 'Enter zero or a positive number.',
      date: 'Enter a valid date.',
      month: 'Enter a valid month.',
      lte: 'This amount cannot exceed the target.'
    };

    fields.forEach(function (control) {
      var name = control.name;
      var value = String(control.value == null ? '' : control.value).trim();
      var rules = String(control.dataset.rules || '').split(/\s+/).filter(Boolean);
      var message = '';

      for (var i = 0; i < rules.length && !message; i++) {
        var rule = rules[i];
        if (rule === 'required' && !value) message = messages.required;
        else if (rule === 'positive' && value && !(Number(value) > 0 && isFinite(Number(value)))) message = messages.positive;
        else if (rule === 'nonnegative' && value && !(Number(value) >= 0 && isFinite(Number(value)))) message = messages.nonnegative;
        else if (rule === 'date' && value && !U.isValidISODate(value)) message = messages.date;
        else if (rule === 'month' && value && !/^\d{4}-\d{2}$/.test(value)) message = messages.month;
        else if (rule === 'min' && value && Number(value) < Number(control.dataset.min)) message = 'Must be at least ' + control.dataset.min + '.';
        else if (rule === 'max' && value && Number(value) > Number(control.dataset.max)) message = 'Must be at most ' + control.dataset.max + '.';
        else if (rule === 'lte') {
          var other = control.form && control.form.elements[control.dataset.lte];
          if (other && value && Number(value) > Number(other.value)) message = messages.lte;
        }
      }

      setFieldError(form, name, message);
      if (message && !firstInvalid) firstInvalid = control;
    });

    if (firstInvalid) {
      firstInvalid.focus();
      return false;
    }
    return true;
  }

  /* ---------- modal ---------- */

  function closeModal(immediate) {
    var root = document.getElementById('modalRoot');
    var overlay = root && root.querySelector('.modal-overlay');
    if (!overlay) { modalOpen = false; return; }
    if (immediate || U.prefersReducedMotion()) {
      if (root.contains(overlay)) root.removeChild(overlay);
      modalOpen = false;
      return;
    }
    var dialog = overlay.querySelector('.modal-dialog');
    overlay.classList.add('closing');
    if (dialog) dialog.classList.add('closing');
    window.setTimeout(function () {
      // Only remove the overlay this call closed, never a newer modal.
      if (root.contains(overlay)) root.removeChild(overlay);
      if (!root.querySelector('.modal-overlay')) modalOpen = false;
    }, 180);
  }

  function openModal(opts) {
    opts = opts || {};
    var root = document.getElementById('modalRoot');
    if (!root) return;
    closeModal(true);
    modalOpen = true;

    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML =
      '<div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' +
        '<div class="modal-header"><h3 id="modalTitle">' + U.escapeHTML(opts.title || 'Dialog') + '</h3>' +
        '<button class="icon-btn" type="button" data-modal-close aria-label="Close dialog">✕</button></div>' +
        '<form class="modal-form" novalidate>' +
          '<div class="modal-body">' + (opts.body || '') + '</div>' +
          '<div class="modal-footer">' +
            '<button class="btn btn-ghost" type="button" data-modal-close>' + U.escapeHTML(opts.cancelText || 'Cancel') + '</button>' +
            '<button class="btn ' + (opts.submitClass || 'btn-primary') + '" type="submit" data-modal-submit>' +
              U.escapeHTML(opts.submitText || 'Save') + '</button>' +
          '</div>' +
        '</form>' +
      '</div>';

    root.appendChild(overlay);
    var form = overlay.querySelector('.modal-form');
    var submit = overlay.querySelector('[data-modal-submit]');

    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) closeModal();
      if (event.target.closest('[data-modal-close]')) closeModal();
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (submit.disabled) return;
      if (!validate(form)) {
        toast('Please correct the highlighted fields.', 'error');
        return;
      }
      submit.disabled = true;
      try {
        var result = opts.onSubmit ? opts.onSubmit(form) : true;
        if (result !== false) closeModal();
      } catch (error) {
        console.error('[FIN AURA] Form submission failed.', error);
        toast('Something went wrong while saving. Please try again.', 'error');
      } finally {
        submit.disabled = false;
      }
    });

    window.requestAnimationFrame(function () {
      var focusable = form.querySelector('input:not([type="hidden"]), select, textarea');
      if (focusable) focusable.focus();
    });
    if (opts.onOpen) opts.onOpen(form);
  }

  function confirm(message, onConfirm, options) {
    options = options || {};
    openModal({
      title: options.title || 'Please confirm',
      body: '<p style="color:var(--text-secondary);font-size:13px;">' + U.escapeHTML(message) + '</p>',
      submitText: options.submitText || 'Delete',
      submitClass: 'btn-danger',
      onSubmit: function () { onConfirm(); }
    });
  }

  /* ---------- theme ---------- */

  function applyTheme(theme, persist) {
    var value = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', value);
    var icon = document.getElementById('themeIcon');
    if (icon) icon.textContent = value === 'dark' ? '☀' : '☾';
    var btn = document.getElementById('themeBtn');
    if (btn) btn.setAttribute('aria-label', value === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    if (persist !== false) S.write(S.KEYS.theme, value);
  }

  FA.UI = {
    toast: toast,
    field: field,
    optionsHTML: optionsHTML,
    validate: validate,
    setFieldError: setFieldError,
    openModal: openModal,
    closeModal: closeModal,
    confirm: confirm,
    applyTheme: applyTheme,
    isModalOpen: function () { return modalOpen; }
  };
})(window.FinAura);
