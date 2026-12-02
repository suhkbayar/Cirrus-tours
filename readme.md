# Cirrus Tours

Cirrus Tours is a Mongolian travel agency. This repo holds its public site (English, prices in US dollars), the staff
back office, and the shared code behind both.

- The public site has a tour catalogue, tour pages, a trip planner, a gear marketplace with checkout, and reviews.
  Orders and bookings are requests: staff confirm them by email. There is no online payment yet.
- The admin app is where staff manage tours, gear, orders, bookings, reviews, settings and staff accounts.

## Workspaces

Yarn 1 workspaces with Turborepo.

| Path | Package | What it is |
|---|---|---|
| `apps/web` | `@cirrus/web` | Public site. Vite + React 19 + react-router 7 + Tailwind 4. Vercel project `cirrus-tours`. |
| `apps/admin` | `@cirrus/admin` | Staff back office. Same stack, with Better Auth sign-in. Vercel project `cirrus-tours-admin`. |
| `packages/db` | `@cirrus/db` | Drizzle ORM schema, migrations, queries and the seed, on Neon Postgres. Built to `dist/` with `tsc`. |
| `packages/server` | `@cirrus/server` | API router, error shape, validation, rate limiting and the Vite dev plugin. |
| `packages/email` | `@cirrus/email` | Transactional email through Resend, and the HTML layout. |
| `e2e` | `@cirrus/e2e` | Playwright smoke tests. Not part of `yarn test`. See [`e2e/README.md`](e2e/README.md). |

Each app has one Vercel Function, `api/index.ts`. The router and routes live in `server/`.

## Prerequisites

- Node 22 or newer (`engines` in `package.json`).
- Yarn 1.22. **Never run `npm install`**: it would create a second lockfile and change versions.
- A Neon Postgres connection string (the pooled host, the one with `-pooler` in it). Ask the project owner for it.

## Setup

1. **Install.**

   ```
   yarn
   ```

2. **Create the env files.** Copy each example and fill in the values. The real files are git-ignored.

   | Copy | To | Needs |
   |---|---|---|
   | `apps/web/.env.example` | `apps/web/.env.local` | `DATABASE_URL` |
   | `apps/admin/.env.example` | `apps/admin/.env.local` | `DATABASE_URL`, `BETTER_AUTH_SECRET` (32+ characters, for example `openssl rand -base64 32`), `BETTER_AUTH_URL` (`http://localhost:5174`) |
   | `packages/db/.env.example` | `packages/db/.env` | `DATABASE_URL` (used by migrations, the seed, `create-owner` and DB tests) |

   Pre-launch, all three use the same database. Never put a secret behind a `VITE_` prefix: Vite ships those to the
   browser. Optional variables (email, uploads, rate limiting) are in the
   [environment variables table](docs/runbook.md#environment-variables-reference) of the runbook. Without them the
   app still runs: email is only logged, uploads answer 503, and rate-limit keys are unsalted.

3. **Build the packages once.** `yarn dev` runs the apps against the built `dist/` of `@cirrus/db`,
   `@cirrus/email` and `@cirrus/server`, so a fresh clone needs this first.

   ```
   yarn build
   ```

4. **Start everything.**

   ```
   yarn dev
   ```

   Web runs on <http://localhost:5173> and admin on <http://localhost:5174>. The API is served by the same Vite
   server as the frontend, so no Vercel CLI is needed. `yarn dev` also keeps `tsc --watch` running for
   `@cirrus/db`, `@cirrus/email` and `@cirrus/server`, so changes in a package rebuild its `dist/` automatically.

### The database

Pre-launch there is a single Neon database. It is already migrated and seeded, so you do not need to run
`db:migrate` or `db:seed` on a fresh clone. Run `db:migrate` only when you add a migration. The workflow, seeding and
the pre-launch vs launched rules are in the [runbook](docs/runbook.md#database).

### A local owner account

To sign in to the admin app you need an owner account in that database:

```
yarn workspace @cirrus/admin create-owner --email you@example.com --name "Your Name"
```

The script prints a temporary password once. It is not stored anywhere else. Change it after signing in.

## Commands

Run from the repo root.

| Command | What it does |
|---|---|
| `yarn dev` | Web (5173) and admin (5174) with the API, and `tsc --watch` for the three packages. |
| `yarn build` | Builds the packages, then both apps (type-checks first). |
| `yarn check-types` | `tsc --noEmit` in every workspace, including the e2e specs. |
| `yarn lint` | ESLint in both apps. |
| `yarn test` | Vitest in every package and app. DB tests use `DATABASE_URL` and skip with a message when no URL is set. |
| `yarn e2e` | Playwright smoke tests in Chromium. Needs a browser and extra setup: see [`e2e/README.md`](e2e/README.md). |

Before pushing, run `yarn build && yarn check-types && yarn lint && yarn test`. Pushing to `main` deploys production.

## Docs

- [`docs/runbook.md`](docs/runbook.md): deploying, database, rollback, accounts, settings, email, backups, health,
  secrets, launch checklist and the environment variable reference.
- [`docs/planning/README.md`](docs/planning/README.md): how the work is planned and run.
- [`docs/planning/context.md`](docs/planning/context.md): repo layout, architecture and conventions.
- [`docs/planning/decisions.md`](docs/planning/decisions.md): decisions, human gates and the pre-launch mode.
