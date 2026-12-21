# Fifth Avenue Pizza

This project serves the restaurant website from Netlify and runs checkout, admin settings, and payment-slip uploads in Netlify Functions. Netlify Database stores the menu, orders, receipts, sessions, and email queue. A scheduled function sends payment-slip alerts through Resend.

## Deploy on Netlify

1. Extract the ZIP. Import the project folder as the base directory of a Netlify site through Git, or deploy it with the Netlify CLI. Netlify Drop only publishes static files.
2. Attach **Netlify Database** to the site so its Functions have access to `NETLIFY_DB_URL`. For an existing external PostgreSQL database, set the Functions-scoped `PIZZA_DATABASE_URL` instead. Use a database role that can create tables. The functions initialize tables with the prefix `pizza_` on first use.
3. Set `PIZZA_ADMIN_PASSWORD` in Netlify’s environment variables for **Functions**. Use a unique password of 12 to 200 characters. Use the published site at `/admin` to sign in. If you change the password in **Account**, the new password overrides this initial setting.
4. To send email alerts, set the Functions-scoped `PIZZA_RESEND_API_KEY` and deploy. In **Admin → Notifications**, enter your inbox, a sender address on a verified Resend domain, and the dashboard URL. Enable alerts and choose **Send Test Email**. Scheduled delivery runs on production deploys and checks the queue each minute.

The repository import reads `netlify.toml` automatically. For a CLI deployment from the extracted folder, use:

```sh
npm ci
npx netlify-cli login
npx netlify-cli link
npx netlify-cli deploy --prod --dir=public --functions=netlify/functions
```

Link the intended site and attach its database before publishing. The publish folder is `public`, and the functions live in `netlify/functions`. Use a new site for a separate launch if your current site is already serving customers.

## Deploy on Vercel

1. In Vercel, import this repository using the branch that contains `netlify-site/`. If the project is already imported, set its **Production Branch** to that branch.
2. Set **Root Directory** to `netlify-site`, **Framework Preset** to **Other**, and **Output Directory** to `public`. The included `vercel.json` routes the storefront, `/admin`, and the API through the correct Vercel handlers.
3. Connect a PostgreSQL database and set the production environment variable `PIZZA_DATABASE_URL` to its connection URL. A Vercel database integration that supplies `DATABASE_URL` or `POSTGRES_URL` also works. The database role needs permission to create the application's tables. Set `PIZZA_ADMIN_PASSWORD` to your initial admin password and redeploy.
4. For email alerts, set `PIZZA_RESEND_API_KEY` and `CRON_SECRET` and redeploy. Use a randomly generated secret of at least 16 characters for `CRON_SECRET`. Enable alerts from **Admin → Notifications**. Vercel processes queued mail after a receipt upload or test request, with a daily scheduled retry.

Visit the assigned production URL and open `/menu.json` to check the database connection. Open `/admin` to sign in.

## Check the new site

Open `/menu.json` on the deployed site. A working database connection returns the live catalog as JSON. If the endpoint returns HTTP 503, confirm that Netlify Database is attached to this project. If the database URL is unavailable to Functions, set `PIZZA_DATABASE_URL` in the new site's environment as a Functions-scoped secret for the Production context, then redeploy. The storefront shows the bundled menu and pauses online ordering while the live catalog is unavailable.

## Order flow

Customers place an order, pay through the configured hosted P Pay link, and return to upload a JPG, PNG, or PDF up to 4 MB. Staff open the slip in **Admin → Orders**, confirm the payment through the provider, and mark the order verified. Email alerts contain an order reference and can link to the dashboard. The files are available only to signed-in staff.

## Add Chime or another manual payment option

In **Admin → Payments**, edit the disabled **Chime** entry or select **Add Chime**. For another service, choose **Add Payment Method → Manual transfer or QR code**. Add a public receiving handle, a payment link, or a customer-facing JPG or PNG up to 1 MB. Add transfer instructions if needed, then enable the method and save. Use a shareable QR code or screenshot with private banking details removed. Customers see the payment instructions when they select the method and again on the receipt after saving their order. Staff confirm the transfer in the payment provider before updating the order.

This package starts with the default catalog and an empty database. It does not contain orders, receipts, passwords, or API keys from another environment.

## Test locally

```sh
npm ci
npm test
```

The integration test exercises the API against embedded PostgreSQL and uses a simulated email provider. For a browser preview with the Netlify CLI, set the variables above for a development database and run `npx netlify-cli dev`.
