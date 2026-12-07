# Security review: Reset to Sovereignty

**Date:** 30 November 2026. **Reviewed:** working tree on `main` @ `219c220`, including the uncommitted Phase 3 and Phase 4 changes.

**Update, 30 November 2026.** F-01 to F-09, F-12, F-13 and F-18 are fixed; see the Status column in section 2. Verdicts (a) and (b) below describe the code before the fixes. The independent re-read (PLAN.md Sprint 4.5) was done on 4 December 2026; see section 7. Its one High finding (R-01) is fixed and tested. The review of Sprints 5.8–5.10 (7 December 2026) is section 8.

**Independence.** The reviewer wrote the Sprint 4.1–4.3 code (media service, upload contract, mock image route, Images screens) in the same session. That part is a self-review, and three findings below (F-05, F-06, F-11) are the reviewer's own mistakes. Have someone else re-read `lib/services/media.ts` before Phase 5.

**How findings were confirmed.**
- *Executed:* the repository's own service functions were loaded in a throwaway Node process and called with the attack input. Nothing was written to the repository.
- *Read:* confirmed from the code only.
- `pnpm typecheck`, `lint`, `test` and `build` all pass. `pnpm audit --prod` reports no known vulnerabilities. Passing tests say nothing about the findings below: no test covers them.

## 1. Summary

1. **Assistants can publish, unpublish and change images by calling Server Actions directly (F-01, F-02, F-03, High).** `setStatus` is guarded correctly, but saves are not. An assistant can put unapproved text on a live lesson, make a paid lesson free, hide a category, take down a live transcript, and replace a live audio's artwork.
2. **The production guard is opt-in, so a forgotten or misspelt variable ships review mode (F-04, High).** In that build anyone becomes the owner by setting two cookies.
3. **The post-sign-in redirect is open (F-07, Medium).** `/auth/callback?next=/a/..//evil.com` leaves the site today, without signing in and whatever the mocks setting.
4. **The upload contract validates bytes that are not necessarily the bytes served (F-05, Medium; F-06, Medium).** A slow second PUT replaces a file after it passed the checks. Only the header is read, and there is no maximum pixel size.
5. **The service seam does not survive async code (F-08, Medium).** `result()` does not await, so a refused async call returns `ok: true`. Raw exception text also reaches the browser.
6. **On the public demo, anyone can read what others type and can break it (F-12, F-13, F-11, Medium).** Contact messages and sign-up answers are readable by any visitor, and one unauthenticated request breaks sign-up and the owner's admin until a restart.

**Verdict (a), the public demo today: not safe for real personal data.** It is acceptable as a throwaway demo with sample data, behind a password. Fix F-13 and tell the client not to enter real details.

**Verdict (b), readiness to carry into Phase 5: not ready.** The role check on each admin function is present and correct for members and visitors: every function in `lib/services/admin.ts` was called as both, and all refused. The owner/assistant boundary and the upload contract are not ready. Fix F-01 to F-08 first.

No Critical findings. The closest is F-04, which needs a deploy mistake.

## 2. Findings table

*Status added 30 November 2026. Sprint numbers refer to `PLAN.md`. Severity, line numbers and details are as reviewed, before the fixes.*

*The tests were proved by break checks: each fix was undone on purpose, the named test failed on its own assertion, and the file was restored to the same checksum. 15 breaks covered F-01 to F-06 and F-08, one covered F-07, and 5 covered F-18 and the transcript draft/approved split. That is at least one break per fixed finding, not one per line of each fix. F-23, the `reorder` part of F-10 and the F-16 schemas of the non-save actions were not break-checked.*

| ID | Severity | Area | File:lines | Scope | Issue | Status |
|---|---|---|---|---|---|---|
| F-01 | High | Authorisation | `lib/services/admin.ts:17,19,21` | Production-carrying | Mass assignment in saves lets an assistant publish, unpublish and unlock paid content | **Fixed.** `tests/admin-fields.test.ts` |
| F-02 | High | Authorisation | `lib/services/admin.ts:27,29,31` | Production-carrying | An assistant can take down a live transcript, and can approve text onto live audio | **Fixed.** `tests/admin-fields.test.ts`, `tests/public-reads.test.ts`. Approval on unpublished items: PLAN.md DQ2 |
| F-03 | High | Authorisation, images | `lib/services/admin.ts:15` | Production-carrying | `saveAudio` accepts `coverUrl`, so an assistant can change live images despite the owner-only flag | **Fixed.** `tests/admin-fields.test.ts` |
| F-04 | High | Build guard | `lib/env-guard.mjs:13`, `lib/config.ts:1-3` | Production-carrying | The guard is opt-in and fails open: review mode ships if `DEPLOY_TARGET` is missing or misspelt | **Fixed.** `tests/env-guard.test.ts` |
| F-05 | Medium | Media upload | `lib/services/media.ts:120-135` | Both | A second PUT can replace a file after it was validated | **Fixed** (mock). `tests/upload-contract.test.ts` |
| F-06 | Medium | Media upload | `lib/image-info.ts:52-63`, `lib/image-upload.ts:21` | Both | Header-only check: polyglots pass, and there is no pixel limit | **Fixed** (mock). `tests/upload-contract.test.ts`. sharp re-encode: 5.6 |
| F-07 | Medium | Redirect | `lib/redirect.ts:3-6`, `app/auth/callback/route.ts:6-9`, `app/auth/confirm/route.ts:5-8` | Both | Open redirect through dot segments | **Fixed.** `tests/redirect.test.ts` |
| F-08 | Medium | Service seam | `lib/services/store.ts:80`, `lib/services/media.ts:14-17`, `app/actions/*.ts` | Production-carrying | `result()` does not await (denials become `ok: true`) and returns raw exception text | **Fixed.** `tests/result.test.ts`. Personal data in logs: **fixed in 5.1** (`lib/log.ts`, `tests/log.test.ts`) |
| F-09 | Medium | Input handling | `components/editorial.tsx:7`, `components/sign-in.tsx:45`, `components/admin/people.tsx:15,21` | Both | `Copy` turns user text into links: link injection on sign-in and in the admin | **Fixed.** `tests/user-text.test.tsx`. User and admin-entered text uses `Plain`; `Copy` is trusted content only. Markdown links reject `//` and `/\`; images only from `/img/` |
| F-10 | Medium | Uploads, reorder | `lib/services/admin.ts:13,53` | Production-carrying | `confirmUpload` trusts a key from the client; `reorder` accepts any store collection | Partly closed: `reorder` is restricted (`lib/schemas/admin.ts`; no direct test). Open: upload keys, 5.8 |
| F-11 | Medium | Mock image route | `lib/services/media.ts:51-60,120-135` | Demo-only | The 150 MB cap is checked after buffering, and unfinished uploads block everyone else's | Open, demo-only: deleted in 5.6 |
| F-12 | Medium | Demo denial of service | `lib/services/onboarding.ts:42-50` | Both | Sign-up token `constructor` corrupts the store and breaks the site until restart | **Fixed.** `tests/onboarding.test.ts`. Pending sign-ups use a `Map` and a 32-hex token check; every client-keyed store has no prototype |
| F-13 | Medium | Demo privacy | `lib/services/store.ts:72-76`, `lib/services/admin.ts:8` | Demo-only | Anyone can become owner and read everything other people typed | **Fixed.** `tests/preview-auth.test.ts`, `tests/env-guard.test.ts`. HTTP Basic Auth on every preview request; missing credentials fail the build and return 503; demo notice on sign-up and contact forms |
| F-14 | Medium | Resource limits | `lib/services/onboarding.ts:19-38`, `app/api/progress/route.ts:6-11`, `lib/services/member.ts:25` | Both | Unauthenticated, unbounded memory growth | **5.1 part fixed:** `/api/progress` checks the session first and reads at most 1 KB (413 otherwise); `saveProgress` stores only for a visible lesson that is a preview or owned; sign-up, contact and progress are rate-limited, with the limiter capped at 10,000 keys (`tests/limits.test.ts`). Open: storage out of process memory, 5.2 |
| F-15 | Medium | Staff lifecycle | `lib/services/store.ts:72-76`, `lib/services/admin.ts:43`, `lib/services/member.ts:31` | Production-carrying | Removed staff keep access, and the only owner can delete themself | **Fixed in code** (5.3–5.5a): the role is read from `public.profiles` on every request (5.3, 5.4); removing someone demotes them and ends their sessions (`public.remove_staff` / `end_sessions`, 0008, D41); never yourself or the last owner (app and database); `deleteAccount` refuses staff. Tests `content-live`, `admin-status`, pgTAP 0008. 👤 confirm in DEV |
| F-16 | Medium | Input validation | `lib/services/coaching.ts:7`, `lib/services/admin.ts:15-31`, `lib/services/media.ts:78-84` | Production-carrying | No runtime validation of Server Action arguments | **Fixed.** Admin actions (`tests/admin-fields.test.ts`); auth, onboarding, member, contact, checkout and the audio and course reads (`lib/schemas/public.ts`, `tests/public-args.test.ts`); `/api/progress` body (`tests/limits.test.ts`) |
| F-17 | Medium | Checkout | `lib/services/checkout.ts:5` | Production-carrying | Checkout ignores the tier's status and whether the member already owns it | Open: 5.11 |
| F-18 | Medium | Drafts | `lib/services/courses.ts:6,10,12,14` | Production-carrying | Draft and archived lessons, modules and tiers are public | **Fixed.** `tests/public-reads.test.ts`. RLS: 5.2 |
| F-19 | Low | Media contract | `lib/services/media.ts:63-90` | Production-carrying | Tickets are not bound to a user or slot, and finalise ignores expiry | Open: 5.6 |
| F-20 | Low | Account enumeration | `lib/services/onboarding.ts:24` | Both | Sign-up reveals whether an email has an account | **Fixed** (Sprint 5.3): same reply for known and unknown addresses, mock and real (`tests/onboarding.test.ts`, `tests/auth-live.test.ts`) |
| F-21 | Low | Headers | `next.config.mjs:10-24,38,48` | Both | CSP is report-only with no report target; image hosts allow any path | Open: launch hardening (roadmap S7), hosts in 5.7 |
| F-22 | Low | Identity model | `lib/services/store.ts:72-78`, `lib/services/media.ts:19` | Production-carrying | User id and role are the same value; the MFA gate conflicts with D3 | Open: 5.2 and 5.4 |
| F-23 | Info | Mock route | `app/api/mock-images/[id]/route.ts:19-25`, `lib/services/media.ts:137-140` | Demo-only | GET has no mocks-off check; it is unreachable only because the store is empty | Fixed in code (`mocksOn()` in `lib/services/media.ts`). No direct test of GET with mocks off |

## 3. Finding details

### F-01. Saves let an assistant publish, unpublish and unlock paid content (High)

**What's wrong.** Three saves copy the whole client object. `saveLesson` protects only `status`; `saveCategory` protects nothing; a new module keeps the status it was sent with.

**Evidence** (`lib/services/admin.ts:17,19,21`, shortened):
```ts
saveCategory=(input)=>…{guard();const c=…;if(c)Object.assign(c,input);else store.categories.push(input)…}
saveModule=(input)=>…{guard();const m=…;if(m)Object.assign(m,{...input,status:m.status});else store.modules.push(input)…}
saveLesson=(input)=>…{guard();const l=…;if(l)Object.assign(l,{...input,status:l.status});else store.lessons.push({...input,status:'draft'})…}
```

**Attack path** (as assistant; 1, 3, 4 and 5 executed, each returned `ok: true`; 2 read from the code):
1. An assistant takes the `saveLesson` action id from the admin page and POSTs a published lesson with `transcriptStatus:'approved', transcriptMd:'INJECTED'`. A visitor's `getLesson` then returned `INJECTED`. No approval step ran.
2. The same call with `isPreview:true` on a paid lesson makes its transcript (`lib/services/courses.ts:14`) and playback (`lib/services/audio.ts:13`) open to visitors.
3. The same call with `tierId:'tier-9'` removed a published lesson from Tier 1: an unpublish.
4. `saveCategory({...category,status:'archived'})` removed the category from the public list. Audio in it drops out of the category rows on `/listen`, and its pages return not-found (`components/route-view.tsx`, category lookup).
5. `saveModule` with a new id and `status:'published'` was stored as published.

**Impact.** The rule "assistants must never publish or unpublish" is broken, and paid content can be given away. `Object.assign` also accepts a changed `id` or `slug`.

**Fix.** Build each write from a named list of fields, as `saveAudio` does. Take `transcriptStatus`, `transcriptMd`, `status` and `id` from nothing the client sends. Make `isPreview`, `tierId`, `moduleId` and `slug` owner-only once a lesson is published. Create categories as drafts and add an owner-only status change for categories and modules. Mirror it with column-level rules in Postgres: a trigger on `status` alone would not stop paths 1 to 3.

**Sprint:** fix now in the services (they carry over); RLS and trigger in 5.2 and 5.8.

### F-02. Transcript actions change what is public (High)

**What's wrong.** `saveTranscript` and `regenerateTranscript` move any item to `draft` or `processing` with only `guard()`, including a live, approved one. `approveTranscript` is open to assistants.

**Evidence** (`lib/services/admin.ts:27`):
```ts
saveTranscript=(id,md)=>result(()=>{guard();const a=…;if(a){a.transcriptMd=md;a.transcriptStatus='draft'}…
```

**Attack path.**
1. An assistant calls `saveTranscript('<live audio id>','x')`. *Executed:* the status went from approved to draft while the audio stayed published. The public transcript disappears and the approved text is overwritten with no history.
2. Or the assistant calls `approveTranscript(id, anyText)` on live audio: the text is public at once. *Read,* and asserted as allowed in `tests/permissions.test.ts`.

**Impact.** Unpublish and publish by an assistant. Step 1 also happens by accident in the normal screen, since the box saves on blur.

**Policy conflict.** `docs/DECISIONS.md:32` allows assistant approval. `PLAN.md` section 5 and open question 6 say owner-only by default. The code follows the older one. Someone must choose.

**Fix.** Keep the approved text and the draft in separate fields, so editing never changes what is live. Refuse `regenerate` on an approved transcript unless the caller is the owner. Gate `approveTranscript` behind one typed flag, like `ASSISTANT_CAN_EDIT_IMAGES`, defaulting to owner-only.

**Sprint:** decide now; the data model belongs to 5.9a.

### F-03. Assistants can change images through `saveAudio` (High)

**What's wrong.** `coverUrl` is in the list of fields an assistant may save, with no check on its value. The Images flag is never consulted.

**Evidence** (`lib/services/admin.ts:15`):
```ts
saveAudio=(id,input)=>result(()=>{guard();…const {title,description,categoryId,coverAlt,coverUrl}=input;Object.assign(a,…)
```
`coverFor` (`lib/home-media.ts`) prefers `coverUrl` over the slot's image.

**Attack path.**
1. An assistant calls `saveAudio('<live audio>',{coverUrl:'data:image/svg+xml,…'})`. *Executed:* a visitor's `listAudio` returned that value.
2. `next/image` does not optimise `data:` sources (`next/dist/shared/lib/get-img-props.js:237`), so the attacker's picture appears on `/listen`, the home row and the player. It is an `<img>`, so scripts in it do not run.
3. Any URL in `coverUrl` also becomes the page's share image (`components/route-view.tsx`, `seo({image:a?.coverUrl})`).

The same call accepts a `categoryId` that does not exist, which takes the audio out of every category row and makes its page not-found (*read*): another unpublish.

**Impact.** The owner-only image rule is bypassed, with none of the image validation applied (SVG included).

**Fix.** Remove `coverUrl` from `saveAudio`. Set covers only from a finalised `MediaAsset` id, through a function that calls the same check as `lib/services/media.ts`. Validate `categoryId` against existing categories.

**Sprint:** remove the field now (the screen does not send it); covers in 5.8.

### F-04. The production guard fails open (High)

**What's wrong.** Three defaults all point the wrong way: no `DEPLOY_TARGET` means no check, mocks are on unless the value is exactly `'false'`, and the comparison is exact, so `Production`, `prod` or a trailing space disables the guard.

**Evidence:**
```js
// lib/env-guard.mjs:13
if(env.DEPLOY_TARGET!=='production')return null
// lib/config.ts:1,3
export const USE_MOCKS=process.env.NEXT_PUBLIC_USE_MOCKS!=='false'
export const REVIEW=USE_MOCKS&&process.env.NEXT_PUBLIC_REVIEW==='1'
```
`tests/env-guard.test.ts:6-9` asserts that an unset target with review on is allowed. CI (`.github/workflows/ci.yml`) never builds with `DEPLOY_TARGET=production`. `.env.local` on the development machine contains `NEXT_PUBLIC_REVIEW`.

**Attack path.**
1. The live site is created by copying the demo's Hostinger settings, or built on a machine with `.env.local`, without `DEPLOY_TARGET=production`. The build succeeds without a warning.
2. Anyone sends `Cookie: rts-review=owner; rts-mfa=owner`. `identity()` and `secure()` accept it (`lib/services/store.ts:72,76`), and so does `proxy.ts`.
3. They have owner access to whatever the services reach.

**Build time versus runtime.** Checked in `.next/server`: a variable set at build time is baked in, and one that is *unset* at build time stays a live `process.env` read on the server. In the current build, REVIEW was compiled to `!0` while `NEXT_PUBLIC_USE_MOCKS` is still read at start. So:
- A build that passed the guard is safe: `USE_MOCKS` is baked to false, and `REVIEW` with it. Runtime variables cannot turn it back on.
- A build made with neither variable set can be switched into review mode later by one runtime variable.
- The check in `next.config.mjs:5` looks at today's environment, not at what was baked. An artefact built with `NEXT_PUBLIC_USE_MOCKS=true` and review on keeps both if it is later started with production variables that satisfy the guard.

Even with review off, "mocks on" fails open for data: the contact form says the message was sent and then loses it at restart.

**Fix.**
- Reverse the default: review needs `DEPLOY_TARGET=preview`; anything else, including unset, is treated as production.
- Make mocks opt-in (`=== 'true'`). Reject unknown `DEPLOY_TARGET` values.
- Also refuse at server start (`instrumentation.ts`) by checking the compiled constants in `lib/config.ts`, not the environment.
- Add a CI job that builds with production settings, and one that asserts the unset case fails.
- After Phase 5, delete review mode from the production bundle, as `PLAN.md` section 5 asks.

**Sprint:** fix now (reopens Sprint 0.2).

### F-05. A file can be swapped after validation (Medium)

**What's wrong.** `putMockImage` checks the ticket, waits for the body, then stores it without checking again that the upload is still pending and empty.

**Evidence** (`lib/services/media.ts:123-134`, shortened):
```ts
if(!up||a?.status!=='pending'||up.bytes||…)return 'stopped'
…try{bytes=await readBody()}catch{return 'stopped'}
…if(bytes.byteLength!==a.bytes||media().uploads[id]!==up)return 'stopped'
…
up.bytes=bytes
```

**Attack path** (executed):
1. Someone allowed to edit images requests one ticket and starts PUT A, sending the body slowly.
2. PUT B with a valid PNG of the same length finishes, and `finaliseImageUpload` returns ready.
3. PUT A completes and overwrites the bytes. `readMockImage` returned `<script>alert(1)</script>`, and `assignSlot` accepted the asset.

**Impact.** Unvalidated content in an image slot. It is served as `image/png` with `nosniff`, so it does not run as HTML. On the demo anyone can do this, since anyone can be the owner. In Phase 5 the same mistake is easier: **an R2 presigned PUT is not single use**. It can be replayed until it expires, including after finalise.

**Fix.** Repeat the `status` and `bytes` checks after the body is read. For R2: finalise reads the object once into memory, validates those bytes, writes WebP variants from them, and serves **only** variants. Never serve or re-read `originals/`. Correct the "single-use" wording in `PLAN.md` 5.6.

**Sprint:** mock fix now; design rule in 5.6.

### F-06. Header-only validation and no pixel limit (Medium)

**What's wrong.** `readImageInfo` reads type and size fields and never decodes. Content after the header is ignored, and only a minimum width exists. There is no height or total pixel limit, and `ImageErrorCode` has no code for "too large".

**Evidence** (`lib/image-info.ts:57`, `lib/image-upload.ts:21`):
```ts
else if(v.getUint32(0)===0x89504E47&&tag(12)==='IHDR')info={mime:'image/png',width:v.getUint32(16),height:v.getUint32(20)}
validateWidth=(width,minWidth)=>width>=minWidth?null:'too-small'
```

**Attack path** (executed):
1. A 29-byte file holding only a PNG header that claims 60000 × 60000 finalised as `ready`.
2. A PNG header followed by `<svg onload=alert(1)>` finalised as `ready`, and the original bytes are what is served. The same approach works for a forged AVIF: any `ispe` text in the first 64 KB sets the size (*read*, `lib/image-info.ts:41-51`).
3. A *real* compressed PNG of about 16000 × 16000 fits well under 15 MB. Once assigned, each `/_next/image` width decodes it: the optimiser passes `limitInputPixels` from its own setting (`next/dist/server/image-optimizer/transform.js:194-197`), and this project sets none.

Plain SVG is refused in every disguise tried: `.svg` name, `image/svg+xml` type, `.svgz`, and SVG bytes renamed to `.png`. Only bytes appended after a valid header pass, and they are served with an image type and `nosniff`.

**Impact.** CPU and memory exhaustion on a 4 GB host, broken images published as "ready", and arbitrary data hosted inside images. The size and type contract is right (nothing client-reported is trusted for width), but it proves less than it appears to.

**Fix.** Add `MAX_IMAGE_PIXELS` (50 MP, as in `PLAN.md` 5.6) and a maximum side to `lib/image-upload.ts`, plus a `'too-large'` code. Set `experimental.imgOptMaxInputPixels` in `next.config.mjs`. In 5.6, decide from a full `sharp` decode and re-encode, with `limitInputPixels`, and treat `readImageInfo` as an early reject only.

**Sprint:** pixel limit now; decode in 5.6.

### F-07. Open redirect (Medium)

**What's wrong.** `safeNext` checks the raw text, then returns the *normalised* path, which can begin with `//`.

**Evidence** (`lib/redirect.ts:4-5`):
```ts
if(!next||…||next.startsWith('//')||next.includes('\\')||…)return fallback
try{const u=new URL(next,'http://x.invalid');return u.origin==='http://x.invalid'?u.pathname+u.search+u.hash:fallback}
```

**Attack path** (executed):

| `next` | `safeNext` returns | Redirect goes to |
|---|---|---|
| `/a/..//evil.com` | `//evil.com` | `https://evil.com/` |
| `/.//evil.com` | `//evil.com` | `https://evil.com/` |
| `/%2e//evil.com` | `//evil.com` | `https://evil.com/` |

1. The attacker sends a link to `/auth/callback?next=/a/..//evil.com` on the real domain.
2. The route redirects to `evil.com`, which shows a copy of the sign-in page. No session is needed, and the mocks setting does not matter: both routes are live in a production build.
3. `components/sign-up.tsx` passes the same value to `router.push`.

Other forms tried stay on the site: `/%5cevil.com`, backslashes, control characters, absolute URLs and `javascript:`.

**Impact.** Phishing from the real domain. Once Phase 5 exchanges codes on this route, it sits directly on the sign-in path.

**Fix.** After normalising, reject a result that starts with `//`, and add these three inputs to `tests/upload-redirect.test.ts`. Better still, allow-list the first path segment.

**Sprint:** fix now.

### F-08. `result()` breaks with async code and leaks exception text (Medium)

**What's wrong.** `result(fn)` calls `fn` without `await`. Every guard works today only because every mock is synchronous. The real services will be async.

**Evidence** (`lib/services/store.ts:80`, shortened):
```ts
export async function result<T>(fn:()=>T):Promise<Result<T>>{…try{…return {ok:true,data:fn()}}
catch(e){return{ok:false,error:e instanceof Error?e.message:'Something went wrong on our side.'}}}
```
`imageResult` (`lib/services/media.ts:14-17`) repeats the pattern.

**Attack path.**
1. In Phase 5 a service becomes `result(async()=>{await guard(); …})`, the obvious edit.
2. A member calls it. *Executed* with a rejecting function: the result was `ok: true` with a Promise as data. The action then treats the refusal as success and runs `updateTag` (`expire` in `app/actions/admin.ts:10`).
3. A guard written `guard()` without `await` in that function lets the write continue past the check.
4. Separately, any thrown error's text goes to the browser. *Executed:* `assignSlot` with a numeric `alt` returned `alt.trim is not a function`. With a database driver this becomes table names, constraint names and hosts.

TypeScript does not stop step 1: `T` simply becomes a `Promise`.

**Impact.** Authorisation failures reported as success, possible missed checks, and internal detail shown to users, against `PLAN.md` section 5 "Error handling".

**Fix.** Type it `fn: () => T | Promise<T>` and `await fn()`. Throw a `UserError` class for messages meant for people, and map everything else to the generic sentence with a logged request id. Turn on `@typescript-eslint/no-floating-promises`.

**Sprint:** fix now; it is the base of every Phase 5 service.

### F-09. User text becomes clickable links (Medium)

**What's wrong.** `Copy` converts `[text](/path)` to a link and accepts `//host`. It is used for site copy but also for values other people type.

**Evidence** (`components/editorial.tsx:7`, `components/sign-in.tsx:45`):
```tsx
const l=v.match(/^\[(.+?)\]\((\/[^)]*)\)$/);return l?<Link key={i} href={l[2]}>{l[1]}</Link>:…
<>We&apos;ve sent a sign-in link to <strong><Copy s={email||'[email]'}/></strong>.…</>
```
*Executed:* the pattern captures `//evil.com` from `[Verify](//evil.com)`.

**Attack path.**
1. *Reflected, no account needed:* a link to `/sign-in?sent=1&email=[Open%20your%20sign-in%20link](//evil.com)` shows the genuine page saying "We've sent a sign-in link to" followed by a working link to the attacker's site.
2. *Stored, aimed at the owner:* sign up with the name `[Account problem: review](//evil.com)`. It is a live link in Members and in the profile dialog (`components/admin/people.tsx:15,21`). Assistants' titles reach the owner's dashboard log the same way (`components/admin/dashboard.tsx:78`).

React escapes everything, and the pattern only accepts targets starting with `/`, so this is not script injection.

Two smaller gaps of the same kind: the Markdown link component sends `/\host` to `Link` (line 17), and the default sanitiser schema allows remote images, so page text can carry a tracking pixel.

**Fix.** Render user values as plain text (`{p.name}`, `{email}`). In `Copy` and the Markdown link, accept only `/` followed by neither `/` nor `\`. Remove `img` from the sanitise schema unless it is wanted.

**Sprint:** fix now.

### F-10. Client-chosen upload key, and reorder on any collection (Medium)

**What's wrong and evidence** (`lib/services/admin.ts:13,53`):
```ts
confirmUpload=(key,meta)=>result(()=>{guard();const a:AudioItem={id:key,slug:key,…
reorder=(kind:'audio'|'modules'|'lessons',from,to)=>result(()=>{guard();const rows=store[kind] as …
```
Neither checks its argument at run time. `requestUpload` records nothing, so there is no ticket to match.

**Attack path** (executed as assistant).
1. `confirmUpload('any/key',{title:'t'})` created an audio item with that id. In Phase 5 that key names an R2 object: an assistant could attach another lesson's paid audio to a free audio item, which plays for everyone after the owner publishes it.
2. `reorder('activity', a, b)` returned `ok: true`. The audit log, staff list or messages can be reordered, and each row gains a `sortOrder`. With a table name built from `kind`, this becomes a write to an arbitrary table.

**Impact.** Paid content exposure once real, and tampering with the audit trail.

**Fix.** Store each ticket server-side (id, user, size, type, expiry, used) as `lib/services/media.ts` does, and let `confirmUpload` take only a ticket id. Check `kind` against a fixed list, and limit lessons to one tier and module.

**Sprint:** 5.8 (`confirmUpload`); `reorder` now.

### F-11. The mock upload cap does not protect memory (Medium, demo-only)

**What's wrong.** The 150 MB limit is applied after the whole body is in memory. Requests in progress are not counted, and unfinished uploads count against the cap but are never evicted.

**Evidence** (`lib/services/media.ts:125-133`, shortened):
```ts
try{bytes=await readBody()}…
while(total()+bytes.byteLength>MAX_MOCK_BYTES){
  const old=media().assets.find(x=>x.status==='ready'&&…!usedBy(x.id).length)
  if(!old)return 'processing-failed'
```

**Attack path.**
1. A visitor sets the two owner cookies (F-13) and calls `requestImageUpload` 150 times. Tickets are unlimited.
2. They open 150 PUTs of 15 MB at once, about 2.2 GB of buffers before any cap runs. The process dies and the store is lost. *(Read; not load-tested.)*
3. Or they send ten 15 MB uploads and never finalise. *Executed:* every later upload returned `processing-failed`. Pending uploads expire after 10 minutes, so repeating it blocks the client's demo.
4. Successful uploads are served from the site's origin to anyone with the address: arbitrary image hosting on the client's demo domain. Evicting an unused image also silently removes the owner's history.

**What does hold.** Visitors, members and assistants get 403 before the body is read. Types are limited to four image types, taken from validation and not from the request, with `nosniff`. No stored XSS path was found.

**Fix.** Count reserved bytes at ticket time, limit tickets per user, limit concurrent PUTs, and include pending uploads in eviction. Or disable uploads on the public demo.

**Sprint:** now if the demo stays public; otherwise removed in 5.6.

### F-12. One request breaks sign-up and the owner's admin (Medium)

**What's wrong.** Pending sign-ups are kept in a plain object and looked up with a client string.

**Evidence** (`lib/services/onboarding.ts:43-46`):
```ts
const p:MemberProfile|undefined=store.pending?.[token]
if(!REVIEW||!p)throw Error('That link has expired…')
delete store.pending[token]
if(!store.people.some(x=>x.email===p.email))store.people.push(p)
```

**Attack path** (1 and 2 executed, no account needed; for 3, the function in `people` was confirmed, and the failed page load is inferred):
1. Call `confirmSignUp('constructor')`. The lookup finds `Object` on the prototype, and a *function* is added to `store.people`.
2. Every later sign-up fails with `Cannot read properties of undefined (reading 'toLowerCase')`.
3. The owner's `getWorkspace` now returns a function in `people`, which a Server Action cannot send to the browser, so the owner's admin stops loading. It lasts until a restart.

**Impact.** Anyone can take the demo down during a client review. The line is behind `REVIEW`, but the same lookup style is used with client values elsewhere: `store.access[memberId]` in `grantAccess` (`lib/services/admin.ts:35`, owner-only) and `store.pages[slug]` (`lib/services/pages.ts:6`).

**Fix.** Use `Object.hasOwn` or a `Map`, and require the token format `/^[0-9a-f]{32}$/`.

**Sprint:** fix now.

### F-13. Everyone on the demo shares one set of data (Medium, demo-only)

**What's wrong.** Identity is a cookie any browser can set, and the store is one object for all visitors. The sign-up form tells people that "only the Reset to Sovereignty team can see it" (`components/sign-up.tsx:78`), and the preview guide says nothing done there reaches real people. Neither says other visitors can read it.

**Evidence** (`lib/services/store.ts:72,76`, shortened):
```ts
identity(){if(!REVIEW)return 'visitor';return parseIdentity(ctx()?.cookies['rts-review'])}
secure=()=>staff()&&ctx()?.cookies['rts-mfa']===identity()
```

**Attack path.**
1. The client or a tester types a real name, email, message or photo.
2. A stranger opens the demo URL, picks "Owner" in the switcher, types any 6 digits, and opens Members and Messages. `getWorkspace` returns every profile, sign-up answer, photo and message.
3. They can also sign in *as* that person: member ids are in the same response, and `rts-review=u-…` is accepted.
4. They can edit public pages (`savePage`), including links to other sites, shown to everyone. Because `getPublicPage` is cached with `cacheLife('max')`, this can outlast the store.

**Impact.** Disclosure of personal data the client and her staff type, and defacement of a page carrying her brand. `robots.ts` hides the demo from search engines only.

**Fix.** Put the demo behind HTTP basic auth in `proxy.ts` (all paths, secret in a server variable). Add a visible "demo: do not enter real details" line to the contact and sign-up forms when `REVIEW`. Ask the client now whether real details were entered, and restart the app to clear them.

**Sprint:** now.

### F-14. Unbounded memory growth without signing in (Medium)

**What's wrong and evidence.**
- `startSignUp` stores up to 400 KB of photo for each new email, with no count limit, expiry or rate limit (`lib/services/onboarding.ts:13,32-36`).
- `/api/progress` parses the whole JSON body before any check, and Route Handlers have no size limit (`app/api/progress/route.ts:8`):
```ts
try{body=await request.json()}catch{return new Response(null,{status:400})}
```
- The `saveProgress` *action* has no length limit on the lesson id and does not check that the lesson exists or is owned (`lib/services/member.ts:25`). *Executed:* a 50,000-character id was stored.
- `sendContactMessage` keeps unlimited messages of 5,000 characters.

**Attack path.** A script posts sign-ups with fresh addresses and a 400 KB photo. About 5,000 requests hold 2 GB until the process dies. The sign-up step does not need review mode, only mocks. `/api/progress` with a very large body works in any build.

**Impact.** Denial of service. In Phase 5, junk progress rows for lessons the member does not own.

**Fix.** Reject `/api/progress` when `content-length` is missing or over 2 KB, and check the session before parsing. Move the 100-character check into the service, and require an existing lesson that is a preview or owned. Cap and expire `store.pending`. Rate limits are already planned.

**Sprint:** `/api/progress` and `saveProgress` now; rate limits in 5.3 and 5.10.

### F-15. Staff removal and owner deletion (Medium)

**What's wrong.** Authority comes from the identity value alone. `removeStaff` deletes the person's row but nothing checks that row. `deleteAccount` has no role check, no re-authentication and no last-owner rule.

**Evidence** (`lib/services/store.ts:74`, `lib/services/member.ts:31`):
```ts
export const staff=()=>['owner','assistant'].includes(identity())
deleteAccount=()=>result(()=>{const id=identity();store.access[id]=[];…store.people=store.people.filter(p=>p.id!==id);…
```

**Attack path** (executed).
1. The owner removes the assistant. The assistant's existing session still got `ok: true` from `getWorkspace`, which returns every member's details.
2. The owner's session calls `deleteAccount`. No owner remains. One stolen or unattended session is enough.

**Impact.** With Supabase, the same design means a removed assistant keeps access until their token expires if the role is read from the JWT. Losing the only owner locks the client out. `grantAccess` and `removeAccess` also accept any member or tier id.

**Fix.** In `guard`, read the role from the staff table on each call, or revoke sessions and keep tokens very short. Refuse `deleteAccount` for staff. Ask for a fresh sign-in before deletion.

**Sprint:** 5.2 and 5.4.

### F-16. Server Action arguments are not validated at run time (Medium)

**What's wrong.** Server Actions are public POST endpoints, and TypeScript types do not exist at run time. Apart from the contact form, sign-up and page saves, values are stored as received, with no type or length checks.

**Evidence** (`lib/services/coaching.ts:7`):
```ts
saveCoachingSettings=(input)=>result(()=>{guard();if(input.calLink&&!/^https:\/\/cal\.com\//.test(input.calLink))throw …;store.coaching={...input};…
```

**Attack path.**
1. An assistant calls `saveCoachingSettings({calLink:'',introMd:{x:1}})`. *Executed:* stored.
2. `/coaching` passes `introMd` to `Copy`, which calls `s.split`, and the public page fails for everyone (*read*).
3. `saveAudio`, `saveLesson` and `saveTranscript` accept non-text or very large titles and text in the same way. An array also passes the `calLink` pattern. The coaching price shown to the public is assistant-writable.

In the media service, `alt` is length-limited and `focal` is clamped on the server, and neither reaches HTML unescaped. Non-string `alt` and null `focal` are refused only by accident, through a thrown TypeError (F-08).

**Impact.** A persistent outage of public pages caused by staff input.

**Fix.** Add a schema per action. zod is planned, but do it before writing the queries. Decide whether coaching price and booking link are owner-only, as tier prices are.

**Sprint:** 5.5; media and coaching now.

### F-17. Checkout ignores tier status and ownership (Medium)

**Evidence** (`lib/services/checkout.ts:5`, shortened):
```ts
const t=store.tiers.find(t=>t.id===tierId);if(id==='visitor'||!t?.pricePence)throw …
if(!store.lessons.some(l=>l.tierId===tierId&&l.status==='published'))throw …
```

**Attack path.**
1. The owner archives a tier but leaves its price. A member calls `startCheckout('tier-1')` directly. *Executed* with an archived tier: it returned a checkout address.
2. A member who owns the tier calls it again. Nothing refuses (*read*), so with Stripe they can be charged twice for a non-refundable purchase.
3. The button being disabled is the only other protection, and it is in the browser.

The seed tiers are all `draft` and no action changes a tier's status, so the status has no meaning yet. Granting access from a timer is mock-only and is already marked to be replaced by the webhook.

**Fix.** Define tier status, require `published`, and refuse when an active entitlement exists. Re-check both in the webhook.

**Sprint:** 5.11.

### F-18. Drafts are public (Medium)

**Evidence** (`lib/services/courses.ts:10,12`):
```ts
listModules=(id)=>result(()=>store.modules.filter(m=>m.tierId===id)…)
listLessons=(id)=>result(()=>store.lessons.filter(l=>l.tierId===id)….map(l=>({...l,transcriptMd:undefined})))
```

**Attack path.** An assistant saves a new lesson, forced to `draft`. *Executed:* a visitor's `listLessons('tier-1')` returned its title and status straight away. Archived lessons and modules, draft tiers with prices, and `getLesson` summaries are equally public.

**Impact.** Unreleased content leaks, and an assistant can put text on the public site without the owner: a path around "assistants must never publish". Transcript text itself is protected correctly.

**Fix.** Filter to `published` unless `secure()`. If "Coming soon" rows are wanted, publish a title-only teaser set by the owner.

**Sprint:** 5.2 (RLS) and 5.8; also enforce in the service.

### F-19. Upload tickets are loosely bound (Low)

**Evidence** (`lib/services/media.ts:63-67,79-81`): finalise and assign look up the asset by id only; `createdBy` and `expiresAt` are not compared, and the slot is used only for the width check.

**Attack path.** Two staff members are allowed to edit (flag on). One can PUT to, finalise or assign the other's asset if they learn its id. An asset requested for one slot can be assigned to another (*executed*: About to Contact). Finalise succeeded after the ticket's expiry time had passed (*executed*).

**Impact.** Small today: role is always checked, only `ready` assets can be assigned, and the target slot's minimum width is checked again. Size is bound. Type is bound by comparing the real bytes with the declared type.

**History, reset and delete** were checked for a way to show an asset that was never validated: none was found beyond F-05 and F-06. "Use this one" goes through `assignSlot`, deleted assets are excluded, and `in-use` holds.

**Fix.** Compare `createdBy` with the caller and check expiry in finalise. State in the contract that assets are reusable across slots, or store the slot and enforce it.

**Sprint:** 5.6.

### F-20. Account enumeration (Low)

**Evidence** (`lib/services/onboarding.ts:24`): `throw Error('An account with this email already exists. Sign in instead.')`.

**Attack path.** A visitor submits sign-up with a target's email. The answer reveals whether that person is a member of a wellbeing service. `PLAN.md` section 5 already requires the opposite.

**Fix.** Always show "Check your email", and send existing members a sign-in link instead.

**Sprint:** 5.3.

### F-21. Headers (Low)

**Evidence** (`next.config.mjs:38,48`): `Content-Security-Policy-Report-Only` with no `report-uri` or `report-to`, `script-src … 'unsafe-inline'`, and `remotePatterns` with `pathname: '/**'` on two public photo hosts.

**Attack path.** The policy blocks nothing and reports nowhere, so no one learns from it before it is enforced. Anyone can have `/_next/image` fetch and resize any picture on those two hosts, using the server's CPU and the site's domain.

**What holds:** `X-Frame-Options: DENY`, `nosniff`, a two-year HSTS, `Referrer-Policy: strict-origin-when-cross-origin` and a restrictive Permissions-Policy are all sent. Framing is blocked by `X-Frame-Options` even though the CSP `frame-ancestors` is not enforced.

**Fix.** Enforce `object-src`, `base-uri`, `frame-ancestors` and `form-action` now in a second, enforcing header: they do not need nonces. Limit `remotePatterns` to the `/photo-*` and `/photos/*` paths in use. Remove both hosts in 5.7.

**Sprint:** now for the four directives; the rest in 5.7 and after the backend.

### F-22. Identity and role are one value, and the MFA gate conflicts with D3 (Low)

**Evidence** (`lib/services/store.ts:75-78`, `lib/services/media.ts:19`):
```ts
// TODO(backend): Supabase Auth — require aal2 from the session's assurance level.
export const secure=()=>staff()&&ctx()?.cookies['rts-mfa']===identity()
const allowed=()=>secure()&&canEditImages(identity())
```
`identity()` is used as the user id (`store.access[identity()]`, `createdBy`) *and* as the role (`identity()==='owner'`, `canEditImages(identity())`).

**Attack path / impact.** With real ids, `identity()` becomes a UUID and every role check refuses. That is safe in itself, but the likely quick repair is to return the role, which would make every member share one key in `store.access` and progress. And D3 proposes no second factor, so "require aal2" locks all staff out, with an equally likely quick repair of dropping `secure()` from the guards.

**Fix.** Split it now: `userId()`, `role()`, and one `assurance()` used by `secure()`. Decide D3 before 5.4.

**Sprint:** split now; assurance in 5.4.

### F-23. GET on the mock image route has no mocks-off check (Info)

**Evidence** (`app/api/mock-images/[id]/route.ts:19-25`, `lib/services/media.ts:137-140`): PUT is refused when mocks are off; GET is not checked.

**Attack path.** None found. With mocks off, PUT returns `forbidden`, every `result()` call fails, the store stays empty, and GET can only answer 404. `publicSlotImages()` likewise reads the store without a check. The protection is indirect and would disappear if a Phase 5 service wrote to `store.media`.

**Fix.** Return 404 when `!USE_MOCKS` in both places, and delete the route in 5.6.

**Sprint:** now (one line); removal in 5.6.

## 4. What's done well

Each item was checked, not assumed.

- **Members and visitors are kept out of the admin services.** All exports of `lib/services/admin.ts` were called as both, and all refused; reading confirms `guard()` is the first statement in each. Checks are in the services, not only in the UI. `setStatus`, `removeAudio`, prices, access grants, team, pages and site settings require the owner.
- **Media functions all check role and MFA**, before reading a body, and follow one flag for the UI and the server.
- **Cookies are gated.** `identity()`, `clientIdentity()` and `proxy.ts` ignore `rts-review` when `REVIEW` is false, and `REVIEW` cannot be true with mocks off. With mocks off, `result()` refuses everything: it fails closed. The exceptions are harmless: `mfaEnrolled` reads `rts-enrolled-*` without the check, and it affects display only.
- **A build that passes the guard** has mocks and review compiled out as constants.
- **SVG is refused** by name, type and content, and client-reported width is not used by the server.
- **No script injection found.** Raw HTML is not rendered, link protocols are limited by the sanitiser, JSON-LD escapes `<`, and the theme script is constant. Alt text is rendered by React, and the focal point is clamped numbers.
- **Intent values are safe.** Only `purchase|buy:tier-[123]` is accepted, it only chooses a page, and it triggers no action.
- **Server-side limits exist** on sign-up answers, the contact form and page saves.
- **Paid playback and transcripts** check entitlement and publish state on the server.
- **No secrets** were found in code, public variables, `.env.example` or committed `docs/`. `.env*` is ignored and has no history. The client PDFs are not committed.

## 5. Needs verification

| Suspicion | How to confirm |
|---|---|
| The live demo runs with `NEXT_PUBLIC_REVIEW=1`, and nobody knows whether `DEPLOY_TARGET` is set | Read the app's environment variables in hPanel |
| Real personal data has already been typed into the demo | Ask the client; look at Messages and Members, then restart the app |
| `hostingersite.com` is not on the Public Suffix List. If so, other customers' sites count as same-site: they could set cookies for the demo, and `SameSite=Lax` would not stop their posts to `/api/progress` and `/api/mock-images` (neither checks `Origin`) | Look the domain up at publicsuffix.org |
| `new URL(next, request.url)` in the auth routes uses a proxy or attacker-controlled host | `curl -H 'Host: evil.test' -H 'X-Forwarded-Host: evil.test'` on staging and read `Location` |
| `next start` on Hostinger loads `next.config.mjs`, so the guard also runs at start | Start a staging copy with a deliberately failing combination |
| Memory use of F-06 (large PNG through the optimiser) and F-11 (parallel PUTs) | Load-test a staging copy with a memory limit |
| Edits made on the demo survive a restart in the page cache while the store does not (F-13) | Save a page, restart, and reload it |
| A `%` in the contact email's local part could add mail headers through the `mailto:` link (`lib/contact.ts:9`, `components/admin/messages.tsx:42`) | Submit an address such as `a%0D%0Ab@example.com` and open Reply in the client's mail app |
| A cached or CDN copy of an image survives deletion, because it is sent as `immutable` for a year | On staging, delete an image and request it through the CDN. Decide the rule for images that must be withdrawn |
| Dependencies beyond known advisories | `pnpm audit` covers published advisories only. Next 16.4.6 and sharp 0.35.5 show none today |

## 6. Phase 5 gate

Before any Supabase, R2 or Stripe code is written:

- [ ] F-01, F-03: saves use named fields; assistants cannot write status, approval, preview, tier, category or cover.
- [ ] F-02: decide who approves transcripts (DECISIONS and PLAN disagree), and store draft and approved text separately.
- [ ] F-04: review and mocks are opt-in, the guard fails closed, it checks compiled values at start, and CI builds production.
- [ ] F-07: `safeNext` fixed and tested before a real code exchange lands on those routes.
- [ ] F-08: `result()` awaits, and only intended messages reach the browser.
- [ ] F-22: user id, role and assurance are separate; D3 decided.
- [ ] F-16: a schema at every action and route handler.
- [ ] F-05, F-06: finalise decodes once, re-encodes, enforces a pixel limit, strips EXIF/GPS, and only variants are served. Presigned PUTs are treated as replayable.
- [ ] F-10, F-19: upload tickets stored server-side and bound to user, size, type and expiry, for audio as well as images.
- [x] F-15: role read live or sessions revoked on removal; last-owner rule. (5.3–5.5a; 👤 confirm in DEV.)
- [ ] F-17, F-18: tier status defined; RLS hides drafts; checkout and webhook re-check status and ownership.
- [ ] A permission test for each role against each action, including hostile arguments (extra fields, wrong types, `__proto__`, another user's id). Today's tests cover expected input only.
- [ ] The demo is behind a password, or uploads, sign-up and the contact form are closed on it.

## 7. Independent re-read (PLAN.md Sprint 4.5), 4 December 2026

**Reviewer and scope.** A fresh session that did not write the code, working from commit `619f8a3` (branch `security/sprint-4.5`). Files re-read in full: `lib/services/admin.ts`, `lib/services/media.ts`, `lib/schemas/admin.ts`, `lib/services/fields.ts`, `lib/services/visibility.ts`, `lib/redirect.ts`, `lib/env-guard.mjs`. Followed as needed: `lib/services/store.ts`, `lib/config.ts`, `lib/runtime-target.ts`, `lib/permissions.ts`, `lib/identity.ts`, `proxy.ts`, `next.config.mjs`, `lib/services/courses.ts`, `lib/services/audio.ts`, `.github/workflows/ci.yml`.

**Method.** *Executed* means sent to the real Server Actions in a throwaway vitest file (deleted afterwards), as an assistant or owner, with hand-made arguments. *Read* means confirmed from the code only.

### 7.1 Findings

| ID | Severity | File | Issue | Status |
|---|---|---|---|---|
| R-01 | **High** | `lib/services/admin.ts` (`saveLesson`), `lib/services/courses.ts` (`getLesson`) | An assistant can take a live lesson page offline | **Fixed.** `tests/admin-fields.test.ts` ("R-01") |
| R-02 | Medium | `proxy.ts`, `lib/env-guard.mjs`, `lib/runtime-target.ts` | `DEPLOY_TARGET=local` has no password and is accepted on any host | Open: before any hosted deploy (S8.P1) |
| R-03 | Low | `.github/workflows/ci.yml` | CI builds only `local`; the §6 F-04 item says CI builds production | **Fixed (5.1).** CI step "Build (production, mocks off)". It caught a real failure at once: with nothing published, `generateStaticParams` returned no params and Cache Components refused the build (`components/route-view.tsx`, placeholder param) |
| R-04 | Low | `lib/services/admin.ts` (`saveSiteSettings`) | A save with some keys erases the others | **Fixed** (5.5a): merges in the mock and in the database (`public.merge_site_setting`, 0008); `tests/admin-status.test.ts`, `tests/content-live.test.ts`, pgTAP 0008 |
| R-05 | Info | `lib/services/admin.ts` (`approveTranscript`) | Approval stores the text sent by the client, not the stored draft | **Fixed** with mocks off (5.5a): `public.approve_transcript` approves the stored draft at the version loaded and refuses a changed one; `tests/content-live.test.ts`, pgTAP 0008. The mock still approves the text it is given |
| R-06 | Info | `lib/services/admin.ts` (`grantAccess`) | Accepts any id, including the review identity `visitor` | Covered by F-22 (5.2) |
| R-07 | Info | `lib/services/admin.ts` (`saveModule`, `saveCategory`) | The owner sets `status` through a save, against the D3 rule "never set publish state in a save" | **Closed** (5.5a, D42): status removed from both saves; owner-only `setStatus` / `setTierStatus` |

**R-01. An assistant can take a live lesson page offline (High). Executed.**
- *Cause.* A new lesson's slug is its id (`saveLesson`), lesson slugs were not unique within a tier, and `getLesson` returned the first lesson with that tier and slug, visible or not.
- *Attack path.* As an assistant: `saveLesson({id:'trial-lesson',tierId:'tier-1',moduleId:'m1',title:'x',summary:''})` creates a draft whose slug equals the live lesson `l1`. Then `reorder('lessons','trial-lesson','l1')` puts it first. A visitor's `getLesson('tier-1','trial-lesson')` then returned `null`, so the live (and paid-for) lesson page answered "not found" for everyone, owners included. This is unpublishing without `setStatus`, the same class as F-01.
- *Fix.* `saveLesson` refuses a slug already used by another lesson in the target tier, for new lessons and for moves between tiers, for every role. `getLesson` looks up only a visible lesson, so a clash that reaches the data by another route still can't hide a live one.
- *Regression tests.* Three tests in `tests/admin-fields.test.ts` ("R-01 lesson slugs are unique within a tier"). All three failed before the fix, on their own assertions, and pass after it. The executed attack was re-run after the fix and the live lesson stayed visible.
- *For 5.2.* Add `unique (tier_id, slug)` on `lessons` so the database enforces it too.

**R-02. `local` is unrestricted wherever it runs (Medium). Read.**
- `proxy.ts` asks for the preview password only when the running `DEPLOY_TARGET` is `preview`. `mocksOn()` and `reviewOn()` accept `local` or `preview` at both build time and run time. The start-time guard (`next.config.mjs`) accepts `local` with no other condition.
- *Attack path.* A host started with `DEPLOY_TARGET=local` serves review mode publicly with no password. That covers a `preview` build run with `local`, or a `local` build. Anyone picks "Owner", types any 6 digits, and reads every sign-up answer and contact message (F-13 again). The developer's own `.env.local` holds exactly `DEPLOY_TARGET=local`, `NEXT_PUBLIC_REVIEW=1` and `NEXT_PUBLIC_USE_MOCKS=true`, so pasting it into a host's environment panel is the realistic way in.
- *Not High,* because it needs a wrong but valid value set on a host, where F-04 failed open on a missing one.
- *Fix options.* Allow `local` only under `next dev`. Or ask for the preview password on both demo targets whenever it is set, and make the hosted build refuse `local`. The Host header can't be used to tell "local" apart, because the client controls it.

**R-03. CI never builds production (Low). Read.** `ci.yml` builds with `DEPLOY_TARGET=local` and mocks on. A production build (mocks and review unset) is never compiled or tested in CI, so code that only breaks with mocks off is first seen on the host. Add a second build step with `DEPLOY_TARGET=production` in 5.1.

**R-04. `saveSiteSettings` replaces the whole object (Low). Executed.** Saving `{'Contact email':…}` after `{'Contact email':…,'Social links':…}` left only the email. This is owner-only data loss, not an escalation. Merge, or require every key, when settings are persisted (5.5).

**R-05. Approval takes the client's text (Info). Executed.** `approveTranscript(id, md)` stores `md`, not the draft saved by `saveTranscript`. On unpublished items an assistant can already save any draft and approve it (DQ2), so this adds no power today. The real implementation should approve a stored draft by version, as its TODO says, so the text the owner reviewed is the text that goes live.

**R-06. `grantAccess` accepts the review identity `visitor` (Info). Read.** `store.access` is keyed by identity, so the owner granting to `visitor` opens the tier to every anonymous visitor. This is mock-only and owner-only, and it ends with real user ids and a foreign key (F-22, 5.2).

**R-07. Status inside saves (Info). Read.** `saveModule` and `saveCategory` let the owner, and only the owner, set `status` in a save. That is safe today but contradicts the D3 rule. Either move it to an owner-only status action or record the exception in `docs/DECISIONS.md`.

### 7.2 Rules that held

- **Field lists (F-01, F-03).** `checkFields` runs before `valid` on every save, the schemas are strict, and only named fields are written. Unknown, owner-only and live-placement fields were refused for assistants.
- **Transcripts (F-02).** Live transcripts are owner-only (`guardTranscript`, flag off). Draft and approved text are separate, and `publicTranscript` strips the draft.
- **Visibility (F-18).** Lessons need lesson, module and tier to be published, with the archived-tier owner exception.
- **Redirects (F-07).** `safeNext` was fuzzed with 21 payloads, including `/a/..//evil.com`, `%2e%2e`, encoded and Unicode slashes, `/.//`, backslashes and control characters. None left the site's origin.
- **Build guard (F-04).** It fails closed on a missing, misspelt or case-changed target. Production refuses review mode and mocks. `RTS_BUILD_TARGET`, `REVIEW` and `USE_MOCKS` are fixed at build time, and the running target is checked again.
- **Preview password (F-13).** It is checked on every path, compared in constant time on hashes, and returns 503 when a credential is missing.
- **Images.** Every action checks role and secure session before parsing. Keyed stores have no prototype, slot keys are looked up in a `Map`, the ticket is spent before the body is read (F-05), and only finalised, hash-matched bytes are served.

### 7.3 Gate result

PLAN.md Sprint 4.5 acceptance: findings are written down with attack paths, and **every High finding (R-01) is fixed and has a regression test.** The gate is **passed** for starting Phase 5. Most of the items still open in section 6 are scheduled inside Phase 5 itself (5.1, 5.2, 5.4, 5.5, 5.6, 5.11), and each phase must close its own before it is marked done.

## 8. Review of Sprints 5.8, 5.9a and 5.10 (and the generated-types chore), 7 December 2026

**Reviewer and scope.** A fresh session that did not write the code. It reviewed the uncommitted work on `main` after `ea18590`: the generated row types in `lib/backend/*`, then 5.8 (R2 upload), 5.9a (manual transcripts) and 5.10 (signed playback and progress), checked against PLAN.md §3 and §5 and DECISIONS D24–D46. It read in full: migrations 0010–0012 with their rollbacks and pgTAP files, `lib/sigv4.ts`, `lib/r2.ts`, `lib/backend/{uploads,playback,content,catalog}.ts`, `lib/services/{admin,audio,member}.ts`, `lib/transcript.ts`, `lib/upload-client.ts`, `app/api/progress/route.ts` and the changes to existing tests. It skimmed the UI changes in `components/`. The SQL has **not** been run yet (👤 DEV). The pgTAP results below are as written, not as executed.

**Method.** *Read* means confirmed from the code. *Tested* means a vitest or pgTAP regression now covers it. For the vitest regressions, each fix was undone on purpose: the new test failed on its own assertion, then passed with the fix restored (§8.4).

### 8.1 Findings

| ID | Severity | Task | File | Issue | Status |
|---|---|---|---|---|---|
| S-01 | **Medium** | 5.8 | `supabase/migrations/0010_audio_uploads.sql`, `lib/backend/content.ts` | Staff can point a content row at another item's object, and the app's clean-up then deletes that object | **Fixed.** `trg_20_r2_key` and unique `r2_key`; pgTAP 0010 (+7) |
| S-02 | **Medium** | 5.8 | `lib/r2.ts`, `lib/backend/uploads.ts` | The verified bytes can be swapped before the copy, and the stored Content-Type is whatever the browser sent | **Fixed.** `tests/r2-copy.test.ts`, `tests/upload-tickets.test.ts` ("S-02") |
| S-03 | Low | 5.8 | `0010` (`upload_tickets` insert policy) | A ticket inserted directly through the Data API sets its own `created_at`, `used_at` and key pair | Open |
| S-04 | Low | 5.8 | `lib/services/admin.ts` (`requestUpload`) | No rate limit on issuing upload tickets (§5 "Presign endpoints") | Open |
| S-05 | Low | 5.10 | `lib/backend/playback.ts` | Permission came from one RPC, then the key from a separate service-role read | **Fixed** (owner's instruction): `public.playback_key()`; `tests/playback-progress-live.test.ts`, pgTAP 0012 (+3) |
| S-06 | **Medium** (integrity) | 5.10 | `lib/backend/catalog.ts` | Every progress save that wasn't the last one cleared `completed_at`, so replaying a finished lesson un-finished it | **Fixed.** `tests/playback-progress-live.test.ts` ("S-06") |
| S-07 | **Medium** (decision) | 5.9a | `lib/backend/content.ts`, `lib/services/admin.ts`, `tests/public-reads.test.ts` | Replacing a live lesson's file deleted its public approved transcript, against D24, and the F-02 test was rewritten to match | **Fixed** per the owner's decision (D47). Tests: `tests/lesson-upload-live.test.ts`, `tests/transcripts.test.ts` ("D47"), F-02 test restored, pgTAP 0011 (+2) |
| S-08 | **Medium** (assurance) | 5.9a | `supabase/tests/0011_manual_transcripts.test.sql` | A missing `)` made the file a syntax error, so none of its 19 assertions (owner-only discard included) could ever have run | **Fixed** |
| S-09 | Low | 5.10 | `lib/services/audio.ts` (`getPlaybackUrl`) | With no client address, the playback limit falls back to one shared `anonymous` key, which D36 rules out | Open |
| S-10 | Low | 5.8 | `lib/env.ts` | `BACKEND_SPRINT` 5.8 also makes `R2_BUCKET_IMAGES` required, but 5.6 (images) is still mock-only | Open |
| S-11 | Info | 5.9a | `lib/transcript.ts:1` | The header comment has a mis-encoded dash (`�?"`) | Open |
| S-12 | Info | 5.8, 5.9a | `components/admin/audio.tsx`, `lib/services/admin.ts` | Mock-only leftovers: the demo still says "Creating transcript…", and the mock `regenerateTranscript` still passes through `processing` (5.9b) | Open |
| S-13 | Info | 5.8 | R2 dashboard (👤) | Upload needs CORS on the audio bucket (PUT with `content-length` from the site's origin, GET for playback) and a lifecycle rule deleting `uploads/` after one day. Neither is in code | 👤 before testing 5.8 in DEV |

**S-01. One object, one row (Medium). Read; tested in pgTAP.**
- *Cause.* `authenticated` has INSERT and UPDATE on every column of `lessons` and `audio_tracks` (0004). `guard_content` protects `r2_key` only on **live** rows. 5.8 added clean-up that deletes R2 objects by the key stored on a row: `removeAudio` deletes the row's object, and `saveLesson` with a new file deletes the "previous" object.
- *Attack path (assistant alone).* An assistant reads a live paid lesson's `r2_key` through `admin_lessons()` (staff may). Through the Data API with their own session, they set a **draft** lesson's `r2_key` to that key; the guard allows it because the row is not live. They then upload any file to the draft lesson in Admin → Courses. `saveLesson` reads `previous` = the live lesson's key and deletes it after the write. The paid lesson's audio is gone, though only the owner may change live audio. A variant: a draft audio row pointing at the key, deleted later by the owner, does the same.
- *Fix.* 0010 adds unique partial indexes on `r2_key` in both tables. The trigger `trg_20_r2_key` (insert, or update of `r2_key`) lets an API role set a key only when the caller claimed the matching ticket themselves and no other row uses it. The check is the security-definer `private.r2_key_attachable`. The service role and the database owner are exempt, as in `guard_content`. The upload flow already satisfies the rule, so the app is unchanged.
- *Tests.* pgTAP 0010 adds 7 cases: pointing a draft lesson at a live lesson's key is refused; a key no ticket issued is refused; an unclaimed ticket is refused; one's own claimed ticket is allowed; a key already in use is refused; someone else's claimed ticket is refused; and the indexes exist.

**S-02. Copy what was checked, with the type that was sniffed (Medium). Read; tested.**
- *Cause.* The presigned PUT can be replayed until it expires (15 minutes). `verifyUpload` HEADs and sniffs `uploads/<id>`, then copies it to `audio/<id>` in a separate request. `Content-Type` is not signed, so the object keeps whatever type the browser sent.
- *Attack path (staff).* Upload a valid MP3 of N bytes. While the server is checking it, PUT N bytes of anything else (HTML, for example) to the same URL. `content-length` only fixes the size. The copy then takes the new bytes, and the object can carry `Content-Type: text/html`. Playback URLs are served by R2's own host, not the site's, so this is not script on the site. But it breaks the "only sniffed audio is stored" rule. This is the same class as F-05.
- *Fix.* `headObject` returns the ETag. `copyObject` now requires it and sends `x-amz-copy-source-if-match`, so a swap makes R2 answer 412 and the staging object is deleted. It also sends `x-amz-metadata-directive: REPLACE` with the sniffed `content-type`. All of these headers are signed.
- *Needs verification (👤 DEV).* Cloudflare lists both copy headers as supported. The first real upload in DEV confirms it. A 4xx on "confirm" would point here.

**S-03. Tickets made by hand (Low). Read.** The insert policy checks only `created_by` and the staff role. A staff member calling the Data API directly can set `created_at` far in the future, which makes the six-hour cap meaningless. They can also pre-set `used_at` and pick the key pair; the 0010 pgTAP file itself inserts a past `created_at`. There is little impact once S-01 is fixed. Only `createTicket` mints a presigned URL, at insert time, valid 15 minutes. A hand-made ticket can't attach a key already used by another row. *Fix later:* insert through a security-definer `create_upload_ticket(name, mime, size)`, or a BEFORE INSERT trigger that sets `created_at = now()`, `used_at = null`, and keys derived from `id`.

**S-04. Ticket issuing is unlimited (Low). Read.** `requestUpload` is staff-only, but every call inserts a row and signs a URL. PLAN.md §5 lists presign endpoints under rate limiting. Add a `limit('upload', [staffId])` when 5.6 adds the image presign limit.

**S-05. Permission and key in one call (Low). Read; tested.** Before the fix, `getPlaybackUrl` asked `playback_allowed()` as the caller, then read `r2_key` with the service role. That put RLS-bypassing credentials on every visitor's playback request, and the two calls could disagree. Nothing was exploitable, because the gate ran first. But D37 keeps the service role for work no signed-in person does. *Fix:* 0012's `public.playback_key(kind, item)` (security definer, `search_path = ''`) returns `(allowed, object_key)` in one call as the caller. The key is null unless allowed. `playback_allowed` is dropped, and `lib/backend/playback.ts` no longer imports the service client. Returning the key to a caller who may play the item adds nothing, because the presigned URL path contains the same key. Recorded in D47 (amends D35's last sentence).

**S-06. Replays un-finished lessons (Medium, integrity). Read; tested.** `saveLessonProgress` and `saveAudioProgress` upserted `completed_at: null` on every position save. A member who finished a lesson and played it again lost the completion: My library's counts dropped, and "continue listening" offered it again. The mock never clears a completion. *Fix:* `completed_at` is sent only when the listen ends; the upsert updates only the columns it sends.

**S-07. D24 and the replaced file (Medium, decision). Read; tested.** 5.9a cleared `transcript_md` when a lesson's file was replaced. That took a live lesson's public transcript down at once, left a published lesson without one, and rewrote the F-02 test in `tests/public-reads.test.ts` to expect it. D24 says the old approved text stays until a new one is approved. PLAN.md 5.9a only says that discarding a draft must not re-approve old text for new audio. The owner chose D24 (D47). *Fix:* a replaced file keeps `transcript_md` and the draft, and clears only `transcript_approved_at`/`_by`. The status becomes `draft` if a draft exists, else `none`. `discard_transcript` (0011) returns to `approved` only when approved text **and** its stamp exist. 0011 stamps legacy approved text once, and the seed stamps its own rows, so "text without a stamp" means only "replaced since approval". The mock mirrors this with `transcriptReplaced`, which `publicTranscript` strips.

**S-08. The 0011 pgTAP file could not run (Medium, assurance). Read.** `'with no approved text the item goes back to none';` closed the line without closing `is(`. The worklog reported 19 passing pgTAP assertions, but this file had never been run. That is expected, since there was no DEV project, but it means no owner-only discard check had ever executed.

**S-09. A shared bucket for callers with no address (Low). Read.** `getPlaybackUrl` limits by member id, else client address, else the literal `'anonymous'`. D36 removed exactly that shared "unknown" count, because one caller can use it up for everyone else without an address. In production, the address comes from `TRUSTED_PROXY_HOPS`, so this matters only if the proxy setup is wrong. Fix: with no address and no session, skip the limit (as D36 does for sign-up) or refuse.

**S-10. Images bucket required early (Low). Read.** D31 makes a variable required once `BACKEND_SPRINT` reaches its sprint. Raising it to 5.8 also crosses 5.6, so production must set `R2_BUCKET_IMAGES` before any image code uses it. Harmless, but the owner should know when setting up the host.

### 8.2 Plan and decision deviations (beyond S-07)

- **`/api/audio/url` → Server Action.** PLAN.md 5.10 names a route. The existing `app/actions/audio.ts` → `getPlaybackUrl` seam is kept, with the same check, limit and expiry. A second public path would duplicate the gate. Accepted; recorded in D47.
- **No `transcripts` version table.** PLAN.md 5.9a asks for one. The existing columns (`transcript_md`, `transcript_draft_md`, stamps, `updated_at` as the version) and `approve_transcript` (0008) already give draft/approved separation and approval by version. A table would add a second approval path. Accepted; recorded in D47. History of past approved texts is not kept; add it if she asks.
- **`.docx` left out.** Allowed by PLAN.md 5.9a.
- **Playback URL 300 s.** "About 5 minutes", as PLAN.md 5.10 says. It supersedes the roadmap's 10/30 minutes.

### 8.3 Rules that held

- **SigV4.** `lib/sigv4.ts` reproduces both published AWS vectors: the S3 query-string presign example (`aeeed9bb…f604d404`) and the AWS4 test-suite `get-vanilla` Authorization line (`5fa00fa3…763fbf31`). Both signature values match the published ones. The secret is never in a URL or an error. Signed requests use `redirect: 'manual'`. A missing variable is named, never printed.
- **Ticket window.** The URL lives 15 minutes; S3 and R2 check expiry when a request starts, so a long upload that began in time finishes. The ticket lives 6 hours, capped by a check constraint. `content-length` is signed into the PUT, and the HEAD check is still the source of truth.
- **Claim.** One atomic UPDATE in a security-definer function with `search_path = ''` and a staff check first. Never-issued, someone else's, expired and used tickets all get the same `RT410` refusal. There is no UPDATE or DELETE grant on tickets.
- **Clean-up on every failure path.** A failed HEAD, size check, sniff, probe or copy deletes the staging object. A refused category or insert (`addAudioFromUpload`) and a refused lesson write (`saveLesson`) delete the new final object. The previous object is deleted only after the row points at the new one. A failed final staging delete is left to the lifecycle rule (S-13).
- **Category picker.** The chosen id is checked to exist with the uploader's own client, and the insert still needs `write_content` through RLS. A refused category removes the verified object.
- **Security-definer functions.** `claim_upload_ticket`, `discard_transcript`, `can_play_audio`, `playback_key` and `r2_key_attachable` all set `search_path = ''`, check the role first where one applies, and revoke `execute` from `public` (and `anon` where it isn't needed). `guard_r2_key` is security invoker on purpose, like `guard_content`.
- **Discard is owner-only** in three places: the service (`guard(true)`), the SQL (`private.is_owner()`) and the action table (`tests/admin-guards.test.ts`). An assistant is refused even on unpublished items.
- **UTF-8.** `TextDecoder('utf-8', {fatal: true})` refuses invalid bytes and never substitutes U+FFFD. Pasted text with an unpaired surrogate or a NUL is refused. Size caps are 1 MB and 200,000 characters. The file is read on the server, not trusted from the browser.
- **Transcript rendering.** Public text still goes through `Article` → `react-markdown` + `rehype-sanitize`. Raw HTML is never rendered.
- **Progress** is written with the member's own client (D37). RLS re-checks `can_play_lesson` / `can_play_audio` on insert and update. `/api/progress` accepts exactly one of `lessonId` or `audioId` and keeps its 1 KB cap and session-first order.
- **D37.** After S-05, nothing in 5.8–5.10 uses the service role.
- **Generated types.** A type-only change: no query, filter or write changed. `settings.ts`'s `object()` keeps the old "not an object → empty" behaviour.

### 8.4 Changes to test files

**Existing test files (in HEAD) changed by 5.8–5.10:**

| File | Task | Change | Justified? |
|---|---|---|---|
| `tests/env.test.ts` | 5.8 | **ADDED**: the six R2 names join the required list, and their made-up values join the complete-environment call. Nothing removed or loosened | Yes. D31, `BACKEND_SPRINT` 5.8 |
| `tests/health.test.ts` | 5.8 | **ADDED**: six R2 stubs before the 200 check | Yes. Same contract |
| `tests/admin-guards.test.ts` | 5.9a | **ADDED**: `readTranscriptFile: 'staff'` and `discardTranscript: 'owner'` in the existing role-map line. No classification changed | Yes. F-22: the table must cover every action |
| `tests/content-live.test.ts` | 5.9a | **MODIFIED** fixture: the `admin_lessons` row gains `r2_key` | Yes. Publishing now also needs the audio file (PLAN.md 5.9a publish blockers) |
| `tests/public-reads.test.ts` | 5.9a | **MODIFIED**: (a) `processing` → `none` on two lines; (b) the D24 assertion was inverted (text gone after replacement) and the test renamed | (a) yes, PLAN.md 5.9a "never Processing". (b) **no**: it removed a decision's test without a decision. **Reverted in this review** (S-07). Net change from HEAD is now (a) only |

**New test files from the batch, changed in this review:** `tests/upload-tickets.test.ts` (the mock HEAD returns an ETag, the mock copy records what it was bound to, plus one new S-02 test); `tests/transcripts.test.ts` (the upload test now expects D24's kept text and draft, plus one new D47 test); pgTAP 0010 (+7), 0011 (syntax fix, an approval stamp on the audio fixture, +2), 0012 (`playback_allowed` → `playback_key`, +3). **New in this review:** `tests/r2-copy.test.ts`, `tests/playback-progress-live.test.ts`, `tests/lesson-upload-live.test.ts`.

**Break checks.** For each vitest regression, the pre-review source files were put back, the regression tests were run, and the fixed files were restored (then re-run: 87/87 pass). S-02 (`lib/r2.ts`, `lib/backend/uploads.ts`): 3 failed. S-05 (`lib/backend/playback.ts`, `lib/services/audio.ts`): 2 failed. S-06 (`lib/backend/catalog.ts`): 2 failed. S-07 (`lib/backend/content.ts`, `lib/services/{admin,visibility}.ts`): 4 failed. Each failed on its own assertion. The pgTAP additions can only be checked in DEV.

### 8.5 Result

Every Medium finding (S-01, S-02, S-06, S-07, S-08) is fixed with a regression test. S-05 is fixed as instructed. There are no High findings. S-03, S-04, S-09 and S-10 (Low) and S-11 to S-13 (Info) are open and recorded here. The gate for committing is DEV: 0010 → 0011 → 0012, each followed by its pgTAP file, must pass.
