import {z} from 'zod'
// SECURITY-REVIEW.md F-01 — the arguments of every admin Server Action. TypeScript types don't exist at run
// time, so the services parse with these. Objects are strict: an unknown field is refused, never ignored.
const id=z.string().regex(/^[A-Za-z0-9-]{1,64}$/)
const title=z.string().trim().min(1).max(300)
const text=(max:number)=>z.string().max(max)
const status=z.enum(['draft','published','archived'])
const order=z.number().finite().min(-1e6).max(1e6)
const seconds=z.number().finite().min(0).max(86_400)
const upload=z.strictObject({name:text(255),type:text(100),size:z.number().min(0)})

/** The object each save accepts. What each role may write in it is in lib/services/fields.ts. */
export const saveInput={
  // D54 — a new file arrives as `uploadKey` (from requestUpload) or is picked from the library as `audioFileId`; one or
  // the other, never both. `audioFileId: null` takes the file off a draft.
  saveAudio:z.strictObject({title:title.optional(),description:text(5000).optional(),categoryId:id.optional(),coverAlt:text(250).optional(),uploadKey:z.uuid().optional(),audioFileId:id.nullable().optional(),durationSeconds:seconds.optional()}),
  // Status, transcript and slug are never part of a save.
  saveLesson:z.strictObject({id,tierId:id,moduleId:id,title,summary:text(5000),sortOrder:order.optional(),isPreview:z.boolean().optional(),uploadKey:z.uuid().optional(),audioFileId:id.nullable().optional(),durationSeconds:seconds.optional()}),
  // D3, R-07 — no status: the owner changes it with setStatus / setTierStatus.
  saveModule:z.strictObject({id,tierId:id,title,description:text(5000).optional(),sortOrder:order}),
  saveCategory:z.strictObject({id,title,slug:z.string().regex(/^[a-z0-9-]{1,64}$/),description:text(5000),sortOrder:order}),
  setTierPrice:z.strictObject({name:title.optional(),tagline:text(1000).optional(),descriptionMd:text(20_000).optional()}),
  saveSiteSettings:z.strictObject({'Contact email':text(254).optional(),'Social links':text(5000).optional(),'Default SEO title':text(300).optional(),'Default SEO description':text(1000).optional()}),
  saveCoachingSettings:z.strictObject({calLink:text(500),introMd:text(20_000),sessionLength:text(200),pricePence:z.number().int().min(0).nullable().optional(),location:text(500),cancellationPolicy:text(5000)}),
}
export type SaveName=keyof typeof saveInput
export type AudioInput=z.input<typeof saveInput.saveAudio>
export type LessonInput=z.input<typeof saveInput.saveLesson>
export type ModuleInput=z.input<typeof saveInput.saveModule>
export type CategoryInput=z.input<typeof saveInput.saveCategory>
export type TierInput=z.input<typeof saveInput.setTierPrice>
export type CoachingInput=z.input<typeof saveInput.saveCoachingSettings>

const focal=z.strictObject({x:z.number(),y:z.number()})
/** Argument lists, by action name. */
export const adminArgs={
  requestUpload:z.tuple([upload]),
  confirmUpload:z.tuple([z.uuid(),z.strictObject({title,categoryId:id,durationSeconds:z.number().finite().max(86_400).optional()})]),
  saveAudio:z.tuple([id,saveInput.saveAudio]),
  saveCategory:z.tuple([saveInput.saveCategory]),
  saveModule:z.tuple([saveInput.saveModule]),
  saveLesson:z.tuple([saveInput.saveLesson]),
  setStatus:z.tuple([id,status]),
  setTierStatus:z.tuple([id,status]),
  removeAudio:z.tuple([id]),
  // D43 — the version (updated_at as loaded, a string) the draft is saved over; required with mocks off.
  saveTranscript:z.tuple([id,text(200_000),z.string().max(64).optional()]),
  // Sprint 5.9a - the browser sends the file in FormData; the service checks its type, size and UTF-8 bytes.
  readTranscriptFile:z.tuple([z.instanceof(FormData)]),
  // R-05 — the version (updated_at as loaded) the reviewer approves; required with mocks off.
  approveTranscript:z.tuple([id,text(200_000),z.string().max(64).optional()]),
  discardTranscript:z.tuple([id,z.string().max(64).optional()]),
  regenerateTranscript:z.tuple([id]),
  setTierPrice:z.tuple([id,z.number().nullable(),saveInput.setTierPrice]),
  grantAccess:z.tuple([id,id]),
  removeAccess:z.tuple([id,id]),
  listMembers:z.tuple([text(200)]),
  inviteAssistant:z.tuple([title,z.email().max(254)]),
  removeStaff:z.tuple([id]),
  // Admin → Activity: filters and the keyset cursor (lib/activity-page.ts). Dates are UTC days.
  listActivity:z.tuple([z.strictObject({who:text(300).optional(),what:text(300).optional(),from:z.iso.date().optional(),to:z.iso.date().optional(),cursor:z.string().max(120).optional()})]),
  // D54 — the admin area the workspace is for (which content it needs), the course screens' reads and the audio picker.
  getWorkspace:z.tuple([z.string().max(40)]),
  getCourseTier:z.tuple([id]),
  getCourseModule:z.tuple([id]),
  getAudioFile:z.tuple([id]),
  deleteAudioFile:z.tuple([id]),
  listAudioFiles:z.tuple([z.strictObject({search:text(200).optional(),cursor:z.string().max(120).optional()})]),
  saveSiteSettings:z.tuple([saveInput.saveSiteSettings]),
  reorder:z.tuple([z.enum(['audio','modules','lessons']),id,id]),
  saveCoachingSettings:z.tuple([saveInput.saveCoachingSettings]),
  setMessageStatus:z.tuple([id,z.enum(['new','read','archived'])]),
  // Images (lib/services/media.ts)
  getSlot:z.tuple([text(100)]),
  listSlotHistory:z.tuple([text(100)]),
  resetSlot:z.tuple([text(100)]),
  deleteAsset:z.tuple([id]),
  finaliseImageUpload:z.tuple([id]),
  requestImageUpload:z.tuple([upload.extend({slotKey:text(100)})]),
  assignSlot:z.tuple([text(100),z.strictObject({assetId:id,alt:text(2000),focal})]),
  // PLAN.md 5.6/5.7 (D39) — a slot's draft back to what is live, and publishing a section's page.
  discardSlotDraft:z.tuple([text(100)]),
  publishImages:z.tuple([text(40)]),
}
