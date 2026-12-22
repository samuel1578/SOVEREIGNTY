# Decisions — Reset to Sovereignty v0 frontend

**Status:** accepted · 19 November 2026 · Sprint 1
**Read with:** `docs/audit/v0-frontend-audit.md` (findings F-001…F-035, conflicts C-01…C-10), `docs/structure-and-sections.md`, `docs/content.md`, PRD v1.1, SRS v1.1.

Where this file and an earlier document disagree, this file wins for the v0 build. Each entry names the finding or conflict it closes and what it supersedes.

---

## D1 — Hero film

**Decision.** The opening film plays **once**, never loops, and holds the last frame by swapping to the ended poster with a `Watch again` control.

- `<video autoPlay muted playsInline preload="metadata">`, no `loop`.
- **Sources, in this order:** MP4 is the main render and WebM is the fallback (client direction, 19 Nov 2026). The browser takes the first source whose `media` matches and whose type it can play:
  1. `/media/hero-9x16.mp4` — `media="(orientation: portrait)"`
  2. `/media/hero-9x16.webm` — `media="(orientation: portrait)"`
  3. `/media/hero-16x9.mp4`
  4. `/media/hero-16x9.webm`
- **Posters:** `hero-first-frame.jpg` (landscape) / `hero-mobile-first-frame.jpg` (portrait) while loading; `hero-poster.jpg` / `hero-mobile-poster.jpg` on `ended` and for reduced motion.
- `prefers-reduced-motion: reduce` means no autoplay, the ended poster and a centred `Play the film` button. The poster also shows from first paint through CSS, so nothing moves before hydration.
- `Experience it with sound` sets `currentTime = 0` and `muted = false`, then calls `play()`. It works from the loading, paused and ended states and toggles to `Mute` (`aria-pressed`).
- The duration is read from the video element, never hardcoded.

**Reason.** The film is the signature element of P01 and a Definition-of-Done line. A loop makes `Watch again` and the ended state meaningless.
**Closes:** F-001, F-002, C-01, C-02.
**Supersedes:** PRD V-06 and SRS HOME-01 "`autoplay muted playsinline loop`" (the `loop` part), and the WebM-first ordering in SRS HOME-01.
**Assets note.** The delivered WebM files (`HERO DESKROP (USE).webm`, `HERO MOBILE (USE).webm`) were copied, not renamed, to `hero-16x9.webm` and `hero-9x16.webm`, so the URLs have no spaces. The originals are untouched and can be deleted. The portrait posters `hero-mobile-first-frame.jpg` and `hero-mobile-poster.jpg` have **not been delivered**. Until they arrive, the portrait slots point at the landscape posters (`object-fit: cover` crops them). The constants are in `components/film.tsx`.
**Amended 22 Dec 2026 (final film).** `components/hero-film.tsx` replaces `components/film.tsx`. Files: `public/video/hero/hero-{desktop,mobile}.mp4`, with `-poster.jpg` (first frame) and `-end.jpg` (final frame) for each. MP4 only, no WebM. The client picks one file per device with `matchMedia('(max-aspect-ratio: 3/4), (max-width: 767px)')` and sets `src` only after that, so the other file is never requested. The server renders the matching poster in a `<picture>` (the LCP element, `fetchpriority="high"`). Under reduced motion, that `<picture>` shows the `-end.jpg` still from first paint. On `ended` the video keeps its last frame: no poster swap and no `Watch again`. Reduced motion, Save-Data, a blocked autoplay or a video error show the `-end.jpg` still. The video loads only when the visitor presses `Experience it with sound`, which then reads `Replay with sound`. The `Mute` toggle, timecode and progress line are gone. A pause button shows while the film plays (WCAG 2.2.2). `/video/hero/*` is served `immutable` and requested with `?v=`. Bump `VERSION` when you replace a file. `/media/hero-*` stay only for the default social image (`lib/seo.ts`).

## D2 — Assistants approve transcripts

**Decision.** `approveTranscript` is allowed for the **owner and the assistant** (staff + MFA), and both see `Approve and publish transcript`. Publish, unpublish, archive and delete of audio and lessons stay **owner-only**.
**Reason.** PRD BR-14: "public only after an owner **or assistant** approves it". This is also in the PRD §5 permission matrix.
**Closes:** F-003. **Supersedes:** the owner-only guard in the v0 mock.

**Amended (30 Nov 2026, SECURITY-REVIEW.md F-02; PLAN.md open question 6).** On **published** audio or lessons, approving, unapproving or replacing the transcript is owner-only, because it changes the public site. Assistants can still do it on drafts. One flag changes this: `ASSISTANT_CAN_APPROVE_TRANSCRIPTS` in `lib/config.ts` (default `false`).

## D3 — Saving never changes publish state

**Decision.** `saveLesson`, `saveAudio` (and every other save) keep the existing `status` for every role. Only the owner's `setStatus` changes `status`. A new lesson is created as `draft`.
**Reason.** PRD BR-06 and the permission matrix. An edit must never silently unpublish paid content, and assistants must never change publish state.
**Closes:** F-004.

## D4 — Review mode

**Deploy target (30 Nov 2026, SECURITY-REVIEW.md F-04).** `DEPLOY_TARGET` is required for every build and start, with no default. Valid values: `local` (a developer's machine, CI), `preview` (the hosted demo) and `production` (the live site). Mocks are **off** unless `NEXT_PUBLIC_USE_MOCKS=true`. Review mode and mocks work only with `local` or `preview`, both in the build and in the running environment.

**Decision.** `NEXT_PUBLIC_REVIEW=1` (with mocks on) is the only switch for:
- the floating role switcher,
- the MFA mock (any 6 digits),
- review-only sample prices: **Tier 1 = 4900 pence (£49.00)**, shown with a visible `Review price` badge so it can't be mistaken for launch content.

When `NEXT_PUBLIC_REVIEW` is unset, prices stay `null` (`£[PRICE]`, buy disabled), the switcher is hidden and every visitor is a Visitor. This works the same under `next dev` and `next start`, so a deployed preview can be reviewed.
**Reason.** The `NODE_ENV` gate made every gated state unreviewable on a production build, and M04 was unreachable because every price was `null`.
**Closes:** F-019, F-022, C-06, C-08. **Supersedes:** `REVIEW = USE_MOCKS && NODE_ENV !== 'production'`.

## D5 — Theme and colour system

**Decision.**
- **Theme toggle** in two places: an icon button in the header (sun/moon, `aria-label="Switch to dark mode"` / `"Switch to light mode"`) and the footer select `Light / Dark / System`. The choice is saved in `localStorage` (`rts-theme`) and applied before paint by a tiny inline script in `<head>`, so there is no flash. `System` follows `prefers-color-scheme` live.
- **Logos:** light logo on light surfaces, dark logo on dark surfaces and over the film.
- **60 / 30 / 10 colour rule** (client direction):

| Share | Role | Light | Dark | Where |
|---|---|---|---|---|
| **60 %** | Dominant neutral | `--bg #FFFFFF`, `--surface #FAF7F2`, `--line #E8E0D5` | `--bg #14100D`, `--surface #1E1814`, `--line #3A2F27` | Page and most section backgrounds, cards, reading surfaces (Philosophy, legal, transcripts), admin canvas |
| **30 %** | Secondary brand: earthy brown | `--ink #3B2A20`, `--ink-muted #6B5A4E`, `--clay #9C6B48` (outlines, icons, text on white), `--clay-text #80563A` (eyebrows and small clay text on surface/sand, because `--clay` is 4.26:1 on surface), `--sand #E8D9C6`, footer `#3B2A20` | `--ink #F4EEE3`, `--ink-muted #CDBFAF`, `--clay #D9B48F`, `--sand #2A211B`, footer `#0F0C0A` | Header text and nav, all headings and body text, footer band, anchor bands (Home "Three ways in", coaching and closing on sand/surface), eyebrows, outlines, Tier 1 surfaces, admin sidebar |
| **10 %** | Accent: blue | `--blue #3D6488`, hover `--blue-hover #2F5577`, `--blue-soft #A7C4DE` | `--blue #A7C4DE`, hover `#C3D7EA`, text on blue `#14100D` | **Interaction only:** primary buttons, links, focus rings, active states, progress fills, the sound button, toggles. `--blue-soft` is only for subtle hover and selected backgrounds |

- **No large blue section backgrounds.** The Home coaching band is a sand band with a blue CTA. Tier 3's soft-blue theme is a product identity and stays, scoped to Tier 3 surfaces.
- **Buttons:** primary = blue filled · secondary = brown outline · tertiary = blue text link. Never brown-filled primary CTAs.
- Inside sand bands, text links use `--blue-hover` (5.65:1). Plain `--blue` is 4.49:1 on sand, which is fine for button fills (UI, 3:1) but not for text.
- **Contrast targets:** ≥ 4.5:1 for text and ≥ 3:1 for UI components, in both themes. The computed ratios are listed in the comment block at the top of `app/globals.css`, and `node scripts/contrast.mjs` recomputes them.

**Closes:** F-034, F-029. **Supersedes:** structure §4 P01-7 "soft-blue band (`--blue-soft`)" for the Home coaching band, and structure §1.2 "toggle in footer" (it is now in the header too).

## D6 — Server boundary

**Decision.** All member and staff reads and mutations run as **Server Actions**. `app/actions/*.ts` files are thin `'use server'` wrappers with the **same function names and signatures** as the `lib/services/*` modules. The services and the mock store are `import 'server-only'` modules. Client components never import `lib/services/*`. Identity, MFA and `?mockError=1` are resolved per request from cookies and the `Referer` header through an `AsyncLocalStorage` request context. The mock store lives in server memory (`globalThis`), so all reviewers of one running instance share it.
- `requestUpload` receives the file's `{name, type, size}`, not the bytes. The mock never uploads, and the real flow uploads directly to R2 with a presigned PUT (SRS §9).

**Reason.** SRS SEC-03 and §9: privileged queries must never ship to the browser.
**Closes:** F-013.

## D7 — Caching

**Decision.** `cacheComponents` is on. Public pages render **without cookies or search params**. Public reads go through `lib/services/public.ts` (`'use cache'`, `cacheLife('max')`, tags `pages`, `audio`, `tiers`, `settings`), and save actions call `updateTag(...)`. Editorial overlays (draft banners, page edits) only appear when `REVIEW` is on. `?mockError=1` on server-rendered public pages is handled by a client gate, so it doesn't make the route dynamic.
**Reason.** SRS §13: public pages must stay cacheable on a cold-starting single instance.
**Closes:** F-011.

## D8 — Request-time gate

**Decision.** `proxy.ts` (Next 16's replacement for `middleware.ts`) gates `/admin/*` (except `/admin/security`) on a staff identity **and** a matching MFA cookie, and gates `/account/*` on a signed-in identity. Every server action re-checks role and MFA (`guard()`). The client-side redirect stays as UX only.
**Closes:** F-012.

## D9 — Markdown

**Decision.** `react-markdown` + `rehype-sanitize` run behind the existing `Article` component. The 68ch prose styles, the Avatar / Core Awareness comparison and the `#### ` section anchors are kept. Raw HTML is never rendered.
**Closes:** F-024.

## D10 — Security headers

**Decision.** Every response gets `Content-Security-Policy-Report-Only` (self, Stripe, Cal.com, R2, Supabase; `frame-ancestors 'none'`; `frame-src` allows Cal.com and Stripe), `Strict-Transport-Security` (2 years, `includeSubDomains`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` and a restrictive `Permissions-Policy`.
- The CSP stays **report-only** and needs `'unsafe-inline'` for scripts, because statically prerendered pages can't carry per-request nonces. Move to an enforced, nonce-based CSP once the real backend makes those routes dynamic.
**Closes:** F-014.

## D11 — Tooling

**Decision.** The `lint`, `typecheck` and `test` scripts exist. ESLint uses the flat config with `eslint-config-next`, Vitest runs in jsdom, `.env.example` lists every SRS §18 variable (values empty), and `.github/workflows/ci.yml` runs install (frozen) → typecheck → lint → test → check-terms → build.
**Closes:** F-027, F-035.

## D12 — Auth route stubs

**Decision.** The `/auth/callback` and `/auth/confirm` route handlers exist as stubs. They accept `next` only as a same-origin relative path (`/x`, never `//x` or `/\x`), otherwise they use `/account/library`, and they redirect there. Each is marked `TODO(backend): Supabase`.
**Closes:** C-07.

## D13 — Admin text size

**Decision.** Staff choose how large the admin text is: **Standard**, **Large** or **Extra large**.
- The first time a staff member reaches the admin (after MFA), a dialog asks them to choose. Picking an option previews it live, `Use this size` saves it, and Escape keeps Standard. They are not asked again.
- A `Text size` control at the bottom of the admin menu reopens the dialog at any time.
- The choice is stored in `localStorage` (`rts-text`) and applied to `<html data-text>` by the same pre-paint head script as the theme (D5), so there is no flash. Every admin font size, control height, table padding and the sidebar width scale from one CSS variable, `--ts` (1 · 1.18 · 1.36). The public site is unaffected.
- Standard itself is larger and more spacious than v0: admin body text 17 px (was 15 px), labels 15 px (was 13 px), roomier sidebar, tables, cards and section gaps.
- Copy: `docs/content.md` §8 (lines 558–563), appended so existing line-keyed copy is unchanged.

**Reason.** Client feedback (23 Nov 2026): the admin text should be bigger, and the owner prefers large type. A per-person setting keeps the default comfortable while letting anyone go larger.
**Backend.** Also store it on the staff profile so it follows them across devices (roadmap S2.P4).

## D14 — Contact page and admin inbox

**Decision.** A public **Contact** page (`/contact`, P15) with a feedback form, and a **Messages** inbox in the admin (`/admin/messages`, A12).
- **Form:** name, email, topic (four fixed choices) and message (10–5,000 characters). The same rules (`lib/contact.ts`) run in the browser and again in the server action. A hidden spam-trap field makes bot submissions look successful but stores nothing.
- **Where messages go:** each message is stored for the admin inbox **and** emailed to the owner as an alert (content §10). In the mock build nothing is emailed; the alert template is a preview in `lib/services/emails.ts`.
- **Who reads them:** owner **and** assistant (staff + MFA), so support questions can be answered without the owner. Members and visitors never see messages.
- **Statuses:** `new` → `read` → `archived`. Opening a message marks it read. Replies are sent from her own email app via a `mailto:` link, so there is no in-app reply.
- **Safety:** visitor-written text is shown as plain text (never through `Copy` or Markdown), and the email rule is strict enough to be safe in a `mailto:` link.
- **Links:** `Contact` is the sixth item of the main navigation (`nav` in `lib/editorial.ts`): header, menu (06) and footer Explore. Between 768 and 1099 px the header shows only the first five, and Contact stays in the menu. The page is in the sitemap. *Supersedes structure §1's five-item header nav (client request).*
- **Copy:** `docs/content.md` §9–§10 is a **draft awaiting client approval**, including `[REPLY TIME — client to confirm]`.

**Reason.** Client request (23 Nov 2026): a contact page with a feedback form, sent by email and readable in the admin.
**Backend.** Roadmap: `contact_messages` table and RLS (S1.P1, S1.P3), real insert with a rate limit (S3.P4), owner email alert (S6.P2).

## D15 — New pages open at the top

**Decision.** Every link to another page (header, menu, footer, buttons) opens the destination at the very top, so the hero shows first.
- `<html data-scroll-behavior="smooth">`: Next 16 no longer turns off the site's `scroll-behavior:smooth` during navigation unless asked. Without it the page-change scroll was animated and got cut short while the new page streamed in.
- `components/scroll-reset.tsx` (mounted in the Shell) scrolls to the top on every pathname change. Next on its own only brings the new page's content into view, below the header and hero edge.
- Not changed: back/forward keeps the browser's saved position, `#section` links still jump to their section (Philosophy contents), and query-only changes (filters, `?sent=1`) don't scroll.

**Reason.** Client feedback (23 Nov 2026): menu links and buttons landed mid-page, so visitors had to scroll up to check where they were.

## D16 — Home page revamp: scrollytelling with image slots

**Decision (24 Nov 2026).** The Home page becomes a scroll story, aiming for a "premium, immersive meditation app" feel **strictly inside the D5 palette**:
1. The film (D1), which slowly zooms and dims as you scroll.
2. Welcome copy that lights up word by word.
3. A sideways-scrolling **free audio row** with large artwork and play buttons (snap-scrolling on touch, ← → buttons on desktop).
4. Three **full-screen photo chapters** (Philosophy, Courses with tier price chips, Coaching). Each is pinned while the next slides over it.
5. A closing "Unplug. Remember. Return." on sand.

There is also a top progress line (clay) and chapter dots (desktop only). The header stays see-through over any `[data-dark]` photo section.
- **Image slots** are hard-coded in `lib/home-media.ts` (Unsplash placeholders). Audio cards use `coverUrl` when it is set, else the placeholder art. `images.unsplash.com` and `images.pexels.com` are allowed in `images.remotePatterns` and in CSP `img-src` until the owner's images are on R2.
- On photos, the primary button uses `#A7C4DE` on `#14100D`, the same pairing as the brown Tier 1 surface, so blue stays interaction-only.
- Under reduced motion every effect is off and all content shows statically.
- The "Three ways in" cards and the separate tier grid are dropped from Home. The chapters and the audio row cover them.

**Reason.** Owner feedback: the site felt bland. Mockups were reviewed and approved (A's photo sections mixed with C's audio rows).

---

## D17 — Listening pages and immersive player

**Decision (24 Nov 2026).** The same artwork-led treatment as Home (D16), strictly inside the D5 palette:
- **`/listen`:** a featured-audio photo hero (the newest audio for now; TODO(backend): owner-chosen), category chips, then one sideways artwork row per category. Signed-in members also see a "Continue listening" row with their in-progress course lesson (free audio has no saved progress yet). A photo "Ready to go deeper?" link to courses sits at the end. A single category shows a wrapping grid of artwork cards.
- **Audio page:** the cover fills the hero, with a frosted-glass player (play, drag-to-seek, ±15 s, speed). A details sidebar sits beside the transcript, and an "Up next" card replaces Previous / Next.
- **Artwork:** `coverUrl` when set, else placeholder art by sort order (`coverFor` in `lib/home-media.ts`). Cards of 5 minutes or less are square.
- **Player:** the bottom bar gains cover art and a thin progress line. Tapping it, or the ⌃ button, opens **Now playing, option B (immersive)**: the artwork fills the view and drifts slowly, a breathing orb sits in the middle, with large play/pause, ±15 s, speed, a **sleep timer** (5–60 min, then pause) and a link to details and transcript. It is full screen on phones and a large centred panel on laptops. It is a modal dialog: focus is trapped, Escape closes it and focus returns. It is static under reduced motion.

**Reason.** Owner approved the listen mockups (library, audio page) and chose player option B.

---

## D18 — Course pages revamp

**Decision (24 Nov 2026).** Course pages follow the same photo-led treatment, strictly inside D5. Tier identities stay: brown, white with a clay outline, and soft blue.
- **Tier cards everywhere** (`/courses`, the tier page and My library) show the tier photo on top and the tier colour panel below. Visitors see lessons, hours and price. Owners see a progress ring and "Continue". The whole card is one link.
- **`/courses`:** a photo hero, "How it works" as three numbered steps joined by a line, the tier cards and the FAQ.
- **Tier page:** the tier photo fills the hero, tinted with the tier colour (brown or blue; Tier 2 uses the neutral scrim). It shows the price, Buy and "Listen to a free preview". Owners instead see their progress and Continue (to the first unfinished lesson). Next comes a stats row (lessons, hours, modules, for life), then the modules as a numbered journey of collapsible sections with per-lesson status for owners, then "What you get", the other tiers, and a buy bar that sticks to the bottom for visitors once the hero scrolls away.
- **Lesson page:** a slim header in the tier colour with the breadcrumb, "Lesson n of N" and a tier progress bar for owners. The lesson plays from a photo "stage" with the shared glass player, plus the resume prompt. A "Lesson complete" card offers the next lesson. The "In this tier" list is grouped by module with done / in-progress / not-started dots (still a bottom sheet on phones).
- **Images:** one slot per tier, `tierArt` in `lib/home-media.ts`, plus `coursesHero`. Per-lesson progress is read lesson by lesson for now (TODO(backend): one batched read per tier).

**Reason.** Owner approved the course mockups (24 Nov 2026).

---

## D19 — Member dashboard and account revamp

**Decision (25 Nov 2026).** The same photo-led treatment, strictly inside D5:
- **My library:** a photo hero with the member photo and "Good morning/afternoon/evening, [name]." It is followed by a large **Continue your practice** card in the tier colours: lesson artwork, a breathing orb and a progress bar; **Resume plays from the saved spot and opens the full player** (`expand()` on the player). Then a calm summary (lessons completed, lessons to go, tiers owned). Then **My tiers**: owned tier cards with a "Next up" line, followed by tiers not yet owned. Then a **Next up** row (the next lesson in each owned tier plus free audio). New members get a welcome card with three steps instead of empty sections.
- **Not built yet (needs backend data):** "Time listened" and the "This week" chart from the mockup. There is no listening history to draw them from.
- **Account:** the same features as before (photo, name, email, purchases, sign out, delete), now in panels with a side menu (a sideways scroller below 1024 px). Purchases show the tier photo. **Preferences** is new: theme (Light/Dark/System, same setting as the header and footer) and **text size** (Standard/Large/Larger). Text size reuses `rts-text` / `--ts` from D13 and now also scales public **reading text** (`.prose`, transcripts). The rest of the public site is unchanged.
- **Images:** `libraryHero` and `libraryWelcome` in `lib/home-media.ts`.

**Reason.** Owner approved the dashboard mockups (25 Nov 2026).

---

## D20 — Admin revamp

**Decision (25 Nov 2026).** The admin keeps D5 and D13 (every size scales with `--ts`), with a calmer, more visual layout:
- **Sidebar** grouped into Overview, Content, People and Site, with an icon per area and the signed-in person at the top. The current page is marked with a blue edge on white. On phones it remains one sideways row (group labels hidden).
- **Dashboard** (`components/admin/dashboard.tsx`): a greeting on a photo (`adminHero`) with quick actions. **Needs your attention** shows new messages, transcripts to review and failed transcripts; a zero turns green with "All clear". **At a glance** tiles: Members with a running-total sparkline, Tier purchases (owner only), Free audio plays ("Counting starts when the site goes live"), and Lessons published. Two charts: **New members per week** (12 weeks, from `joinedAt`, with crosshair tooltip and table view) and **Members per tier**. A **recent activity timeline** grouped by day, and **content at a glance**.
- **Charts** (`components/admin/charts.tsx`): one series each in clay, so blue stays interaction-only. Each has a text summary, a hover tooltip and a "View as table" toggle.
- **Free audio list:** visual rows showing cover, status (dot plus word), length and transcript state, with drag-to-reorder kept. Status chips show counts, alongside a category filter and search. Items without their own cover show "Add cover".
- **Members:** three summary tiles; the table shows photo, name and email together, tiers as tier-coloured chips, and a progress bar.
- **Not built yet (needs backend data):** audio play counts, revenue, and purchase trends. They are labelled as coming, never faked.

**Reason.** Owner approved the admin mockups (25 Nov 2026).

---

## D21 — Smaller pages revamp

**Decision (25 Nov 2026).** The same photo-led treatment, strictly inside D5. Her copy is unchanged.
- **Philosophy:** a photo hero and a thin clay reading-progress line. The sticky side column has the contents list plus an estimated reading time. The opening paragraph has a drop cap. **Pull quotes are her own `>` lines** in the page text, shown as large sand bands; she picks them in the admin Pages editor, so no new screen is needed. The Avatar / Core Awareness pair shows as two contrasting cards (neutral and brown). The page ends with a photo card for "Explore the Audio Sessions" (existing heading kept).
- **About:** a portrait-led split, with her photo slot on one side and her story on the other, followed by the two existing buttons.
- **Coaching:** a brown split hero with the existing heading and intro and her portrait slot. The four session details are cards overlapping the hero. Three booking steps follow, then the booking panel (Cal.com placeholder and fallback unchanged) beside the booking copy and wellbeing note.
- **Contact:** a photo panel with the heading, intro, direct email and care note, beside the form. Topics are tap-to-pick chips (still radio inputs). The message has a character count.
- **Sign in and sign up:** a split screen with a photo, the logo and her line "You are not the avatar." beside the form. It is a short photo band on phones. The sign-up reasons and practice options are chips, and the step bar is clay.
- **Images:** `pageArt` in `lib/home-media.ts`.
- **Not built:** the "How I work" cards on About and the reply time and social links on Contact. They have no content or settings fields yet.
- **Fix:** the course "How it works" class was renamed `steps` → `how-steps`, so it no longer restyles the sign-up step bar.

**Reason.** Owner approved the smaller-pages mockups (25 Nov 2026).

---

## D22 — Environments (30 November 2026)

**Decision.** `DEPLOY_TARGET` is `local`, `preview` or `production`, required for every build and start, with no default. Mocks are off unless `NEXT_PUBLIC_USE_MOCKS=true`. Review mode and mocks work only with `local` or `preview`, and the running server checks this again.
**Reason.** The old guard was opt-in: a forgotten or misspelt variable shipped review mode.
**Where:** `lib/env-guard.mjs`, `lib/config.ts`, `lib/runtime-target.ts`, `next.config.mjs`, `tests/env-guard.test.ts`. The table of values is in `PLAN.md`, Environments.
**Closes:** SECURITY-REVIEW.md F-04. **Amends:** D4.

## D23 — Owner-only defaults, pending the client's answers (30 November 2026)

**Decision.** `ASSISTANT_CAN_EDIT_IMAGES = false` and `ASSISTANT_CAN_APPROVE_TRANSCRIPTS = false` (`lib/config.ts`). The second one covers **published** audio and lessons: approving, unapproving, replacing or regenerating a live transcript. An assistant can still work on, and approve, the transcript of an unpublished item.
**Reason.** Both change the public site. She has not answered yet (PLAN.md open questions 6 and 12). Whether approval should be owner-only everywhere is PLAN.md DQ2.
**Where:** `lib/image-upload.ts`, `lib/permissions.ts`, `lib/services/fields.ts`, `tests/admin-fields.test.ts`, `tests/media.test.ts`.
**Closes:** SECURITY-REVIEW.md F-02, F-03. **Amends:** D2.

## D24 — Transcripts keep draft and approved text apart (30 November 2026)

**Decision.** `transcriptMd` is the approved text and the only text a public read may use. `transcriptDraftMd` is staff-only. Editing changes the draft; approving makes the reviewed text live and clears the draft. `transcriptStatus` describes the draft. Replacing a live lesson's audio keeps the old approved text until a new one is approved, so the two may not match in between.
**Reason.** Editing used to take a live transcript off the site.
**Where:** `lib/types.ts`, `lib/services/admin.ts`, `lib/services/visibility.ts`, `tests/public-reads.test.ts`. Discarding a draft is planned (PLAN.md Sprint 5.9a).

## D25 — Draft content is never public (30 November 2026)

**Decision.** A lesson is public only when it, its module and its tier are all published. Draft and archived tiers, modules, lessons and audio do not appear in any public read, the sitemap or metadata, for anyone, staff included. Staff see them in the admin. The owner publishes modules from Admin → Courses; tier controls are planned (PLAN.md Sprint 5.5).
**Reason.** An assistant's new draft showed on the public site straight away.
**Where:** `lib/services/visibility.ts`, `components/admin/courses.tsx`, `tests/public-reads.test.ts`.
**Closes:** SECURITY-REVIEW.md F-18.

## D26 — Archived tiers stay with their owners (30 November 2026)

**Decision.** A member who already owns a tier keeps it, and its published lessons, after the tier is archived. The public cannot see it. Draft tiers are hidden from everyone, owners included. Owning an archived tier never allows a new purchase of it.
**Reason.** Tiers are sold with lifetime access. It stands unless the client says otherwise (PLAN.md open question 15).
**Where:** `tierVisible` in `lib/services/visibility.ts`, `tests/public-reads.test.ts`. The purchase rule is not built yet (PLAN.md Sprint 5.11, F-17).

## D27 — Assistant transcript approval on unpublished items (30 November 2026)

**Decision.** Keep the current rule, as built under D23: an assistant may approve, unapprove or replace the transcript of an **unpublished** audio item or lesson, because nothing becomes public until the owner publishes it. On **published** items, approval stays owner-only behind `ASSISTANT_CAN_APPROVE_TRANSCRIPTS = false`. Only the owner publishes. If the client asks for the stricter rule (PLAN.md open question 6), change the flag and the rule together.
**Reason.** This answers PLAN.md DQ2 without changing behaviour or the client-facing promise: the owner alone controls what is live.
**Where:** `lib/permissions.ts`, `lib/services/admin.ts`, `tests/admin-fields.test.ts`. **Amends:** D2, D23. **Closes:** PLAN.md DQ2.

## D28 — The demo catalogue has no empty module (30 November 2026)

**Decision.** Every module of every published tier has at least one **published** sample lesson in `lib/mocks/catalog.ts`, so no module looks empty on the demo. Other sample lessons stay drafts. This is broader than PLAN.md DQ1's "Module 2" wording on purpose.
**Reason.** The public demo is the client's review surface. Drafts are correctly hidden (D25), so an empty module reads as a fault rather than a sample.
**Where:** `lib/mocks/catalog.ts`, `tests/catalog.test.ts`. **Closes:** PLAN.md DQ1. **Related:** D25 (drafts stay hidden).

## D29 — The preview demo is behind HTTP Basic Auth (30 November 2026)

**Decision.** Every request to a `DEPLOY_TARGET=preview` site needs HTTP Basic Auth, enforced in `proxy.ts` for pages, Server Actions, Route Handlers, the mock image route and static assets alike. Static Next assets are **not** excluded: after the first prompt the browser sends the credentials for the same realm, so the site loads normally. Credentials are `PREVIEW_AUTH_USER` and `PREVIEW_AUTH_PASSWORD`, server-only, never `NEXT_PUBLIC_*`, compared in constant time. A wrong or missing header gets 401 with `WWW-Authenticate: Basic realm="Preview"`; credentials are never logged. It fails closed: with either variable missing or empty, a preview **build** fails (`lib/env-guard.mjs`) and a preview **runtime** answers 503 to every request. `local` and `production` are unchanged.
**Reason.** Identity is still a review cookie, so without a password any stranger can become the owner and read what the client and her staff typed (SECURITY-REVIEW.md F-13).
**Where:** `proxy.ts`, `lib/env-guard.mjs`, `.env.example`, `tests/preview-auth.test.ts`, `tests/env-guard.test.ts`. **Closes:** SECURITY-REVIEW.md F-13.

## D30 — R2 uses separate buckets for audio and images (4 December 2026)

**Decision.** Two private R2 buckets, named by `R2_BUCKET_AUDIO` (lesson and session audio) and `R2_BUCKET_IMAGES` (site image originals and their WebP variants), replace the single `R2_BUCKET`. Both share one account, endpoint (`R2_ENDPOINT`) and API token. `R2_BUCKET_IMAGES` is required from Sprint 5.6, `R2_BUCKET_AUDIO` from 5.8.
**Reason.** The owner created the two buckets. Separate buckets keep paid audio and public images under separate CORS, lifecycle and access rules: a mistake in the image serving route can't expose audio keys, and orphan clean-up rules can differ.
**Where:** `.env.example`, `lib/env.ts`, `tests/env.test.ts`.

## D31 — The environment is validated by phase (4 December 2026)

**Decision.** `lib/env.ts` lists every variable with its scope, whether it is a secret, its format, and the Phase 5 sprint that makes it required. A variable is required only with mocks off and once `BACKEND_SPRINT` reaches that sprint; each sprint raises `BACKEND_SPRINT` when it lands. Mock mode needs none. A set value must be well-formed even before it is required, and a secret-looking value (or any secret's value) in a `NEXT_PUBLIC_` variable is refused. Problems name the variable, never the value. `GET /api/health` answers 503 when the running environment fails the contract. `DEPLOY_TARGET` and the preview credentials stay with `lib/env-guard.mjs`.
**Reason.** The later sprints' keys (Stripe, Cal.com, alerts, transcription) don't exist yet, and the demo must keep running without any service. Failing at the sprint that needs a key keeps the contract honest without blocking work.
**Where:** `lib/env.ts`, `app/api/health/route.ts`, `tests/env.test.ts`, `tests/health.test.ts`.

## D32 — Rate limits: in memory for now, keyed by a salted hash (4 December 2026)

**Decision.** `lib/rate-limit.ts` keeps fixed-window counts in process memory, keyed by HMAC-SHA256 of the limit name and its parts with `RATE_LIMIT_SALT`, capped at 10,000 keys. Limits: sign-up 5 per 10 minutes and contact 5 per hour per caller address (counted only once the details are valid), progress 60 per minute per member. The refusal uses the site's copy (content.md line 335). The caller address is the last `X-Forwarded-For` entry (the one the host's proxy added), else `X-Real-IP`.
**Reason.** PLAN.md Sprint 5.1 (F-14) needs limits before the database exists. Memory counts reset on restart and aren't shared between processes, so Sprint 5.2 moves them to `private.rate_limits`. Whether Hostinger has one proxy hop is unknown (PLAN.md §7).
**Where:** `lib/rate-limit.ts`, `lib/services/request.ts`, `lib/services/onboarding.ts`, `lib/services/contact.ts`, `lib/services/member.ts`, `tests/limits.test.ts`.

## D33 — D3 settled: staff sign in without a second factor; the role lives in the database (4 December 2026)

**Decision.** D3 option 3 is settled. Owner and assistants sign in with a magic link or Google only. There is no MFA and no `aal2` check anywhere: the RLS helpers are `private.is_staff()`, `private.is_owner()`, `private."current_role"()` (renamed `private.user_role()` by D36) and `private.has_entitlement(tier)`, with no `*_mfa` variants. The role is always read from `public.profiles.role`, never from JWT claims the client can influence. Roles change only through `private.set_role` (owner only; the last owner can't be removed). User id, role and assurance are separate (F-22). The TOTP screen, the 6-digit mock and the aal2 gate in `secure()` are removed in Sprint 5.4.
**Also:** tiers are written by the owner only. SRS §8 let assistants edit tier copy, but the app (`setTierPrice`) is owner-only, and the database matches the app (D23).
**Reason.** The client doesn't want a second phone or QR code (PLAN.md open question 10). Mitigations: short staff sessions, new-device alerts and owner-only sensitive actions (PLAN.md Sprint 5.4), and staff turning on 2-Step Verification for their email or Google account.
**Where:** `supabase/migrations/0004_rls.sql`, PLAN.md Sprint 5.4 and §5, roadmap S1.P3–S1.P4. **Amends:** D3 decision table in PLAN.md.

## D34 — No Docker: migrations are applied by hand in the SQL Editor (4 December 2026)

**Decision.** There is no local Supabase, no `supabase init`, no `db reset` and no CI `db` job. Migrations are `supabase/migrations/NNNN_name.sql`. Each is complete, runs top to bottom in the Supabase SQL Editor with no edits, says what must run before it and whether it is safe to re-run, and records itself in `private.schema_migrations`. Each has a rollback in `supabase/rollback/NNNN_name.down.sql`. The owner applies them to a DEV project first. pgTAP tests are SQL Editor scripts that roll back. Types come from `npx supabase gen types typescript --project-id "$SUPABASE_PROJECT_REF"`.
**Reason.** The development machine doesn't run Docker. Hand-applied, re-runnable files keep the schema reviewable and reproducible without it.
**Where:** `supabase/`, roadmap S1.P1–S1.P4.

## D35 — Protected lesson and audio columns are not granted to the API roles (4 December 2026)

**Decision.** `anon` and `authenticated` may select only the outline columns of `lessons` and `audio_tracks`. `r2_key`, `mime`, `size_bytes`, the draft transcript and the approval stamps are never granted to them. The row policies decide which rows, and `lessons_public` (security invoker) shows the outline. The approved lesson transcript is read through `public.lesson_transcript(id)`, which checks preview or entitlement. Staff read full rows through `public.admin_lessons()` and `public.admin_audio_tracks()`, which refuse anyone but staff. Audio files are signed by the server (service role) after the app's check.
**Reason.** SRS §8 asks for a security-invoker `lessons_public` showing every visible lesson's outline *and* for `r2_key` and transcripts to be hidden from members without entitlement. Row policies alone can't do both, because a row is either readable or not. Column grants do both, and they are enforced by the database. The cost is that staff reads of protected columns go through two security-definer functions (the advisor may flag them; they check `private.is_staff()` first).
**Where:** `supabase/migrations/0004_rls.sql`.

---

## D36 — Migration 0005: shared rate limits, per-email limits, audio follows its category (4 December 2026)

**Decision.** (1) `private."current_role"()` is renamed `private.user_role()`; `is_staff`, `is_owner` and `can` are recreated on it and the old function is dropped (applied migrations are never edited). (2) A free-audio track is public only when the track and its category are both published. (3) Rate limits are counted in the database by `private.rate_limit_hit(key, max, window_seconds)`: one statement deletes expired rows and upserts the count, each row carries its own `expires_at` (windows differ per limit), and only `service_role` may call it (through `public.rate_limit_hit`). With mocks on (D6), or if the call fails, the count stays in process memory and the failure is logged. (4) Sign-up and contact are always limited per normalised email (sign-up 3 an hour, contact 5 an hour) and per client address when there is one; with no address there is no shared "unknown" count. The address is `TRUSTED_PROXY_HOPS` entries from the end of `X-Forwarded-For` (default 1; 0 trusts no forwarding header). The refusal reads "Too many attempts. Please try again later."
**Reason.** A quoted keyword is easy to call wrongly. A published track in a draft category should not be reachable. Memory counts reset on restart and aren't shared between processes. A shared "unknown" bucket let one caller lock everyone without an address out, and per-address limits alone don't protect one inbox from repeated sign-up links.
**Where:** `supabase/migrations/0005_followups.sql`, `supabase/tests/0005_followups.test.sql`, `lib/rate-limit.ts`, `lib/supabase/service.ts`, `lib/services/request.ts`, `tests/limits.test.ts`, `tests/rate-limit-db.test.ts`. **Amends:** D32, D33 (helper name).

## D37 — The service-role client is never used for admin writes (4 December 2026)

**Decision.** `SUPABASE_SECRET_KEY` and `lib/supabase/service.ts` are for server work no signed-in person does: shared rate limits, the Stripe webhook, staff invites and scheduled jobs. Admin writes (Sprint 5.5) and every member action use the signed-in user's own Supabase client, so RLS, column grants and the guard triggers (owner-only status, live transcripts, the last owner) apply to them.
**Reason.** The service role bypasses RLS and the guard triggers treat it as trusted (0004). An admin write through it would skip every rule the pgTAP tests prove.
**Where:** `lib/supabase/service.ts`, PLAN.md Sprint 5.5.

## D38 — Real sign-in: magic links through /auth/confirm, httpOnly sessions, the same reply for every address (4 December 2026)

**Decision.** With mocks off (Sprint 5.3), sign-up and sign-in are passwordless Supabase Auth. `startSignUp` calls `signInWithOtp` with `shouldCreateUser: true` and the sign-up answers as user metadata (never a role; never the photo, which waits for Storage in 5.7); the auth.users trigger writes the profile as a member. `sendMagicLink` uses `shouldCreateUser: false`. Every email link goes to `/auth/confirm` with `token_hash` and `type` (`verifyOtp`), so it works in any browser; the templates are in `supabase/templates/`. Google comes back through `/auth/callback` (`exchangeCodeForSession`) and is offered only when `NEXT_PUBLIC_GOOGLE_SIGN_IN=true`. The session cookies are httpOnly (there is no browser Supabase client); `proxy.ts` refreshes them from verified claims on every request and keeps a harmless `rts-auth=1` hint for the navigation. The person and their role are read from `public.profiles` on every call (F-15). Known and unknown addresses get the same reply (F-20); only an outage is an error. Sign-in is limited per address (5 per 10 minutes) and per email (5 per hour), on top of Supabase's own limits.
**Reason.** Token-hash links survive being opened on another device, which PKCE links don't. httpOnly cookies keep a script injected into the page from reading the session. Reading the role from the database means a demotion takes effect on the next request.
**Not yet:** staff navigation and `/admin` with mocks off (5.4), deliverability from her domain (Hostinger Mail SMTP and the Wix DNS records, 👤).
**Where:** `lib/services/auth.ts`, `lib/services/live-auth.ts`, `lib/services/onboarding.ts`, `lib/supabase/server.ts`, `lib/supabase/proxy.ts`, `proxy.ts`, `app/auth/*/route.ts`, `supabase/templates/`, `tests/auth-live.test.ts`, `tests/proxy-session.test.ts`.

## D39 — Everything editable, edited in place: code registry, database overrides, draft and publish (5 December 2026)

**Decision.** The client can edit every text and image on the site except logos (client decision, 26–28 Nov), in a visual editor that shows the real public page.
1. **Code registry, database overrides.** `lib/copy.ts` and `lib/home-media.ts` stay the registry. Each copy entry gains `label`, `page`, `section`, `kind` (`text` | `longtext` | `markdown` | `seo`), `maxLength`, and optionally `required` and `editable: false`. The database stores only edits: a missing row means the code default. Copy is never seeded.
2. **Draft and publish.**
   - `site_copy(key pk, page, draft_value, published_value, updated_by, updated_at, published_at)`.
   - `site_copy_revisions`: every published change, restorable.
   - `image_slots` (Sprint 5.6) gets the same draft and published columns, and `image_slot_revisions` keeps its published history.
   - `public.publish_page(page)`, owner only, publishes a page's copy and images in one transaction and writes the revisions.
   - Assistants edit drafts only (D3). Restoring a revision writes it as a new draft; it never goes live directly.
3. **Read path.**
   - One cached query per page: `'use cache'` with `cacheTag('copy:<page>')`, plus `copy:global` (header, footer, nav) and `slots:<page>` (images).
   - The cached read uses the anon (publishable-key) client, and RLS lets anon read `published_value` only.
   - There are no per-key queries: components receive one object per page.
   - Publishing calls `updateTag` for that page only.
   - Drafts are read **outside** the cache, with the staff member's own session, because `cookies()` can't be read inside `'use cache'` (bundled Next docs, `use-cache.md`, Draft Mode).
4. **Visual editor (PLAN.md Sprint 5.7a).**
   - An admin route shows the real public page in an iframe, in Next.js draft mode.
   - Draft mode is enabled only for a verified staff session. The staff role is re-checked on every draft request, and the draft cookie alone renders published content.
   - Draft responses are uncached and `noindex`. Only the preview route sends `frame-ancestors 'self'` (and `X-Frame-Options: SAMEORIGIN`); every other route keeps `DENY`.
   - `EditableText` and `EditableImage` do nothing outside draft mode.
   - The shell and the frame talk by `postMessage`, and both sides check the origin and the source window.
5. **Scope.**
   - Editable inline: page content, SEO, and the legal pages. Assistants may edit drafts of any key, legal included; only the owner publishes.
   - Editable in a "Site labels" list: repeated UI labels (nav, buttons, form labels).
   - Not editable at launch: error and system messages, auth emails, admin UI text and logos.
6. **Validation.**
   - Each key's maximum length comes from the registry.
   - Markdown is sanitised as now (D9).
   - Links may point only to `/` paths or `https:`. No HTML is allowed.
   - A `required` key can't be published empty.
   - The server action enforces the per-key rules. The database enforces a hard length cap and the key format.
7. **Tests.**
   - `tests/verbatim.test.ts` checks code defaults only. A database override is the client's own later edit.
   - pgTAP proves:
     - anon reads published values only
     - members can't write
     - an assistant can't publish
     - the owner can
     - every publish writes revisions
     - a restore creates a draft and doesn't go live

**Reason.** The client wants to edit everything herself (PLAN.md open question 2, answered). The owner wants editing to look and feel like the real website.
- Keeping defaults in code keeps the verbatim tests, types and the "never invent client copy" rule.
- Storing only overrides avoids a seed that drifts from the code.
- Per-page tags keep public pages static, and a publish invalidates one page.
- Draft and publish let assistants contribute without changing the public site (D3).

**Amends:**
- D7: editorial overlays now also appear in draft mode for verified staff, not only in review mode.
- D10: the preview route may be framed by the same origin.
- D23: a draft doesn't change the public site. Whether assistants may edit image *drafts* still follows D5, owner-only until she answers.

**Supersedes:**
- The `public.pages` body, title and SEO fields (0002) and the Admin → Pages "Save and publish" screen. Their content moves to `site_copy`, and 5.5b retires them.
- The `pages`, `images` and `slot:<key>` cache tags.
- The `image_slots` seed in PLAN.md Sprint 5.6: a missing row now means the default.

**Where:** PLAN.md Sprints 5.5b, 5.6, 5.7, 5.7a and 5.14, and §4–§7.

## D40 — Staff sessions last 12 hours, enforced by the app; new-device sign-ins are recorded as hashes and alerted (5 December 2026)

**Decision.**
1. **Session length.** A staff session is refused for admin work 12 hours after sign-in (`STAFF_SESSION_HOURS`, `lib/staff-session.ts`). The sign-in time is `auth.sessions.created_at` for the JWT's `session_id`, read through `public.session_started_at()` (migration 0007). Refreshing the token can't extend it.
   - `proxy.ts` sends an expired staff member to `/sign-in?next=…&ended=1`, and `guard()` answers "Your admin session has ended. Please sign in again."
   - An unknown start fails closed: no session id, the function missing, or a database error all mean signing in again.
   - Members are not time-boxed.
2. **Who is staff.** With mocks off, the caller is resolved once per request in `withRequest`: `getUser()`, the role from `public.profiles`, and for staff the session start. `guard()`, `staff()`, `isOwner()` and `requireRole` read only that. On `/admin` requests, `proxy.ts` does the same from verified claims. Review cookies and the UI hints (`rts-auth`, `rts-staff`) grant nothing.
3. **New-device alerts.**
   - After `/auth/confirm` and `/auth/callback` create a session, staff devices are recorded in `private.staff_devices`, through `public.note_staff_device()` (staff only), as an HMAC-SHA256 keyed with `RATE_LIMIT_SALT` under its own label.
   - The hash covers the browser family, the operating system and the network (IPv4 /24, IPv6 /48). No user agent, address or version is stored.
   - A first-seen device queues an alert email to the person who signed in (`sendAlert`, after the response, through `after()`).
   - Without the SMTP settings, the alert is logged as "pending transport" with its kind only. With them, it is sent through `lib/email` (**changed by D41 and D48:** the sender is `EMAIL_FROM`, the transport Hostinger Mail SMTP).
   - Nothing in this path can block or fail sign-in.

**Supabase plan finding.** Supabase Auth has time-boxed sessions and an inactivity timeout, but the sessions guide says: "Note: This feature is only available on Pro Plans and up." They are set in Auth settings → Sessions ("Time-box user sessions", "Inactivity timeout"). The same guide says every access token carries a `session_id` claim matching the primary key of `auth.sessions`. Source: https://supabase.com/docs/guides/auth/sessions, read 5 December 2026. The project's plan isn't recorded in the repo, and the DEV project is assumed Free, so the app enforces the limit itself. If the project moves to Pro, also set the time box there (12 hours) as a second layer; the app check stays.

**Reason.** D33 removed the second factor, and PLAN.md Sprint 5.4 named short staff sessions and new-device alerts as the mitigations. An app check works on every plan and is tested. Hashing devices gives the alert without keeping a location history of staff.

**Not covered.**
- There is no inactivity timeout: it needs the Pro plan, or app-side activity tracking, which isn't built.
- The database doesn't check the session age. RLS trusts any valid staff JWT, so a staff token used directly against the Data API inside its JWT lifetime still works. The JWT expiry (Supabase default 1 hour) bounds that, and refreshing past the 12 hours keeps working against the API.
- A coarse fingerprint means a new network alerts again, and two people on one network with the same browser look alike. That is acceptable for an alert.

**Where:** `lib/staff-session.ts`, `lib/staff-device.ts`, `lib/services/{store,request,live-auth,auth,alerts,staff-signin}.ts`, `lib/supabase/proxy.ts`, `proxy.ts`, `app/auth/{confirm,callback}/route.ts`, `app/staff-only/page.tsx`, `supabase/migrations/0007_staff_sessions.sql`; tests `admin-guards`, `staff-live`, `staff-device`, `proxy-session`, pgTAP `0007_staff_sessions`. **Amends:** D33 (the mitigations are now built), D38 (the role is also read on `/admin` requests in `proxy.ts`).

## D41 — The 5.4 open questions: session age in the database, the alert sender, ending a removed person's sessions (5 December 2026)

**Decision.**
1. **The database does not check a staff session's age (accepted risk).** RLS keeps trusting any valid staff JWT; only the app enforces the 12 hours (D40, unchanged). Using a stale session directly against the Data API needs that staff member's refresh token, which lives in an httpOnly cookie on their own device, so whoever can do it already holds their device. Revisit in S7 (security hardening), or earlier if the project moves to the Pro plan (Supabase's own time box, D40).
2. **Alert sender.** Alerts are sent from `EMAIL_FROM`, the alerts mailbox or a Hostinger alias of it (`lib/env.ts`, `.env.example`; **changed by D48**, PLAN.md 5.3 part B 👤). Without it, or without the other SMTP settings, an alert is logged as "pending transport". There is no hard-coded `no-reply@<host>` sender: an unverified sender is rejected or lands in spam. New-device alerts for an **assistant** also go to every owner, each as their own email (D48); the owners are read from `public.profiles` with the assistant's own client, which staff may read; an owner's own alert goes only to her.
3. **A removed staff member's sessions end.** `public.end_sessions(target uuid)` (migration 0008, security definer) is owner-only, refuses the caller's own id, and deletes the target's `auth.sessions` rows (their refresh tokens go with them) and their `private.staff_devices` rows. Removing someone from the team demotes them to member through `set_role` and then calls it. Their current access token keeps working against the Data API until it expires (at most the JWT lifetime, Supabase default 1 hour), but as a member, because every policy reads the role from `public.profiles`.

**Reason.** These were the open questions left by Sprint 5.4. Supabase's `auth.admin.signOut` takes a JWT, not a user id, and would need the service role (D37), so a definer function the owner calls with her own client is the narrowest way to end someone else's sessions.
**Where:** `lib/services/alerts.ts`, `lib/services/staff-signin.ts`, `lib/env.ts`, `supabase/migrations/0008_cms.sql`, `lib/backend/people.ts`. **Amends:** D40 (sender, owner copy, the database-age point is now an accepted risk).

## D42 — Admin saves go to the database through `lib/backend`; status only through owner actions (5 December 2026)

**Decision.**
1. **Structure (keeps D6).** `lib/services/*` keep their names, signatures and `Result<T>`. With mocks off every admin action is `live`: it runs the same checks (guard, owner-only fields, argument shape) and then calls `lib/backend/<area>.ts` (`server-only`: `content`, `people`, `settings`, `messages`), which uses the signed-in user's client (D37). The mock store stays the default for tests and review. The one service-role write is the contact form's insert (D14), after its checks and rate limits.
2. **Status (D3; closes R-07).** No save carries `status`: it was removed from `saveModule` and `saveCategory`, whose strict schemas now refuse it even from the owner. The owner changes status with `setStatus` (audio, lessons, modules, categories) and the new `setTierStatus` (Publish, Unpublish = back to draft, Archive tier). Publishing a tier needs an active price and at least one published lesson. The database refuses anyone else (`guard_content`, `tiers_write`, 0004).
3. **Approval by version (R-05).** Mocks off, `approveTranscript(id, md, version)` approves the **stored** draft through `public.approve_transcript` (0008) at the `updated_at` the reviewer loaded; a draft changed since is refused (`RT409`). The screen saves an edited draft first and approves the version that save returns. `md` is no longer used with mocks off (the mock still approves it).
4. **Database calls in one transaction:** reorder (`reorder_content`), price changes (`set_tier_price`: the old price stays inactive for past purchases), settings merges (`merge_site_setting`, R-04), team removal (`remove_staff` = `set_role` to member + `end_sessions`, D41).
5. **Adding an assistant.** There is no invitation email yet: creating an account for someone else needs the service role (D37). The person signs up on the website, then the owner adds them by email in Admin → Team, which changes their role through `set_role`. An invitation email is a later step (with custom SMTP, PLAN.md 5.3 part B).
6. **Activity.** The owner reads `private.audit_log` through `public.admin_activity(max_rows, before_id)`: ids, action, table, row id, changed field names and time, newest first, paged by id. No values, so no names, emails or text leave the database; the app names actors from the team list and items from the content she already sees.
7. **Errors.** Postgres codes are turned into the app's plain sentences in `lib/backend/errors.ts` (42501, 23505, 23503, check and format violations, P0002, RT409). Only sentences written by our own SQL are shown as they are; anything else is "Something went wrong" with a reference, and only the code is logged.
8. **Types.** `lib/database.types.ts` doesn't exist yet (`pnpm db:types` needs the DEV project, 👤). `lib/backend/*` types each read by hand (`list<T>()`, `maybeSingle<T>()`); switch to the generated types after 0008 is applied.

**Reason.** PLAN.md Sprint 5.5a. Keeping the service signatures means no screen changed beyond the new tier controls and approval flow; the backend layer is one place to read for every write the database sees.
**Not yet:** audio and lesson files (5.8), automatic transcripts (5.9b), avatar upload and live account deletion (roadmap S2.P4), site copy (5.5b), public pages reading the database.
**Where:** `lib/backend/*.ts`, `lib/services/{admin,contact,coaching,member}.ts`, `lib/schemas/admin.ts`, `components/admin/{courses,audio}.tsx`, `supabase/migrations/0008_cms.sql`; tests `content-live`, `admin-status`, `admin-guards`, pgTAP `0008_cms`. **Closes:** R-04, R-05 (mocks off), R-07. **Amends:** D3 (status actions named), D14 (the insert is now real).

## D43 — Follow-ups from the 5.5a review: where each one lands (5 December 2026)

**Decision.**
1. **Stale transcript saves (5.5b, first commit).** `saveTranscript` takes the version the screen loaded and is refused with `RT409` when the stored draft changed since, the same rule as `approve_transcript` (R-05). Today the screen saves an edited draft and approves what it saved, so a draft someone else changed after the reviewer loaded it is overwritten instead of refused. `updated_at` travels as the raw database string end to end, never through `Date`, so the microseconds survive.
2. **Public reads from the database (5.5b step 3, or 5.5c if split).** With mocks off the public catalogue (tiers, modules, lesson outlines through `lessons_public`, free audio and categories, active prices) is read with the anon client inside `'use cache'`, tagged per area (`tiers`, `tier:<slug>`, `audio`, `category:<slug>`). Admin actions expire exactly the areas they change with `updateTag`. Published content only, decided by RLS. If this and the copy work are too big together, it becomes Sprint 5.5c, recorded in PLAN.md.
3. **Avatar upload moves to 5.6**, on the image upload path (presign, sniff, caps, EXIF stripped), owned by the member.
4. **Account deletion is a pre-launch item, Sprint 5.12a (after 5.12):** anonymise the profile, keep purchase and entitlement records, end sessions, and delete the auth user with the service role. Members only; staff stay refused (5.5a).
5. **Staff invite email waits on 5.3 part B (Hostinger Mail, 👤):** an owner-only, server-only invitation through the service role. Until then D42's "sign up, then the owner adds you" stands.

**Service-role uses this adds (D37):** the staff invite (5) and the auth-user deletion (4), both server-only and owner- or member-initiated, never an admin content write.
**Reason.** The 5.5a review (open questions 2, 3 and 5 of its report). Each item is placed where its dependency is: versions already travel as strings since 5.5a, the image upload path arrives in 5.6, deletion needs real purchases (5.12), and invites need working email.
**Where:** PLAN.md Sprints 5.3 (part B), 5.5a (as built), 5.5b, 5.6, 5.12a, §1a, §4 dependencies. **Amends:** D37 (two more allowed service-role uses, when built), D42 (invites and the approval flow).

## D44 — Site copy as built in 5.5b; the public catalogue reads become Sprint 5.5c (5 December 2026)

**Decision.** Sprint 5.5b builds D39's storage, write and read paths, with these choices where D39 or PLAN.md left room:
1. **Writes go through functions, not table grants.** Members and staff are both `authenticated`, and column grants are per role (D35), so the Data API roles get `select (key, page, published_value)` on `site_copy` and no write grant at all. Staff write through security-definer functions that check the role first: `save_copy_draft`, `publish_page` (owner), `discard_page`, `restore_revision`, and they read drafts through `admin_site_copy(page)`. They are still called with the signed-in user's client (D37), like `approve_transcript` (D41).
2. **The draft's version is `updated_at`, changed only when the draft changes.** A save names the version the editor loaded (none when the key had no row) and is refused with `RT409` when the row changed since. Publishing doesn't move the version, so an open editor isn't made stale by a publish. The database stamps `updated_by`.
3. **`public.pages` is removed from 0002–0004, not only dropped by 0006.** Otherwise re-running 0002–0004 would bring it back. 0006 refuses to drop it if it ever held a row. The 0006 rollback recreates it exactly as before.
4. **History is append-only for everyone**, the database owner included (a trigger). The only update allowed is the profile foreign key clearing `published_by`. `site_copy` has no audit trigger: publishes are recorded as revisions, drafts by `updated_by`.
5. **Not editable at launch, beyond D39 §5:** the four contact topics, because each message stores its topic text and the database checks it word for word (0002). They become editable when messages store a topic id. The legal pages' "Last updated" and "Questions?" lines are published with `global`, since all four legal pages share them.
6. **A failed public read shows the code defaults and retries within a minute** (`cacheLife('minutes')` in that branch only). A successful read keeps `cacheLife('max')` and the `copy:<page>` tag. This keeps the CI production build, which has a placeholder project, and a database outage from failing every page or freezing the defaults until the next publish.
7. **A stale save is a `conflict`.** A refusal for "changed since you opened it" (copy drafts, and transcript saves and approvals since D43) carries `code: 'conflict'`, so the 5.7a editor can offer a reload instead of a retry.
8. **Split: the public catalogue reads (D43 item 2) are Sprint 5.5c.** The copy refactor touched every public page, so the catalogue work moves to its own sprint, as PLAN.md's split rule allows.

**Reason.** Each choice keeps one rule in one place: the role is checked by the database for every write (1), a stale save never overwrites (2), a migration re-run can't undo a later one (3), and the published record can't be rewritten (4).
**Where:** `supabase/migrations/0006_site_copy.sql` (and its rollback and pgTAP file), `supabase/migrations/0002`–`0004` (pages removed), `lib/copy.ts` (registry, `copyValueError`, `textOf`), `lib/services/{copy,public}.ts`, `lib/backend/copy.ts`, `lib/supabase/anon.ts`, `app/actions/copy.ts`, `components/copy-context.tsx`; tests `copy-registry`, `copy-live`, `copy-mock`, `admin-guards`. **Amends:** D39 §2 (writes go through functions, not table grants; the reason is in point 1), D39 §5 (contact topics), D43 item 2 (now Sprint 5.5c).

## D45 — Applied migrations are frozen once production exists; her originals become the code defaults (6 December 2026)

**Decision.**
1. **Applied migrations are frozen once the production Supabase project exists.** From then on, every schema change is a new migration file, with its own rollback and pgTAP tests. An applied file is never edited. The 0002–0004 edits in Sprint 5.5b (removing `public.pages`, D44 point 3) were a one-time exception, made while only DEV existed.
2. **When the client's original texts arrive (PLAN.md C1, Sprint 1.1 task 5), they also become the code defaults in `lib/copy.ts`**, and their `verbatim` entries are updated in `lib/copy.verbatim.json`. They are not only published as `site_copy` overrides. That way the fallback used when the database can't be read (D44 point 6) shows her words, not the earlier draft.

**Reason.**
1. Production can't be rebuilt from scratch the way DEV can. An edited file that has already run there would no longer describe that database, and a re-run could behave differently from the first run.
2. The defaults are what visitors see during an outage, on a fresh database and in every build. They should be her text.

**Where:** `supabase/migrations/`, `supabase/tests/README.md`, `lib/copy.ts`, `lib/copy.verbatim.json`; PLAN.md Sprint 1.1 task 5. **Amends:** D34 (how migrations are applied), D44 point 3 (an exception, not a precedent).

## D46 — The public catalogue as built in 5.5c: cached anon reads, tags per area, expiry per action (6 December 2026)

**Decision.** With mocks off, the public pages read the database, cached; members' own data is read uncached; each admin action expires only what it changed. Choices made where PLAN.md 5.5c left room:
1. **Two layers.** `lib/backend/catalog.ts` (`server-only`) holds the queries: public ones with the anon client (no cookies), member ones with the signed-in user's client. `lib/services/catalog.ts` holds the cached reads (`'use cache'`, the same in both modes, so a review build expires the same tags as the live site). `courses`, `audio`, `member` and `public` keep their names, signatures and `Result<T>`; their mock branches are unchanged (D6). Nothing uses the service role.
2. **Tags.** `tiers` (the tier list, also tagged with every `tier:<slug>`, because its lesson counts change with each tier; and the tier addresses, point 5), `tier:<slug>` (one tier's modules, outlines and preview transcripts), `audio` (the free audio list, also tagged with every `category:<slug>`), and `catalog` on every entry. `catalog` is the fallback when an admin save can't name what it touched.
3. **Queries per public page, mocks off** (database queries only; the page's copy adds one per copy page, D44):

   | Page | Cold (empty cache) | Cached |
   |---|---|---|
   | `/` | 3: audio (1, tracks embedded), tiers (2: tiers with active price embedded, outline durations) | 0 |
   | `/listen`, `/listen/<category>`, `/listen/<category>/<audio>` | 1 | 0 |
   | `/courses` | 2 | 0 |
   | `/courses/<tier>` | 5: addresses (1), tiers (2, shared with `/courses`), the tier's modules and outlines (2) | 0 |
   | `/courses/<tier>/learn/<lesson>` | 5, plus 1 (`lesson_transcript()`) for a preview lesson | 0 |

   A signed-in member adds uncached reads with their own session: the tier list +1 (entitlements; +2 if they own an archived tier), a tier page +2 (entitlement, progress), a lesson +4 (entitlement, progress, the tier's progress, the paid transcript), My library 4 (entitlements with tiers and prices embedded, modules, outlines, progress) plus continue listening (2) and the tier list, purchases 1. A tier's progress is one call and one query (`listProgress`, new in 5.5c), not one per lesson.
4. **A failed read is cached for a minute and shown as an error.** The cached read returns `{ok:false}` with `cacheLife('minutes')` and a logged reference; the services turn it into their error state with a retry. Sample data is never a fallback with mocks off. The server-component reads (`getPublicTiers`, `getPublicCatalogue`) read it as empty, so `generateStaticParams` keeps the 5.1 placeholder when the database can't be reached at build time (CI's placeholder project). The routes don't answer 404 for a failed read: the page renders its error state. With mocks off a missing name in page metadata falls back to the section name, never to a sample placeholder.
5. **Migration 0009.** `lessons.has_transcript` is a stored generated column (`transcript_md is not null`) granted to anon and appended to `lessons_public`, because the outline says whether an approved transcript exists and anon may not read the text column. `public.tier_addresses()` (security definer) lists the slugs of published and archived tiers: an owner keeps an archived tier at its address (D26), and a page cached for everyone can't ask who is visiting, so unknown and draft slugs are a 404 and an archived one renders (its owner sees it; a visitor sees "not found" in the page with status 200, and the page is marked `noindex`). It exposes slugs only. No index is added: every query uses an index of 0003.
6. **Archived tiers are member reads only.** The cached anon reads never include them (RLS). `listTiers`, `getTier`, `listModules` and `listLessons` add the caller's own archived tiers from an uncached read with their session.
7. **Expiry per action** (`lib/services/expiry.ts`). Every action of `app/actions/admin.ts` has an entry, including "expires nothing"; its type and `tests/expiry.test.ts` fail for an action without one. An entry names the rows the write touches; their slugs are looked up before and after the write with the staff member's own client (staff read every row, 0004), so a move or a category's new address expires the old and the new tag, and a new row is found after its save. If neither lookup finds anything, the action expires `catalog`. Map: tier status and price → `tiers` + `tier:<slug>`; module, lesson, reorder of modules or lessons → its tier; audio, category, removal, reorder of audio → `audio` + `category:<slug>`; `setStatus` and `approveTranscript` → whichever the item is; `confirmUpload` → `audio`; settings → `settings`; transcript drafts, access, team, reads → nothing.
8. **Ids.** With mocks off a tier's `id` is its database uuid and its `key` its slug. The routes and the tier services take the slug, as before; the "other tiers" grid now excludes the current tier by `key` (with mocks on, id and key are the same).
9. **Not in 5.5c:** `saveProgress`, `updateProfile` and `deleteAccount` keep their current paths; playback URLs stay refused until 5.10; `lib/database.types.ts` is still not generated (👤 `pnpm db:types` after 0009), so the backend keeps typing rows by hand (D42 point 8).
10. **Literals moved to the registry:** the buttons, small headings and notes of the home, About, Philosophy and Coaching pages (same text; addresses stay fixed in the components). Still literal: the My library empty state (no copy page for member pages yet), the home chapter labels, the calendar fallback messages and "About N minutes to read" (a number inside the text). They move with the 5.7a editor if she wants them editable.

**Reason.** One query per area keeps a cold page cheap; tags per area keep an admin save from re-rendering pages it didn't touch; a short-lived failure keeps an outage from being cached as "nothing published" or as a 404.
**Where:** `lib/backend/catalog.ts`, `lib/services/{catalog,expiry,courses,audio,member,public}.ts`, `app/actions/{admin,member}.ts`, `components/route-view.tsx`, `components/{catalog,home,reading,coaching}.tsx`, `lib/copy.ts`, `lib/schemas/public.ts`, `supabase/migrations/0009_catalog_reads.sql` (+ rollback, pgTAP 14 tests); tests `catalog-live`, `expiry`, `public-args`. **Amends:** D7 (tags per area, not one `tiers`/`audio` tag), D26 (how an archived tier is reached with mocks off).

## D47 — Audio files, transcripts and playback as built in 5.8–5.10, after review (7 December 2026)

**Decision.**
1. **D24 stands when a file is replaced.** Replacing a lesson's file keeps its approved text public until a new one is approved. Only the approval stamp (`transcript_approved_at`/`_by`) is cleared, and the status becomes `draft` if a draft exists, otherwise `none`. Approved text without a stamp therefore means "not approved for this audio": it can't be republished, and discarding a draft (`discard_transcript`, 0011) returns it to `none`, never `approved` (PLAN.md 5.9a). 0011 stamps approved text written before stamps existed, and the seed stamps its own rows. The mock mirrors this with `transcriptReplaced`, which public reads strip.
2. **One object, one row.** An API role may set `r2_key` on a lesson or audio row only to the key of a ticket it claimed itself that no other row uses (`trg_20_r2_key`, 0010). The keys are unique, so deleting a row's object can never delete another item's audio.
3. **Playback asks the database once.** `public.playback_key(kind, item)` (0012, security definer) returns whether the caller may play the item and, only if so, the object key. It is called with the caller's own client. The service role is not used for playback. **Amends D35's last sentence:** audio files are signed by the server after the database's check, without a service-role read.
4. **The copy out of `uploads/` is bound to the checked bytes** (`x-amz-copy-source-if-match` on the HEAD's ETag) and stores the sniffed `Content-Type`.
5. **Accepted deviations from PLAN.md.** Playback keeps the Server Action seam (`getPlaybackUrl`) instead of `/api/audio/url`. Manual transcripts use the existing columns and `approve_transcript` (versioned by `updated_at`) instead of a `transcripts` table, so there is one approval path; past approved texts are not kept. The playback URL lives 300 seconds, and the player refreshes it 30 seconds early.

**Reason.** The owner chose D24 over clearing the text, which had taken live transcripts down and was found in review (SECURITY-REVIEW.md §8 S-07). Points 2–4 close S-01, S-05 and S-02 of the same review.
**Where:** `supabase/migrations/0010`–`0012`, `supabase/seed.sql`, `lib/backend/{content,playback,uploads}.ts`, `lib/r2.ts`, `lib/services/{admin,audio,visibility}.ts`, `lib/types.ts`; tests `lesson-upload-live`, `playback-progress-live`, `r2-copy`, `upload-tickets`, `transcripts`, `public-reads`, pgTAP 0010–0012. **Amends:** D35. **Keeps:** D24, D37.

## D48 — App email goes through Hostinger Mail SMTP (9 December 2026)

**Decision.**
1. **One provider for all email: Hostinger Mail**, on the client's domain, with the domain's DNS at Wix (MX `mx1`/`mx2.hostinger.com`, SPF `include:_spf.mail.hostinger.com`, DKIM CNAMEs `hostingermail-a/b/c._domainkey`, DMARC `p=none`). Supabase Auth emails use it as custom SMTP (`smtp.hostinger.com`, 465), set in the dashboard, not in code (PLAN.md 5.3 part B).
2. **The app sends through `lib/email` only.** `sendEmail({to, subject, text, html?})` is server-only, uses nodemailer over SMTP (465 implicit TLS by default; any other port must use STARTTLS), sends to one recipient per call, never throws, and returns `{ok, messageId}` or `{ok: false, error}` with a fixed error code. Connection, greeting and socket timeouts are set. The log holds the message id or the error code, never credentials, recipients, subjects or bodies. Code that reaches it runs on the Node.js runtime, which is the default for route handlers. `/auth/confirm` and `/auth/callback` must not export `runtime`: the segment config is not allowed with `cacheComponents` (fixed 10 December 2026).
3. **Settings:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` in the env contract (`lib/env.ts`, `.env.example`). Host, user, password and sender are required from 5.12; until all four are set an alert is logged as "pending transport". `EMAIL_FROM` is the mailbox itself or a Hostinger alias of it (D41 stands: no made-up sender).
4. **Two mailboxes:** the Supabase auth mailbox and the app alerts mailbox are separate, each with its own password and daily limit (100 a day on the hosting-bundled trial, 1,000 on paid Business Starter).
5. **An assistant's new-device alert reaches each owner as a separate email** (one recipient per call), with the same subject and text.

**Reason.** The client already has Hostinger hosting, which includes mail, so there is one fewer account to own and one fewer secret to keep. Separate mailboxes keep a burst of sign-ins from stopping alerts.
**Where:** `lib/email/index.ts`, `lib/services/alerts.ts`, `lib/env.ts`, `.env.example`, `app/auth/{confirm,callback}/route.ts`; tests `email`, `staff-device`. **Amends:** D40 (transport), D41 (sender variable is `EMAIL_FROM`; owners get their own copy). **Keeps:** D41's rule that there is no made-up sender.

## D49 — Launch order: five verification gates (10 December 2026)

**Decision.**
1. **Order:** Gate 1 verify what's built (cache invalidation, member side and empty states, audio playback, minimal staff/admin) → Gate 2 Cal.com coaching (5.13) → Gate 3 Stripe purchases and account deletion (5.11, 5.12, 5.12a) → Gate 4 images and the visual site editor (5.6, 5.7, 5.7a) → Gate 5 tutorial and go-live (5.14).
2. **One combined run per gate.** Each gate ends in a single run where one pass proves several things (e.g. one test purchase proves checkout, webhook, entitlement, library and playback). No gate starts until the one before it is ticked.
3. **The checklist lives in `docs/TEST-CHECKLIST.md`.** Agents tick only items they verified with evidence; Samuel's manual checks are marked 👤.
4. **5.6 and 5.7 are not started.** Images are the A1 mock in live mode until Gate 4, so live pages show the default images.

**Reason.** The project is behind schedule. Coaching and course purchases carry the revenue, so they come before the editor. The editor (D39) is still a launch requirement: the client must be able to change every text and image herself, so Gate 4 comes before go-live. 5.12a is grouped with Stripe because deleting an account has to handle purchase records.
**Where:** `docs/TEST-CHECKLIST.md`, PLAN.md §1a. **Amends:** the order of Phase 5 sprints in PLAN.md §3 (5.11–5.13 before 5.6, 5.7, 5.7a). **Keeps:** D39 (everything editable) as a launch requirement.

## D50 — Database-driven cache invalidation with a bounded lifetime (10 December 2026)

**Decision.**
1. **Three layers.** Admin actions keep calling `updateTag` (D46). A statement-level trigger on every cached table (migration 0013) asks the app to expire that table's tags through a signed POST to `/api/revalidate`. Database-backed reads use a `content` cache profile (stale 5 min, revalidate 1 h, expire 1 day) instead of `max`, so anything the first two layers miss is corrected within the hour. `pnpm cache:refresh` is the manual safety net.
2. **The app decides the tags.** The trigger sends table names only. `lib/revalidate.ts` maps them with a typed, exhaustive allowlist: tiers, tier_prices, course_modules and lessons → `catalog`; audio_categories and audio_tracks → `audio`; site_copy → `copy:<page>` for every page. Unknown tables are ignored; tag names are never read from the request. The migration, its rollback and the script list the same tables (`tests/revalidate.test.ts`).
3. **Authenticity.** The body (at most 2 KB and 20 tables) is signed with HMAC-SHA256 using `REVALIDATE_SECRET`, stored in Vault as `rts_revalidate_secret` with the URL as `rts_revalidate_url`. The route rate-limits, checks size, compares the signature with `timingSafeEqual` over the raw body, and rejects a timestamp more than 300 s off. It logs table names and the tag count only. `revalidateTag(tag,'max')` (stale-while-revalidate) is used, as Next.js recommends; the first request after it may still be stale.
4. **A write never fails because of this.** `private.notify_revalidate()` is security definer with an empty search path, not executable by anon or authenticated, and returns silently when a secret is missing or anything errors. `pg_net` sends only after commit.
5. **DEV leaves Vault empty.** Supabase cannot reach a developer's localhost, so DEV relies on `pnpm cache:refresh` (or a tunnel). PROD sets both Vault secrets.
6. **The cache is per process.** On Hostinger the Next.js cache lives in the Node process's memory: one instance sees every revalidation, a restart empties the cache, and several instances would each keep their own copy (a shared cache handler would be needed; not planned).

**Reason.** SQL and dashboard edits (seeding, a fix in the Table editor) left the public pages stale until a restart, which made Gate 1 checks unreliable and would hide a production fix. Statement-level triggers keep the cost at one request per write statement. The bounded lifetime means a lost request costs at most an hour.
**Where:** `next.config.mjs`, `lib/services/catalog.ts`, `lib/services/public.ts`, `lib/revalidate.ts`, `app/api/revalidate/route.ts`, `lib/rate-limit.ts`, `lib/env.ts`, `.env.example`, `scripts/cache-refresh.mjs`, `supabase/migrations/0013_cache_invalidation.sql` (+ rollback, pgTAP test); tests `revalidate`, `env`, `catalog-live`. **Amends:** D46 (`max` → `content` for successful database reads; images and settings, still mock-backed, keep `max`). **Keeps:** D7, D46's tags and per-action expiry.

## Conflicts also resolved

| ID | Decision |
|---|---|
| **C-03** | Base UI (`@base-ui/react`, shadcn v4's primitive layer) is accepted in place of Radix. SRS §4's "Radix" is illustrative. |
| **C-04** | The player gains volume, mute and keyboard shortcuts (Space, ←/→ ±15 s, ↑/↓ volume) scoped to the focused player. Structure §3 MiniPlayer is read as including them. |
| **C-05** | The Philosophy sticky contents with scroll-spy is exempt from "no client JS on Philosophy/Legal beyond the header". |
| **C-09** | The hero poster is a static asset (`<video poster>` and a plain `<img>` overlay). Every other image goes through `next/image` with explicit `sizes`. |
| **C-10** | Tokens use the documented names (`--ink-muted`, `--blue-soft`, `--success`, `--warning`, `--danger`). The old `--muted` and `--soft` remain as aliases. |

## Copy notes

- `content.md` is authoritative over the audit's copy appendix. `content.md` uses an em dash in `Failed — retry` (A02, line 439) and in the footer placeholder (line 57), so both keep the em dash. The audit's F-030/F-033 hyphen claims were incorrect.

## D51 — Admin Phase A: Site text editor, live profile name, "coming soon" cards; images move ahead of Cal.com and Stripe (14 December 2026)

**Context.** On the live site the owner could not test changing text or images, and a member's name change was not saved (`updateProfile` still wrote to the mock store). The site copy backend (5.5b) was finished but had no admin screen until the visual editor (5.7a). Image upload (5.6, 5.7) is not built.

**Decision.**
1. **Launch order changes (amends D49):** Phase A (this entry) → images and profile photos (5.6, 5.7) → visual editor (5.7a) → Cal.com (5.13) → Stripe and account deletion (5.11, 5.12, 5.12a) → tutorial and go-live (5.14). The client needs to edit her own words and pictures before the paid features are worth reviewing.
2. **Site text (`/admin/text`, `components/admin/site-text.tsx`):** a form editor over the existing copy actions: pick a page, edit each field, **Save draft** (sent with the loaded version; a stale draft is refused with `conflict`), **Discard**, and **Publish page** (owner only; hidden for assistants and refused by `publish_page`). Assistants may save drafts, as the 5.5b backend already allows. 5.7a reuses the same actions; this screen stays as the keyboard and screen-reader path.
3. **Profile name with mocks off** updates the member's own `public.profiles.full_name` through their own session (`lib/backend/people.ts renameSelf`; RLS `profiles_update_own` and the column grant in 0004). Only `full_name` is sent.
4. **"Coming soon" cards (`ComingSoon` in `components/states.tsx`)** replace screens whose backend isn't connected when mocks are off: Admin → Images and the Account profile photo. A real failure keeps showing the failure message; a "coming soon" card is never used to hide an error.

**Not in this step:** copy history and restore in the UI (the backend keeps revisions), images and avatars (5.6, 5.7), account deletion (5.12a).

## D52 — Staff always land in admin; one admin menu at every width; dashboard option B (14 December 2026)

- **Staff never see member pages.** `proxy.ts` reads the role on `/account*` too, and sends an owner or assistant to `/admin`. The sign-in default (`/account/library`) therefore lands staff in admin. Staff menus offer Dashboard and View website, with no My library or Account links. Members are unchanged.
- **One admin menu.** The admin areas are listed once (`components/admin/nav.tsx`). The desktop sidebar shows from 1024 px. Below that (phones and tablets) the sidebar is hidden, and on `/admin` pages the header hamburger shows the grouped admin areas, Text size, View website, Sign out and the theme. The separate phone "Menu · …" sheet is removed.
- **Dashboard option B** (chosen from the three design options), plus navigation cards. It has a greeting with Upload audio, a band of four numbers, the charts on the left, and a side rail with what needs you, quick actions and recent activity (as plain sentences). Below these is a card for every admin area the person can use, with a live status where there is one. The photo hero, the tile row and "Content at a glance" are removed; their information now sits in the band and the cards.
- The public footer is hidden inside admin.

## D53 — Images and profile photos as built in 5.6 and 5.7 (14 December 2026)

**Decision.**
1. **The pending `media_assets` row is the upload ticket (F-19).** It records who, the purpose (`slot` or `avatar`), the slot it was asked for, the declared type and size, and a one-hour expiry. `public.claim_image_upload` claims it once, for its own uploader only; another user's, an expired or a used ticket gets the same refusal. The presigned PUT (15 minutes) is bound to the declared size and type, and R2 enforces both: on 14 Dec 2026 `scripts/r2-presign-check.ts` against the DEV images bucket got 403 `SignatureDoesNotMatch` for a body one byte longer than signed and for another Content-Type, and 200 for the signed ones. Finalise reads the original once, checks size, magic bytes, pixels and the slot's minimum width on those bytes, hashes them and re-encodes only them with sharp into WebP variants (640/1024/1600/2400, capped at the source). The service role writes only the final `ready`/`failed` stamp, as PLAN.md 5.6 says.
2. **An asset may fill any slot it is wide enough for**, not only the one it was uploaded for. The minimum width is checked again when it is assigned.
3. **Originals are never served, and don't stay.** Finalise deletes `originals/<id>` once the variants exist and the row is `ready` (a failed delete is logged; an R2 lifecycle rule on `originals/`, 1 day, is the backstop). Any failure after the claim deletes every variant written and the original, then marks the row `failed`. Site images are served at `/img/<id>/<width>.webp` (`variants/`, public, `immutable`); profile photos at `/img/a/<id>/<width>.webp` (`avatars/`, `private, max-age=86400`). Each route builds only its own prefix from a UUID and a number, and both answer `nosniff`, a sandbox CSP and `Cross-Origin-Resource-Policy: same-origin`. Site image addresses are capability URLs: the route doesn't check the database.
4. **Images are drafts (D39).** Admin → Images saves a slot's draft through `save_image_draft`. The page goes live through `publish_page(page)`, which now publishes a page's text and images together and writes `image_slot_revisions`. Each section has a page (`lib/images.ts SECTION_PAGE`): tiers go with `courses`, and My library and the admin greeting have their own `library` and `admin` pages, published from Admin → Images. Publishing from Images on a page that has text runs the same checks as Site text, and its text drafts go live too. A per-slot **Discard change** sets a draft back to what is live. There is no stale-draft check on images, because only the owner edits them (D23).
5. **One public read, every page's tag.** The layout gives every component one image map, so `getPublicImages` reads all published images with the anon client (`published_images()`) and carries every `slots:<page>` tag. A publish of any page refreshes it; a draft never does. The 0013 trigger also watches `image_slots`.
6. **Profile photos (D43)** take the same path with `purpose = 'avatar'`: any signed-in member may create one for themselves (10 an hour). Finalise makes one square WebP of up to 320 px and saves `/img/a/<id>/<w>.webp` on the member's own profile. `trg_20_avatar` refuses any other `avatar_url` from the Data API roles (42501): only the member's own finished photo, at a width it was encoded at. When a photo is replaced or removed, after the profile update succeeds, the old asset is marked deleted and its `avatars/<id>/` objects are deleted, so its address stops working (browsers may keep it up to a day). **Sign-up step 3 still has no photo with mocks off:** there is no session before the email link is opened, so the photo is added from Account.
7. **Accepted deviations from PLAN.md.** The upload and finalise steps keep their Server Action seams instead of `/api/images/presign` and `/api/images/{id}/finalise`, as D47 did for playback. `app/api/mock-images` and the mock storage stay for mock and review builds; they refuse everything with mocks off (F-23). The Unsplash and Pexels hosts stay in the CSP `img-src` until her own photos replace the defaults; `remotePatterns` is gone, because the custom loader never fetches them on the server.

8. **Cleanup sweep.** `sweepImageUploads()` (`lib/backend/image-sweep.ts`, service role, batches of 100, safe to repeat) marks stale `pending` and 15-minute-old `processing` rows `failed`, deletes the R2 objects of failed uploads and removed profile photos, and sets `media_assets.cleaned_at` (no API role can write it). `POST /api/cron/images-sweep` runs it with `Authorization: Bearer <CRON_SECRET>` (constant-time; 404 while the secret is unset; `no-store`). Schedule: every 15 minutes from an hPanel cron job running `scripts/cron-images-sweep.mjs <secret-file> <url>` (plain Node, no dependencies; hPanel cron gets no app environment, so the token is read from a `chmod 600` file outside the deploy directory, which the script refuses on POSIX if group or others can read it; 60 s timeout, redirects not followed, the token never printed; exit 1 on non-2xx, 3 on a network error). Setup in docs/TEST-CHECKLIST.md, Gate 5. A deleted site image keeps its objects, because its revisions can still restore it.
9. **Limits.** The database caps Data API inserts on `media_assets` (`trg_10_limit`, P0001 shown as written): 5 open uploads per person, and 20 new rows an hour for a member or 60 for staff (`private.is_staff()`), so the database no longer stops staff below their app limit; the database owner and the service role are exempt. In the app: 60 site image tickets an hour per staff member, 10 profile photo uploads an hour per member, and 120 profile photo finalises an hour site-wide. These use `lib/rate-limit.ts`, which counts in the database (`rate_limit_hit`) and falls back to per-process memory only when the database call fails.
10. **Races.** `save_image_draft` takes the asset `FOR SHARE` and checks it again; `delete_image_asset` takes it `FOR UPDATE` before reading which slots use it. `private.slot_asset_usable` takes `p_`-prefixed, qualified parameters (a SQL function let `media_assets.slot_key` shadow the parameter, so a deleted image could be restored into the wrong slot).
11. **Delete in History.** The owner deletes an earlier image from Admin → Images → History after confirming; an image in use is refused with the slots' names. `delete_image_asset` itself requires `private.is_owner()` (42501), as `publish_page` does, besides `can_edit_images()` and the app's check: if image rights are later given to other staff (PLAN.md open question 6), delete stays the owner's. `admin_image_history` leaves deleted images out.
12. **Publish errors.** Publishing from Images still runs the copy rules. When they refuse, the bar names each field and its section, with a link to `/admin/text/<page>#copy-<key>`.
13. **Cache and deploy.** `image_slots` is in the revalidate allowlist and expires every `slots:<page>` tag (there is no global image page). sharp needs its Linux binary on Hostinger: `pnpm-workspace.yaml` `supportedArchitectures` adds linux/x64/glibc, and `node_modules` is installed on the host, never uploaded from Windows.

**Reason.** PLAN.md Sprints 5.6 and 5.7, D39, D43; the launch order of D51; the 5.6/5.7 review (originals kept, the shadowed parameter, no revocation, no caps).
**Where:** `lib/backend/image-sweep.ts`, `app/api/cron/images-sweep/route.ts`, `scripts/cron-images-sweep.mjs`, `lib/img-response.ts`, `app/img/a/[id]/[file]/route.ts`, `scripts/r2-presign-check.ts`, `supabase/tests/0014_images.test.sql`, `supabase/migrations/0014_images.sql` (+ rollback), `lib/r2.ts`, `lib/images.ts`, `lib/image-process.ts`, `lib/image-loader.ts`, `lib/backend/images.ts`, `lib/services/{media,onboarding,public}.ts`, `app/img/[id]/[file]/route.ts`, `app/actions/{media,copy,onboarding}.ts`, `components/admin/images.tsx`, `components/member.tsx`, `lib/avatar-upload.ts`; tests `image-process`, `images-live`, `image-cleanup`, `cron-images-sweep`. **Amends:** D39 (`slots:<page>` read as one map), D43, D51 §4 (the two "coming soon" cards are gone).

## D54 — Courses admin rework: three screens and a shared audio library (15 December 2026)

**Decision.**
1. **Three screens replace the single Courses page.** `/admin/courses` has one card per tier with its theme colour, status, price, module and lesson counts, how many lessons need attention, and **Open tier**. `/admin/courses/[tier]` lists the modules with drag plus **Move up/down** buttons, per-module flags ("1 lesson needs audio", "Draft change", "Ready"), **Open module** and **Add module**. The owner also gets the tier's status and price controls there. `/admin/courses/[tier]/[module]` has the lesson list on the left (each with its audio and transcript status) and the lesson editor on the right. Saves keep the existing toasts, show "Saved · just now", and show "All changes saved" in a `role="status"` line. **Add a tier** is out of scope: there are still three hard-coded tiers.
2. **Audio files are a library.** `audio_files` holds one row per uploaded file, created by `verifyUpload` via `record_audio_file` (staff only, the caller's own claimed ticket only). Lessons and tracks point to a file with a nullable, non-unique `audio_file_id`, so one file can serve several lessons and tracks. The `private.sync_audio_file` trigger keeps `r2_key`, `mime` and `size_bytes` in step with the file. Writing `r2_key` directly (the old path) still works: the trigger links the row to its file.
3. **Who may attach.** Staff with content rights may attach any file in the library to a **draft** lesson or track. Changing the file of a live item stays owner-only. `audio_file_id` is in both `live_owner` lists in `guard_content`, so the database enforces this, not only the UI.
4. **Transcripts stay with the lesson or track.** When a file is attached and another item using that file has an approved transcript, its text is copied in as this item's **draft** (status `draft`), never as approved. An item that already has a draft keeps its own.
5. **Saves take a file or an upload.** `saveLesson` and the free-audio save (`saveAudio`) accept `audioFileId` (a library file) or `uploadKey` (a new upload), never both. `null` removes the file. Attaching copies the file's duration.
6. **Files are not deleted when an item drops them.** Replacing or removing a file, or a failed save after an upload, leaves the R2 object and its library row in place, because another item may use it.
7. **The owner deletes unused files by hand.** In the picker, a file that no lesson or track uses has **Delete**, for the owner only, behind a confirm that names the file. `public.delete_audio_file(file)` (migration 0017) is owner only (42501). It locks the row, refuses a file that a lesson or track uses by `audio_file_id` or by key (23503, "This file is still used by a lesson or a free audio. Remove it from them first."), and refuses a file that is already gone (P0002). Otherwise it deletes the row and returns the key, and the app then deletes the R2 object. If that object delete fails, it is logged and the object is left orphaned, but no row points at a missing object. There is no automatic sweep.
8. **One picker for lessons and free audio.** The picker (`listAudioFiles`, staff, expiry `NONE`) searches on the server, by file name or by the title of a lesson or track that uses the file. It pages by `(created_at, id)` keyset, 20 rows a page (capped at 100 in the database), and shows the uploader and "Used in…". **Upload new** uses the existing ticket flow. The lesson editor and the free-audio editor share it, and they share the audio card and save feedback (`components/admin/audio-library.tsx`). The free-audio editor reads its file with `getAudioFile` (staff, expiry `NONE`).
9. **Release order.** Apply 0016 in DEV → run its pgTAP → apply 0017 → run its pgTAP → deploy → check by hand. 0016 is the expand step; 0017 adds the owner's delete. **0018** will drop the old `r2_key` columns and the triggers that keep them in step. It is a later, separate step and is not written yet. (0016's header still calls it 0017; 0016 was applied in DEV before the delete was split out, so that comment was not edited.)

**As built, differing from the brief.**
- 0016 drops the `r2_key` unique constraints and indexes on `lessons` and `audio_tracks`, including the column-level ones from 0002, which the brief left to the contract step. While they existed, one file could not serve two items. The rollback refuses while any `r2_key` is shared. Case 29 in `0010` pgTAP ("r2_key is unique") now checks the constraints only while `public.audio_files` doesn't exist, so it passes before and after 0016.
- There is no audio sweep (only the images sweep exists). Unused files stay until the owner deletes them from the picker (7).
- `saveAudio` also accepts `durationSeconds`, as `saveLesson` does. Only the mock uses it; with mocks off, the server measures the upload.
- The free-audio "Delete permanently" confirm now says the file stays in the library.
- `getWorkspace(area)` loads content only for the areas that use it (dashboard, audio, transcripts, tiers, members); the course screens load their own data per route (`getCourses`, `getCourseTier`, `getCourseModule`).
- The picker's cursor reaches the database as two parameters (`before_at`, `before_id`); the app passes it as one string, `<created_at>|<id>`.

**Reason.** The owner reuses one recording across lessons and tiers. The single long Courses page made it hard to see what a module still needs. Uploading the same file again for each lesson wasted storage and lost the transcript.
**Where:** `supabase/migrations/0016_audio_files.sql` and `0017_audio_file_delete.sql` (each with a rollback and a pgTAP file), `lib/backend/{content,uploads}.ts`, `lib/services/{admin,expiry,fields,store}.ts`, `lib/schemas/admin.ts`, `lib/course-admin.ts`, `lib/types.ts`, `lib/database.types.ts` (hand-edited; run `pnpm db:types` after applying 0016 and 0017), `app/actions/admin.ts`, `app/admin/courses/[tier]/[module]/page.tsx`, `components/route-view.tsx`, `components/admin/{courses,workspace,audio,audio-library}.tsx`; tests `audio-picker`, `course-screens`, `free-audio-screen`, `lesson-upload-live`, `upload-category`, `upload-tickets`, `content-live`. **Amends:** D47 §2 ("One object, one row"): keys are no longer unique, and objects are no longer deleted when an item drops them.
