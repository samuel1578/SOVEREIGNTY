/**
 * Image slots (UI revamp, 2026-11-24; PLAN.md Sprint 2.1).
 * Hard-coded placeholder photos for now. Every slot is its own entry, even where two slots show the
 * same photo today, so each can be replaced on its own.
 * TODO(backend): move these into site settings so the owner can swap each image from the admin
 * (PLAN.md Sprints 4.1 and 5.6). Keep the slot keys in `slotDefs` stable so the swap is a data change only.
 */

/** An image slot. A meaningful image has alt text; a decorative one has alt="" and says so. */
export type ImageSlot =
  | { src: string; alt: string; decorative?: undefined }
  | { src: string; alt: ''; decorative: true }

const u = (id: string, w = 2000) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`
// Pexels originals are very large, so ask for a compressed copy at the width each slot needs.
const pexels = (path: string, w = 2000) => `https://images.pexels.com/photos/${path}?auto=compress&cs=tinysrgb&w=${w}`
const decorative = (src: string): ImageSlot => ({ src, alt: '', decorative: true })

export const homeChapters: Record<'philosophy' | 'courses' | 'coaching', ImageSlot> = {
  philosophy: { src: u('photo-1544367567-0f2fcb009e0b'), alt: 'A person sitting quietly in meditation' },
  courses: { src: pexels('73759/sea-ocean-water-light-73759.jpeg'), alt: 'Sunlight shining down through clear ocean water' },
  coaching: decorative(pexels('5699454/pexels-photo-5699454.jpeg')),
}

/** Fallback artwork for audio without its own cover, picked by sort position (same art everywhere it appears). Decorative. */
export const audioArt: string[] = [
  pexels('73759/sea-ocean-water-light-73759.jpeg', 1000),
  u('photo-1507400492013-162706c8c05e', 1000),
  u('photo-1441974231531-c6227db76b6e', 1000),
]

/** An audio item's cover: its own `coverUrl` when set (admin upload), else placeholder art by sort order. */
export const coverFor = (a: { coverUrl?: string; sortOrder: number }) => a.coverUrl || audioArt[Math.abs(a.sortOrder) % audioArt.length]

/** Photo for the "Ready to go deeper?" link on the listening pages. */
export const listenUpsell: ImageSlot = decorative(pexels('73759/sea-ocean-water-light-73759.jpeg'))
/** Artwork on the "Continue listening" card (was the hard-wired second fallback art). */
export const continueArt: ImageSlot = decorative(u('photo-1507400492013-162706c8c05e', 1000))

/** One photo per course tier (UI revamp, D18). */
export const tierArt: Record<'tier-1' | 'tier-2' | 'tier-3', ImageSlot> = {
  'tier-1': decorative(u('photo-1500530855697-b586d89ba3ee')),
  'tier-2': decorative(u('photo-1470071459604-3b5ec3a7fe05')),
  'tier-3': decorative(pexels('73759/sea-ocean-water-light-73759.jpeg')),
}
/** Photo for the /courses hero. */
export const coursesHero: ImageSlot = decorative(u('photo-1506905925346-21bda4d32df4'))

/** Photo behind the member library greeting (D19). */
export const libraryHero: ImageSlot = decorative(u('photo-1470071459604-3b5ec3a7fe05'))
/** Photo on the empty-library welcome card (D19). */
export const libraryWelcome: ImageSlot = decorative(pexels('5699454/pexels-photo-5699454.jpeg'))
/** Photo behind the admin dashboard greeting (D20). */
export const adminHero: ImageSlot = decorative(u('photo-1506905925346-21bda4d32df4'))

/** Smaller pages (D21). */
export const pageArt: Record<'philosophy' | 'philosophyEnd' | 'coaching' | 'about' | 'contact' | 'auth', ImageSlot> = {
  philosophy: decorative(pexels('73759/sea-ocean-water-light-73759.jpeg')),
  philosophyEnd: decorative(u('photo-1507400492013-162706c8c05e', 1200)),
  coaching: decorative(pexels('5699454/pexels-photo-5699454.jpeg')),
  about: decorative(pexels('5699454/pexels-photo-5699454.jpeg')),
  contact: decorative(u('photo-1470071459604-3b5ec3a7fe05')),
  auth: decorative(u('photo-1419242902214-272b3f66ee7a')),
}

// ---------------------------------------------------------------------------------------------
// Slot definitions — the seed for the admin image screens (PLAN.md Sprint 4.1) and the image_slots
// table (Sprint 5.6). Built from the entries above so the two can't drift apart.
// Not here yet: the film posters (D2 decides whether they are client-managed), seo.default,
// per-item audio covers (`AudioItem.coverUrl`), logos, the menu emblem, avatars and videos.
// ---------------------------------------------------------------------------------------------
export type SectionKey = 'home' | 'philosophy' | 'listen' | 'courses' | 'tiers' | 'coaching' | 'about' | 'contact' | 'members' | 'auth' | 'admin'
export interface SlotDef { key: string; section: SectionKey; label: string; usage: string; src: string; alt: string; decorative: boolean }

const def = (key: string, section: SectionKey, label: string, usage: string, slot: ImageSlot): SlotDef =>
  ({ key, section, label, usage, src: slot.src, alt: slot.alt, decorative: slot.decorative === true })

export const slotDefs: readonly SlotDef[] = [
  def('home.chapter.philosophy', 'home', 'Philosophy chapter', 'Home · full-screen philosophy chapter', homeChapters.philosophy),
  def('home.chapter.courses', 'home', 'Courses chapter', 'Home · full-screen courses chapter', homeChapters.courses),
  def('home.chapter.coaching', 'home', 'Coaching chapter', 'Home · full-screen coaching chapter', homeChapters.coaching),
  ...audioArt.map((src, i) => def(`audio.fallback.${i}`, 'listen', `Audio fallback art ${i + 1}`, 'Free audio cards, players and the audio page hero when an audio has no cover', decorative(src))),
  def('listen.upsell', 'listen', '"Ready to go deeper?" photo', 'Listening pages · link to the courses', listenUpsell),
  def('listen.continue', 'listen', '"Continue listening" art', 'Listen · Continue listening card for signed-in members', continueArt),
  def('tier.1', 'tiers', 'Tier 1 photo', 'Tier 1 card, tier page hero, lesson stage, library and purchases', tierArt['tier-1']),
  def('tier.2', 'tiers', 'Tier 2 photo', 'Tier 2 card, tier page hero, lesson stage, library and purchases', tierArt['tier-2']),
  def('tier.3', 'tiers', 'Tier 3 photo', 'Tier 3 card, tier page hero, lesson stage, library and purchases', tierArt['tier-3']),
  def('courses.hero', 'courses', 'Courses hero', 'Courses · top of the page', coursesHero),
  def('library.hero', 'members', 'My library greeting', 'My library · behind the greeting', libraryHero),
  def('library.welcome', 'members', 'Empty library welcome', 'My library · welcome card for members with no tiers yet', libraryWelcome),
  def('admin.hero', 'admin', 'Admin dashboard greeting', 'Admin dashboard · behind the greeting', adminHero),
  def('page.philosophy', 'philosophy', 'Philosophy hero', 'Philosophy · top of the page', pageArt.philosophy),
  def('page.philosophyEnd', 'philosophy', 'Philosophy closing photo', 'Philosophy · "Explore the Audio Sessions" block', pageArt.philosophyEnd),
  def('page.coaching', 'coaching', 'Coaching portrait', 'Coaching · beside the heading', pageArt.coaching),
  def('page.about', 'about', 'About portrait', 'About · beside her story', pageArt.about),
  def('page.contact', 'contact', 'Contact photo', 'Contact · beside the form', pageArt.contact),
  def('page.auth', 'auth', 'Sign-in photo', 'Sign in and sign up · photo panel', pageArt.auth),
]
