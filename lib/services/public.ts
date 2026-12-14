import 'server-only'
import {cacheLife,cacheTag} from 'next/cache'
import {publishedCopy} from './copy'
import {defaultPageCopy,type CopyMap,type CopyPage} from '../copy'
import {catalogAudio,catalogTiers,CONTENT} from './catalog'
import {store} from './store'
import {publicSlotImages} from './media'
import {IMAGE_PAGES,slotTag} from '../images'
import {logError} from '../log'
// D7 — cookie-less public reads, cached in the static shell and invalidated by tag from save actions.
// Called from Server Components, metadata, sitemap and generateStaticParams. No request context → Visitor.

/** PLAN.md Sprint 5.5b (D39 §3) — one page's copy: the code defaults with its published edits on top. One query per page,
 *  with the anon client (mocks off), tagged `copy:<page>`; `global` is the header, footer and nav. A publish of the page
 *  expires its tag. Drafts are never read here (they need the staff session, which can't be read inside a cache). */
export async function getPageCopy(page:CopyPage):Promise<CopyMap>{
  'use cache'
  cacheTag('copy:'+page)
  try{
    const published=await publishedCopy(page)
    cacheLife(CONTENT)
    return {...defaultPageCopy(page),...published}
  }catch(e){
    // The database couldn't be read (an outage, or the CI build's placeholder project): show the code defaults and try
    // again within a minute, instead of failing the page or keeping the defaults until the next publish.
    logError('copy-'+page,e)
    cacheLife('minutes')
    return defaultPageCopy(page)
  }
}
/** PLAN.md Sprint 5.5c — the public catalogue for Server Components, metadata, the sitemap and static params. Not
 *  cached here: catalogAudio / catalogTiers are, for as long as their read succeeded (a failed read is kept a minute).
 *  A failure reads as empty: static params keep their placeholder and the pages show their own error state. */
export async function getPublicCatalogue(){
  const r=await catalogAudio()
  return r.ok?r.data:{audio:[],categories:[]}
}
export async function getPublicTiers(){
  const r=await catalogTiers()
  return r.ok?r.data:[]
}
/** PLAN.md Sprint 5.7 (D39 §3) — published images by slot key; empty slots are absent and fall back to their default in
 *  `getImage`. One read for every page, because the layout gives every component the same map; it carries every page's
 *  `slots:<page>` tag, so publishing any page refreshes it, and a draft never does. Mocks off: anon client, published
 *  values only. A failed read shows the defaults and is tried again within a minute. */
export async function getPublicImages(){
  'use cache'
  cacheTag(...IMAGE_PAGES.map(slotTag))
  try{
    const images=await publicSlotImages()
    cacheLife(CONTENT)
    return images
  }catch(e){
    logError('images',e)
    cacheLife('minutes')
    return {}
  }
}
export async function getSiteSettings(){
  'use cache'
  cacheLife('max');cacheTag('settings')
  return {...store.settings}
}
