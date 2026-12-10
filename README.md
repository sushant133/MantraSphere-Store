# MantraSphere Mart

E-commerce platform for Nepal: customer storefront, Admin dashboard (`/admin`) and Super Admin dashboard (`/super-admin`), backed by MongoDB.

**Stack:** Next.js 16 (App Router, Server Actions), TypeScript, Tailwind CSS 4, shadcn/ui (Base UI), MongoDB + Mongoose, Zod, React Hook Form, Cloudinary, Nodemailer, pdf-lib, ExcelJS, Recharts, Vitest.

## Quick start

```bash
npm install
cp .env.example .env.local        # fill in MONGODB_URI, APP_URL, AUTH_SECRET, CRON_SECRET, SEED_SUPER_ADMIN_*
npm run seed -- --samples         # settings, categories, Nepal locations, CMS pages, Super Admin (+ sample products)
npm run dev                       # http://localhost:3000
```

Sign in as Super Admin at `/login` with the seed credentials, then **change the password** (use "Forgot password") and fill in **Settings → Company & tax** (PAN required to issue invoices).

| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Develop / build / serve |
| `npm test` | Unit tests (pricing engine, permissions) |
| `npm run typecheck` / `lint` | Static checks |
| `npm run seed [-- --samples]` | Idempotent seed |
| `npm run migrate:mart [-- --apply]` | Update a database created under the old "MantraSphere Store" name (previews unless `--apply`) |
| `npm run test:e2e` | Playwright end-to-end flows (needs a running, seeded server on :3100) |

### Local testing without Atlas
```bash
npx tsx scripts/dev-db.ts            # throwaway local MongoDB replica set (port 27027, data in .devdb/)
# put the printed MONGODB_URI in .env.local, plus APP_URL=http://localhost:3100 and SEED_SUPER_ADMIN_*
npm run seed -- --samples && npm run build && npx next start -p 3100
npm run test:e2e                     # register → COD checkout, admin RBAC, promotion approval
npx tsx --conditions=react-server scripts/verify-db.ts   # stock-ledger consistency + 20-buyer oversell test (TEST DB ONLY)
```

## Credentials you need to provide

| Service | Env vars | Without it |
|---|---|---|
| MongoDB Atlas | `MONGODB_URI` | App will not start |
| Secrets | `AUTH_SECRET` (≥32 chars), `CRON_SECRET` | Guest order links / cron fail |
| Cloudinary | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Uploads disabled; paste image URLs instead |
| SMTP | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Emails are skipped (logged), never faked |
| eSewa ePay v2 | `ESEWA_PRODUCT_CODE`, `ESEWA_SECRET_KEY`, `ESEWA_ENV` | eSewa hidden at checkout |
| Khalti KPG-2 | `KHALTI_SECRET_KEY`, `KHALTI_ENV` | Khalti hidden at checkout |
| Fonepay | `FONEPAY_MERCHANT_CODE`, `FONEPAY_SECRET_KEY`, `FONEPAY_ENV` | Fonepay hidden at checkout |

A gateway appears at checkout only when **both** its env credentials exist **and** it is enabled in Settings → Payment methods. Payments are marked paid only after server-to-server verification (eSewa status API, Khalti lookup, Fonepay verification). **Fonepay:** field order follows Fonepay's general merchant spec — confirm it against the integration document issued with your merchant account before going live.

## Architecture

```
src/
  app/(store)/        storefront + /account (customer)        — layout: header/footer
  app/[portal]/       /admin and /super-admin (same pages; portal validated, permissions enforced)
  app/api/            uploads, search, locations, payment callbacks, exports/imports, invoices, cron
  actions/            server actions (store, auth, admin/*)   — every admin action calls requirePermission()
  services/           business logic (catalog, cart, orders, promotions, analytics, reports, settings)
  models/             Mongoose schemas
  lib/                db, auth (sessions, guards), permissions, pricing engine, payments, audit, export
  components/         store/, dashboard/, shared/, ui/ (shadcn)
scripts/seed.ts       idempotent seed
tests/                Vitest unit tests
```

### Images
- Categories and products without an uploaded image show a bundled free photo for their category (`public/stock`, `src/lib/stock-images.ts`); product pages label it as illustrative. Uploading an image replaces it. Sources and licences: `PHOTO-CREDITS.md`.

### Security model
- One sign-in page (`/login`) for customers, admins and the Super Admin, by email or username. The account type decides the session and destination (`src/lib/auth/redirects.ts`): customers go to the page that asked them to sign in, or the homepage; staff go to the dashboard page they asked for, or the first module they can view. Old `/admin/login` and `/super-admin/login` links redirect there. All account types share the same error message and limit (5 failed attempts per account per 15 minutes).
- Separate HTTP-only, `SameSite=Lax`, `Secure` (prod) session cookies for customers (`ms_session`, 30 days) and staff (`ms_staff`, 12 h). Sessions are stored hashed in MongoDB (revocable; revoked on password change, deactivation, suspension).
- `src/proxy.ts` only redirects anonymous users; **real checks happen on the server** in every dashboard page (`dashPage()`), server action and route handler (`requirePermission(module, action)`).
- Accounts: exactly one Super Admin (full access) and one Admin. A unique database index (`one_admin_one_super_admin`) refuses a second of either.
- Permissions are `module:action` strings (`src/lib/permissions.ts`), switched on and off by the Super Admin under **Admin & Permissions**. Each marketing feature (festival offers, special sales, discount campaigns, flash sales, coupons, banners, analytics) has its own permissions; a promotion's `kind` decides which apply (`PROMOTION_MODULE`). Changes apply on the Admin's next request. Super Admin bypasses checks.
- The Admin account and its permissions can only be changed by the Super Admin (`requireSuperAdmin`); they cannot be granted. Only the Super Admin can change the promotion approval policy.
- bcrypt (cost 12) passwords; Mongo-backed rate limiting on login, registration, reset, checkout, coupons, uploads; no account enumeration on reset.
- Zod validation on all input; uploads validated by magic bytes and size; CMS content rendered as text (no HTML injection); spreadsheet formula-injection neutralised on export; same-origin checks on mutating route handlers (server actions have built-in origin checks).
- Audit log (append-only at the model layer) records logins/logouts, product/order/promotion/permission/settings/customer changes with before/after values and IP.

### Pricing & promotions
`src/lib/pricing.ts` is pure and unit-tested. Rules:
1. One product-level discount per item: active flash sale wins; otherwise the highest-priority percentage/fixed promotion (ties → lowest price).
2. One cart-level offer (cart %, BOGO or bundle) — the best one.
3. Coupons only combine with promotions when the store setting, the coupon and every applied promotion all allow it; never with flash sales.
4. Free delivery via promotion, coupon or zone/store threshold.
5. VAT only when VAT-registered and enabled (inclusive or exclusive pricing).

A campaign is publicly visible only when `approved` **and** published **and** `startsAt ≤ now < endsAt` (`liveFilter()` — single definition). Scheduling therefore needs no cron; the cron job (`vercel.json`, every 15 min) only sends start/expiry notifications, back-in-stock emails and abandoned-cart reminders (opted-in customers only). On Vercel Hobby, crons run at most daily — change the schedule accordingly.

Approval workflow: when "require approval" is on, anything an Admin submits is `pending` and hidden until the Super Admin (or another approver — never the creator) approves. Editing an approved campaign as an Admin sends it back to pending.

### Homepage hero
Managed in **Hero & Promo Banners**. Promotional banners (`position: hero`) and festival campaigns flagged for the homepage show while live; default banners (`hero_default`) show when nothing is live, and the built-in samples in `src/lib/hero.ts` (images in `public/hero`) show until default banners are created. The mode (automatic / both / default only), autoplay and interval need `banners:manage_settings`.

### Contact, social links and inquiries
Contact details, map, support hours and social links are edited under **Customer Support → Contact & Social Links** (`support:manage_settings`). Blank values are hidden from customers; with `DEMO_MODE=true` and no details saved, clearly labelled placeholders are shown instead. Contact form messages arrive in **Customer Inquiries** and are emailed to the admin notification addresses when SMTP is configured.

### Orders & stock
Checkout runs in a MongoDB transaction: conditional stock decrements (`stock >= qty`), flash-sale quantity decrements, coupon usage-limit increment and order creation succeed or fail together — no overselling. Cancellations/rejections/returns restore stock exactly once (`stockRestored` flag). Every stock change is written to the inventory ledger.

### Tax & invoices
Invoices are numbered per Nepali fiscal year (`INV-2025-26-00001`, fiscal year approximated from 16 July — swap in an exact BS calendar if your auditor requires). Labelled **TAX INVOICE** with VAT breakdown only when the business is VAT-registered; otherwise a plain invoice with PAN. Have your accountant confirm invoice format compliance with IRD rules.

## Deployment (Vercel)
1. Create a MongoDB Atlas cluster; allow Vercel's IPs (or 0.0.0.0/0 with a strong DB password).
2. Import the repo in Vercel, add all env vars (set `APP_URL` to the production URL; `*_ENV=production` for live gateways).
3. Deploy, then run `npm run seed` once against the production DB from your machine.
4. Register gateway callback URLs if your provider requires whitelisting: `${APP_URL}/api/payments/{esewa,khalti,fonepay}/callback`.

## Before launch checklist
- Replace sample products (`tag: sample`) with real catalogue & images; add your logo and 192/512 px PNG icons to `public/` and `src/app/manifest.ts`.
- Review CMS pages (Privacy, Terms, Returns) with a legal advisor.
- Verify municipality/ward data in Shipping → Locations (seeded for major cities only; customers can type any municipality).
- Test each payment gateway end-to-end in sandbox mode.
