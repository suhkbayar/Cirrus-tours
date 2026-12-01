# Context for every task

Executors: read this before starting any task. It describes how the repo is today and the conventions the plan
relies on. If the code disagrees with this file, stop and report it; do not guess.

## Product

Cirrus Tours is a Mongolian travel agency. Visitors are mostly foreign travellers, so the public site is in English
and prices are in US dollars.

- **`apps/web`**: the public site. It has a tour catalogue, tour detail pages, a gift page, a 3-step trip planner
  (`/plan`), a gear marketplace with a cart and checkout (`/marketplace`, `/marketplace/checkout`) and a rule-based
  chat page.
- **`apps/admin`**: the staff back office. Today it is a scaffold: a sidebar with Dashboard, Orders, Tours and Gear,
  and placeholder pages. The target design is the mock-up at `docs/site 2/admin.html` (a bundled page; open it in a
  browser). It shows a Dashboard (KPIs, new bookings, reviews to moderate, next departures), a Tours list and
  editor (EN/MN fields, photos, pricing, itinerary days, departures, live preview), a Bookings inbox (New /
  Contacted / Confirmed / Cancelled), Reviews moderation and Settings.

## Repo layout (Yarn 1 workspaces + Turborepo)

```
apps/web        @cirrus/web    Vite 7 + React 19 + react-router 7 + Tailwind 4, Vercel project "cirrus-tours"
apps/admin      @cirrus/admin  same stack, Vercel project "cirrus-tours-admin"
packages/db     @cirrus/db     Drizzle ORM + Neon HTTP driver; built to dist/ with tsc
packages/server @cirrus/server (T01) API router, errors, validation, Vite dev plugin
packages/email  @cirrus/email  (T06) transactional email
docs/planning   this plan
```

Data the web reads today is static TypeScript:

- `apps/web/src/travel.ts`: `photos`, `regions`, `seasons`, `lengths`, `tours` (6 tours with itineraries), `giftTours`,
  `stories`, `questions`.
- `apps/web/src/gear.ts`: `gear` (17 items, `priceCents`), `recommendGear`, `formatPrice`, `gearPhoto`.
- `apps/web/src/gear-cart.ts`: the cart, kept in `sessionStorage`.
- `apps/web/src/api/orders.ts`: `placeOrder` is a stub that fakes an order id.
- `apps/web/src/Planner.tsx`: builds a text "trip brief" the visitor can copy, download or open as a mailto draft.
  Nothing is sent to a server, and the planner collects no contact details.

`packages/db` today has `orders` and `order_items`, migration `drizzle/0000_init.sql` (applied to production), and
`createOrder`, `listOrders`, `getOrderByCode`, `setOrderStatus`.

## Infrastructure

- **Database:** Neon Postgres, region `aws-ap-southeast-1` (Singapore), connected through the Vercel integration.
  `DATABASE_URL` comes from the Neon integration (database `neon-lime-branch`). That integration is connected to
  both Vercel projects, for Preview and Production. Admin was connected on 2026-11-28, during H2.
- **Pre-launch mode.** There is a single database, and `packages/db/.env` points at it too. There are no real users
  yet. See decisions.md → Mode for what that allows, and for the launch switch.
- **Production URLs:**
  - web: `https://cirrus-tours.vercel.app`
  - admin: `https://cirrus-tours-admin.vercel.app` (the production domain is public, not behind Deployment
    Protection; `/api/admin/*` stays closed until T05)

  The orchestrator needs the web URL for gate H2.
- **Functions:** Vercel Functions, pinned to `sin1` in each app's `vercel.json`, next to the database.
- **Hosting plan:** Vercel Hobby for now. Hobby is non-commercial only, so the site must move to Pro before launch
  (gate H7). Do not rely on Pro-only features.

## API architecture (built in T01–T03)

- **One function per app.** Each app has a single Vercel Function at `api/index.ts`. `vercel.json` rewrites
  `/api/(.*)` to it, and a small router in `@cirrus/server` dispatches on method and path. Keeping one function
  per app avoids the per-deployment function limits and cold starts of many small functions.
- **Only `api/index.ts` lives under `api/`.** Vercel turns every file in `api/` into its own function, tests and
  helpers included. `api/index.ts` only re-exports the handlers from `server/app.ts`; the router, routes, auth,
  helpers and every API test live under `server/`. `server/vercel-entry.test.ts` fails if anything else lands in
  `api/`. (Fixed 2026-12-01: 18 extra files in `apps/admin/api/` made every phase 2 admin deployment fail.)
- **Web-standard handlers.** Handlers take a `Request` and return a `Response`. The entry exports `GET`, `POST`,
  `PUT`, `PATCH` and `DELETE`, all bound to the router.
- **Route modules.** Each feature adds a file under `server/routes/` and registers it in `server/routes/index.ts`.
  Merge conflicts in that registry are expected and trivial.
- **Path namespaces.** Public routes live under `/api/...` in `apps/web`. Admin routes live under `/api/admin/...`
  in `apps/admin`, and every one of them requires a session (T05).
- **Local dev.** `vite` serves `/api/*` through the `@cirrus/server` Vite plugin, which loads `api/index.ts` with
  `ssrLoadModule`. `yarn dev` therefore runs the frontend and the API on one port, with no Vercel CLI needed.
- **Builds.** Vercel builds with `turbo run build` (set in `vercel.json`). That makes `packages/*` build before the
  app. Each app must list the workspace packages it imports in its `package.json`, or turbo will not build them.
- **Business logic.** Queries and business rules live in `packages/db` (or a feature module in a package). Route
  files only parse input, call the logic, and shape the response.

## Conventions

### Tooling and process
- **Package manager: Yarn 1.22 only.** Never run `npm install`. Add dependencies with
  `yarn workspace <name> add <pkg>`, and keep versions aligned with the ones already in the repo.
- **TypeScript strict, ESM.** `packages/*` use `module: NodeNext`, so relative imports end in `.js`.

### Data and money
- **Money is integer US cents.** Name fields `…Cents`. Never use floats for money, and never trust a price, total
  or discount sent by the browser: the server recomputes from the database.
- **Dates.** Date-only values are `YYYY-MM-DD` strings in a Postgres `date`. Instants are `timestamptz`.
- **IDs and references.** Rows use `uuid` primary keys. The exceptions are catalogue rows that already have stable
  slugs (tour `slug`, gear `id`). Customer-facing references are `CT-XXXXXXXX` for orders and `BK-XXXXXXXX` for
  bookings, built from the existing `orderCode` alphabet.
- **Bilingual content.** Admin-edited text is stored as `…En` (required) and `…Mn` (nullable) column pairs. Public
  APIs return the English text only, under the plain field name.

### API contract
- **Validation.** Use zod schemas that live next to the route, and share the types with the frontend through the
  package that owns the feature.
- **Error shape.** Every API error is JSON `{ "error": { "code": "SNAKE_CASE", "message": "Readable sentence.",
  "fields"?: { "<field>": "message" } } }` with a fitting HTTP status. The `message` must be safe to show to a
  customer. Never put stack traces or SQL in a response.

### Security
- **Secrets are server-only.** Never prefix a secret with `VITE_`, since Vite ships `VITE_*` to the browser.
  Never log, print or commit `DATABASE_URL`, API keys or tokens. Pre-launch this is the production database.
- **PII.** Customer names, emails and phone numbers do not go into logs, URLs or analytics.

### UI
- **Web copy.** Match the existing tone in `apps/web/src` and reuse the classes in `apps/web/src/index.css`.
- **Admin UI.** Use Tailwind with the tokens in `apps/admin/src/index.css`, and follow `docs/site 2/admin.html`
  for layout and wording.
- **Accessibility.** Keep what the site already does: labelled controls, focus management on step changes,
  `aria-live` status text.

## Database workflow

1. Change the schema in `packages/db/src/schema/` (after T04).
2. Run `yarn workspace @cirrus/db db:generate --name <task-id>_<slug>`.
3. Commit the generated SQL and the `drizzle/meta` files. Do not hand-edit generated SQL; when a change needs
   custom SQL, generate an empty migration with `drizzle-kit generate --custom` and write it there.
4. Apply it with `yarn workspace @cirrus/db db:migrate`.
   - **Pre-launch (current):** this is the only database, so the executor applies its migration while working.
     The orchestrator re-runs `db:migrate` after the merge (H5), which is a no-op when nothing is pending.
   - **Launched:** executors apply migrations to the dev branch only. A human applies them to production (H5),
     and they must be backward compatible with the deployed code.
5. Never edit or delete a migration that has already been applied. Fix forward with a new migration.

## Testing

- **Framework.** Vitest, wired into turbo as the `test` task (T01). Each task adds tests for the logic it
  introduces: validation, pricing, status transitions, auth guards.
- **Database tests.** DB tests run against `DATABASE_URL_TEST` when it is set, and otherwise against
  `DATABASE_URL`, which is the case pre-launch. They skip with a visible message when neither is set.
- **Test data.** Tests never assume an empty database. They create rows with unique values (for example contact
  emails `e2e+<random>@example.com`) and delete exactly those rows afterwards.
- **Root checks.** `yarn build && yarn check-types && yarn lint && yarn test` must pass at the repo root before a
  task is done.

## Environment variables

| Name | Where | Set by | Used for |
|---|---|---|---|
| `DATABASE_URL` | both Vercel projects; `packages/db/.env`; `apps/*/.env.local` for `yarn dev` (same value pre-launch) | Vercel–Neon integration / human | Postgres connection (pooled host) |
| `DATABASE_URL_TEST` | local, CI (after launch) | human (H1) | separate Neon branch for Vitest; unset pre-launch |
| `AUTH_SECRET` and the D1 provider's variables | admin project | human (T05) | admin sessions |
| `RESEND_API_KEY`, `EMAIL_FROM` | both projects | human (H3) | transactional email |
| `BLOB_READ_WRITE_TOKEN` | admin project | Vercel Blob integration (H4) | photo uploads |
| `VITE_INQUIRY_EMAIL`, `VITE_WHATSAPP_NUMBER`, `VITE_MESSENGER_PAGE` | web project | existing | fallbacks after T07 moves these to site settings |
