# KIE Event Manager v1.0

**Kenya Industrial Estates — World MSME Day Delegate Validation System**

A production-ready, mobile-first web application for validating delegates,
recording attendance, preventing duplicate reimbursements, and generating
live event reports — built with vanilla HTML/CSS/JavaScript and Google Apps Script.

---

## Quick Start

1. Clone or download this repository
2. Configure `js/api.js` → set `GAS_URL` and `OFFICERS`
3. Configure `appscript/Code.gs` → set `SPREADSHEET_ID`
4. Deploy `Code.gs` as a Google Apps Script Web App
5. Push to GitHub Pages
6. Open the URL and sign in

Full step-by-step instructions: [docs/deployment.md](docs/deployment.md)

---

## Project Structure

```
kie-event-manager/
├── index.html                 # Single-page app shell (all screens)
├── README.md
│
├── css/
│   ├── style.css              # Main styles, design system
│   └── mobile.css             # Responsive / mobile overrides
│
├── js/
│   ├── app.js                 # Root controller — routing, auth, state
│   ├── api.js                 # API layer — GAS calls, config, credentials
│   ├── search.js              # Phone search & delegate selection
│   ├── validation.js          # Input validation & UI helpers
│   ├── nationalid.js          # NID entry, duplicate detection
│   ├── signature.js           # SignaturePad + save pipeline
│   ├── payment.js             # Transaction ID, payment utilities
│   └── dashboard.js           # Live stats, Chart.js charts
│
├── assets/
│   └── logo.png               # KIE logo (replace with official logo)
│
├── libs/
│   └── signature_pad.min.js   # Optional local copy of SignaturePad
│
├── appscript/
│   ├── Code.gs                # Google Apps Script backend
│   └── appsscript.json        # GAS manifest
│
└── docs/
    └── deployment.md          # Full deployment & configuration guide
```

---

## Application Flow

```
Login (Officer Name + Password)
        ↓
Search by Phone Number
        ↓
GAS queries Registration sheet
        ↓
Delegate Found → Display Name, Business, County, Sector, Category
        ↓
Officer confirms identity → YES
        ↓
Enter National ID
        ↓
GAS checks Attendance sheet for duplicate NID
        ↓
  DUPLICATE → Red warning, save blocked
  UNIQUE    → Signature pad enabled
        ↓
Delegate signs
        ↓
Officer taps SAVE — automatic pipeline:
  1. Save Attendance record (with signature)
  2. Save Payment record
  3. Update Dashboard sheet
  4. Generate Transaction ID
  5. Show Success screen
```

---

## Technology Stack

| Layer       | Technology                  |
|-------------|-----------------------------|
| Frontend    | HTML5, CSS3, Vanilla JS     |
| Backend     | Google Apps Script          |
| Database    | Google Sheets               |
| Hosting     | GitHub Pages                |
| Signatures  | SignaturePad.js v4           |
| Charts      | Chart.js v4                 |
| Icons       | Font Awesome 6              |

---

## Google Sheets Structure

### Registration (existing — read only)

| Column | Description |
|--------|-------------|
| Full Name | Delegate full name |
| Mobile Number | Registered phone |
| Email Address | Email |
| Gender | Male / Female |
| County | Kenyan county |
| Business or Enterprise Name | Enterprise name |
| Sector Category | Sector |
| Enterprise Category | Micro / Small / Medium |
| Unique ID | System-generated delegate ID |
| Index | Row index |

### Attendance (auto-created)

| Column | Description |
|--------|-------------|
| TransactionID | MSME-YYYYMMDD-NNNNN |
| DelegateID | Delegate Unique ID |
| Phone | Mobile number |
| Officer | Officer who processed |
| Timestamp | Check-in time |
| NationalID | National ID number |
| PaymentStatus | Pending / Paid |
| SignatureURL | Base64 PNG signature |

### Payment (auto-created)

| Column | Description |
|--------|-------------|
| TransactionID | Matching transaction |
| DelegateID | Delegate Unique ID |
| Amount | KES amount |
| Officer | Officer |
| Timestamp | Payment time |
| NationalID | National ID |

### Dashboard (auto-computed)

Auto-populated after every check-in. Do not edit manually.

---

## Configuration Reference

### `js/api.js` — CONFIG object

```javascript
GAS_URL:               'https://script.google.com/macros/s/YOUR_ID/exec'
REIMBURSEMENT_AMOUNT:  1000          // KES
EVENT_NAME:            'World MSME Day 2026'
OFFICERS: {
  'officer name':      'password',   // add one entry per officer
}
DEFAULT_PASSWORD:      'kie@2026'    // fallback for any officer
```

### `appscript/Code.gs` — GS_CONFIG object

```javascript
SPREADSHEET_ID:        'YOUR_SPREADSHEET_ID'
REIMBURSEMENT_AMOUNT:  1000
EVENT_PREFIX:          'MSME'
```

---

## Security Notes

- Passwords are stored in plain text in `api.js`. For production with sensitive data,
  move authentication to a server-side session with the GAS backend.
- Signatures are stored as Base64 in Google Sheets. For high-volume events,
  move signatures to Google Drive (see Roadmap).
- All records include officer name, timestamp, and transaction ID for full audit trail.

---

## Roadmap

The codebase is modular and designed for easy extension:

| Feature | Location to Add |
|---------|----------------|
| QR Code check-in | `js/` → new `qrcode.js` module |
| Barcode scanning | `js/` → new `barcode.js` module |
| M-Pesa reimbursement | `js/payment.js` → `initiateMpesaReimbursement()` |
| SMS notifications | `js/payment.js` → `sendSmsConfirmation()` |
| Email confirmations | `appscript/Code.gs` → `sendEmailConfirmation()` |
| Badge printing | `js/` → new `badge.js` module |
| Multi-event support | `js/api.js` → add `EVENT_ID` param |
| Admin portal | New `admin.html` + GAS admin routes |
| Export to Excel/PDF | `appscript/Code.gs` → export functions |

---

## License

Kenya Industrial Estates — Internal Use Only.
Not for public distribution without authorisation.

---

## Support

Report issues to the KIE ICT Department or the system developer.
