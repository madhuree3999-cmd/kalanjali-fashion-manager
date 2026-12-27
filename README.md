# Kalanjali Fashion Designer Management App (v2)

Fast, modern, zero-cost boutique management app hosted on **GitHub Pages** and backed by **Google Sheets + Google Drive**.

## What's New in v2
- **Shareable Customer Tracking Link (`track.html`):** Every order generates a live tracking URL (`track.html?order=KAL-1001`) included in WhatsApp bills and QR codes.
- **Exact Juvee Measurement Fields:** Height, Full Shoulder, Back/Front Neck Height, Bust Point Center, Upper & Center Chest, Waist, Sleeve Length/Round, Arm Round, Shoulder Finishing, Armhole, Cloth Normal/Model, Measurement Reference, plus `Calculate Arm Round` and `Past Measurements` loader.
- **Custom Delivery Dates & Capacity Warnings:** Choose any custom due date & time, optional express charge, and see shop load warnings per date.
- **Customizable Fixed-Rate Products & Add-ons:** Manage Categories, fixed-rate Products (e.g. `4 Dot Blouse — ₹600`), and fixed-rate Add-ons (`Pico`, `Fall`, `Cotton Lining`, etc.) directly inside the order screen or the `Products & Add-ons` tab.
- **Fixed Delivered & Payment Settlement Flow:** Marking an order `Delivered` pops up an instant Bill Settlement modal (`Collect Full Balance`, `Partial Payment`, or `Deliver on Credit`), and every unpaid order—even after delivery—keeps a 1-click `₹ Pay` button.
- **Zero-Latency Syncing:** Instant optimistic UI updates (`0 ms`), Stale-While-Revalidate local cache, single-row batch writes in Google Sheets, and Apps Script `CacheService`.
- **Fresh Modern Teal & White Workspace Theme:** Crisp, high-visibility layout with sticky right-side billing summary and 1-click practical row actions (`Next Stage →`, `₹ Pay`, `🔗 Track`, `🖨️ Slip`, `💬 WhatsApp`).
