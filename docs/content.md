# Reset to Sovereignty — Website Content (content.md)

> **Version:** 1.0 · 19 November 2026 · Prepared by G10 Marketing
> **Source of truth for all wording on the site.** Copy is written from the client's brief, her philosophy text and her v1.1 feedback.
> Page IDs (`P01`, `M02`, `A05` …) match `structure-and-sections.md`.

---

## 0. Rules for every word on the site

### 0.1 Terminology (non-negotiable)
| Use | For | Never use |
|---|---|---|
| **member / members** | Anyone who has bought (or is buying) a course tier | "student", "students", "learner", "customer", "user" (in UI copy) |
| **participant / participants** | Anyone who books 1:1 coaching | "client", "student", "patient" |
| **visitor** | Anyone browsing (internal docs only — avoid in UI) | — |
| **audio / audio session** | Free audio items | "track", "podcast", "episode" (UI) |
| **lesson** | An audio item inside a course tier | "class", "module item" |
| **tier** | Tier 1, Tier 2, Tier 3 (paid course packages) | "plan", "subscription", "package" |

- The word **"student" must not appear anywhere** — UI, alt text, emails, metadata, code identifiers.
- Currency is always **GBP**, written as **£** (e.g. `£[PRICE]`). Never "$" or "USD".
- Tiers are bought **once** and kept **for life**. Never say "subscribe", "monthly", "renew".

### 0.2 Voice and tone
- **Calm, spacious, unhurried.** Short sentences. Plenty of white space. No exclamation marks.
- **Speak to one person ("you").** Warm, direct, never preachy.
- **Use the platform's own language:** avatar, simulation, headset, unplug, awareness, core awareness, the quiet, sovereignty, reset, return.
- **No hype, no urgency tricks, no fake numbers, no fake testimonials.** No "transform your life in 7 days".
- **No medical promises.** Never say "cure", "treat", "heal your anxiety", "therapy". The site supports wellbeing; it does not replace professional care (see Disclaimer).
- **Placeholders:** anything in `[SQUARE BRACKETS]` is not yet supplied by the client. Render it visibly as a placeholder in the build; never invent it.

### 0.3 Recurring snippets (reuse exactly)
- **Brand name:** Reset to Sovereignty
- **Short descriptor:** An audio-first space to step out of the noise and return to who you really are.
- **Wellbeing note (short):** Reset to Sovereignty supports your wellbeing. It is not medical or psychological treatment. [Read the disclaimer](/disclaimer).
- **No-refund note (checkout / tier pages):** Each tier is a one-time purchase in GBP with lifetime access. Purchases are non-refundable. [See our refund policy](/refunds).
- **Download note (players):** Audio streams here and can't be downloaded.

---

## 1. Global elements

### 1.1 Header (all public pages)
- Logo (links to `/`) — light logo on light backgrounds, dark logo on dark backgrounds.
- **Navigation:** Philosophy · Listen · Courses · Coaching · About
- **Right side (signed out):** `Sign in`
- **Right side (signed in as member):** `My library` · avatar menu (`Account`, `Sign out`)
- **Mobile menu button label:** `Menu` / `Close`

### 1.2 Footer
- **Line 1:** Reset to Sovereignty — An audio-first space to step out of the noise and return to who you really are.
- **Columns:**
  - **Explore:** Philosophy · Listen · Courses · Coaching · About
  - **Members:** Sign in · My library · Account
  - **Legal:** Privacy · Terms · Disclaimer · Refunds
  - **Contact:** [CONTACT EMAIL] · [SOCIAL LINKS — Instagram / YouTube / other, client to confirm]
- **Wellbeing note (short)** — see 0.3
- **Bottom line:** © [YEAR] Reset to Sovereignty. All rights reserved.

### 1.3 Persistent mini-player (appears once audio has started)
- Labels: `Play` · `Pause` · `Back 15 seconds` · `Forward 15 seconds` · `Playback speed` · `Close player`
- Now playing line: `[Audio title]` · `[Section or Tier name]`
- Download note — see 0.3 (shown as small text in the expanded player)

### 1.4 Global states
- **Loading:** `Loading…` (skeleton shapes, no spinners where possible)
- **Network error:** `We couldn't load this right now. Check your connection and try again.` · Button: `Try again`
- **Audio failed to play:** `This audio didn't start. Tap play to try again.`
- **Signed-out on a member page:** `Please sign in to continue.` · Button: `Sign in`

---

## 2. Public pages

### P01 — Home (`/`)

**SEO title:** Reset to Sovereignty — Return to who you really are
**Meta description:** An audio-first space to unplug from the noise, remember you are core awareness and reclaim your personal sovereignty. Free audio, three course tiers and 1:1 coaching.

#### Section 1 — Opening film (hero)
- Video: the G10 opening film (visor lifted; the neon city dissolves into silent deep space).
- **Visually hidden H1:** Reset to Sovereignty
- **Sound button (default):** `Experience it with sound`
- **Sound button (while playing with sound):** `Mute`
- **Replay button (after the film ends):** `Watch again`
- **Reduced-motion fallback text (screen readers / no video):** A pair of hands lifts a dark visor away from a face. The noisy neon city around her dissolves, leaving a vast, quiet field of stars.

#### Section 2 — Welcome (client's text — verbatim, do not edit)
> Life can feel like a high-stakes VR video game where your avatar is constantly overwhelmed... but you are not the avatar panicking inside the simulation; you are the awareness experiencing it. And beneath the stress, the pressure, and the noise, who you really are is entirely safe. Welcome to Reset to Sovereignty — a space to remember your true power, drop the survival illusion, unplug, remember you are core awareness, return to unshakeable inner peace, and reclaim your personal sovereignty.

- **Primary button:** `Start listening — free`  → `/listen`
- **Secondary link:** `Read the philosophy` → `/philosophy`

#### Section 3 — Three ways in
- **Eyebrow:** Three ways in
- **Heading:** Begin wherever you are.
- **Card 1 — Listen (free)**
  - Title: Free audio
  - Text: Press play and step out of the noise. No account, no cost — just a quiet place to begin.
  - Link: `Explore free audio` → `/listen`
- **Card 2 — Courses (paid)**
  - Title: Courses in three tiers
  - Text: Go deeper with guided audio lessons and transcripts. Choose a tier, pay once, and keep it for life.
  - Link: `View the tiers` → `/courses`
- **Card 3 — 1:1 Coaching**
  - Title: 1:1 coaching
  - Text: A private session, just for you. See live availability and book a time that suits you.
  - Link: `Book a session` → `/coaching`

#### Section 4 — Philosophy teaser
- **Eyebrow:** The philosophy
- **Heading:** You are not the avatar.
- **Body (from the client's philosophy):** Imagine stepping into a high-stakes virtual reality game. The moment you strap on the headset, you are utterly immersed in the simulation. *Reset to Sovereignty* is about waking up inside physical reality — a deliberate return to your true self through quiet reflection, self-trust, and the intentional release of external validation.
- **Pull quote (client):** "The avatar is content. You are the context."
- **Link:** `Read the full philosophy` → `/philosophy`

#### Section 5 — Featured free audio
- **Eyebrow:** Listen now
- **Heading:** A few minutes of quiet.
- **Body:** Free audio sessions to unplug from the simulation and return to the stillness beneath your thoughts.
- Shows up to 3 audio cards (mock data — see structure doc). At launch there is **1 trial audio**.
- **Link:** `See all free audio` → `/listen`
- **Empty state:** New audio sessions are on their way. Check back soon.

#### Section 6 — The tiers
- **Eyebrow:** Courses
- **Heading:** Go deeper, at your own pace.
- **Body:** Three course tiers, each its own journey. Purchase a tier once and it's yours for life — listen, read the transcripts and pick up exactly where you left off, on any device.
- Three tier cards (see P08 for tier copy). Each shows: tier label, tier name, one-line description, lesson count, price `£[PRICE]`, button `Explore Tier [N]`.
- **Small print:** Prices in GBP. Tax is calculated at checkout.

#### Section 7 — Coaching
- **Eyebrow:** 1:1 coaching
- **Heading:** Personal guidance, one conversation at a time.
- **Body:** For those who want to go further with support. Coaching sessions are private, one-to-one and booked directly from live availability.
- **Button:** `Book a session` → `/coaching`

#### Section 8 — Closing
- **Heading:** Unplug. Remember. Return.
- **Body:** Beneath the stress, the pressure and the noise, who you really are is entirely safe.
- **Button:** `Start listening — free` → `/listen`

---

### P02 — Philosophy (`/philosophy`)

**SEO title:** The Philosophy — Reset to Sovereignty
**Meta description:** You are not the character moving through the scene. You are the awareness in which the scene appears.

**Hero heading:** Reset to Sovereignty: Philosophy
**Hero subheading:** This philosophy is not meant to be believed. It is meant to be read.

**Body — client's text, verbatim (keep italics and headings):**

There is a way of living most of us have never questioned. We wake inside a day, take on a name, a mood, a role, and we call that *me*. We feel its weight as our own.

For most of our lives, this shows up as a state of quiet, chronic exhaustion—holding our breath for the next milestone just so we can finally exhale. We rush through childhood waiting to pass the exam, rush through school waiting to graduate, and then immediately brace for the next job, the next target, the next financial hurdle, and the next success. Life becomes an endless loop of anxious anticipation. At some point, a deeper part of you wakes up and says: *This cannot be my life.*

It is exhausting to feel like a reactor rather than a renderer of your experience—constantly bracing for the next interview, the next conversation, or the next unexpected crisis, feeling as though life is happening *to* you rather than *through* you. When you first yearn to live sovereignly—to take charge of your existence—it can feel like a purely abstract spiritual ideal. But *Reset to Sovereignty* bridges the gap between profound spiritual awakening, nervous system biology, and perception physics.

#### The Metaphor of the VR Headset and the Simulation
Imagine stepping into a high-stakes virtual reality game. The moment you strap on the headset, you are utterly immersed in the simulation. If the environment is chaotic, violent, or overwhelming, your heart rate spikes. You react with panic, adrenaline, and survival instincts because, within the experience, it feels entirely real.

The simulation is the momentum—the thoughts, the urgency, the scrolling inner narration that seems to run whether you asked for it or not. It feels like reality because it is continuous. But continuity is not the same as truth. Stepping out of the simulation is not escaping your life. It is seeing it clearly enough to stop being run by it, and to begin choosing from a quieter place.

Physical reality operates much the same way. We wander through life wearing heavy, invisible headsets built from inherited beliefs, societal programs, and conditioned thought patterns. When a chaotic circumstance hits, our nervous systems—programmed since birth to scan for threats—hijack our biology. We react from fear, scarcity, and the desperate need for external validation, measuring our worth by our physique, our job titles, our bank accounts, or our achievements. These labels are not who you are; they are just programs running inside the simulation.

#### The Avatar vs. Core Awareness
- **The Avatar (the one you thought you were):** The avatar is the felt sense of a self — the one who is late, who is anxious, who is not enough. It has a voice, a posture, a story it tells on loop. It is not wrong; it is simply not the whole of what you are. Notice that you can observe the avatar. You can watch it react, defend, and reach. Anything you can watch is, by definition, not the one watching. The avatar is content. You are the context.
- **Core Awareness:** Beneath every thought, there is a stillness that was never disturbed. Awareness is not a state to reach. It is what is already here when the reaching stops. It does not improve with effort and it does not degrade with neglect. It is simply present — the ground every experience stands on. To return to it is not to become someone new. It is to recognise who was always here.

Consider this profound truth: when a human body ceases to function, the physical form remains right there in front of us, yet we say, *"The person is gone."* If the physical body is still present, what is missing? The person was never merely the flesh, the bone, or the labels. Strip away every title, every bank account, every success, and every societal expectation, and what remains is entirely untouched. Your core awareness is pristine, eternal, and sovereign.

#### The Science of State Over Circumstance
When spiritual frameworks speak of "shifting frequency" or realizing that "circumstances do not matter," modern science reveals this is pure physiology:

- **Neuroscience & Perception:** Your brain is a prediction engine. If your internal state (your "vibration" or baseline expectation) is rooted in fear, scarcity, or stress, your nervous system actively scans the environment for threats. It literally filters out evidence of ease and magnifies evidence of chaos. Conversely, when your internal state shifts to joy and ease, your Reticular Activating System (RAS)—the brain's filter—recalibrates. You literally *perceive* a different reality because your biology is tuning into different data channels.
- **Psychoneuroimmunology & Epigenetics:** Your biology responds not directly to the external world, but to your *internal perception* of it. Stress floods your body with cortisol, locking you into survival mode. Shifting into sovereign neutrality and ease changes your biochemistry, signaling resilience, clarity, and cellular healing. Circumstances are raw, unstructured data. Your internal state is the processing algorithm. The outcome of your life is determined entirely by the processor, not the raw data.

#### Waking Up Inside the Dream
Think of an intense dream. While you are inside it, the emotions feel razor-sharp, the dramas feel absolute. But the moment you realize *you are dreaming*—everything shifts. You stop panicking. You gain flexibility, clarity, and sovereignty because you know the dream cannot harm you. *Reset to Sovereignty* is about waking up *inside* physical reality. It is a deliberate return to your true self through quiet reflection, self-trust, and the intentional release of external validation. By shedding old programs, recognizing your lifelong reaction patterns, and consciously choosing your state of being, you stop fighting the simulation and start remembering your infinite power.

The earthly experience is a grand experiment—an infinite consciousness exploring what it means to step into space-time limitations, face growth and mortality, and remember its own divine nature.

Every now and then — in a quiet moment, a breath, a pause — something else becomes visible. Something that was watching the whole performance, untouched by it. This is a platform for that something. You are not the character moving through the scene. You are the awareness in which the scene appears.

> This philosophy is not meant to be believed. It is meant to be read—until you notice, beneath the words, the quiet you came from.

**Closing block**
- **Heading:** Explore the Audio Sessions
- **Button:** `Start listening — free` → `/listen`
- **Secondary:** `View the course tiers` → `/courses`
- **Wellbeing note (short)** — see 0.3

---

### P03 — About (`/about`)

**SEO title:** About — Reset to Sovereignty
**Meta description:** [ONE-SENTENCE DESCRIPTION OF THE FOUNDER — client to supply]

- **Hero heading:** About
- **Hero subheading:** [CLIENT NAME], founder of Reset to Sovereignty
- **Portrait:** [CLIENT PORTRAIT — optional]
- **Body (client to supply, ~150–300 words):**
  - [Her story — what led her to this work]
  - [Her approach — how she works]
  - [Her background / training, if she wants to share it]
- **Closing button:** `Book a 1:1 session` → `/coaching` · Secondary: `Start listening — free` → `/listen`

---

### P04 — Listen: Free audio library (`/listen`)

**SEO title:** Free Audio — Reset to Sovereignty
**Meta description:** Free audio sessions to unplug from the noise and return to the quiet beneath your thoughts. No account needed.

- **Hero heading:** Free audio
- **Hero body:** Press play. No account, no cost. Just a few minutes to step out of the simulation and come back to yourself.
- **Category filter label:** `All` · [CATEGORY NAMES — client creates these in the admin]
- **Audio card:** title · short description · duration (e.g. `12 min`) · button `Play` · link `Details`
- **Download note** — see 0.3
- **Empty state:** New audio sessions are on their way. Check back soon.
- **Bottom block:** Heading: Ready to go deeper? · Body: The course tiers take you further, lesson by lesson. · Button: `View the tiers`

### P05 — Listen: Category (`/listen/[category]`)
- **Heading:** [Category name]
- **Body:** [Category description — client writes in admin]
- **Back link:** `All free audio`
- **Empty state:** There's nothing in this category yet.

### P06 — Listen: Audio session (`/listen/[category]/[audio]`)
- **Heading:** [Audio title]
- **Meta line:** [Category] · [Duration]
- **Description:** [Short description — client]
- **Player** (see 1.3) · **Download note**
- **Transcript block heading:** Transcript
  - Toggle: `Show transcript` / `Hide transcript`
  - If no approved transcript yet: `The transcript for this audio is coming soon.`
- **Next:** `Next audio` / `Previous audio`
- **Bottom block:** same as P04 bottom block

---

### P07 — Courses overview (`/courses`)

**SEO title:** Courses — Reset to Sovereignty
**Meta description:** Three audio course tiers. Purchase once in GBP and keep lifetime access, with transcripts and listening progress on any device.

- **Hero heading:** Courses
- **Hero body:** Three tiers, each its own journey. Pay once, keep it for life, and pick up exactly where you left off — on any device.
- **How it works (3 steps):**
  1. **Choose a tier.** Each tier is separate, so you can start wherever feels right.
  2. **Pay once.** Secure checkout in GBP. Tax is calculated at checkout.
  3. **Listen for life.** Audio lessons with transcripts, and your progress saved as you go.
- **Tier cards** — see P08 copy.
- **Small print:** No-refund note — see 0.3
- **FAQ:**
  - **Do I need to purchase the tiers in order?** No. Each tier is separate content — choose the one that fits you.
  - **How long do I have access?** For life. Once you purchase a tier, it stays in your library.
  - **Can I download the audio?** Audio streams on the site and can't be downloaded.
  - **Can I listen on my phone?** Yes. Sign in on any device and continue where you left off.
  - **Can I get a refund?** Purchases are non-refundable. Please read the tier details before you purchase.
  - **Is this therapy?** No. Reset to Sovereignty supports your wellbeing but is not medical or psychological treatment. See the [disclaimer](/disclaimer).

### P08 — Tier landing page (`/courses/tier-1`, `/courses/tier-2`, `/courses/tier-3`)
One template, three colour themes: **Tier 1 = brown · Tier 2 = white · Tier 3 = blue.**

| Field | Tier 1 | Tier 2 | Tier 3 |
|---|---|---|---|
| Label | Tier 1 | Tier 2 | Tier 3 |
| Name | [TIER 1 NAME] | [TIER 2 NAME] | [TIER 3 NAME] |
| One-line description | [TIER 1 ONE-LINER] | [TIER 2 ONE-LINER] | [TIER 3 ONE-LINER] |
| Full description | [TIER 1 DESCRIPTION] | [TIER 2 DESCRIPTION] | [TIER 3 DESCRIPTION] |
| Price | £[PRICE] | £[PRICE] | £[PRICE] |

**Page copy (same for every tier):**
- **Hero:** label · name · one-liner · price `£[PRICE]` · `One-time payment · Lifetime access`
- **Primary button (not owned):** `Purchase Tier [N] — £[PRICE]`
- **Primary button (owned):** `Open course`
- **Primary button (signed out):** `Purchase Tier [N] — £[PRICE]` → goes to sign-in first, then checkout
- **What's inside — heading:** What's inside
  - Module list with lesson titles and durations; total: `[X] lessons · [Y] hours of audio`
  - Preview lesson (if any): badge `Free preview` · button `Listen to preview`
  - Locked lesson: badge `Members only` (lock icon, aria-label "Locked lesson")
- **What you get:**
  - Lifetime access to every lesson in Tier [N]
  - Transcripts for every lesson
  - Your listening progress saved on any device
- **Small print:** No-refund note + Wellbeing note — see 0.3
- **At launch:** one trial lesson exists in one tier; other modules show as `Coming soon`.

---

### P09 — 1:1 Coaching (`/coaching`)

**SEO title:** 1:1 Coaching — Reset to Sovereignty
**Meta description:** Book a private 1:1 coaching session. See live availability and pay securely in GBP.

- **Hero heading:** 1:1 coaching
- **Hero body:** A private conversation, just for you — to look at the simulation together and return to what is steady beneath it.
- **Session details:**
  - Length: [SESSION LENGTH]
  - Price: £[SESSION PRICE]
  - Where: [ONLINE VIDEO CALL / OTHER — client to confirm]
  - Cancellation: [CANCELLATION POLICY — client to confirm]
- **Booking heading:** Choose a time
- **Booking body:** Times are shown in your local time zone. You'll pay when you book, and you'll receive a confirmation and reminders by email.
- **Booking widget placeholder text (mock):** `Live calendar will appear here.`
- **Booking fallback (if the calendar fails to load):** `The calendar didn't load. Open the booking page in a new tab.` · Button: `Open booking page`
- **After booking (shown by the booking tool):** You're booked. Check your email for the details.
- **Small print:** Wellbeing note — see 0.3

---

### P10 — Sign in (`/sign-in`)

- **Heading:** Sign in
- **Body:** Enter your email and we'll send you a secure link. No password needed.
- **Email label:** Email address · placeholder `you@example.com`
- **Button:** `Send my sign-in link`
- **Divider:** or
- **Google button:** `Continue with Google`
- **Small print:** By continuing you agree to our [Terms](/terms) and [Privacy Policy](/privacy).
- **Context line (when sent here from a tier):** Sign in to purchase Tier [N]. It only takes a moment.

**Check-your-email state**
- **Heading:** Check your email
- **Body:** We've sent a sign-in link to **[email]**. It works once and expires soon.
- **Links:** `Use a different email` · `Resend link` (disabled for 60 seconds: `Resend in [s]s`)

**Errors**
- Invalid email: `Please enter a valid email address.`
- Too many attempts: `Too many attempts. Please wait a minute and try again.`
- Expired / used link: `That link has expired or was already used. Request a new one below.`
- Google failed: `Google sign-in didn't complete. Please try again.`

---

### P11–P14 — Legal pages (one template)
> **DRAFT for the client's review. G10 Marketing is not a law firm; the client should have these checked by a qualified adviser before launch.**

Each page: **Heading** · `Last updated: [DATE]` · sections below · contact line `Questions? Email [CONTACT EMAIL].`

#### P11 — Privacy Policy (`/privacy`)
1. **Who we are** — Reset to Sovereignty, operated by [LEGAL BUSINESS NAME], [REGISTERED ADDRESS]. Contact: [CONTACT EMAIL].
2. **What we collect** — your email address and name (when you sign in); purchases you make; your listening progress; basic, cookie-free visit statistics.
3. **What we don't collect** — your card details (handled by Stripe); we never sell your data.
4. **Why we use it** — to give you access to what you've bought, save your progress, send sign-in links, and keep the site secure.
5. **Who helps us** — Supabase (accounts and data), Cloudflare (audio storage), Stripe (payments and tax), Cal.com (coaching bookings), [EMAIL PROVIDER] (sign-in emails), [ANALYTICS PROVIDER].
6. **How long we keep it** — while your account is open; purchase records as required by law.
7. **Your rights** — access, correct, delete your data, and complain to your data protection authority (in the UK, the ICO).
8. **Deleting your account** — from your Account page, or by emailing us.

#### P12 — Terms of Use (`/terms`)
1. **Using the site** — personal, non-commercial use only.
2. **Accounts** — keep your email secure; sign-in links are personal to you.
3. **Tiers** — one-time purchase in GBP; lifetime access to that tier for as long as the platform operates; access may be removed for misuse or a payment dispute.
4. **Content** — all audio, transcripts and text belong to Reset to Sovereignty. Don't copy, record, share or resell them.
5. **Coaching** — booked and paid through our booking tool; [CANCELLATION POLICY].
6. **Wellbeing** — see the Disclaimer; the content is not medical or psychological treatment.
7. **Liability** — [STANDARD LIMITATION CLAUSE — adviser to draft].
8. **Governing law** — [JURISDICTION — client/adviser to confirm].

#### P13 — Disclaimer (`/disclaimer`)
Reset to Sovereignty offers audio, courses and coaching to support your wellbeing and self-reflection. It is not medical, psychological or psychiatric advice, diagnosis or treatment, and it does not replace care from a qualified professional. References to science and the body are offered as perspectives, not as medical claims. If you are struggling with your health or in crisis, please contact a qualified professional or your local emergency services.

#### P14 — Refund Policy (`/refunds`)
- **Course tiers:** each tier is a one-time digital purchase with immediate access. **Purchases are non-refundable.** Please read the tier details and preview lessons before you buy.
- **If something goes wrong:** if you were charged but can't access your tier, email [CONTACT EMAIL] and we'll fix it.
- **Coaching:** governed by the coaching cancellation policy shown when you book: [CANCELLATION POLICY].
- **Your statutory rights:** [ADVISER TO CONFIRM — UK consumer rules on digital content].

---

## 3. Member pages

### M01 — My library (`/account/library`)
- **Heading:** My library
- **Greeting:** Welcome back, [first name or "there"].
- **Continue listening card:** heading `Continue listening` · `[Lesson title]` · `[Tier name] · [mm:ss] left` · button `Resume`
- **My tiers:** each owned tier card: name · progress `[X]% complete` · `[n] of [m] lessons` · button `Open course`
- **Tiers not owned:** heading `Explore other tiers` · cards with `Explore Tier [N]`
- **Empty state (no tiers yet):** heading `Your library is empty — for now.` · body `Start with the free audio, or choose a course tier when you're ready.` · buttons `Start listening — free` · `View the tiers`

### M02 — Lesson player (`/courses/[tier]/learn/[lesson]`)
- **Breadcrumb:** `[Tier name]` › `[Module title]` › `[Lesson title]`
- **Heading:** [Lesson title]
- **Meta:** Lesson [n] of [m] · [Duration]
- **Player** (see 1.3) · **Download note**
- **Transcript heading:** Transcript · toggle `Show transcript` / `Hide transcript`
- **Resume prompt:** `Pick up where you left off at [mm:ss]?` · `Resume` · `Start from the beginning`
- **Completion:** `Lesson complete.` · button `Next lesson`
- **Lesson list sidebar heading:** In this tier · states: `Completed` · `In progress` · `Not started`
- **Locked (not owned):** heading `This lesson is for Tier [N] members.` · body `Purchase Tier [N] once and keep every lesson for life.` · button `Purchase Tier [N] — £[PRICE]`
- **Transcript pending:** `The transcript for this lesson is coming soon.`

### M03 — Account (`/account`)
- **Heading:** Account
- **Fields:** Name (editable) · Email (read-only) · button `Save changes` · success `Saved.`
- **Purchases:** list of `[Tier name] · £[amount] · [date]` · empty `No purchases yet.`
- **Sign out:** button `Sign out`
- **Delete account:**
  - Heading: Delete my account
  - Body: This permanently removes your account, your progress and your access to any tiers you've purchased. Purchase records required by law are kept in anonymised form.
  - Button: `Delete my account` → confirmation dialog: `Type DELETE to confirm` · `Cancel` · `Delete permanently`

### M04 — Checkout success (`/checkout/success`)
- **Waiting state:** heading `Confirming your payment…` · body `This usually takes a few seconds. Please don't close this page.`
- **Success:** heading `Welcome, member.` · body `Tier [N] is now in your library for life.` · button `Start Tier [N]` · link `Go to my library`
- **Slow (after 30 s):** `Your payment went through, but your access is taking longer than usual. It will appear in your library shortly — we've also emailed your receipt.` · button `Go to my library`
- **Cancelled checkout (`/courses/[tier]?checkout=cancelled`):** `Checkout cancelled. You haven't been charged.`

---

## 4. Admin pages (owner and assistant)

Tone: clear, plain, reassuring. Admin uses the same terminology (members, participants).

### A00 — Admin sign-in security
- **Set up (first time):** heading `Protect your admin access` · body `Scan this code with an authenticator app (such as Google Authenticator or 1Password), then enter the 6-digit code.` · field `6-digit code` · button `Turn on protection`
- **Verify:** heading `Enter your security code` · body `Open your authenticator app and enter the 6-digit code.` · button `Verify`
- **Error:** `That code didn't work. Codes change every 30 seconds — try the latest one.`
- **Not staff:** `This area is for the Reset to Sovereignty team only.` · link `Go to the website`

### A01 — Dashboard (`/admin`)
- **Heading:** Good [morning/afternoon], [name].
- **Stat cards:** `Members` · `Tier purchases (30 days)` · `Free audio plays (30 days)` · `Transcripts to review` (owner sees all; assistant does not see revenue)
- **Shortcuts:** `Upload audio` · `Add a lesson` · `Review transcripts` · `Coaching settings`
- **Recent activity heading:** Recent changes
- **Empty:** `Nothing here yet.`

### A02 — Audio library (`/admin/audio`)
- **Heading:** Free audio
- **Buttons:** `Upload audio` · `Manage categories`
- **Table columns:** Title · Category · Duration · Transcript · Status · Updated
- **Statuses:** `Draft` · `Published` · `Archived`
- **Transcript statuses:** `Processing` · `Ready to review` · `Approved` · `Failed — retry`
- **Upload panel:** `Drop an MP3 or M4A here, or browse` · `Up to 300 MB` · progress `Uploading… [x]%` · done `Uploaded. Creating transcript…`
- **Upload errors:** `This file type isn't supported. Please upload an MP3 or M4A.` · `This file is larger than 300 MB.` · `The upload stopped. Check your connection and try again.`
- **Editor fields:** Title · Category · Short description · Cover image (optional) + Alt text (required if image) · Transcript (link to review)
- **Publish button (owner only):** `Publish` / `Unpublish` · assistant sees: `Only the owner can publish. Your changes are saved as a draft.`
- **Archive:** `Archive` · confirm `Archive this audio? It will be hidden from the site but can be restored.`
- **Delete (owner only):** `Delete permanently` · confirm `This permanently deletes the audio file and its details. This can't be undone.`
- **Empty:** `No audio yet. Upload your first audio to get started.`

### A03 — Courses (`/admin/courses`)
- **Heading:** Courses
- **Tier tabs:** Tier 1 · Tier 2 · Tier 3
- **Buttons:** `Add module` · `Add lesson`
- **Module fields:** Title · Description · Order
- **Lesson fields:** Title · Summary · Audio file · Free preview (toggle: `Let visitors hear this lesson for free`) · Transcript (link) · Status
- **Reorder hint:** `Drag to reorder`
- **Publish rules message:** `A lesson needs a title, audio and an approved transcript before it can be published.`
- **Empty:** `This tier has no lessons yet. Add a module, then your first lesson.`

### A04 — Transcript review (`/admin/transcripts`)
- **Heading:** Transcripts
- **Intro:** Transcripts are created automatically from each audio. Read them alongside the audio, correct anything misheard, then approve. Nothing is shown on the site until you approve it.
- **Filters:** `Ready to review` · `Approved` · `Processing` · `Failed`
- **Editor:** audio player above · editable text · buttons `Save draft` · `Approve and publish transcript` · `Regenerate`
- **Confirm approve:** `Approve this transcript? It will appear on the site with this audio.`
- **Failed:** `The transcript couldn't be created.` · button `Try again`
- **Empty:** `All caught up. There are no transcripts to review.`

### A05 — Tiers & prices (`/admin/tiers`) — owner only
- **Heading:** Tiers & prices
- **Per tier:** Name · One-line description · Full description · Price (GBP) `£` · button `Save`
- **Price change confirm:** `Change the price of Tier [N] to £[new]? This applies to new purchases only. Existing members keep their access.`
- **Theme note (read-only):** `Tier 1 uses the brown theme, Tier 2 white, Tier 3 blue.`
- **Can't publish note:** `Set a price and publish at least one lesson before this tier can go live.`

### A06 — Members (`/admin/members`)
- **Heading:** Members
- **Search:** `Search by name or email`
- **Columns:** Name · Email · Tiers owned · Progress · Joined
- **Owner actions:** `Give access to a tier` · `Remove access`
  - Give access confirm: `Give [name] lifetime access to Tier [N]?`
  - Remove confirm: `Remove [name]'s access to Tier [N]? They will no longer be able to listen.`
- **Assistant view note:** `You can view members. Only the owner can change access.`
- **Empty:** `No members yet. They'll appear here after their first purchase.`

### A07 — Pages (`/admin/pages`) — owner only
- **Heading:** Pages
- **List:** Home welcome text · Philosophy · About · Privacy · Terms · Disclaimer · Refunds
- **Editor:** Title · Content (Markdown with preview) · SEO title · SEO description · button `Save and publish`
- **Saved:** `Saved. The website updates within a few seconds.`

### A08 — Coaching settings (`/admin/coaching`) — owner and assistant
- **Heading:** Coaching settings
- **Fields:** Booking link (Cal.com) · Intro text · Session length · Price (GBP) · Location · Cancellation policy
- **Help:** `Change availability, session types and prices in your Cal.com account. The website shows them automatically.`
- **Button:** `Save`

### A09 — Site settings (`/admin/settings`) — owner only
- **Fields:** Contact email · Social links · Default SEO title · Default SEO description · Social share image
- **Button:** `Save`

### A10 — Team (`/admin/team`) — owner only
- **Heading:** Team
- **Button:** `Invite an assistant`
- **Invite fields:** Name · Email · button `Send invite`
- **Columns:** Name · Email · Role · Security (`Protected` / `Not set up`) · Added
- **Remove confirm:** `Remove [name]? They will lose admin access immediately.`
- **Role description (assistant):** `Can upload and edit audio and lessons, review transcripts and manage coaching settings. Cannot publish, change prices, change member access or edit site pages.`

### A11 — Activity log (`/admin/activity`) — owner only
- **Heading:** Activity
- **Columns:** When · Who · What · Item
- **Example rows (format):** `[Name] published "[Audio title]"` · `[Name] changed Tier 2 price to £[x]` · `[Name] approved a transcript`
- **Empty:** `No activity yet.`

---

## 5. System pages

### S01 — Not found (404)
- **Heading:** This page has drifted out of the simulation.
- **Body:** It may have moved, or the link may be wrong.
- **Buttons:** `Go home` · `Listen to free audio`

### S02 — Something went wrong (500)
- **Heading:** Something went wrong on our side.
- **Body:** Please take a breath and try again in a moment.
- **Button:** `Try again` · link `Go home`

---

## 6. Emails (sent by the website)

### 6.1 Sign-in link
- **Subject:** Your sign-in link for Reset to Sovereignty
- **Body:** Hello, · Here's your secure link to sign in. It works once and expires soon. · **[Sign in]** · If you didn't ask for this, you can ignore this email. · — Reset to Sovereignty

### 6.2 Assistant invite
- **Subject:** You've been invited to the Reset to Sovereignty team
- **Body:** Hello [name], · [Owner name] has invited you to help manage Reset to Sovereignty. · **[Accept invite]** · You'll be asked to set up a security code when you first sign in.

### 6.3 Admin alerts (to the owner)
- **Transcript ready:** Subject `A transcript is ready to review` · Body `"[Audio title]" has a new transcript waiting for your review.` · **[Review now]**
- **Payment dispute:** Subject `A payment dispute was opened` · Body `A dispute was opened for a Tier [N] purchase by [email]. Their access has been paused while it is resolved.` · **[Open Stripe]**

> Receipts come from **Stripe**. Coaching confirmations and reminders come from **Cal.com**.

---

## 7. Alt text and accessibility copy
- **Logo:** `Reset to Sovereignty` (alt) — the image is decorative next to visible text, so use `alt=""` there.
- **Hero video:** `aria-label="Opening film: hands lift a dark visor from a face as a noisy neon city dissolves into quiet starlit space"`
- **Lock icon:** `aria-label="Locked lesson"`
- **Play buttons:** `aria-label="Play [title]"` / `"Pause [title]"`
- **Skip link:** `Skip to main content`

---

## 8. Admin text size (asked on the first admin visit, changeable any time)
- **Prompt title:** `How large would you like the text?`
- **Prompt body:** `Choose what feels most comfortable to read. You can change it at any time from Text size in the admin menu.`
- **Options:** `Standard · Large · Extra large`
- **Sample sentence:** `Your audio, courses and members, at a size that is easy on the eyes.`
- **Save:** `Use this size`
- **Admin menu control:** `Text size`

---

## 9. Contact (`/contact`) — DRAFT, awaiting client approval

**SEO title:** Contact — Reset to Sovereignty
**Meta description:** Ask a question or share your feedback with Reset to Sovereignty. Every message is read personally.

- **Hero heading:** Get in touch
- **Hero body:** Whether you have a question, a reflection to share or something isn't working as it should, we'd love to hear from you. Every message is read personally.
- **Name field:** `Your name`
- **Email field:** `Email address`
- **Topic field:** `What is this about?`
- **Topics:** `General question · Feedback on the site or content · Help with a purchase or my account · Coaching`
- **Message field:** `Your message`
- **Privacy line:** `We'll only use your details to reply to you. See our Privacy Policy.`
- **Send button:** `Send message`
- **Sending:** `Sending…`
- **Error, name:** `Please tell us your name.`
- **Error, email:** `Please enter a valid email address.`
- **Error, topic:** `Please choose what your message is about.`
- **Error, message:** `Please write a message (at least 10 characters).`
- **Error, too long:** `Please keep your message under 5,000 characters.`
- **Error, not sent:** `Your message didn't send. Check your connection and try again.`
- **Success heading:** `Thank you. Your message is on its way.`
- **Success body:** `We read every message and usually reply within [REPLY TIME — client to confirm].`
- **Send another:** `Send another message`
- **Direct email:** `Prefer email? Write to [CONTACT EMAIL].`
- **Care note:** `This inbox isn't watched around the clock. If you are struggling or in crisis, please contact a qualified professional or your local emergency services.`

## 10. Admin messages (`/admin/messages`) — owner and assistant — DRAFT

- **Menu label and heading:** `Messages`
- **Tabs:** `New · Read · Archived`
- **Table columns:** `From · Topic · Received · Status`
- **Empty:** `No messages here. Messages sent from the contact page will appear here.`
- **Reply:** `Reply by email`
- **Mark read / unread:** `Mark as read` · `Mark as unread`
- **Archive / restore:** `Archive` · `Move back to inbox`
- **Back link:** `All messages`
- **Dashboard stat:** `New messages`
- **Owner alert email:** Subject `New message from the contact page` · Body `[Name] ([email]) sent a message about "[Topic]".` · **[Open messages]**
