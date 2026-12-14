// PLAN.md Sprint 4.1 — image contracts. The admin UI is built against these; the real backend (Sprint 5.6) implements them.
export type ImageFormat = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif'
/** 0..1 from the top-left corner; the centre is {x:.5,y:.5}. */
export interface FocalPoint { x: number; y: number }
/** `key` is the storage key. In the mock it is a same-origin path that can be used as an image source. */
export interface ImageVariant { width: number; key: string; bytes: number }
/**
 * Contract for the real backend (SECURITY-REVIEW.md F-05, F-06; PLAN.md Sprint 5.6):
 *  - An upload ticket works once. A presigned PUT can be replayed until it expires, so finalise reads the object once
 *    and everything afterwards uses those bytes. After finalise the asset is immutable.
 *  - ORIGINALS ARE NEVER SERVED. Only variants the server re-encoded (sharp) have a public address. Re-encoding drops
 *    anything appended to the file (polyglots) and all EXIF, including GPS.
 *  - The served Content-Type is the one detected at finalise, with `X-Content-Type-Options: nosniff`.
 *  - The mock does not re-encode: it serves the validated bytes, checked against `sha256`.
 */
export interface MediaAsset {
  id: string; status: 'pending' | 'processing' | 'ready' | 'failed'
  originalName: string; mime: ImageFormat; bytes: number
  width: number; height: number; variants: ImageVariant[]
  sha256?: string                 // of the validated bytes, set at finalise; `mime` is then the detected type
  createdBy: string; createdAt: string; deletedAt?: string; usedBy: string[] // slot keys
}
export type SectionKey = 'home' | 'philosophy' | 'listen' | 'courses' | 'tiers' | 'coaching' | 'about' | 'contact' | 'members' | 'auth' | 'admin'
export type ImageAspect = '16:9' | '4:5' | '1:1' | '3:2' | 'free'
export interface ImageSlotDef {
  key: string                     // stable, e.g. 'home.chapter.philosophy'
  section: SectionKey; label: string; usage: string   // where it shows, in plain words
  aspect: ImageAspect; minWidth: number
  defaultSrc: string; defaultAlt: string; decorative: boolean
}
export interface ImageSlotValue { key: string; assetId: string | null; alt: string; focal: FocalPoint; updatedAt: string; updatedBy: string }
export interface UploadTicket { assetId: string; uploadUrl: string; headers: Record<string, string>; expiresAt: string; maxBytes: number }
export type ImageErrorCode = 'type' | 'size' | 'too-small' | 'too-large' | 'stopped' | 'processing-failed' | 'in-use' | 'forbidden'

// Read models used by the screens and public pages (additions to the PLAN.md 4.1 list).
/** A slot as the admin sees it: its definition, its value and the image showing now. `isDefault` when nothing is assigned. */
export interface ImageSlotView {
  def: ImageSlotDef; value: ImageSlotValue; src: string; alt: string; isDefault: boolean
  /** Mocks off (D39): `value` is the draft, and this is true while the draft differs from what the site shows. */
  pending?: boolean
}
/** `page` is the page its images are published with (lib/images.ts SECTION_PAGE). */
export interface ImageSection { key: SectionKey; label: string; page: string; slots: ImageSlotView[] }
/** A previous image of a slot, with the alt text and focal point it had there. */
export interface SlotHistoryEntry { assetId: string; src: string; originalName: string; alt: string; focal: FocalPoint; assignedAt: string; assignedBy: string }
/** What public pages receive for a slot that has an uploaded image. */
export type SlotImages = Record<string, { src: string; alt: string; focal: FocalPoint }>
/** What `getImage(key)` returns. */
export interface PublicImage { src: string; alt: string; focal: FocalPoint; decorative: boolean }
