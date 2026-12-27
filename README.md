# Kalanjali Fashion Designer Management App (v5)

## What's New in v5
- **Trial Stage Removed (`Placed → Cutting → Stitching → Ready → Delivered`):** Streamlined 4-column Production Board and matching customer tracking timeline (`track.html`).
- **Photo-Verified Ready Approval Workflow:** When a tailor clicks `Ready →`, a popup requires attaching a finished outfit photo via **Camera** or **Device Files**. The order waits in the **Owner / Front Desk Approvals Inbox**; only after clicking **Accept Ready** does the order move to `Ready` and update the public customer tracking link to `Ready for Delivery`.
- **Hourly Wages + Employee Check-In / Check-Out Attendance:** Employees (like Cutting Masters) see a dedicated daily **Check-In / Check-Out** bar. Check-In and Check-Out requests notify the Owner for acceptance, automatically deduct the standard **1-hour lunch break** (e.g., 10 AM – 6 PM = 8h − 1h = 7 net hrs), and compute hourly wages automatically.
- **Clickable Employee Profiles & Monthly Reports:** Click any employee card in `Employees & Wages` to inspect daily attendance logs, net work hours, monthly wage totals, previous assigned orders, and print a monthly attendance/wage slip.
- **Stability Upgrades:** Persistent Offline Retry Queue (auto-retries failed writes when Wi-Fi returns), Pause-While-Editing Auto-Sync, and 1-Click Full JSON Backup download.
