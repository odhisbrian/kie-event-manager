/**
 * dashboard.js — KIE Event Manager v1.0
 * Live dashboard: KPI cards, Chart.js charts, officer leaderboard.
 */

const dashboard = (() => {

  /** @type {Chart|null} */
  let _checkInChart = null;
  /** @type {Chart|null} */
  let _officerChart = null;

  /** Timestamp of last successful refresh */
  let _lastRefresh = null;

  /* ─── Refresh ────────────────────────────────────────────────── */

  /**
   * Fetch fresh stats from the server and update all dashboard elements.
   * Called when the dashboard screen is shown and when the refresh button is tapped.
   */
  async function refresh() {
    const refreshBtn = document.getElementById('dash-refresh-btn');
    if (refreshBtn) {
      refreshBtn.querySelector('i').classList.add('fa-spin');
    }

    try {
      const result = await api.getDashboard();

      if (!result.success) {
        /* Suppress the toast if this is simply an unconfigured URL */
        if (!result.error.includes('not configured')) {
          validation.toast('Dashboard refresh failed: ' + result.error, 'warning');
        }
        _useFallback();
        return;
      }

      const { stats, officers } = result.data;
      _updateKPIs(stats);
      _renderCheckInChart(stats);
      _renderOfficerChart(officers);
      _renderOfficerTable(officers);

      _lastRefresh = new Date();
      validation.setText('dash-updated-time',
        _lastRefresh.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }));

    } catch (err) {
      validation.toast('Dashboard error: ' + err.message, 'error');
      _useFallback();
    } finally {
      if (refreshBtn) {
        refreshBtn.querySelector('i').classList.remove('fa-spin');
      }
    }
  }

  /* ─── KPI Cards ──────────────────────────────────────────────── */

  /**
   * @param {Object} stats  { registered, checkedIn, payments, pending, duplicates }
   */
  function _updateKPIs(stats) {
    const s = stats || {};
    const reg     = Number(s.registered  || 0);
    const checked = Number(s.checkedIn   || 0);
    const paid    = Number(s.payments    || 0);
    const pending = Number(s.pending     || 0);
    const dupes   = Number(s.duplicates  || 0);
    const attPct  = reg > 0 ? Math.round((checked / reg) * 100) : 0;

    validation.setText('kpi-registered',     reg);
    validation.setText('kpi-checked-in',     checked);
    validation.setText('kpi-payments',       paid);
    validation.setText('kpi-pending',        pending);
    validation.setText('kpi-duplicates',     dupes);
    validation.setText('kpi-attendance-pct', attPct + '%');

    /* Also update the mini strip on search screen */
    validation.setText('stat-checked-in', checked);
    validation.setText('stat-paid',       paid);
    validation.setText('stat-duplicates', dupes);

    document.getElementById('search-stats')?.classList.remove('hidden');
  }

  /* ─── Check-in Progress Chart ────────────────────────────────── */

  /**
   * Render or update the doughnut chart showing check-in progress.
   * @param {Object} stats
   */
  function _renderCheckInChart(stats) {
    const s       = stats || {};
    const checked = Number(s.checkedIn || 0);
    const pending = Number(s.pending   || 0);
    const ctx     = document.getElementById('chart-checkin');
    if (!ctx) return;

    const data = {
      labels: ['Checked In', 'Pending'],
      datasets: [{
        data:             [checked, pending],
        backgroundColor:  ['#22a84f', '#d1d5db'],
        borderColor:      ['#1a7a3c', '#9ca3af'],
        borderWidth:      2,
        hoverOffset:      6,
      }],
    };

    const opts = {
      responsive:          true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { padding: 16, font: { family: 'Inter', size: 12 } },
        },
        tooltip: {
          callbacks: {
            label: ctx => {
              const total = checked + pending;
              const pct = total > 0 ? Math.round((ctx.raw / total) * 100) : 0;
              return ` ${ctx.label}: ${ctx.raw} (${pct}%)`;
            },
          },
        },
      },
      cutout: '65%',
    };

    if (_checkInChart) {
      _checkInChart.data = data;
      _checkInChart.update();
    } else {
      _checkInChart = new Chart(ctx, { type: 'doughnut', data, options: opts });
    }
  }

  /* ─── Officer Performance Chart ──────────────────────────────── */

  /**
   * Render or update the bar chart showing check-ins per officer.
   * @param {Array} officers  [{ name, checkedIn, paid }]
   */
  function _renderOfficerChart(officers) {
    const list = Array.isArray(officers) ? officers : [];
    const ctx  = document.getElementById('chart-officers');
    if (!ctx) return;

    const labels   = list.map(o => o.name || 'Unknown');
    const checkins = list.map(o => Number(o.checkedIn || 0));
    const payments = list.map(o => Number(o.paid      || 0));

    const data = {
      labels,
      datasets: [
        {
          label:           'Checked In',
          data:            checkins,
          backgroundColor: 'rgba(0,53,128,0.75)',
          borderColor:     'rgba(0,53,128,1)',
          borderWidth:     1,
          borderRadius:    4,
        },
        {
          label:           'Reimbursed',
          data:            payments,
          backgroundColor: 'rgba(34,168,79,0.75)',
          borderColor:     'rgba(26,122,60,1)',
          borderWidth:     1,
          borderRadius:    4,
        },
      ],
    };

    const opts = {
      responsive:          true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          ticks: { stepSize: 1, font: { family: 'Inter', size: 11 } },
          grid: { color: '#f0f4f8' },
        },
        x: {
          ticks: { font: { family: 'Inter', size: 11 } },
          grid: { display: false },
        },
      },
      plugins: {
        legend: {
          position: 'top',
          labels: { padding: 12, font: { family: 'Inter', size: 12 } },
        },
      },
    };

    if (_officerChart) {
      _officerChart.data = data;
      _officerChart.update();
    } else {
      _officerChart = new Chart(ctx, { type: 'bar', data, options: opts });
    }
  }

  /* ─── Officer Table ──────────────────────────────────────────── */

  /**
   * Populate the officer leaderboard table.
   * @param {Array} officers
   */
  function _renderOfficerTable(officers) {
    const tbody = document.getElementById('officer-table-body');
    if (!tbody) return;

    const list = Array.isArray(officers) ? officers : [];

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="empty-row">No activity yet.</td></tr>';
      return;
    }

    /* Sort by check-ins descending */
    const sorted = [...list].sort((a, b) => (b.checkedIn || 0) - (a.checkedIn || 0));

    tbody.innerHTML = sorted.map((o, i) => `
      <tr>
        <td><strong>${i + 1}</strong></td>
        <td>${validation.escapeHtml(o.name || '—')}</td>
        <td><strong>${o.checkedIn || 0}</strong></td>
        <td><strong>${o.paid      || 0}</strong></td>
      </tr>
    `).join('');
  }

  /* ─── Fallback (offline / error) ────────────────────────────── */

  /**
   * Use locally tracked session stats when the server is unavailable.
   */
  function _useFallback() {
    const fallback = {
      registered: 0,
      checkedIn:  app.getState('sessionCheckedIn') || 0,
      payments:   app.getState('sessionPaid')      || 0,
      pending:    0,
      duplicates: app.getState('duplicateCount')   || 0,
    };
    _updateKPIs(fallback);
    validation.setText('dash-updated-time', 'Offline — session data only');
  }

  return {
    refresh,
  };

})();
