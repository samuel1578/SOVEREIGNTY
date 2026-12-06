import 'server-only'
import {UserError} from './errors'
import {result,store,staff} from './store'
import {lessonVisible,ownsTier,publicTranscript} from './visibility'
import {valid} from './fields'
import {publicArgs as args} from '../schemas/public'
import {mocksOn} from '../runtime-target'
import {catalogAudio,need} from './catalog'
// PLAN.md Sprint 5.5c (D6, D46) — with mocks on, the sample store as before. With mocks off, the cached public catalogue:
// published categories and tracks, approved transcripts only. Drafts are the admin's (getWorkspace), so `includeDrafts`
// has no effect with mocks off.
const LIVE={live:true}
const live=()=>!mocksOn()
export const listCategories=()=>result(async()=>{
  if(live())return need(await catalogAudio()).categories
  return store.categories.filter(c=>c.status==='published').sort((a,b)=>a.sortOrder-b.sortOrder)
},LIVE)
export const listAudio=(options:{categorySlug?:string;includeDrafts?:boolean}={})=>result(async()=>{
  const [{categorySlug,includeDrafts=false}]=valid(args.listAudio,[options])
  if(live()){
    const {audio,categories}=need(await catalogAudio()),cat=categorySlug?categories.find(c=>c.slug===categorySlug):undefined
    return categorySlug?(cat?audio.filter(a=>a.categoryId===cat.id):[]):audio
  }
  return store.audio
    .filter(a=>(a.status==='published'||includeDrafts&&staff())&&(!categorySlug||store.categories.find(c=>c.id===a.categoryId)?.slug===categorySlug))
    .sort((a,b)=>a.sortOrder-b.sortOrder)
    .map(a=>includeDrafts&&staff()?{...a}:publicTranscript(a,true))
},LIVE)
export const getAudio=(slug:string)=>result(async()=>{
  valid(args.getAudio,[slug])
  if(live())return need(await catalogAudio()).audio.find(a=>a.slug===slug)??null
  const a=store.audio.find(a=>a.slug===slug&&a.status==='published');return a?publicTranscript(a,true):null
},LIVE)
// TODO(backend): server-only — authorise media and issue an expiring R2 URL (`/api/audio/url`). Sprint 5.10; until then
// it stays on the mock (refused with mocks off).
export const getPlaybackUrl=(input:{kind:'audio'|'lesson';id:string})=>result(()=>{const [{kind,id}]=valid(args.getPlaybackUrl,[input]);const a=kind==='audio'?store.audio.find(x=>x.id===id):store.lessons.find(x=>x.id===id);const open=!!a&&('tierId' in a?lessonVisible(a)&&(a.isPreview||ownsTier(a.tierId)):a.status==='published');if(!a||!staff()&&!open)throw new UserError('Members only');return '/media/sample-audio.mp3'})
