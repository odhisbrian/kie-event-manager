/**
 * signature.js — KIE Event Manager v1.0
 * Manages the SignaturePad canvas and orchestrates the SAVE pipeline.
 *
 * SAVE pipeline (all automatic after one tap):
 *   1. Export signature as Base64
 *   2. Save attendance record
 *   3. Save payment record
 *   4. Update dashboard counters
 *   5. Navigate to success screen
 */

const signature = (() => {

  /** @type {SignaturePad|null} */
  let _pad = null;

  /** Track whether canvas has been resized for HiDPI */
  let _canvasReady = false;

  /* ─── Initialise SignaturePad ────────────────────────────────── */

  /**
   * Initialise or re-initialise SignaturePad when the signature screen becomes active.
   * Must be called each time the screen is shown to handle canvas size correctly.
   */
  function initPad() {
    const canvas = document.getElementById('signature-canvas');
    if (!canvas) return;

    /* Destroy previous instance */
    if (_pad) {
      _pad.off();
      _pad = null;
    }

    /* Resize canvas to match display pixels (HiDPI support) */
    _resizeCanvas(canvas);

    _pad = new SignaturePad(canvas, {
      minWidth:         1.5,
      maxWidth:         3.5,
      penColor:         '#003580',   /* KIE blue */
      backgroundColor:  'rgba(255,255,255,0)',
      throttle:         16,
    });

    _pad.addEventListener('beginStroke', _onBeginStroke);
    _pad.addEventListener('endStroke',   _onEndStroke);

    _canvasReady = true;

    /* Handle resize (e.g. orientation change) */
    window.addEventListener('resize', _onWindowResize);
  }

  /**
   * Scale canvas buffer to device pixel ratio.
   * @param {HTMLCanvasElement} canvas
   */
  function _resizeCanvas(canvas) {
    const ratio  = Math.max(window.devicePixelRatio || 1, 1);
    const rect   = canvas.getBoundingClientRect();

    canvas.width  = rect.width  * ratio;
    canvas.height = rect.height * ratio;
    canvas.getContext('2d').scale(ratio, ratio);
  }

  function _onWindowResize() {
    if (!_pad || !_canvasReady) return;
    const data = _pad.toData();
    const canvas = document.getElementById('signature-canvas');
    _resizeCanvas(canvas);
    _pad.clear();
    if (data && data.length) _pad.fromData(data);
  }

  function _onBeginStroke() {
    const placeholder = document.getElementById('sig-placeholder');
    if (placeholder) placeholder.classList.add('hidden');

    const container = document.querySelector('.signature-container');
    if (container) container.classList.add('has-sig');
  }

  function _onEndStroke() {
    const msg = document.getElementById('sig-status-msg');
    if (msg) {
      msg.innerHTML = '<i class="fa-solid fa-circle-check"></i> Signature captured';
      msg.className = 'sig-status ready';
    }
  }

  /* ─── Clear ──────────────────────────────────────────────────── */

  /**
   * Clear the signature pad and reset status indicators.
   */
  function clearSignature() {
    if (!_pad) return;
    _pad.clear();

    const placeholder = document.getElementById('sig-placeholder');
    if (placeholder) placeholder.classList.remove('hidden');

    const container = document.querySelector('.signature-container');
    if (container) container.classList.remove('has-sig');

    const msg = document.getElementById('sig-status-msg');
    if (msg) {
      msg.innerHTML = '<i class="fa-solid fa-circle-info"></i> Awaiting signature';
      msg.className = 'sig-status';
    }

    validation.hideError('sig-error');
  }

  /* ─── SAVE Pipeline ──────────────────────────────────────────── */

  /**
   * Main save handler — called when officer taps SAVE.
   * Executes the full pipeline atomically.
   */
  async function saveRecord() {
    /* Guard: signature must exist */
    if (!_pad || _pad.isEmpty()) {
      validation.showError('sig-error', 'sig-error-msg',
        'No signature captured. Please ask the delegate to sign before saving.');
      return;
    }

    validation.hideError('sig-error');

    /* Disable save button immediately to prevent double-tap */
    const saveBtn = document.getElementById('save-btn');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving…';
    }

    /* Gather state */
    const delegate  = app.getState('delegate');
    const nid       = app.getState('nationalId');
    const officer   = app.getState('officerName');
    const signatureB64 = _pad.toDataURL('image/png');

    if (!delegate || !nid || !officer) {
      _resetSaveBtn();
      validation.toast('Session state lost — please search the delegate again.', 'error');
      app.goTo('screen-search');
      return;
    }

    /* Build transaction ID */
    const transactionId = payment.generateTransactionID();
    const timestamp     = new Date().toISOString();

    /* Attendance record */
    const attendanceRecord = {
      transactionId,
      delegateId:    delegate.uniqueId     || '',
      phone:         delegate.mobileNumber || '',
      officer,
      timestamp,
      nationalId:    nid,
      paymentStatus: 'Pending',
      signatureUrl:  signatureB64,
    };

    /* Payment record */
    const paymentRecord = {
      transactionId,
      delegateId: delegate.uniqueId     || '',
      amount:     api.CONFIG.REIMBURSEMENT_AMOUNT,
      officer,
      timestamp,
      nationalId: nid,
    };

    app.showLoader('Saving attendance…');

    try {
      /* Step 1: Save attendance */
      const attResult = await api.saveAttendance(attendanceRecord);

      /* Server-side duplicate block */
      if (!attResult.success && attResult.error === 'DUPLICATE_NATIONAL_ID') {
        app.hideLoader();
        _resetSaveBtn();
        const d = attResult.data || {};
        validation.showError('sig-error', 'sig-error-msg',
          `BLOCKED: This National ID was already reimbursed by ${d.officer || 'another officer'} ` +
          `at ${validation.formatTimestamp(d.timestamp)} — TXN: ${d.transactionId || '—'}`);
        validation.toast('Duplicate National ID blocked by server!', 'error', 10000);
        return;
      }

      if (!attResult.success) throw new Error('Attendance: ' + attResult.error);

      /* Step 2: Save payment */
      app.showLoader('Recording reimbursement…');
      const payResult = await api.savePayment(paymentRecord);
      if (!payResult.success) throw new Error('Payment: ' + payResult.error);

      /* Step 3: Trigger dashboard refresh in background (fire-and-forget) */
      api.getDashboard().catch(() => { /* non-critical */ });

      app.hideLoader();

      /* Step 4: Navigate to success */
      _showSuccess({ transactionId, delegate, nid, officer, timestamp });

      /* Increment session counters */
      app.incrementStat('checkedIn');
      app.incrementStat('paid');

    } catch (err) {
      app.hideLoader();
      _resetSaveBtn();

      validation.showError('sig-error', 'sig-error-msg',
        'Save failed: ' + err.message + '. Please try again.');
      validation.toast('Save failed — ' + err.message, 'error', 8000);
    }
  }

  function _resetSaveBtn() {
    const saveBtn = document.getElementById('save-btn');
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> SAVE &amp; COMPLETE';
    }
  }

  /* ─── Success Screen ─────────────────────────────────────────── */

  /**
   * Populate and navigate to the success screen.
   * @param {Object} ctx
   */
  function _showSuccess({ transactionId, delegate, nid, officer, timestamp }) {
    validation.setText('suc-txn-id',  transactionId);
    validation.setText('suc-name',    delegate.fullName || '—');
    validation.setText('suc-nid',     nid);
    validation.setText('suc-amount',  validation.formatCurrency(api.CONFIG.REIMBURSEMENT_AMOUNT));
    validation.setText('suc-time',    validation.formatTimestamp(timestamp));
    validation.setText('suc-officer', officer);

    app.goTo('screen-success');
    validation.toast('Check-in complete! ✓', 'success', 5000);

    /* Clean up event listener */
    window.removeEventListener('resize', _onWindowResize);
    _canvasReady = false;
  }

  return {
    initPad,
    clearSignature,
    saveRecord,
  };

})();
