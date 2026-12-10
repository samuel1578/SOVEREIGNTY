# Reset to Sovereignty — Test Checklist

**Status as of 10 Dec 2026.** Environment: local (`DEPLOY_TARGET=local`, mocks and review off) against Supabase **DEV**.

**Order of work:** Gate 1 (verify what's built) → Gate 2 (Cal.com) → Gate 3 (Stripe) → Gate 4 (go-live).
Don't start a gate until the gate before it is fully ticked. Each gate ends in **one combined run** where a single pass proves several things, so you don't test at every step.

Legend: ✅ verified · 🔧 fixed, needs commit · ⬜ to do · ⏸ deferred · ❓ unknown / to confirm

---

## 0. Verified so far

| # | Check | Result | Evidence |
|---|---|---|---|
| 0.1 | Hostinger Mail DNS at Wix (MX, SPF, DKIM, DMARC) | ✅ | All four green in hPanel → Domain settings |
| 0.2 | Mailboxes `accounts@` (Supabase sender), `alerts@` (app alerts) | ✅ | Created in hPanel |
| 0.3 | Supabase DEV custom SMTP (`smtp.hostinger.com:465`, `accounts@`) | ✅ | Saved; emails sending |
| 0.4 | Real mode, env complete | ✅ | `/api/health` → 200 |
| 0.5 | Auth email delivered | ✅ | Arrived in Gmail Inbox, 4 s |
| 0.6 | Deliverability | ✅ | SPF PASS, DKIM PASS (`d=resettosovereignty.com`), DMARC PASS |
| 0.7 | Magic link → signed in | ✅ | Lands on `/account` |
| 0.8 | Profile created by trigger | ✅ | `profiles` row with role `member` |
| 0.9 | Inbound mail (MX) | ✅ | Reply from Gmail landed in `accounts@` webmail |
| 0.10 | Member library loads live data | ✅ | After the PGRST201 fix |
| 0.11 | Sample catalogue seeded (DEV) | ✅ | 3 tiers × 2 modules × 6 lessons, 1 preview each, prices 49/99/199 GBP (sample) |
| 0.12 | Brevo removed from code | ✅ | `lib/email` (nodemailer → Hostinger); typecheck, lint, 928 tests pass |
| 0.13 | Spam score (mail-tester) | ⏸ | Skipped; 0.6 covers it |

## 1. Fixes made, not committed yet

Commit these together on a branch (e.g. `chore/email-hostinger`) after `pnpm typecheck && pnpm lint && pnpm test && pnpm check-terms`:

| Item | Files | Why |
|---|---|---|
| 🔧 Brevo → Hostinger SMTP | `lib/email/*`, `lib/services/alerts.ts`, `lib/env.ts`, `.env.example`, tests, PLAN.md, DECISIONS.md (D48), `package.json`, lockfile | Brevo account kept being paused |
| 🔧 Removed `export const runtime='nodejs'` | `app/auth/confirm/route.ts`, `app/auth/callback/route.ts` | Not allowed with `cacheComponents`; Node is already the default |
| 🔧 Ambiguous embed | `lib/backend/catalog.ts` (`tier_prices!tier_prices_tier_id_fkey`), `tests/catalog-live.test.ts` | PGRST201: two FKs between `tiers` and `tier_prices`; broke library **and** `/courses` |
| 🔧 Cache invalidation (agent running) | `app/api/revalidate`, `0013_cache_invalidation.sql`, `cacheLife('content')`, `scripts/cache-refresh.mjs` | SQL/dashboard edits never cleared the cache |

Before committing: check that `pnpm-lock.yaml` resolves `nodemailer@10.6.4` from the npm registry.

## 2. Notes and lessons (keep for handover)

- **Supabase email templates must be the repo ones** (`supabase/templates/*.html`), pasted into **every** Supabase project. Supabase's defaults send links that `/auth/confirm` rejects (it shows "expired").
- **Links go to the signup address, not `accounts@`.** `accounts@` is the sender only.
- **Never edit catalogue content with SQL in production.** Use the admin (it calls `updateTag`). After 0013, SQL edits invalidate too, but the admin is still the supported path.
- **Email limits are per mailbox.** The free Hostinger mailbox trial is 100/day; paid Business Starter is 1,000/day. DEV and PROD share the mailboxes, so their limits are shared. Before launch, add a `dev@` mailbox for DEV Supabase.
- **The free email trial ends** after its term, or when the hosting expires (2027-11-11). Put a reminder in the calendar.
- **CSP is report-only.** The console warnings don't block anything. Tidy before launch (Gate 4).
- **The in-memory cache is per process** on Hostinger. Fine for one instance; a restart empties it.

---

## Gate 1 — Finish verifying what's built

### 1A. Cache work (after the agent finishes)
- [ ] Agent report reviewed: Step 0 tag table, tests pass
- [ ] `0013_cache_invalidation.sql` applied in DEV; `select version from private.schema_migrations` shows `0013`
- [ ] `REVALIDATE_SECRET` set in `.env.local`
- [ ] pgTAP test for 0013 passes (rolled-back transaction)
- **Combined check:** change a tier tagline with SQL → `pnpm cache:refresh` → reload `/courses`. The new tagline shows with **no server restart**, and `/account/library` "Explore the tiers" lists all 3 tiers.

### 1B. Member side (live test prompt, debug-port Edge)
- [ ] Run the member live-test prompt; report saved to `docs/reports/member-live-test-<date>.md`
- [ ] Pass A (owns nothing): every public and `/account` route loads with no `[rts …]` errors
- [ ] Pass B (owns Tier 1 via `manual_grant`): library shows Tier 1; tier and lesson pages open; the preview lesson is visible to a non-owner
- [ ] Sign-out ends the session; `/account` then redirects to `/sign-in`
- [ ] Every blank space classified (error swallowed / no empty state / not built / mismatch / layout / media)
- [ ] Known: "Explore the tiers" needs an empty state when there are 0 tiers
- [ ] Fix prompt run for all **bug** rows; re-check

### 1C. Audio playback (needs R2)
- [ ] R2 DEV buckets + keys in `.env.local` (`R2_*`); `/api/health` still 200
- [ ] Upload one MP3 through admin to a sample lesson and one free audio track
- **Combined check:** as the member with Tier 1, play the lesson: it plays, the signed URL works, and the position is saved after reload (resume). The free track plays signed out. A Tier 2 lesson is refused.

### 1D. Staff / admin (minimum before Cal, because coaching settings live in admin)
- [ ] Promote your staff email: `update public.profiles set role='owner' where email='…';`
- **Combined check (= old T1 step 5):** request a magic link → `/admin` opens → **new-device alert email arrives from `alerts@`** (this proves `lib/email` + `alerts@` SMTP + `note_staff_device`) → a member account opening `/admin` gets `/staff-only`
- [ ] Edit one page's copy in admin → publish → the public page updates (proves `updateTag`)
- [ ] Set a tier price in admin (owner only) → `/courses` shows the new price
- ⏸ Assistant role, team management, activity log: after launch-critical flows

**Gate 1 exit:** 1A–1D ticked, fixes committed and merged to `main`.

---

## Gate 2 — Cal.com coaching (Sprint 5.13)

Decision (4 Dec, still open): **Cal.com's own Stripe payment on the event** (recommended; matches PLAN.md 5.13). Coaching is paid before a session can be booked. Currency GBP.

### Setup (you, in the client's accounts)
- [ ] ❓ Confirm the decision with G10 or the client: Cal.com Stripe payment (recommended) vs a custom checkout + single-use link
- [ ] Cal.com account owned by the client (you set it up); 2FA on
- [ ] Event type "1:1 coaching": duration, buffers, minimum notice, availability, **time zone**
- [ ] Cal.com **Stripe app** connected to the **client's** Stripe account; price in GBP; payment required to confirm
- [ ] ❓ Cal.com plan supports paid events and your branding needs (check current Cal.com pricing)
- [ ] Booking emails: Cal.com sends them from its own system. Confirm the wording and that the client's notification address is right.
- [ ] `NEXT_PUBLIC_CAL_LINK` set (default event); the admin CMS link overrides it
- [ ] Coaching page copy matches the client's verbatim text ("Book for 1 on 1 coaching…")

### Combined check (Stripe **test mode** in Cal.com)
- [ ] Book from the site's Coaching page as a participant → pay with test card `4242 4242 4242 4242` → the booking is confirmed only **after** payment → the participant and client confirmation emails arrive → the event appears in the client's calendar
- [ ] An unpaid or abandoned payment does **not** create a confirmed booking
- [ ] Assistant can change coaching settings/links in admin, but can't publish (per v1.1)

**Gate 2 exit:** test booking paid and confirmed end to end; Cal.com switched to live payments **only in Gate 4**.

---

## Gate 3 — Stripe course purchases (Sprints 5.11 checkout, 5.12 webhook)

### Setup
- [ ] You're added to the client's Stripe as a **Developer** team member
- [ ] **Test mode** keys in `.env.local`: `STRIPE_SECRET_KEY` (`sk_test_…`), `STRIPE_WEBHOOK_SECRET` (`whsec_…` from the Stripe CLI)
- [ ] Stripe Tax on; GBP; no refunds at launch (policy page says so)
- [ ] Products/prices: created by the app's 5.11 code from the tier prices (`stripe_price_id`). ❓ Confirm the sync direction in the 5.11 implementation.
- [ ] Local webhook: `stripe listen --forward-to localhost:3000/<webhook route>` (❓ route name from 5.12 code)
- [ ] `ALERT_EMAIL_TO` set (dispute alerts go there)

### Combined check (one purchase proves the chain)
- [ ] Signed-in member buys Tier 2 with `4242 4242 4242 4242` → Stripe Checkout (GBP + tax shown) → back on the site → **webhook** marks the `purchases` row `paid` → an `entitlements` row (`source=purchase`) is created → the library shows Tier 2 → a Tier 2 lesson plays
- [ ] **Idempotency:** resend the same event (`stripe events resend <id>`) → no duplicate purchase or entitlement
- [ ] **3-D Secure:** `4000 0025 0000 3155` completes after the challenge
- [ ] **Decline:** `4000 0000 0000 0002` → no purchase, no access, a clear message
- [ ] **Signed out:** clicking purchase sends you to sign-in, then back to checkout
- [ ] **Already owned:** the purchase button is hidden or blocked for an owned tier
- [ ] **Dispute:** trigger a test dispute → access paused → dispute alert email from `alerts@` to `ALERT_EMAIL_TO`
- [ ] Purchase history shows on `/account`
- [ ] Owner changes a tier price → the new Stripe price is used; old purchases are unaffected

**Gate 3 exit:** all of the above in test mode, committed and merged.

---

## Gate 4 — Go-live

### Infrastructure
- [ ] Supabase **PROD** project: migrations 0000 → latest applied in order; pgTAP tests pass
- [ ] PROD: custom SMTP (`accounts@`), **repo email templates pasted**, Site URL `https://resettosovereignty.com`, redirect `https://resettosovereignty.com/**` (no localhost), Google provider if used
- [ ] PROD Vault secrets for 0013 (`rts_revalidate_url`, `rts_revalidate_secret`)
- [ ] R2 PROD buckets + scoped token
- [ ] Hostinger Node.js app: all env vars set in hPanel, `DEPLOY_TARGET=production` at **build and runtime**, mocks/review unset
- [ ] **R-02 closed** (`DEPLOY_TARGET=local` can't reach a host)
- [ ] Wix DNS: the site's A/CNAME records point to Hostinger; email records stay as they are; SSL active
- [ ] `TRUSTED_PROXY_HOPS` confirmed for Hostinger
- [ ] CSP moved from report-only to enforced, with no violations

### Email
- [ ] DEV Supabase moved to a `dev@` mailbox (protects the production sending limit)
- [ ] ❓ Upgrade to paid Business Starter (1,000/day) or keep free (100/day). G10's decision.
- [ ] Remaining mailboxes: `ceo@`, `support@`, `billing@`, 5th TBD; forwarders as needed
- [ ] Brevo: keys revoked, account closed

### Payments
- [ ] Stripe **live** keys + live webhook secret in Hostinger; live webhook endpoint registered
- [ ] Cal.com switched to **live** Stripe payments
- [ ] One real low-value purchase and one real booking by you, then refunded or cancelled manually

### Content and client
- [ ] Sample data removed (cleanup SQL), real tiers/lessons/audio entered **through the admin**
- [ ] The client's copy verbatim; no placeholder film (still image until G10's film is final)
- [ ] Legal pages reviewed by the client
- [ ] Tutorial (5.14) for the client: editing, lessons, audio, prices, coaching

### Production smoke run (one pass)
- [ ] Sign up on the live domain → email (headers PASS) → signed in → purchase Tier 1 (live, then refund) → library → play → resume on another device → book coaching → sign out
