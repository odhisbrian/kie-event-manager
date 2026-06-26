/**
 * nationalid.js — KIE Event Manager v1.0
 * Handles National ID entry, duplicate detection, and screen logic.
 */

const nationalId = (() => {

  /* ─── Verify ─────────────────────────────────────────────────── */

  /**
   * Called when the officer taps "Verify & Continue".
   * 1. Validates format.
   * 2. Calls the API to check for duplicates.
   * 3. Routes to signature screen or shows a block.
   */
  async function verifyNationalID() {
    const raw = document.getElementById('national-id-input').value.trim();

    /* Basic format check */
    if (!validation.isValidNationalID(raw)) {
      validation.showError('nid-error', 'nid-error-msg',
        'Enter a valid National ID number (7–8 digits).');
      return;
    }

    validation.hideError('nid-error');
    _hideDuplicateWarning();

    app.showLoader('Checking National ID…');

    try {
      const result = await api.checkNationalID(raw);

      app.hideLoader();

      if (!result.success) {
        validation.showError('nid-error', 'nid-error-msg',
          result.error || 'Could not verify ID. Check connection and try again.');
        return;
      }

      const { duplicate, record } = result.data;

      if (duplicate && record) {
        /* Blocked — show details */
        _showDuplicateWarning(record);
        validation.toast('DUPLICATE DETECTED — Reimbursement blocked!', 'error', 8000);

        /* Increment blocked count in state */
        const cur = app.getState('duplicateCount') || 0;
        app.setState('duplicateCount', cur + 1);

      } else {
        /* Clean — save ID and proceed to signature */
        app.setState('nationalId', raw);
        _prepareSignatureScreen(raw);
        app.goTo('screen-signature');
        validation.toast('ID verified — please collect signature', 'info');
      }

    } catch (err) {
      app.hideLoader();
      validation.showError('nid-error', 'nid-error-msg',
        'Unexpected error: ' + err.message);
    }
  }

  /* ─── Duplicate Warning ──────────────────────────────────────── */

  /**
   * Show the red duplicate block with previous record details.
   * @param {Object} record  Attendance record from the server
   */
  function _showDuplicateWarning(record) {
    document.getElementById('nid-duplicate-warning').classList.remove('hidden');

    validation.setText('dup-officer',    record.officer      || '—');
    validation.setText('dup-timestamp',  validation.formatTimestamp(record.timestamp));
    validation.setText('dup-txn',        record.transactionId || '—');

    /* Disable verify button to prevent further attempts */
    const btn = document.getElementById('nid-verify-btn');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-ban"></i> Blocked — Duplicate ID';
      btn.className = 'btn btn-danger btn-large btn-block';
    }
  }

  function _hideDuplicateWarning() {
    document.getElementById('nid-duplicate-warning').classList.add('hidden');

    const btn = document.getElementById('nid-verify-btn');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-shield-check"></i> Verify &amp; Continue';
      btn.className = 'btn btn-primary btn-large btn-block';
    }
  }

  /* ─── Transition to Signature ────────────────────────────────── */

  /**
   * Populate signature screen with delegate info before navigating.
   * @param {string} nid
   */
  function _prepareSignatureScreen(nid) {
    const delegate = app.getState('delegate');
    if (!delegate) return;

    validation.setText('sig-delegate-name', delegate.fullName || '—');
    validation.setText('sig-national-id',   nid);
  }

  /* ─── Input Listener ─────────────────────────────────────────── */

  /**
   * Attach listeners on the NID screen. Called once from app.init().
   */
  function initInputListeners() {
    const input = document.getElementById('national-id-input');
    if (!input) return;

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') verifyNationalID();
    });

    input.addEventListener('input', () => {
      /* Strip non-digits */
      input.value = input.value.replace(/\D/g, '');
      validation.hideError('nid-error');
      _hideDuplicateWarning();
    });
  }

  /* ─── Screen Prepare ─────────────────────────────────────────── */

  /**
   * Reset the National ID screen for a fresh entry.
   * Called by app.js when navigating to this screen.
   */
  function resetScreen() {
    const input = document.getElementById('national-id-input');
    if (input) input.value = '';

    _hideDuplicateWarning();
    validation.hideError('nid-error');

    const delegate = app.getState('delegate');
    validation.setText('nid-delegate-name', delegate ? delegate.fullName : '');
  }

  return {
    verifyNationalID,
    initInputListeners,
    resetScreen,
  };

})();
