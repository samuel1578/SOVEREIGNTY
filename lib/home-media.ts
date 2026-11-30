/**
 * Image slots — the read side (PLAN.md Sprints 2.1 and 4.1).
 * `slotDefs` is the single source of slot definitions: the admin image screens, the mock service and the
 * image_slots seed (Sprint 5.6) all read it. Public components read images by key with `getImage(key)`.
 * Keep the keys stable so replacing an image is a data change only.
 * Not slots: the film posters (D2), seo.default, per-item audio covers (`AudioItem.coverUrl`), logos,
 * the menu emblem, avatars and videos.
 */
import type {AudioItem,TierKey} from './types'
import type {FocalPoint,ImageAspect,ImageSlotDef,PublicImage,SectionKey,SlotImages} from './media-types'

const u = (id: string, w = 2000) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`
// Pexels originals are very large, so ask for a compressed copy at the width each slot needs.
const pexels = (path: string, w = 2000) => `https://images.pexels.com/photos/${path}?auto=compress&cs=tinysrgb&w=${w}`

/** `alt` null marks the slot decorative. */
const slot = <K extends string>(key: K, section: SectionKey, label: string, usage: string, aspect: ImageAspect, minWidth: number, defaultSrc: string, alt: string | null = null): ImageSlotDef & { key: K } =>
  ({ key, section, label, usage, aspect, minWidth, defaultSrc, defaultAlt: alt ?? '', decorative: alt === null })

/*
 * How `aspect` and `minWidth` were chosen. Every slot renders with object-fit:cover, so the aspect is the
 * crop the photo gets on a laptop and the minimum width is what it needs to stay sharp there.
 *  - Full-bleed chapters and heroes (`sizes` 100vw; min-height 68–100svh): 16:9, 1920px. The chapter photo
 *    is also scaled by 1.18, and phones crop a tall slice of it, which the focal point controls.
 *  - Tier photos are the hero (100vw), the lesson stage (66vw), the cards (33vw) and thumbnails, so the
 *    largest use decides: 16:9, 1920px.
 *  - Audio fallback art appears as a 100vw hero, a 4:5 card, a square card and a 16:11 card, so there is no
 *    single crop: free. 1600px, because it sits under a dark overlay and is mostly seen on cards.
 *  - The admin greeting is a wide band at 75vw: 16:9, 1600px.
 *  - Half-width panels and cards (`sizes` 40–50vw, 85–100vw on phones; roughly landscape boxes: the listening
 *    link, the 16:11 continue card, the library welcome, the coaching portrait at 45vw by up to 480px): 3:2,
 *    1200px, which covers a 2x phone at 600 CSS px.
 *  - The philosophy closing photo is 30vw (100vw on phones): 3:2, 1000px.
 *  - Tall split panels beside a column of text (About 46vw, Contact 42vw, Sign in 52vw): 4:5, 1200px.
 */
const slots = [
  slot('home.chapter.philosophy', 'home', 'Philosophy chapter', 'Home · full-screen philosophy chapter', '16:9', 1920, u('photo-1544367567-0f2fcb009e0b'), 'A person sitting quietly in meditation'),
  slot('home.chapter.courses', 'home', 'Courses chapter', 'Home · full-screen courses chapter', '16:9', 1920, pexels('73759/sea-ocean-water-light-73759.jpeg'), 'Sunlight shining down through clear ocean water'),
  slot('home.chapter.coaching', 'home', 'Coaching chapter', 'Home · full-screen coaching chapter', '16:9', 1920, pexels('5699454/pexels-photo-5699454.jpeg')),
  slot('audio.fallback.0', 'listen', 'Audio fallback art 1', 'Free audio cards, players and the audio page hero when an audio has no cover', 'free', 1600, pexels('73759/sea-ocean-water-light-73759.jpeg', 1000)),
  slot('audio.fallback.1', 'listen', 'Audio fallback art 2', 'Free audio cards, players and the audio page hero when an audio has no cover', 'free', 1600, u('photo-1507400492013-162706c8c05e', 1000)),
  slot('audio.fallback.2', 'listen', 'Audio fallback art 3', 'Free audio cards, players and the audio page hero when an audio has no cover', 'free', 1600, u('photo-1441974231531-c6227db76b6e', 1000)),
  slot('listen.upsell', 'listen', '"Ready to go deeper?" photo', 'Listening pages · link to the courses', '3:2', 1200, pexels('73759/sea-ocean-water-light-73759.jpeg')),
  slot('listen.continue', 'listen', '"Continue listening" art', 'Listen · Continue listening card for signed-in members', '3:2', 1200, u('photo-1507400492013-162706c8c05e', 1000)),
  slot('tier.1', 'tiers', 'Tier 1 photo', 'Tier 1 card, tier page hero, lesson stage, library and purchases', '16:9', 1920, u('photo-1500530855697-b586d89ba3ee')),
  slot('tier.2', 'tiers', 'Tier 2 photo', 'Tier 2 card, tier page hero, lesson stage, library and purchases', '16:9', 1920, u('photo-1470071459604-3b5ec3a7fe05')),
  slot('tier.3', 'tiers', 'Tier 3 photo', 'Tier 3 card, tier page hero, lesson stage, library and purchases', '16:9', 1920, pexels('73759/sea-ocean-water-light-73759.jpeg')),
  slot('courses.hero', 'courses', 'Courses hero', 'Courses · top of the page', '16:9', 1920, u('photo-1506905925346-21bda4d32df4')),
  slot('library.hero', 'members', 'My library greeting', 'My library · behind the greeting', '16:9', 1920, u('photo-1470071459604-3b5ec3a7fe05')),
  slot('library.welcome', 'members', 'Empty library welcome', 'My library · welcome card for members with no tiers yet', '3:2', 1200, pexels('5699454/pexels-photo-5699454.jpeg')),
  slot('admin.hero', 'admin', 'Admin dashboard greeting', 'Admin dashboard · behind the greeting', '16:9', 1600, u('photo-1506905925346-21bda4d32df4')),
  slot('page.philosophy', 'philosophy', 'Philosophy hero', 'Philosophy · top of the page', '16:9', 1920, pexels('73759/sea-ocean-water-light-73759.jpeg')),
  slot('page.philosophyEnd', 'philosophy', 'Philosophy closing photo', 'Philosophy · "Explore the Audio Sessions" block', '3:2', 1000, u('photo-1507400492013-162706c8c05e', 1200)),
  slot('page.coaching', 'coaching', 'Coaching portrait', 'Coaching · beside the heading', '3:2', 1200, pexels('5699454/pexels-photo-5699454.jpeg')),
  slot('page.about', 'about', 'About portrait', 'About · beside her story', '4:5', 1200, pexels('5699454/pexels-photo-5699454.jpeg')),
  slot('page.contact', 'contact', 'Contact photo', 'Contact · beside the form', '4:5', 1200, u('photo-1470071459604-3b5ec3a7fe05')),
  slot('page.auth', 'auth', 'Sign-in photo', 'Sign in and sign up · photo panel', '4:5', 1200, u('photo-1419242902214-272b3f66ee7a')),
] as const
export type SlotKey = (typeof slots)[number]['key']
export const slotDefs: readonly (ImageSlotDef & { key: SlotKey })[] = slots
const byKey = new Map<string, ImageSlotDef>(slotDefs.map(d => [d.key, d]))
export const slotDef = (key: string): ImageSlotDef | undefined => byKey.get(key)

/** Section names as the admin sees them, in the order they are listed. */
export const sectionLabels: Record<SectionKey, string> = { home: 'Home', philosophy: 'Philosophy', listen: 'Free audio', courses: 'Courses', tiers: 'Tiers', coaching: 'Coaching', about: 'About', contact: 'Contact', members: 'My library', auth: 'Sign in and sign up', admin: 'Admin' }

export const CENTRE: FocalPoint = { x: 0.5, y: 0.5 }
/**
 * The image to show in a slot: its uploaded image when `images` has one, else the slot's default.
 * Components get `images` from the provider: use `useImages()` or `<SlotImage>` (components/slot-image.tsx).
 */
export function getImage(key: SlotKey, images: SlotImages = {}): PublicImage {
  const d = byKey.get(key)!, v = images[key]
  return v ? { ...v, decorative: d.decorative } : { src: d.defaultSrc, alt: d.defaultAlt, focal: CENTRE, decorative: d.decorative }
}
export type GetImage = (key: SlotKey) => PublicImage

/** object-position for a focal point; nothing when centred, so default images render exactly as before. */
export const focalStyle = (f?: FocalPoint) => f && (f.x !== 0.5 || f.y !== 0.5) ? { objectPosition: `${f.x * 100}% ${f.y * 100}%` } : undefined

const FALLBACKS = ['audio.fallback.0', 'audio.fallback.1', 'audio.fallback.2'] as const
/** An audio item's cover: its own `coverUrl` when set (admin upload), else fallback art by sort order (same art everywhere it appears). */
export function coverFor(a: Pick<AudioItem, 'coverUrl' | 'coverAlt' | 'sortOrder'>, get: GetImage): PublicImage {
  if (a.coverUrl) return { src: a.coverUrl, alt: a.coverAlt || '', focal: CENTRE, decorative: !a.coverAlt }
  const art = get(FALLBACKS[Math.abs(a.sortOrder) % FALLBACKS.length])
  return { ...art, alt: a.coverAlt || art.alt }
}
const TIER_SLOTS: Record<TierKey, SlotKey> = { 'tier-1': 'tier.1', 'tier-2': 'tier.2', 'tier-3': 'tier.3' }
export const tierSlot = (key: TierKey): SlotKey => TIER_SLOTS[key]
