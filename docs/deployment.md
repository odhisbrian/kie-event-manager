# KIE Event Manager v1.0 — Deployment Guide

Kenya Industrial Estates | World MSME Day 2026

---

## Prerequisites

- Google account with access to the event Google Spreadsheet
- GitHub account
- Modern Android phone for testing (Chrome recommended)

---

## PART 1 — Google Sheets Configuration

### Step 1.1 — Open the Spreadsheet

Open your existing Google Spreadsheet at
`https://docs.google.com/spreadsheets/d/YOUR_SPREADSHEET_ID`

Copy the Spreadsheet ID from the URL (the long string between `/d/` and `/edit`).

### Step 1.2 — Verify Registration Sheet Columns

Confirm the **Registration** sheet has exactly these column headers in row 1:

```
Full Name | Mobile Number | Email Address | Gender | County |
Business or Enterprise Name | Sector Category | Enterprise Category |
Unique ID | Index
```

Column names are case-sensitive. The Apps Script uses these exact names.

### Step 1.3 — Create Additional Sheets

The system will auto-create **Attendance**, **Payment**, and **Dashboard** sheets
on the first API call. Alternatively, create them manually:

1. Click **+** at the bottom of Google Sheets
2. Rename each tab: `Attendance`, `Payment`, `Dashboard`

The Apps Script will add the correct headers on first use.

---

## PART 2 — Google Apps Script Deployment

### Step 2.1 — Open Apps Script

1. In your Google Spreadsheet, go to **Extensions → Apps Script**
2. Delete any existing code in `Code.gs`

### Step 2.2 — Paste the Backend Code

1. Open `appscript/Code.gs` from this repository
2. Copy the entire content
3. Paste it into the Apps Script editor (replacing all existing content)

### Step 2.3 — Configure the Spreadsheet ID

In `Code.gs`, find this line and replace with your actual Spreadsheet ID:

```javascript
SPREADSHEET_ID: 'YOUR_SPREADSHEET_ID_HERE',
```

Example:
```javascript
SPREADSHEET_ID: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms',
```

### Step 2.4 — Configure appsscript.json (Manifest)

1. In the Apps Script editor, click **Project Settings** (gear icon)
2. Check **"Show 'appsscript.json' manifest file in editor"**
3. Click on `appsscript.json` in the file list
4. Replace its content with the content of `appscript/appsscript.json`:

```json
{
  "timeZone": "Africa/Nairobi",
  "dependencies": {},
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "webapp": {
    "access": "ANYONE_ANONYMOUS",
    "executeAs": "USER_DEPLOYING"
  }
}
```

### Step 2.5 — Deploy as Web App

1. Click **Deploy → New deployment**
2. Click the **gear icon** next to "Select type" → choose **Web app**
3. Fill in:
   - **Description:** `KIE Event Manager v1.0`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
4. Click **Deploy**
5. Click **Authorize access** → sign in with your Google account
6. Grant all requested permissions
7. **Copy the Web App URL** — it looks like:
   `https://script.google.com/macros/s/AKfycb.../exec`

> **IMPORTANT:** Save this URL. You will need it in the next step.

### Step 2.6 — Test the Web App

Open this URL in your browser to verify it works:

```
https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec?action=getDashboard
```

You should see a JSON response:
```json
{"success":true,"data":{"stats":{...},"officers":[]}}
```

---

## PART 3 — Frontend Configuration

### Step 3.1 — Set the Apps Script URL

Open `js/api.js` and replace the placeholder:

```javascript
GAS_URL: 'YOUR_GOOGLE_APPS_SCRIPT_URL_HERE',
```

With your actual Web App URL:

```javascript
GAS_URL: 'https://script.google.com/macros/s/AKfycb.../exec',
```

### Step 3.2 — Configure Officers & Password

In `js/api.js`, update the `OFFICERS` object with your actual officer names and passwords:

```javascript
OFFICERS: {
  'john kamau':    'kie@2026',
  'jane wanjiku':  'kie@2026',
  'peter otieno':  'kie@2026',
},
DEFAULT_PASSWORD: 'kie@2026',
```

> Officer names are matched case-insensitively. Officers type their name
> exactly as listed here when logging in.

### Step 3.3 — Update Event Details

In `js/api.js`:

```javascript
EVENT_NAME:           'World MSME Day 2026',
REIMBURSEMENT_AMOUNT: 1000,   // KES — set the actual reimbursement amount
```

### Step 3.4 — Add the KIE Logo

1. Save the official KIE logo as `assets/logo.png`
2. Recommended size: 200×200px, PNG with transparent background
3. If no logo is available, the app will gracefully hide the image element

---

## PART 4 — GitHub Pages Deployment

### Step 4.1 — Create GitHub Repository

1. Go to [github.com](https://github.com) → **New repository**
2. Name: `kie-event-manager`
3. Visibility: **Private** (recommended for security)
4. Click **Create repository**

### Step 4.2 — Push Code

```bash
cd kie-event-manager
git init
git add .
git commit -m "feat: KIE Event Manager v1.0 — initial release"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/kie-event-manager.git
git push -u origin main
```

### Step 4.3 — Enable GitHub Pages

1. Go to your repository on GitHub
2. Click **Settings → Pages**
3. Under **Source**, select:
   - Branch: `main`
   - Folder: `/ (root)`
4. Click **Save**
5. Wait 1–2 minutes, then your URL will appear:
   `https://YOUR_USERNAME.github.io/kie-event-manager/`

### Step 4.4 — Test GitHub Pages URL

Open the URL on an Android phone using Chrome.
You should see the KIE Event Manager login screen.

---

## PART 5 — Permissions

### Google Sheets Permissions

The Google account used to deploy the Apps Script must have **Editor** access
to the Google Spreadsheet.

To grant access: In Google Sheets → Share → Add the service account email.

### Apps Script Permissions Required

When you first deploy and authorize, grant:
- Google Sheets (read and write)
- Connect to external services (if needed in future)

---

## PART 6 — Testing Checklist

### Pre-Event Testing (day before)

- [ ] Login with a test officer name and password
- [ ] Search a known delegate by phone number
- [ ] Confirm delegate details are correct
- [ ] Enter a test National ID
- [ ] Verify no duplicate is flagged on first use
- [ ] Sign the signature pad
- [ ] Tap SAVE — verify success screen appears
- [ ] Check Google Sheets: Attendance row created
- [ ] Check Google Sheets: Payment row created
- [ ] Check Google Sheets: Dashboard updated
- [ ] Search same phone again and confirm it shows
- [ ] Re-enter the same National ID — verify DUPLICATE WARNING appears
- [ ] Confirm Save button is disabled on duplicate
- [ ] Test on Android phone (Chrome)
- [ ] Test in landscape orientation
- [ ] Test with poor internet (Flight Mode → WiFi) — verify warning appears
- [ ] Test Dashboard loads and shows correct counts
- [ ] Officer Performance table shows officer's name

### On-Event Testing (first hour)

- [ ] 2–3 officers log in simultaneously from different phones
- [ ] Each officer processes a delegate
- [ ] Dashboard reflects all three check-ins
- [ ] Logout and login again — session restored

---

## PART 7 — Updating the Apps Script

When you need to update Code.gs after the initial deployment:

1. Open Apps Script editor
2. Make changes
3. Click **Deploy → Manage deployments**
4. Click the **pencil (edit)** icon on your deployment
5. Under **Version**, select **"New version"**
6. Click **Deploy**

> Always create a new version — do not overwrite the existing deployment,
> as the URL changes if you do.

---

## PART 8 — Troubleshooting

| Problem | Solution |
|---------|----------|
| "No delegate found" even though they are registered | Check phone number format in Registration sheet — must be `07XXXXXXXX` |
| JSON parse error on search | Re-deploy the Apps Script as a new version |
| CORS error in browser console | Ensure Apps Script is deployed with "Anyone" access |
| Signature not saving | Ensure signature is not empty; check internet connection |
| Dashboard shows zeros | The Attendance/Payment sheets may need headers — run first check-in |
| Officers can't log in | Verify name matches exactly (case-insensitive) and password in `api.js` |
| App loads blank on phone | Check GitHub Pages is enabled; wait 2 min after enabling |

---

## PART 9 — Event Day Protocol

1. **Morning setup:** One officer opens the Dashboard and confirms counters are at 0
2. **Officer phones:** Each officer opens the GitHub Pages URL in Chrome and logs in
3. **Processing order:** Search → Confirm → National ID → Signature → SAVE
4. **Duplicates:** If blocked, the officer notes the Transaction ID and reports to supervisor
5. **End of event:** Export sheets to Excel/PDF for records

---

## Support

Contact the KIE ICT Department for technical support.

System built by: KIE Development Team
Version: 1.0.0
Date: June 2026
