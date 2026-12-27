# Kalanjali Fashion Designer Management App

Free, multi-device boutique order, measurement, tailor workflow, and WhatsApp billing web app hosted on **GitHub Pages** and backed by **Google Sheets + Google Drive**.

## Features Included
- **Role-Based PIN Login:** Owner (`1234`), Front Desk (`2222`), and Tailor (`3333`) views.
- **Owner Dashboard:** KPI cards, delay-risk alerts (< 48h urgent orders), live search, stage filters, and 1-tap WhatsApp actions.
- **3-Second Quick Order Intake:** Instant repeat-customer phone lookup, garment templates (Saree Blouse, Kurti, Salwar, Lehenga, Dress), Voice Note dictation, style tags, browser-compressed Google Drive photo uploads, and auto-calculated balance.
- **Edit Customer & Order Details:** Visual measurement edit diff highlights, historical measurement comparison, trial alteration checklist, payment ledger, and printable Tailor Job Slips.
- **Live Production Board:** Kanban board with 1-tap stage advancement and English / Telugu / Hindi tailor language toggle.

## Quick Launch Steps
1. Create a Google Sheet named `Kalanjali_DB`.
2. Go to **Extensions → Apps Script**, paste `backend/Code.gs`, save, run `setupDatabase()`, and **Deploy → New deployment → Web app** (`Execute as: Me`, `Who has access: Anyone`).
3. Copy your Web App URL and paste it into `js/config.js` (`APPS_SCRIPT_URL`) — or connect directly inside the live app by clicking the top-right sync pill.
4. Upload all files inside this folder to a GitHub repository and enable **Settings → Pages → Branch: main (/root)**.
