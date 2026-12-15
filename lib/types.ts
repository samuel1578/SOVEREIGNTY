
export type Role = 'visitor' | 'member' | 'assistant' | 'owner'
/** Mock review identities (D4). `empty` is a member who owns no tiers. */
export type ReviewIdentity = 'visitor' | 'member' | 'empty' | 'assistant' | 'owner'
/** Review identities plus mock sign-ups created by onboarding (`u-…`). */
export type Identity = ReviewIdentity | `u-${string}`
export type ContentStatus = 'draft' | 'published' | 'archived'
export type TranscriptStatus = 'none' | 'processing' | 'draft' | 'approved' | 'failed'
export type TierKey = 'tier-1' | 'tier-2' | 'tier-3'
export type TierTheme = 'brown' | 'white' | 'blue'

export interface AudioCategory { id: string; slug: string; title: string; description: string; sortOrder: number; status: ContentStatus }
export interface AudioItem {
  id: string; slug: string; categoryId: string; title: string; description: string
  durationSeconds: number; coverUrl?: string; coverAlt?: string
  /** The approved text: the only transcript text a public read may use. Changes only on approval. */
  transcriptMd?: string
  /** Text being worked on, staff only. `transcriptStatus` describes this draft, not what is live. */
  transcriptDraftMd?: string
  transcriptStatus: TranscriptStatus; status: ContentStatus; sortOrder: number; publishedAt?: string
  /** Staff only, mocks off: updated_at as stored, for approving the transcript by version (R-05). */
  version?: string
  /** Staff only (D54): the library file this track plays. */
  audioFileId?: string
}
export interface Tier {
  id: string; key: TierKey; theme: TierTheme; label: string; name: string; tagline: string
  descriptionMd: string; pricePence: number | null; currency: 'GBP'; status: ContentStatus
}
export interface CourseModule { id: string; tierId: string; title: string; description?: string; sortOrder: number; status: ContentStatus }
export interface Lesson {
  id: string; slug: string; tierId: string; moduleId: string; title: string; summary: string
  durationSeconds: number; isPreview: boolean; transcriptMd?: string; transcriptDraftMd?: string; transcriptStatus: TranscriptStatus
  /** Staff only. The audio was replaced after `transcriptMd` was approved: the text stays public (D24) but must be
   *  approved again before the lesson can be republished, and discarding a draft can't re-approve it (D47). */
  transcriptReplaced?: boolean
  status: ContentStatus; sortOrder: number
  /** Staff only, mocks off: updated_at as stored, for approving the transcript by version (R-05). */
  version?: string
  /** Staff only (D54): the library file this lesson plays. A lesson "has audio" when this is set. */
  audioFileId?: string
}
/** D54 — an item that uses a library file, as the audio picker lists it. */
export interface AudioFileUse { kind: 'lesson' | 'audio'; id: string; title: string; status: ContentStatus; tierId?: string; moduleId?: string; categoryId?: string }
/** D54 — one verified audio file in the library (public.audio_files). Staff only. */
export interface AudioFile {
  id: string; name: string; mime: string | null; bytes: number | null; durationSeconds: number
  uploadedBy: string | null; createdAt: string; usedIn: AudioFileUse[]
}
/** One keyset page of the audio picker; `next` is null at the end. */
export type AudioFilePage = { files: AudioFile[]; next: string | null }
/** Answers collected during sign-up (onboarding). Visible to staff in A06. No health data is asked for. */
export interface OnboardingAnswers {
  preferredName?: string; country?: string; ageRange?: string
  /** C4 — "What brought you to Reset to Sovereignty?" in their own words (free text, max 1000 chars). */
  broughtYou?: string
  /** Legacy: preset choices from the earlier sign-up form. Read-only (admin People); no longer collected. */
  reasons?: string[]
  practice?: string; heardFrom?: string; notes?: string; marketing: boolean
}
export interface MemberProfile {
  id: string; name: string; email: string; role: Role; joinedAt: string
  /** Small square JPEG/PNG/WebP data URL (mock). TODO(backend): Supabase Storage public URL. */
  avatarUrl?: string
  onboarding?: OnboardingAnswers
}
export interface Entitlement { memberId: string; tierId: string; source: 'purchase' | 'manual_grant'; grantedAt: string; revokedAt?: string }
export interface LessonProgress { memberId: string; lessonId: string; positionSeconds: number; completedAt?: string; updatedAt: string }
export interface Purchase { id: string; memberId: string; tierId: string; amountPence: number; currency: 'GBP'; createdAt: string }
export interface CoachingSettings { calLink: string; introMd: string; sessionLength: string; pricePence: number | null; location: string; cancellationPolicy: string }
/** D14 — a message sent from the contact page (P15), read in the admin inbox (A12). */
export type MessageStatus = 'new' | 'read' | 'archived'
export interface ContactMessage { id: string; name: string; email: string; topic: string; message: string; status: MessageStatus; createdAt: string }
export interface ActivityEntry { id: string; actorName: string; action: string; target: string; createdAt: string }

/** Tier plus derived catalogue counts. */
export type TierSummary = Tier & { lessonCount: number; totalSeconds: number; samplePrice: boolean }
/** Owned tier plus the member's progress (M01). */
export type OwnedTier = TierSummary & { completedCount: number; publishedCount: number; percent: number }
/** What "Continue listening" offers: an unfinished course lesson first, else unfinished free audio. */
export type ContinueListening =
  | { kind: 'lesson'; lessonTitle: string; lessonSlug: string; tierKey: TierKey; tierName: string; positionSeconds: number; durationSeconds: number }
  | { kind: 'audio'; audioTitle: string; audioSlug: string; categorySlug: string; categoryTitle: string; positionSeconds: number; durationSeconds: number }

export type Result<T> = {ok:true;data:T} | {ok:false;error:string;fieldErrors?:Record<string,string>;code?:'conflict'}
