# Gate 1 — Phase 4 prep: audio (1C), staff minimum (1D), housekeeping (1E)

10 Dec 2026 · branch `gate-1` · LIVE mode against Supabase DEV. This is a report only: nothing in 1C or 1D was changed. Line numbers are from the source at commit `e46f3ce`.

## 1C. Audio playback

### Environment for `/api/health`
`/api/health` ([app/api/health/route.ts:7-16](../../app/api/health/route.ts)) returns 200 only when `envProblems()` finds nothing for the current `BACKEND_SPRINT`. The response never names a variable; the server log does (`[rts health] environment: …`). The R2 variables required at the current sprint (5.8) are:

| Variable | Required from | Secret | Source |
|---|---|---|---|
| `R2_ACCOUNT_ID` | 5.6 | no | [lib/env.ts:37](../../lib/env.ts) |
| `R2_ENDPOINT` (https) | 5.6 | no | [lib/env.ts:38](../../lib/env.ts) |
| `R2_ACCESS_KEY_ID` | 5.6 | yes | [lib/env.ts:39](../../lib/env.ts) |
| `R2_SECRET_ACCESS_KEY` | 5.6 | yes | [lib/env.ts:40](../../lib/env.ts) |
| `R2_BUCKET_IMAGES` | 5.6 | no | [lib/env.ts:41](../../lib/env.ts) |
| `R2_BUCKET_AUDIO` | 5.8 | no | [lib/env.ts:42](../../lib/env.ts) |

`R2_BUCKET_IMAGES` is required even though image upload (5.6) hasn't been built: the sprint order puts 5.6 before 5.8. A placeholder bucket name passes the check.

### Admin upload paths
- **Free audio:** `/admin/audio`. The page is [app/admin/audio/page.tsx](../../app/admin/audio/page.tsx) and the upload UI is in [components/admin/audio.tsx:35-51](../../components/admin/audio.tsx).
- **Lesson audio:** `/admin/courses/<tier>`, for example `/admin/courses/tier-1`. The page is [app/admin/courses/[tier]/page.tsx](../../app/admin/courses/[tier]/page.tsx) and the upload UI is in [components/admin/courses.tsx:29](../../components/admin/courses.tsx).
- **Server actions:** `requestUpload` and `confirmUpload` ([app/actions/admin.ts:24-25](../../app/actions/admin.ts)) call [lib/services/admin.ts:56-75](../../lib/services/admin.ts).
  - `requestUpload` receives only the file's name, type and size; the bytes never pass through the server.
  - It issues a single-use ticket and one presigned PUT ([lib/backend/uploads.ts:29-50](../../lib/backend/uploads.ts)).
  - The browser PUTs the file straight to R2.
  - `confirmUpload` claims the ticket, HEADs the stored object, checks its real audio type and measures its duration (`verifyUpload`), then adds the item.

### `r2_key` format
- **Final key:** `audio/<uuid>.(mp3|m4a)`. It is built in [lib/backend/uploads.ts:32](../../lib/backend/uploads.ts) and enforced by the check constraint in [0010_audio_uploads.sql:30](../../supabase/migrations/0010_audio_uploads.sql) (`^audio/<uuid>\.(mp3|m4a)$`).
- **Staging key:** the same key with an `uploads/` prefix ([lib/backend/uploads.ts:22](../../lib/backend/uploads.ts)).
- **Extension:** `audio/mpeg` gives `mp3`; every other accepted type gives `m4a` ([lib/backend/uploads.ts:20](../../lib/backend/uploads.ts)).

### What playback checks
`getPlaybackUrl` in [lib/services/audio.ts:41-55](../../lib/services/audio.ts) runs these checks in order:
1. It validates the arguments.
2. It applies the rate limit `limit('playback',[who])`.
3. In live mode, `playbackKey(kind,id)` ([lib/backend/playback.ts:16-24](../../lib/backend/playback.ts)) refuses an id that isn't a UUID, then calls the RPC `public.playback_key(kind,item)` with the caller's own client.
   - The RPC is defined in [supabase/migrations/0012_playback_progress.sql:42-60](../../supabase/migrations/0012_playback_progress.sql).
   - It is `security definer` and asks `private.can_play_lesson(item)` or `private.can_play_audio(item)` whether the caller may play the item ([0004_rls.sql:87](../../supabase/migrations/0004_rls.sql)).
   - It returns `r2_key` only when the answer is yes. `r2_key` is not granted on the tables themselves (D35).
4. If playback isn't allowed, it throws "Members only"; if there's no key, it throws "This audio isn't ready yet."
5. Otherwise `presignGet(key)` ([lib/r2.ts:63](../../lib/r2.ts)) returns an inline GET URL that lasts `PLAYBACK_SECONDS` = 300 s ([lib/playback.ts:6](../../lib/playback.ts)).

### What progress checks
- **Two routes in:**
  - The `saveProgress` and `saveAudioProgress` server actions ([lib/services/member.ts:81, :98](../../lib/services/member.ts)).
  - The beacon route `POST /api/progress` ([app/api/progress/route.ts:35-52](../../app/api/progress/route.ts)), which is used on pagehide.
- **Beacon route checks, in order:**
  1. Signed in, otherwise 401.
  2. Content-length up to 1,024 bytes, otherwise 413. The body is read only up to that limit.
  3. Valid JSON, otherwise 400.
  4. The zod `progressBody`, otherwise 400.
  5. Then the service runs.
- **Service checks:** the arguments are validated, then the rate limit `limit('progress',[uid])` is applied ([lib/services/member.ts:86, :103](../../lib/services/member.ts)).
- **Write:** the upsert uses the member's own client ([lib/backend/catalog.ts:158-170](../../lib/backend/catalog.ts)), so RLS checks again:
  - `lesson_progress` insert and update need `private.can_play_lesson` ([0004_rls.sql:342-346](../../supabase/migrations/0004_rls.sql)).
  - `audio_progress` needs `private.can_play_audio` (0012).

### What I verified (Gate 1B Pass B, with files uploaded with the service role, not through the admin)
For the trial audio, I uploaded `public/media/Audiotrial1.m4a` to the DEV audio bucket four times, under keys that follow the format above (410 s, 6,728,674 bytes in total). The four objects are:
- tier-1 `m1-lesson-1`
- tier-1 `m1-lesson-2`
- tier-2 `m1-lesson-2`
- free track `audio-trial-1` in category `trial-audio`

The tier-1 lessons and the free track each have a placeholder approved transcript. The results:
- **Owned lesson:** the member with Tier 1 played the lesson.
- **Resume:** the position was saved at 19 s, and after a reload the lesson showed "resume at 00:19".
- **Free track:** it played when signed out.
- **Refusal:** the Tier 2 lesson was locked and the player refused it.

The details are in [member-live-test-2026-12-10.md](member-live-test-2026-12-10.md).

**Still 👤:** the admin upload screen itself, steps 1–2 above, through `/admin/audio` and `/admin/courses/tier-1`.

## 1D. Staff / admin minimum

### Where `note_staff_device` runs
- [lib/services/staff-signin.ts:33-47](../../lib/services/staff-signin.ts) `noteStaffSignIn` calls `supabase.rpc('note_staff_device',{fingerprint})` at line 38.
- It is called from [app/auth/confirm/route.ts:26](../../app/auth/confirm/route.ts) (magic link) and [app/auth/callback/route.ts:23](../../app/auth/callback/route.ts) (OAuth).
- The function itself is in [supabase/migrations/0007_staff_sessions.sql:43-63](../../supabase/migrations/0007_staff_sessions.sql). It answers `new`, `known` or `not-staff`.
- On `new`, an alert is queued with `after()` and goes to the person who signed in. An assistant's alert also goes to every owner.
- Sign-in never waits on the alert or fails because of it.

### Mailbox and env vars
- **Mailbox:** the alert is sent by `sendAlert` ([lib/services/alerts.ts:22-39](../../lib/services/alerts.ts)) through `lib/email` (Hostinger SMTP), and the sender is the `alerts@` mailbox.
- **Variables:**
  - `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS` (secret) ([lib/env.ts:54-58](../../lib/env.ts)).
  - `EMAIL_FROM`, which is `alerts@` or an alias of it ([lib/env.ts:60](../../lib/env.ts)).
  - `SMTP_PORT` and `SMTP_SECURE` are optional; they default to 465 with implicit TLS.
- **If any of the four is missing:** the log says `[rts alert] staff-new-device: pending transport …` and no email is sent.
- **Required from:** all four become required at 5.12. `ALERT_EMAIL_TO` (5.12) is for dispute alerts, not this one.

### `updateTag` actions
- **Copy:** `publishPage` ([app/actions/copy.ts:13](../../app/actions/copy.ts)) runs `updateTag('copy:<page>')` after a successful publish (tag list from `copyTags` in [lib/services/copy.ts:106](../../lib/services/copy.ts)).
- **Prices:** `setTierPrice` (owner only, `guard(true)`, [lib/services/admin.ts:202](../../lib/services/admin.ts)) goes through the admin action wrapper ([app/actions/admin.ts:17](../../app/actions/admin.ts)), which runs `updateTag` for each tag in `expiry.setTierPrice` = `{kind:'tier',id}` ([lib/services/expiry.ts:39](../../lib/services/expiry.ts)). Those resolve to `tiers` plus the tier's own tag (`tierTag`, [lib/services/expiry.ts:75](../../lib/services/expiry.ts)).
- **Database changes outside the app:** these are covered by 0013. A database write sends a `catalog` or `copy:*` revalidate through `pg_net`.

### Promote SQL (DEV, run by hand)
```sql
update public.profiles set role = 'owner' where email = '<staff email>';
```
Use a separate staff address, not the debug-port test member. The profile row must already exist, so sign in once by magic link first.

## R4 answer: site settings and coaching settings in live mode

- **Site settings: the mock store, even in live mode.**
  - `getSiteSettings` ([lib/services/public.ts:48-51](../../lib/services/public.ts)) returns `{...store.settings}` in every mode.
  - The admin "Site settings" save goes to Supabase: `saveSiteSettings` ([lib/services/admin.ts:241](../../lib/services/admin.ts)) → `merge_site_setting` ([lib/backend/settings.ts:41-49](../../lib/backend/settings.ts)).
  - The public layout's SEO title and description ([app/layout.tsx:20-21](../../app/layout.tsx)) read the mock store, so they never see those saves. They fall back to the copy `home.seo.*`.
  - The `settings` tag that `saveSiteSettings` expires is attached only to that mock read.
- **Coaching settings: Supabase, both ways.**
  - Reads: `getCoachingSettings` ([lib/services/coaching.ts:10](../../lib/services/coaching.ts)) → `loadCoaching` ([lib/backend/settings.ts:54](../../lib/backend/settings.ts)).
  - Saves: `saveCoachingSettings` ([lib/services/coaching.ts:11-15](../../lib/services/coaching.ts)) → `saveCoaching` ([lib/backend/settings.ts:66-69](../../lib/backend/settings.ts), `merge_site_setting('coaching',…)`).
  - The public Coaching page reads it on the client with a server action and no cache ([components/coaching.tsx:21](../../components/coaching.tsx)). An admin save shows on the next visit.

Not fixed, as instructed. The fix is to read `site_settings` in live mode inside `getSiteSettings`, under `'use cache'` with the `settings` tag, and add `site_settings` to the 0013 trigger map. The work is small, but it touches SEO for every page, so it needs a decision on when.

## 1E. Housekeeping: `BACKEND_SPRINT` raised to 5.10

- **What the check found:**
  - No variable is tagged `5.9a` or `5.10`.
  - In `SPRINTS`, `5.9b` comes before `5.10`, so raising the sprint would also have made `TRANSCRIBE_API_KEY` and `TRANSCRIBE_WEBHOOK_SECRET` required. Neither is set, no code reads them, and 5.9b (automatic speech-to-text) comes after launch and is blocked by D4 (PLAN.md:10, :1043).
  - `/api/health` would have returned 503.
- **What was done:**
  - Both `TRANSCRIBE_*` entries are now `'optional'`, with a comment saying to tag them `'5.9b'` again when 5.9b is scheduled ([lib/env.ts:62-65](../../lib/env.ts)).
  - `BACKEND_SPRINT` is now `'5.10'` ([lib/env.ts:17](../../lib/env.ts)).
- **Result:**
  - Local `/api/health` returns 200 at 5.10.
  - The env and health tests pass.
- **Your decision:** whether to keep `TRANSCRIBE_*` optional this way, or to reorder the sprints instead.
