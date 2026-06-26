/**
 * KIE Event Manager v1.0 — Google Apps Script Backend
 * Kenya Industrial Estates
 *
 * Deploy as: Web App
 *   Execute as: Me
 *   Who has access: Anyone
 *
 * Sheet names (exact, case-sensitive):
 *   Registration  — delegate master list
 *   Attendance    — check-in records
 *   Payment       — reimbursement records
 *   Dashboard     — auto-computed summary
 */

/* ═══════════════════════════════════════════════════════════
   CONFIGURATION — edit these before deploying
═══════════════════════════════════════════════════════════ */

const GS_CONFIG = {
  /** Paste the Google Spreadsheet ID from its URL */
  SPREADSHEET_ID: '16eBQp7h0mkHYDtulz9f1msL_uTxatr23T-ZJ4xtn-OA',

  /** Exact sheet (tab) names */
  SHEETS: {
    REGISTRATION: 'Registration',
    ATTENDANCE:   'Attendance',
    PAYMENT:      'Payment',
    DASHBOARD:    'Dashboard',
  },

  /** Reimbursement amount per delegate (KES) */
  REIMBURSEMENT_AMOUNT: 1000,

  /** Event name used in transaction IDs */
  EVENT_PREFIX: 'MSME',
};

/* ═══════════════════════════════════════════════════════════
   HTTP ENTRY POINTS
═══════════════════════════════════════════════════════════ */

/**
 * doGet — handles all read operations.
 * Query params: ?action=<name>&<params>
 */
function doGet(e) {
  try {
    const action = e.parameter.action;
    let result;

    switch (action) {
      case 'searchPhone':
        result = searchPhone(e.parameter.phone);
        break;

      case 'checkNationalID':
        result = checkNationalID(e.parameter.nationalId);
        break;

      case 'getDashboard':
        result = getDashboard();
        break;

      case 'debug':
        result = _debugInfo();
        break;

      default:
        result = { success: false, error: 'Unknown action: ' + action };
    }

    return _jsonResponse(result);

  } catch (err) {
    return _jsonResponse({ success: false, error: err.message });
  }
}

/**
 * doPost — handles all write operations.
 * Body: JSON string { action, record }
 */
function doPost(e) {
  try {
    const body   = JSON.parse(e.postData.contents);
    const action = body.action;
    let result;

    switch (action) {
      case 'saveAttendance':
        result = saveAttendance(body.record);
        break;

      case 'savePayment':
        result = savePayment(body.record);
        break;

      default:
        result = { success: false, error: 'Unknown action: ' + action };
    }

    return _jsonResponse(result);

  } catch (err) {
    return _jsonResponse({ success: false, error: err.message });
  }
}

/* ═══════════════════════════════════════════════════════════
   SEARCH
═══════════════════════════════════════════════════════════ */

/**
 * Search the Registration sheet by mobile number.
 * Accepts multiple formats: 0712…, +254712…, 254712…
 *
 * @param {string} phone
 * @returns {{ success:boolean, data:{ found:boolean, delegates:Array } }}
 */
function searchPhone(phone) {
  if (!phone) return { success: false, error: 'Phone number required.' };

  const normalised = _normalisePhone(phone);
  if (!normalised) return { success: false, error: 'Invalid phone number format.' };

  const sheet = _getSheet(GS_CONFIG.SHEETS.REGISTRATION);
  const data  = sheet.getDataRange().getValues();

  if (data.length < 2) {
    return { success: true, data: { found: false, delegates: [] } };
  }

  /* Map header row to column indices */
  const headers = _headersToMap(data[0]);

  const matches = [];

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const rawPhone = String(row[headers['Mobile Number']] || '').trim();

    if (_normalisePhone(rawPhone) === normalised) {
      matches.push({
        fullName:     String(row[headers['Full Name']]                   || '').trim(),
        mobileNumber: normalised,
        email:        String(row[headers['Email Address']]               || '').trim(),
        gender:       String(row[headers['Gender']]                      || '').trim(),
        county:       String(row[headers['County']]                      || '').trim(),
        businessName: String(row[headers['Business/Enterprise Name']]    || '').trim(),
        sector:       String(row[headers['Sector Category']]             || '').trim(),
        category:     String(row[headers['Enterprise Category']]         ||
                             row[headers['Sector Category']]             || '').trim(),
        uniqueId:     String(row[headers['_id']]                         || '').trim(),
        index:        String(row[headers['_index']]                      || '').trim(),
        rowIndex:     i + 1,
      });
    }
  }

  return {
    success: true,
    data: {
      found:     matches.length > 0,
      delegates: matches,
    },
  };
}

/* ═══════════════════════════════════════════════════════════
   NATIONAL ID CHECK
═══════════════════════════════════════════════════════════ */

/**
 * Check whether a National ID already exists in the Attendance sheet.
 *
 * @param {string} nationalId
 * @returns {{ success:boolean, data:{ duplicate:boolean, record?:Object } }}
 */
function checkNationalID(nationalId) {
  if (!nationalId) return { success: false, error: 'National ID required.' };

  const nid    = String(nationalId).trim();
  const sheet  = _getSheet(GS_CONFIG.SHEETS.ATTENDANCE);
  const data   = sheet.getDataRange().getValues();

  if (data.length < 2) {
    return { success: true, data: { duplicate: false } };
  }

  const headers = _headersToMap(data[0]);

  for (let i = 1; i < data.length; i++) {
    const row      = data[i];
    const rowNid   = String(row[headers['NationalID']] || '').trim();

    if (rowNid === nid) {
      return {
        success: true,
        data: {
          duplicate: true,
          record: {
            transactionId: String(row[headers['TransactionID']] || ''),
            delegateId:    String(row[headers['DelegateID']]    || ''),
            phone:         String(row[headers['Phone']]         || ''),
            officer:       String(row[headers['Officer']]       || ''),
            timestamp:     row[headers['Timestamp']] ? new Date(row[headers['Timestamp']]).toISOString() : '',
            nationalId:    rowNid,
            paymentStatus: String(row[headers['PaymentStatus']] || ''),
          },
        },
      };
    }
  }

  return { success: true, data: { duplicate: false } };
}

/* ═══════════════════════════════════════════════════════════
   SAVE ATTENDANCE
═══════════════════════════════════════════════════════════ */

/**
 * Append a new row to the Attendance sheet.
 * Also calls updateDashboard() to keep counts fresh.
 *
 * @param {Object} record
 * @returns {{ success:boolean, data:{ transactionId:string } }}
 */
function saveAttendance(record) {
  if (!record) return { success: false, error: 'No record provided.' };

  /* Generate a server-side transaction ID to override client ID */
  const transactionId = generateTransactionID();
  const timestamp     = new Date();

  const sheet = _getSheet(GS_CONFIG.SHEETS.ATTENDANCE);

  /* Columns: TransactionID | DelegateID | Phone | Officer | Timestamp | NationalID | PaymentStatus | SignatureURL */
  sheet.appendRow([
    transactionId,
    record.delegateId    || '',
    record.phone         || '',
    record.officer       || '',
    timestamp,
    record.nationalId    || '',
    'Pending',
    record.signatureUrl  || '',
  ]);

  /* Update dashboard counters */
  _updateDashboardCounts();

  return { success: true, data: { transactionId } };
}

/* ═══════════════════════════════════════════════════════════
   SAVE PAYMENT
═══════════════════════════════════════════════════════════ */

/**
 * Append a new row to the Payment sheet and mark attendance as Paid.
 *
 * @param {Object} record
 * @returns {{ success:boolean, data:{ transactionId:string } }}
 */
function savePayment(record) {
  if (!record) return { success: false, error: 'No record provided.' };

  const timestamp = new Date();

  /* 1. Append to Payment sheet */
  const paySheet = _getSheet(GS_CONFIG.SHEETS.PAYMENT);

  /* Columns: TransactionID | DelegateID | Amount | Officer | Timestamp | NationalID */
  paySheet.appendRow([
    record.transactionId || '',
    record.delegateId    || '',
    record.amount        || GS_CONFIG.REIMBURSEMENT_AMOUNT,
    record.officer       || '',
    timestamp,
    record.nationalId    || '',
  ]);

  /* 2. Update PaymentStatus in Attendance sheet to 'Paid' */
  _markAttendancePaid(record.transactionId || '');

  /* 3. Update dashboard */
  _updateDashboardCounts();

  return { success: true, data: { transactionId: record.transactionId } };
}

/* ═══════════════════════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════════════════════ */

/**
 * Compute and return live dashboard statistics.
 *
 * @returns {{ success:boolean, data:{ stats:Object, officers:Array } }}
 */
function getDashboard() {
  const stats    = _computeStats();
  const officers = _computeOfficerStats();

  /* Write summary to Dashboard sheet */
  _writeDashboardSheet(stats, officers);

  return { success: true, data: { stats, officers } };
}

/**
 * Compute aggregate statistics.
 * @returns {Object}
 */
function _computeStats() {
  const regSheet  = _getSheet(GS_CONFIG.SHEETS.REGISTRATION);
  const attSheet  = _getSheet(GS_CONFIG.SHEETS.ATTENDANCE);
  const paySheet  = _getSheet(GS_CONFIG.SHEETS.PAYMENT);

  const registered  = Math.max(0, regSheet.getLastRow() - 1);
  const checkedIn   = Math.max(0, attSheet.getLastRow() - 1);
  const payments    = Math.max(0, paySheet.getLastRow() - 1);
  const pending     = Math.max(0, registered - checkedIn);

  /* Count duplicate attempts — Attendance rows where NationalID appears more than once */
  let duplicates = 0;
  if (attSheet.getLastRow() > 1) {
    const attData   = attSheet.getDataRange().getValues();
    const attHdrs   = _headersToMap(attData[0]);
    const nidCounts = {};
    for (let i = 1; i < attData.length; i++) {
      const nid = String(attData[i][attHdrs['NationalID']] || '').trim();
      if (nid) nidCounts[nid] = (nidCounts[nid] || 0) + 1;
    }
    duplicates = Object.values(nidCounts).filter(c => c > 1).reduce((s, c) => s + (c - 1), 0);
  }

  return { registered, checkedIn, payments, pending, duplicates };
}

/**
 * Compute per-officer statistics.
 * @returns {Array<{name:string, checkedIn:number, paid:number}>}
 */
function _computeOfficerStats() {
  const attSheet = _getSheet(GS_CONFIG.SHEETS.ATTENDANCE);
  const paySheet = _getSheet(GS_CONFIG.SHEETS.PAYMENT);

  const officerMap = {};

  if (attSheet.getLastRow() > 1) {
    const data    = attSheet.getDataRange().getValues();
    const headers = _headersToMap(data[0]);
    for (let i = 1; i < data.length; i++) {
      const name = String(data[i][headers['Officer']] || 'Unknown').trim();
      if (!officerMap[name]) officerMap[name] = { name, checkedIn: 0, paid: 0 };
      officerMap[name].checkedIn++;
    }
  }

  if (paySheet.getLastRow() > 1) {
    const data    = paySheet.getDataRange().getValues();
    const headers = _headersToMap(data[0]);
    for (let i = 1; i < data.length; i++) {
      const name = String(data[i][headers['Officer']] || 'Unknown').trim();
      if (!officerMap[name]) officerMap[name] = { name, checkedIn: 0, paid: 0 };
      officerMap[name].paid++;
    }
  }

  return Object.values(officerMap);
}

/**
 * Write computed stats to the Dashboard sheet.
 * @param {Object} stats
 * @param {Array}  officers
 */
function _writeDashboardSheet(stats, officers) {
  const sheet = _getSheet(GS_CONFIG.SHEETS.DASHBOARD);
  sheet.clearContents();

  /* Summary header */
  sheet.getRange(1, 1, 1, 2).setValues([['Metric', 'Value']]);
  sheet.getRange(1, 1, 1, 2).setFontWeight('bold');

  const summaryRows = [
    ['Last Updated',        new Date().toLocaleString()],
    ['Registered',          stats.registered],
    ['Checked In',          stats.checkedIn],
    ['Payments Made',       stats.payments],
    ['Pending',             stats.pending],
    ['Duplicate Attempts',  stats.duplicates],
    ['Attendance %',        stats.registered > 0 ? Math.round((stats.checkedIn / stats.registered) * 100) + '%' : '0%'],
    ['Payment %',           stats.checkedIn  > 0 ? Math.round((stats.payments  / stats.checkedIn)  * 100) + '%' : '0%'],
  ];

  sheet.getRange(2, 1, summaryRows.length, 2).setValues(summaryRows);

  /* Officer leaderboard */
  if (officers.length > 0) {
    const startRow = summaryRows.length + 4;
    sheet.getRange(startRow, 1, 1, 3).setValues([['Officer', 'Checked In', 'Reimbursed']]);
    sheet.getRange(startRow, 1, 1, 3).setFontWeight('bold');
    const officerRows = officers.map(o => [o.name, o.checkedIn, o.paid]);
    sheet.getRange(startRow + 1, 1, officerRows.length, 3).setValues(officerRows);
  }
}

/* ═══════════════════════════════════════════════════════════
   TRANSACTION ID GENERATION
═══════════════════════════════════════════════════════════ */

/**
 * Generate a unique transaction ID: MSME-YYYYMMDD-NNNNN
 * The sequence is based on the current row count in the Attendance sheet.
 *
 * @returns {string}
 */
function generateTransactionID() {
  const today = Utilities.formatDate(
    new Date(),
    Session.getScriptTimeZone(),
    'yyyyMMdd'
  );

  const sheet = _getSheet(GS_CONFIG.SHEETS.ATTENDANCE);
  const seq   = String(Math.max(1, sheet.getLastRow())).padStart(5, '0');

  return `${GS_CONFIG.EVENT_PREFIX}-${today}-${seq}`;
}

/* ═══════════════════════════════════════════════════════════
   INTERNAL HELPERS
═══════════════════════════════════════════════════════════ */

/**
 * Get a sheet by name, creating it with headers if it does not exist.
 * @param {string} name
 * @returns {GoogleAppsScript.Spreadsheet.Sheet}
 */
function _getSheet(name) {
  const ss    = SpreadsheetApp.openById(GS_CONFIG.SPREADSHEET_ID);
  let   sheet = ss.getSheetByName(name);

  if (!sheet) {
    sheet = ss.insertSheet(name);
    _initSheetHeaders(sheet, name);
  }

  return sheet;
}

/**
 * Add header rows to a newly created sheet.
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet
 * @param {string} name
 */
function _initSheetHeaders(sheet, name) {
  const HEADERS = {
    [GS_CONFIG.SHEETS.ATTENDANCE]: [
      'TransactionID', 'DelegateID', 'Phone', 'Officer',
      'Timestamp', 'NationalID', 'PaymentStatus', 'SignatureURL',
    ],
    [GS_CONFIG.SHEETS.PAYMENT]: [
      'TransactionID', 'DelegateID', 'Amount',
      'Officer', 'Timestamp', 'NationalID',
    ],
    [GS_CONFIG.SHEETS.DASHBOARD]: [
      'Metric', 'Value',
    ],
  };

  const headers = HEADERS[name];
  if (headers) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.getRange(1, 1, 1, headers.length).setBackground('#003580');
    sheet.getRange(1, 1, 1, headers.length).setFontColor('#ffffff');
  }
}

/**
 * Convert a header array to a { "Column Name": columnIndex } map.
 * @param {Array} headerRow
 * @returns {Object}
 */
function _headersToMap(headerRow) {
  const map = {};
  headerRow.forEach((h, i) => { map[String(h).trim()] = i; });
  return map;
}

/**
 * Normalise a Kenyan phone number to 07XXXXXXXX format.
 * @param {string} phone
 * @returns {string|null}
 */
function _normalisePhone(phone) {
  if (!phone) return null;
  let n = String(phone).replace(/\s+/g, '').replace(/-/g, '');
  if (n.startsWith('+254')) n = '0' + n.slice(4);
  else if (n.startsWith('254')) n = '0' + n.slice(3);
  else if (n.length === 9 && !n.startsWith('0')) n = '0' + n;
  return /^0[17]\d{8}$/.test(n) ? n : null;
}

/**
 * Update PaymentStatus to 'Paid' in the Attendance sheet for a given Transaction ID.
 * @param {string} transactionId
 */
function _markAttendancePaid(transactionId) {
  if (!transactionId) return;

  const sheet   = _getSheet(GS_CONFIG.SHEETS.ATTENDANCE);
  const data    = sheet.getDataRange().getValues();
  const headers = _headersToMap(data[0]);
  const txnCol  = headers['TransactionID'];
  const payCol  = headers['PaymentStatus'];

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][txnCol]).trim() === transactionId) {
      sheet.getRange(i + 1, payCol + 1).setValue('Paid');
      break;
    }
  }
}

/**
 * Lightweight dashboard counter refresh (called after saves).
 * Full getDashboard() is called on explicit dashboard loads.
 */
function _updateDashboardCounts() {
  /* Fire-and-forget — errors here should not fail the main save */
  try {
    const stats    = _computeStats();
    const officers = _computeOfficerStats();
    _writeDashboardSheet(stats, officers);
  } catch (e) {
    Logger.log('Dashboard update error: ' + e.message);
  }
}

/**
 * Build a JSON ContentService response.
 * ContentService automatically sets Access-Control-Allow-Origin: *
 * when the web app is deployed as "Anyone, even anonymous".
 * @param {Object} obj
 * @returns {GoogleAppsScript.Content.TextOutput}
 */
function _jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * doOptions — handles CORS preflight OPTIONS requests.
 */
function doOptions(e) {
  return ContentService
    .createTextOutput('')
    .setMimeType(ContentService.MimeType.TEXT);
}

/**
 * _debugInfo — returns sheet names, row count, headers, and first phone cell.
 * Remove this function after debugging is complete.
 */
function _debugInfo() {
  try {
    const ss     = SpreadsheetApp.openById(GS_CONFIG.SPREADSHEET_ID);
    const sheets = ss.getSheets().map(s => s.getName());

    /* Try to read whichever sheet is first */
    const first  = ss.getSheets()[0];
    const rows   = first.getLastRow();
    const headers = rows > 0 ? first.getRange(1, 1, 1, first.getLastColumn()).getValues()[0] : [];
    const phone2  = rows > 1 ? String(first.getRange(2, 2).getValue()) : 'no data';

    return {
      success: true,
      data: {
        spreadsheetName: ss.getName(),
        allSheetNames:   sheets,
        firstSheetName:  first.getName(),
        totalRows:       rows,
        headers:         headers,
        cellB2_phone:    phone2,
      }
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}
