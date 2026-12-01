# Backend plan: web + admin

The executable plan for giving `apps/web` and `apps/admin` a real backend on Neon Postgres and Vercel Functions.
It is written for an **agent orchestrator** that dispatches the tasks in `tasks/` to executor agents, merges their
work, and stops at the human gates.

**Current mode: pre-launch.** There are no real users yet. Agents work directly against the single
Neon database, and merges go straight to production. See [decisions.md](decisions.md) → Mode.

Read in this order:

1. [context.md](context.md) — architecture, repo layout, conventions every task must follow.
2. [decisions.md](decisions.md) — open decisions (`D*`) and human gates (`H*`). Some tasks are blocked on them.
3. The task file you are dispatching, in [tasks/](tasks/).

## Orchestrator protocol

1. **Pick work.** A task is ready when every id in its `depends_on` is `done`, every gate in its `gates` is
   resolved in [decisions.md](decisions.md), and no running task holds the same `locks` entry.
2. **Lock.** `db-schema` is the only hard lock: tasks holding it add a Drizzle migration, and two of them in
   flight at once produce clashing migration numbers. Run them one at a time, each merged before the next starts.
   Other overlaps (route registries, admin nav) are one-line merge conflicts; resolve them on merge.
3. **No branches.** Work directly on `main` (project owner, 2026-12-01). Pull the latest `main` before a task
   starts, and do not cut task or feature branches.
4. **Choose the executor.** `executor` in each task is a suggestion. Confirm it with the `codex-delegate` skill:
   mechanical, well-specified, multi-file work goes to Codex; auth, money, schema and anything logic-heavy stays
   with Claude.
5. **Brief the executor.** Hand it the task file plus [context.md](context.md). The task file is the contract;
   the executor must not widen scope. Anything out of scope goes into the task's report as a follow-up.
6. **Verify before merge.** Run the task's `Verify` block yourself. A task is `done` only when every acceptance
   criterion is checked and `yarn build`, `yarn check-types`, `yarn lint` and `yarn test` pass from the repo root.
7. **Merge and roll out.**
   - Commit to `main` and push. Pushing deploys to production, so the step 6 checks must pass first.
   - If the task added a migration, run `yarn workspace @cirrus/db db:migrate` right after the merge (H5).
   - After T11, run the seed (H6).
   - Record both in the status table.
   - The project is in **pre-launch mode** (decisions.md → Mode), so this needs no human. At the launch switch it
     becomes a human gate again.
8. **Update the status table below** in the same commit as the task: `todo` → `in-progress` → `review` → `done`, or
   `blocked: <reason>`.

Stop and ask the human when: a gate is unresolved, a task's spec contradicts the code you find, a task would need
a new third-party service or paid plan not listed in decisions.md, or verification fails twice for the same reason.

## Running with the Agent Orchestrator (`artificial-agent-v1`)

The plan runs in **phases**, each one pipeline in `artificial-agent-v1/pipelines/cirrus-p<N>.yaml`. That
orchestrator never commits, branches, merges, migrates, seeds or deploys. Protocol steps 3, 7 and 8 above, and
every human gate, are therefore done by the human between phases. The human commits the run's result to `main`.

- `plan_dir` is `docs/planning`. Session ids are the task ids, and each session writes `handoff-<id>.md` here
  (for example `handoff-t01.md`, first line `STATUS: DONE|BLOCKED`). Autonomous choices go to
  `AUTONOMOUS-DECISIONS.md` in this folder.
- A session is one Claude task plus an optional Codex task that runs after it (`codex_task`, limited to the
  task file's `## File allowlist`). Task files carry `## Ownership` (Claude) or `## File allowlist` (Codex),
  `## Verification` (the gate commands, one per line, no pipes) and `## Out of scope`.
- Agents cannot write `.env*` files or run `drizzle-kit`, migrate or seed scripts.
  - From phase 2 on, a schema session lists `orchestrator_steps` in its pipeline: `db:generate --name <id>_<slug>`,
    `db:migrate` and, for T10, `db:seed`.
  - The orchestrator runs these steps itself, against the single pre-launch database, before every verify pass.
  - Pre-launch, this covers H5 and H6. Agents still never write `packages/db/drizzle/**`.

| Phase | Pipeline | Sessions | Then, by the human |
|---|---|---|---|
| 1 | `cirrus-p1` | T01 → T02 + T03 (Codex) → T04 → T06 | **done**: run 39, merged in PR #2. H2 resolved 2026-11-28 |
| 2 | `cirrus-p2` | T10 + T11 (Codex) → T05 → T12 → T07 | **done**: merged in PR #4, migrations 0001–0003 applied, `db:seed --expect-noop` clean (2026-12-01). `BETTER_AUTH_*` set, H2 path checks and H8 done 2026-12-01 |
| 3 | `cirrus-all` | T20+T13 → T40+T22 → T30 → T21+T14 → T50+T41 → T42+T52 → T32+T31 → T43+T51 → T23+T33 → T44+T60 → T70 → T71 → T72 | one run for everything left (owner, 2026-12-01). After the run: commit to `main`, then the human checks listed in the pipeline header (screenshots, H4 upload, `RATE_LIMIT_SALT`, `yarn e2e`, fresh clone) |

Before `orchestrator run pipelines/cirrus-p1.yaml`, the working tree must hold the committed planning files and
`apps/web/.env.example` and `apps/admin/.env.example`. Agents cannot create those two files.

## Task index

`Wave` is a suggested schedule that respects dependencies and the `db-schema` lock. Tasks in one wave can run in
parallel. Recompute from `depends_on` if anything slips.

| Id | Task | Depends on | Gates | Lock | Exec | Wave | Status |
|---|---|---|---|---|---|---|---|
| [T01](tasks/T01-server-kit.md) | `packages/server`: router, errors, validation, Vite dev plugin, Vitest | — | — | — | claude | 1 | done (PR #2) |
| [T02](tasks/T02-web-api-entry.md) | Web API entry, Vercel config, `/api/health` | T01 | — | — | claude | 2 | done (PR #2) |
| [T03](tasks/T03-admin-api-entry.md) | Admin API entry, Vercel config, `/api/health` | T01 | — | — | codex | 2 | done (PR #2) |
| [T06](tasks/T06-email-infra.md) | `packages/email`: Resend wrapper with dev fallback | T01 | D2 | — | claude | 2 | done (PR #2) |
| [T04](tasks/T04-db-structure-and-tests.md) | Split schema into modules, DB test harness | T01 | — | db-schema | claude | 3 | done (PR #2) |
| [T10](tasks/T10-catalog-schema.md) | Catalog schema: tours, days, photos, departures, gear | T04 | D5 | db-schema | claude | 4 | done (PR #4) |
| [T05](tasks/T05-admin-auth.md) | Admin authentication and roles | T03, T04 | D1, H2 | db-schema | claude | 5 | done (PR #4) |
| [T11](tasks/T11-catalog-seed.md) | Seed catalog from `travel.ts` / `gear.ts` | T10 | — | — | codex | 5 | done (PR #4) |
| [T12](tasks/T12-public-catalog-api.md) | Public catalog API with CDN caching | T02, T10 | H2 | — | claude | 5 | done (PR #4) |
| [T07](tasks/T07-site-settings.md) | Site settings: table, APIs, admin page, web wiring | T02, T05 | — | db-schema | claude | 6 | done (PR #4) |
| [T13](tasks/T13-web-catalog-from-api.md) | Web reads tours and gear from the API | T11, T12 | — | — | codex | 6 | todo (cirrus-all) |
| [T20](tasks/T20-orders-api.md) | `POST /api/orders` with server-side pricing | T02, T11 | — | — | claude | 6 | todo (cirrus-all) |
| [T22](tasks/T22-admin-orders.md) | Admin orders: list, detail, status | T05 | — | — | codex | 6 | todo (cirrus-all) |
| [T40](tasks/T40-admin-tours-api.md) | Admin tours API: CRUD, days, departures | T05, T10 | — | — | claude | 6 | todo (cirrus-all) |
| [T30](tasks/T30-bookings-backend.md) | Bookings schema and `POST /api/bookings` | T02, T10 | — | db-schema | claude | 7 | todo (cirrus-all) |
| [T14](tasks/T14-web-tour-pricing.md) | Web shows tour prices and departures | T13 | — | — | codex | 7 | todo (cirrus-all) |
| [T21](tasks/T21-web-checkout.md) | Web checkout calls the orders API | T13, T20 | — | — | codex | 7 | todo (cirrus-all) |
| [T41](tasks/T41-admin-tours-list.md) | Admin tours list page | T40 | — | — | codex | 7 | todo (cirrus-all) |
| [T50](tasks/T50-reviews-backend.md) | Reviews schema and public API | T02, T10 | — | db-schema | claude | 8 | todo (cirrus-all) |
| [T23](tasks/T23-order-emails.md) | Order confirmation and staff emails | T06, T07, T20 | H3 | — | codex | 8 | todo (cirrus-all) |
| [T31](tasks/T31-planner-booking.md) | Trip planner sends a booking request | T13, T30 | — | — | codex | 8 | todo (cirrus-all) |
| [T32](tasks/T32-admin-bookings.md) | Admin bookings inbox | T05, T30 | — | — | codex | 8 | todo (cirrus-all) |
| [T42](tasks/T42-admin-tour-editor.md) | Admin tour editor | T41 | — | — | codex | 8 | todo (cirrus-all) |
| [T33](tasks/T33-booking-emails.md) | Booking acknowledgement and staff emails | T06, T07, T30 | H3 | — | codex | 9 | todo (cirrus-all) |
| [T43](tasks/T43-photo-uploads.md) | Photo uploads to Vercel Blob | T42 | D3, H4 | — | claude | 9 | todo (cirrus-all) |
| [T51](tasks/T51-web-reviews.md) | Web review form and approved reviews | T13, T50 | — | — | codex | 9 | todo (cirrus-all) |
| [T52](tasks/T52-admin-reviews.md) | Admin review moderation | T05, T50 | — | — | codex | 9 | todo (cirrus-all) |
| [T44](tasks/T44-admin-gear.md) | Admin gear management | T43 | — | — | codex | 10 | todo (cirrus-all) |
| [T60](tasks/T60-admin-dashboard.md) | Admin dashboard and nav badges | T22, T32, T40, T52 | — | — | codex | 10 | todo (cirrus-all) |
| [T70](tasks/T70-abuse-protection.md) | Rate limits and spam protection on public POSTs | T20, T30, T50 | — | db-schema | claude | 10 | todo (cirrus-all) |
| [T71](tasks/T71-e2e-smoke-tests.md) | Playwright smoke tests for the main flows | T21, T31, T32, T51 | — | — | codex | 11 | todo (cirrus-all) |
| [T72](tasks/T72-runbook.md) | Developer setup and operations runbook | T71 | D6 | — | claude | 12 | todo (cirrus-all) |

### Dependency graph

```mermaid
graph LR
  T01 --> T02 & T03 & T04 & T06
  T04 --> T10 & T05
  T03 --> T05
  T10 --> T11 & T12 & T40 & T30 & T50
  T02 --> T12 & T20 & T30 & T50 & T07
  T05 --> T07 & T22 & T40 & T32 & T52
  T11 --> T13 & T20
  T12 --> T13
  T13 --> T14 & T21 & T31 & T51
  T20 --> T21 & T23
  T06 --> T23 & T33
  T07 --> T23 & T33
  T30 --> T31 & T32 & T33
  T40 --> T41 --> T42 --> T43 --> T44
  T50 --> T51 & T52
  T22 & T32 & T40 & T52 --> T60
  T20 & T30 & T50 --> T70
  T21 & T31 & T32 & T51 --> T71 --> T72
```

## Out of this plan

- **Online payment** (card, QPay). Orders stay `pending_payment` and staff confirm payment by hand. See D4.
- **A Mongolian-language public site.** The admin stores EN and MN text; the web shows EN. See D5.
- **Live chat.** `Chat.tsx` answers from site data and links to WhatsApp/Messenger; no backend is planned.
