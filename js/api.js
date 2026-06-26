/**
 * api.js — KIE Event Manager v1.0
 * Central HTTP layer for all Google Apps Script communication.
 *
 * All functions return plain objects: { success: bool, data: any, error: string }
 *
 * CORS approach: POST bodies are sent as plain text (no preflight).
 * GAS side reads e.postData.contents and parses as JSON.
 *
 * Future: swap GAS_URL to a different backend without touching other modules.
 */

const api = (() => {

  /* ─── Configuration ─────────────────────────────────────────── */

  const CONFIG = {
    /** Google Apps Script Web App URL */
    GAS_URL: 'https://script.google.com/macros/s/AKfycbx-OCOtJodMbvkKvA4wAFmJIZQsWqoRG7S3lW2O2Nv99euFZ_zN5fuTw6dWexeV584/exec',

    /** Reimbursement amount in KES */
    REIMBURSEMENT_AMOUNT: 100000,

    /** Event display name */
    EVENT_NAME: 'World MSME Day 2026',

    /** Event date */
    EVENT_DATE: '2026-06-27',

    /** Request timeout in milliseconds */
    TIMEOUT_MS: 30000,

    /**
     * Officer credentials.
     * Key = officer name (case-insensitive), value = password.
     */
    OFFICERS: {
      'user one':   'kie@2026',
      'user two':   'kie@2026',
      'user three': 'kie@2026',
      'user four':  'kie@2026',
      'user five':  'kie@2026',
    },

    /** Default password accepted for any officer name not listed above */
    DEFAULT_PASSWORD: 'kie@2026',
  };

  /* ─── Internal Helpers ──────────────────────────────────────── */

  /**
   * Wraps fetch with a timeout and standard error shape.
   * @param {string} url
   * @param {RequestInit} options
   * @returns {Promise<{success:boolean, data:any, error:string}>}
   */
  async function request(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CONFIG.TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        ...options,
        signal:      controller.signal,
        credentials: 'omit',   /* prevents cookie redirect that breaks CORS */
        mode:        'cors',
      });

      clearTimeout(timer);

      const text = await response.text();

      /* GAS sometimes wraps JSON in a callback — strip if present */
      const clean = text.replace(/^[^(]+\(/, '').replace(/\);?\s*$/, '');

      let data;
      try {
        data = JSON.parse(clean);
      } catch {
        throw new Error('Server returned invalid JSON: ' + text.slice(0, 120));
      }

      /* GAS already returns { success, data, error } — return it directly */
      if (data !== null && typeof data === 'object' && 'success' in data) {
        return { success: data.success, data: data.data ?? data, error: data.error || null };
      }
      return { success: true, data, error: null };

    } catch (err) {
      clearTimeout(timer);

      if (err.name === 'AbortError') {
        return { success: false, data: null, error: 'Request timed out. Check internet connection.' };
      }

      return { success: false, data: null, error: err.message || 'Network error.' };
    }
  }

  /**
   * Returns true if the GAS URL has been configured (not still a placeholder).
   */
  function isConfigured() {
    return CONFIG.GAS_URL &&
           CONFIG.GAS_URL !== 'YOUR_GOOGLE_APPS_SCRIPT_URL_HERE' &&
           CONFIG.GAS_URL.startsWith('https://');
  }

  /**
   * GET request — appends action + params as query string.
   * @param {string} action  GAS action name
   * @param {Object} params  Additional query params
   */
  async function get(action, params = {}) {
    if (!isConfigured()) {
      return { success: false, data: null,
               error: 'Google Apps Script URL not configured. See js/api.js → GAS_URL.' };
    }
    const url = new URL(CONFIG.GAS_URL);
    url.searchParams.set('action', action);
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    return request(url.toString(), { method: 'GET' });
  }

  /**
   * POST request — body sent as plain text to avoid CORS preflight.
   * @param {string} action  GAS action name
   * @param {Object} payload Data to send
   */
  async function post(action, payload = {}) {
    if (!isConfigured()) {
      return { success: false, data: null,
               error: 'Google Apps Script URL not configured. See js/api.js → GAS_URL.' };
    }
    const body = JSON.stringify({ action, ...payload });
    return request(CONFIG.GAS_URL, {
      method: 'POST',
      body,
      /* No Content-Type header → browser sends text/plain → no preflight */
    });
  }

  /* ─── Public API Methods ────────────────────────────────────── */

  /**
   * Search for a delegate by mobile phone number.
   * @param {string} phone  Normalised phone number (e.g. "0712345678")
   * @returns {Promise} { success, data: { found, delegates[] }, error }
   */
  async function searchPhone(phone) {
    return get('searchPhone', { phone });
  }

  /**
   * Check whether a National ID has already been used.
   * @param {string} nationalId
   * @returns {Promise} { success, data: { duplicate, record? }, error }
   */
  async function checkNationalID(nationalId) {
    return get('checkNationalID', { nationalId });
  }

  /**
   * Save attendance record.
   * @param {Object} record  Attendance data
   * @returns {Promise} { success, data: { transactionId }, error }
   */
  async function saveAttendance(record) {
    return post('saveAttendance', { record });
  }

  /**
   * Save payment / reimbursement record.
   * @param {Object} record  Payment data
   * @returns {Promise} { success, data: { transactionId }, error }
   */
  async function savePayment(record) {
    return post('savePayment', { record });
  }

  /**
   * Fetch live dashboard statistics.
   * @returns {Promise} { success, data: { stats, officers }, error }
   */
  async function getDashboard() {
    return get('getDashboard');
  }

  /**
   * Validate officer credentials locally (no server call needed).
   * @param {string} name
   * @param {string} password
   * @returns {boolean}
   */
  function validateOfficer(name, password) {
    const key = (name || '').trim().toLowerCase();
    const expected = CONFIG.OFFICERS[key] || CONFIG.DEFAULT_PASSWORD;
    return password === expected;
  }

  /* ─── Exposed public interface ──────────────────────────────── */
  return {
    CONFIG,
    searchPhone,
    checkNationalID,
    saveAttendance,
    savePayment,
    getDashboard,
    validateOfficer,
  };

})();
