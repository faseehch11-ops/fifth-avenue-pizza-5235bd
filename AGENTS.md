# AGENTS.md

Fifth Avenue Pizza — single-page luxury restaurant site with direct online ordering, built on TanStack Start and deployed to Netlify.

## Architecture

- `src/routes/index.tsx` — the only page. Composes all sections inside `CartProvider`.
- `src/routes/__root.tsx` — HTML shell, SEO meta tags, Google Fonts (Playfair Display + Plus Jakarta Sans), and the `Restaurant` JSON-LD schema. Keep address/hours here in sync with `Location.tsx`.
- `src/components/site/` — page sections (`Header`, `Hero`, `PromoBanner`, `MenuSection`, `Difference`, `Reviews`, `Catering`, `Location`) plus `CartDrawer` (cart → checkout → confirmation) and `MobileOrderBar`.
- `src/lib/menu.ts` — the menu catalog (single source of truth, prices in cents).
- `src/lib/pricing.ts` — promo code, tax, delivery fee, ETA and `priceOrder()`; shared by client and server so totals always match.
- `src/lib/cart.tsx` — cart context, persisted to `localStorage` (restored in `useEffect` to avoid hydration mismatches).
- `src/lib/orders.functions.ts` — server functions `placeOrder` and `submitCateringInquiry`, validated with zod. `placeOrder` reprices from the catalog and never trusts client prices.
- `db/schema.ts` / `db/index.ts` — Drizzle schema (`orders`, `catering_inquiries`) on Netlify Database. Migrations live in `netlify/database/migrations/`; after any schema change run `npx drizzle-kit generate --name <verb_description>`. Drizzle packages must come from the `@beta` dist-tag.
- `public/img/` — AI-generated photography. Always reference it through `cdn()`/`srcSet()` in `src/components/site/img.ts` (Netlify Image CDN), never the raw files.

## Conventions

- Dark-only theme. Brand colors are CSS variables in `src/styles.css` exposed as `gold`, `gold-deep`, `crimson` Tailwind colors; headings use `font-display`.
- Mobile-first: test layouts at ~375px; the cart drawer is full-width on phones and a sticky order bar appears when the cart has items.
- Promo rule: `HTOWNNEWYORK` + any 18" pie from Signature or Wood-Fired Classics → one free Garlic Knots (6 pc) or 10" Cheese, added as a $0 line.
- Payment is collected at the door/counter; there is no payment processor yet.
