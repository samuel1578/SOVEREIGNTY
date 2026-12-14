'use client'
// PLAN.md Sprint 5.7 — the next/image loader (next.config.mjs images.loaderFile). Next's own optimiser is skipped, which
// saves server CPU: uploaded images already have WebP variants made by sharp at finalise (lib/images.ts).
//  - /img/<id>/<w>.webp   the smallest variant at least as wide as asked for.
//  - Unsplash / Pexels     the placeholder defaults (lib/home-media.ts) until her own photos replace them: their CDN
//                          resizes, so only the width is changed.
//  - Anything else         (files in public/, an audio cover URL) unchanged, with the width as a harmless query so
//                          Next can tell the loader handled it.
import {pickVariant,parseImgSrc} from './images'

const RESIZING_HOSTS=new Set(['images.unsplash.com','images.pexels.com'])

export default function imageLoader({src,width}:{src:string;width:number;quality?:number}):string{
  if(parseImgSrc(src))return pickVariant(src,width)
  if(/^https:\/\//.test(src)){
    try{
      const u=new URL(src)
      if(RESIZING_HOSTS.has(u.hostname)){u.searchParams.set('w',String(width));return u.toString()}
    }catch{/* not a URL: returned as given */}
    return src
  }
  if(src.startsWith('/')&&!src.startsWith('//'))return `${src}${src.includes('?')?'&':'?'}w=${width}`
  return src
}
