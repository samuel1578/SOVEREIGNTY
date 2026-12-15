import 'server-only'
import type {z} from 'zod'
import type {SaveName} from '../schemas/admin'
import {isOwner} from './store'
import {UserError,forbidden} from './errors'

// SECURITY-REVIEW.md F-01 / F-03 — which fields each role may write, for every admin save.
const ownerOnlySave={assistant:[] as readonly string[]}
export const WRITABLE:Record<SaveName,{assistant:readonly string[];owner:readonly string[]}>={
  // D54 — staff with content rights may attach any library file; on a live item checkLive keeps that the owner's.
  saveAudio:{assistant:['title','description','categoryId','coverAlt','uploadKey','audioFileId','durationSeconds'],owner:['title','description','categoryId','coverAlt','uploadKey','audioFileId','durationSeconds']},
  saveLesson:{assistant:['id','tierId','moduleId','title','summary','sortOrder','uploadKey','audioFileId','durationSeconds'],owner:['id','tierId','moduleId','title','summary','sortOrder','isPreview','uploadKey','audioFileId','durationSeconds']},
  saveModule:{assistant:['id','tierId','title','description','sortOrder'],owner:['id','tierId','title','description','sortOrder']},
  saveCategory:{assistant:['id','title','slug','description','sortOrder'],owner:['id','title','slug','description','sortOrder']},
  setTierPrice:{...ownerOnlySave,owner:['name','tagline','descriptionMd']},
  saveSiteSettings:{...ownerOnlySave,owner:['Contact email','Social links','Default SEO title','Default SEO description']},
  saveCoachingSettings:{assistant:['calLink','introMd','sessionLength','location','cancellationPolicy'],owner:['calLink','introMd','sessionLength','pricePence','location','cancellationPolicy']},
}
/** Never writable by an assistant in any save, even where the save doesn't have the field: the refusal names it.
 *  Images change only through lib/services/media.ts, transcripts and status only through their own actions. */
export const OWNER_ONLY=['status','publishedAt','archived','hidden','isPreview','free','locked','price','pricePence','currency','coverUrl','image','imageUrl','src','assetId','transcriptMd','transcriptDraftMd','transcriptStatus'] as const

const keysOf=(v:unknown)=>typeof v==='object'&&v!==null?Object.keys(v):[]
/** Refuses an assistant's save that carries a field only the owner may write. */
export function checkFields(save:SaveName,input:unknown){
  if(isOwner())return
  const {assistant,owner}=WRITABLE[save],bad=keysOf(input).filter(k=>!assistant.includes(k)&&(owner.includes(k)||(OWNER_ONLY as readonly string[]).includes(k)))
  if(bad.length)throw forbidden(bad)
}
/** Refuses an assistant's change to fields that decide where, or whether, live content shows. Unchanged values pass. */
export function checkLive(live:boolean,current:object,next:object,fields:readonly string[]){
  if(isOwner()||!live)return
  const was=new Map<string,unknown>(Object.entries(current)),now=new Map<string,unknown>(Object.entries(next))
  const bad=fields.filter(f=>now.get(f)!==undefined&&now.get(f)!==was.get(f))
  if(bad.length)throw forbidden(bad,'Only the owner can change this on live content.')
}
/** Parses the arguments of an action. Call it after the role check, so a stranger learns nothing about the shape. */
export function valid<S extends z.ZodType>(schema:S,args:unknown):z.output<S>{
  const r=schema.safeParse(args)
  if(r.success)return r.data
  const fields:Record<string,string>={}
  for(const i of r.error.issues){
    if(i.code==='unrecognized_keys')for(const k of i.keys)fields[k]='This field is not accepted.'
    else fields[i.path.map(String).filter(p=>!/^\d+$/.test(p)).join('.')||'value']='Please check this value.'
  }
  throw new UserError('Some of these details are not valid. Check them and try again.',fields)
}
