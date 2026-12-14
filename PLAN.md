# PLAN — Client feedback (26–28 Nov 2026) for Reset to Sovereignty

**Written:** 29 Nov 2026 · **Revised:** 29 Nov 2026 · **Progress updated:** 30 Nov 2026 · **Repo state when investigated:** `main` @ `ffe5c09`, clean. The Summary, the sprint findings and their line numbers describe that commit. What has changed since is in **1a. Progress** and in the Status column of section 2.

**Revision (29 Nov 2026)**
- Removed every effort estimate, day count, phase total and timeline statement. Sprint splits are now based on scope.
- Added Sprint 0 (do first): version `docs/`, a production build guard (moved here from Sprint 5.1), and send the client her blocking questions now.
- Sprint 4.3 now only documents the admin flow. The mock dead-ends become "must not repeat" acceptance checks in Sprints 5.8 and 5.9a.
- Sprint 2.2 (preview badges) is conditional on another mock demo. Its table stays as the Phase 5 checklist.
- Transcripts split into 5.9a (manual at launch) and 5.9b (automatic speech-to-text after launch). D4 now blocks only 5.9b.
- D3 is recorded as "Proposed: option 3, awaiting client confirmation". The plan states plainly that there is no second factor at launch.
- Named copy keys are now a hard blocker for pasting her originals and for C3.
- Added a G10 authorship note to C1.
- Owner-only transcript approval is the default until she answers open question 6.
- Cross-references updated.

**Revision (5 Dec 2026): everything editable, edited in place (D39)**
- **5.5 split into 5.5a (content persistence) and 5.5b (site copy).** 5.5b does the registry cleanup first, then migration 0006 (`site_copy`, revisions, `publish_page`; drops `public.pages`), then the per-page cached reads and the async `copy()` refactor. Assistants may edit drafts of any key; only the owner publishes.
- **5.6/5.7:** `image_slots` gets draft and published columns, `image_slot_revisions` and `slots:<page>` tags. There is no slot seed.
- **New Sprint 5.7a: Visual site editor.**
- **5.14:** covers editing, publishing, history and restore.
- **§4, §5 and §7:** updated for 5.7a.
- **§6:** open question 2 is answered.

**How this was checked.** I read the source files, not only the graphify index. Every status below cites a file, and line numbers are given where they help. "Assumption" marks anything I inferred rather than read. "Unknown" says what would settle it.

**Relationship to `docs/PRODUCTION_ROADMAP.md`.** That roadmap (34 phases, all `todo`) is still the backend build order. This plan puts the client's feedback in front of it, so UI fidelity comes first. Phase 5 below maps each B-item to the roadmap phases it absorbs. Note that `docs/` is git-ignored (`.gitignore` last lines), so `docs/content.md`, `docs/DECISIONS.md` and the roadmap exist only on this machine. Sprint 0.1 fixes that.

---

## 1. Summary

- **The whole backend is still a mock.** `package.json` has no Supabase, Stripe, R2/AWS SDK, zod or Cal.com dependency, and there is no `supabase/` folder. Every service in `lib/services/*` runs against an in-memory store (`lib/services/store.ts:28-56`) that is shared by all visitors and lost on restart. There are 90 `TODO(backend)` markers. The client's report that "nothing worked" (sign-up email, upload, transcript, publish, play) is expected: none of those flows exist outside the mock.
- **The demo security bypass is real and must not ship.** In review mode, `verifyMfa` accepts any 6 digits (`lib/services/auth.ts:20`), and identity comes from a plain `rts-review` cookie that any browser can set (`lib/services/store.ts:61-65`, `proxy.ts:10-16`). It is gated by `NEXT_PUBLIC_REVIEW=1` plus mocks on (`lib/config.ts:3`). It goes away once the real backend replaces it, but nothing yet stops a production build from shipping with `NEXT_PUBLIC_REVIEW=1`. Sprint 0.2 adds that guard.
- **Her copy has already been edited in places.** `docs/content.md` says it was "Prepared by G10 Marketing… written from the client's brief", so some cuts may come from G10's rewrite. Concrete cuts:
  - The Home philosophy teaser body is not rendered (`content.md:114` is unused; `components/home.tsx:35-39`).
  - The Philosophy hero subheading is a truncated version of her closing line (`content.md:152` vs `:188`).
  - The Home closing line rewords her welcome sentence (`content.md:141` vs `:90`).
  - All copy is keyed by **content.md line number** (`lib/editorial.ts:3-14`, `lib/copy.json`), so restoring longer text will shift every later key unless the keying changes first.
- **Images are hard-coded Unsplash/Pexels placeholders.** They sit in one file (`lib/home-media.ts`), giving 22 slot entries. The same ocean photo fills 5 slots and the same coaching photo fills 4. There is no admin image UI and no image backend.
- **Text size is half built.** A pre-paint script already applies `html[data-text]` on every page (`app/layout.tsx:14`), and members can pick a size (`components/member.tsx:195-196`). But only admin UI and prose/transcript paragraphs scale (`app/globals.css:171`, `:594`). Visitors have no control. There are **0 `rem` units** and about 194 px font sizes.
- **Palette change (V2) is a token-level change**, about 300 variable references plus about 150 hard-coded hex values in CSS. Brown-on-light-brown fails AA for several existing tokens (clay, blue, field, status colours) as soon as the background darkens past the current `--sand`.
- **Admin course flow dead-ends.** A lesson created without a file gets `transcriptStatus:'none'`, so it never appears in Transcripts and can never be approved, so it can never be published (`components/admin/courses.tsx:25`, `lib/services/admin.ts:23`). Uploaded files are discarded, and playback always serves `/media/sample-audio.mp3` (`lib/services/audio.ts:13`).
- **The backend is the critical path.** It waits on client accounts (Stripe, Cal.com, Hostinger Mail, Supabase, R2) and on her answers. That is why Sprint 0.3 sends the blocking questions first.

### 1a. Progress (30 Nov 2026; plan rows added 5 Dec 2026; updated 14 Dec 2026)

**Launch order changed 14 Dec 2026 (D51):** Phase A (Site text editor, live profile name, coming-soon cards) → images (5.6, 5.7) → visual editor (5.7a) → Cal.com (5.13) → Stripe + account deletion (5.11, 5.12, 5.12a) → go-live (5.14).

**Previous launch order (10 Dec 2026, D49):** Gate 1 verify what's built → Gate 2 Cal.com (5.13) → Gate 3 Stripe + account deletion (5.11, 5.12, 5.12a) → Gate 4 images + visual editor (5.6, 5.7, 5.7a) → Gate 5 tutorial + go-live (5.14). The checklist with every check is `docs/TEST-CHECKLIST.md`. Launch sprints done: 10 of 18 (5.9b is post-launch).

"Done" means the code and tests show it. Manual acceptance checks (a real phone, the client's review) are marked where they are still owed.

| Item | State | Evidence |
|---|---|---|
| Sprint 0.1 version the docs | Done | `.gitignore` (the `!docs/…` lines); `docs/content.md`, `DECISIONS.md`, `PRODUCTION_ROADMAP.md`, `admin-flow.md` are tracked |
| Sprint 0.2 build guard | Done, then strengthened by F-04 | `lib/env-guard.mjs`, `lib/runtime-target.ts`, `next.config.mjs`, `tests/env-guard.test.ts` |
| Sprint 0.3 send the client her questions | **Not verifiable from the repo** | No answers are logged in section 6 |
| Sprint 1.1 named copy keys | Done except task 5 (her originals) | `lib/copy.ts`, `lib/copy-source.ts`, `lib/copy.verbatim.json`, `tests/verbatim.test.ts` (7 keys pending as `todo`) |
| Sprint 1.2 "purchase" and coaching card | Done except the two legal lines and the /coaching hero question | `lib/copy.ts` (`coaching.card.*`), `scripts/check-terms.mjs` (allows only keys 350 and 370), `lib/intent.ts`, `tests/intent.test.ts` |
| Sprint 1.3 onboarding questions | Done except label confirmation | `components/sign-up.tsx`, `lib/services/onboarding.ts`, `lib/types.ts`, `tests/onboarding.test.ts` |
| Sprint 2.1 V1 imagery | **Partial** | `.shift` block and `public/icons` gone; slots separated (`lib/home-media.ts`). Her photos and the scenery swap are still to do |
| Sprint 2.1 V3 menu emblem | Done | `components/menu/sovereignty-symbol.tsx` (static), `components/menu/menu.css` (`--sym-size`, `--sym-opacity`) |
| Sprint 2.1 V4 hero still | Done | `components/film.tsx` (`FILM_MODE`) |
| Sprints 3.1, 3.2 mobile pass | Code done; check on her phone owed | `app/globals.css` (bottom stack, `.contents-mobile`), `components/story.tsx`, `components/reading.tsx`, `components/player.tsx`, `components/admin/workspace.tsx` (`AdminNavSheet`) |
| Sprint 4.1 image contracts and mock service | Done | `lib/media-types.ts`, `lib/home-media.ts`, `lib/services/media.ts`, `lib/image-upload.ts`, `app/actions/media.ts`, `tests/media.test.ts` |
| Sprint 4.2 image screens | Code done; manual check owed | `components/admin/images.tsx`, `app/admin/images/` |
| Sprint 4.3 admin flow document | Done | `docs/admin-flow.md` |
| Security F-01, F-02, F-03 | Done | `lib/services/admin.ts`, `lib/services/fields.ts`, `lib/schemas/admin.ts`, `tests/admin-fields.test.ts` |
| Security F-04 | Done | as Sprint 0.2 |
| Security F-05, F-06 | Done for the mock; sharp and "never serve originals" are in Sprint 5.6 | `lib/services/media.ts`, `lib/image-info.ts`, `tests/upload-contract.test.ts` |
| Security F-07 | Done | `lib/redirect.ts`, `tests/redirect.test.ts` |
| Security F-08 | Done | `lib/services/store.ts` (`result`), `lib/services/errors.ts`, `tests/result.test.ts` |
| Sprint 4.4 pre-demo security fixes (F-09, F-12, F-13) | Done | `components/editorial.tsx` (`Plain`), `lib/services/onboarding.ts`, `proxy.ts`, `lib/env-guard.mjs`; tests `tests/user-text.test.tsx`, `tests/onboarding.test.ts`, `tests/preview-auth.test.ts`, `tests/env-guard.test.ts`; D27–D29 |
| Follow-up: floating-promises lint | Done | `eslint.config.mjs` (`lib/**`, `app/**`) |
| Follow-up: F-18 drafts not public | Done | `lib/services/visibility.ts`, `tests/public-reads.test.ts` |
| Follow-up: transcript draft and approved text kept apart | Done | `lib/types.ts`, `lib/services/admin.ts`, `lib/services/visibility.ts`, `tests/public-reads.test.ts` |
| Follow-up: module publish control | Done | `components/admin/courses.tsx` |
| Follow-up: cover input hidden until 5.8 | Done | `components/admin/audio.tsx` |
| Sprint 4.5 independent re-read | Done (4 Dec 2026), merged to `main` | `SECURITY-REVIEW.md` section 7. One High (R-01, lesson slug shadowing) fixed: `lib/services/admin.ts`, `lib/services/courses.ts`, `tests/admin-fields.test.ts`. R-02, R-04 to R-07 open and scheduled |
| Sprint 5.1 foundations | Done, merged to `main` (4 Dec 2026) | `lib/env.ts`, `lib/schemas/public.ts`, `lib/rate-limit.ts`, `lib/log.ts`, `app/api/health/route.ts`; tests `env`, `health`, `public-args`, `limits`, `log`. R-03 closed (`.github/workflows/ci.yml`) |
| Sprint 5.2 database and RLS | **Done in code**, merged to `main` (4 Dec 2026); 👤 run in DEV | Migrations 0000–0005 and rollbacks, `seed.sql`, pgTAP tests 0001–0005 (112 tests) and `supabase/tests/README.md`, `pnpm db:types`, `SUPABASE_PROJECT_REF`, D33–D37. 0005: `user_role()`, audio follows its category, shared DB rate limits, per-email limits, `TRUSTED_PROXY_HOPS`; `BACKEND_SPRINT` 5.3. Not yet run against a database: 👤 run the migrations, then the tests, in the DEV SQL Editor, then `pnpm db:types` |
| Sprint 5.3 B1a sign-up and sign-in | **A. code and flow: done in code**, merged to `main` (4 Dec 2026); live click-through 👤. **B. deliverability: done (10 Dec 2026)**: Hostinger Mail, DNS at Wix, SPF/DKIM/DMARC pass, inbound works (D48) | `lib/services/auth.ts`, `lib/services/live-auth.ts`, `lib/services/onboarding.ts`, `lib/supabase/server.ts`, `lib/supabase/proxy.ts`, `proxy.ts`, `app/auth/*/route.ts`, `supabase/templates/`; tests `auth-live`, `proxy-session`, `onboarding` (F-20). D38 |
| Sprint 5.4 B1b staff sign-in | **A. done in code**, merged to `main` (5 Dec 2026); **B. 👤** run 0007 and click through in DEV | `proxy.ts`, `lib/staff-session.ts`, `lib/staff-device.ts`, `lib/services/{store,request,live-auth,auth,alerts,staff-signin}.ts`, `app/staff-only/`, `supabase/migrations/0007_staff_sessions.sql`; tests `admin-guards`, `staff-live`, `staff-device`, `proxy-session`, pgTAP 0007. D40. Admin data still mocked until 5.5a |
| Sprint 5.5a content persistence | **Done**, merged to `main` (5 Dec 2026); 0008, its pgTAP file and the manual checks passed in DEV. 👤 `pnpm db:types` | `lib/backend/{errors,content,people,settings,messages}.ts`, `lib/services/{admin,contact,coaching,member,alerts,staff-signin}.ts`, `components/admin/{courses,audio}.tsx`, `supabase/migrations/0008_cms.sql`; tests `content-live`, `admin-status`, `staff-device`, `admin-guards`, pgTAP 0008 (50 tests). D41, D42. R-04, R-05, R-07 closed; F-15 fixed in code |
| Sprint 5.5b site copy (D39) | **Done**, merged to `main` (6 Dec 2026); 0006 and pgTAP 0001–0008 passed in DEV | Stale transcript saves (D43); registry metadata, split keys and slug links (`lib/copy.ts`, `lib/editorial.ts`); `supabase/migrations/0006_site_copy.sql` (+ rollback, pgTAP 53 tests), `public.pages` removed from 0002–0004; `getPageCopy` (`lib/services/public.ts`), `components/copy-context.tsx`, `lib/services/copy.ts`, `lib/backend/copy.ts`, `lib/supabase/anon.ts`, `app/actions/copy.ts`; Admin → Pages retired; tests `copy-registry`, `copy-live`, `copy-mock`, `admin-guards`, `content-live`. D44 |
| Sprint 5.5c public catalogue from the database (D43, D44) | **Done**, on `main` (commit b9beed9 + follow-ups); 0009 applied in DEV (10 Dec 2026). Live library and /courses verified after the PGRST201 fix | `lib/backend/catalog.ts`, `lib/services/{catalog,expiry,courses,audio,member,public}.ts`, `app/actions/{admin,member}.ts`, `components/route-view.tsx`, `supabase/migrations/0009_catalog_reads.sql` (+ rollback, pgTAP 14 tests); literals moved to `lib/copy.ts`; tests `catalog-live`, `expiry`. D46 |
| Sprint 5.6 B2a image upload | Done in code (D53); waits on 0014 in DEV, CORS on the images bucket and a staging check of sharp's memory | `supabase/migrations/0014_images.sql`, `lib/backend/images.ts`, `lib/image-process.ts`, `tests/image-process.test.ts`, `tests/images-live.test.ts` |
| Sprint 5.7 B2b image serving and slots | Done in code (D53): `/img` route, custom loader, drafts and publish by page; manual acceptance on staging owed | `app/img/[id]/[file]/route.ts`, `lib/image-loader.ts`, `components/admin/images.tsx` |
| Sprint 5.8 audio upload to R2 | Done in code (commit c3c63af), reviewed in D47; 0010 applied in DEV | `lib/r2.ts`, `lib/backend/uploads.ts`, `supabase/migrations/0010_audio_uploads.sql` |
| Sprint 5.9a manual transcripts | Done in code (commit 822a646); 0011 applied in DEV | `supabase/migrations/0011_manual_transcripts.sql` |
| Sprint 5.10 signed playback and progress | Done in code (commit 58db04c), review fixes 07702d8 (D47); 0012 applied in DEV. 👤 playback check with real audio (checklist 1C) | `lib/playback.ts`, `lib/backend/playback.ts`, `supabase/migrations/0012_playback_progress.sql` |
| Live-mode fixes (10 Dec 2026) | `runtime` exports removed from `/auth/confirm` and `/auth/callback` (not allowed with cacheComponents); `tier_prices` embed names its FK (PGRST201 broke the library and /courses) | `app/auth/*/route.ts`, `lib/backend/catalog.ts`, `tests/catalog-live.test.ts` |
| Sign-up email fix (14 Dec 2026) | **Done, live.** The Supabase Site URL was `localhost`, so links in sign-up emails pointed to localhost. It is now `https://resettosovereignty.com`. Sign-up now shows a plain error when Supabase refuses to send. Live round trip verified | `lib/services/live-auth.ts`, `tests/auth-live.test.ts`, `docs/TEST-CHECKLIST.md` (Email) |
| Admin Phase A (D51) | **Done, live (14 Dec 2026)**: PR #2, PR #3. Site text editor (draft, publish, discard), live profile name, coming-soon cards for Images and profile photo. Fix for admin error #441 (null-prototype objects). **Site text edit → publish verified live by 👤** | `components/admin/site-text.tsx`, `app/admin/text/`, `lib/backend/people.ts` (`renameSelf`, `plain`), `lib/services/member.ts`; tests `site-text`, `profile-live`, `plain-objects` |
| Admin navigation, dashboard and emails (D52) | **Done, live (14 Dec 2026)**: PR #4, verified by 👤. Staff always land in `/admin`. The admin hamburger lists the areas on phones and tablets (sidebar from 1024 px). Dashboard option B with navigation cards. Branded auth emails with header banners | `proxy.ts`, `components/admin/nav.tsx`, `components/admin/dashboard.tsx`, `components/menu/hamburger-menu.tsx`, `scripts/email-templates.mjs`, `public/email/`; tests `proxy-session`, `admin-dashboard-nav` |
| Sprint 5.7a visual site editor (D39) | Not started; needs 5.4, 5.5b, 5.7 (Gate 4) | Plan: PLAN Sprint 5.7a, D39 |
| Sprints 5.11, 5.12, 5.12a, 5.13, 5.14 | Not started (Gates 2, 3, 5) | `docs/TEST-CHECKLIST.md` |

**Still pending, with what blocks it**

| Item | Blocker |
|---|---|
| `BACKEND_SPRINT` in `lib/env.ts` is `'5.8'` but 5.9a and 5.10 are committed | Raise to `'5.10'` after checking no variable required from 5.9a/5.10 is missing (checklist 1E) |
| Google sign-in | 👤 Google OAuth client + Supabase Google provider, then `NEXT_PUBLIC_GOOGLE_SIGN_IN=true` (owner step 8). Hidden until then |
| C1 task 5 (paste her originals) | Her originals (open question 1) |
| C2 legal lines 350 and 370 | Her approval (open question 3) |
| C3 /coaching hero wording | Her answer (open question 16) |
| C4 and C5 label wording | Her confirmation (open questions 5 and 4) |
| V1 her photos and the scenery swap | Her photo mapping (open question 8) |
| V2 palette (Sprint 2.3) | D1 |
| R2 text size (Sprint 3.3) | V2 first. The mini player and purchase bar heights are fixed (`--mini-size`, `--buy-size` in `app/globals.css`) and must scale with the text |
| Sprint 2.2 "Preview only" labels | Conditional: only if she sees another mock demo |
| Phase 5 | Sprint 4.5 passed (4 Dec 2026). Supabase and R2 keys are in `.env.local`; Hostinger Mail SMTP is set (10 Dec 2026, D48); Stripe, Cal.com and transcription keys are still owed |

**Demo note.** Every module of every published tier has at least one published sample lesson (DQ1, D28): Module 1 shows one and Module 2 shows one. The remaining "Coming soon" sample lessons are drafts and stay hidden from the public (F-18).

---

## 2. Audit table

| ID | Item | Status | Evidence (file paths) | Notes |
|---|---|---|---|---|
| C1 | Her copy verbatim | **Partly done** | `lib/copy.json` (460 keys, identical to `docs/content.md` lines; checked by script), `lib/editorial.ts:3-14`, `components/home.tsx:19-63`, `components/reading.tsx:16-47`, `lib/services/store.ts:51` | Source exists, but there are confirmed cuts and rewordings (§3, Sprint 1.1). Whether content.md matches her originals is **Unknown**: no originals are in the repo. content.md is a G10 rewrite, so some cuts may be G10's. **30 Nov:** named keys, verbatim test and teaser slot done (`lib/copy.ts`, `tests/verbatim.test.ts`). Left: her originals (task 5). |
| C2 | "buy" → "purchase" | **Partly done** | `components/catalog.tsx:230,264`, `components/member.tsx:117,200`, `components/sign-in.tsx:49`, `components/sign-up.tsx:68`, `app/guide/page.tsx:18-27`, `lib/copy.json` keys 129, 249, 260, 261, 264, 280, 282, 326, 350, 370, 396, 406 | No Stripe product or Checkout text and no email template uses "buy" (`lib/services/emails.ts:4`). The full list is in Sprint 1.2. **30 Nov:** replaced everywhere and enforced by `scripts/check-terms.mjs`. Left: legal lines 350 and 370, waiting for her approval. |
| C3 | Coaching card exact copy | **Partly done** | Home coaching chapter `components/home.tsx:46-50` (uses `text(135)`, `text(136)`, "Book a session"); coaching hero `components/coaching.tsx:27` | Neither has her wording. **Assumption:** "card" means the Home coaching chapter. Confirm whether the /coaching hero changes too. **30 Nov:** the Home card has her exact words (`lib/copy.ts`, `lib/copy.verbatim.json`). Left: whether the /coaching hero changes too (open question 16). |
| C4 | "What brought you here" → free text | **Done**, label to confirm | UI `components/sign-up.tsx:80` (checkbox fieldset); options `lib/onboarding.ts:4`; validation `lib/services/onboarding.ts:28`; type `lib/types.ts:31` (`reasons: string[]`); admin view `components/admin/people.tsx:13`; test `tests/onboarding.test.ts` | No DB column or enum exists yet (no schema). Current legend: "What brings you to Reset to Sovereignty?" **30 Nov:** free text, clipped server-side (`components/sign-up.tsx`, `lib/services/onboarding.ts`, `tests/onboarding.test.ts`). Left: her confirmation of the label. |
| C5 | Keep "What would you prefer we call you" | **Partial** | `components/sign-up.tsx:77` (label reads "What should we call you?"), `lib/services/onboarding.ts:27` (60-char clip), used by `components/member.tsx:29` greeting, shown in `components/admin/people.tsx:13` | The field exists and nothing overrides it. Gaps: the **label wording differs** from her phrase; members cannot edit it later (Account only edits `name`, `components/member.tsx:184-185`); the admin greeting uses `name`, not the preferred name (`lib/services/admin.ts:8` `me`). **30 Nov:** the label is a copy key (`lib/copy.ts`) and still reads "What should we call you?". Left: her confirmation of the wording. The other gaps are unchanged. |
| V1 | Natural imagery; replace diver and coaching images; remove stress/calm | **Partly done** | `lib/home-media.ts:9-55`, `components/home.tsx:55-60`, `app/globals.css:381-410`, `public/icons/{stress,calm}.png` | Full inventory in Sprint 2.1. Which photo is "the diver" is **Unknown** (alt text says "Sunlight shining down through clear ocean water", Pexels 73759). Confirm by viewing. **30 Nov:** stress/calm removed and slots separated. Left: her photo mapping, her photos and the scenery swap. The Home philosophy chapter still shows a person meditating (`lib/home-media.ts`). |
| V2 | Brown on light brown palette | **Missing** (gated D1) | Tokens `app/globals.css:26-41`; tier themes `:109-113`; tier types `lib/types.ts:10`; theme colours `app/layout.tsx:29`; contrast script `scripts/contrast.mjs` | Tier 2 = `white` (`globals.css:110`, `lib/mocks/catalog.ts:8`, label at `components/admin/courses.tsx:56`). Contrast calculation in Sprint 2.3. **30 Nov:** unchanged, waiting for D1. |
| V3 | Logo-derived motif: locate and tone down | **Done** | `components/menu/sovereignty-symbol.tsx:16-26` + `components/menu/menu.css:39,78-133` (`/brand/hamburger-icon.png`, animated auras/ripples/breath); `rts-mark-*` in `components/shell.tsx:99`, `components/sign-in.tsx:21`, `components/states.tsx:21`, `app/error.tsx:4`; logo watermark `components/sign-in.tsx:17` | **Assumption:** the motif she asked about is the menu emblem (two profiles, centre circle). Possible echoes are the "orb" visuals `components/player.tsx:108` (`np-orb`) and `components/member.tsx:40` (`continue-orb`). **30 Nov:** static, smaller and faded (`components/menu/sovereignty-symbol.tsx`, `components/menu/menu.css`). |
| V4 | Hero film → still/poster for now | **Done** | `components/film.tsx:8-88`; posters `public/media/hero-first-frame.jpg`, `hero-poster.jpg` (1280×720); reduced-motion logic `film.tsx:26-38,59,73-77` | Poster and reduced-motion handling exist. There is no "still only" mode, and the video always autoplays (`film.tsx:64`). Portrait posters were never delivered (`film.tsx:14-16`). **30 Nov:** `FILM_MODE` is `still` (`components/film.tsx`). Whether the poster becomes an image slot is D2. |
| V5 | "Preview only" badges | **Partial** | Existing labels: `components/catalog.tsx:26` (Review price), `components/sign-up.tsx:59` (review note), `app/guide/page.tsx:38-45` | Most mocked actions carry no visible label. Full list in Sprint 2.2 (conditional). |
| R1 | Mobile pass | **Code done**, device check owed | `app/globals.css` breakpoints (11× `max-width:767px`, 6× `1023px`, others), `components/menu/menu.css` | A responsive base exists, with tables shown as cards below 768px (`globals.css:252-258`). Several code-level risks are listed in Sprint 3.1/3.2. A real-device check is still needed. **30 Nov:** Sprints 3.1 and 3.2 are in the code. Left: the check on her phone. |
| R2 | Site-wide text size | **Partial** | Pre-paint `app/layout.tsx:14`; hook `components/hooks.ts:41-60`; member UI `components/member.tsx:195-196`; admin `components/admin/text-size.tsx`; CSS `app/globals.css:171,208-220,594-595` | localStorage only. No visitor control and no `rem`. Public pages mostly do not scale. The member label promises "reading pages and transcripts" and only paragraphs scale. **30 Nov:** unchanged, waits for V2. The fixed mini player and purchase bar heights must scale with the text. |
| A1 | Admin image management UI | **Done on mocks**, manual check owed | Reusable shell `components/admin/workspace.tsx:22-62`; primitives `components/admin/shared.tsx:17-25`; upload pattern `components/admin/audio.tsx:21-40`; client resize `components/profile.tsx:16-24` | Only a non-functional cover file input exists (`components/admin/audio.tsx:49`). **30 Nov:** `components/admin/images.tsx`, `lib/services/media.ts`, `tests/media.test.ts`. The cover file input is hidden until 5.8. Real storage is B2. |
| A2 | Lesson/course admin flow | **Documented**, still mocked | `components/admin/courses.tsx:14-52`, `components/admin/audio.tsx:21-106`, `lib/services/admin.ts:11-31` | Step-by-step trace in Sprint 4.3. Behaviours the real build must not repeat are in Sprints 5.8 and 5.9a. **30 Nov:** `docs/admin-flow.md` written. Module status is now respected and has an owner control; transcripts keep draft and approved text apart. Uploads, transcription and playback are still mocked. |
| B1 | Real auth, email, 2FA | **Mocked** | `lib/services/auth.ts:6-20`, `lib/services/onboarding.ts:19-49`, `app/auth/callback/route.ts`, `app/auth/confirm/route.ts`, `proxy.ts`, `.env.example:14-19` | No Supabase client. SMTP is "configured in the Supabase dashboard" (`.env.example:48`), which is not set up. No email templates in the repo except the preview strings in `lib/services/emails.ts`. |
| B2 | Image pipeline | **Missing**, contract ready | `lib/home-media.ts:4-5` TODO; `next.config.mjs:6-8,41` (CSP and remotePatterns for Unsplash/Pexels) | `sharp@0.35.5` is in `node_modules/.pnpm` only as a transitive dependency (Windows binary locally). It is not a direct dependency. **30 Nov:** contract and mock in `lib/media-types.ts` and `lib/services/media.ts`. |
| B3 | Audio + course pipeline | **Mocked** | `lib/upload.ts` (300 MB cap, MP3/M4A), `lib/services/admin.ts:11-31`, `lib/services/audio.ts:13`, `lib/services/member.ts:22-25`, `app/api/progress/route.ts`, `components/player.tsx:32-41,68` | The data types exist (`lib/types.ts:12-41`). No storage, provider or DB. |
| B4 | Payments + booking | **Mocked** | `lib/services/checkout.ts:5` (timer grants access after 3s), `components/member.tsx:208-223` (success polling), `components/coaching.tsx:11-16` (no embed), `next.config.mjs:4-17` (CSP allows Stripe/Cal) | No Stripe SDK, no webhook route, no Cal.com embed package. |
| B5 | Tutorial for lessons/course parts | **Missing** | — | Depends on B3 (Sprints 5.8, 5.9a, 5.10) and on `docs/admin-flow.md` (Sprint 4.3). |

---

## 3. Phases and sprints

**Conventions.** Every sprint ends with `pnpm typecheck && pnpm lint && pnpm test && pnpm check-terms && pnpm build` green. "Course parts" = `CourseModule` (`lib/types.ts:23`). No time estimates are given. Where a sprint may need splitting, the split rule is based on scope.

### Phase 1 — Copy and content fidelity (C1–C5)

#### Sprint 0 — Do first
These are tasks for the developer to carry out before anything else.

- **0.1 Version the docs.**
  - Problem: `docs/` is git-ignored (`.gitignore`, last lines: `docs/`), so `docs/content.md`, `docs/DECISIONS.md` and `docs/PRODUCTION_ROADMAP.md` exist only on one machine.
  - Task: stop ignoring `docs/`, or at least those three files plus the new `docs/admin-flow.md`, and commit them. Check first that the PDFs in `docs/` and `docs/audit/` contain nothing that shouldn't be in the repository. **Assumption:** they are fine to commit.
  - Acceptance: a fresh clone contains `docs/content.md`, `docs/DECISIONS.md` and `docs/PRODUCTION_ROADMAP.md`.
- **0.2 Production build guard** (moved here from Sprint 5.1).
  - Task: a production build fails with a clear message when `NEXT_PUBLIC_REVIEW=1` or mocks are on (`NEXT_PUBLIC_USE_MOCKS=true`), and any build fails unless `DEPLOY_TARGET` is `local`, `preview` or `production`.
  - Files: `lib/config.ts`, `next.config.mjs`. The guard must tell a real production target apart from the deliberate review preview build. Built with `DEPLOY_TARGET` (see **Environments** after the Phase 4 sprints).
  - Acceptance: with `DEPLOY_TARGET=production` and `NEXT_PUBLIC_REVIEW=1`, `pnpm build` fails and names the variable. A missing or misspelt `DEPLOY_TARGET` fails too. The `local` and `preview` builds still succeed.
- **0.3 Send the client her blocking questions.**
  - Send now: open questions **1, 8, 9, 10 and 12** (§6). Her accounts and answers gate Phase 5, so they should be in hand before the backend starts.
  - Send when relevant: all the other questions.
  - Acceptance: the questions have been sent, and the answers are logged in the plan as they arrive.

#### Sprint 1.1 — Copy inventory and safe restore path (C1)
- **Goal:** know every place her text renders and how it is stored. Make it safe to paste her originals in without breaking other pages.
- **Items:** C1.
- **Authorship note:** `docs/content.md` says it was "Prepared by G10 Marketing… written from the client's brief", so some of the cuts below may come from G10's rewrite rather than this build. **Action for the developer:** confirm with G10 before telling the client where the cuts came from.
- **Inventory: where her copy renders, where it is stored, and what has changed**

  | # | Page / section | Rendered in | Stored in | Finding |
  |---|---|---|---|---|
  | 1 | Home, welcome under the film | `components/home.tsx:19,23-24` via `app/page.tsx:7` → `getPublicPage('home')` | `lib/copy.json` "90" ← `content.md:90`; overridable from admin Pages "Home welcome text" (`components/admin/settings.tsx:9-10`, `lib/services/admin.ts:49`) | Rendered in full, split into word spans for the scroll effect (`components/story.tsx:52-56`). Verbatim status **Unknown** until compared with her original. |
  | 2 | Home, philosophy chapter | `components/home.tsx:35-39` | Heading and quote are **hard-coded literals**, not `text(113)`/`text(115)` | **Cut:** the teaser body (`content.md:114`, "from the client's philosophy") is not rendered at all. |
  | 3 | Home, closing | `components/home.tsx:53-61` (`text(141)`) | `content.md:141` | **Reworded:** "Beneath the stress, the pressure and the noise…" drops her comma and "And" (her text at `content.md:90`: "And beneath the stress, the pressure, and the noise, who you really are is entirely safe."). |
  | 4 | Home, courses and coaching chapters | `components/home.tsx:40-50` (`text(128/129/135/136)`) | `content.md:128-136` | Agency copy (C2 and C3 apply). |
  | 5 | Home, "Three ways in" | not rendered | `content.md:95-109` | Dropped by D16 (`docs/DECISIONS.md` D16). Agency copy. Listed for completeness. |
  | 6 | Philosophy hero | `components/reading.tsx:32` (`text(151)`, `text(152)`) | `content.md:151-152` | **Truncated, and the meaning changes:** `:152` "…It is meant to be read." vs her line `:188` "…It is meant to be read—until you notice, beneath the words, the quiet you came from." |
  | 7 | Philosophy body | `components/reading.tsx:37` → `Article` (`components/editorial.tsx:20-25`) | `article(156,188)` in `lib/editorial.ts:14`; admin-editable | Paragraphs pass through. The Avatar / Core Awareness bullets are rebuilt as two panels and their leading "- " is removed (`editorial.tsx:22-24`). `####` headings become `h2`. Verbatim status vs her original is **Unknown**. |
  | 8 | Philosophy SEO description | `lib/editorial.ts:11` (`text(149)`) | `content.md:149` | An excerpt of `:186`. |
  | 9 | Philosophy closing block | `components/reading.tsx:38-41` | Hard-coded "Explore the Audio Sessions" | Agency copy. |
  | 10 | Sign-in / sign-up photo panel | `components/sign-in.tsx:18` | Hard-coded "You are not the avatar." + "Unplug. Remember. Return." | An excerpt of her text, used as a slogan. |
  | 11 | Coaching | `components/coaching.tsx:27,32,34`; intro text `lib/services/store.ts:51` | `introMd` duplicates `content.md:302` in the store; the h1 uses `text(135)`, **not** the content hero heading at `:301` | The steps text at `coaching.tsx:32` paraphrases `content.md:309`. |
  | 12 | About | `components/reading.tsx:19-26` (`text(204)`, `article(207,209)`) | `content.md:204-209` | Still placeholders. None of her copy has been supplied. |
  | 13 | Courses / tiers | `components/catalog.tsx:185-193,236-262`; tier names `lib/mocks/catalog.ts:8` | `content.md:248-265,270-296`; tier fields will be admin-editable (`components/admin/courses.tsx:54-62`) | Tier name, one-liner and description are placeholders. The tier page has hard-coded marketing lines (`catalog.tsx:247-262`). |
  | 14 | Legal drafts | `components/reading.tsx:46` | `article(347,354)`, `(357,364)`, `line(367)`, `(370,373)` in `lib/editorial.ts:14` | Adds "Last updated: [DATE]" and a "Draft for review" label. Authorship (hers or G10's) is **Unknown**. |
  | 15 | Footer descriptor, listen intro, menu CTA | `components/shell.tsx:65` (`text(35)`), `components/catalog.tsx:149,152`, `components/menu/hamburger-menu.tsx:116` (hard-coded "Begin your journey.") | `content.md:35,220,224` | Agency copy. |
  | 16 | Onboarding questions | `components/sign-up.tsx:76-84`, `lib/onboarding.ts` | **Not in content.md** (`lib/onboarding.ts:2` TODO) | See C4/C5. |

- **Tasks:**
  1. **Hard blocker for task 5 and for C3's verbatim keys (Sprint 1.2).** Change copy keying from line numbers to stable names.
     - Add `lib/copy.ts` with named keys (for example `home.welcome`, `philosophy.body`). Keep `text(n)` as a shim until every call site moves over.
     - Files: `lib/editorial.ts`, `lib/copy.json`, plus every `text(N)` caller (about 25 files, listed by `grep -rn "text(\|line(\|article(" app components lib`).
     - *Reason:* inserting her longer originals into `content.md` shifts all later line numbers and silently changes text across the site. Pasting her text before this task is done is not allowed.
  2. Add a `VERBATIM` flag per key, and a unit test that fails if a verbatim key's value differs from a checked-in fixture of her originals (`tests/verbatim.test.ts`, fixture `lib/copy.verbatim.json`).
  3. Replace hard-coded literals with keys: `components/home.tsx:36-37`, `components/sign-in.tsx:18`, `components/reading.tsx:40`, `lib/services/store.ts:51`.
  4. Render the Home philosophy teaser body slot (`home.tsx`), empty until her text arrives.
  5. When her originals arrive **and task 1 is done**, paste them into the verbatim keys only, with no edits.
- **Dependencies:** her original texts (open question 1, sent in Sprint 0.3). Task 5 depends on task 1 (hard) and on her texts.
- **Acceptance (manual):**
  - The Philosophy hero, Home teaser, Home closing and Home welcome match her supplied documents word for word, including punctuation.
  - Editing an unrelated content line leaves those pages unchanged.
  - The verbatim test is green.
- **Risks:**
  - The admin Pages editor can overwrite verbatim text (`lib/services/admin.ts:49`). Decide whether verbatim pages become read-only or show a warning (open question 2).
  - The word-span effect (`story.tsx:52-56`) splits on whitespace, so check that em dashes and ellipses in her text still render.
- **Split rule:** if the rekeying touches more than the copy layer (for example it also needs component restructuring), do task 1 as its own change. Tasks 2–4 follow in a second change.

#### Sprint 1.2 — "buy" → "purchase" and coaching card copy (C2, C3)
- **Goal:** no user-facing "buy/bought", and the coaching card text exactly as she wrote it.
- **Items:** C2, C3.
- **C2: every occurrence and what to do with it**

  | Location | Text | Change? |
  |---|---|---|
  | `components/catalog.tsx:230` (also used at `:241`, `:264` buy bar) | `Buy {Tier N} — £…` | **Yes** → `Purchase Tier N — £…` |
  | `components/member.tsx:117` (×2) | `Buy Tier N once and keep…` / `Buy Tier N — £…` | **Yes** |
  | `components/member.tsx:200` | "…tiers you've bought" | **Yes** → "purchased" |
  | `components/sign-in.tsx:49` | "Sign in to buy Tier N" | **Yes** |
  | `components/sign-up.tsx:68` | "Create your account to buy Tier N" | **Yes** |
  | `app/guide/page.tsx:18,19,21,22,25,26,27` | buy / bought (preview guide) | **Yes** (she reads it) |
  | `lib/copy.json` 129, 249 (meta description), 260, 261, 264, 280, 282, 326, 396, 406 | buy / Buy / bought | **Yes** (UI, SEO metadata) |
  | `lib/copy.json` 350 (Privacy), 370 (Refunds) | "what you've bought", "before you buy" | **Yes, after she approves**, because legal wording changes |
  | `intent=buy:tier-n` URL parameter (`catalog.tsx:227`, `sign-in.tsx:28`, `sign-up.tsx:20`) | visible in the address bar | **Optional:** rename to `purchase:` and still accept `buy:` |
  | CSS classes `.tier-buy`, `.buy-bar` (`app/globals.css:533-589,827`), function names `buy`/`canBuy`, code comments | internal | **No** |
  | Emails (`lib/services/emails.ts:4`), Stripe text | none found | n/a. Re-check in B4 when Stripe product names are created. |

- **C3 tasks:**
  - Set the Home coaching chapter (`components/home.tsx:46-50`) to:
    - heading: "Book for 1 on 1 coaching"
    - body: "As a coaching participant, you receive focused, individualized support to navigate real-life choices on your own terms."
  - Store both as verbatim keys. This **requires Sprint 1.1 task 1** (hard blocker).
  - Ask whether the /coaching hero (`components/coaching.tsx:27`) and the About button ("Book a 1:1 session", `components/reading.tsx:24`) change too.
  - Keep her US spelling "individualized" as written.
- **Other tasks:** extend `scripts/check-terms.mjs` so it fails on `/\b(buy|buying|bought)\b/i` inside string literals and `lib/copy.json` (skip identifiers and CSS).
- **Dependencies:**
  - C3 is hard-blocked by Sprint 1.1 task 1.
  - C2 does not need it, though it is cleaner after it.
- **Acceptance (manual):**
  - The word "buy" appears nowhere on: Courses, a tier page, the sticky bar, a locked lesson, sign-in/sign-up with `?intent=…`, Account → Delete, and the Preview guide.
  - The Home coaching chapter shows her two sentences exactly.
- **Risks:** "Purchase Tier 1 — £49.00" is longer, so check that the sticky bar fits at 360 px (`app/globals.css:585`).

#### Sprint 1.3 — Onboarding questions (C4, C5)
- **Goal:** a free-text "what brought you" question. The preferred-name field keeps her wording.
- **Items:** C4, C5.
- **Tasks:**
  1. `lib/types.ts:31`: replace `reasons: string[]` with `broughtYou?: string`. Keep reading `reasons` for existing mock data and show it read-only.
  2. `components/sign-up.tsx:80`: replace the checkbox fieldset with a `<textarea>` labelled "What brought you to Reset to Sovereignty?" (her wording to confirm), optional, `maxLength` 1000 (assumption).
  3. `lib/services/onboarding.ts:28`: validate with `clip(a.broughtYou, 1000)`. Remove `REASONS` from `lib/onboarding.ts:4`.
  4. `components/admin/people.tsx:13`: show the free text with `white-space:pre-wrap`.
  5. `tests/onboarding.test.ts`: update the cases.
  6. C5: change the label at `components/sign-up.tsx:77` to exactly her phrase if it is "What would you prefer we call you?" (open question 4). No logic change. The greeting already prefers it (`components/member.tsx:29`).
  7. Add both onboarding labels to the copy source (`lib/onboarding.ts:2` TODO).
- **DB note for B1:** use a `profiles.brought_you text` column (max length check). No enum. Never add a "reasons" enum.
- **Acceptance (manual):**
  - Sign-up step 2 shows a free-text box, and an empty answer is allowed.
  - The admin Member profile shows exactly what was typed.
  - The preferred-name label matches her wording.
- **Risks:** free text may contain health information. The existing hint asks people not to share medical information (`sign-up.tsx:76`); keep it next to the box.

### Phase 2 — Visual and design (V1–V5). V2 is gated on D1.

#### Sprint 2.1 — Image inventory, imagery swap, motif, hero still (V1, V3, V4)
- **Goal:** natural scenery everywhere, her 4 images in place, stress/calm removed, the motif toned down, and a still in place of the film.
- **Items:** V1, V3, V4.
- **Image inventory (feeds B2's slot seed).** Sizes for remote images are the *requested* widths in the URL; source aspect ratios are **Unknown** until viewed.

  | Slot key (proposed) | Current source | Defined | Rendered in (page · section) | Hard-coded | Size / format | Admin-swappable? |
  |---|---|---|---|---|---|---|
  | `home.chapter.philosophy` | Unsplash 1544367567 (meditation), w=2000 | `lib/home-media.ts:12` | `components/home.tsx:35` Home · philosophy chapter (full-bleed `fill`, `sizes=100vw`) | yes | ~2000w JPEG/auto | yes |
  | `home.chapter.courses` | Pexels 73759 ocean light, w=2000 | `:14` | `home.tsx:40` Home · courses chapter | yes | 2000w JPEG | yes |
  | `home.chapter.coaching` | Pexels 5699454, w=2000, alt "" | `:15` | `home.tsx:46` Home · coaching chapter | yes | 2000w JPEG | yes (her image) |
  | `audio.fallback.0/1/2` | Pexels 73759; Unsplash 1507400492013; Unsplash 1441974231531 (w=1000) | `:19-23` | cover fallback in `components/catalog.tsx:40,99,110,144`, `components/story.tsx:70`, `components/player.tsx:73,106`, `components/admin/audio.tsx:80`; `audioArt[1]` hard-wired at `catalog.tsx:72` | yes | 1000w | yes |
  | `audio.cover.{id}` | `AudioItem.coverUrl` (never set) | `lib/types.ts:15` | the same places | per item | — | yes (A1/B2 per item) |
  | `listen.upsell` | = courses chapter | `:29` | `catalog.tsx:61` Listen pages · "Ready to go deeper?" | yes (alias) | 2000w | yes |
  | `tier.1/2/3` | Unsplash 1500530855697; Unsplash 1470071459604; Pexels 73759 | `:32-36` | `catalog.tsx:164,234,291`, `components/member.tsx:38,136,144,191`, lesson track cover `catalog.tsx:206` | yes | 2000w | yes |
  | `courses.hero` | Unsplash 1506905925346 | `:38` | `catalog.tsx:187` Courses · hero | yes | 2000w | yes |
  | `library.hero` | Unsplash 1470071459604 | `:41` | `member.tsx:66` My library · greeting | yes | 2000w | yes |
  | `library.welcome` | = coaching | `:43` | `member.tsx:92` empty library card | yes (alias) | 2000w | yes |
  | `admin.hero` | Unsplash 1506905925346 | `:45` | `components/admin/dashboard.tsx:47` | yes | 2000w | yes (low priority) |
  | `page.philosophy` | Pexels 73759 | `:49` | `components/reading.tsx:32` Philosophy · hero (priority) | yes | 2000w | yes |
  | `page.philosophyEnd` | Unsplash 1507400492013 w=1200 | `:50` | `reading.tsx:39` Philosophy · end CTA | yes | 1200w | yes |
  | `page.coaching` | = coaching | `:51` | `components/coaching.tsx:28` Coaching · portrait | yes (alias) | 2000w | yes (her image) |
  | `page.about` | = coaching | `:52` | `reading.tsx:20` About · portrait | yes (alias) | 2000w | yes (her image) |
  | `page.contact` | Unsplash 1470071459604 | `:53` | `components/contact.tsx` (contact photo) | yes | 2000w | yes |
  | `page.auth` | Unsplash 1419242902214 | `:54` | `components/sign-in.tsx:16` sign-in/up photo | yes | 2000w | yes |
  | `film.poster.first` / `film.poster.end` | `public/media/hero-first-frame.jpg`, `hero-poster.jpg` | `components/film.tsx:16` | Home · film | yes | 1280×720 JPEG (106 KB / 63 KB) | **D2** |
  | `seo.default` | `/media/hero-poster.jpg` | `lib/seo.ts:4` | OpenGraph/Twitter for every page | yes | 1280×720 | maybe (owner) |
  | stress / calm icons | `public/icons/stress.png`, `calm.png` (CSS masks) | `app/globals.css:386-387` | `components/home.tsx:55-60` Home · closing | yes | 512×512 PNG | **remove** |
  | Logos (excluded from admin) | `public/brand/rts-logo-{light,dark}.png` 1600×507; `.svg` 411 KB each (unused); `rts-mark-*` 512×474; favicon 512×474 | — | `components/shell.tsx:32-33,99`, `components/menu/hamburger-menu.tsx:82-83`, `components/sign-in.tsx:17,21`, `components/states.tsx:21`, `app/error.tsx:4`, `app/layout.tsx:22` | yes | PNG | **no** |
  | Menu emblem | `public/brand/hamburger-icon.png` 1312×1199, 843 KB | `components/menu/sovereignty-symbol.tsx:22` | full-screen menu | yes | PNG | no (logo-derived, see V3) |
  | Avatars | data URLs | `components/profile.tsx`, `lib/services/onboarding.ts:11-15` | Library, Account, admin | per member | 320×320 JPEG | member-owned, not a slot |
  | Videos | `hero-16x9/9x16.{mp4,webm}`, `hero-preview.mp4` (unused), `HERO DESKROP (USE).webm` / `HERO MOBILE (USE).webm` (unused duplicates, `docs/DECISIONS.md` D1) | `components/film.tsx:8-13` | Home · film | yes | unknown dimensions (no ffprobe) | not in scope |

- **Tasks:**
  1. V1:
     - Replace the placeholder URLs in `lib/home-media.ts` with natural-scenery sources (ocean / desert / waterfall) and her 4 supplied images (for now in `public/images/` or as allowed remote images).
     - Remove the `.shift` block (`components/home.tsx:55-60`), its CSS (`app/globals.css:381-410`) and `public/icons/*`.
     - Give every slot a non-empty `alt` where the image carries meaning.
  2. Stop slots aliasing each other (`listenUpsell`, `libraryWelcome`, `page.coaching`, `page.about`), so each is its own key, ready for B2. Replace the hard-wired `audioArt[1]` at `catalog.tsx:72`.
  3. V3: tone down the menu emblem.
     - Options: reduce opacity/size, remove the aura/ripple animation (`components/menu/menu.css:78-133`), or remove `<SovereigntySymbol/>` from `hamburger-menu.tsx:68`.
     - Decide whether the `rts-mark` on sign-in, 404 and error pages stays (they *are* the logo).
  4. V4: add `const FILM_MODE: 'still'|'film'` to `components/film.tsx`.
     - In `still`, render only the poster `<img>` (no `<video>`, no dock) with the text alternative from `film.tsx:17`.
     - Keep the film code for later.
- **Dependencies:** her 4 images and an identification of which ones are "diver" and "coaching" (open question 8, sent in Sprint 0.3). **D2** decides whether the poster becomes an admin slot.
- **Acceptance (manual):**
  - Every page shows scenery or her images, with no meditation-person, stress or calm graphics.
  - The menu emblem is subtle or gone.
  - The Home hero shows a still with no video downloading (DevTools → Network shows no `.mp4`/`.webm`).
- **Risks:** remote images remain until B2 (CSP `next.config.mjs:7`). Her originals may be large, so check sizes; `next/image` optimises them now.
- **Split rule:** if her images haven't arrived, do tasks 2–4 now and task 1 when they do.

#### Sprint 2.2 — "Preview only" labels (V5): conditional
- **Condition:** do this sprint **only if she sees another mock demo before the backend is live.** Otherwise skip it, and tell her in writing which features are still mocked, using the table below.
- **Goal (if done):** every mocked action carries a visible "Preview only" badge in review builds, or is hidden before the next demo.
- **Items:** V5.
- **Mocked actions.** The table is also the **checklist of what Phase 5 must make real**:

  | Action | Where it is faked | UI location | Made real in |
  |---|---|---|---|
  | Sign-up confirmation email | `lib/services/onboarding.ts:36-37` | `components/sign-up.tsx:57-62` (already has a review note) | 5.3 |
  | Sign-in magic link (claims "We've sent…") | `lib/services/auth.ts:10` | `components/sign-in.tsx:43-48` (**no label**) | 5.3 |
  | Google sign-in (always errors) | `lib/services/auth.ts:12` | `components/sign-in.tsx:52` | 5.3 |
  | MFA / QR code (any 6 digits; QR is a static icon) | `lib/services/auth.ts:20` | `components/admin/shared.tsx:36-40` | 5.4 (removed) |
  | Audio upload (fake progress, file discarded) | `components/admin/audio.tsx:31-35` | Upload dialog | 5.8 |
  | Cover image upload (input hidden) | `components/admin/audio.tsx` | Audio editor | 5.8, on the 5.6 media service |
  | Lesson audio file (validated, never stored) | `components/admin/courses.tsx:21` | Lesson dialog | 5.8 |
  | Transcription (no text produced; regenerate is a timer) | `lib/services/admin.ts:13,31` | Transcripts | 5.9a (manual), 5.9b (auto) |
  | Publish / unpublish (memory only, lost on restart) | `lib/services/admin.ts:23` | Audio editor, lesson dialog | 5.5a |
  | Playback (always the 60 s sample) | `lib/services/audio.ts:13` | every player | 5.10 |
  | Payment (timer grants access) | `lib/services/checkout.ts:5` | Tier page button, `components/member.tsx:208-223` | 5.11/5.12 |
  | Coaching booking (placeholder calendar) | `components/coaching.tsx:16` | Coaching · Booking | 5.13 |
  | Contact form (stored in memory, no email) | `lib/services/contact.ts:9-19` | Contact | 5.5a |
  | Emails (alerts, invites) | `lib/services/emails.ts` | not rendered | 5.3, 5.9a, 5.12 |
  | Team invite (no email) | `lib/services/admin.ts:41` | Admin · Team | 5.5a (add an existing account); invite email after 5.3 part B (D43) |
  | Avatar upload (data URL in memory) | `lib/services/onboarding.ts:52` | Sign-up step 3, Account | 5.6 (D43; roadmap S2.P4) |
  | Delete account | `lib/services/member.ts:31` | Account | 5.12a, pre-launch (D43; roadmap S2.P4). Staff refused since 5.5a |
  | Page and settings saves | `lib/services/admin.ts:49-51` | Admin · Pages, Settings | 5.5b (pages), 5.5a (settings) |

- **Tasks (if done):**
  - Add `components/preview-badge.tsx` (`<PreviewOnly what="…"/>`, rendered only when `REVIEW`), with a CSS token in `app/globals.css`.
  - Put the badge next to each row above.
  - Make sure `ReviewPrice` (`catalog.tsx:26`) uses the same look.
- **Acceptance (if done, manual):** in review mode, every row's UI shows the badge. With `NEXT_PUBLIC_REVIEW` unset, no badge appears.
- **Acceptance (if skipped):** she has a written list of the features that are still mocked.
- **Risks:** badge clutter on small screens. Use one compact pill style.
- **Demo note:** every module has a published sample lesson (DQ1, D28). The other "Coming soon" lessons are drafts and stay hidden (F-18).

#### Sprint 2.3 — Palette (V2), gated on D1
- **Goal:** earthy brown on light brown as the dominant scheme, AA everywhere.
- **Items:** V2.
- **How the palette is built today:**
  - CSS variables on `:root` and `html[data-mode=dark]` (`app/globals.css:26-41`), mapped into Tailwind via `@theme inline` (`:25`).
  - Tier themes are attribute scopes `[data-tier=brown|white|blue]` (`:109-113`), set from `Tier.theme` (`lib/types.ts:10`, `lib/mocks/catalog.ts:8`). They are also used on coaching (`components/coaching.tsx:25`) and continue cards (`components/member.tsx:39`).
  - `theme-color` is set in `app/layout.tsx:29`.
  - The menu has its own hex values (`components/menu/menu.css`: `#FAF8F3`, `#F6EBD8`, `#56663C`).
- **Blast radius:**
  - About 330 `var(--token)` references (bg 38, surface 24, sand 17, line 59, ink 29, ink-muted 47, clay 43, clay-text 11, blue 36).
  - About 150 hard-coded hex values in CSS (for example `#F5F1E8` ×23, `#F4EEE3` ×23, `#14100D` ×18, `#A7C4DE` ×16, `#E8D9C6` ×11).
  - Changing `--bg` alone retints every page, card, input, admin canvas and dialog.
  - Tier 2 (`white`) loses its meaning if the page itself is no longer white, so it needs a new identity (D1).
  - The dark theme is separate and may not need changing (open question).
- **Contrast (computed, WCAG 2.x) of the current text tokens on candidate light-brown backgrounds:**

  | Text token | `#FAF7F2` surface | `#E8D9C6` sand (today) | `#EFE4D4` | `#E2D0B8` | `#D9C4A8` | `#CDB497` |
  |---|---|---|---|---|---|---|
  | ink `#3B2A20` | 12.78 | 9.86 | 10.87 | 9.07 | 8.07 | 6.87 |
  | ink-muted `#6B5A4E` | 6.15 | 4.74 | 5.23 | **4.36 ✗** | **3.88 ✗** | **3.31 ✗** |
  | clay `#9C6B48` | **4.26 ✗** | **3.29 ✗** | **3.63 ✗** | **3.03 ✗** | **2.69 ✗** | **2.29 ✗** |
  | clay-text `#80563A` | 5.94 | 4.58 | 5.05 | **4.21 ✗** | **3.75 ✗** | **3.19 ✗** |
  | blue `#3D6488` (links) | 5.82 | **4.49 ✗** | 4.95 | **4.13 ✗** | **3.68 ✗** | **3.13 ✗** |
  | blue-hover `#2F5577` | 7.31 | 5.65 | 6.22 | 5.19 | 4.62 | **3.93 ✗** |
  | field border `#8A7869` (UI, 3:1) | 3.95 | 3.05 | 3.36 | **2.81 ✗** | **2.50 ✗** | **2.13 ✗** |
  | success / warning / danger | 4.66 / 5.11 / 5.46 | **3.60 / 3.94 / 4.21 ✗** | **3.97 / 4.34 ✗** / 4.64 | ✗ | ✗ | ✗ |

  ✗ = below 4.5:1 for text (3:1 for UI). **Likely failures:** muted body text, eyebrows (clay-text), clay text, blue links, form borders and status colours once the background is darker than about `#E8D9C6`. Ink (`#3B2A20`) body text passes on every candidate.
- **Tasks:** build the mockup palette as tokens only.
  - Add the new background tokens.
  - Darken muted, clay-text, link and status colours until each pair is ≥ 4.5:1.
  - Re-tint the tier themes per D1.
  - Replace hard-coded hex values with tokens where they duplicate one.
  - Extend `scripts/contrast.mjs` with the new pairs.
  - Files: `app/globals.css`, `components/menu/menu.css`, `app/layout.tsx:29`, `scripts/contrast.mjs`, `components/admin/courses.tsx:56` (theme label).
- **Dependencies:** **D1** (blocks everything here).
- **Acceptance (manual):** pages match the approved mockup, and `node scripts/contrast.mjs` prints PASS for every pair.
- **Risks:** the largest visual regression surface in the plan. Do it on a branch and review every page in light and dark.
- **Split rule:** if the change touches both public-page CSS and tier/admin/menu CSS, split into "tokens and public pages" and "tiers, admin and menu".

### Phase 3 — Responsive and accessibility (R1–R2)

#### Sprint 3.1 — Mobile pass: public pages (R1)
- **Goal:** fix the phone layout issues found by reading the code, then confirm on her phone.
- **Items:** R1.
- **Issues found in code (each still needs a check on a real device):**

  | Page / component | Issue | Evidence |
  |---|---|---|
  | Home chapters | Pinned at `height:100svh; min-height:560px; overflow:hidden` with content anchored to the bottom. The courses chapter (heading, body, tier chips, button, small print) can be **clipped** on short phones. | `app/globals.css:356`, `components/home.tsx:40-45` |
  | Home film | `min-height:610px` on phones exceeds many viewports, so the dock can be pushed below the fold. The timecode is 10px and the sound button 12px. | `app/globals.css:244-245`, `:76` |
  | Tiny text | 9px (`.np-skip small`), 10px, 11px (several), 12px eyebrows | `app/globals.css:492,245,82,144,399,482,486,839`, `:58` |
  | Fixed overlays | The mini player, sticky buy bar, review toggle, Preview guide button and lesson sheet all stack at the bottom. Offsets are hand-tuned (64/68/70/85 px). | `app/globals.css:184,562,579,827` |
  | Coaching calendar placeholder | `min-height:720px` / `520px` leaves a large empty block on phones | `app/globals.css:123,780` |
  | Reading pages | Fixed `h2` 36px and blockquote 29px in prose. The Philosophy contents list is hidden below 1024px (no replacement). | `app/globals.css:119-120,236` |
  | Auth pages | `h1` fixed at 42px; the photo band and logo at 200px | `app/globals.css:125,803` |
  | About / Contact portraits | `min-height:420/360/340px` above the text | `app/globals.css:763,817` |
  | Header | Contact hidden in the header below 1100px (menu only) | `app/globals.css:236` |

- **Loading / empty / error states:**
  - What exists: skeletons (`components/states.tsx:7-15`), `Failure` (`:18`), `Missing` (`:21`) and empty texts (for example `components/catalog.tsx:138,152`, `components/story.tsx:66`).
  - Check that skeleton blocks match the mobile layouts.
  - Check that `Failure` inside `.section.narrow` keeps its 16px gutter.
- **Tasks:**
  - Fluid type with `clamp()`.
  - Chapters that grow: `min-height` instead of a fixed height, no clipping.
  - One bottom-dock stack variable for all fixed bars.
  - Minimum 12px text (14px for body-adjacent text).
  - A shorter calendar placeholder.
- **Acceptance (manual):**
  - Pages: Home, Philosophy, Listen, Courses, tier, Coaching, About, Contact, sign-in and sign-up.
  - On a 360×640 and a 390×844 phone, they have no clipped text, no horizontal scroll, and tap targets of at least 44px.
  - The bottom bars never overlap.

#### Sprint 3.2 — Mobile pass: player, member and admin (R1)
- **Items:** R1.
- **Issues found in code:**
  - The admin sidebar becomes a horizontally scrolling single row of up to 12 links plus the text-size button (`app/globals.css:250`).
  - Admin tables become cards (`:252-258`), which is good.
  - The editor and split editor collapse at 1023px (`:239`).
  - The sticky savebar sits above the mini player (`:180-181`).
  - The lesson sheet covers 55svh (`:579`).
  - The OTP inputs are 42px wide ×6 (`:188`, fits 320px).
  - Dialogs use the `.dialog` padding of 22px (`:251`).
  - The NowPlaying full-screen view locks scroll (`components/player.tsx:94`).
- **Tasks:**
  - Turn the admin navigation into a menu button with a sheet on phones.
  - Check dialogs at 320px.
  - Keep player controls at 44px or more.
- **Acceptance (manual):** on a phone, an owner can reach every admin area, edit a lesson, save, and play audio without anything overlapping.

#### Sprint 3.3 — Site-wide text size (R2)
- **Goal:** visitors and members can choose Standard, Large or Larger, and the whole site scales without a flash.
- **Added 30 Nov:** the bottom stack from Sprints 3.1 and 3.2 uses fixed heights (`--mini-size`, `--buy-size`, and a 20px error line in `app/globals.css`). They must scale with the text size, or the bars clip and overlap. Acceptance: at Larger, the mini player and the purchase bar show all their text and do not overlap, on a tier page at 360px.
- **Items:** R2.
- **Current implementation:**
  - Stored in `localStorage['rts-text']`, read in try/catch with an in-memory fallback (`components/hooks.ts:47-59`).
  - Applied before paint as `html[data-text]` by the inline head script, **on every page already** (`app/layout.tsx:14`).
  - CSS sets `--ts` = 1 / 1.18 / 1.36 (`app/globals.css:171`). But `--ts` is used only by admin rules (`:172-220`, `:656-742`) and by prose/transcript paragraphs (`:594-595`).
  - The control is in the admin sidebar and first-visit prompt (`components/admin/text-size.tsx`) and in member Account → Preferences (`components/member.tsx:195-196`). There is none for visitors.
  - Nothing is saved to a profile (`hooks.ts:43` TODO).
- **Assessment:**
  - **rem-based?** No. There are 0 `rem` values and 194 px `font-size` declarations. `body` is `17px` (`globals.css:42`).
  - **Will break at large sizes:** fixed pixel heights paired with text:
    - chapters (`:356`), the film dock (`:76-80`), the calendar (`:123`)
    - the buy bar, the mini player and `.mini strong{max-width:12ch}` (`:248`)
    - `white-space:nowrap` rows (`:61,140,249,473,683,702,715,828`)
    - header height 74/80px (`:239,242`)
    - menu typography (`components/menu/menu.css`)
    - `Avatar` font size computed in px inline (`components/profile.tsx:10`)
  - **Persistence:**
    - Visitors keep localStorage (already wrapped in try/catch).
    - For members, save to `profiles.text_size` in B1. On sign-in, copy it to localStorage so the pre-paint script still works with no server round trip.
    - **Assumption:** a cookie mirror (`rts-text`) would let the server render `data-text`, but it makes cached pages vary by cookie. Keep localStorage plus the head script (D7 caching).
  - **No flash:** keep the inline head script (it already runs before paint). Make it set a root font-size variable rather than only `data-text`.
- **Tasks:**
  1. Move to rem.
     - `html{font-size:100%}` plus `html[data-text=large]{font-size:118%}` and `xlarge{136%}`.
     - Convert px font sizes, line-height-linked heights and `clamp()` bounds to rem (scripted replacement, then review).
     - Fold the admin `--ts` multipliers into rem so they don't double-scale.
  2. Add a visible text-size control for everyone: a header icon button plus a menu entry (`components/shell.tsx:102`, `components/menu/hamburger-menu.tsx:110`), reusing `useTextSize` and the labels from `components/admin/text-size.tsx`.
  3. Replace the fixed heights listed above with `min-height`. Remove `nowrap` where text can wrap.
  4. Fix the Account label (`member.tsx:195`) so it describes the actual behaviour.
  5. Update `tests/text-size.test.ts`.
- **Acceptance (manual):**
  - At Larger, every public page, the player and the admin have no clipped or overlapping text at 360px and 1440px.
  - Reload at Larger shows no flash of Standard.
  - Private browsing still works (defaults to Standard).
- **Risks:** a site-wide unit migration touches nearly every CSS rule. It conflicts with V2 work in the same file, so finish V2 first or coordinate the branches.
- **Split rule:** split into "rem migration" (tasks 1, 3) and "control and fixes" (tasks 2, 4, 5) if the migration touches both public and admin CSS.

### Phase 4 — Admin UI against typed mocks (A1–A2)

#### Sprint 4.1 — Image contracts and mock service (A1)
- **Goal:** typed contracts the UI builds against now and B2 implements later, following the D6 seam (`lib/services/*` keep names, signatures and `Result<T>`; real code goes in `lib/backend/*`).
- **Items:** A1.
- **Proposed contracts (`lib/media-types.ts`):**

```ts
export type ImageFormat = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif'
export interface FocalPoint { x: number; y: number }               // 0..1, default {x:.5,y:.5}
export interface ImageVariant { width: number; key: string; bytes: number }  // WebP
export interface MediaAsset {
  id: string; status: 'pending' | 'processing' | 'ready' | 'failed'
  originalName: string; mime: ImageFormat; bytes: number
  width: number; height: number; variants: ImageVariant[]
  createdBy: string; createdAt: string; deletedAt?: string; usedBy: string[] // slot keys
}
export interface ImageSlotDef {
  key: string                     // stable, e.g. 'home.chapter.philosophy'
  section: SectionKey; label: string; usage: string   // where it shows, in plain words
  aspect: '16:9' | '4:5' | '1:1' | '3:2' | 'free'; minWidth: number
  defaultSrc: string; defaultAlt: string; decorative: boolean
}
export interface ImageSlotValue { key: string; assetId: string | null; alt: string; focal: FocalPoint; updatedAt: string; updatedBy: string }
export type SectionKey = 'home' | 'philosophy' | 'listen' | 'courses' | 'tiers' | 'coaching' | 'about' | 'contact' | 'members' | 'auth' | 'admin'
export interface UploadTicket { assetId: string; uploadUrl: string; headers: Record<string, string>; expiresAt: string; maxBytes: number }
export type ImageErrorCode = 'type' | 'size' | 'too-small' | 'too-large' | 'stopped' | 'processing-failed' | 'in-use' | 'forbidden'
```

The current contract, with the read models and the security notes, is `lib/media-types.ts`.

- **Service (`lib/services/media.ts`, mock first):**
  - Functions:
    - `listImageSections()`
    - `getSlot(key)`
    - `requestImageUpload({slotKey,name,type,size})` → `UploadTicket`
    - `finaliseImageUpload(assetId)` → `MediaAsset`
    - `assignSlot(key,{assetId,alt,focal})`
    - `resetSlot(key)`
    - `deleteAsset(id)`
  - Server Action wrappers in `app/actions/media.ts` call `updateTag('slot:'+key)`.
  - Shared validation goes in `lib/image-upload.ts`, mirroring `lib/upload.ts`.
  - The mock store keeps assets in memory and returns `defaultSrc` for empty slots.
- **Read side:** turn `lib/home-media.ts` into `slotDefs` (the table in Sprint 2.1) plus `getImage(key)`, so components read slots by key.
- **Tasks:** the types, mock service, actions, `slotDefs` seed, and unit tests for validation and permissions (`tests/media.test.ts`).
- **Dependencies:** Sprint 2.1 (final slot list). **D2** (poster slot). **D5** (whether assistants may change images).
- **Acceptance (manual):** none visible yet. Tests are green, and `slotDefs` lists every row of the inventory except logos.

#### Sprint 4.2 — Image admin screens (A1)
- **Goal:** the owner replaces any image, section by section.
- **Items:** A1.
- **Screens:**
  1. **Images, section list** (new admin area `images`): one card per section with a thumbnail strip and a count ("3 images · 1 using default").
  2. **Section → slots:** a grid of slot cards showing the current image, label, "where it shows", aspect and minimum width, and a "Default" badge when empty. Empty slots show the default image clearly marked.
  3. **Replace flow** (dialog or side sheet), in this order:
     1. Drop or choose a file.
     2. **Client checks:** type JPEG/PNG/WebP/AVIF, no SVG, size cap, minimum width read from the file.
     3. A preview cropped to the slot's aspect.
     4. A **focal-point picker:** click or drag a dot, with arrow keys for keyboard users.
     5. **Alt text, required** unless the slot is decorative.
     6. Upload with a **progress bar**.
     7. A "processing" state, then success.
  4. **Failure and retry:** a message for each `ImageErrorCode` in plain words, with a Retry button that keeps the chosen file, alt text and focal point.
  5. **Reset to default** and **image history** (previous assets for this slot) to roll back.
- **Reuse:**
  - The workspace shell and nav (`components/admin/workspace.tsx:22-26,43-47`). Add `images` to `sections`, `groups` and `icons`, and decide whether it is in `assistantAreas` per D5.
  - `Field`/`Dialog`/`useAdmin().run` (`components/admin/shared.tsx`).
  - The drop-zone pattern (`components/admin/audio.tsx:39`).
  - Client image reading (`components/profile.tsx:16-24`).
  - Skeleton and failure states (`components/states.tsx`).
- **Files:** `components/admin/images.tsx` (new), `components/admin/workspace.tsx`, `app/globals.css`, `components/route-view.tsx:63` (allow `images` with a sub-path).
- **Acceptance (manual):**
  - As owner (review mode): open Images → Philosophy, replace the hero with a phone photo, set the focal point and alt text. The public Philosophy page shows it (mock).
  - An SVG or a 600px-wide file shows the right message.
  - Simulate a failure (`?mockUpload=stopped`) and Retry works.
- **Split rule:** if image history or rollback grows beyond a list of previous assets, split it into its own change after screens 1–4.

#### Sprint 4.3 — Lesson and course admin flow: document it (A2)
- **Goal:** document the current admin flow screen by screen, including what is mocked at each step. This is the input for the B5 tutorial. **No mock fixes:** Phase 5 replaces these steps. The dead-ends become "must not repeat" checks in Sprints 5.8 and 5.9a.
- **Items:** A2.
- **Current flow, screen by screen, and what is mocked:**
  *As investigated. `docs/admin-flow.md` is kept up to date and wins where they differ. In step 1, modules now have an owner publish control and the public outline respects their status. In step 4, the box starts with the draft or approved text if there is one.*
  1. **Admin → Courses** (`components/admin/courses.tsx:29`): tier tabs and "Add module". The module saves to memory with `status:'draft'`, but modules have no publish control and the public outline ignores module status (`lib/services/courses.ts:10`). *Mocked, inconsistent.*
  2. **Add lesson** (`courses.tsx:33,35-49`): title, summary, audio file, free-preview checkbox. The file is validated (`:21`) and `requestUpload` returns an empty URL (`lib/services/admin.ts:11`). **The file is never uploaded or kept.** The duration is read locally (`components/admin/audio.tsx:19`). *Mocked.*
  3. **Transcript status after save:** with a file → `processing`, **forever** (nothing moves it on). Without a file → `none`, so the lesson is **hidden from Transcripts** (`components/admin/audio.tsx:102`). *Broken.*
  4. **Transcripts → review** (`audio.tsx:89-98`): the textarea starts empty (no draft text is ever generated). "Regenerate" flips status to `processing` and then `draft` after 1.2 s, with still no text (`lib/services/admin.ts:31`). "Approve" with empty text fails with the odd message "Ready to review" (`lib/services/admin.ts:29`). *Mocked, confusing.*
  5. **Publish** (owner only; `courses.tsx:26,50`, `lib/services/admin.ts:23`) requires `transcriptStatus==='approved'`, so a lesson without an approvable transcript **can never be published**. Audio errors reuse the lesson-specific message. *Broken path.*
  6. **Play** (`components/admin/audio.tsx:53`, public player `components/catalog.tsx:22`): always `/media/sample-audio.mp3` (`lib/services/audio.ts:13`). *Mocked.*
  7. **Persistence:** everything lives in process memory (`lib/services/store.ts:55-56`) and disappears on restart. On Hostinger a restart or a second process loses or splits the state. **Unknown** whether Hostinger runs more than one process. Checking the app's process settings in hPanel would settle it.
- **Task:** write `docs/admin-flow.md` with this screen list. For each screen, record what the user does, what happens today, and what is mocked or broken. Commit it, since Sprint 0.1 stops ignoring `docs/`.
- **Acceptance (manual):** `docs/admin-flow.md` exists in the repository. It covers all 7 steps above, and every step names its mocked or broken behaviour and the file it comes from.

#### Sprint 4.4 — Security fixes before the next client demo (F-09, F-12, F-13)
- **Goal:** the public demo cannot be broken by one request, does not turn typed text into links, and is not open to strangers. Findings are in `SECURITY-REVIEW.md`.
- **Tasks and acceptance:**
  1. **F-09 link injection.** Show user-typed values as plain text (`components/sign-in.tsx`, `components/admin/people.tsx`, `components/admin/dashboard.tsx`). In `Copy` and the Markdown link (`components/editorial.tsx`), accept only paths that start with a single `/`. Decide whether Markdown may show remote images.
     - Acceptance: `/sign-in?sent=1&email=[x](//evil.com)` shows no link. A member named `[x](//evil.com)` shows no link in Members. Tests cover both, and `/\evil.com`.
     - Placed here and not in 5.5a, because it needs no backend and one case is reachable without an account.
  2. **F-12 sign-up token.** Look tokens up with `Object.hasOwn` or a `Map`, and require the token format (`lib/services/onboarding.ts`).
     - Acceptance: `confirmSignUp` with `constructor`, `__proto__` or `toString` is refused and changes nothing. A test covers each.
  3. **F-13 demo privacy.** Password-protect preview deploys in `proxy.ts`, for every path, only when `DEPLOY_TARGET=preview`. The password is a server-only variable, and a preview with no password set refuses requests. Add a "demo, please don't enter real details" line to the sign-up and contact forms in review mode.
     - Acceptance: on a preview, a request without the password gets 401, including pages, Server Actions and `/api/*`. `local` and `production` are unaffected. Tests cover all three values.
- **Also for the demo (F-11, demo-only):** the mock image route still buffers uploads before its memory cap. No fix is planned: the route is deleted in 5.6, and task 3 closes it to strangers.

#### Sprint 4.5 — Independent security re-read (gate before Phase 5)
- **Goal:** someone who did not write the code confirms it. `SECURITY-REVIEW.md` was partly a self-review.
- **Task:** in a fresh session, with no access to the session that wrote them, re-read `lib/services/admin.ts`, `lib/services/media.ts`, `lib/schemas/admin.ts`, `lib/services/fields.ts`, `lib/services/visibility.ts`, `lib/redirect.ts` and `lib/env-guard.mjs`. Try to break each rule and record the findings.
- **Acceptance:** the findings are written down with attack paths. **Phase 5 does not start until every High finding is fixed and has a regression test.**
- **Status (4 Dec 2026): passed.** See `SECURITY-REVIEW.md` section 7. Before any hosted deploy, also close R-02 (`DEPLOY_TARGET=local` has no password on a host).

#### Environments
`DEPLOY_TARGET` is required for every build and every start, with no default (`lib/env-guard.mjs`, `.env.example`).

| `DEPLOY_TARGET` | Where | Mocks | Review mode | Demo password |
|---|---|---|---|---|
| `local` | laptop, and CI (`.github/workflows/ci.yml`, without review mode) | `NEXT_PUBLIC_USE_MOCKS=true` | `NEXT_PUBLIC_REVIEW=1` | not used |
| `preview` | Hostinger demo | `NEXT_PUBLIC_USE_MOCKS=true` | `NEXT_PUBLIC_REVIEW=1` | **required:** `PREVIEW_AUTH_USER` + `PREVIEW_AUTH_PASSWORD` (HTTP Basic Auth on every request, D29) |
| `production` | the real site | not set | not set; the build is refused if either is on | not used |

- **Every request to a preview site needs HTTP Basic Auth** (`proxy.ts`). Static Next assets are not excluded: the browser sends the credentials for the realm after the first prompt. With either preview variable missing or empty, the build fails (`lib/env-guard.mjs`) and a running preview answers 503 to every request. `local` and `production` are unaffected.
- **Hostinger must have these set for both build and runtime.** The two `NEXT_PUBLIC_*` values are fixed into the build (`next.config.mjs`), and the preview credentials are read at run time by `proxy.ts`. `DEPLOY_TARGET` is checked again when the app starts and runs (`lib/runtime-target.ts`).
- A build made as `preview` and run as `production` has no review identities and no mock data, but it still serves its prerendered sample pages. Always rebuild for production.
- With mocks off and no backend yet, every service refuses. A `production` site only works once Phase 5 exists.

### Phase 5 — Backend (B1 → B2 → B3 → B4 → B5)

**Gate:** do not start until Sprint 4.5 has passed.

Order by dependency: foundations and DB first (everything needs them), then auth, then R2 and images (smaller, shares R2 setup), then audio, then payments. B5 comes last.

#### Sprint 5.1 — Foundations (roadmap S0.P2–S0.P3)
- **Goal:** env contract, zod at every action boundary, logging, rate-limit helper and health route. The production build guard is now **Sprint 0.2**; this sprint only adds its variables to `lib/env.ts`.
- **Files:** `lib/env.ts`, `lib/schemas/*`, `app/actions/*` (zod), `app/api/health/route.ts`, `lib/rate-limit.ts`.
- **Acceptance:** `/api/health` returns 200. Invalid action input is rejected by zod with a field error. The Sprint 0.2 guard still fails a production build with review mode on.
- **Security tasks (from `SECURITY-REVIEW.md`):**
  - **F-16, remaining validation.** Admin actions already have strict schemas (`lib/schemas/admin.ts`). Add them for the rest: `auth`, `onboarding`, `member`, `contact` (send), `checkout`, and the public reads in `audio` and `courses`. Acceptance: for each action, a wrong type, an unknown field and an oversized value are refused with no internal text. A test covers each.
  - **F-14, limits.** Cap the body of `/api/progress` before parsing it, and check the session first. Check the lesson id in `saveProgress` itself. Rate-limit sign-up, contact and progress. Acceptance: a body over the cap gets 413 or 400 without being read in full, and an unknown lesson id stores nothing. Tests cover both.
  - **Logging.** `result()` logs the whole error (`lib/services/store.ts`). Once the real database is connected, logged errors must not contain personal data: no emails, names, tokens, message text, query parameters or signed URLs. Acceptance: a test that throws an error carrying an email and a token finds neither in the log, and the reference id is still there.

#### Sprint 5.2 — Database and RLS core (roadmap S1.P1–S1.P4)
- **Goal:**
  - A Supabase project with migrations for: profiles (with `brought_you`, `preferred_name`, `text_size`), roles (owner/assistant/member), tiers, course_modules, lessons, audio, transcripts, entitlements, progress, messages, activity and pages.
  - RLS helpers `is_staff()` and `is_owner()`.
  - pgTAP tests and generated types.
- **Security tasks:**
  - **F-22, identity model.** Separate user id, role and assurance level. Today `identity()` is both id and role (`lib/services/store.ts`, `lib/services/media.ts`). Acceptance: no role check compares a user id, and two members never share a data key. Tests use real-shaped ids.
  - **F-14, storage.** Pending sign-ups, messages and progress move out of process memory. Acceptance: none of them is kept in a process-wide object, and progress rows require an existing lesson that is a preview or owned.
  - **F-18 in the database.** RLS applies the rules in `lib/services/visibility.ts`. Acceptance: pgTAP shows draft and archived tiers, modules and lessons are not readable by anon, with the owner-of-archived-tier exception (`docs/DECISIONS.md` D26).
- **Dependencies:** 👤 a Supabase project (who owns it: client or developer, open question 9, sent in Sprint 0.3).
- **Split rule:** split into "schema and migrations" and "RLS policies and pgTAP tests".

#### Sprint 5.3 — B1a: real sign-up and sign-in (roadmap S2.P1–S2.P3, S6.P2 SMTP)
- **Goal:** the magic link (and Google) works and the confirmation email arrives.
- **Findings:**
  - Nothing sends email today. `startSignUp` and `sendMagicLink` are mocks (`lib/services/onboarding.ts:19-38`, `lib/services/auth.ts:10`). That is why her confirmation never arrived.
  - The callback and confirm routes are stubs that redirect only (`app/auth/callback/route.ts`, `app/auth/confirm/route.ts`).
  - Redirect safety exists (`lib/redirect.ts`).
  - Email templates are not in code (Supabase dashboard).
- **Tasks:**
  - `@supabase/ssr` clients, and session refresh in `proxy.ts`.
  - `signInWithOtp`/`signUp` with onboarding answers in metadata, plus a trigger writing `profiles`.
  - `exchangeCodeForSession` / `verifyOtp` in the two auth routes.
  - Custom SMTP in the Supabase dashboard 👤: Hostinger Mail (`smtp.hostinger.com`, port 465) from a mailbox on her domain, with MX, SPF, DKIM and DMARC records in the domain's DNS at Wix 👤 (owner step 7).
  - A redirect allow-list (site URL, staging URL, localhost).
  - Branded templates for confirm, magic link, invite and email change, using the copy in `lib/services/emails.ts`.
  - Delete `switchIdentity` and the review cookies on non-mock paths.
- **Rate limiting:**
  - Supabase Auth's own email/OTP limits (dashboard, raised once custom SMTP is on).
  - App-level limits on `sendMagicLink`/`startSignUp` per hashed IP plus email (uses `RATE_LIMIT_SALT`, `.env.example:35`).
  - A generic "If that address can be used, we've sent a link" response, so the site doesn't reveal which emails exist.
- **Acceptance, split in two (4 Dec 2026, the owner's client is unavailable):**
  - **A. Code and flow verified** — done in code (commit on `feat/sprint-5.3`); the live click-through is 👤 below.
    - Sign up and sign in with Supabase's built-in email (it delivers only to members of the Supabase organization, and only a few an hour: acceptable for DEV).
    - Clicking the link lands in My library, signed in. (The library's content stays empty with mocks off until its services are wired.)
    - Request 6 links within a few minutes: the 6th is refused politely (app limit, D38).
    - Automated: `tests/auth-live.test.ts`, `tests/proxy-session.test.ts`, `tests/onboarding.test.ts` (F-20). Smoke-checked against the DEV project: `/auth/confirm` with a bogus token reaches Supabase (`otp_expired`) and goes back to sign-in.
  - **B. Deliverability from the client's domain, not in spam** — 👤 pending: Hostinger Mail mailboxes (Supabase auth and app alerts, separate), the domain's MX, SPF, DKIM and DMARC records at Wix DNS, and Supabase custom SMTP at `smtp.hostinger.com:465` (owner step 7). Then: sign up with a real Gmail and Outlook address and receive the confirmation within a minute, not in spam.
    - **Waits on B: staff invite email (service role + custom SMTP, D43).** Until then (5.5a, D42) a new assistant signs up on the website and the owner adds them by email. Once part B works: `inviteAssistant` sends an invitation through `auth.admin.inviteUserByEmail` with the service role (a server-only, owner-only path recorded as an allowed service-role use), the `invite.html` template, and the role set to assistant only after the invite is accepted.
- **Owner steps (👤), DEV first:**
  1. `.env.local`: add `RATE_LIMIT_SALT` (a long random value, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) and `SUPABASE_PROJECT_REF`. Without the salt, sign-in and sign-up refuse every request with mocks off.
  2. Run migrations 0000–0005 in the DEV SQL Editor if not done (`supabase/tests/README.md`).
  3. Supabase → Authentication → URL Configuration: Site URL `http://localhost:3000` for DEV (the live domain on production); Redirect URLs: `http://localhost:3000/**`, the staging URL `/**`, later `https://<domain>/**`.
  4. Authentication → Emails → Templates: paste `supabase/templates/confirm-signup.html`, `magic-link.html`, `invite.html`, `email-change.html` (the subject is in each file's first line).
  5. Authentication → Sign In / Providers → Email: enabled, "Confirm email" on.
  6. Try it: `.env.local` with `NEXT_PUBLIC_USE_MOCKS` unset (or `false`) and `DEPLOY_TARGET=local`, `pnpm dev`, sign up with an address that is a member of the Supabase organization, open the link.
  7. Deliverability (B), Hostinger Mail with the domain's DNS at Wix:
     - **Two mailboxes, kept separate.** hPanel → Emails → the domain: create the **Supabase auth mailbox** (e.g. `no-reply@<domain>`, sign-up, magic-link and recovery emails) and the **app alerts mailbox** (e.g. `alerts@<domain>`, new-device and later ops alerts sent by the app through `lib/email`, D48). Each has its own password and its own daily limit, so a burst of sign-ins can't stop alerts, and one leaked password doesn't unlock the other.
     - **Daily limits, per mailbox:** 100 emails a day on the trial mailbox bundled with the hosting plan, 1,000 a day on paid Business Starter. Supabase's emails-per-hour limit (below) must stay under the auth mailbox's daily limit.
     - **DNS records at Wix** (Domains → the domain → DNS records). Copy the exact values hPanel shows for the domain:
       - MX: `@` → `mx1.hostinger.com` and `mx2.hostinger.com` (the priorities hPanel gives). Remove any other MX record.
       - SPF: one TXT on `@`, `v=spf1 include:_spf.mail.hostinger.com ~all`. If an SPF record exists, merge into it: two SPF records fail both.
       - DKIM: three CNAMEs, `hostingermail-a._domainkey`, `hostingermail-b._domainkey`, `hostingermail-c._domainkey`, each pointing to the target hPanel shows.
       - DMARC: TXT on `_dmarc`, `v=DMARC1; p=none; rua=mailto:<a mailbox that receives reports>`. Tighten to `quarantine` once reports show only Hostinger sending for the domain.
       - Wait until hPanel shows every record as verified.
     - **Supabase custom SMTP:** Authentication → Emails → SMTP Settings: host `smtp.hostinger.com`, port 465 (implicit TLS), user = the auth mailbox address, password = its password, sender = that same address, name "Reset to Sovereignty". Then raise Authentication → Rate Limits → emails per hour, staying under the mailbox's daily limit.
     - **App alerts:** set `SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER` = the alerts mailbox address, `SMTP_PASS` = its password, `EMAIL_FROM` = the same address or a Hostinger alias of it, in `.env.local` and in the Hostinger app's environment (`.env.example`). Until they are set, alerts are logged as "pending transport".
  8. Google (optional): Google Cloud → OAuth client (Web), authorised redirect URI `https://<project ref>.supabase.co/auth/v1/callback`; Supabase → Providers → Google: client id and secret; then `NEXT_PUBLIC_GOOGLE_SIGN_IN=true`. Until then the button is hidden with mocks off.
- **Security tasks:**
  - **F-20, account enumeration.** `startSignUp` says when an email already has an account (`lib/services/onboarding.ts`). Acceptance: known and unknown emails get the same response and status. A test compares them.
  - **F-15, sessions.** A removed staff member loses access on their next request, because the role is read from the database and not only from the token. Acceptance: remove an assistant who is signed in; their next admin action is refused. The staff-list side is in 5.5a.

#### Sprint 5.4 — B1b: staff sign-in. D3 settled: option 3 (DECISIONS.md D33)
- **Goal:** owner and assistant sign in securely on one device. No QR code, no second phone.
- **Launch plan (proposed, pending open question 10):**
  - Magic link + Google sign-in for staff.
  - Short staff sessions.
  - New-device sign-in alert emails.
  - Sensitive actions (prices, publishing, team, settings, deleting audio) owner-only.
  - Passkeys come later, once Supabase passkey support is out of beta and its assurance level is confirmed.
- **No second factor exists at launch.** Staff accounts are protected only by the security of their email or Google account. Nobody should assume admin sign-in has 2FA. Ask staff to turn on 2-Step Verification on their Google or email account.
- **Findings:**
  - The current TOTP/QR UI (`components/admin/shared.tsx:28-41`) and the any-6-digits mock (`lib/services/auth.ts:20`) are both rejected. Remove the Security screen, or replace it with a "check your email" step.
  - The bypass cannot run on a non-mock build because `REVIEW` requires mocks (`lib/config.ts:3`). Sprint 0.2's build guard makes that explicit.
- **Options analysis (background; check against the live docs again when implementing):**
  1. **Passkeys (WebAuthn).**
     - Status: Supabase Auth added passkeys as a **beta** on 28 May 2026. The JS reference calls it **experimental**.
     - It is a *sign-in method* (discoverable credentials), not documented as an MFA factor, so **Unknown** whether a passkey session reaches `aal2`.
     - Strengths: works on one device (Face ID / Touch ID / Windows Hello) and resists phishing.
     - Risks: beta status, and recovery if the device is lost.
  2. **Email code as a second step.**
     - Single device and familiar. Supabase's built-in MFA factors are TOTP and phone.
     - **Assumption:** an email factor is not built in. This option would need an app-level step-up: a second `signInWithOtp` code check, recorded server-side as a short-lived "staff verified" flag that RLS checks.
     - Risks: this is custom security code, so it needs careful tests, and the email account becomes the single point of trust.
  3. **Magic link + Google only, no second step.** *(proposed for launch)*
     - The simplest option. Security rests on her email or Google account having its own 2FA.
     - Mitigations: short staff session lifetimes, new-device sign-in alert emails, and owner-only sensitive actions.
- **As built (5 Dec 2026, branch `feat/sprint-5.4`; D40):**
  - **MFA removed (D33):** the Security screen and `/admin/security`, `getMfaStatus`/`verifyMfa`, `secure()`/`mfaEnrolled()`, every `rts-mfa` cookie, the Team "Security" column, and the security-code lines in `docs/content.md`/`lib/copy.json` (edited in place: no line numbers move) and the review guide.
  - **The gate is replaced, not dropped (F-22):** mocks off, `withRequest` resolves the caller once per request (`getUser`, role from `public.profiles`, staff session start). `guard()`, `staff()`, `isOwner()` and `requireRole` read it (`lib/services/store.ts`, `lib/services/request.ts`, `lib/services/live-auth.ts`). The admin services stay non-live until 5.5a, so with mocks off they still refuse; the guard is in place for when they go live.
  - **`/admin` with mocks off** (`proxy.ts`, `lib/supabase/proxy.ts`, `lib/staff-session.ts`):
    - signed out → `/sign-in?next=…`
    - member → `/staff-only` (no admin chrome, no data)
    - staff → through, with `Cache-Control: private, no-store`

    The role is read from `profiles` on every `/admin` request. A `rts-staff` UI hint (grants nothing) lets the navigation show the admin.
  - **Short staff sessions (D40):** 12 hours from sign-in, enforced by the app, because Supabase's time-boxed sessions need the Pro plan. The session start comes from `auth.sessions` via `public.session_started_at()` (migration **0007**). Past the limit: proxy → `/sign-in?…&ended=1`, and actions answer "Your admin session has ended". An unknown start fails closed.
  - **New-device alerts (D40):**
    - `/auth/confirm` and `/auth/callback` record a salted device hash through `public.note_staff_device()` (0007). On a first-seen device they queue `sendAlert()` with `after()`.
    - Without the SMTP settings (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`; `lib/email`, D48) the alert is logged as "pending transport", with no personal data. Sign-in is never blocked.
  - **F-15:** a demoted or removed staff member is refused on their next request (proxy and guard). Revoking their sessions is 5.5a's team screen.
- **Acceptance — A. code-verified:**
  - Every admin action refuses visitor, member and member sign-ups, and every owner-only one also refuses the assistant. The test fails if any action's guard is removed or a new action isn't classified (`tests/admin-guards.test.ts`; a mutation check removing `listMembers`' guard made it fail).
  - Mocks off: the guard trusts only the verified caller (no review cookie, no hint). A stale or unknown staff session start is refused, the time limit doesn't apply to members, and demotion or removal is refused on the next request (`tests/staff-live.test.ts`).
  - `/admin` mocks off: signed out, member, fresh staff, stale staff, unknown start, demoted, forged hints, and no role reads outside `/admin` (`tests/proxy-session.test.ts`). Mock mode: visitor → sign-in, member → `/staff-only`, review owner → through (`tests/env-guard.test.ts`, `tests/context.test.ts`).
  - Device hash is coarse, salted and stable within a network. A first-seen device queues the alert; known devices and members send nothing. Failures never throw, and `/auth/confirm` still signs in when the device step fails. `sendAlert` logs without the address, and sends through Hostinger Mail SMTP, one email per recipient, when SMTP is set (`tests/staff-device.test.ts`, `tests/email.test.ts`, transport mocked).
  - pgTAP `supabase/tests/0007_staff_sessions.test.sql` (18): session start only for the caller's own session, closed to anon; devices closed to the API roles; new/known/not-staff; malformed refused; demoted refused.
- **Acceptance — B. 👤 manual, DEV:**
  - Run 0007 and its test file.
  - The owner signs in with a magic link (and Google once enabled) on one device and reaches `/admin`.
  - A member account opening `/admin` sees "This area is for the Reset to Sovereignty team only."
  - After signing in from a second browser, the server log shows `staff-new-device: pending transport` (an email once the alerts mailbox is set up, 5.3 part B).
  - With `STAFF_SESSION_HOURS` temporarily lowered on a branch (or a 12-hour wait), `/admin` sends the owner back to sign-in with "Your admin session has ended."
  - The admin screens show their error state until 5.5a wires the data (expected).

#### Sprint 5.5a — Content persistence (roadmap S3.P1–S3.P4, without site copy)
- **Goal:** admin saves (settings, tiers, modules, lessons, members, team, activity, contact messages) are persisted under RLS. The assistant cannot change `status` (DB check plus `setStatus` owner-only). Site copy is 5.5b.
- **Acceptance (manual):** an edit survives a redeploy. As assistant, a publish attempt is refused by the database, not only hidden in the UI.
- **Tier controls (required before the client manages tiers herself).** Owner-only **Publish tier**, **Unpublish tier** and **Archive tier** in Admin → Courses, next to the module controls (`components/admin/courses.tsx`). Nothing can change a tier's status today. Acceptance: the owner can change it; for an assistant the controls are hidden and the action is refused; public visibility follows the status through the existing `lib/services/visibility.ts`. Tests cover each status and role.
- **F-15, staff and owner accounts.** Removing a staff member revokes their sessions (with 5.3). **Note from 5.4:** a demoted or removed staff member is already refused on their next request (proxy and `guard()` read `profiles` each time). This sprint's team screen must also end their sessions. Supabase's `auth.admin.signOut` takes a JWT, not a user id, so delete the user's `auth.sessions` rows through an owner-only security-definer function, or use the current admin API if it gains a by-user sign-out (check when implementing). Also delete their `private.staff_devices` rows. `deleteAccount` refuses staff, and the last owner can never be removed or delete themselves. Acceptance: both are refused in the service and in the database, with tests.
- **Split rule:** if it is too big, do "content (tiers, modules, lessons)" first, then "people and settings (members, team, activity, messages, settings)".
- **As built (5 Dec 2026, D41, D42).** Not split: content, people, settings, messages and activity are all in.
  - **Structure (D6):** `lib/services/*` keep their names, signatures and `Result<T>` and are `live`; with mocks off each action runs the same checks (guard, owner-only fields, shape) and then calls `lib/backend/<area>.ts` (`server-only`), which uses the signed-in user's client (D37). Mocks stay the default for tests and review. Only the contact form inserts with the service role (D14). Admin → Pages stays on the mock (5.5b).
  - **Migration 0008** (`supabase/migrations/0008_cms.sql`, rollback, pgTAP 50 tests): `reorder_content`, `set_tier_price`, `merge_site_setting`, `approve_transcript` (by version), `end_sessions`, `remove_staff`, `admin_activity`, and `read_by`/`read_at` stamped on contact messages.
  - **Status (D3, R-07):** `saveModule`/`saveCategory` no longer accept `status`; the owner uses `setStatus` (audio, lessons, modules, categories) and the new `setTierStatus` (Publish / Unpublish / Archive tier in Admin → Courses, hidden for assistants, refused by `tiers_write` RLS).
  - **R-04:** settings saves merge, in the mock and in the database. **R-05:** approval approves the stored draft at the `updated_at` the screen loaded (or the one `saveTranscript` returned); a changed draft is refused (`RT409`). **Reorder:** one RPC.
  - **F-15:** removing someone from the team demotes them and ends their sessions (`remove_staff` → `set_role` + `end_sessions`); never yourself, never the last owner (app and database). `deleteAccount` refuses staff.
  - **Team invites (D42):** no invitation email yet: the person signs up on the website, then the owner adds them by email.
  - **Errors:** Postgres codes 42501, 23505, 23503, 23514 (and other check/format codes), P0002 and RT409 become the existing plain sentences (`lib/backend/errors.ts`); anything else is "Something went wrong" with a reference, and only the code is logged.
  - **Not in this sprint:** audio and lesson files (5.8; uploads say so plainly), automatic transcripts (5.9b), avatar upload (5.6), live account deletion (5.12a), the staff invite email (after 5.3 part B), site copy and public reads from the database (5.5b), stale transcript saves (5.5b, first commit). See D43.
  - **Acceptance, code-verified:** `tests/content-live.test.ts` (live path with a fake client: D37, R-05, R-07, tiers, reorder, R-04, F-15, error mapping, activity), `tests/admin-status.test.ts` (tier status per role and status with visibility, R-04, F-15, `deleteAccount`), `tests/admin-guards.test.ts` (`setTierStatus` is owner-only), pgTAP `0008_cms.test.sql`.
  - **Acceptance, 👤 in DEV:** run 0008 and its test file; as the owner, edit a lesson and a tier, restart the app (or redeploy) and see the edit; as the assistant, try to publish (in the app the control is hidden; through the Data API or a crafted request the database refuses with 42501); remove a signed-in assistant and see their next request refused and their sessions gone; then `pnpm db:types` and switch `lib/backend/*` from hand-written row types to the generated ones.

#### Sprint 5.5b — Site copy: everything editable, stored as overrides (D39)
- **Goal:** every editable text is read from a per-page cached query with published overrides on top of the code defaults. Staff save drafts and the owner publishes page by page. No editor UI in this sprint; that is 5.7a.
- **Depends on:** 5.2 (database) and 5.4 (verified staff session, for draft writes); 5.5a for the first commit and the public reads. Step 1 needs no backend and can start earlier.
- **First commit — stale transcript saves (from the 5.5a review, D43):**
  - `saveTranscript(id, md, version)` takes the version the screen loaded and is refused with `RT409` when the stored draft changed since, the same rule as `approve_transcript`. Today a save made between another person's load and approval silently overwrites their text.
  - `updated_at` travels as the raw database string end to end (database → `version` → screen → action → RPC), never through `Date`, so the microseconds survive and an unchanged item compares equal.
  - Tests: a stale save is refused and stores nothing; a save after a reload (with the new version) succeeds; a save followed by an approval with the version it returned succeeds.
- **Rule: step 1 lands before any copy is editable.** No edit is ever stored against a key that later changes. Once step 2 is live, renaming or splitting a key needs a migration that moves its `site_copy` rows and revisions.
- **Step 1 — Registry cleanup (code only, mocks on):**
  - Each `lib/copy.ts` entry gains `label`, `page`, `section`, `kind` (`text` | `longtext` | `markdown` | `seo`) and `maxLength`. Some also get `required`, or `editable: false` (error and system messages, admin UI text).
  - Nav entries get a fixed slug. The href comes from the slug, never from the editable label (today it is `'/'+label.toLowerCase()` in `components/shell.tsx` and `components/menu/hamburger-menu.tsx`).
  - Split the packed keys:
    - `courses.step.*` and `courses.faq.*` (split on `**` by the component) become a label key and a body key each.
    - `contact.topics` and `admin.messages.tabs`/`columns` (delimited lists) become one key per item.
  - Move `nav` and `legalNames` (`lib/editorial.ts`) and the component literals (for example "Book a session", "Last updated: [DATE]", "Questions? Email [CONTACT EMAIL]") into the registry.
  - Acceptance: every page renders exactly as before, `tests/verbatim.test.ts` passes, and a test fails if a component renders a nav href built from a label.
- **Step 2 — Migration 0006** (reserved; Sprint 5.4 took 0007, which is independent, so 0006 runs after 0007), with its rollback and a pgTAP file:
  - `site_copy(key text pk, page text not null, draft_value text, published_value text, updated_by → profiles, updated_at, published_at)`.
    - `null` means "use the code default". `draft_value` differing from `published_value` means "unpublished change".
    - The key format is checked, and so is a hard length cap (the per-key limits live in the registry).
  - `site_copy_revisions(id, key, page, value, published_by, published_at)`, append-only.
  - No seed.
  - **RLS:**
    - anon and members may select `key, page, published_value` only, through a column grant (as in D35).
    - Staff may select all columns.
    - Staff (owner and assistants) may insert or update `draft_value` of any key, legal pages included (D39).
    - Nobody writes `published_value` directly.
  - **`public.publish_page(page text)`**, owner only, security definer, `private.is_owner()` checked first:
    - In one transaction, it copies `draft_value` to `published_value` for the page's changed rows (and its `image_slots`, from 5.6).
    - It writes one revision per changed key and stamps `published_at`.
    - It returns the keys it published.
    - `discard_page(page)` resets the drafts to the published values.
    - `restore_revision(id)` writes the revision's value as a new **draft**; it does not publish.
  - **Drop `public.pages`** (body, title, SEO; safe, it holds no data yet). Update the pgTAP files that reference it: the `insert into public.pages` fixtures in `supabase/tests/0001`–`0005`, the table list and count in `0001_schema.test.sql`, and the "anon sees published pages only" case in `0002_visibility.test.sql`. That case moves to `site_copy`. `site_settings` stays for structured settings (contact email, social links, coaching link).
- **Step 3 — Reads and the `copy()` refactor:**
  - `getPageCopy(page)` is `'use cache'` with `cacheTag('copy:'+page)`. It uses the anon client (cookie-less) and makes one query per page. It returns `Record<key,string>`: the code defaults with the **published** overrides on top.
  - `copy:global` covers the header, footer and nav.
  - Drafts are read **outside** `'use cache'`, with the staff member's own session client. The bundled Next docs don't allow `cookies()` inside a cache scope. They are used only by the 5.7a preview.
  - Server components `await getPageCopy(page)`. Client components get their strings by props or a `CopyProvider` context. No per-key queries.
  - Non-editable keys keep a synchronous `defaultCopy(key)` (rate-limit, auth and contact error messages in `lib/rate-limit.ts`, `lib/services/auth.ts`, `lib/contact.ts`).
  - `lib/editorial.ts` `titles` and `pages`, which are computed at module load today, become per-page reads.
  - **Writes:**
    - `saveCopyDraft(key, value, expectedUpdatedAt)` validates against the registry (D39 §6) and refuses a stale `expectedUpdatedAt` with a `conflict` result. It touches no public tag.
    - `publishPage(page)` calls the RPC, then `updateTag('copy:'+page)` (and `slots:`+page, and `copy:global` when the page is `global`).
    - Every write uses the signed-in user's client (D37).
  - Retire the Admin → Pages "Save and publish" screen (`components/admin/settings.tsx` `Pages`, `savePage`) and `getPublishedPage` (`lib/services/pages.ts`).
  - **Public catalogue from the database:** split off as **Sprint 5.5c** (D44). The copy refactor touched every public page.

- **Acceptance:**
  - With an empty `site_copy`, every page renders exactly as today and `tests/verbatim.test.ts` passes.
  - An assistant's draft never appears on the public page, and their `publish_page` call is refused by the database.
  - The owner's publish shows on the public page within seconds and expires only that page's tag.
  - pgTAP proves:
    - anon reads published values only
    - members can't write
    - an assistant can't publish
    - the owner can
    - every publish writes revisions
    - a restore creates a draft and doesn't go live
  - The updated 0001–0005 test files still pass after 0006.
  - A stale transcript save is refused (`RT409`) and stores nothing; a save after a reload works.

- **As built (5 Dec 2026, D44).** These choices differ from the plan above or settle what it left open:
  - Staff write drafts through security-definer functions (`save_copy_draft`, `discard_page`, `restore_revision`), not through table grants. They read drafts through `admin_site_copy(page)`. Column grants are per role, and members are `authenticated` too.
  - `public.pages` is also removed from 0002–0004, so a re-run can't bring it back. 0006 refuses to drop it if it holds rows.
  - The contact topics stay `editable: false`: the database checks each message's topic text word for word.
  - Services: `getDraftCopy`, `saveCopyDraft`, `publishPage` and `discardPage` (`app/actions/copy.ts`). Listing revisions and restoring one through the app arrive with the 5.7a editor; the database function exists.
  - A failed public read shows the code defaults and retries within a minute.
  - Each public route wraps its page in a `CopyProvider` for its copy page (`routeCopyPage`). The root layout provides `global`. Server components take the page's `CopyMap` as a prop. Every prerendered public page renders the same text and links as `main` (checked by comparing the two builds).
  - **SQL run order (DEV SQL Editor):** `0006_site_copy.sql`, then the pgTAP files 0001–0005 (fixtures updated) and `0006_site_copy.test.sql` (53 tests). 0007 and 0008 and their tests are unchanged.

#### Sprint 5.5c — Public catalogue from the database (split from 5.5b, D43, D44)
- **Goal:** with mocks off, the public pages show what is published in the database, not the mock catalogue. Since 5.5a, admin edits persist, but the public pages still read the mock catalogue.
- **Depends on:** 5.5a; `lib/supabase/anon.ts` and the failure fallback of `getPageCopy` (5.5b), which this sprint reuses.
- **Reads, with mocks off:**
  - Tiers, modules, lesson outlines (through `lessons_public`), free audio and its categories, and active prices are read with the anon client (cookie-less) inside `'use cache'`. Published content only; RLS decides, with no extra filter trusted in the app.
  - Tags per area: `tiers`, `tier:<slug>`, `audio`, `category:<slug>`.
  - Each admin action calls `updateTag` for exactly the areas it changes (a lesson save: its tier; a category publish: `audio` and its category; a price: `tiers` and the tier).
  - Members' own data (library, progress, entitlements) stays outside the cache, read with their session client.
- **Left over from 5.5b:**
  - Move the component literals that are still in components into the copy registry (`lib/copy.ts`), with label, page and limits. Examples: "Start listening — free", "Read the philosophy", "View the tiers", "Book a 1:1 session". This follows the step 1 rule: keys are settled before anyone edits them. `tests/copy-registry.test.ts` must keep passing, and every page must render as before.
- **Acceptance:** with mocks off, an owner's publish of a lesson, tier, price or category shows on the public page within seconds, a draft never does, and only the changed areas' tags expire. Members' own data is never cached.
- **As built (6 Dec 2026, D46).**
  - Queries in `lib/backend/catalog.ts`; cached reads in `lib/services/catalog.ts` (both modes, same tags); a failed read is cached for a minute and shown as an error, never as sample data.
  - Tags: `tiers`, `tier:<slug>`, `audio`, `category:<slug>`, and `catalog` on every entry as the fallback. Each admin action's tags come from `lib/services/expiry.ts`, looked up before and after the write; `tests/expiry.test.ts` fails for an action without an entry.
  - Migration 0009: `lessons.has_transcript` (generated, readable by anon, appended to `lessons_public`) and `public.tier_addresses()` (published and archived slugs, so the tier route can 404 unknown and draft slugs from a cached read while an owner still reaches an archived tier). No new index.
  - New member read `listProgress(lessonIds)`: a tier's progress in one call and one query.
  - Literals moved: buttons, small headings and notes of Home, About, Philosophy and Coaching. Still literal: the My library empty state, the home chapter labels, the calendar fallback messages, "About N minutes to read" (D46 point 10).
  - **SQL run order (DEV SQL Editor):** `0009_catalog_reads.sql` (needs 0000–0005), then `0009_catalog_reads.test.sql` (14 tests). The other files and tests are unchanged.

#### Cache invalidation (Gate 1, 10 Dec 2026, D50)
- **Problem:** the public reads of 5.5b/5.5c were cached with `cacheLife('max')` and expired only by admin actions. An edit made in the SQL editor or the Table editor never reached a tag, so the old content stayed until the server restarted.
- **Three layers:**
  1. **Admin actions (unchanged, D46):** each save calls `updateTag` for exactly the tags it touched (`lib/services/expiry.ts`, `app/actions/*`). The editor sees their own change at once.
  2. **The database (migration 0013):** a statement-level trigger (`trg_95_revalidate`) on `tiers`, `tier_prices`, `course_modules`, `lessons`, `audio_categories`, `audio_tracks` and `site_copy` calls `private.notify_revalidate()`, which signs `{"tables":[…],"ts":…}` with the Vault secret and queues a POST with `pg_net` to `/api/revalidate`. The route checks the HMAC (`x-rts-signature`, constant time), the timestamp (±300 s), the size (2 KB, 20 tables) and the rate limit, then maps tables to tags with its own allowlist (`lib/revalidate.ts`) and calls `revalidateTag(tag,'max')`. Tag names never come from the request. A write never fails because of the trigger.
  3. **Bounded lifetime:** database-backed reads use the `content` profile (`next.config.mjs`: stale 5 min, revalidate 1 h, expire 1 day) instead of `max`. Anything layers 1 and 2 miss shows within the hour. A failed read keeps the one-minute retry (`minutes`). Per-user data is never cached.
- **Safety net:** `pnpm cache:refresh` sends the same signed POST for every watched table, from the developer's machine, using `REVALIDATE_SECRET` and `NEXT_PUBLIC_SITE_URL` from `.env.local`. It prints the status code only.
- **Note:** `revalidateTag(…,'max')` is stale-while-revalidate: the first request after it may still get the old page and starts the refresh; the next one gets the new content.
- **Owner steps per environment:**
  - **DEV:** apply `0013_cache_invalidation.sql`, then run `0013_cache_invalidation.test.sql` (15 tests). Set `REVALIDATE_SECRET` in `.env.local` and restart `pnpm dev`. Leave DEV's Vault secrets unset (Supabase can't reach localhost; the triggers then do nothing) and run `pnpm cache:refresh` after an SQL edit.
  - **PROD:** apply 0013 and its test. Set `REVALIDATE_SECRET` in Hostinger (a different value from DEV). In the PROD SQL editor, run the two `vault.create_secret` commands from the 0013 header (`rts_revalidate_url` = `https://resettosovereignty.com/api/revalidate`, `rts_revalidate_secret` = the same value as Hostinger). Check delivery in `net._http_response` after an edit.
- **Limit:** the cache lives in each Node process's memory on Hostinger. With one instance, a revalidation reaches every visitor; a restart empties the cache. More than one instance would need a shared cache handler (not planned).

#### Sprint 5.6 — B2a: R2 setup and image upload/finalise
- **Goal:** the A1 mock is swapped for the real backend.
- **Avatar upload (moved from 5.5a, D43):** sign-up step 3 and Account store the member's photo through the same upload path (presign, magic-byte sniff, size and pixel caps, EXIF stripped), owned by the member, replacing the in-memory data URL (`lib/services/onboarding.ts`). `profiles.avatar_url` is written by the member's own client. Acceptance: a photo survives a restart; another member can't overwrite it; SVG and oversize files are refused.
- **Evaluation of the proposed architecture against this codebase:**
  - **Schema:**
    - `media_assets(id uuid pk, status, original_name, mime check in (jpeg,png,webp,avif), bytes, width, height, variants jsonb, r2_prefix, created_by → profiles, created_at, deleted_at)`
    - `image_slots(key text pk, page, draft_asset_id and published_asset_id → media_assets on delete restrict, draft_alt and published_alt (published: not null, check decorative or length>0), draft_focal_x/y and published_focal_x/y numeric check 0..1, updated_by, updated_at, published_at)`. **D39:** a row holds only edits (no row means the slot's default), drafts go live only through `public.publish_page(page)`, and `page` is the editor page the slot is published with. Shared slots belong to one page: tier photos to `courses`, audio fallback art to `listen`. `library.*` and `admin.hero` are edited in Admin → Images, because the preview can't show a member's library.
    - `image_slot_revisions(id, key, asset_id → media_assets on delete restrict, alt, focal_x, focal_y, published_by, published_at)`, written by `publish_page`. This replaces the mock's `SlotHistoryEntry` list, and a restore writes a draft. The cleanup job never removes an asset a revision references.
  - **RLS:**
    - `image_slots`: select for anon of the `published_*` columns only (column grant); staff select all. Insert/update of the `draft_*` columns for `is_owner()`, plus assistant if D5 allows (D23 default: owner only). Nobody writes `published_*` directly.
    - `media_assets`: select and insert for staff; status updates only by the service role (finalise); no hard delete for staff.
  - **Presigned PUT route:** `POST /api/images/presign` (Route Handler, Node runtime).
    - **F-19:** store the ticket with user, slot, size, type and expiry. Finalise refuses another user's ticket and an expired one. Decide whether an asset may fill a slot other than the one it was requested for (today it may). Acceptance: a test for another user, another slot and an expired ticket.
    - Server-side role check from verified claims.
    - zod body `{slotKey,name,type,size}`; rejects SVG and over-cap files.
    - Creates a `pending` asset and returns a short-expiry PUT URL to the private bucket `originals/{assetId}` (the ticket row is single-use; **the URL itself can be replayed until it expires**, so nothing may re-read the object after finalise), with `Content-Type` and `Content-Length` bound into the signature.
    - R2 needs CORS for the site origin.
  - **Originals are never served (SECURITY-REVIEW.md F-05, F-06).** Only variants re-encoded by sharp have a public address, with the type detected at finalise and `nosniff`. Re-encoding removes polyglot payloads and EXIF/GPS. Finalise reads the object **once**, checks and hashes (SHA-256) those bytes, and encodes from them. After finalise the asset is immutable. Contract: `lib/media-types.ts`.
  - **Finalise:** `POST /api/images/{id}/finalise`.
    1. Read the object back from R2.
    2. **Sniff magic bytes** (never trust the extension or MIME).
    3. Check pixel limits (`MAX_IMAGE_PIXELS` 50 MP and `MAX_IMAGE_DIMENSION`, from the header first, then sharp `limitInputPixels`) and the slot's minimum width.
    4. Run `sharp(...).rotate()` (applies EXIF orientation) `.withMetadata(false)` (strips EXIF and GPS) into WebP variants. Proposed widths: 640/1024/1600/2400, capped at the source width.
    5. Write `variants/{assetId}/{w}.webp` and mark the asset `ready`.
    6. On failure, mark it `failed` and return `processing-failed`.
  - **Route name:** **`/media/[key]` clashes with `public/media/`**, which already serves the hero films, posters and `sample-audio.mp3` (`components/film.tsx:8-16`, `lib/services/audio.ts:13`).
    - **Assumption:** Next serves `public` files before dynamic routes, so the clash is confusing rather than an outright error. Avoid it either way.
    - Use `/img/[...key]`, or move the film assets to `/film/`.
  - **Caching:**
    - The route streams from R2 with `Cache-Control: public, max-age=31536000, immutable`. Keys never change (new upload = new asset id), so immutable is safe.
    - Next's own `public/` files are served with `max-age=0` (bundled Next docs, `public-folder.md:30`). That does not affect this route.
    - **Unknown:** whether Hostinger's CDN caches responses from a Node.js app and honours this header. Checking response headers (`cf-cache-status` or the Hostinger CDN equivalent) on staging would settle it.
  - **Custom loader:**
    - `images.loader:'custom'` with `loaderFile:'./lib/image-loader.ts'` (documented in the bundled `next/dist/docs/.../images.md`).
    - It maps `(src,width)` to the nearest variant `/img/{assetId}/{w}.webp`. With a custom loader, Next's built-in optimiser is skipped, which saves server CPU.
    - Remove Unsplash/Pexels from `remotePatterns` and CSP (`next.config.mjs:7,41`).
  - **Revalidation:**
    - Next 16 `revalidateTag(tag, profile)` now requires a profile; calling it without a second argument is deprecated.
    - **D39:** a draft change touches no public tag. Publishing calls `updateTag('slots:'+page)`, which replaces today's `updateTag('slot:'+key)` in `app/actions/media.ts`.
    - Public slot reads are per page: `'use cache'` with `cacheTag('slots:'+page)`, using the anon client and published columns only. Today `getPublicImages` in `lib/services/public.ts` reads every slot under the `images` tag. A page that renders a shared slot group (for example tier photos on Home) also tags that group's page.
  - **Soft delete:**
    - Set `deleted_at` and hide the asset from the picker. A later cleanup job removes the R2 objects.
    - Deletion is blocked while any `image_slots.asset_id` references it (FK `restrict`, plus a friendly `in-use` error naming the slots).
  - **No seed (D39).** A missing `image_slots` row means the slot's default (`ImageSlotDef.defaultSrc`), the same rule as copy. `slotDefs` in `lib/home-media.ts` stays the registry.
  - **sharp on Hostinger: Unknown.**
    - sharp ships prebuilt Linux binaries (x64 glibc/musl), and Next's own image optimiser depends on it. If `next/image` works on the current Hostinger deploy, sharp very likely loads.
    - **Memory: Unknown** from the repo or docs. Rough figures: a 24-megapixel JPEG decodes to about 70–100 MB of pixel data, with peaks of a few hundred MB while resizing.
    - Under 4 GB RAM that is fine if `sharp.concurrency(1)` and `limitInputPixels` (for example 50 MP) are set, and only one finalise runs at a time (a queue or in-process lock).
    - To settle it, run a staging finalise of her largest photo and watch the process memory in hPanel.
  - **Disk persistence:**
    - Hostinger's Node.js docs say build folders (`hbuilds/`, `public_html/`) are **overwritten on every deployment**, and each deploy lands in a new versioned folder.
    - **Never store uploads on local disk.** This confirms R2 for originals and variants. Temporary files are acceptable only within a single request.
- **Dependencies:** 👤 R2 account and bucket (open question 9), Sprint 5.2, Sprint 5.3, A1 contracts (Sprint 4.1), D5.
- **Security acceptance:**
  - **Re-encode with sharp, strip EXIF and GPS, never serve originals.** A polyglot upload is served with nothing appended, and a photo with GPS is served without it. No route or public bucket address returns an original.
  - **F-11 and F-23:** `app/api/mock-images/` and the mock storage in `lib/services/media.ts` are deleted. Until then GET and the public read are closed when mocks are off (F-23 is fixed in code; add a direct test if the route outlives this sprint).

#### Sprint 5.7 — B2b: serving route, loader, slot wiring
- **Tasks:**
  - The `/img` route and the custom loader.
  - `getImage(key)` reads **published** values from the per-page cached read (`slots:<page>`). Drafts are read only in 5.7a preview.
  - Admin → Images saves a draft. Publishing is `publish_page(page)` (owner), and it expires `slots:<page>`.
  - The soft-delete guard. An asset used by a slot's draft or published value is in use, and deleting it is refused. An asset referenced only by a revision may be soft-deleted, but the cleanup job keeps its R2 objects so the revision can still be restored.
  - Remove the placeholder hosts.
- **Acceptance (manual):**
  - Replace the Philosophy hero in admin: the public page is unchanged until the owner publishes the Philosophy page, then shows it within seconds.
  - The response header shows `immutable`.
  - Deleting an in-use image is refused, naming the slot.
  - A photo with GPS EXIF downloaded from `/img/...` has no GPS data.

#### Sprint 5.7a — Visual site editor (D39)
- **Goal:** the owner and assistants edit every editable text and image on the real page, in the site's own look, and the owner publishes page by page.
- **Depends on:** 5.4 (verified staff sign-in), 5.5b (`site_copy`, `publish_page`, per-page reads) and 5.7 (image slots with draft and publish).
- **Preview route and draft mode:**
  - `POST /api/preview` (Route Handler) verifies the staff session (role read from `profiles.role`, D33) before calling `draftMode().enable()`. Exit is a Server Action that calls `disable()`. Neither runs inside a cache scope.
  - The iframe loads `/preview/<path>`. `proxy.ts` re-checks the staff role on **every** request and rewrites to the public page with an internal "preview" request header.
  - Drafts render only when draft mode is on, the request came through `/preview` **and** the staff check passed. The draft cookie on its own, or a public URL, renders published content.
  - Drafts are read outside `'use cache'`, using the staff member's own client. The bundled Next docs don't allow `cookies()` inside a cache scope.
  - **Headers on `/preview/*` only:**
    - `Content-Security-Policy` with `frame-ancestors 'self'`
    - `X-Frame-Options: SAMEORIGIN`
    - `X-Robots-Tag: noindex, nofollow`
    - `Cache-Control: private, no-store`

    Every other path keeps `frame-ancestors 'none'` and `X-Frame-Options: DENY`. In `next.config.mjs`, the global rule excludes `/preview/` and a second rule covers it.
  - Links inside the frame are intercepted by the bridge script and sent to the shell, which loads `/preview/<new path>`. A plain public URL can't be framed.
- **Markers:**
  - `EditableText` and `EditableImage` wrap each editable field.
  - Outside preview they render their children unchanged: no extra element, no attributes, no client code. A test renders a public page and finds no editor markup.
  - In preview they add `data-edit-key`/`data-edit-slot` and section ids.
  - The bridge script loads only in the preview layout, so it never ships in public bundles.
- **Shell (admin route, e.g. `/admin/site`):**
  - **Navigation:**
    - Breadcrumbs: Site → Page → Section → Field.
    - A page list (Site level).
    - A "Sections on this page" list that scrolls the frame to the section and highlights it.
    - A "Fields in this section" list. Every field can be reached from here without pointing into the frame, which is the keyboard and screen-reader path.
  - **Editing:**
    - Short text (`text`, `seo`) is edited inline.
    - Long text and Markdown (`longtext`, `markdown`) open in a side panel with a live preview. On a phone it is a bottom sheet.
    - The image panel has upload (5.6 flow), focal point and alt text.
    - A desktop/mobile width toggle sets the frame width.
  - **Saving:**
    - Debounced autosave to the draft (`saveCopyDraft` with `expectedUpdatedAt`). The frame updates at once and then refreshes.
    - An unpublished-changes bar shows the count of changed fields on this page, with **Publish page** (owner only; hidden and refused for assistants), **Discard** and **History** (list revisions per field; Restore makes a draft).
  - **States, all required:**
    - loading (frame and panel)
    - empty (a field still on its default shows "Default text" and can be reset to it)
    - error (save failed, with retry; the draft text is kept in the panel)
    - **conflict** ("Someone else changed this field": see theirs, keep mine, or take theirs)
    - validation (too long, required and empty, a link that isn't `/` or `https:`, HTML refused), shown at the field before saving
- **`postMessage` contract:**
  - The shell accepts messages only when `event.origin === location.origin` **and** `event.source === iframe.contentWindow`. The bridge accepts only from `window.parent` with the same origin.
  - Messages are typed. Unknown types are ignored.
  - No message carries a session token or HTML. Values are text, and the frame renders them through the same sanitising components.
- **Scope (D39):**
  - Inline: page content, SEO and legal pages. Assistants edit drafts of any field; only the owner publishes.
  - The "Site labels" list view: nav labels, buttons and form labels.
  - Not editable: error and system messages, auth emails, admin UI text and logos.
  - `library.*` and `admin.hero` images stay in Admin → Images.
- **Left over from 5.5c (D46 point 10):**
  - Move the four remaining literals into the registry (`lib/copy.ts`), with label, page, section, kind and limits: the My library empty state, the home chapter labels, the calendar fallback messages, and "About N minutes to read" (the number stays a placeholder in the text, not part of it).
  - Add a `members` copy page for the member pages (My library, Account). It needs a new migration that widens `site_copy`'s page check, with rollback and pgTAP. 0006 isn't edited (D45). Add `members` to `COPY_PAGES` and `routeCopyPage` in the same change.
- **Accessibility and mobile:**
  - Every control is reachable by keyboard, with visible focus.
  - The panels are labelled regions, and save and publish results are announced in a live region.
  - The frame has a title.
  - On a phone the frame is full width, the breadcrumbs collapse to Back + current level, and editors open as bottom sheets.
- **Acceptance:**
  - The owner edits the Home welcome inline and the public Home is unchanged. She publishes and Home shows it. History lists the old value, and Restore makes it a draft again.
  - An assistant edits a draft, sees no Publish button, and a direct `publish_page` call is refused.
  - A signed-out browser holding a copied draft cookie is sent to sign-in from `/preview/...` and sees only published content on public URLs.
  - A page on another origin can't frame `/preview/...` or any public page, and a `postMessage` from another origin or window changes nothing.
  - Two staff edit the same field and the second save shows the conflict state.
  - Works by keyboard alone and with a screen reader through the Section → Field lists. Checked on her phone (👤).
  - Public pages are still served from cache after an edit (a draft touches no tag) and after a publish (only that page's tag).

#### Sprint 5.8 — B3a: audio upload to R2 and lesson/course data model (roadmap S4.P1–S4.P2)
- **Existing vs missing:**
  - Existing: the 300 MB cap and MP3/M4A validation (`lib/upload.ts:3-9`), the upload UI (`components/admin/audio.tsx:21-40`) and the types (`lib/types.ts:12-41`).
  - **Missing:** presigned PUT, `confirmUpload` with a HEAD check and magic-byte sniff, a duration probe, storage rows and orphan cleanup.
- **Limits:**
  - A single PUT is fine for 300 MB. R2's single-request cap is about 5 GiB per Cloudflare's limits page; the exact byte figure varies between doc versions.
  - Multipart is not needed for size, but it would give resumable uploads on poor connections. Treat it as optional.
- **Behaviours the real implementation must not repeat** (from Sprint 4.3):

  | Mock behaviour today | Required behaviour | Acceptance check |
  |---|---|---|
  | The file is validated, then discarded (`components/admin/courses.tsx:21`, `lib/services/admin.ts:11`) | The file is stored in R2, and its key, size and duration are saved on the lesson/audio row | Upload a lesson file, reload the admin, and the file plays back (via Sprint 5.10) as the uploaded audio, not the sample |
  | The admin player always plays `/media/sample-audio.mp3` (`lib/services/audio.ts:13`) | The player plays the item's own stored file | A second lesson with different audio plays its own sound |
  | Fake progress, with no real failure path (`components/admin/audio.tsx:31-35`) | Real upload progress, and a stopped upload shows `UPLOAD_ERRORS.stopped` with a Retry button | Turn off the network mid-upload, see the error, retry, and the upload succeeds |
  | A module saves as `draft` with no publish control, and the public outline ignores module status (`lib/services/courses.ts:10`) | **Chosen and done in the mock:** modules have a status, the owner controls it, and the public respects it (`lib/services/visibility.ts`, `tests/public-reads.test.ts`). Enforce it in the schema | The rule is visible in the schema, and a draft module does not appear publicly |

- **F-10, upload keys.** `confirmUpload` and `saveLesson` accept any UUID as the upload key. Match it to a stored ticket (user, size, type, expiry, unused). Acceptance: a key that was never issued, was issued to someone else, has expired or was already used is refused, with a test for each. (`reorder` no longer accepts other collections; that part is done in `lib/schemas/admin.ts`.)
- **Covers.** Bring back the cover file input (hidden in `components/admin/audio.tsx`) on top of the media service. Acceptance: a cover changes only through `lib/services/media.ts`, and the owner-only image flag applies.

#### Sprint 5.9a — B3b: manual transcripts (launch)
- **Goal:** staff paste or upload transcript text, review it and approve it. Only approved text is public. No speech-to-text provider is needed.
- **Tasks:**
  - A `transcripts` table with versions (lesson/audio id, version, status `draft|approved`, body_md, created_by, approved_by, approved_at).
  - In the Transcripts editor: paste text, or upload a `.txt`/`.md`/`.docx` file. **Assumption:** `.docx` needs a parser. Leave it out if that adds a dependency she doesn't need.
  - Save draft, then approve.
  - Only `approved` text is exposed (`lib/services/audio.ts:6-11` and `lib/services/courses.ts:14` already filter).
  - **Draft and approved text are separate** in the mock already (`transcriptDraftMd`, `transcriptMd` in `lib/types.ts`). Keep that in the table.
  - **Discard draft** (owner-only) on a transcript with a pending draft. Today a pending draft can only be approved, and an unpublished item with one cannot be republished.
    - Acceptance: after discarding, the public text is unchanged, the draft is gone, and an item that has approved text for its current audio can be republished. An assistant is refused.
    - An item with no approved text goes back to "No transcript yet" and still cannot be published. Discarding must not mark old text as approved for audio that has been replaced since: the transcript must be approved again.
  - Optionally email staff when a draft is saved (`lib/services/emails.ts`).
- **Approval rule (open question 6):**
  - Approving a transcript on audio that's already live effectively publishes it.
  - Until she answers, the **default is owner-only transcript approval**. It is configurable later (for example a site setting `assistantsMayApproveTranscripts`, default `false`).
  - **As built (30 Nov):** owner-only on **published** items (`ASSISTANT_CAN_APPROVE_TRANSCRIPTS`, `lib/permissions.ts`). An assistant can still approve the transcript of an unpublished item, which publishes nothing until the owner publishes it. Whether launch needs the stricter rule is DQ2 (section 6a). Update D2 when she answers.
- **Publish rules:** the owner alone publishes and unpublishes (DB check plus `guard(true)`).
- **Behaviours the real implementation must not repeat** (from Sprint 4.3):

  | Mock behaviour today | Required behaviour | Acceptance check |
  |---|---|---|
  | A lesson without a file gets `transcriptStatus:'none'` and is hidden from Transcripts (`components/admin/courses.tsx:25`, `components/admin/audio.tsx:102`) | Every lesson and audio item appears in Transcripts with a clear status ("No transcript yet") and an "Add transcript" action | Create a lesson with no file: it is listed in Transcripts and text can be added |
  | Status sticks at `processing` forever after upload (`lib/services/admin.ts:13`) | No state without an exit. At launch there is no automatic processing, so an upload leaves the transcript at "No transcript yet" | Upload audio: the transcript status is "No transcript yet", never "Processing" |
  | Empty text gives the odd "Ready to review" error on approve (`lib/services/admin.ts:29`) | A plain message: "Add the transcript text before approving." | Approve with an empty box and see that message |
  | Publish is blocked with no way forward when the transcript can't be approved (`lib/services/admin.ts:23`) | The publish blocker lists each missing requirement ("Add audio", "Approve the transcript") with a link to fix it | Try to publish a lesson missing both: both reasons are shown and each link goes to the right screen |
  | Audio publish errors reuse the lesson message (`lib/services/admin.ts:23`) | Messages name the right item type | Publishing an audio item with no transcript names "audio", not "lesson" |

- **Acceptance (manual):**
  - The owner pastes text, saves a draft, approves it, and the text appears on the public page only after approval.
  - With the default setting, an assistant can save a draft but not approve it on a live item. (For unpublished items, see DQ2.)

#### Sprint 5.9b — B3b: automatic speech-to-text drafts (post-launch), blocked by D4
- **Goal:** automatically draft a transcript after upload. Staff still review and approve under the Sprint 5.9a rules.
- **Provider options (do not pick; D4):**
  - OpenAI speech-to-text (Whisper / GPT-4o transcribe)
  - Deepgram
  - AssemblyAI
  - Google Cloud Speech-to-Text
  - AWS Transcribe
  - Speechmatics
  - Rev.ai
- **Compare per provider:**
  - Maximum file size and duration. **Unknown, verify:** some cap uploads around 25 MB, which would need compression or chunking of 300 MB files.
  - Fetching audio from a signed R2 URL versus uploading it.
  - Webhook versus polling.
  - UK/EU data residency and retention.
  - Cost per hour.
  - Punctuation and paragraphing quality.
  - Custom vocabulary (avatar, sovereignty).
- **Tasks:**
  - Start a job on `confirmUpload`.
  - Use a webhook with signature (`TRANSCRIBE_WEBHOOK_SECRET`, `.env.example:45`), or polling.
  - Write the result as a new `draft` version.
  - "Regenerate" creates another draft version.
  - A failed job sets a `failed` status with a Retry action, never a permanent `processing`.
  - Email staff "A transcript is ready" (`lib/services/emails.ts`).
- **Acceptance (manual):** uploading audio produces a draft within the provider's processing time. A forced failure shows "Failed — retry", and the retry works.

#### Sprint 5.10 — B3c: signed playback and progress (roadmap S4.P3, S3.P2)
- **Tasks:**
  - **Signed playback:**
    - `/api/audio/url` issues an R2 GET URL with about a 5-minute expiry after an entitlement check (`lib/services/audio.ts:13` seam), with a rate limit.
    - The player already refetches once on error (`components/player.tsx:68`).
    - Keep `controlsList="nodownload"` and the context-menu block (`player.tsx:64`). Note that downloads cannot be fully prevented, only made hard.
  - **Progress:**
    - Use the existing `saveProgress` and beacon (`components/player.tsx:33-41`, `app/api/progress/route.ts`) to upsert `lesson_progress`.
    - Add free-audio progress (`components/catalog.tsx:65` TODO).
- **Dependencies:** Sprint 5.8. Not blocked by D4.
- **Acceptance (manual):**
  - A lesson plays for a member who owns it and fails for one who doesn't.
  - The URL stops working after expiry.
  - Close the tab mid-lesson, reopen on a phone, and it offers to resume at the right second.

#### Sprint 5.11 — B4a: Stripe products and checkout (roadmap S5.P1–S5.P2)
- **What's wired:**
  - the checkout button and the sign-in redirect with intent (`components/catalog.tsx:225-229`)
  - the success page with entitlement polling (`components/member.tsx:208-223`)
  - a CSP that allows Stripe (`next.config.mjs:5,14-16`)
  - env names (`.env.example:28-29`)
  - prices stored in pence, GBP (`lib/types.ts:21`)
- **Missing:** the SDK, products/prices, and `startCheckout` creating a Checkout Session server-side.
- **Needed from her 👤:**
  - a Stripe account (UK entity, GBP), business details and a bank account
  - whether she is VAT-registered (this decides **Stripe Tax** registrations and whether prices are tax-inclusive)
  - product names in her words ("Purchase…" per C2)
  - a statement descriptor
- **Tasks:** a Checkout Session with:
  - `currency:'gbp'` and `automatic_tax` (if she is registered)
  - the price looked up server-side (never from the client)
  - `client_reference_id` = member id, and the tier id in metadata
  - success and cancel URLs
- **F-17, refusals.** `startCheckout` must refuse a tier that isn't `published`, a tier with no published lesson, and a tier the member already owns. The price is always read server-side. Today it ignores tier status and ownership (`lib/services/checkout.ts`), and it counts a lesson as published even when its module is hidden: use `lib/services/visibility.ts`.
  - Acceptance: calling the checkout action directly for a hidden, archived or already-owned tier, or one with no visible lesson, is refused, with a test for each. A price sent by the client changes nothing.
  - The archived-tier exception (D26) gives access, never a new purchase.

#### Sprint 5.12 — B4b: webhooks, idempotency, disputes (roadmap S5.P3–S5.P4)
- **Tasks:**
  - `app/api/stripe/webhook/route.ts` reads the **raw body** (`await request.text()`) and calls `stripe.webhooks.constructEvent` with `STRIPE_WEBHOOK_SECRET`.
  - A `stripe_events(id pk)` insert-first table gives idempotency, so duplicate events become no-ops.
  - In one transaction: insert the purchase, upsert the entitlement (unique `member_id,tier_id`), and log it.
  - Handle `checkout.session.completed`, `charge.refunded` and `charge.dispute.created` (pause access, alert email per `lib/services/emails.ts`).
  - Return 2xx only after commit.
- **Acceptance (manual):** a test-mode purchase grants access once, even when the same event is resent from the Stripe dashboard. A webhook with a wrong signature returns 400.

#### Sprint 5.12a — Account deletion (pre-launch, D43)
- **Goal:** "Delete my account" works with mocks off. Today it is mock-only; staff are refused (5.5a, F-15).
- **Tasks:** in one server-only path, for a member (never staff, never the last owner):
  - Anonymise the profile: clear the name, email copy, sign-up answers and avatar.
  - Keep purchase and entitlement records (accounting and disputes), pointing at the anonymised profile.
  - End their sessions.
  - Delete the auth user with the service role (`auth.admin.deleteUser`), recorded as an allowed service-role use.
- **Depends on:** 5.12 (purchases are real, so what is kept is known) and 5.6 (the avatar file to delete).
- **Acceptance:** after deletion the person can't sign in, their name and email appear nowhere in the admin, their purchases still count in the totals, and a staff account is refused in the service and the database.

#### Sprint 5.13 — B4c: Cal.com coaching (roadmap S6.P1)
- **What's wired:** the coaching settings admin with Cal.com link validation (`lib/services/coaching.ts:7`), the fallback booking link (`components/coaching.tsx:14-16`) and CSP frames for Cal.com.
- **Missing:** the embed (`@calcom/embed-react` not installed).
- **Needed from her 👤:** a Cal.com account, event type(s), availability, and a Stripe connection inside Cal.com if sessions are paid at booking. Bookers are "participants".

#### Sprint 5.14 — B5: tutorial for lessons and course parts
- **Goal:** she can add a course part, add lessons, upload, add and approve the transcript, publish and check playback without help.
- **Also covers editing the site (5.7a, D39):** open a page in the site editor, move Page → Section → Field, edit text and images, see what is unpublished, publish a page (owner), discard, and open History and restore a revision (it comes back as a draft to publish). Say plainly what assistants can and can't do.
- **Format (to decide):** a short illustrated doc (`docs/admin-tutorial.md` exported to PDF) **or** an in-app "How this works" panel on Admin → Courses. Built from `docs/admin-flow.md` (Sprint 4.3) once Sprints 5.8, 5.9a and 5.10 work on staging.
- **Dependencies:** Sprints 4.3, 5.7a, 5.8, 5.9a, 5.10. Not blocked by D4; when 5.9b ships later, add a section on automatic drafts.
- **Acceptance (manual):** she follows it alone on staging and publishes a test lesson. She also changes a sentence and a photo on one page, publishes it, then restores the previous version from History and publishes that.

**After Phase 5:** roadmap S7 (hardening) and S8 (staging, DNS, launch) still apply.

**Launch hardening, F-21 (roadmap S7).** Enforce the CSP, with a report endpoint, instead of Report-Only (`next.config.mjs`). Limit `remotePatterns` to the paths in use; 5.7 removes the placeholder hosts. Acceptance: the enforced header is sent on every page, a test violation reaches the report endpoint, and `/_next/image` refuses an address outside the allowed paths.

---

## 4. Dependency map

```
Sprint 0.1 (version docs) ──► 4.3 docs/admin-flow.md is committable
Sprint 0.2 (build guard) ──► every production deploy
Sprint 4.4 (F-09, F-12, F-13) ──► next client demo
Sprint 4.5 (independent re-read) ══HARD══► Phase 5
Sprint 5.5a tier controls ──► the client managing tiers herself
Sprint 0.3 (send Q1, 8, 9, 10, 12) ──► her originals (C1), images (V1), accounts (5.2, 5.6, 5.11, 5.13), D3 (5.4), D5 (A1, B2)

C1 task 1 (named keys) ══HARD══► C1 task 5 (paste her originals)
C1 task 1 (named keys) ══HARD══► C3 (verbatim keys)
Her originals ──► C1 task 5
C1 task 1 ──► C2, C4/C5 labels (cleaner, not blocking)
C2 legal lines 350/370 ──► need her OK (Q3)

D1 palette ──► V2 ──► tier themes (Tier 2 "white") ──► R2 rem migration (same CSS; do V2 first)
V1 inventory ──► A1 slot list ──► B2 seed
D2 poster-as-slot ──► V4 (scope), A1, B2 slot list
D5 assistants and image rights ──► A1 (nav visibility), B2 RLS
V3, V4 independent ; V5 only if another mock demo happens

R1 ──► (after V1/V2 visuals settle) ; R2 ──► B1 profile.text_size (members)

A1 contracts ──► B2 ; A2 doc (4.3) ──► B5
5.1 Foundations ──► 5.2 DB/RLS ──► 5.3 B1a auth ──► 5.4 B1b (D3 settled: option 3, D33)
                                     │
                                     ├─► 5.5a content persistence ──► 5.8 B3a ──► 5.9a manual transcripts ──► 5.10 B3c ──► 5.14 B5
                                     │                                  └──► 5.9b auto drafts (blocked by D4, post-launch)
                                     ├─► 5.6/5.7 B2 (needs R2 account, D5)
                                     └─► 5.11/5.12 B4 Stripe (needs her account, VAT answer) ; 5.13 Cal.com (her account)
Q6 (assistant approves transcripts) ──► 5.9a approval setting (default owner-only until answered)
5.5b step 1 registry cleanup ══HARD══► 5.5b step 2 (no copy editable before keys are final)
5.4 B1b ──► 5.5b site copy (draft writes need staff sign-in)
5.5a ──► 5.5b first commit (stale transcript saves) and public reads (5.5c if split)
5.3 part B (Hostinger Mail) ──► staff invite email ; 5.6 ──► avatar upload ; 5.12 + 5.6 ──► 5.12a account deletion (pre-launch)
5.4 B1b + 5.5b site_copy/publish_page + 5.7 image drafts ──► 5.7a Visual site editor (D39) ──► 5.14 B5 (editing section)
Multiple Hostinger Node processes? (§7) ──► 5.7a needs a shared cache handler for updateTag
```

| Decision | Status | Blocks |
|---|---|---|
| D1 palette ratio | Open (pending mockup approval) | V2, tier themes (Tier 2), indirectly R2 timing |
| D2 film poster managed by client | Open | V4 scope, A1 slot list, B2 slot seed |
| D3 staff sign-in method | **Settled: option 3** (magic link + Google, no second factor; DECISIONS.md D33, 4 Dec 2026). Role from `profiles.role`; no aal2 check anywhere | Sprint 5.4, staff invite flow, `components/admin/shared.tsx` Security screen |
| D4 speech-to-text provider | Open; needed only after launch | **Only Sprint 5.9b** (no longer blocks 5.10 or B5) |
| D5 number of assistants and image permissions | Open | A1 navigation and permissions, B2 RLS, team invite UI |

---

## 5. Security checklist (Phase 5)

**Auth**
- [x] Review mode impossible in production (`tests/env-guard.test.ts`): a build guard fails when `DEPLOY_TARGET` is not `local`, `preview` or `production`, or when `NEXT_PUBLIC_REVIEW=1` or `NEXT_PUBLIC_USE_MOCKS=true` with `production`; a runtime check (`lib/runtime-target.ts`) repeats it (`lib/config.ts`, `next.config.mjs`; **Sprint 0.2**).
- [x] The 6-digit mock and every `rts-mfa` cookie are deleted. `switchIdentity` is refused and `rts-review` ignored on non-mock paths (**Sprint 5.4**; `tests/staff-live.test.ts`, `tests/env-guard.test.ts`).
- [x] Identity and role only from verified Supabase claims (`getUser()`/`getClaims()`), role from `public.profiles` on every request, never from cookies set by the client (**Sprints 5.3, 5.4**; `tests/staff-live.test.ts`, `tests/proxy-session.test.ts`).
- [x] Every admin action's guard is covered: a table-driven test fails if one is removed (`tests/admin-guards.test.ts`, **5.4**).
- [ ] Auth cookies `HttpOnly`, `Secure`, `SameSite=Lax`. Session refresh in `proxy.ts`.
- [ ] Redirect allow-list in Supabase. `safeNext` on every post-auth redirect (`lib/redirect.ts`).
- [ ] **No second factor exists at launch** (D3 settled: option 3, D33). The database helpers are `private.is_staff()` / `private.is_owner()`, role from `profiles.role`, no `aal` check. Staff security depends on their email/Google account. Mitigations required: short staff sessions, new-device sign-in alerts, owner-only sensitive actions, and staff asked to turn on 2-Step Verification for their Google/email account. Passkeys are a later upgrade. **5.4 (D40):** 12-hour staff sessions enforced by the app (Supabase time-boxing is Pro-plan only); new-device alerts recorded and queued, with email delivery 👤 pending the Hostinger alerts mailbox; owner-only actions tested. Asking staff to turn on 2-Step Verification is 👤.
- [ ] Account enumeration avoided (same response for known and unknown emails).

**Authorisation / RLS**
- [ ] RLS on every table, default deny. `is_owner()` / `is_staff()` helpers. pgTAP tests for each role × table × action.
- [x] `status` changes only by owner (DB trigger or policy plus `setStatus` guard). Saves never touch `status` (D3 in `docs/DECISIONS.md`). **5.5a:** `saveModule`/`saveCategory` refuse it (R-07), tiers through `setTierStatus`; pgTAP 0004 and 0008, `tests/content-live.test.ts`, `tests/admin-status.test.ts`.
- [ ] (Done for live items in the mock, `tests/admin-fields.test.ts`; see DQ2. RLS still to do.) Transcript approval is **owner-only by default**, because approving a transcript on live audio effectively publishes it (open question 6). Assistant approval only if she enables it, enforced in RLS, not only in the UI.
- [ ] (Done in the mock, `tests/public-reads.test.ts`; RLS still to do.) Transcript bodies visible publicly only when `approved` and the parent is published (and entitlement for lessons).
- [ ] Image slot writes per D5. Asset hard delete only by the service role.
- [ ] **Site copy and image drafts (D39).** anon reads `published_value`/`published_*` only (column grant). Staff write drafts of any key. Nobody writes published columns directly. `publish_page` is owner-only, runs in one transaction and writes revisions. A restore writes a draft. pgTAP covers each.
- [ ] Service-role key used only in server code (`import 'server-only'`), never in client bundles.

**Input validation**
- [ ] zod at every Server Action and Route Handler (`app/actions/*` TODOs).
- [ ] Uploads: magic-byte sniff, MIME allow-list, size caps (300 MB audio, image cap), no SVG, pixel limit, minimum width per slot, EXIF/GPS stripped.
- [ ] Transcript uploads: text types only, size cap, stored as Markdown and rendered sanitised.
- [ ] Markdown stays sanitised (`rehype-sanitize`, `components/editorial.tsx:19`).
- [ ] Site copy (D39): per-key max length from the registry. Links only to `/` paths or `https:`. No HTML. Required keys can't be published empty. Enforced in the server action, and the database enforces a hard cap and the key format.

**Visual editor (Sprint 5.7a)**
- [ ] Draft mode is enabled only by a Route Handler or Server Action after a verified staff check. The staff role is re-checked on every `/preview` request. Drafts render only for `/preview` plus a verified staff session, never from the draft cookie alone.
- [ ] Draft responses: `Cache-Control: private, no-store` and `X-Robots-Tag: noindex`. They are never written to the public cache. Draft reads use the staff member's own client outside `'use cache'`.
- [ ] Framing: `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN` only on `/preview/*`. Every other path keeps `frame-ancestors 'none'` and `DENY` (`next.config.mjs`).
- [ ] `postMessage`: both sides check `event.origin` and the source window. Messages are typed, and no tokens or HTML are sent.
- [ ] Editor markup and the bridge script are absent from public pages and bundles.
- [ ] Free-text onboarding and contact fields length-limited and escaped.

**Secrets**
- [ ] Only `NEXT_PUBLIC_*` values reach the browser. R2, Stripe, Supabase secret, transcription and SMTP keys stay server-side or in a dashboard.
- [ ] `.env*` git-ignored (already, `.gitignore`), and stays ignored when Sprint 0.1 un-ignores `docs/`. Secrets in Hostinger env settings. Rotate any key ever pasted into chat or logs.
- [ ] Never log tokens, full emails or signed URLs.

**Rate limiting**
- [ ] Auth: Supabase built-in limits plus app limits per hashed IP and email on magic link, sign-up and OTP.
- [ ] Contact form 5/hour per hashed IP (`lib/services/contact.ts:7-8`).
- [ ] Presign endpoints (images, audio), `/api/audio/url`, `/api/progress`.
- [ ] **Unknown:** whether Hostinger offers edge rate limiting or a WAF. Otherwise it is app-level only (Postgres table or in-memory per process; in-memory is unreliable across restarts).

**Transactions**
- [ ] Webhook fulfilment (purchase + entitlement + log) in one transaction.
- [x] Reorder writes transactional: `public.reorder_content` (0008), one RPC (**5.5a**).
- [ ] Asset finalise: DB status change only after variants are written. Orphan cleanup job.
- [x] Transcript approval: the version and the approval stamp are written together (`public.approve_transcript`, by version, R-05; **5.5a**).

**Webhook verification**
- [ ] Stripe: raw body plus `constructEvent`. Reject without a signature. Idempotency table.
- [ ] Transcription provider (5.9b, post-launch): verify signature or shared secret. Idempotent on job id.
- [ ] Cal.com (if webhooks are used): verify the signature.

**Error handling**
- [ ] Users see plain messages (existing copy). Server logs carry a request id with no secrets.
- [ ] Logged errors contain no personal data once the real database is live (Sprint 5.1).
- [ ] No stack traces in responses (`tests/result.test.ts` covers services). `app/error.tsx` stays generic.
- [ ] Failed uploads and transcriptions leave clear, retryable states (no permanent `processing`, unlike `lib/services/admin.ts:13` today; see Sprints 5.8 and 5.9a).
- [ ] CSP moves from Report-Only to enforced after the backend lands (`next.config.mjs:1-3,30`).

---

## 6. Open questions for the client

*(Plain language, ready to forward.)*

**Send now (Sprint 0.3):** questions 1, 8, 9, 10 and 12. **Send when relevant:** all others.

1. **[Send now] Your original texts.** Could you send your original wording for the welcome text, the philosophy (full piece), the philosophy introduction, the coaching card, About, the course tiers and anything else you wrote? We'll put them in exactly as written. We found places where your words were shortened, for example the line "It is meant to be read—until you notice, beneath the words, the quiet you came from" was cut short at the top of the Philosophy page.
2. **[When relevant] Editing your own texts later.** Once your texts are in, should the admin let you edit them yourself, or should they be locked so they can't change by accident?
   - **Answered (5 Dec 2026):** yes. She can edit every text and image except the logos, on the page itself. Changes stay as drafts until she publishes the page, and each published change can be restored. D39; Sprints 5.5b and 5.7a.
3. **[When relevant] "Purchase" in the legal pages.** The privacy and refund drafts say "what you've bought" and "before you buy". Is it OK to change these to "purchased" and "purchase" too?
4. **[When relevant] The name question.** Should the sign-up question read exactly "What would you prefer we call you?" It currently says "What should we call you?"
5. **[When relevant] The "what brought you here" question.** Is "What brought you to Reset to Sovereignty?" the exact wording you want above the free-text box?
6. **[When relevant] Assistant and transcripts.** Assistants can't publish lessons. Approving a transcript on audio that's already live puts that text on the site straight away, so it is a kind of publishing. For now, only you can approve transcripts. Would you like assistants to be able to approve them too?
7. **[When relevant] Colours (D1).** When you approve the mockup, roughly how much of each page should be light brown versus white? Tier 2 is currently "the white tier". What colour should it be in the new palette?
8. **[Send now] Images.**
   - Which of your 4 photos goes where (coaching, the image replacing the diver, and the other two)?
   - Should the opening-film still be an image you can change yourself (D2)?
   - Is the decoration you asked about the emblem in the full-screen menu (two profiles with a circle)? Should we soften it or remove it?
9. **[Send now] Accounts (we'll guide you through each).** Who should own each of these: you or us?
   - Supabase (database and sign-in)
   - Cloudflare R2 (audio and image storage)
   - Hostinger Mail (sign-in and alert emails)
   - Stripe
   - Cal.com

   For Stripe, are you VAT-registered in the UK? That decides how tax is shown at checkout.
10. **[Send now] Signing in to the admin (D3).** You don't want to scan a QR code with a second phone. Our proposal for launch: you and your assistants sign in with an email link or with Google.
    - There is no separate second security step. Your Google or email account's own security protects the admin, so please turn on 2-Step Verification there.
    - We'll keep admin sessions short and email you whenever a new device signs in.
    - Later, we can add a passkey: Face ID or fingerprint on the same phone or laptop.

    Is that OK?
11. **[When relevant] Transcripts (D4).** At launch, you or your team paste in or upload the transcript text, then approve it. Automatic transcription will come after launch, so there's nothing to choose now. When we get there: do you have a preference or budget for the service, and does the audio need to stay in the UK or EU?
12. **[Send now] Assistants (D5).** How many assistants will you have, and should they be able to change images on the site?
13. **[When relevant] Tutorial format.** Would you prefer a short guide you can print or keep, or step-by-step help inside the admin?
14. **[When relevant] Coaching.** Are coaching sessions paid when booking (through Cal.com), and how long is a session?
15. **[When relevant] Retired tiers.** If you ever retire a course tier, should people who already purchased it keep access? *(Built to match your lifetime-access decision, so they do, unless you say otherwise. `docs/DECISIONS.md` D26.)*
16. **[When relevant] Coaching page heading.** You gave us the wording for the coaching card on Home. Should the heading on the Coaching page change to match, or stay as it is?

### 6a. Open questions for the developer (not for the client)

- **DQ1. Demo catalogue.** Should one sample lesson in Module 2 be published in `lib/mocks/catalog.ts`, so the demo doesn't show an empty module? Until decided, it stays as it is.
  - **Answered 30 Nov 2026:** yes, and broader on purpose: every module of every published tier has at least one published sample lesson; the rest stay drafts. Recorded as D28; enforced by `tests/catalog.test.ts`.
- **DQ2. Transcript approval on unpublished items.** The plan says owner-only approval; the code makes it owner-only on live items. Keep that, or make approval owner-only everywhere for launch? Related to open question 6.
  - **Answered 30 Nov 2026:** keep the current behaviour. An assistant may approve a transcript on an unpublished item; on published items approval stays owner-only behind `ASSISTANT_CAN_APPROVE_TRANSCRIPTS = false`. Only the owner publishes. Recorded as D27.

---

## 7. Unknowns

| Unknown | Why it can't be verified here | How to settle it |
|---|---|---|
| Whether `docs/content.md` matches her originals | No originals in the repo; content.md is an agency rewrite | Compare against the texts she supplies (open question 1) |
| Whether the copy cuts came from G10's rewrite or from this build | `docs/content.md` says "Prepared by G10 Marketing… written from the client's brief", and the repo has no earlier version | **Developer action:** confirm with G10 before telling the client where the cuts came from |
| Which image is "the diver" | Remote images; only alt text in code | Open the Pexels/Unsplash URLs in `lib/home-media.ts` or ask her |
| Source dimensions of remote placeholder images and the hero videos | No network fetch done; no ffprobe locally | Fetch headers, or run `ffprobe public/media/*.mp4` |
| sharp works on Hostinger managed Node.js | Not in the repo or Hostinger docs found | Staging: a route that runs `sharp().metadata()` on a test image; check logs. Indirect sign: does `next/image` optimisation work on the current deploy? |
| sharp memory use at 4 GB RAM | Depends on image size and concurrency | Finalise her largest photo on staging with `concurrency(1)`; watch memory in hPanel |
| Hostinger CDN honours `Cache-Control` from the Node app | Not documented in sources found | `curl -I` the `/img/...` URL twice on staging and inspect cache headers |
| Hostinger runs one or several Node processes; restart frequency | Affects the in-memory mock store now and in-memory rate limits later | hPanel Node.js app settings, or log `process.pid` per request on the demo |
| Multiple Hostinger Node processes and cache invalidation | `updateTag` expires a tag only in the process that ran the action. Other processes keep serving the old page until their own cache expires (bundled Next docs, `self-hosting.md`, multi-instance cache coordination). Several processes would also need a shared `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Same check as the row above. If Hostinger runs more than one process, 5.7a (and every publish) needs a shared cache handler (`cacheHandlers` with `refreshTags`, backed by shared storage such as a Postgres table) before launch |
| Next behaviour when `app/media/[key]` and `public/media/*` coexist | Bundled docs cover only the exact-name conflict | Avoid it (use `/img`), or test in a branch |
| Supabase passkey session assurance level (`aal`) and GA date | Feature is beta/experimental (changelog 28 May 2026) | Supabase passkey docs and changelog at implementation time; test `getAuthenticatorAssuranceLevel()` after a passkey sign-in |
| Whether Supabase offers an email OTP MFA factor | Docs reviewed mention TOTP and phone only | Check the current Supabase MFA docs before any later second-factor work |
| Why her confirmation email didn't arrive (beyond "nothing sends") | No backend exists. **Assumption:** even with Supabase, the built-in SMTP only delivers to project team members, so custom SMTP (Hostinger Mail) is required | Confirm in the Supabase dashboard Auth → SMTP once the project exists |
| Speech-to-text provider file size and duration limits | Provider TBC (D4, post-launch) | Provider docs during D4 |
| R2 single-PUT exact maximum | Cloudflare docs say 5 GiB in one place and 5 GiB minus 5 MiB in another | Irrelevant at the 300 MB cap; recheck only if the cap grows |
| Whether legal drafts are her text or G10's | No authorship in the repo | Ask her or the G10 brief |
| Whether the PDFs in `docs/` are safe to commit (Sprint 0.1) | Not opened in this investigation | Check them before un-ignoring `docs/` |
| Real-device mobile issues | No browser testing by agreement; the list in Sprint 3.1/3.2 comes from code | Manual check on her phone model after Phase 3 |
| Which nameservers host the domain's DNS | Settled: DNS stays at Wix (the registrar). The Hostinger Mail MX, SPF, DKIM and DMARC records (Sprint 5.3, owner step 7) go in Wix DNS | Check the domain's NS records in the Wix dashboard still point to Wix |
| How many proxies sit in front of the Node app on Hostinger | Rate limits key on the last `X-Forwarded-For` entry (D32), which is right only with one trusted hop | On staging, log the raw `X-Forwarded-For` for a request from a known address |
| Whether the hosted demo has `NEXT_PUBLIC_REVIEW=1` baked in | Local `.env.local` has it; the Hostinger build env isn't in the repo | Check the Hostinger app environment variables |

---

## 8. Sources

**External sources consulted:**
- Supabase: [Passkey authentication](https://supabase.com/docs/guides/auth/passkeys), [Passkeys for Supabase Auth (Beta) changelog](https://supabase.com/changelog/46458-passkeys-for-supabase-auth-beta), [JS reference: auth passkey](https://supabase.com/docs/reference/javascript/auth-passkey)
- Hostinger: [Node.js file structure](https://docs.hostinger.com/node.js/file-structure), [How to redeploy a Node.js application](https://www.hostinger.com/support/how-to-redeploy-a-node-js-application/)
- Cloudflare R2: [Limits](https://developers.cloudflare.com/r2/platform/limits), [Upload objects](https://developers.cloudflare.com/r2/objects/upload-objects), [Presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- Next.js 16.4.6 bundled docs: `node_modules/next/dist/docs/` (`images.md` loaderFile, `revalidateTag`, `public-folder.md`)
