/**
 * app.js — KIE Event Manager v1.0
 * Root application controller.
 *
 * Responsibilities:
 *  - Officer authentication & session management
 *  - Screen routing
 *  - Shared application state
 *  - Loader overlay control
 *  - Offline detection
 *  - Module wiring & initialisation
 */

const app = (() => {

  /* ─── Application State ──────────────────────────────────────── */

  /** Central state bag — access via getState / setState */
  const _state = {
    officerName:       null,
    delegate:          null,
    nationalId:        null,
    duplicateCount:    0,
    sessionCheckedIn:  0,
    sessionPaid:       0,
  };

  /* ─── State Accessors ────────────────────────────────────────── */

  function getState(key)        { return _state[key]; }
  function setState(key, value) { _state[key] = value; }

  /**
   * Increment a numeric state counter.
   * @param {'checkedIn'|'paid'} type
   */
  function incrementStat(type) {
    if (type === 'checkedIn') _state.sessionCheckedIn++;
    if (type === 'paid')      _state.sessionPaid++;
  }

  /* ─── Session Management ─────────────────────────────────────── */

  const SESSION_KEY = 'kie_officer_session';

  /**
   * Persist officer session to localStorage.
   * @param {string} name
   */
  function _saveSession(name) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        officerName: name,
        loginTime:   new Date().toISOString(),
      }));
    } catch { /* localStorage unavailable */ }
  }

  /**
   * Read session from localStorage.
   * @returns {{officerName:string}|null}
   */
  function _readSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  /** Remove session from localStorage. */
  function _clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
  }

  /* ─── Screen Navigation ──────────────────────────────────────── */

  /**
   * Switch to a named screen. All other screens are hidden.
   * @param {string} screenId  e.g. 'screen-search'
   */
  function goTo(screenId) {
    document.querySelectorAll('.screen').forEach(s => {
      s.classList.remove('active');
      s.classList.add('hidden');
    });

    const target = document.getElementById(screenId);
    if (target) {
      target.classList.remove('hidden');
      target.classList.add('active');
      /* Scroll to top */
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    /* Per-screen side effects */
    _onScreenEnter(screenId);
  }

  /**
   * Lifecycle hook — runs after a screen becomes visible.
   * @param {string} screenId
   */
  function _onScreenEnter(screenId) {
    switch (screenId) {
      case 'screen-search':
        /* Clear previous search state */
        const phoneInput = document.getElementById('phone-input');
        if (phoneInput) phoneInput.value = '';
        validation.hideError('search-error');
        break;

      case 'screen-nationalid':
        nationalId.resetScreen();
        break;

      case 'screen-signature':
        /* Re-initialise pad every time (canvas may have been resized) */
        setTimeout(() => signature.initPad(), 50);
        break;

      case 'screen-dashboard':
        dashboard.refresh();
        break;
    }
  }

  /* ─── Login ──────────────────────────────────────────────────── */

  /**
   * Handle login form submission.
   * @param {Event} e
   */
  function _handleLogin(e) {
    e.preventDefault();

    const name     = document.getElementById('officer-name').value.trim();
    const password = document.getElementById('officer-password').value;

    /* Validate inputs */
    if (!validation.isValidOfficerName(name)) {
      _showLoginError('Please enter your full name (at least 2 characters).');
      return;
    }

    if (!password) {
      _showLoginError('Please enter the event password.');
      return;
    }

    /* Check credentials */
    if (!api.validateOfficer(name, password)) {
      _showLoginError('Incorrect password. Please check with the event coordinator.');
      return;
    }

    /* Store session */
    _state.officerName = name;
    _saveSession(name);

    /* Update UI */
    validation.setText('officer-display', name);
    validation.setText('header-event-name', api.CONFIG.EVENT_NAME);

    _hideLoginError();
    goTo('screen-search');
    validation.toast('Welcome, ' + name + '!', 'success');
  }

  function _showLoginError(msg) {
    document.getElementById('login-error').classList.remove('hidden');
    document.getElementById('login-error-msg').textContent = msg;
  }

  function _hideLoginError() {
    document.getElementById('login-error').classList.add('hidden');
  }

  /**
   * Logout — clear session and return to login.
   */
  function logout() {
    _clearSession();
    Object.keys(_state).forEach(k => { _state[k] = null; });
    _state.duplicateCount   = 0;
    _state.sessionCheckedIn = 0;
    _state.sessionPaid      = 0;

    document.getElementById('officer-name').value     = '';
    document.getElementById('officer-password').value = '';
    _hideLoginError();

    goTo('screen-login');
    validation.toast('Signed out successfully.', 'info');
  }

  /**
   * Toggle password field visibility.
   */
  function togglePassword() {
    const input = document.getElementById('officer-password');
    const icon  = document.getElementById('pass-eye-icon');
    if (!input) return;

    if (input.type === 'password') {
      input.type = 'text';
      icon.className = 'fa-solid fa-eye-slash';
    } else {
      input.type = 'password';
      icon.className = 'fa-solid fa-eye';
    }
  }

  /* ─── Navigation Shortcuts ───────────────────────────────────── */

  /**
   * Move from delegate confirmation to the National ID screen.
   */
  function proceedToNationalID() {
    goTo('screen-nationalid');
  }

  /**
   * Start a fresh search for the next delegate.
   */
  function searchNext() {
    _state.delegate  = null;
    _state.nationalId = null;
    goTo('screen-search');
  }

  /**
   * Navigate to the dashboard.
   */
  function goToDashboard() {
    goTo('screen-dashboard');
  }

  /* ─── Loader ─────────────────────────────────────────────────── */

  function showLoader(message) {
    const overlay = document.getElementById('global-loader');
    const msg     = document.getElementById('loader-message');
    if (overlay) overlay.classList.remove('hidden');
    if (msg) msg.textContent = message || 'Please wait…';
  }

  function hideLoader() {
    document.getElementById('global-loader')?.classList.add('hidden');
  }

  /* ─── Offline Detection ──────────────────────────────────────── */

  function _initOfflineDetection() {
    window.addEventListener('offline', () => {
      validation.toast('Internet connection lost. Work saved locally.', 'warning', 8000);
    });

    window.addEventListener('online', () => {
      validation.toast('Internet connection restored.', 'success');
    });
  }

  /* ─── Initialisation ─────────────────────────────────────────── */

  /**
   * Bootstrap the application.
   * Called on DOMContentLoaded.
   */
  function init() {
    /* Copyright year */
    const yearEl = document.getElementById('copyright-year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    /* Event name labels */
    const nameLabel = document.getElementById('event-name-label');
    if (nameLabel) nameLabel.textContent = api.CONFIG.EVENT_NAME;

    /* Wire up login form */
    document.getElementById('login-form')
      ?.addEventListener('submit', _handleLogin);

    /* Wire up search input keyboard listener */
    search.initInputListeners();

    /* Wire up National ID input keyboard listener */
    nationalId.initInputListeners();

    /* Offline detection */
    _initOfflineDetection();

    /* Check for existing session (e.g. page refresh) */
    const session = _readSession();
    if (session && session.officerName) {
      _state.officerName = session.officerName;
      validation.setText('officer-display', session.officerName);
      validation.setText('header-event-name', api.CONFIG.EVENT_NAME);
      goTo('screen-search');
    } else {
      goTo('screen-login');
    }
  }

  /* ─── DOM Ready ──────────────────────────────────────────────── */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    getState,
    setState,
    incrementStat,
    goTo,
    logout,
    togglePassword,
    proceedToNationalID,
    searchNext,
    goToDashboard,
    showLoader,
    hideLoader,
  };

})();
