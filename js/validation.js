/**
 * validation.js — KIE Event Manager v1.0
 * Pure validation helpers and UI feedback utilities.
 * No DOM dependencies beyond toast rendering.
 */

const validation = (() => {

  /* ─── Phone Number ───────────────────────────────────────────── */

  /**
   * Normalise a Kenyan phone number to 07XXXXXXXX / 01XXXXXXXX format.
   * Accepts: 0712345678, +254712345678, 254712345678, 712345678
   * @param {string} raw
   * @returns {string|null} Normalised or null if invalid
   */
  function normalisePhone(raw) {
    if (!raw) return null;
    let n = String(raw).replace(/\s+/g, '').replace(/-/g, '');

    if (n.startsWith('+254')) n = '0' + n.slice(4);
    else if (n.startsWith('254')) n = '0' + n.slice(3);
    else if (n.length === 9 && !n.startsWith('0')) n = '0' + n;

    /* Must be 10 digits starting with 07 or 01 */
    if (/^0[17]\d{8}$/.test(n)) return n;
    return null;
  }

  /**
   * @param {string} phone
   * @returns {boolean}
   */
  function isValidPhone(phone) {
    return normalisePhone(phone) !== null;
  }

  /* ─── National ID ────────────────────────────────────────────── */

  /**
   * Kenyan National ID: 7–8 digits.
   * @param {string} id
   * @returns {boolean}
   */
  function isValidNationalID(id) {
    return /^\d{7,8}$/.test(String(id || '').trim());
  }

  /* ─── Officer Name ───────────────────────────────────────────── */

  /**
   * @param {string} name
   * @returns {boolean}
   */
  function isValidOfficerName(name) {
    return String(name || '').trim().length >= 2;
  }

  /* ─── Toast Notifications ────────────────────────────────────── */

  /**
   * Show a toast notification.
   * @param {string} message
   * @param {'success'|'error'|'info'|'warning'} type
   * @param {number} [duration=4000]
   */
  function toast(message, type = 'info', duration = 4000) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = {
      success: 'fa-circle-check',
      error:   'fa-circle-xmark',
      info:    'fa-circle-info',
      warning: 'fa-triangle-exclamation',
    };

    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.setAttribute('role', 'alert');
    el.innerHTML = `
      <i class="fa-solid ${icons[type] || icons.info}"></i>
      <span>${escapeHtml(message)}</span>
    `;

    container.appendChild(el);

    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s';
      setTimeout(() => el.remove(), 350);
    }, duration);
  }

  /* ─── Field Error Helpers ────────────────────────────────────── */

  /**
   * Show an error box (element with class .error-box).
   * @param {string} boxId   Element ID of the error box wrapper
   * @param {string} msgId   Element ID of the message span
   * @param {string} message
   */
  function showError(boxId, msgId, message) {
    const box = document.getElementById(boxId);
    const msg = document.getElementById(msgId);
    if (box) box.classList.remove('hidden');
    if (msg) msg.textContent = message;
  }

  /**
   * Hide an error box.
   * @param {string} boxId
   */
  function hideError(boxId) {
    const box = document.getElementById(boxId);
    if (box) box.classList.add('hidden');
  }

  /* ─── DOM Helpers ────────────────────────────────────────────── */

  /**
   * Safely set text content of an element.
   * @param {string} id
   * @param {string} value
   */
  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value ?? '—';
  }

  /**
   * Escape HTML to prevent XSS in dynamic content.
   * @param {string} str
   * @returns {string}
   */
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /**
   * Format a timestamp string to a human-readable format.
   * @param {string|Date} ts
   * @returns {string}
   */
  function formatTimestamp(ts) {
    try {
      const d = ts instanceof Date ? ts : new Date(ts);
      return d.toLocaleString('en-KE', {
        day:    '2-digit',
        month:  'short',
        year:   'numeric',
        hour:   '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return String(ts || '—');
    }
  }

  /**
   * Format currency in KES.
   * @param {number} amount
   * @returns {string}
   */
  function formatCurrency(amount) {
    return 'KES ' + Number(amount || 0).toLocaleString('en-KE');
  }

  return {
    normalisePhone,
    isValidPhone,
    isValidNationalID,
    isValidOfficerName,
    toast,
    showError,
    hideError,
    setText,
    escapeHtml,
    formatTimestamp,
    formatCurrency,
  };

})();
