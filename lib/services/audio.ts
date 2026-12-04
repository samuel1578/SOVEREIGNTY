import 'server-only'
import {UserError} from './errors'
import {result,store,secure} from './store'
import {lessonVisible,ownsTier,publicTranscript} from './visibility'
import {valid} from './fields'
import {publicArgs as args} from '../schemas/public'
// TODO(backend): Supabase — select published ordered categories.
export const listCategories=()=>result(()=>store.categories.filter(c=>c.status==='published').sort((a,b)=>a.sortOrder-b.sortOrder))
// TODO(backend): Supabase — filter public rows and strip unapproved transcripts.
export const listAudio=(options:{categorySlug?:string;includeDrafts?:boolean}={})=>result(()=>{const [{categorySlug,includeDrafts=false}]=valid(args.listAudio,[options]);return store.audio
  .filter(a=>(a.status==='published'||includeDrafts&&secure())&&(!categorySlug||store.categories.find(c=>c.id===a.categoryId)?.slug===categorySlug))
  .sort((a,b)=>a.sortOrder-b.sortOrder)
  .map(a=>includeDrafts&&secure()?{...a}:publicTranscript(a,true))})
// TODO(backend): Supabase — public session by slug.
export const getAudio=(slug:string)=>result(()=>{valid(args.getAudio,[slug]);const a=store.audio.find(a=>a.slug===slug&&a.status==='published');return a?publicTranscript(a,true):null})
// TODO(backend): server-only — authorise media and issue an expiring R2 URL (`/api/audio/url`).
export const getPlaybackUrl=(input:{kind:'audio'|'lesson';id:string})=>result(()=>{const [{kind,id}]=valid(args.getPlaybackUrl,[input]);const a=kind==='audio'?store.audio.find(x=>x.id===id):store.lessons.find(x=>x.id===id);const open=!!a&&('tierId' in a?lessonVisible(a)&&(a.isPreview||ownsTier(a.tierId)):a.status==='published');if(!a||!secure()&&!open)throw new UserError('Members only');return '/media/sample-audio.mp3'})
