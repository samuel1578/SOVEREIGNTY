# Admin flow: lessons, courses and images

**Written:** 30 November 2026 (PLAN.md Sprint 4.3). It describes the code as it is today and is the input for the B5 tutorial (Sprint 5.14).

The mocked steps are not fixed on purpose, apart from the security fixes of 30 November (module status, live transcripts, who may change what). Phase 5 replaces these steps, and the dead-ends below are "must not repeat" checks in Sprints 5.8 and 5.9a.

**Labels.** *Works*: behaves as it will at launch, apart from where it is stored. *Mocked*: looks real, but something behind it is missing. *Broken*: the person cannot finish the task.

## Before every step

- **Navigation (D52, 14 Dec 2026).** Staff always land in `/admin`; member pages send them back there. The admin areas are listed once (`components/admin/nav.tsx`): the sidebar from 1024 px, and below that the header hamburger. The dashboard ends with a card for every area the person can use.

- **Who gets in.** Staff only, after the security code screen (`components/admin/shared.tsx`, `Security`). *Mocked:* the role comes from the `rts-review` cookie and any 6 digits pass (`lib/services/store.ts`, `lib/services/auth.ts`).
- **Who can do what.** The owner can do everything. An assistant can edit content and approve transcripts of drafts, but cannot publish, change free previews, prices or images, or touch the transcript of live content. Every service checks this again on the server (`guard` in `lib/services/store.ts`). *Works.*
- **Where it is stored.** Everything lives in server memory (see step 7). *Mocked.*

## Lessons and courses

### 1. Courses: choose a tier and add a module

- **Screen:** `/admin/courses/[tier]`, `CourseAdmin` in `components/admin/courses.tsx`.
- **What the person does:** picks a tier tab, presses "Add module", fills in Title, Description and Order, then presses "Save draft". Modules and lessons can be dragged into order.
- **What happens:** `saveModule` (`lib/services/admin.ts`) adds the module with status `draft`.
- **Mocked or broken:** *Mocked.* A new module is a draft. The owner publishes it with "Publish module"; until then it and its lessons stay off the site (`lib/services/visibility.ts`). A module still can't be renamed. Dragging is the only way to reorder, so there is no keyboard route.

### 2. Add or edit a lesson

- **Screen:** the "Add lesson" dialog under a module, or the dialog that opens from a lesson's title (`components/admin/courses.tsx`).
- **What the person does:** fills in Title and Summary, chooses an MP3 or M4A, ticks "Let visitors hear this lesson for free" if wanted, then presses "Save draft".
- **What happens:**
  1. `validateUpload` (`lib/upload.ts`) checks type and size in the browser and again on the server. *Works.*
  2. `requestUpload` (`lib/services/admin.ts`) answers with an empty upload address.
  3. The browser reads the length from the local file (`fileDuration` in `components/admin/audio.tsx`). *Works.*
  4. `saveLesson` stores the text, the length and the transcript status. Saving never changes the publish status. *Works.*
- **Mocked or broken:** *Mocked.* **The audio file is never uploaded or kept**, and the key from `requestUpload` only marks that a file was chosen: it is not matched to an upload (Sprint 5.8). There is no progress bar here. Free audio shows one (`Upload` in `components/admin/audio.tsx`), but its percentages are a timer. A lesson can be saved with no audio at all.

### 3. Transcript status after saving

- **What the person does:** nothing. They expect a transcript to appear.
- **What happens** (`submit` in `components/admin/courses.tsx`):
  - Saved **with** a file: status becomes `processing`.
  - Saved **without** a file: a new lesson gets `none`. An existing lesson keeps its status.
- **Mocked or broken:** *Broken.*
  - `processing` never ends. No transcription exists to move it on.
  - `none` hides the lesson from Transcripts (`Transcripts` in `components/admin/audio.tsx` filters it out), so nobody can write or approve a transcript for it. The lesson's "Transcript" link opens the not-found screen.

### 4. Transcripts: review and approve

- **Screen:** `/admin/transcripts` and `/admin/transcripts/[id]` (`Transcripts` and `Review` in `components/admin/audio.tsx`).
- **What the person does:** opens an item, listens, corrects the text (saved when they leave the box), then presses "Approve and publish transcript".
- **What happens:** `saveTranscript` stores the text as a draft, and `approveTranscript` marks it approved (both in `lib/services/admin.ts`). Owner and assistant can both do this on drafts; on live content only the owner can. *Works* for text typed by hand.
- **Mocked or broken:** *Mocked, confusing.*
  - The box starts empty, because no draft text is ever generated. The page says transcripts are created automatically.
  - "Regenerate" sets `processing`, then `draft` after 1.2 seconds, still with no text (`regenerateTranscript`). The screen does not refresh itself when that happens.
  - Approving an empty box fails with the message "Ready to review".
  - Editing or regenerating keeps the approved text on the site until a new one is approved. There is no way to discard a draft yet (planned, Sprint 5.9a).

### 5. Publish

- **Screen:** the lesson dialog, as a Status list and a "Publish" button, owner only (`components/admin/courses.tsx`). An assistant sees the status as read-only text.
- **What the person does:** presses "Publish" and confirms, or picks "Published" and presses "Save draft".
- **What happens:** `setStatus` (`lib/services/admin.ts`) checks for the owner, a title and an approved transcript. *Works* as a rule.
- **Mocked or broken:** *Broken path.*
  - A lesson left at `none` in step 3 **can never be published**.
  - Audio is not checked, although the message says a lesson needs it. A lesson with no file can be published once its transcript is approved.
  - A free audio that cannot be published shows the same "A lesson needs…" message.
  - When a published lesson's file is replaced it stays published, and the old approved transcript stays on the site until a new one is approved.

### 6. Play

- **Screen:** the player on the transcript and free audio screens, and the public player (`source` in `components/catalog.tsx`).
- **What the person does:** presses play to check what they uploaded.
- **What happens:** `getPlaybackUrl` (`lib/services/audio.ts`) checks access. *Works.*
- **Mocked or broken:** *Mocked.* It always answers `/media/sample-audio.mp3`, so every lesson and audio plays the same sample. The length shown comes from the chosen file until the sample loads.

### 7. What is kept

- **What happens:** every change is written to the in-memory store (`createStore` in `lib/services/store.ts`), shared by everyone using that server process. Public pages refresh through cache tags after a save (`app/actions/admin.ts`).
- **Mocked or broken:** *Mocked.* A restart or a deploy empties it. If Hostinger runs more than one process, each has its own copy. Whether it does is **unknown**: check the app's process settings in hPanel.

## Course publishing controls

| Control | Screen | Who | State |
|---|---|---|---|
| Publish module / Unpublish module | `/admin/courses/[tier]`, under each module's title (`components/admin/courses.tsx`) | Owner | **Built.** Asks for confirmation, then `saveModule` changes the status. While a module isn't published, it and its lessons are off the site. There is no "Archive module" button. |
| Publish / Unpublish / Archive lesson | Lesson dialog (Status list and "Publish") | Owner | **Built.** See step 5. |
| Publish tier / Unpublish tier / Archive tier | Admin → Courses | Owner | **Planned, Sprint 5.5.** Nothing in the admin changes a tier's status today. |
| Discard draft | Transcript screen | Owner | **Planned, Sprint 5.9a.** Today a pending draft can only be approved. |

A lesson shows on the public site only when the lesson, its module and its tier are all published (`lib/services/visibility.ts`). On the demo, every module has one published sample lesson (DQ1, D28); the other "Coming soon" samples are drafts and stay hidden.

## Images

Added in Sprint 4.2. Screens: `components/admin/images.tsx`. Service: `lib/services/media.ts`. Slots: `slotDefs` in `lib/home-media.ts`.

**Who.** The owner only. An assistant does not see the menu entry, gets the "team only" message at the address, and is refused by the service. One flag changes both: `ASSISTANT_CAN_EDIT_IMAGES` in `lib/config.ts`.

| Step | Screen | What the person does | What is mocked |
|---|---|---|---|
| 1 | `/admin/images` | Picks a part of the site. Each card shows thumbnails and how many images use the default. | Slot values are in server memory. |
| 2 | `/admin/images/[section]` | Sees every image in that part: where it shows, shape, minimum width, and "Default" when nothing was uploaded. | Nothing else. |
| 3 | "Replace" | Drops or chooses a file. Type, size (15 MB) and real pixel width are checked straight away. | Nothing. |
| 4 | Same dialog | Sets the focal point, checks the preview, writes the alt text (optional on a decorative image). | Nothing. |
| 5 | "Replace image" | Waits for the upload, then processing. | The file goes to `app/api/mock-images/[id]`, which keeps it in memory in place of R2. The server reads the real type and width from the bytes, but makes no smaller versions and does not strip photo location data. |
| 6 | Success | The public site shows the new image. | The change reaches pages through the `slot:` cache tags, as it will at launch. After a restart the files are gone. |
| 7 | "History" | Puts an earlier image back with "Use this one". | History is in server memory. |
| 8 | "Reset to default" | Goes back to the default image. The uploaded one stays in History. | Nothing else. |

**Failures.** Every error code has a plain message (`imageErrorMessage` in `lib/image-upload.ts`). "Try again" keeps the file, alt text and focal point. To see the failures, add `?mockUpload=stopped` or `?mockUpload=processing-failed` to a section's address. "Try again" removes the switch, so the next attempt succeeds.

**Not in the Images area.** Film posters (D2 is undecided), the default sharing image, audio covers, logos, the menu emblem, profile photos and videos. Deleting an uploaded image exists in the service (`deleteAsset`, refused while the image is in use) but has no button yet.
