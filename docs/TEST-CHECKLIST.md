# Reset to Sovereignty — Launch Checklist

**Status as of 14 Dec 2026** (order since D51: Phase A → images → visual editor → Cal.com → Stripe → go-live; see PLAN.md §1a). Environment: local (`DEPLOY_TARGET=local`, mocks and review off) against Supabase **DEV**.
**Source of truth for sprints:** `PLAN.md` §1a and §3 Phase 5. **Decision for this order:** `docs/DECISIONS.md` D49.

**Order of work (D49):**
1. **Gate 1:** verify what's built
2. **Gate 2:** Cal.com (5.13)
3. **Gate 3:** Stripe + account deletion (5.11, 5.12, 5.12a)
4. **Gate 4:** images + visual site editor (5.6, 5.7, 5.7a)
5. **Gate 5:** tutorial + go-live (5.14)

Don't start a gate until the gate before it is ticked. Each gate ends in **one combined run** where a single pass proves several things, so you don't test at every step.

Legend: ✅ verified · 🔧 fixed, needs commit · ⬜ to do · ⏸ deferred · ❓ unknown / to confirm · 👤 Samuel's manual step

---

## Progress

Phase 5 sprints needed for launch (5.9b, automatic transcripts, comes after launch):

| Status | Sprints | Count |
|---|---|---|
| ✅ Done | 5.1 env/logging · 5.2 DB + RLS · 5.3 member auth (A code; B deliverability done 10 Dec) · 5.4 staff sign-in · 5.5a content in DB · 5.5b site copy · 5.5c live catalogue · 5.8 audio upload · 5.9a manual transcripts · 5.10 playback + progress | **10** |
| ⬜ Not started | 5.6 image upload (images are still the A1 mock: `lib/services/media.ts` TODOs, no sharp, no media tables) · 5.7 image serving/slots · 5.7a visual site editor · 5.11 Stripe checkout · 5.12 webhooks/disputes · 5.12a account deletion · 5.13 Cal.com · 5.14 tutorial | **8** |

**10 of 18 launch sprints = 56%.** Overall readiness (design, backend, email/DNS, verification, go-live infrastructure): **about 55%.**

Until 5.6 and 5.7 are done, live mode shows the **default images** everywhere, and the client can't change them.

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
| 0.8 | Profile created by trigger | ✅ | `profiles` row, role `member` |
| 0.9 | Inbound mail (MX) | ✅ | Reply from Gmail landed in `accounts@` webmail |
| 0.10 | Member library loads live data | ✅ | After the PGRST201 fix |
| 0.11 | Sample catalogue seeded (DEV) | ✅ | 3 tiers × 2 modules × 6 lessons, 1 preview each, prices 49/99/199 GBP (sample) |
| 0.12 | Brevo removed from code | ✅ | `lib/email` (nodemailer → Hostinger); typecheck, lint, 928 tests pass |
| 0.13 | Spam score (mail-tester) | ⏸ | Skipped; 0.6 covers it |

## 1. Fixes made, not committed yet

Gate 1 prompt **Phase 0** commits these on branch `gate-1`:

| Item | Files | Why |
|---|---|---|
| 🔧 Brevo → Hostinger SMTP | `lib/email/*`, `lib/services/alerts.ts`, `lib/env.ts`, `.env.example`, tests, PLAN.md, DECISIONS.md (D48), `package.json`, lockfile | The Brevo account was paused twice |
| 🔧 Removed `export const runtime='nodejs'` | `app/auth/confirm/route.ts`, `app/auth/callback/route.ts` | Not allowed with `cacheComponents`; Node is already the default |
| 🔧 Ambiguous embed | `lib/backend/catalog.ts` (`tier_prices!tier_prices_tier_id_fkey`), `tests/catalog-live.test.ts` | PGRST201: two FKs between `tiers` and `tier_prices`; broke the library **and** `/courses` |
| 🔧 Docs | `docs/TEST-CHECKLIST.md`, PLAN.md §1a, DECISIONS.md D48 (amended) + D49 | Status and launch order |
| 🔧 Cache invalidation (built, awaiting 👤 checks) | `app/api/revalidate`, `lib/revalidate.ts`, `0013_cache_invalidation.sql` (+ rollback, pgTAP), `cacheLife('content')`, `scripts/cache-refresh.mjs`, `REVALIDATE_SECRET`, PLAN.md, D50 | SQL/dashboard edits never cleared the cache |

## 2. Notes and lessons (keep for handover)

- **Supabase email templates must be the repo ones** (`supabase/templates/*.html`), pasted into **every** Supabase project. Supabase's defaults send links that `/auth/confirm` rejects (it shows "expired"). The templates are generated: edit `scripts/email-templates.mjs`, run `node scripts/email-templates.mjs`, then paste again. Their header images load from the live site (`/email/*.jpg`, JPEG because Outlook can't show WebP; the WebP originals are in `public/headers/`). The branded templates (D52) are pasted in PROD and verified by 👤 on 14 Dec 2026.
- **Links go to the signup address, not `accounts@`.** `accounts@` is the sender only.
- **Never edit catalogue content with SQL in production.** Use the admin (it calls `updateTag`). After 0013, SQL edits invalidate too, but the admin is the supported path.
- **Email limits are per mailbox.** The free trial is 100/day; paid Business Starter is 1,000/day. DEV and PROD share the mailboxes, so their limits are shared. Before launch, add a `dev@` mailbox for DEV Supabase.
- **The free email trial ends** after its term, or when the hosting expires (2027-11-11). Put a reminder in the calendar.
- **CSP is report-only.** The console warnings don't block anything. Enforce before launch (Gate 5).
- **The in-memory cache is per process** on Hostinger. Fine for one instance; a restart empties it.
- **`BACKEND_SPRINT` in `lib/env.ts` says `'5.8'`** but 5.9a and 5.10 are committed. Raise it after checking that no variable required from 5.9a or 5.10 is missing (Gate 1, 1E).
- **Images are mocked in live mode** until 5.6 and 5.7 (Gate 4). The defaults show; uploads don't persist.

---

## Gate 1 — Finish verifying what's built

Run with the **Gate 1 agent prompt** (phases 0–4, with stop points). 👤 items are yours.

### 1A. Cache invalidation (prompt Phase 1)
- [ ] Agent report reviewed: tag map table, tests pass
- [ ] 👤 `0013_cache_invalidation.sql` applied in DEV; `select version from private.schema_migrations` shows `0013`
- [ ] 👤 `REVALIDATE_SECRET` in `.env.local`; `pnpm dev` restarted
- [x] 👤 pgTAP test for 0013 passes (rolled-back transaction) — passed in the DEV SQL Editor, 14 Dec 2026
- ✅ **Combined check 👤:** `update public.tiers set tagline='Cache test '||now()::time where slug='tier-1';` → `pnpm cache:refresh` → `/courses` shows the new tagline with **no restart**, and `/account/library` "Explore the tiers" lists 3 tiers
  - Evidence (agent, 10 Dec, DOM via CDP): `/courses` showed "Cache test 19:58:11.216839" (= DB value) on the first reload, no restart; `/account/library` "Explore the tiers" lists Tier 1 — Foundations, Tier 2 — Deepening, Tier 3 — Sovereignty (sample), links `/courses/tier-1..3`; no non-CSP console errors

### 1B. Member side (prompt Phases 2–3; debug-port Edge)
- [x] Report saved: `docs/reports/member-live-test-<date>.md`
  - Evidence: `docs/reports/member-live-test-2026-12-10.md` (commit 8aa82f4)
- [x] Pass A (owns nothing): every public and `/account` route loads with no `[rts …]` errors
  - Evidence: all routes 200 at 393×852 and 1440×900, no `[rts …]` lines in `.next/dev/logs` (report § Pass A)
- [x] Pass B (owns Tier 1 via `manual_grant`): library shows Tier 1; tier and lesson pages open; the preview lesson is visible to a non-owner
  - Evidence: grant created and deleted by the agent; library lists Tier 1, owned lesson plays, Tier 2 paid lessons locked, previews open for the visitor (report § Pass B; 0 entitlements left)
- [x] Sign-out ends the session; `/account` then redirects to `/sign-in`
  - Evidence: after sign-out `/account` → `/sign-in` (DOM URL check, 10 Dec)
- [x] Every blank space classified; categories 1, 2, 4 and 5 fixed (incl. "Explore the tiers" empty state); 3 (not built) and 6 (media) listed
  - Evidence: S1–S5 classified; S3/S4 (cat. 2) fixed with an empty state or hidden section, S2 guarded (B2), S5 listed as not built (commit f784d97; `tests/empty-states.test.tsx`)
- [x] New copy strings flagged for the client's approval (her copy is verbatim)
  - Evidence: `courses.empty`, `courses.checkout.none.heading`, `courses.checkout.none.body` in `lib/copy.ts` with `pending: AWAITING_APPROVAL`
- [ ] Re-check of the fixed routes appended to the report
  - Visitor side measured after B1 (1 server-action POST per tier/lesson page, 1.7–2.6 s, was 10–11 POSTs and 7–9 s); signed-in Pass A/B re-check waits for the Edge window to be signed in again

### 1C. Audio playback (prompt Phase 4 gives the steps)
- [ ] 👤 R2 DEV buckets + keys in `.env.local` (`R2_*`); `/api/health` still 200
- [ ] 👤 Upload one MP3 through the admin to a sample lesson, and one free audio track
- ✅ **Combined check 👤:** the member with Tier 1 plays the lesson → it plays → the position is saved after reload (resume); the free track plays signed out; a Tier 2 lesson is refused
  - Evidence (agent, 10 Dec, files placed with the service role, not the admin): Tier 1 lesson played, position saved at 19 s and shown as resume 00:19 after reload, free track `audio-trial-1` played signed out, Tier 2 lesson refused. The admin upload screen above is still 👤. Paths and checks: `docs/reports/gate1-phase4-prep-2026-12-10.md`

### 1D. Staff / admin minimum (coaching settings live in admin, so this comes before Cal)
- [x] 👤 Promote a **separate** staff email (not the debug-port member): `update public.profiles set role='owner' where email='…';`
  - Evidence: done 14 Dec 2026 in PROD (service role); the owner account opens `/admin`
- **Combined check 👤:** magic link → `/admin` opens → **new-device alert email arrives from `alerts@`** (this proves `lib/email` + `alerts@` SMTP + `note_staff_device`) → a member opening `/admin` gets `/staff-only`
- [x] 👤 Edit one page's copy in admin → publish → the public page updates (`updateTag`)
  - Evidence: Admin → Site text, verified live by 👤 on 14 Dec 2026 (D51)
- [x] 👤 Staff are always sent to admin: `/account` and `/account/library` go to `/admin` (D52). Verified live 14 Dec 2026
- [x] 👤 Admin menu on phone and tablet: the header hamburger lists the admin areas; the desktop sidebar shows from 1024 px (D52). Verified live 14 Dec 2026
- [ ] 👤 Set a tier price in admin (owner only) → `/courses` shows the new price
- ⏸ Assistant role, team management, activity log: covered in Gate 4 with the editor

### 1E. Housekeeping
- [x] `BACKEND_SPRINT` raised to `'5.10'` once the env check passes
  - Evidence: no var tagged 5.9a/5.10; `TRANSCRIBE_*` (5.9b, post-launch) set to optional so 5.10 doesn't require them; local `/api/health` → 200; env/health tests pass (Phase 4 report § 1E)
- [ ] Gate 1 commits merged to `main`

**Gate 1 exit:** 1A–1E ticked.

---

## Gate 2 — Cal.com coaching (Sprint 5.13)

Decision still open (4 Dec): **Cal.com's own Stripe payment on the event** (recommended; matches PLAN.md 5.13). Coaching is paid before a session can be booked. GBP.

### Setup 👤
- [ ] ❓ Confirm with G10 or the client: Cal.com Stripe payment (recommended) vs a custom checkout + single-use link
- [ ] Cal.com account owned by the client (you set it up); 2FA on
- [ ] ❓ The Cal.com plan supports paid events and the branding needed (check current Cal.com pricing)
- [ ] Event type "1:1 coaching": duration, buffers, minimum notice, availability, **time zone**
- [ ] Cal.com **Stripe app** connected to the **client's** Stripe; price in GBP; payment required to confirm
- [ ] Booking emails come from Cal.com's own system. Check the wording and the client's notification address.
- [ ] `NEXT_PUBLIC_CAL_LINK` set (default event); the admin CMS link overrides it
- [ ] Coaching page copy matches the client's verbatim text

### Combined check (Cal.com in Stripe **test mode**)
- [ ] Book from the site's Coaching page → pay with `4242 4242 4242 4242` → confirmed **only after** payment → participant + client emails arrive → the event appears in the client's calendar
- [ ] An abandoned payment does **not** create a confirmed booking
- [ ] An assistant can change coaching settings/links in admin, but can't publish

**Gate 2 exit:** a paid test booking confirmed end to end. Live payments are switched on only in Gate 5.

---

## Gate 3 — Stripe purchases + account deletion (5.11, 5.12, 5.12a)

### Setup 👤
- [ ] You're added to the client's Stripe as a **Developer**
- [ ] **Test mode** keys in `.env.local`: `STRIPE_SECRET_KEY` (`sk_test_…`), `STRIPE_WEBHOOK_SECRET` (`whsec_…` from the Stripe CLI)
- [ ] Stripe Tax on; GBP; no refunds at launch (the policy page says so)
- [ ] ❓ Price sync direction as built in 5.11 (`tier_prices.stripe_price_id`)
- [ ] Local webhook: `stripe listen --forward-to localhost:3000/<webhook route>` (❓ route name from the 5.12 code)
- [ ] `ALERT_EMAIL_TO` set (dispute alerts go there)

### Combined check: purchase (one purchase proves the chain)
- [ ] Member buys Tier 2 with `4242 4242 4242 4242` → Checkout (GBP + tax) → back on the site → the webhook marks `purchases` as `paid` → `entitlements` (`source=purchase`) → library shows Tier 2 → a Tier 2 lesson plays
- [ ] **Idempotency:** `stripe events resend <id>` → no duplicate purchase or entitlement
- [ ] **3-D Secure:** `4000 0025 0000 3155` completes after the challenge
- [ ] **Decline:** `4000 0000 0000 0002` → no purchase, no access, a clear message
- [ ] **Signed out:** purchase → sign in → back to checkout
- [ ] **Already owned:** purchase hidden or blocked
- [ ] **Dispute:** a test dispute → access paused → alert email from `alerts@` to `ALERT_EMAIL_TO`
- [ ] Purchase history on `/account`
- [ ] A price change → the new Stripe price is used; old purchases are unaffected

### Combined check: account deletion (5.12a)
- [ ] A member with a test purchase deletes their account → signed out → can't sign in as before → personal data removed per policy → purchase/financial records kept as Stripe and tax rules require (❓ confirm against the 5.12a spec) → an owner can't be deleted this way

**Gate 3 exit:** all of the above in test mode, committed and merged.

---

## Gate 4 — Images + visual site editor (5.6, 5.7, 5.7a)

The client's requirement (4 Dec): she edits **every** text and image herself, on the real page, with a Site → Page → Section → Field stack.

### 5.6 + 5.7 combined check
- [x] 👤 Migration(s) for `media_assets` / `image_slots` applied in DEV; pgTAP passes — 0014 applied in DEV; 0014 and 0013 pgTAP passed in the Supabase SQL Editor, 14 Dec 2026
- [x] 👤 R2 CORS set on both buckets (audio and images) for the site origin — 14 Dec 2026
- [x] 👤 `scripts/r2-presign-check.ts` against the DEV images bucket: signed PUT 200; one byte more and another Content-Type both 403 `SignatureDoesNotMatch` — 14 Dec 2026 (D53)
- [ ] Upload a JPEG in Admin → Images → stored in R2 as WebP variants (no original served) → draft saved → **publish page** (owner) → the public page shows it with no restart → it survives a server restart
- [ ] SVG, oversize and fake-extension files are refused; EXIF stripped
- [ ] Avatar upload at sign-up and Account persists; another member can't overwrite it
- [ ] An asset in use can't be deleted: Images → History → **Delete** (owner only) names the slots that use it; an unused one disappears from the list
- [ ] After a successful upload, `originals/<id>` is gone from the images bucket; only `variants/<id>/` (site) or `avatars/<id>/` (profile photo) remain
- [ ] A profile photo is served from `/img/a/<id>/<w>.webp` (`Cache-Control: private`); replace or remove it → the old address returns 404 within a day (browser cache) and its `avatars/<id>/` objects are deleted
- [ ] Six uploads started at once: the sixth is refused ("Too many uploads are still in progress…")
- [ ] Empty a required text on the Home page in Site text, then **Publish page** from Images → the publish is refused and the bar links to that field
- [ ] `POST /api/cron/images-sweep` with the DEV `CRON_SECRET` returns counts; without the header or with a wrong token → 401; with `CRON_SECRET` unset → 404
- [ ] Upload limits (`trg_10_limit`): a member's 21st upload in an hour is refused; the owner's 21st is allowed and the 61st refused; a sixth open upload is refused for both

### 5.7a combined check (visual editor)
- [ ] The owner opens a page in the editor → the real page renders in the iframe (draft mode, staff only) → edit a text and an image → autosaved draft → desktop/mobile toggle works → **Publish page** → visitors see it; other pages are unchanged
- [ ] Restore an earlier revision
- [ ] An assistant can edit drafts but can't publish
- [ ] The public site with the draft cookie but no staff session shows **published** content only
- [ ] Visitors cause no DB queries for copy (cached per page)

**Gate 4 exit:** the client could change every text and image (except logos) without you.

---

## Courses admin rework (D54) — release order

Do these in order. 0018 (drop the old `r2_key` columns and the triggers that keep them in step) is a later, separate step and is not written yet.

- [x] 👤 Apply `supabase/migrations/0016_audio_files.sql` in DEV (SQL Editor): applied; the backfill found 4 files, 15 Dec 2026
- [ ] 👤 Run `supabase/tests/0016_audio_files.test.sql` in DEV: 67 passing
- [ ] 👤 Run `supabase/tests/0010_audio_uploads.test.sql` in DEV: 30 passing (case 29 now allows for 0016)
- [x] 👤 Apply `supabase/migrations/0017_audio_file_delete.sql` in DEV, then run `supabase/tests/0017_audio_file_delete.test.sql`: 13 passing — applied and passed, 15 Dec 2026
- [ ] Run `pnpm db:types` and commit the result if it differs from the hand-edited `lib/database.types.ts`
- [ ] Deploy to Hostinger
- [ ] By hand: `/admin/courses` shows three tier cards with status, price, counts and "needs attention" → Open tier → module flags are right; Move up/down and drag both reorder → Open module → pick a lesson → **Choose from library** → search, **Load more**, "Used in…" → **Use** → **Save lesson** → "Lesson saved", "Saved · just now"
- [ ] Attach the same file to a second draft lesson: an approved transcript from the first comes in as a **draft**, not approved
- [ ] As an assistant: attach a file to a draft lesson works; a live lesson's audio can't be changed; there's no free-preview toggle, tier status or price control
- [ ] **Upload new** from the picker: the file appears in the library and is attached on save
- [ ] Free audio: open a draft track → the audio card shows its file → **Choose from library** → **Use** → **Save changes** → "Audio saved", "Saved · just now". As an assistant on a live track, the card says only the owner can change its file
- [ ] As the owner, in the picker: **Delete** shows only on unused files → the confirm names the file → it leaves the list and its object is gone from the audio bucket. A file in use has no Delete; an assistant sees none
- [ ] Lessons and free audio that existed before 0016 still play for members and visitors
- [ ] At phone width (360 px) each screen is one column, with no sideways scroll

---

## Gate 5 — Tutorial + go-live (5.14)

### Infrastructure 👤
- [ ] Supabase **PROD**: migrations 0000 → latest applied in order; pgTAP passes
- [ ] PROD: custom SMTP (`accounts@`), **repo email templates pasted**, Site URL `https://resettosovereignty.com`, redirect `https://resettosovereignty.com/**` (no localhost), Google provider if used
- [ ] PROD Vault secrets for 0013 (`rts_revalidate_url`, `rts_revalidate_secret`)
- [ ] R2 PROD buckets + scoped token
- [x] R2 images bucket **lifecycle rule**: prefix `originals/`, delete objects 1 day after upload (D53). Finalise deletes each original itself; the rule catches the ones it couldn't — set 14 Dec 2026
- [ ] **Image sweep on hPanel cron (D53)**, every 15 minutes. hPanel cron jobs run in UTC (irrelevant for `*/15`), get **none** of the app's environment variables, and are stopped after 30 minutes. The app sleeps when idle; the POST wakes it, and the script waits up to 60 s. The sweep is safe to repeat, so a missed run is caught by the next one.
  1. **Secret file**, outside the deploy directory (a redeploy must never replace or publish it). Over SSH, in the account's home directory:
     ```sh
     mkdir -p ~/.secrets && chmod 700 ~/.secrets
     (umask 077 && openssl rand -hex 32 > ~/.secrets/rts-cron-secret)
     chmod 600 ~/.secrets/rts-cron-secret
     ```
     The script refuses the file if group or others can read it.
  2. **`CRON_SECRET`** in hPanel → the Node.js app's environment variables: the same value (`cat ~/.secrets/rts-cron-secret` once, copy it, clear the terminal). Restart the app. Without it the route answers 404 and nothing is swept.
  3. **Find Node's path** for the cron line: over SSH, `command -v node` (or `ls /opt/alt/alt-nodejs*/root/usr/bin/node`). Use an absolute path; cron has no `PATH` from your shell. Node 18 or later.
  4. **Run it once by hand** with the exact command from step 5 (without the `>>` part) and check `echo $?` is `0`. It prints one line: `2026-12-14T10:15:00.000Z images-sweep {"expired":0,"stuck":0,"cleaned":0,"failed":0}`.
  5. **hPanel → Advanced → Cron Jobs → Custom**, schedule `*/15 * * * *` (minute `*/15`, every hour, day, month and weekday), command, on one line, with the placeholders filled in:
     ```
     <NODE> /home/<USER>/<DEPLOY_DIR>/scripts/cron-images-sweep.mjs /home/<USER>/.secrets/rts-cron-secret https://resettosovereignty.com/api/cron/images-sweep >> /home/<USER>/logs/images-sweep.log 2>&1
     ```
     `<NODE>` is the path from step 3, `<USER>` the hosting account's user (`u` and digits, as in `pwd` over SSH), `<DEPLOY_DIR>` the app's directory under it. Create `~/logs` first (`mkdir -p ~/logs`). The secret is read from the file, never written on the command line, so it doesn't appear in hPanel or a process list.
  6. **Reading the output.** Each run appends one line to `~/logs/images-sweep.log` (`tail -n 20 ~/logs/images-sweep.log`); hPanel's Cron Jobs list can also show a job's last output. Exit codes: `0` swept; `1` the route answered non-2xx (`HTTP 401` = the file doesn't match `CRON_SECRET`; `HTTP 404` = `CRON_SECRET` unset or the URL is wrong; `HTTP 500` = the sweep failed, see the app log); `2` bad arguments or secret file (including "readable by group or others": `chmod 600`); `3` network error or no answer in 60 s. A steadily rising `failed` count means R2 deletes are failing: check the R2 token. Trim the log now and then (`: > ~/logs/images-sweep.log`).
- [ ] **`node_modules` installed on the Linux host** (`pnpm install --frozen-lockfile` there, then `pnpm build`), never uploaded from Windows: sharp needs its Linux binary (`@img/sharp-linux-x64`, glibc). `pnpm-workspace.yaml` `supportedArchitectures` keeps it installable from Windows too
- [ ] Hostinger Node.js app: env vars in hPanel; `DEPLOY_TARGET=production` at **build and runtime**; mocks/review unset
- [ ] **R-02 closed** (`DEPLOY_TARGET=local` can't reach a host)
- [ ] Wix DNS: the site's A/CNAME → Hostinger; email records untouched; SSL active
- [ ] `TRUSTED_PROXY_HOPS` confirmed for Hostinger
- [ ] CSP enforced with no violations
- [ ] Route shell reads `params` outside Suspense (B3) + not-found pages return 200 (R2): restructure `makeRoute` and verify real 404s on a production build

### Email 👤
- [ ] **Live sign-up round trip after every deploy or Auth setting change** (14 Dec 2026: `npm test` passed while the live link pointed at `localhost:3000`). On the live domain, sign up with a throwaway inbox (e.g. mail.tm). Check: the email arrives; its link starts `https://resettosovereignty.com/auth/confirm`; clicking it lands on the library, not `/sign-in?expired=1`; the user shows as confirmed in Supabase → Users. Then delete the test user.
- [ ] DEV Supabase moved to a `dev@` mailbox
- [ ] ❓ Paid Business Starter (1,000/day) or free (100/day). G10's decision.
- [ ] Remaining mailboxes: `ceo@`, `support@`, `billing@`, 5th TBD; forwarders
- [ ] Brevo keys revoked, account closed

### Payments 👤
- [ ] Stripe **live** keys + live webhook secret in Hostinger; live endpoint registered
- [ ] Cal.com on **live** Stripe payments
- [ ] One real low-value purchase and one real booking by you, then refunded or cancelled

### Content and client
- [ ] Sample data removed (cleanup SQL in DEV; PROD starts clean); real content entered **through the admin**
- [ ] The client's copy verbatim; still image until G10's film is final
- [ ] Legal pages approved by the client
- [ ] Palette confirmed with the client (earthy brown on light brown; check WCAG AA)
- [ ] Mobile pass checked on her phone
- [ ] Tutorial (5.14): editor, lessons, audio, transcripts, prices, coaching

### Production smoke run (one pass)
- [ ] Sign up on the live domain → email (headers PASS) → signed in → buy Tier 1 (live, then refund) → library → play → resume on another device → book coaching → change one text in the editor and publish → sign out
