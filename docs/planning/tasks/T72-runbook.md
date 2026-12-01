---
id: T72
title: Developer setup and operations runbook
phase: 7-hardening
depends_on: [T71]
gates: [D6]
locks: []
executor: claude
size: S
---
# T72 — Runbook

## Goal
A new developer, or agent, can set up the project from the docs alone, and the owner knows how to operate it.

## Ownership
- `readme.md`, `docs/runbook.md` (new), `docs/planning/context.md` (repo layout and environment variables)

Documentation only: no code changes.

## Scope
1. **Root `readme.md`** (currently empty):
   - what the project is
   - the workspaces table
   - prerequisites: Node 22 and Yarn 1.22
   - setup: `yarn`, the env files per app and package, and the database setup for the current mode (decisions.md)
   - `yarn dev`, `yarn test`, `yarn e2e`
   - links to `docs/planning` and the runbook
2. **`docs/runbook.md`.**
   - **Deploying.** What Vercel builds. The two projects and their root directories. Region `sin1`.
     `turbo run build`. Skipping unchanged projects.
   - **Database.** The migration workflow for the current mode (decisions.md: pre-launch vs launched, H5). Forward-only
     migrations. How to write a fix-forward migration. Seeding (H6).
   - **Rollback.** Vercel instant rollback for code. Database changes are forward-only, so roll back code only
     when the schema is still compatible.
   - **Accounts.** Creating the first owner (H8). Adding staff. Resetting a staff password manually until reset
     emails exist.
   - **Settings and email.** Where each setting lives (T07). Email setup (H3). Blob (H4).
   - **Backups.** Per the outcome of D6.
   - **Health.** `/api/health` on both apps, and what a 503 means.
   - **Secrets.** Where every secret is stored and how to rotate it: `DATABASE_URL` (through the Neon role password
     plus the integration), the auth secret (this signs everyone out), `RESEND_API_KEY`, `RATE_LIMIT_SALT`.
   - **Launch checklist.** Vercel Pro (H7). Email domain verified. Settings filled in. A test order and booking on
     production, then deleted.
3. **context.md.** Update its "Repo layout" and "Environment variables" sections to match the final state.

## Acceptance criteria
- [ ] Someone following only `readme.md` on a fresh clone reaches a working `yarn dev`, given the env values. The
      orchestrator checks this in a clean worktree.
- [ ] Every env var used in code appears in the runbook and in context.md. Check this with
      `grep -rhoE "process\.env\.[A-Z_]+" apps packages | sort -u`.

## Verification
Each command must exit 0 from the repo root:

```
yarn install --frozen-lockfile
yarn build
yarn check-types
yarn lint
yarn test
```

After the run, by the human: the fresh-clone check (`git worktree add /tmp/cirrus-fresh main`, `yarn`,
`yarn build`).
