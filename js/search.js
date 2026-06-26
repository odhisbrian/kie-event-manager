/**
 * search.js — KIE Event Manager v1.0
 * Handles phone-number search and delegate selection logic.
 */

const search = (() => {

  /** Holds results when multiple delegates match one phone number */
  let _multipleResults = [];

  /* ─── Main Search ────────────────────────────────────────────── */

  /**
   * Called when the officer taps the Search button.
   * Validates input, calls API, and routes to the appropriate next step.
   */
  async function performSearch() {
    const raw   = document.getElementById('phone-input').value.trim();
    const phone = validation.normalisePhone(raw);

    /* Validate */
    if (!phone) {
      validation.showError('search-error', 'search-error-msg',
        'Please enter a valid Kenyan mobile number (e.g. 0712 345 678).');
      return;
    }

    validation.hideError('search-error');
    app.showLoader('Searching for delegate…');

    try {
      const result = await api.searchPhone(phone);

      if (!result.success) {
        app.hideLoader();
        validation.showError('search-error', 'search-error-msg',
          result.error || 'Connection failed. Check internet and try again.');
        validation.toast('Search failed — ' + result.error, 'error');
        return;
      }

      const { found, delegates } = result.data;

      if (!found || !delegates || delegates.length === 0) {
        app.hideLoader();
        validation.showError('search-error', 'search-error-msg',
          'No delegate found with this number. Verify the number and try again.');
        validation.toast('Delegate not found', 'warning');
        return;
      }

      if (delegates.length === 1) {
        /* Single match — go straight to confirmation */
        _selectDelegate(delegates[0]);
      } else {
        /* Multiple matches — show picker */
        app.hideLoader();
        _showMultiplePicker(delegates, phone);
      }

    } catch (err) {
      app.hideLoader();
      validation.showError('search-error', 'search-error-msg',
        'Unexpected error: ' + err.message);
    }
  }

  /* ─── Delegate Selection ─────────────────────────────────────── */

  /**
   * Populate delegate details screen and navigate to it.
   * @param {Object} delegate  Row from Registration sheet
   */
  function _selectDelegate(delegate) {
    /* Store in app state */
    app.setState('delegate', delegate);

    /* Populate UI */
    validation.setText('delegate-name',     delegate.fullName     || '—');
    validation.setText('delegate-phone',    delegate.mobileNumber || '—');
    validation.setText('delegate-business', delegate.businessName || '—');
    validation.setText('delegate-county',   delegate.county       || '—');
    validation.setText('delegate-sector',   delegate.sector       || '—');
    validation.setText('delegate-category', delegate.category     || '—');
    validation.setText('delegate-uid',      delegate.uniqueId     || '—');

    /* Gender-appropriate icon */
    const icon = document.getElementById('delegate-avatar-icon');
    if (icon) {
      icon.className = 'fa-solid ' +
        (String(delegate.gender || '').toLowerCase() === 'female'
          ? 'fa-user-tie'
          : 'fa-user');
    }

    app.hideLoader();
    app.goTo('screen-delegate');
    validation.toast('Delegate found — please confirm identity', 'success');
  }

  /**
   * Show a modal picker when multiple delegates share a phone number.
   * @param {Array}  delegates
   * @param {string} phone
   */
  function _showMultiplePicker(delegates, phone) {
    _multipleResults = delegates;

    /* Build picker HTML */
    const items = delegates.map((d, i) => `
      <div class="picker-item" onclick="search.selectFromPicker(${i})" role="button" tabindex="0">
        <div class="picker-item-avatar">
          <i class="fa-solid fa-user"></i>
        </div>
        <div class="picker-item-info">
          <strong>${validation.escapeHtml(d.fullName || '—')}</strong>
          <span>${validation.escapeHtml(d.businessName || '—')}</span>
          <span class="picker-uid">${validation.escapeHtml(d.uniqueId || '')}</span>
        </div>
        <i class="fa-solid fa-chevron-right picker-arrow"></i>
      </div>
    `).join('');

    const modal = _createModal(
      'Multiple Delegates Found',
      `<p class="picker-hint">Phone <strong>${phone}</strong> matched ${delegates.length} delegates.
       Select the correct person:</p>
       <div class="picker-list">${items}</div>`,
      null
    );

    document.body.appendChild(modal);

    /* Inject minimal picker styles if not already present */
    if (!document.getElementById('picker-styles')) {
      const style = document.createElement('style');
      style.id = 'picker-styles';
      style.textContent = `
        .picker-hint  { margin-bottom:12px; color:#5a6a7e; font-size:.9rem; }
        .picker-list  { display:flex; flex-direction:column; gap:8px; }
        .picker-item  {
          display:flex; align-items:center; gap:12px;
          padding:14px 16px; border-radius:10px; cursor:pointer;
          border:2px solid #dce3ed; background:#f0f4f8;
          transition:border-color .15s;
        }
        .picker-item:hover { border-color:#0055cc; background:#eff6ff; }
        .picker-item-avatar {
          width:40px; height:40px; border-radius:50%;
          background:#003580; color:white;
          display:flex; align-items:center; justify-content:center;
          flex-shrink:0;
        }
        .picker-item-info { flex:1; display:flex; flex-direction:column; gap:2px; }
        .picker-item-info strong { font-size:.95rem; color:#1a202c; }
        .picker-item-info span   { font-size:.78rem; color:#5a6a7e; }
        .picker-uid { font-size:.7rem !important; color:#8899aa !important; }
        .picker-arrow { color:#8899aa; }
      `;
      document.head.appendChild(style);
    }
  }

  /**
   * Called from picker modal when an officer taps a delegate.
   * @param {number} index
   */
  function selectFromPicker(index) {
    const delegate = _multipleResults[index];
    if (!delegate) return;

    /* Remove modal */
    const modal = document.getElementById('app-modal');
    if (modal) modal.remove();

    app.showLoader('Loading delegate…');
    _selectDelegate(delegate);
  }

  /* ─── Modal Utility ──────────────────────────────────────────── */

  /**
   * Create and return a simple modal element.
   * @param {string}      title
   * @param {string}      bodyHtml
   * @param {string|null} footerHtml
   * @returns {HTMLElement}
   */
  function _createModal(title, bodyHtml, footerHtml) {
    const overlay = document.createElement('div');
    overlay.id = 'app-modal';
    overlay.style.cssText = `
      position:fixed; inset:0; background:rgba(0,0,0,.55);
      display:flex; align-items:center; justify-content:center;
      z-index:9998; padding:16px;
      backdrop-filter:blur(2px);
    `;

    overlay.innerHTML = `
      <div style="background:white; border-radius:16px; padding:24px;
                  width:100%; max-width:480px; max-height:80vh;
                  overflow-y:auto; box-shadow:0 20px 60px rgba(0,0,0,.2);">
        <div style="display:flex; align-items:center; justify-content:space-between;
                    margin-bottom:16px; border-bottom:1px solid #dce3ed; padding-bottom:12px;">
          <h3 style="font-size:1.1rem; font-weight:700; color:#1a202c;">${title}</h3>
          <button onclick="document.getElementById('app-modal').remove()"
                  style="background:none; border:none; cursor:pointer;
                         font-size:1.4rem; color:#8899aa; padding:4px;">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div>${bodyHtml}</div>
        ${footerHtml ? '<div style="margin-top:16px;">' + footerHtml + '</div>' : ''}
      </div>
    `;

    return overlay;
  }

  /* ─── Input Handling ─────────────────────────────────────────── */

  /**
   * Attach keyboard listener for Enter key on the phone input.
   * Called once from app.init().
   */
  function initInputListeners() {
    const input = document.getElementById('phone-input');
    if (!input) return;

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') performSearch();
    });

    /* Auto-format as officer types */
    input.addEventListener('input', () => {
      validation.hideError('search-error');
      /* Remove non-digit characters */
      input.value = input.value.replace(/[^\d+]/g, '');
    });
  }

  return {
    performSearch,
    selectFromPicker,
    initInputListeners,
  };

})();
