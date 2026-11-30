# PLAN — Client feedback (26–28 Nov 2026) for Reset to Sovereignty

**Written:** 29 Nov 2026 · **Revised:** 29 Nov 2026 · **Type:** investigation only (no code changed) · **Repo state:** `main` @ `ffe5c09`, clean.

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
- **The backend is the critical path.** It waits on client accounts (Stripe, Cal.com, Brevo, Supabase, R2) and on her answers. That is why Sprint 0.3 sends the blocking questions first.

---

## 2. Audit table

| ID | Item | Status | Evidence (file paths) | Notes |
|---|---|---|---|---|
| C1 | Her copy verbatim | **Partial** | `lib/copy.json` (460 keys, identical to `docs/content.md` lines; checked by script), `lib/editorial.ts:3-14`, `components/home.tsx:19-63`, `components/reading.tsx:16-47`, `lib/services/store.ts:51` | Source exists, but there are confirmed cuts and rewordings (§3, Sprint 1.1). Whether content.md matches her originals is **Unknown**: no originals are in the repo. content.md is a G10 rewrite, so some cuts may be G10's. |
| C2 | "buy" → "purchase" | **Missing** | `components/catalog.tsx:230,264`, `components/member.tsx:117,200`, `components/sign-in.tsx:49`, `components/sign-up.tsx:68`, `app/guide/page.tsx:18-27`, `lib/copy.json` keys 129, 249, 260, 261, 264, 280, 282, 326, 350, 370, 396, 406 | No Stripe product or Checkout text and no email template uses "buy" (`lib/services/emails.ts:4`). The full list is in Sprint 1.2. |
| C3 | Coaching card exact copy | **Missing** | Home coaching chapter `components/home.tsx:46-50` (uses `text(135)`, `text(136)`, "Book a session"); coaching hero `components/coaching.tsx:27` | Neither has her wording. **Assumption:** "card" means the Home coaching chapter. Confirm whether the /coaching hero changes too. |
| C4 | "What brought you here" → free text | **Missing** | UI `components/sign-up.tsx:80` (checkbox fieldset); options `lib/onboarding.ts:4`; validation `lib/services/onboarding.ts:28`; type `lib/types.ts:31` (`reasons: string[]`); admin view `components/admin/people.tsx:13`; test `tests/onboarding.test.ts` | No DB column or enum exists yet (no schema). Current legend: "What brings you to Reset to Sovereignty?" |
| C5 | Keep "What would you prefer we call you" | **Partial** | `components/sign-up.tsx:77` (label reads "What should we call you?"), `lib/services/onboarding.ts:27` (60-char clip), used by `components/member.tsx:29` greeting, shown in `components/admin/people.tsx:13` | The field exists and nothing overrides it. Gaps: the **label wording differs** from her phrase; members cannot edit it later (Account only edits `name`, `components/member.tsx:184-185`); the admin greeting uses `name`, not the preferred name (`lib/services/admin.ts:8` `me`). |
| V1 | Natural imagery; replace diver and coaching images; remove stress/calm | **Mocked** | `lib/home-media.ts:9-55`, `components/home.tsx:55-60`, `app/globals.css:381-410`, `public/icons/{stress,calm}.png` | Full inventory in Sprint 2.1. Which photo is "the diver" is **Unknown** (alt text says "Sunlight shining down through clear ocean water", Pexels 73759). Confirm by viewing. |
| V2 | Brown on light brown palette | **Missing** (gated D1) | Tokens `app/globals.css:26-41`; tier themes `:109-113`; tier types `lib/types.ts:10`; theme colours `app/layout.tsx:29`; contrast script `scripts/contrast.mjs` | Tier 2 = `white` (`globals.css:110`, `lib/mocks/catalog.ts:8`, label at `components/admin/courses.tsx:56`). Contrast calculation in Sprint 2.3. |
| V3 | Logo-derived motif: locate and tone down | **Missing** (not toned down) | `components/menu/sovereignty-symbol.tsx:16-26` + `components/menu/menu.css:39,78-133` (`/brand/hamburger-icon.png`, animated auras/ripples/breath); `rts-mark-*` in `components/shell.tsx:99`, `components/sign-in.tsx:21`, `components/states.tsx:21`, `app/error.tsx:4`; logo watermark `components/sign-in.tsx:17` | **Assumption:** the motif she asked about is the menu emblem (two profiles, centre circle). Possible echoes are the "orb" visuals `components/player.tsx:108` (`np-orb`) and `components/member.tsx:40` (`continue-orb`). |
| V4 | Hero film → still/poster for now | **Partial** | `components/film.tsx:8-88`; posters `public/media/hero-first-frame.jpg`, `hero-poster.jpg` (1280×720); reduced-motion logic `film.tsx:26-38,59,73-77` | Poster and reduced-motion handling exist. There is no "still only" mode, and the video always autoplays (`film.tsx:64`). Portrait posters were never delivered (`film.tsx:14-16`). |
| V5 | "Preview only" badges | **Partial** | Existing labels: `components/catalog.tsx:26` (Review price), `components/sign-up.tsx:59` (review note), `app/guide/page.tsx:38-45` | Most mocked actions carry no visible label. Full list in Sprint 2.2 (conditional). |
| R1 | Mobile pass | **Partial** | `app/globals.css` breakpoints (11× `max-width:767px`, 6× `1023px`, others), `components/menu/menu.css` | A responsive base exists, with tables shown as cards below 768px (`globals.css:252-258`). Several code-level risks are listed in Sprint 3.1/3.2. A real-device check is still needed. |
| R2 | Site-wide text size | **Partial** | Pre-paint `app/layout.tsx:14`; hook `components/hooks.ts:41-60`; member UI `components/member.tsx:195-196`; admin `components/admin/text-size.tsx`; CSS `app/globals.css:171,208-220,594-595` | localStorage only. No visitor control and no `rem`. Public pages mostly do not scale. The member label promises "reading pages and transcripts" and only paragraphs scale. |
| A1 | Admin image management UI | **Missing** | Reusable shell `components/admin/workspace.tsx:22-62`; primitives `components/admin/shared.tsx:17-25`; upload pattern `components/admin/audio.tsx:21-40`; client resize `components/profile.tsx:16-24` | Only a non-functional cover file input exists (`components/admin/audio.tsx:49`). |
| A2 | Lesson/course admin flow | **Mocked** (and partly broken) | `components/admin/courses.tsx:14-52`, `components/admin/audio.tsx:21-106`, `lib/services/admin.ts:11-31` | Step-by-step trace in Sprint 4.3. Behaviours the real build must not repeat are in Sprints 5.8 and 5.9a. |
| B1 | Real auth, email, 2FA | **Mocked** | `lib/services/auth.ts:6-20`, `lib/services/onboarding.ts:19-49`, `app/auth/callback/route.ts`, `app/auth/confirm/route.ts`, `proxy.ts`, `.env.example:14-19` | No Supabase client. SMTP is "configured in the Supabase dashboard" (`.env.example:48`), which is not set up. No email templates in the repo except the preview strings in `lib/services/emails.ts`. |
| B2 | Image pipeline | **Missing** | `lib/home-media.ts:4-5` TODO; `next.config.mjs:6-8,41` (CSP and remotePatterns for Unsplash/Pexels) | `sharp@0.35.5` is in `node_modules/.pnpm` only as a transitive dependency (Windows binary locally). It is not a direct dependency. |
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
  - Files: `lib/config.ts`, `next.config.mjs`. The guard must tell a real production target apart from the deliberate review preview build. **Assumption:** this uses an explicit variable such as `APP_ENV=production`, so the hosted demo still builds.
  - Acceptance: with `APP_ENV=production` and `NEXT_PUBLIC_REVIEW=1`, `pnpm build` fails and names the variable. The review build still succeeds.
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
  | Cover image upload (input ignored) | `components/admin/audio.tsx:49` | Audio editor | 5.6/5.7 |
  | Lesson audio file (validated, never stored) | `components/admin/courses.tsx:21` | Lesson dialog | 5.8 |
  | Transcription (no text produced; regenerate is a timer) | `lib/services/admin.ts:13,31` | Transcripts | 5.9a (manual), 5.9b (auto) |
  | Publish / unpublish (memory only, lost on restart) | `lib/services/admin.ts:23` | Audio editor, lesson dialog | 5.5 |
  | Playback (always the 60 s sample) | `lib/services/audio.ts:13` | every player | 5.10 |
  | Payment (timer grants access) | `lib/services/checkout.ts:5` | Tier page button, `components/member.tsx:208-223` | 5.11/5.12 |
  | Coaching booking (placeholder calendar) | `components/coaching.tsx:16` | Coaching · Booking | 5.13 |
  | Contact form (stored in memory, no email) | `lib/services/contact.ts:9-19` | Contact | 5.5 |
  | Emails (alerts, invites) | `lib/services/emails.ts` | not rendered | 5.3, 5.9a, 5.12 |
  | Team invite (no email) | `lib/services/admin.ts:41` | Admin · Team | 5.5 |
  | Avatar upload (data URL in memory) | `lib/services/onboarding.ts:52` | Sign-up step 3, Account | 5.5 (roadmap S2.P4) |
  | Delete account | `lib/services/member.ts:31` | Account | 5.5 (roadmap S2.P4) |
  | Page and settings saves | `lib/services/admin.ts:49-51` | Admin · Pages, Settings | 5.5 |

- **Tasks (if done):**
  - Add `components/preview-badge.tsx` (`<PreviewOnly what="…"/>`, rendered only when `REVIEW`), with a CSS token in `app/globals.css`.
  - Put the badge next to each row above.
  - Make sure `ReviewPrice` (`catalog.tsx:26`) uses the same look.
- **Acceptance (if done, manual):** in review mode, every row's UI shows the badge. With `NEXT_PUBLIC_REVIEW` unset, no badge appears.
- **Acceptance (if skipped):** she has a written list of the features that are still mocked.
- **Risks:** badge clutter on small screens. Use one compact pill style.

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
export type ImageErrorCode = 'type' | 'size' | 'too-small' | 'stopped' | 'processing-failed' | 'in-use' | 'forbidden'
```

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
  1. **Admin → Courses** (`components/admin/courses.tsx:29`): tier tabs and "Add module". The module saves to memory with `status:'draft'`, but modules have no publish control and the public outline ignores module status (`lib/services/courses.ts:10`). *Mocked, inconsistent.*
  2. **Add lesson** (`courses.tsx:33,35-49`): title, summary, audio file, free-preview checkbox. The file is validated (`:21`) and `requestUpload` returns an empty URL (`lib/services/admin.ts:11`). **The file is never uploaded or kept.** The duration is read locally (`components/admin/audio.tsx:19`). *Mocked.*
  3. **Transcript status after save:** with a file → `processing`, **forever** (nothing moves it on). Without a file → `none`, so the lesson is **hidden from Transcripts** (`components/admin/audio.tsx:102`). *Broken.*
  4. **Transcripts → review** (`audio.tsx:89-98`): the textarea starts empty (no draft text is ever generated). "Regenerate" flips status to `processing` and then `draft` after 1.2 s, with still no text (`lib/services/admin.ts:31`). "Approve" with empty text fails with the odd message "Ready to review" (`lib/services/admin.ts:29`). *Mocked, confusing.*
  5. **Publish** (owner only; `courses.tsx:26,50`, `lib/services/admin.ts:23`) requires `transcriptStatus==='approved'`, so a lesson without an approvable transcript **can never be published**. Audio errors reuse the lesson-specific message. *Broken path.*
  6. **Play** (`components/admin/audio.tsx:53`, public player `components/catalog.tsx:22`): always `/media/sample-audio.mp3` (`lib/services/audio.ts:13`). *Mocked.*
  7. **Persistence:** everything lives in process memory (`lib/services/store.ts:55-56`) and disappears on restart. On Hostinger a restart or a second process loses or splits the state. **Unknown** whether Hostinger runs more than one process. Checking the app's process settings in hPanel would settle it.
- **Task:** write `docs/admin-flow.md` with this screen list. For each screen, record what the user does, what happens today, and what is mocked or broken. Commit it, since Sprint 0.1 stops ignoring `docs/`.
- **Acceptance (manual):** `docs/admin-flow.md` exists in the repository. It covers all 7 steps above, and every step names its mocked or broken behaviour and the file it comes from.

### Phase 5 — Backend (B1 → B2 → B3 → B4 → B5)

Order by dependency: foundations and DB first (everything needs them), then auth, then R2 and images (smaller, shares R2 setup), then audio, then payments. B5 comes last.

#### Sprint 5.1 — Foundations (roadmap S0.P2–S0.P3)
- **Goal:** env contract, zod at every action boundary, logging, rate-limit helper and health route. The production build guard is now **Sprint 0.2**; this sprint only adds its variables to `lib/env.ts`.
- **Files:** `lib/env.ts`, `lib/schemas/*`, `app/actions/*` (zod), `app/api/health/route.ts`, `lib/rate-limit.ts`.
- **Acceptance:** `/api/health` returns 200. Invalid action input is rejected by zod with a field error. The Sprint 0.2 guard still fails a production build with review mode on.

#### Sprint 5.2 — Database and RLS core (roadmap S1.P1–S1.P4)
- **Goal:**
  - A Supabase project with migrations for: profiles (with `brought_you`, `preferred_name`, `text_size`), roles (owner/assistant/member), tiers, course_modules, lessons, audio, transcripts, entitlements, progress, messages, activity and pages.
  - RLS helpers `is_staff()` and `is_owner()`.
  - pgTAP tests and generated types.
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
  - Brevo SMTP in the Supabase dashboard 👤, with a sender domain that has SPF/DKIM/DMARC records on the domain's DNS at Hostinger 👤.
  - A redirect allow-list (site URL, staging URL, localhost).
  - Branded templates for confirm, magic link, invite and email change, using the copy in `lib/services/emails.ts`.
  - Delete `switchIdentity` and the review cookies on non-mock paths.
- **Rate limiting:**
  - Supabase Auth's own email/OTP limits (dashboard, raised once custom SMTP is on).
  - App-level limits on `sendMagicLink`/`startSignUp` per hashed IP plus email (uses `RATE_LIMIT_SALT`, `.env.example:35`).
  - A generic "If that address can be used, we've sent a link" response, so the site doesn't reveal which emails exist.
- **Acceptance (manual):**
  - Sign up with a real Gmail and Outlook address and receive the confirmation within a minute (not in spam).
  - Clicking it lands in My library.
  - Request 6 links in a minute and the 6th is refused politely.

#### Sprint 5.4 — B1b: staff sign-in. D3 proposed: option 3, awaiting client confirmation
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
- **Acceptance (manual):**
  - The owner signs in with a magic link or Google on one device.
  - An alert email arrives for a new device.
  - The staff session expires within the configured lifetime.
  - An assistant cannot reach owner-only actions.

#### Sprint 5.5 — CMS persistence (roadmap S3.P1–S3.P4)
- **Goal:** admin saves (pages, settings, tiers, modules, lessons, members, team, activity, contact messages) are persisted under RLS. The assistant cannot change `status` (DB check plus `setStatus` owner-only).
- **Acceptance (manual):** an edit survives a redeploy. As assistant, a publish attempt is refused by the database, not only hidden in the UI.
- **Split rule:** split into "content (tiers, modules, lessons, pages)" and "people and settings (members, team, activity, messages, settings)".

#### Sprint 5.6 — B2a: R2 setup and image upload/finalise
- **Goal:** the A1 mock is swapped for the real backend.
- **Evaluation of the proposed architecture against this codebase:**
  - **Schema:**
    - `media_assets(id uuid pk, status, original_name, mime check in (jpeg,png,webp,avif), bytes, width, height, variants jsonb, r2_prefix, created_by → profiles, created_at, deleted_at)`
    - `image_slots(key text pk, section, asset_id → media_assets on delete restrict, alt text not null check (decorative or length>0), focal_x, focal_y numeric check 0..1, updated_by, updated_at)`
  - **RLS:**
    - `image_slots`: select for anon (public read of key, asset, alt, focal); insert/update for `is_owner()`, plus assistant if D5 allows.
    - `media_assets`: select and insert for staff; status updates only by the service role (finalise); no hard delete for staff.
  - **Presigned PUT route:** `POST /api/images/presign` (Route Handler, Node runtime).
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
    - In Server Actions, use `updateTag('slot:'+key)`, as the code already does (`app/actions/admin.ts:10`).
    - Public slot reads use `'use cache'` + `cacheTag('slot:'+key,'images')`, like `lib/services/public.ts`.
  - **Soft delete:**
    - Set `deleted_at` and hide the asset from the picker. A later cleanup job removes the R2 objects.
    - Deletion is blocked while any `image_slots.asset_id` references it (FK `restrict`, plus a friendly `in-use` error naming the slots).
  - **Seed:** a migration inserts one `image_slots` row per Sprint 2.1 inventory row (except logos, avatars and videos) with `asset_id null`. The UI falls back to `ImageSlotDef.defaultSrc`.
  - **sharp on Hostinger: Unknown.**
    - sharp ships prebuilt Linux binaries (x64 glibc/musl), and Next's own image optimiser depends on it. If `next/image` works on the current Hostinger deploy, sharp very likely loads.
    - **Memory: Unknown** from the repo or docs. Rough figures: a 24-megapixel JPEG decodes to about 70–100 MB of pixel data, with peaks of a few hundred MB while resizing.
    - Under 4 GB RAM that is fine if `sharp.concurrency(1)` and `limitInputPixels` (for example 50 MP) are set, and only one finalise runs at a time (a queue or in-process lock).
    - To settle it, run a staging finalise of her largest photo and watch the process memory in hPanel.
  - **Disk persistence:**
    - Hostinger's Node.js docs say build folders (`hbuilds/`, `public_html/`) are **overwritten on every deployment**, and each deploy lands in a new versioned folder.
    - **Never store uploads on local disk.** This confirms R2 for originals and variants. Temporary files are acceptable only within a single request.
- **Dependencies:** 👤 R2 account and bucket (open question 9), Sprint 5.2, Sprint 5.3, A1 contracts (Sprint 4.1), D5.

#### Sprint 5.7 — B2b: serving route, loader, slot wiring
- **Tasks:**
  - The `/img` route and the custom loader.
  - `getImage(key)` reading from the DB, with `updateTag` per slot.
  - The soft-delete guard and the seed migration.
  - Remove the placeholder hosts.
- **Acceptance (manual):**
  - Replace the Philosophy hero in admin and the public page shows it within seconds.
  - The response header shows `immutable`.
  - Deleting an in-use image is refused, naming the slot.
  - A photo with GPS EXIF downloaded from `/img/...` has no GPS data.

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
  | A module saves as `draft` with no publish control, and the public outline ignores module status (`lib/services/courses.ts:10`) | Modules either have no status, or their status is respected publicly. Choose one and enforce it in the schema | The chosen rule is visible in the schema, and a draft module (if kept) does not appear publicly |

#### Sprint 5.9a — B3b: manual transcripts (launch)
- **Goal:** staff paste or upload transcript text, review it and approve it. Only approved text is public. No speech-to-text provider is needed.
- **Tasks:**
  - A `transcripts` table with versions (lesson/audio id, version, status `draft|approved`, body_md, created_by, approved_by, approved_at).
  - In the Transcripts editor: paste text, or upload a `.txt`/`.md`/`.docx` file. **Assumption:** `.docx` needs a parser. Leave it out if that adds a dependency she doesn't need.
  - Save draft, then approve.
  - Only `approved` text is exposed (`lib/services/audio.ts:6-11` and `lib/services/courses.ts:14` already filter).
  - Optionally email staff when a draft is saved (`lib/services/emails.ts`).
- **Approval rule (open question 6):**
  - Approving a transcript on audio that's already live effectively publishes it.
  - Until she answers, the **default is owner-only transcript approval**. It is configurable later (for example a site setting `assistantsMayApproveTranscripts`, default `false`).
  - This overrides the current D2 behaviour (`docs/DECISIONS.md` D2, `components/admin/audio.tsx:96`) until she confirms. Update D2 when she answers.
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
  - With the default setting, an assistant can save a draft but not approve it.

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

#### Sprint 5.12 — B4b: webhooks, idempotency, disputes (roadmap S5.P3–S5.P4)
- **Tasks:**
  - `app/api/stripe/webhook/route.ts` reads the **raw body** (`await request.text()`) and calls `stripe.webhooks.constructEvent` with `STRIPE_WEBHOOK_SECRET`.
  - A `stripe_events(id pk)` insert-first table gives idempotency, so duplicate events become no-ops.
  - In one transaction: insert the purchase, upsert the entitlement (unique `member_id,tier_id`), and log it.
  - Handle `checkout.session.completed`, `charge.refunded` and `charge.dispute.created` (pause access, alert email per `lib/services/emails.ts`).
  - Return 2xx only after commit.
- **Acceptance (manual):** a test-mode purchase grants access once, even when the same event is resent from the Stripe dashboard. A webhook with a wrong signature returns 400.

#### Sprint 5.13 — B4c: Cal.com coaching (roadmap S6.P1)
- **What's wired:** the coaching settings admin with Cal.com link validation (`lib/services/coaching.ts:7`), the fallback booking link (`components/coaching.tsx:14-16`) and CSP frames for Cal.com.
- **Missing:** the embed (`@calcom/embed-react` not installed).
- **Needed from her 👤:** a Cal.com account, event type(s), availability, and a Stripe connection inside Cal.com if sessions are paid at booking. Bookers are "participants".

#### Sprint 5.14 — B5: tutorial for lessons and course parts
- **Goal:** she can add a course part, add lessons, upload, add and approve the transcript, publish and check playback without help.
- **Format (to decide):** a short illustrated doc (`docs/admin-tutorial.md` exported to PDF) **or** an in-app "How this works" panel on Admin → Courses. Built from `docs/admin-flow.md` (Sprint 4.3) once Sprints 5.8, 5.9a and 5.10 work on staging.
- **Dependencies:** Sprints 4.3, 5.8, 5.9a, 5.10. Not blocked by D4; when 5.9b ships later, add a section on automatic drafts.
- **Acceptance (manual):** she follows it alone on staging and publishes a test lesson.

**After Phase 5:** roadmap S7 (hardening) and S8 (staging, DNS, launch) still apply.

---

## 4. Dependency map

```
Sprint 0.1 (version docs) ──► 4.3 docs/admin-flow.md is committable
Sprint 0.2 (build guard) ──► every production deploy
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
5.1 Foundations ──► 5.2 DB/RLS ──► 5.3 B1a auth ──► 5.4 B1b (D3 proposed: option 3, awaiting Q10)
                                     │
                                     ├─► 5.5 CMS persistence ──► 5.8 B3a ──► 5.9a manual transcripts ──► 5.10 B3c ──► 5.14 B5
                                     │                                  └──► 5.9b auto drafts (blocked by D4, post-launch)
                                     ├─► 5.6/5.7 B2 (needs R2 account, D5)
                                     └─► 5.11/5.12 B4 Stripe (needs her account, VAT answer) ; 5.13 Cal.com (her account)
Q6 (assistant approves transcripts) ──► 5.9a approval setting (default owner-only until answered)
```

| Decision | Status | Blocks |
|---|---|---|
| D1 palette ratio | Open (pending mockup approval) | V2, tier themes (Tier 2), indirectly R2 timing |
| D2 film poster managed by client | Open | V4 scope, A1 slot list, B2 slot seed |
| D3 staff sign-in method | **Proposed: option 3** (magic link + Google, no second factor). Awaiting client confirmation (open question 10) | Sprint 5.4, staff invite flow, `components/admin/shared.tsx` Security screen |
| D4 speech-to-text provider | Open; needed only after launch | **Only Sprint 5.9b** (no longer blocks 5.10 or B5) |
| D5 number of assistants and image permissions | Open | A1 navigation and permissions, B2 RLS, team invite UI |

---

## 5. Security checklist (Phase 5)

**Auth**
- [ ] Review mode impossible in production: a build guard fails when `DEPLOY_TARGET` is not `local`, `preview` or `production`, or when `NEXT_PUBLIC_REVIEW=1` or `NEXT_PUBLIC_USE_MOCKS=true` with `production`; a runtime check (`lib/runtime-target.ts`) repeats it (`lib/config.ts`, `next.config.mjs`; **Sprint 0.2**).
- [ ] `switchIdentity`, `rts-review` and `rts-mfa` cookies, and the 6-digit mock deleted from non-mock paths (`lib/services/auth.ts:6,20`, `proxy.ts:10-16`).
- [ ] Identity and role only from verified Supabase claims (`getUser()` or JWT verification), never from cookies set by the client.
- [ ] Auth cookies `HttpOnly`, `Secure`, `SameSite=Lax`. Session refresh in `proxy.ts`.
- [ ] Redirect allow-list in Supabase. `safeNext` on every post-auth redirect (`lib/redirect.ts`).
- [ ] **No second factor exists at launch** (D3 proposed option 3, pending confirmation). Staff security depends on their email/Google account. Mitigations required: short staff sessions, new-device sign-in alerts, owner-only sensitive actions, and staff asked to turn on 2-Step Verification for their Google/email account. Passkeys are a later upgrade.
- [ ] Account enumeration avoided (same response for known and unknown emails).

**Authorisation / RLS**
- [ ] RLS on every table, default deny. `is_owner()` / `is_staff()` helpers. pgTAP tests for each role × table × action.
- [ ] `status` changes only by owner (DB trigger or policy plus `setStatus` guard). Saves never touch `status` (D3 in `docs/DECISIONS.md`).
- [ ] Transcript approval is **owner-only by default**, because approving a transcript on live audio effectively publishes it (open question 6). Assistant approval only if she enables it, enforced in RLS, not only in the UI.
- [ ] Transcript bodies visible publicly only when `approved` and the parent is published (and entitlement for lessons).
- [ ] Image slot writes per D5. Asset hard delete only by the service role.
- [ ] Service-role key used only in server code (`import 'server-only'`), never in client bundles.

**Input validation**
- [ ] zod at every Server Action and Route Handler (`app/actions/*` TODOs).
- [ ] Uploads: magic-byte sniff, MIME allow-list, size caps (300 MB audio, image cap), no SVG, pixel limit, minimum width per slot, EXIF/GPS stripped.
- [ ] Transcript uploads: text types only, size cap, stored as Markdown and rendered sanitised.
- [ ] Markdown stays sanitised (`rehype-sanitize`, `components/editorial.tsx:19`).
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
- [ ] Reorder writes transactional (`lib/services/admin.ts:53` TODO).
- [ ] Asset finalise: DB status change only after variants are written. Orphan cleanup job.
- [ ] Transcript approval: the version and the approval stamp are written together.

**Webhook verification**
- [ ] Stripe: raw body plus `constructEvent`. Reject without a signature. Idempotency table.
- [ ] Transcription provider (5.9b, post-launch): verify signature or shared secret. Idempotent on job id.
- [ ] Cal.com (if webhooks are used): verify the signature.

**Error handling**
- [ ] Users see plain messages (existing copy). Server logs carry a request id with no secrets.
- [ ] No stack traces in responses. `app/error.tsx` stays generic.
- [ ] Failed uploads and transcriptions leave clear, retryable states (no permanent `processing`, unlike `lib/services/admin.ts:13` today; see Sprints 5.8 and 5.9a).
- [ ] CSP moves from Report-Only to enforced after the backend lands (`next.config.mjs:1-3,30`).

---

## 6. Open questions for the client

*(Plain language, ready to forward.)*

**Send now (Sprint 0.3):** questions 1, 8, 9, 10 and 12. **Send when relevant:** all others.

1. **[Send now] Your original texts.** Could you send your original wording for the welcome text, the philosophy (full piece), the philosophy introduction, the coaching card, About, the course tiers and anything else you wrote? We'll put them in exactly as written. We found places where your words were shortened, for example the line "It is meant to be read—until you notice, beneath the words, the quiet you came from" was cut short at the top of the Philosophy page.
2. **[When relevant] Editing your own texts later.** Once your texts are in, should the admin let you edit them yourself, or should they be locked so they can't change by accident?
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
   - Brevo (sign-in emails)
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
| Next behaviour when `app/media/[key]` and `public/media/*` coexist | Bundled docs cover only the exact-name conflict | Avoid it (use `/img`), or test in a branch |
| Supabase passkey session assurance level (`aal`) and GA date | Feature is beta/experimental (changelog 28 May 2026) | Supabase passkey docs and changelog at implementation time; test `getAuthenticatorAssuranceLevel()` after a passkey sign-in |
| Whether Supabase offers an email OTP MFA factor | Docs reviewed mention TOTP and phone only | Check the current Supabase MFA docs before any later second-factor work |
| Why her confirmation email didn't arrive (beyond "nothing sends") | No backend exists. **Assumption:** even with Supabase, the built-in SMTP only delivers to project team members, so custom SMTP (Brevo) is required | Confirm in the Supabase dashboard Auth → SMTP once the project exists |
| Speech-to-text provider file size and duration limits | Provider TBC (D4, post-launch) | Provider docs during D4 |
| R2 single-PUT exact maximum | Cloudflare docs say 5 GiB in one place and 5 GiB minus 5 MiB in another | Irrelevant at the 300 MB cap; recheck only if the cap grows |
| Whether legal drafts are her text or G10's | No authorship in the repo | Ask her or the G10 brief |
| Whether the PDFs in `docs/` are safe to commit (Sprint 0.1) | Not opened in this investigation | Check them before un-ignoring `docs/` |
| Real-device mobile issues | No browser testing by agreement; the list in Sprint 3.1/3.2 comes from code | Manual check on her phone model after Phase 3 |
| Whether the hosted demo has `NEXT_PUBLIC_REVIEW=1` baked in | Local `.env.local` has it; the Hostinger build env isn't in the repo | Check the Hostinger app environment variables |

---

## 8. Sources

**External sources consulted:**
- Supabase: [Passkey authentication](https://supabase.com/docs/guides/auth/passkeys), [Passkeys for Supabase Auth (Beta) changelog](https://supabase.com/changelog/46458-passkeys-for-supabase-auth-beta), [JS reference: auth passkey](https://supabase.com/docs/reference/javascript/auth-passkey)
- Hostinger: [Node.js file structure](https://docs.hostinger.com/node.js/file-structure), [How to redeploy a Node.js application](https://www.hostinger.com/support/how-to-redeploy-a-node-js-application/)
- Cloudflare R2: [Limits](https://developers.cloudflare.com/r2/platform/limits), [Upload objects](https://developers.cloudflare.com/r2/objects/upload-objects), [Presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- Next.js 16.4.6 bundled docs: `node_modules/next/dist/docs/` (`images.md` loaderFile, `revalidateTag`, `public-folder.md`)
