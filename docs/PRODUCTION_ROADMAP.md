# Production Roadmap: Reset to Sovereignty

> **Background only.** Phase 5 work follows `PLAN.md`; where they differ, PLAN.md and `docs/DECISIONS.md` win.

**Written:** 23 November 2026
**Starting point:** the v0 frontend is done. All 32 views, the audit findings F-001 to F-035 and decisions D1 to D12 are in place. Typecheck, lint, 32 unit tests, check-terms and build all pass. **The whole backend is mocked**: 81 `TODO(backend)` markers over an in-memory store (`lib/services/store.ts`).
**Finish line:** a live site at `resettosovereignty.com` on Hostinger, running on Supabase, R2, Stripe and Cal.com. It must pass all 15 launch acceptance criteria in SRS §19, with CI green.
**Specs, in order of authority:** `docs/DECISIONS.md` (wins for anything it covers), then SRS v1.1 (`docs/RTS_SRS_Technical_Edition_v1.1.pdf`), then PRD v1.1, then `docs/structure-and-sections.md` and `docs/content.md` (copy).

---

## 0. How an agent uses this file (read this first, every session)

This plan has **9 sprints and 34 phases**. **One phase is one agent session.** A phase is sized to fit one context window with room left over. Never start a second phase in the same session. Stopping at a phase boundary is how this plan stays finishable.

### 0.1 Session start (about 5 tool calls)

1. Read **§1 Status board** only. Find the first phase that isn't `done`. That is your phase.
2. Read **only that phase's section**: `grep -n "^### S<n>.P<m>" docs/PRODUCTION_ROADMAP.md`, then read from that line to the next `###`. Don't read the whole file.
3. Read the **Handoff log** entry left by the previous phase (§1.2).
4. Get context from the graph, not by browsing: `graphify query "<phase goal>"` and `graphify explain "<file or symbol>"`. Open source files only after the graph has named them.
5. Run the **baseline gate** (§0.3). If it is red before you have changed anything, fixing that is your phase. Log it and stop.

### 0.2 Session end (always, even when you stop early)

1. Run the phase's **Exit gate** commands, then the baseline gate. Paste the real result lines into the handoff log. Never write "should pass".
2. Run `graphify update .`
3. Update §1: set the phase status and add a Handoff log entry (what was done, what is left, any surprises, the next phase's first step).
4. Commit on the sprint branch: `git commit -m "S<n>.P<m>: <summary>"`.
5. Stop. Don't begin the next phase.

### 0.3 Gates

```bash
# Baseline gate: must stay green after every phase
pnpm typecheck && pnpm lint && pnpm test && pnpm check-terms && pnpm build
# From S1.P1 onward, also (D34: no Docker): run the supabase/tests/*.test.sql files in the SQL Editor of the DEV
# project, as supabase/tests/README.md describes
```

### 0.4 Rules that hold for every phase

- **Stamina rule.** If the phase isn't done after about 60 tool calls, or the context feels heavy, stop at the nearest green state. Mark the phase `partial`, write precisely what is left in the handoff, then commit. A clean `partial` is better than a red `done`.
- **Scope rule.** Do only what the phase lists. Put anything else you find in §1.3 *Discovered work*. Don't fix it now.
- **Mock seam rule (D6).** `lib/services/*` keep their **function names, signatures and `Result<T>` shape**. Each service picks its implementation by `USE_MOCKS`:
  `USE_MOCKS ? mock.fn(...) : supabase.fn(...)`. The mock store stays, because unit tests and review mode depend on it. Real implementations go in `lib/backend/<area>.ts` (`import 'server-only'`). Client components never import either.
- **Never set publish state in a save (D3).** Only the owner's `setStatus` changes `status`. The DB enforces this too (S1.P3).
- **Secrets.** Never commit a value. Never print a key, token, full email or signed URL in a log, test snapshot or handoff entry. New variables go in `.env.example` and `lib/env.ts` in the same commit.
- **No browser automation or screenshots** (SRS §17, "FOR AI AGENTS"). Deliver code, migrations and tests. Put the checks a person must do in the phase's **Manual QA** list, and copy them into §1.4.
- **Human-only steps** (creating accounts, pasting keys, DNS, dashboard toggles) are marked 👤. If one blocks you, set the phase to `blocked`, write the exact request in §1.5 *Needs from the owner*, and stop. Don't fake a credential or mock around it on a non-mock path.
- **Terminology.** People who buy are "members" and people who book are "participants". Never "student" (CI greps for it). Currency is GBP and amounts are stored in pence.
- **Definition of done per feature** (SRS §19): typed, linted, unit and/or pgTAP tests added, loading/empty/error states present, accessible, migration and regenerated types committed, and `docs/DECISIONS.md` updated whenever a choice was made.

---

## 1. Status board (agents update this section)

Status values: `todo` · `in-progress` · `partial` · `blocked` · `done`

| Phase | Title | Status | Branch | Date |
|---|---|---|---|---|
| S0.P1 | Git, GitHub, branch protection | todo | | |
| S0.P2 | Env contract, `lib/env.ts`, app-env guard | todo | | |
| S0.P3 | zod, logging, request id, `/api/health` | todo | | |
| S1.P1 | Supabase CLI and core schema migration | todo | | |
| S1.P2 | Indexes, triggers, audit log | todo | | |
| S1.P3 | RLS helpers, policies, `lessons_public` | todo | | |
| S1.P4 | pgTAP suite, generated types, seed | todo | | |
| S2.P1 | Supabase clients and `proxy.ts` session refresh | todo | | |
| S2.P2 | Magic link, Google, callback/confirm, sign-up | todo | | |
| S2.P3 | Identity, roles, `guard()` on real claims | todo | | |
| S2.P4 | TOTP MFA, profile, avatar, delete account | todo | | |
| S3.P1 | Public reads (cookie-less, cached) | todo | | |
| S3.P2 | Member reads, progress, `/api/progress` | todo | | |
| S3.P3 | CMS writes: content, ordering, status | todo | | |
| S3.P4 | CMS writes: pages, settings, members, team, activity | todo | | |
| S4.P1 | R2 client and upload presign | todo | | |
| S4.P2 | `confirmUpload`, multipart, orphan cleanup | todo | | |
| S4.P3 | `/api/audio/url`, rate limits, player refresh | todo | | |
| S4.P4 | Transcription pipeline | todo | | |
| S5.P1 | Stripe products, prices, `setTierPrice` | todo | | |
| S5.P2 | `startCheckout` | todo | | |
| S5.P3 | Webhook: idempotent fulfilment | todo | | |
| S5.P4 | Disputes, refunds, success page, alerts | todo | | |
| S6.P1 | Cal.com embed and coaching settings | todo | | |
| S6.P2 | Auth email SMTP, alert email, analytics | todo | | |
| S6.P3 | Remove remaining TODOs and the mock audit | todo | | |
| S7.P1 | Security hardening and CSP | todo | | |
| S7.P2 | Observability | todo | | |
| S7.P3 | Performance and SEO | todo | | |
| S7.P4 | Accessibility and privacy | todo | | |
| S8.P1 | Staging environment on Hostinger | todo | | |
| S8.P2 | Staging end-to-end verification | todo | | |
| S8.P3 | Production provisioning and DNS | todo | | |
| S8.P4 | Launch, live smoke test, handover | todo | | |

### 1.2 Handoff log (newest first)

> **Superseded by PLAN.md / D34:** there is no `supabase test db`; pgTAP files run by hand in the DEV SQL Editor.

<!-- Template:
#### S<n>.P<m>, <date>, <status>
- Done: …
- Gate: `pnpm test` → "Tests 41 passed (41)"; `supabase test db` → "All tests successful"
- Left over / surprises: …
- Next phase starts with: …
-->

_(empty)_

### 1.3 Discovered work (out of scope when found)

> **Superseded by PLAN.md / D39:** image slots and page text are not site settings; they are `image_slots` and `site_copy` with draft and publish (PLAN.md Sprints 5.5b, 5.6, 5.7, 5.7a).

- **Image slots editable by the owner (D16–D21).** `lib/home-media.ts` hard-codes the Home chapter photos, the fallback audio art, the listen upsell photo, the courses hero, one photo per tier, the two library photos (D19) the admin greeting photo (D20) and the smaller-page photos `pageArt` (D21). Move them into site settings (R2 upload, url and alt, admin UI under Pages or Site settings), then remove `images.unsplash.com` and `images.pexels.com` from `next.config.mjs` (`remotePatterns` and CSP). Best fit: alongside S3.P4 (settings writes) and S4.P1 (R2 upload).
- **Listening history for the member dashboard (D19).** "Time listened" and the "This week" chart were approved in the mockup but need per-day listening data, and free-audio progress needs saving too (D17 "Continue listening"). Best fit: alongside S3.P2 (member reads, progress).
- **Admin dashboard numbers (D20).** Free audio plays, revenue and purchase trends show "coming" states until analytics and Stripe data exist. Wire them up in S5 (payments) and with the analytics work.
- **About "How I work" cards and Contact reply time / social links (D21).** Approved in the mockups but they need content fields (About) and site settings (contact email, social links, reply time). Add with S3.P4 (pages and settings writes); show nothing until filled in.

### 1.4 Manual QA backlog (for the lead developer)

_(each phase appends its Manual QA items here, unchecked)_

### 1.5 Needs from the owner 👤

_(each blocked phase writes its exact request here)_

---

## 2. Open decisions (settle before the phase that needs them)

If a decision is still open when its phase starts, use the **default**, record it in `docs/DECISIONS.md` as D13 onward with status `provisional`, and carry on.

| # | Decision | Needed by | Default if not settled |
|---|---|---|---|
| Q1 | Speech-to-text provider (async/webhook required, TRN-02) | S4.P4 | Deepgram or AssemblyAI async with callback. Build it behind a `Transcriber` interface so the vendor can be swapped. |
| Q2 | SMTP provider for auth and alert emails | S6.P2 | Resend (SMTP for Supabase Auth, API for alerts) |
| Q3 | Analytics provider | S6.P2 | Plausible (cookie-less, so no consent banner needed) |
| Q4 | Error monitoring | S7.P2 | Sentry with PII scrubbing, behind an env flag |
| Q5 | Stripe `tax_behavior` | S5.P1 | `exclusive` (SRS §11 recommendation) |
| Q6 | CSP: enforced with nonces vs. report-only | S7.P1 | Enforce. Nonces on dynamic routes, hashes or `'self'` on static ones (see D10). |
| Q7 | Node version on Hostinger | S0.P1 | Match Hostinger's LTS and pin it in `.nvmrc`, `engines` and CI. |
| Q8 | Real tier prices, legal copy, session length, cancellation policy | S8.P2 | **No default.** Launch blocks until the client approves them (acceptance #14). |

---

## 3. Sprints

Each phase lists: **Goal** · **Needs** (inputs, 👤 = human) · **Do** · **Exit gate** · **Manual QA**.

---

## Sprint 0: Foundation

Gives the project a repo, an env contract and the shared plumbing every later phase relies on.

### S0.P1 Git, GitHub, branch protection

- **Goal:** the project is under version control and CI runs on GitHub.
- **Needs:** 👤 a GitHub repo, created by the owner or with permission to create it through `gh`.
- **Do:**
  1. `git init`. Check that `.gitignore` covers `.env*` (it does), `graphify-out/cache`, `.next`, `node_modules` and `*.tsbuildinfo`. Confirm `.env.local` is **not** staged.
  2. First commit on `main`. Push. Create the working branch `sprint/s0`.
  3. Pin Node (Q7): `.nvmrc`, `"engines"` in `package.json`, and `node-version` in `.github/workflows/ci.yml`.
  4. Add `pnpm audit --prod --audit-level=high` to CI (SEC-10). Add Dependabot or Renovate config for weekly updates.
  5. 👤 Branch protection on `main`: require the CI `verify` job, no direct pushes.
- **Exit gate:** CI is green on the first PR. `git status` is clean.
- **Manual QA:** confirm the GitHub repo is private and that no `.env*` file is in its history.

### S0.P2 Env contract, `lib/env.ts`, app-env guard

- **Goal:** every env var is validated once and typed, and a mock build can never reach production.
- **Do:**
  1. Add `zod` (pinned). Create `lib/env.ts` with `serverEnv` (`import 'server-only'`) and `publicEnv`, parsed lazily from the `.env.example` contract. Real-backend keys are required only when `USE_MOCKS` is false.
  2. Add `NEXT_PUBLIC_APP_ENV` = `local | staging | production` to `.env.example` and `lib/config.ts`.
  3. Guard: done as `DEPLOY_TARGET` (`local`, `preview` or `production`, required; `lib/env-guard.mjs`, `lib/runtime-target.ts`). Use it instead of `APP_ENV`.
  4. Point `lib/config.ts` reads at `lib/env.ts`, keeping the exported names.
- **Exit gate:** baseline gate green, plus a new `tests/env.test.ts` (valid, missing and production+mocks cases).

### S0.P3 zod, logging, request id, `/api/health`

- **Goal:** the shared server plumbing (SRS §16) exists before any real backend call.
- **Do:**
  1. `lib/log.ts`: JSON logger with levels and a request id taken from `withRequest` (`lib/services/request.ts`). Redact email (keep the domain), tokens, keys and any `X-Amz-*` / signed URL query strings.
  2. `lib/schemas/`: one zod schema file per action area (admin, audio, auth, checkout, coaching, courses, member, onboarding), matching the current action signatures. Slugs are `^[a-z0-9-]+$` (SEC-04).
  3. Validate at the top of every `app/actions/*.ts` wrapper and return the existing `Result` with `fieldErrors`. Delete each `TODO(backend): … validate inputs with zod` line once it's done.
  4. `app/api/health/route.ts`: `GET` returns `{ok, version, time}` with `Cache-Control: no-store`. From S1 on, it also does a cheap DB ping when not in mock mode.
  5. Generic client errors only (SEC-09). Log the details server-side.
- **Exit gate:** baseline gate green. Tests cover schemas (valid and invalid inputs per area) and log redaction.

---

## Sprint 1: Database

Builds the SRS §7 and §8 data model, RLS and tests. No app code calls the DB yet.

### S1.P1 Supabase CLI and core schema migration

> **Superseded by PLAN.md / D34:** no `supabase init`, no `config.toml`; step 1 does not apply.

- **Needs:** a DEV Supabase project. **No Docker or local Supabase (D34):** migrations are `supabase/migrations/NNNN_name.sql`, run by hand in the SQL Editor in numeric order, each with a rollback in `supabase/rollback/`. No `supabase init` or `db reset`.
- **Do:**
  1. `supabase init`. Commit `supabase/config.toml`. Set auth redirect URLs to localhost only for now.
  2. Migration `0001_schema.sql`: enums `app_role`, `transcript_status`, `content_status`, `entitlement_src` and `purchase_status`, plus every public table in SRS §7 with the listed checks: `currency='gbp'`, `unit_amount>0`, the `mime` allow-list, `theme_key`, PKs and uniques. Also `contact_messages` (D14): id, name, email citext, topic text check (the four topics), message text check (10–5,000 characters), status `new|read|archived`, created_at, read_by, read_at.
  3. `private` schema: `stripe_events`, `audit_log`, `rate_limits`. Revoke Data API access to `private`.
  4. Enable RLS on **every** public table, default deny. Policies come in S1.P3.
- **Exit gate:** the migrations run top to bottom in the SQL Editor of the DEV project, and the baseline gate is green.

### S1.P2 Indexes, triggers, audit log

- **Do:** a migration with:
  - indexes on every FK and RLS predicate column, including `entitlements(user_id)`, `lessons(tier_id,status)` and `audio_tracks(category_id,status)`, plus the partial index `entitlements(user_id,tier_id) where revoked_at is null`.
  - an `updated_at` trigger on mutable tables.
  - a trigger keeping `lessons.tier_id` consistent with its module.
  - `published_at` set when status first becomes `published`.
  - `private.audit()` (security definer, `search_path=''`) on content, tier, price, entitlement, settings and profile-role changes.
  - an `auth.users` insert trigger that creates `profiles` with role `member` and copies the onboarding answers from `raw_user_meta_data` (AUTH-02).
- **Exit gate:** the migration runs cleanly in the SQL Editor, and the Studio advisors (Database → Advisors) show nothing new.

### S1.P3 RLS helpers, policies, `lessons_public`

- **Do:**
  1. Helpers in `private` (security definer, stable, `search_path=''`): `current_role()`, `is_staff()`, `is_owner()`, `has_entitlement(tier)`. No `*_mfa` helpers and no `aal` check (D33): the role comes from `profiles.role` only. Use `(select auth.uid())` everywhere.
  2. Write every policy in the SRS §8 matrix, table by table. `contact_messages` (D14): no anon access through the Data API; inserts only through the server action. Staff can select and update `status`, and nobody can delete.
  3. A BEFORE UPDATE trigger that blocks changes to `status` / `published_at` unless `is_owner()`. Assistants may update `site_settings` key `coaching` only. Draft transcript columns are staff-only. Keep the assistant rules behind **one** helper (SRS §8).
  4. A `lessons_public` view (security invoker) without `r2_key` and `transcript_md`. Apply the same column rule to `audio_tracks` drafts.
  5. `private.set_role(user, role)`, callable by the owner only (AUTH-06).
- **Exit gate:** the migration runs cleanly in the SQL Editor, and the Studio security advisor shows **0** unexplained warnings.

### S1.P4 pgTAP suite, generated types, seed

- **Do:**
  1. `supabase/tests/*.sql` covers every SRS §17 pgTAP line:
     - anon sees published content only.
     - anon and members can't read `r2_key` or transcripts of non-preview lessons without entitlement.
     - only staff read draft transcripts.
     - assistants can't change status.
     - members read only their own purchases and progress, and can't change their own role.
     - (D33 replaces the aal1/aal2 lines) a staff member can write content; a member can't. An assistant can't change status, prices, entitlements, settings or team.
     - the owner has full access, and audit rows are written.
  2. `supabase/seed.sql` mirrors `lib/mocks/catalog.ts` (placeholder copy, prices `null`).
  3. `pnpm db:types`: `npx supabase gen types typescript --project-id "$SUPABASE_PROJECT_REF" > lib/database.types.ts` (no Docker, no global install).
  4. No CI `db` job (D34): the tests run by hand in the SQL Editor of the DEV project.
- **Exit gate:** every `supabase/tests/*.test.sql` file reports all passing in the SQL Editor.

---

## Sprint 2: Authentication

Replaces the review cookies with Supabase Auth. `REVIEW` still works when `USE_MOCKS` is on.

### S2.P1 Supabase clients and `proxy.ts` session refresh

> **Superseded by PLAN.md / D33:** no `aal` is read and there are no aal1/aal2 cases; the role comes from `profiles.role` (PLAN.md Sprints 5.3, 5.4).

- **Do:**
  1. Add `@supabase/ssr` and `@supabase/supabase-js` (pinned). Create `lib/backend/supabase.ts` with four clients:
     - `serverClient()`: cookies, user-scoped, for actions and handlers.
     - `anonClient()`: **no cookies**, publishable key, for `'use cache'` public reads (D7).
     - `serviceClient()`: secret key, `server-only`. Allowed in **only** the webhook, staff invite and jobs (SEC-02). Add a lint rule or test that fails if it's imported anywhere else.
     - `browserClient()`: only if a client component truly needs one.
  2. In `withRequest` (`lib/services/request.ts`), the real mode attaches the server client to the request context.
  3. `proxy.ts`: in real mode, refresh the session the `updateSession` way and read the role plus `aal` from **verified** claims (`getClaims()`/`getUser()`, never an unverified `getSession()`). Keep the D8 redirects. Mock mode stays as it is.
- **Exit gate:** baseline gate green. Unit tests for the proxy decision table: visitor, member, staff at aal1, staff at aal2, in both modes.

### S2.P2 Magic link, Google, callback/confirm, sign-up

- **Needs:** 👤 Google OAuth client ID and secret, entered in Supabase Auth settings. 👤 Redirect URL allow-list (AUTH-05).
- **Do:**
  - `sendMagicLink` → `signInWithOtp` (PKCE).
  - `signInWithGoogle` → `signInWithOAuth`.
  - `app/auth/callback/route.ts` → `exchangeCodeForSession`.
  - `app/auth/confirm/route.ts` → `verifyOtp({type, token_hash})`. On failure, redirect to `/sign-in?expired=1`.
  - Keep the D12 `next` validation (`lib/redirect.ts`).
  - Onboarding (`lib/services/onboarding.ts`): `signUp`/`signInWithOtp` with the answers in user metadata. The S1.P2 trigger saves them.
  - `signOut` revokes the session.
- **Exit gate:** baseline gate green. The tests in `tests/upload-redirect.test.ts` and `tests/onboarding.test.ts` still pass. Add a test for the callback rejecting `//evil` and `/\evil`.
- **Manual QA:** magic link round trip, Google round trip, expired link shows the expired state.

### S2.P3 Identity, roles, `guard()` on real claims

> **Superseded by PLAN.md / D33:** guards re-check the role from `profiles.role`, never aal2 (PLAN.md Sprint 5.4).

- **Do:** in real mode, replace `identity()`, `session()`, `staff()` and `secure()` in `lib/services/store.ts` with claim-based versions in `lib/backend/auth.ts`. `requireRole`/`guard()` re-check role and aal2 on **every** action (SEC-03). The role switcher and the `rts-review` / `rts-mfa` cookies are mock-only. Make sure the real path never reads them.
- **Exit gate:** `tests/permissions.test.ts` passes in mock mode. A new real-mode test with a mocked Supabase client covers role and aal combinations.

### S2.P4 TOTP MFA, profile, avatar, delete account

> **Superseded by PLAN.md / D33:** no TOTP, no enrolment, no `/admin/security` factor screen (PLAN.md Sprint 5.4). D34: no `supabase test db`.

- **Do:**
  - `/admin/security` handles enrolment (`mfa.enroll` with a QR code), challenge and verify. `getMfaStatus` reads the real factors. Enrolment is forced on the first admin visit (AUTH-03). The "any 6 digits" path stays mock-only.
  - `updateProfile`: own row only, never `role`.
  - Avatar: Supabase Storage bucket `avatars`, path `{uid}/…`, with storage RLS. `lib/types.ts` `avatarUrl` becomes a storage URL.
  - `deleteAccount` (service client, server-only): anonymise purchases and delete the auth user (GDPR, PRD).
  - Admin text size (D13): add `profiles.preferences jsonb`, save the choice there as well as in `localStorage`, and load it on sign-in so it follows staff across devices. Remove the `TODO(backend)` in `components/hooks.ts`.
- **Exit gate:** baseline gate and `supabase test db` green, plus a storage policy test.
- **Manual QA:** enrol TOTP in an authenticator app; admin is unreachable without it (acceptance #8).

---

## Sprint 3: Content and CMS on Supabase

### S3.P1 Public reads (cookie-less, cached)

> **Superseded by PLAN.md / D39:** `getPublishedPage` is retired; page text is read per page with `getPageCopy(page)` (PLAN.md Sprint 5.5b).

- **Do:**
  - Real implementations of `listCategories`, `listAudio`, `getAudio`, `listTiers`, `getTier`, `listModules`, `listLessons` (outline via `lessons_public`), `getCoachingSettings` and `getPublishedPage`, using `anonClient()` inside the existing `'use cache'` functions in `lib/services/public.ts` with tags `pages`, `audio`, `tiers` and `settings`.
  - Approved transcripts only (TRN-03). Drafts and archived items return 404 (acceptance #1).
- **Exit gate:** baseline gate green. `pnpm build` output still shows public routes as static/cached, not dynamic `ƒ` from cookies. Record the route table in the handoff.

### S3.P2 Member reads, progress, `/api/progress`

- **Do:**
  - `getLibrary`, `getContinueListening`, `getEntitlement`, `getProgress`, `listPurchases`: user-scoped and dynamic.
  - `saveProgress` and `app/api/progress/route.ts` (the `sendBeacon` target): upsert own progress, clamp to `[0, duration]`, completion at ≥ 90 % (PLY-03).
  - `getLesson`: returns full lesson data only for preview, entitled or staff users.
- **Exit gate:** baseline gate green. Unit tests for clamping and completion. A pgTAP check that a member can't write someone else's progress.
- **Manual QA:** resume on two devices within 15 s (acceptance #5).

### S3.P3 CMS writes: content, ordering, status

> **Superseded by PLAN.md / D34:** no `supabase test db`; run the pgTAP files in the DEV SQL Editor (PLAN.md Sprint 5.5a).

- **Do:** real `saveCategory`, `saveAudio`, `saveModule`, `saveLesson`, `setStatus` (owner, validates release requirements), `reorder` (one transaction via an RPC), `removeAudio` (the R2 delete arrives in S4.P2), `saveTranscript` and `approveTranscript` (owner **or** assistant, D2; copies draft → `transcript_md` and sets `approved_at/by`, TRN-04). All through `serverClient()` under RLS (CMS-03). Every mutation calls `updateTag(...)` on its tags (CMS-06).
- **Exit gate:** baseline gate and `supabase test db` green. Tests check that saves keep `status` (D3) and that an assistant `setStatus` is rejected by both the action and the DB.

### S3.P4 CMS writes: pages, settings, members, team, activity

> **Superseded by PLAN.md / D39:** `savePage` and `public.pages` are retired for `site_copy` draft and publish (PLAN.md Sprint 5.5b); the rest is PLAN.md Sprint 5.5a. D34: no `supabase test db`.

- **Do:**
  - `savePage`, `saveSiteSettings` (owner), `saveCoachingSettings` (owner and assistant, key `coaching` only).
  - `listMembers` (search, owned tiers, progress summary, CMS-04).
  - `grantAccess` / `removeAccess` (owner, audited, history kept).
  - `inviteAssistant` (service client `inviteUserByEmail` + `private.set_role`) and `removeStaff` (revoke role and sessions) (CMS-05).
  - `listActivity` from `private.audit_log` through an owner-only security-definer RPC, filtered and paginated.
  - `getDashboardStats`.
  - Contact (D14): `sendContactMessage` inserts into `contact_messages` with a 5/hour rate limit per hashed IP (anti-spam; the honeypot stays). `setMessageStatus` and the inbox list run under RLS. Add the pgTAP case that members and anon can't read messages.
- **Exit gate:** baseline gate and `supabase test db` green (assistant blocked from prices, entitlements, settings and team: acceptance #7).

---

## Sprint 4: Audio pipeline (R2 and transcription)

### S4.P1 R2 client and upload presign

> **Superseded by PLAN.md / D33:** "staff aal2" means a verified staff session with the role from `profiles.role`; there is no aal2.

- **Needs:** 👤 R2 buckets `rts-audio-dev` and `rts-audio` (private, no r2.dev URL), an API token, CORS limited to the site origins (GET/HEAD with Range, PUT; expose `Content-Length`, `Content-Range`, `ETag`), and a lifecycle rule that aborts incomplete multipart uploads after 1 day.
- **Do:**
  - `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` (pinned).
  - `lib/backend/r2.ts`.
  - `POST /api/uploads/presign` and `requestUpload`: staff aal2, MIME allow-list (`audio/mpeg`, `audio/mp4`, `audio/x-m4a`), ≤ 300 MB, server-generated key `{kind}/{uuid}.{ext}`, PUT TTL 15 min.
  - `components/admin/audio.tsx`: real PUT with progress events and abort (`UPLOAD_ERRORS.stopped`).
- **Exit gate:** baseline gate green. Presign validation unit tests (SRS §17).

### S4.P2 `confirmUpload`, multipart, orphan cleanup

- **Do:**
  - `confirmUpload`: HEAD the object, verify size and type, store metadata with the client-detected duration.
  - Multipart presigned parts for files over 100 MB.
  - `removeAudio` deletes the row and the object together.
  - A weekly orphan cleanup job as a route handler protected by a secret, triggered by a GitHub Actions cron, since Hostinger has no cron.
  - `next.config.mjs`: `images.remotePatterns` for covers. Put the real R2 endpoint in the CSP.
- **Exit gate:** baseline gate green.
- **Manual QA:** upload a 5 MB mp3 and a 150 MB m4a, cancel one partway, then delete one.

### S4.P3 `/api/audio/url`, rate limits, player refresh

- **Do:**
  - `GET /api/audio/url?kind=track|lesson&id`: published or staff. Lessons need preview or entitlement, otherwise 403. TTL 10 min for lessons and 30 min for free tracks, `Content-Disposition: inline`, `Cache-Control: no-store`.
  - `lib/backend/ratelimit.ts` on `private.rate_limits` with a hashed IP plus user (`RATE_LIMIT_SALT`): audio URL 120/min, checkout 10/h, presign 60/h (SEC-05).
  - `getPlaybackUrl` uses it.
  - `components/player.tsx` refreshes on error, on 403 or within 60 s of expiry, and resumes at the same position (PLY-02). Keep `controlsList="nodownload"` and the Media Session metadata (PLY-01).
- **Exit gate:** baseline gate green. Handler tests for 404 on drafts, 403 on unentitled lessons, 200 when entitled, and 429 when over the limit.
- **Manual QA:** acceptance #1 and #2. Let a URL expire mid-play and confirm playback carries on.

### S4.P4 Transcription pipeline

- **Needs:** Q1 settled or defaulted, and 👤 the provider API key and webhook secret.
- **Do:**
  - `lib/backend/transcribe.ts`, behind a `Transcriber` interface.
  - After `confirmUpload`, set status `processing` and submit an **async** job with a presigned GET.
  - Webhook `POST /api/transcribe/webhook` verifies the signature, stores `transcript_draft_md` and sets status `draft`. On failure it sets `failed`.
  - `regenerateTranscript` creates a new draft only.
  - The A04 editor shows timestamps when the provider returns them.
- **Exit gate:** baseline gate green. Webhook tests with a fixture payload (valid, bad signature, duplicate).
- **Manual QA:** acceptance #10. An upload produces a draft, and the transcript isn't public until it's approved.

---

## Sprint 5: Payments (Stripe)

### S5.P1 Stripe products, prices, `setTierPrice`

> **Superseded by PLAN.md / D33:** "owner aal2" means the owner, role from `profiles.role`; there is no aal2.

- **Needs:** 👤 Stripe test-mode keys. 👤 Stripe Tax enabled, origin address set, registrations added. Q5.
- **Do:**
  - `stripe` SDK with a **pinned** `apiVersion`, in `lib/backend/stripe.ts`.
  - A one-off script `scripts/stripe-sync.mjs` creates one Product per tier (`metadata.tier_id`) and saves `stripe_product_id`.
  - `setTierPrice(tierId, pence)` (owner aal2): create a new Price with an idempotency key, set the product `default_price`, deactivate the old Price, insert into `tier_prices`, update `active_price_id`. Audited (PAY-04).
- **Exit gate:** baseline gate green. Unit tests with a mocked Stripe client.
- **Manual QA:** acceptance #6. Change a price, start a checkout, see the new price.

### S5.P2 `startCheckout`

- **Do:** `startCheckout(tierId)` checks auth, that the tier is published, that it has an active price and that the member doesn't already own it (PAY-01). It applies the 10/h rate limit. It creates or reuses `stripe_customer_id`, then a Session exactly as in SRS §11: `mode:'payment'`, `automatic_tax`, `billing_address_collection:'required'`, `consent_collection.terms_of_service`, `client_reference_id`, `metadata`, and the success and cancel URLs. Wire up `components/sign-up.tsx` (the post-sign-up checkout TODO). Legal links appear at checkout (acceptance #14).
- **Exit gate:** baseline gate green. Tests for each refusal case.

### S5.P3 Webhook: idempotent fulfilment

- **Do:** `POST /api/stripe/webhook`:
  - Read the raw body with `await req.text()`, then `constructEvent`.
  - Upsert `private.stripe_events` and **skip if already processed**.
  - For `checkout.session.completed` / `async_payment_succeeded` with `paid`, insert the purchase and upsert the entitlement in **one transaction** through a security-definer RPC.
  - For `async_payment_failed`, mark the purchase failed.
  - Unknown events get a 2xx. Return quickly and tolerate cold starts (SRS §5).
  - `updateTag` the member's library.
  - Use the service client here only.
- **Exit gate:** baseline gate green. Fixture tests for paid, duplicate (no-op), bad signature (400) and unknown (200). A Stripe CLI script (`pnpm stripe:listen`) is documented in the README.
- **Manual QA:** acceptance #3 (test mode) and #4. `stripe trigger checkout.session.completed` run twice produces exactly one purchase and one entitlement.

### S5.P4 Disputes, refunds, success page, alerts

- **Do:**
  - `charge.dispute.created` → purchase `disputed`, entitlement `revoked_at`, owner alert (BR-10).
  - `charge.refunded` → `reversed` and revoke.
  - Errors set `stripe_events.error` and alert the owner.
  - `/checkout/success` only **polls** for the entitlement and never grants it (PAY-02). Keep the waiting, success and slow states (M04).
  - `lib/backend/alerts.ts` sends through the S6.P2 provider. Until then it logs a warning.
- **Exit gate:** baseline gate green, plus dispute and refund fixture tests.

---

## Sprint 6: Coaching, email, analytics, mock exit

### S6.P1 Cal.com embed and coaching settings

- **Needs:** 👤 the client's Cal.com event link, with the Cal.com Stripe app connected in GBP (COA-02).
- **Do:** `@calcom/embed-react` in `components/coaching.tsx`, lazy-loaded below the intro and themed with brand tokens. `site_settings.coaching.calLink`, with `NEXT_PUBLIC_CAL_LINK` as the fallback. If the embed fails to load, show the fallback link (F-017). Keep the embed out of the 150 KB budget by loading it dynamically.
- **Exit gate:** baseline gate green.
- **Manual QA:** book a test slot, and confirm the time zone shows in the visitor's local time.

### S6.P2 Auth email SMTP, alert email, analytics

- **Needs:** Q2, Q3. 👤 SMTP provider account and domain verification records.
- **Do:** document the Supabase custom SMTP settings in `docs/OPERATIONS.md` (👤 enters them). Brand the auth email templates from `lib/services/emails.ts`: they are previews today, so export them as Supabase template HTML. Implement the alert sender, including the "New message from the contact page" alert (D14, content §10), sent with the visitor's address as Reply-To. Add the analytics script (env-gated, cookie-less) and add its origin to the CSP.
- **Exit gate:** baseline gate green.
- **Manual QA:** magic-link email arrives from the client domain. SPF and DKIM pass (check the headers).

### S6.P3 Remove remaining TODOs and the mock audit

- **Do:**
  - `grep -rn "TODO(backend)" app lib components proxy.ts next.config.mjs` must return **0**. Every marker is either implemented or moved to §1.3 with a reason.
  - Run the full app with `NEXT_PUBLIC_USE_MOCKS=false` against local Supabase, then walk through every route in `docs/audit/v0-frontend-audit.md` §2, using route handlers and curl for server behaviour (no browser automation).
  - Make sure `lib/mocks/*` and the store are never imported on the real path. Add a test asserting that `REVIEW` is false whenever `USE_MOCKS` is false.
- **Exit gate:** TODO count is 0 and the baseline gate is green. Add a CI step that fails on `TODO(backend)`.

---

## Sprint 7: Hardening

### S7.P1 Security hardening and CSP

- **Do:**
  - Q6: move from `Content-Security-Policy-Report-Only` to an enforced CSP, with nonces generated in `proxy.ts` for dynamic routes. Add the real origins (Supabase project, R2 endpoint, analytics).
  - Re-check SEC-01 to SEC-11 one by one, and write a short table in `docs/SECURITY.md` with the evidence for each.
  - Confirm the service key is imported only in the allowed files.
  - `pnpm audit` is clean.
  - Supabase advisors show 0 security warnings.
- **Exit gate:** baseline gate green. `curl -I` on local `next start` shows the enforced CSP and HSTS headers.

### S7.P2 Observability

- **Do:** Q4. Sentry (env-gated) with PII scrubbing. Structured logs on every handler and action, with the request id. `/api/health` includes the DB check. Document the uptime check on `/` and `/api/health` in `docs/OPERATIONS.md`, along with alert routing and Supabase backups (Pro daily).
- **Exit gate:** baseline gate green.

### S7.P3 Performance and SEO

- **Do:**
  - Measure the public-route JS gzip from the `next build` output plus `.next` analysis. Target ≤ 150 KB excluding Cal.com. Fix anything over.
  - The poster is the LCP image (HOME-03), with long-cache headers on `/media/*`.
  - SEO-01: the sitemap lists published routes from the DB, and robots disallows `/admin`, `/account`, `/checkout` and lesson routes.
  - SEO-02: per-page metadata, canonical URLs, OG and Twitter images, and JSON-LD (Organization, Course, AudioObject).
- **Exit gate:** baseline gate green. Tests for the sitemap and robots output.
- **Manual QA:** Lighthouse on staging (SEO ≥ 95, mobile LCP < 2.5 s, CLS < 0.1) (acceptance #13).

### S7.P4 Accessibility and privacy

- **Do:**
  - Re-run `node scripts/contrast.mjs`.
  - Audit focus management, player keyboard shortcuts, reduced motion and touch targets against WCAG 2.2 AA in code.
  - Write the processor list (Supabase, Cloudflare, Stripe, Cal.com, SMTP, analytics) into `docs/OPERATIONS.md` so the privacy page can be finalised.
  - Data minimisation check on the onboarding fields. No health data (PRD).
- **Exit gate:** baseline gate green.
- **Manual QA:** screen-reader pass on the player and sign-up. Keyboard-only purchase flow.

---

## Sprint 8: Release

### S8.P1 Staging environment on Hostinger

> **Superseded by PLAN.md / D34:** no `supabase link` / `db push`; apply the migrations by hand in the staging SQL Editor, in order.

- **Needs:** 👤 Hostinger Cloud Node.js web app linked to the GitHub repo. 👤 Staging Supabase project. `rts-audio-dev`. Stripe test mode. Staging domain.
- **Do:**
  - `supabase link` to staging, then `supabase db push --dry-run`, then `push`.
  - Write `docs/OPERATIONS.md` § Deploy: the hPanel env var list (from `.env.example`, `DEPLOY_TARGET=production`, `NEXT_PUBLIC_USE_MOCKS` and `NEXT_PUBLIC_REVIEW` empty), the build and start commands, and the Node version.
  - Register the Stripe webhook endpoint for staging and the transcription webhook.
  - Update the auth redirect allow-list for staging.
- **Exit gate:** staging `/api/health` returns `ok:true` with the DB check.

### S8.P2 Staging end-to-end verification

- **Needs:** Q8 settled (real prices, approved legal copy).
- **Do:** run through acceptance criteria 1 to 14 against staging, using curl, the Stripe CLI and SQL checks. Record evidence for each item in `docs/LAUNCH_CHECKLIST.md`, with a status per item and `👤 manual` where a person has to look. Fix defects only inside this phase's scope. Anything bigger goes in §1.3 and gets its own fix phase, inserted into §1 before S8.P3.
- **Exit gate:** every criterion is either ✅ with evidence or listed in §1.4 for manual QA. Nothing is ❌.
- **Manual QA:** the full §1.4 backlog on real devices (iOS Safari, Android Chrome, desktop browsers, Samsung Internet).

### S8.P3 Production provisioning and DNS

> **Superseded by PLAN.md / D33:** no TOTP to enrol. D34: migrations are applied by hand in the SQL Editor (no CLI dry run).

- **Needs:** 👤 production Supabase (Pro), `rts-audio` bucket, Stripe **live** keys and live Tax, production SMTP, and Wix DNS access.
- **Do:**
  - Apply migrations to production (dry run first).
  - Production env vars (`APP_ENV=production`; the S0.P2 guard must pass).
  - Live Stripe webhook. `stripe-sync` against live, then set the real prices.
  - Create the owner account and promote it with `private.set_role`. Enrol TOTP.
  - Write the DNS cut-over steps for the person doing it: A (apex) and CNAME (www) from Hostinger in Wix, MX/TXT kept, SPF/DKIM added, DMARC `p=none`.
  - One canonical host, with the other redirecting (acceptance #15).
- **Exit gate:** production `/api/health` returns `ok`. HTTPS works on apex and www, and the redirect works.

### S8.P4 Launch, live smoke test, handover

- **Do:**
  - Live-mode purchase of the cheapest tier, then a refund (acceptance #3 live).
  - Confirm the alert arrives.
  - Write the rollback plan: Hostinger redeploy of the previous commit. Migrations are forward-only, so rollbacks are fix-forward.
  - `docs/OPERATIONS.md` final runbook: deploy, rotate keys, resend webhooks, restore backup, add an assistant.
  - Tag `v1.0.0`.
  - Run `graphify update .` one last time.
- **Exit gate:** all 15 SRS §19 criteria ✅ in `docs/LAUNCH_CHECKLIST.md`, CI green on `main`, and the §1 board fully `done`.

---

## 4. Requirement coverage map

Each SRS requirement and where it is built. Use it to check nothing has fallen through.

| Area | IDs | Phase(s) |
|---|---|---|
| Auth | AUTH-01 · 02 · 03 · 04 · 05 · 06 | S2.P2 · S1.P2 · S2.P4 · S6.P2 · S2.P2 · S1.P3 |
| Library | LIB-01 · 02 · 03 | S3.P1 · S3.P1/S7.P3 · S4.P3 |
| Courses | CRS-01 · 02 · 03 | S1.P1 · S1.P3/S3.P1 · already done (tokens) |
| Home | HOME-01 to 04 | done in v0 (D1) · HOME-03 cache headers S7.P3 · HOME-04 S3.P1 |
| Transcripts | TRN-01 · 02 · 03 · 04 | S4.P4 · S4.P4 · S1.P3/S3.P1 · S3.P3/S4.P4 |
| Player | PLY-01 · 02 · 03 · 04 | done in v0 · S4.P3 · S3.P2 · done in v0 |
| Payments | PAY-01 · 02 · 03 · 04 | S5.P2 · S5.P4 · S5.P3 · S5.P1 |
| Coaching | COA-01 · 02 | S6.P1 |
| CMS | CMS-01 to 06 | S3.P3 · S4.P1/P2 · S3.P3 · S3.P4 · S3.P4 · S3.P3 |
| SEO | SEO-01 · 02 | S7.P3 |
| Security | SEC-01 to 11 | S1.P3 · S2.P1 · S2.P3 · S0.P3 · S4.P3 · S5.P3 · S1.P2 · S0.P2 · S0.P3 · S0.P1 · S7.P1 |
| Launch acceptance | #1 to #15 | verified in S8.P2 and S8.P4 |
