# Fifth Avenue Pizza

The restaurant site and its administration dashboard run on Python 3 and SQLite.

```sh
python3 server.py admin-password
python3 server.py serve --host 127.0.0.1 --port 3000
```

The storefront is at `http://localhost:3000/` and the dashboard is at `http://localhost:3000/admin`. When hosting, use HTTPS and set `PIZZA_ORDER_DB` to a private, persistent path. The default is `data/orders.sqlite3`. Use the same database path for the server and any administration commands.

## Dashboard

- **Orders** shows customer and fulfillment details, payment usernames, totals, and uploaded payment slips. For new orders, customers return to their receipt after paying and upload a JPG, PNG, or PDF up to 5 MB. Staff review the slip in the dashboard and verify the payment in their provider account before advancing the order. Slips stay in the private orders database. The customer's receipt can refresh to show the latest status.
- **Menu** adds, edits, hides, or removes items and manages categories, sizes, prices, and dietary tags. Menu photos can be selected from the site's existing photo library.
- **Payments** manages hosted checkout links, display names, available payment options, and optional username fields. Customers choose from enabled methods. Orders saved before a payment edit keep their original payment details.
- **Ordering & Offers** controls online order availability, pickup and delivery, the delivery ZIP and fee, estimated times, sales tax, and the promo banner. The offer gives one free item with a 14″ or 18″ NY XL specialty pizza.
- **Store Details** manages address, contact phone, the Sun–Thu and Fri–Sat hours, delivery-platform links, and whether sample testimonials are shown.
- **Notifications** sends an email when a customer uploads a payment slip. The email includes the order number and an optional link to the order. The slip and customer details stay in the dashboard.
- **Account** changes the admin password and revokes other dashboard sessions.

The dashboard saves changes in SQLite. Existing storefront tabs need a reload to see published changes. Payment processing takes place on each provider's hosted page, and staff verify payment before fulfillment. The hours display and the online ordering switch are separate controls.

To reset an admin password, run `python3 server.py admin-password` again. The private preview's initial password file lives in `data/` and can be deleted after the password is changed. Keep database backups and any credentials outside `public/`.

## Email alerts

1. Verify a sender domain in [Resend](https://resend.com/) and create a sending API key.
2. Open **Admin → Notifications**. Enter the admin inbox, a sender address on your verified domain, the Resend key, and optionally the HTTPS dashboard URL.
3. Enable payment slip alerts, save, then use **Send Test Email** and **Refresh Status** to check delivery. **Accepted by Resend** means the provider accepted the request.

The dashboard stores the provider key in a private file beside the orders database. You can instead bind the key to `PIZZA_RESEND_API_KEY` in the server environment. Uploads save the slip and queue an alert together. The worker sends alerts in the background and retries temporary delivery failures. Identical file retries reuse the saved slip.

## Order commands

```sh
python3 server.py orders --status pending_payment
python3 server.py verify-payment FAP-ORDER-REFERENCE
```
