import {z} from 'zod'
import {BROUGHT_YOU_MAX} from '../onboarding'
import {MESSAGE_MAX} from '../contact'
// SECURITY-REVIEW.md F-16 — the arguments of every non-admin Server Action (auth, onboarding, member, contact,
// checkout, and the public reads in audio and courses). Admin and image actions are in ./admin.ts.
// The schemas check type, shape and size. The friendly messages for content (a bad email, a short message) stay in
// the services, so the screens read as before. Caps sit above the services' own clipping limits, so ordinary input
// is clipped as before and only oversized input is refused.

/** A URL segment used to look something up (tier key, lesson or audio slug, id). An unusual one finds nothing. */
const lookup=z.string().max(200)
const text=(max:number)=>z.string().max(max)
const role=z.enum(['visitor','member','assistant','owner'])
const identity=z.string().regex(/^(visitor|member|empty|assistant|owner|u-[a-z0-9]{8,36})$/)
/** A data URL; the service checks it is a small JPEG/PNG/WebP (lib/services/onboarding.ts `checkAvatar`). */
const avatar=text(500_000)

const answers=z.strictObject({
  preferredName:text(240).optional(),country:text(240).optional(),ageRange:text(64).optional(),
  broughtYou:text(BROUGHT_YOU_MAX*4).optional(),practice:text(64).optional(),heardFrom:text(64).optional(),
  notes:text(2000).optional(),marketing:z.boolean().optional(),
})

/** Argument lists, by action name. */
export const publicArgs={
  // auth
  switchIdentity:z.tuple([identity]),
  sendMagicLink:z.tuple([text(320),text(2048).optional()]),
  verifyEmailCode:z.tuple([text(320),text(40),text(2048).optional()]),
  signInWithGoogle:z.tuple([text(2048).optional()]),
  requireRole:z.tuple([z.array(role).max(4)]),
  // onboarding
  startSignUp:z.tuple([z.strictObject({name:text(500),email:text(320),terms:z.boolean(),answers:answers.optional(),avatarUrl:avatar.optional(),next:text(2048).optional()})]),
  confirmSignUp:z.tuple([text(64)]),
  updateAvatar:z.tuple([avatar.nullable()]),
  // D43 (PLAN.md 5.6) — mocks off, a profile photo takes the image upload path: a ticket, a PUT to R2, then finalise.
  requestAvatarUpload:z.tuple([z.strictObject({name:text(255),type:text(100),size:z.number().min(0)})]),
  finaliseAvatarUpload:z.tuple([z.uuid()]),
  // member
  getEntitlement:z.tuple([lookup]),
  getProgress:z.tuple([lookup]),
  listProgress:z.tuple([z.array(lookup).max(500)]),
  saveProgress:z.tuple([lookup,z.number().finite().min(0).max(86_400),z.boolean()]),
  updateProfile:z.tuple([text(500)]),
  // contact
  sendContactMessage:z.tuple([z.strictObject({name:text(1000),email:text(1000),topic:text(200),message:text(MESSAGE_MAX*4),website:text(1000).optional()})]),
  // checkout
  startCheckout:z.tuple([lookup]),
  // public reads: audio
  listAudio:z.tuple([z.strictObject({categorySlug:lookup.optional(),includeDrafts:z.boolean().optional()})]),
  getAudio:z.tuple([lookup]),
  getPlaybackUrl:z.tuple([z.strictObject({kind:z.enum(['audio','lesson']),id:lookup})]),
  // public reads: courses
  getTier:z.tuple([lookup]),
  listModules:z.tuple([lookup]),
  listLessons:z.tuple([lookup]),
  getLesson:z.tuple([lookup,lookup]),
}
/** The body of `POST /api/progress` (navigator.sendBeacon). Exactly one of a lesson or a free-audio track. */
export const progressBody=z.strictObject({
  lessonId:lookup.optional(),
  audioId:lookup.optional(),
  positionSeconds:z.number().finite().min(0).max(86_400),
  completed:z.boolean().optional(),
}).refine(b=>!!b.lessonId!==!!b.audioId,{message:'One item at a time.'})
