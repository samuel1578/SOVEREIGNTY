// PLAN.md Sprints 5.6 and 5.7 — image addresses, variant widths and the page each slot is published with.
// Pure: shared by the browser (the next/image loader, the admin screens) and the server (finalise, public reads).
import type {SectionKey} from './media-types'

/** Proposed widths (PLAN.md 5.6). An asset gets those below its own width, plus its own width capped at the last. */
export const VARIANT_WIDTHS=[640,1024,1600,2400] as const
export const MAX_VARIANT_WIDTH=VARIANT_WIDTHS[VARIANT_WIDTHS.length-1]
/** A profile photo is one square variant this size (or the photo's own size when smaller). */
export const AVATAR_SIZE=320
/** Smallest photo accepted for a profile picture. */
export const AVATAR_MIN=96

/**
 * The page a slot is published with (D39). Must match private.image_page_valid in migration 0014. Shared slots belong
 * to one page: tier photos to `courses`, audio fallback art to `listen`. `library` and `admin` have no public editor
 * page; their images are edited and published in Admin → Images.
 */
export const IMAGE_PAGES=['home','philosophy','listen','courses','coaching','about','contact','sign-in','library','admin'] as const
export type ImagePage=typeof IMAGE_PAGES[number]
export const SECTION_PAGE:Record<SectionKey,ImagePage>={
  home:'home',philosophy:'philosophy',listen:'listen',courses:'courses',tiers:'courses',coaching:'coaching',
  about:'about',contact:'contact',members:'library',auth:'sign-in',admin:'admin',
}
export const isImagePage=(p:string):p is ImagePage=>(IMAGE_PAGES as readonly string[]).includes(p)
/** The cache tag a publish of this page expires (D39 §3). */
export const slotTag=(page:string)=>'slots:'+page

/** The widths finalise writes for a source of this width, ascending. */
export function variantWidths(source:number):number[]{
  const top=Math.min(Math.max(1,Math.floor(source)),MAX_VARIANT_WIDTH)
  return [...VARIANT_WIDTHS.filter(w=>w<top),top]
}

const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const WIDTH='[1-9][0-9]{0,4}'
const IMG=new RegExp(`^/img/(${UUID})/(${WIDTH})\\.webp$`)
const AVATAR=new RegExp(`^/img/a/(${UUID})/(${WIDTH})\\.webp$`)
/**
 * R2 keys (D53). Three prefixes that never overlap:
 *  - originals/<id>             the upload; private, read once by finalise, then deleted.
 *  - variants/<id>/<w>.webp     site images; served at /img/<id>/<w>.webp, public and immutable (capability URLs).
 *  - avatars/<id>/<w>.webp      profile photos; served at /img/a/<id>/<w>.webp, privately cached, deleted on removal.
 */
export const originalKey=(id:string)=>`originals/${id}`
export const variantKey=(id:string,width:number)=>`variants/${id}/${width}.webp`
export const avatarKey=(id:string,width:number)=>`avatars/${id}/${width}.webp`
/** The public address of a site image: its widest variant. The loader picks a smaller one by the width asked for. */
export const imgSrc=(id:string,top:number)=>`/img/${id}/${top}.webp`
/** The address of a profile photo. */
export const avatarSrc=(id:string,width:number)=>`/img/a/${id}/${width}.webp`
export function parseImgSrc(src:string):{id:string;top:number}|null{
  const m=IMG.exec(src)
  return m?{id:m[1],top:Number(m[2])}:null
}
export function parseAvatarSrc(src:string|null|undefined):{id:string;width:number}|null{
  const m=src?AVATAR.exec(src):null
  return m?{id:m[1],width:Number(m[2])}:null
}
/** An /img route's two path parts, checked: a UUID and `<width>.webp`. Each route maps them to its own prefix only. */
export function parseVariantPath(id:string,file:string):{id:string;width:number}|null{
  const m=new RegExp(`^(${WIDTH})\\.webp$`).exec(file)
  return new RegExp(`^${UUID}$`).test(id)&&m?{id,width:Number(m[1])}:null
}

/** The smallest variant at least `width` wide, else the widest. */
export function pickVariant(src:string,width:number):string{
  const p=parseImgSrc(src)
  if(!p)return src
  const w=variantWidths(p.top).find(x=>x>=width)??p.top
  return imgSrc(p.id,w)
}
