# Member live test — 10 December 2026 (Gate 1, checklist 1B)

**Environment.** Local LIVE mode (`DEPLOY_TARGET=local`, mocks and review off), `pnpm dev`, Supabase **DEV** (URL checked against `SUPABASE_PROJECT_REF` before every write), R2 DEV.
**Method.** Playwright over CDP (`http://localhost:9222`) to the debug-port Edge window, in a tab of our own (no other tab touched, no cookies or storage read, no screenshots). DOM only. Service role only for the inventory, the test member's id (looked up from the email shown on `/account`, never printed) and Pass B. Server errors: new `[rts …]` lines in `.next/dev/logs/next-development.log` per route. Console errors exclude the report-only CSP. Blank-space scan at 1440×900 and 393×852, 5 s after load. Media was muted in the test tab.
**Who is "the test member".** The DEV member account signed in to the Edge window (role `member`, no entitlements before the test).

## 1. DEV inventory (before the test)

| Table | Rows | Notes |
|---|---|---|
| profiles | 1 | the test member (`member`) |
| tiers | 3 | tier-1, tier-2, tier-3, all published ("(sample)") |
| tier_prices | 3 | 4900 / 9900 / 19900 pence, all active |
| course_modules | 6 | 2 per tier |
| lessons | 18 | 6 per tier, published; `m1-lesson-1` is the preview of each tier; no audio, no transcripts |
| audio_categories / audio_tracks | 0 / 0 | |
| entitlements, purchases, lesson_progress, audio_progress | 0 each | |
| site_copy, site_settings, contact_messages | 0 each | public copy = code defaults |

**Trial audio added at Samuel's request (kept, not test debris).** `public/media/Audiotrial1.m4a` (6,728,674 bytes, MP4/AAC, 410 s) uploaded to R2 DEV as four objects (one per row, since `r2_key` is unique), each verified by HEAD (200, `audio/mp4`, full length), and attached with the service role (the `trg_20_r2_key` guard only checks `anon`/`authenticated`):

| Row | R2 key | Transcript |
|---|---|---|
| lesson tier-1 / m1-lesson-1 (preview) | `audio/a6cc75cb-644c-4946-a51a-43478e86f16c.m4a` | placeholder, approved |
| lesson tier-1 / m1-lesson-2 (paid) | `audio/e4b126ba-3a7d-421a-bdfa-999ae0df0d6e.m4a` | placeholder, approved |
| lesson tier-2 / m1-lesson-2 (paid, refusal check) | `audio/9bcfe723-0361-4bbd-9186-0bd31a0291b5.m4a` | none |
| new category `trial-audio` ("Trial audio (sample)", published) → new track `audio-trial-1` ("Audio trial 1 (sample)", published) | `audio/4c1dc707-2b64-4493-9bd4-f1b1a6ea4215.m4a` | placeholder, approved |

The transcript text is a marked placeholder ("Sample transcript for testing… not the words of the recording"); no speech-to-text was available. This path bypasses the admin upload screen, so **the admin upload flow (1C step 2) is still a 👤 check**. Then `pnpm cache:refresh` → 204.

## 2. Routes

Status is the document response. All routes rendered; **no new `[rts …]` line in any pass.** "dev-instant" = the Next.js dev console error *"Route … encountered URL data during prerendering or a navigation. `params` … accessed outside of `<Suspense>`"* (bug B3). "Could not validate `instant`" appears on routes that call `notFound()`.

### Pass A — signed in, owns nothing

| Route | Status → final | Console | Failed requests | Notes |
|---|---|---|---|---|
| `/` | 200 `/` | – | – | |
| `/philosophy` | 200 | – | first run: 1 aborted `/_next/image` (navigation) | |
| `/about`, `/listen`, `/courses`, `/coaching`, `/contact` | 200 each | – | – | contact rendered only, not submitted |
| `/sign-in`, `/sign-up` | 200 each | – | – | render only |
| `/privacy`, `/terms`, `/disclaimer`, `/refunds` | 200 each | – | – | |
| `/courses/tier-1`, `/tier-2`, `/tier-3` | 200 each | dev-instant | – | first load: "Explore other tiers" skeleton > 5 s on tier-1 (B1) |
| `/checkout/success` | 200 | – | – | "Confirming your payment…" skeleton, polls forever (row S2) |
| `/guide` | 200 (not-found UI) | could not validate `instant` | – | review-only page; 404 UI with status 200 (risk R2) |
| `/listen/does-not-exist`, `/courses/does-not-exist` | 200 (not-found UI) | could not validate `instant` | – | same |
| `/listen/trial-audio`, `/listen/trial-audio/audio-trial-1` | 200 each | dev-instant | – | |
| `/account`, `/account/library` | 200 each | – | – | library: empty state + "Explore the tiers" lists Tier 1, 2, 3 |
| `/courses/tier-{1,2,3}/learn/m1-lesson-1` (preview) | 200 each | dev-instant | – | player shown; skeleton > 5 s in run 2 (B1) |
| `/courses/tier-1/learn/m2-lesson-1` (paid) | 200 | dev-instant | – | "This lesson is for Tier 1 members… Purchase Tier 1 — £49.00"; skeleton > 5 s in run 2 (B1) |

**Playback, Pass A:** tier-1 preview plays (R2 206, `readyState` 4, 4 s in 7 s); tier-1 paid lesson: no play button, locked text; free track plays (R2 206). Progress rows created (1 lesson, 1 audio) and deleted.

### Pass B — one `entitlements` row, `source='manual_grant'`, tier-1

| Route | Status → final | Console | Notes |
|---|---|---|---|
| `/account`, `/account/library`, `/courses` | 200 each | – | library shows Tier 1 under "My tiers" |
| `/courses/tier-1` | 200 | dev-instant | |
| `/listen/trial-audio/audio-trial-1` | 200 | dev-instant | |
| all six `/courses/tier-1/learn/*` | 200 each | dev-instant | open (owned); 3 of 6 still on skeletons at 5 s (B1) |
| `/courses/tier-2/learn/m1-lesson-1` (preview, not owned) | 200 | dev-instant | visible to a non-owner |
| `/courses/tier-2/learn/m2-lesson-1` / `m1-lesson-2` (paid, not owned) | 200 | dev-instant | locked: "This lesson is for Tier 2 members…", no play button |

**Playback, progress, resume (owned tier-1 / m1-lesson-2):** plays (R2 206, `readyState` 4, 0→18 s over 20 s); after leaving the page `lesson_progress.position_seconds = 19`; on reload the page shows **00:19** with a resume prompt, and the library lists "Lesson 1.2 (sample)" to continue. (In the timed run the first 7 s window showed `readyState` 0 at t=0: a slow start in dev, not a failure.) Free track: `audio_progress` saved at 4 s. Tier-2 paid lesson refused.

### Last: sign-out (UI)

"Sign out" on `/account` → `/`. Then `/account` → **`/sign-in`**, `/account/library` → **`/sign-in`**. Signed out: free track plays (6 s), tier-1 preview plays (7 s), tier-1 paid lesson locked. **The Edge window is now signed out.**

## 3. Blank spaces

Scan: regions ≥ 120 px tall, or cards, sections and grid cells, with no visible text, media or interactive child; skeletons still present after 5 s; broken images. Every default image loaded (no broken image at either size). The first scan counted `<img>` and `<textarea>` elements themselves as empty; that was a scan error, fixed and re-run, and those rows are dropped.

| # | Route(s) | Size | Region | Component (file:line) | Data source | Class |
|---|---|---|---|---|---|---|
| S1 | `/courses/[tier]/learn/*` (all), `/courses/tier-1` "Explore other tiers" | 1440 (and 393 on one lesson) | `section.intro` empty + `.skeleton.sk-player`, `.skeleton.sk-text` after 5–9 s | `Learn` [components/member.tsx:124-129](../../components/member.tsx); `TierGrid` [components/catalog.tsx:184-186](../../components/catalog.tsx) | server actions `getTier`, `getLesson`, `listLessons`, `getEntitlement`, `listModules` via SWR | not 1–6: slow load, **bug B1** |
| S2 | `/checkout/success` | both | `.skeleton.grid3 > .sk-card` under "Confirming your payment…", indefinitely | `Checkout` [components/member.tsx:222-233](../../components/member.tsx) | polls `getEntitlement` every 2 s; no checkout session exists | **3** (not built: Stripe 5.11). After 30 s it says "Your payment went through" without checking any payment (risk R3) |
| S3 | `/account/library` "Explore the tiers" with **0 published tiers** | – | heading over an empty grid | [components/member.tsx:112](../../components/member.tsx) | `listTiers` | **2** (from code; DEV has 3 tiers, so not visible today). Known item |
| S4 | `/courses/[tier]` "Explore other tiers" when no **other** tier is published | – | heading over an empty `.grid3.two` | `TierGrid` [components/catalog.tsx:188](../../components/catalog.tsx), used at [:271](../../components/catalog.tsx) | `listTiers` | **2** (from code) |
| S5 | all image slots (hero, chapters, cards, portraits) | both | default images, not uploaded ones | `SlotImage` / `lib/services/media.ts` (A1 mock in live mode) | mock store | **3** (5.6/5.7 not started) |

No category 1, 4, 5 or 6 regions found.

## 4. Bugs, ranked

| # | Severity | What | Root cause (file:line) |
|---|---|---|---|
| B1 | High (UX) | Tier and lesson pages sit on skeletons for **7–9 s** in dev (signed in). Each lesson page sends **11 server-action POSTs one after another** (~450–650 ms each): `getTier`, `getLesson`, `listLessons`, `listModules` **twice**, plus `getEntitlement`, `getProgress`. | `useIdentity` returns `'visitor'` as the server/hydration snapshot ([components/hooks.ts:16-21](../../components/hooks.ts)), so every SWR key that contains `role` fetches once as visitor and again as member ([member.tsx:124](../../components/member.tsx), [catalog.tsx:184](../../components/catalog.tsx), [catalog.tsx:219](../../components/catalog.tsx); also member.tsx:71, :182, :226). React runs server actions one at a time, so `Promise.all` over 4–5 actions is sequential. Fix direction: no fetch until the identity is known (key `null` while hydrating), and no `role` in keys for role-independent reads. |
| B2 | Medium | `/checkout/success` opened without a purchase waits forever, then claims "Your payment went through" after 30 s. | [components/member.tsx:224-232](../../components/member.tsx): success is "an entitlement exists"; no session id is read. Belongs to 5.11 (Stripe), so it is tracked here, not fixed in Phase 3 unless you want a guard now. |
| B3 | Medium (dev error; navigation speed) | Every dynamic route logs "params accessed outside `<Suspense>`" in dev (`partialPrefetching: true`), so their navigations can't be instant. | `makeRoute` awaits `props.params` at the top of the page and of `generateMetadata` ([components/route-view.tsx:31-32](../../components/route-view.tsx)) instead of inside a Suspense boundary. A structural change to the route shell; see decision D-2. |

## 5. Production risks

| # | Risk | Evidence |
|---|---|---|
| R1 | **Ambiguous PostgREST embeds.** Every `.select(` embed in `lib/backend/*` checked against the foreign keys in `supabase/migrations`. Only `tiers`↔`tier_prices` has two FKs (`tier_prices.tier_id`, `tiers.active_price_id`) and it is already pinned (`tier_prices!tier_prices_tier_id_fkey`, [lib/backend/catalog.ts:25](../../lib/backend/catalog.ts)), including inside `entitlements → tiers(${TIER})` (:102). Latent: `entitlements→profiles` (user_id, granted_by) and `audio_tracks→profiles` (two FKs) are not embedded anywhere today; any future `profiles(...)` embed from them must name the FK. Other embeds (`lessons→tiers`, `lesson_progress→lessons`, `audio_progress→audio_tracks→audio_categories`, `purchases→tiers`, `course_modules→tiers`, `audio_categories→audio_tracks`) have one FK each. | grep + FK count |
| R2 | **Soft 404s.** `/guide` (live), `/courses/<unknown>`, `/listen/<unknown>` render the not-found page with **HTTP 200** (the page streams before `notFound()`). Search engines may index them as pages. Check on a production build before launch. | status 200 + not-found UI |
| R3 | `/checkout/success` claims a payment went through without checking one (B2). | – |
| R4 | `getSiteSettings` reads the mock store in live mode (see the Phase 4 report): admin site-settings saves never reach the public SEO defaults. | [lib/services/public.ts:48-51](../../lib/services/public.ts) |

## 6. Cleanup proof

| Created | Removed | Proof |
|---|---|---|
| Pass B `entitlements` (test member, tier-1, `manual_grant`), ×3 (a first Pass B run was interrupted; its grant was found and deleted before re-running) | yes | after each: member entitlements 0; table total 0 |
| `lesson_progress` rows (Pass A 1, Pass B 1, resume probe 1) | yes | deleted counts 1, 1, 1 |
| `audio_progress` rows (Pass A 1, Pass B 1) | yes | deleted counts 1, 1 |
| `private.audit_log` rows written by `trg_audit` for the grants (insert + delete each) and the trial-audio rows | **no** (the private schema isn't reachable with the service role) | to remove the test-grant rows: `delete from private.audit_log where table_name = 'entitlements' and row_id like '<test member id>:%';` in the SQL editor |
| Trial audio: 4 R2 objects, 1 category, 1 track, audio + placeholder transcripts on 3 lessons | **kept** (requested for the trial) | keys above. To remove later: `update public.lessons set r2_key = null, mime = null, size_bytes = null, transcript_md = null, transcript_status = 'none', transcript_approved_at = null where r2_key like 'audio/%' and tier_id in (select id from public.tiers where slug in ('tier-1','tier-2'));` then `delete from public.audio_tracks where slug = 'audio-trial-1'; delete from public.audio_categories where slug = 'trial-audio';` and delete the four objects in the R2 dashboard |
| Test tab | closed by the scripts, except possibly one from the interrupted run | – |
| Edge session | **signed out** by the final check (as specified) | – |

## Re-check (after f784d97 + e46f3ce)

Method: the Phase 2 method in my own CDP tab. For each route, the number of server-action POSTs sent and the time until the page settles (first content, no skeleton). Numbers are from a warm `pnpm dev` (development build, so absolute times are higher than in production).

### Visitor (signed out), 10 Dec

| Route | Before: POSTs | Before: settled | After: POSTs | After: settled |
|---|---|---|---|---|
| `/courses` | – | – | 1 | 2.0 s |
| `/courses/tier-1`, `-2`, `-3` | 10 (signed in) | 8.6 s (signed in) | 1 (tier-2: one extra blank-id POST seen, see below) | 1.9–2.6 s |
| `/courses/<tier>/learn/<lesson>` (preview and paid) | 11 (signed in) | 7–8.8 s (signed in) | 1 | 1.7–2.3 s |
| `/checkout/success` (no `session_id`) | polled every 2 s; "payment went through" after 30 s | – | 0; shows "Nothing to confirm here" with links to the library and courses | immediate |

The visitor page leaks no paid lesson (a locked lesson shows the lock, and `learnPage` returns no `r2_key` and no paid content: `tests/pages.test.ts`). No `[rts …]` lines in the dev log.

Open: one extra server-action POST with no id on `/courses/tier-2` in one run (not reproduced on tier-1/3); harmless, but worth a look.

### Signed in (Pass A, then Pass B with a manual_grant)

**Pending.** The debug-port Edge window was signed out when the re-check started (`/account` → `/sign-in`), so the signed-in numbers aren't measured yet. To be appended when the window is signed in as the test member again, and then signed out as the last step.
