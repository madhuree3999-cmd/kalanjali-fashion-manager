# Kalanjali Fashion Designer Management App (v4 — Bulletproof Sync & Clean Login)

## What's Fixed in v4
- **Eliminated `Failed to fetch` Errors:** Added Dual-Transport Cloud Sync (Fetch POST + automatic JSONP GET fallback) in both `js/api.js` and `backend/Code.gs` to bypass Microsoft Edge Tracking Prevention and browser CORS redirects.
- **Auto-Repairs Multi-Account Google URLs:** Automatically strips `/u/0/` or `/u/1/` from Google Apps Script URLs and ignores stale cached URLs from older versions.
- **Clean, Private Login Screen:** Removed all displayed PINs/passwords from the login screen and error messages while keeping all default PINs completely unchanged.
- **Login-Screen Connection Setup:** Click `⚙️ Connection Setup` right on the login card to paste/test your `/exec` URL or switch to instant Local Mode without needing DevTools.
