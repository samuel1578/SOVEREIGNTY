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
const IMG=new RegExp(`^/img/(${UUID})/([0-9]{1,5})\\.webp$`)
/** R2 keys. Originals are private and never served; variants are served by app/img/[id]/[file]/route.ts. */
export const originalKey=(id:string)=>`originals/${id}`
export const variantKey=(id:string,width:number)=>`variants/${id}/${width}.webp`
/** The public address of an asset: its widest variant. The loader picks a smaller one by the width asked for. */
export const imgSrc=(id:string,top:number)=>`/img/${id}/${top}.webp`
export function parseImgSrc(src:string):{id:string;top:number}|null{
  const m=IMG.exec(src)
  return m?{id:m[1],top:Number(m[2])}:null
}
/** The /img route's two path parts, checked. */
export function parseVariantPath(id:string,file:string):{id:string;width:number}|null{
  const m=/^([0-9]{1,5})\.webp$/.exec(file)
  return new RegExp(`^${UUID}$`).test(id)&&m?{id,width:Number(m[1])}:null
}

/** The smallest variant at least `width` wide, else the widest. */
export function pickVariant(src:string,width:number):string{
  const p=parseImgSrc(src)
  if(!p)return src
  const w=variantWidths(p.top).find(x=>x>=width)??p.top
  return imgSrc(p.id,w)
}
