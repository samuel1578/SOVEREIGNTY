# Gate 1 summary — 10 Dec 2026

## For Samuel (technical)

### Commits on `gate-1` since `07702d8` (pushed)
| Hash | Message |
|---|---|
| 7086cdc | chore: email via Hostinger SMTP, auth route + catalog embed fixes |
| e4736ed | feat: database-driven cache invalidation (0013) |
| 6e9993a | docs: Gate 1A combined check verified |
| 6a21e03 | chore: track docs/reports |
| 8aa82f4 | docs: member live test report (Gate 1B) |
| f784d97 | fix: member live-test findings + empty states |
| e46f3ce | perf: one server action per page (B1) |
| 1cbc766 | chore: BACKEND_SPRINT 5.10 |
| 4c0437d | docs: Gate 1 Phase 4 report, re-check, checklist evidence |

All commits passed `pnpm typecheck && pnpm lint && pnpm test && pnpm check-terms`. The last full run had 54 test files: 970 passed and 7 todo.

### What Gate 1 verified
- **1A, cache invalidation (0013):** a tagline edited in the DB showed on `/courses` on the first reload after `pnpm cache:refresh`, with no restart. "Explore the tiers" in the library lists all 3 tiers. The DOM was checked through CDP.
- **1B, member side (live DEV, debug-port Edge):** report in `docs/reports/member-live-test-2026-12-10.md`.
  - Pass A: every route returned 200 with no `[rts …]` lines.
  - Pass B (a `manual_grant` that I created and deleted): Tier 1 shows in the library, the owned lesson plays and Tier 2's paid lessons are locked.
  - Previews and the free track play for visitors.
  - After sign-out, `/account` redirects to `/sign-in`.
  - DEV ends with 0 entitlements and 0 progress rows.
- **Fixes:**
  - **B1:** one server action per page. Visitor tier and lesson pages went from 10–11 POSTs and 7–9 s to 1 POST and 1.7–2.6 s (dev build).
  - **B2:** `/checkout/success` with no `session_id` no longer polls and no longer claims a payment went through.
  - **S3/S4:** empty states, or the section is hidden.
  - **New copy:** 3 new copy keys, flagged `AWAITING_APPROVAL`.
- **1C, playback with trial audio** (uploaded to R2 with the service role, not through the admin):
  - The Tier 1 lesson plays, and resume at 00:19 survived a reload.
  - The free track plays when signed out.
  - The Tier 2 lesson is refused.
- **1E:** `BACKEND_SPRINT` is now `'5.10'`. `TRANSCRIBE_*` is optional until 5.9b. Local `/api/health` returns 200.
- **Facts for 1C/1D:** env vars, upload paths, the `r2_key` format, the playback and progress checks, `note_staff_device`, the alert mailbox and the `updateTag` actions, with file:line references. They are in `docs/reports/gate1-phase4-prep-2026-12-10.md`.

### Left for you (👤)
- **1C:**
  - Upload one MP3 through `/admin/courses/tier-1` and one free track through `/admin/audio`.
  - R2 env vars plus `/api/health` returning 200 (agent-side it returns 200 locally).
- **1D:**
  - Promote a separate staff email: `update public.profiles set role='owner' where email='<staff email>';`
  - Sign in with a magic link, then `/admin` → check that the new-device alert arrives from `alerts@` → check that a member opening `/admin` gets `/staff-only`.
  - Edit and publish one page's copy, and set one tier price, and check that the public pages update.
- **1B signed-in re-check:** sign the debug-port Edge window in as the test member. Then I run Pass A/B again, measure POSTs and timings, append them to the report and sign out.
- **1A:** the remaining 👤 ticks (0013 applied, `REVALIDATE_SECRET`, pgTAP).
- Merge `gate-1` into `main`.

### Open decisions
1. **`TRANSCRIBE_*` optional until 5.9b** (done in 1cbc766). Keep it, or reorder the sprints instead.
2. **R4:** when to make `getSiteSettings` read Supabase in live mode. Admin site-settings saves don't reach the public SEO defaults yet.
3. **Approval of the 3 new copy strings** by the client.
4. **Placeholder transcripts and trial audio** on DEV lessons and the track: keep them for demos, or remove them before content entry.
5. **One extra blank-id POST** seen once on `/courses/tier-2`: investigate or ignore.
6. **`private.audit_log` rows** from the test runs were left as instructed.

### Deferred (known)
- **B3 + R2:** the route shell reads `params` outside Suspense, and not-found pages return 200 (soft 404). Listed under Gate 5 Infrastructure.
- **R4:** `getSiteSettings` reads the mock store in live mode. Coaching settings are already live.
- **5.6 and 5.7 (images) not started:** image slots still show the default images.
- **Gate 5 rows:** PROD migrations and Vault secrets, R2 PROD, Hostinger env, DNS, CSP, `TRUSTED_PROXY_HOPS`, email mailboxes and live payments.

## For the client

**What now works for real on the site**
- Sign-up and sign-in emails come from your own domain and arrive in the inbox.
- Members have a course library that shows the tiers they have access to.
- Lessons play. When a member comes back, a lesson picks up where they left off.
- Free audio plays for anyone, without signing in.
- Preview lessons are open to everyone. The other lessons stay locked until a member has access.
- Lesson and tier pages load much faster than before.
- Pages that have nothing to show yet now say so clearly instead of staying blank.

**What is still sample or placeholder**
- The three tiers, their descriptions and their prices are samples.
- The lesson audio and transcripts are a placeholder recording and text.
- The pictures are the default images.
- A few short new messages on the site are waiting for your approval.

**What comes next, in order**
1. Coaching bookings with payment.
2. Course purchases.
3. You being able to change every text and image on the site yourself.
4. Launch.
