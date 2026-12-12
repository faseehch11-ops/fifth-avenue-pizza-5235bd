# Fifth Avenue Pizza

The website and direct online ordering experience for **Fifth Avenue Pizza** — an authentic New York-style, wood-fired pizzeria at 7676 Hillmont St #315, Houston, TX 77040. *New York Tradition • Artisan & Wood-Fired.*

## What's on the site

- **Sticky navigation** with a gold "Order Online" call to action and a cart button with live item count.
- **Hero** with custom wood-fired imagery, headline, Order Now / View Menu CTAs and trust badges.
- **Grand Opening banner** — clicking the `HTOWNNEWYORK` code copies it and applies it to the cart.
- **Filterable menu** across seven categories with sizes (10", 14", 18" NY XL), prices, dietary tags and "Add to Order".
- **The Fifth Avenue Difference** — dough, oven and ingredients story.
- **Customer reviews** from Houston locals.
- **Catering** quote request form (saved to the database).
- **Location & Hours** footer with a dark map, Get Directions, DoorDash / Uber Eats / Grubhub links and a direct-order button.
- **Slide-out cart drawer** with pickup/delivery toggle, estimated prep/delivery time, promo code (free Garlic Knots or 10" Cheese with any 18" specialty pie), totals with Houston sales tax, and checkout. Orders are repriced on the server and stored in Netlify Database.
- **SEO**: semantic HTML, meta tags, and `Restaurant` JSON-LD schema for Houston, TX 77040.

## Tech

TanStack Start (React 19) · Tailwind CSS 4 · Netlify Database (Postgres) with Drizzle ORM · Netlify Image CDN · Netlify hosting. Imagery was generated with Netlify AI Gateway.

## Run locally

```bash
pnpm install
netlify dev   # emulates Netlify Database and Image CDN locally
```

## Editing content

- Menu items, prices and tags: `src/lib/menu.ts`
- Promo code, tax rate, delivery fee and ETAs: `src/lib/pricing.ts`
- Hours, address and delivery partner links: `src/components/site/Location.tsx` and the schema in `src/routes/__root.tsx`

## Possible next steps

- Online card payment at checkout (e.g. Stripe) instead of pay-at-door/counter.
- A staff order dashboard to view and update incoming orders and catering requests.
- SMS order notifications.
