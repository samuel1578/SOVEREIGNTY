import 'server-only'
import {serviceClient} from '../supabase/service'
import {deleteImagePrefix,deleteObject} from '../r2'
import {originalKey} from '../images'
import {logError} from '../log'

// D53 — the image upload sweep, run by POST /api/cron/images-sweep. Service role (server-only job, D37), idempotent and
// batched: each step handles at most `batch` rows, so a run is short and the next run picks up the rest.
//  1. `pending` past expires_at                          → failed (the upload never finished)
//  2. `processing` claimed more than 15 minutes ago      → failed (finalise died part-way)
//  3. failed rows, and removed profile photos, whose R2 objects are not yet gone: delete originals/<id>, every
//     variants/<id>/ and avatars/<id>/ object, then set cleaned_at. A row whose delete failed keeps cleaned_at null
//     and is tried again next run.
// Site images that were soft-deleted are kept on purpose: their revisions may be restored (D39). The bucket's
// lifecycle rule on originals/ (1 day) is the backstop for an original whose delete failed.
export const STUCK_MINUTES=15
export const SWEEP_BATCH=100
export type SweepResult={expired:number;stuck:number;cleaned:number;failed:number}

type Row={id:string}
const ids=(rows:unknown)=>((rows??[]) as Row[]).map(r=>r.id)

export async function sweepImageUploads(batch=SWEEP_BATCH,now=new Date()):Promise<SweepResult>{
  const db=serviceClient()
  const at=now.toISOString()
  const fail=async(found:{data:unknown;error:{code?:string}|null},status:'pending'|'processing')=>{
    if(found.error)throw new Error(`sweep select ${found.error.code??''}`)
    const list=ids(found.data)
    if(!list.length)return 0
    // Only rows still in the same state: a finalise that just finished is left alone.
    const r=await db.from('media_assets').update({status:'failed'}).in('id',list).eq('status',status)
    if(r.error)throw new Error(`sweep update ${r.error.code??''}`)
    return list.length
  }
  const expired=await fail(await db.from('media_assets').select('id').eq('status','pending').lt('expires_at',at).limit(batch),'pending')
  const stuckBefore=new Date(now.getTime()-STUCK_MINUTES*60_000).toISOString()
  const stuck=await fail(await db.from('media_assets').select('id').eq('status','processing').lt('claimed_at',stuckBefore).limit(batch),'processing')

  const todo=await db.from('media_assets').select('id').is('cleaned_at',null)
    .or('status.eq.failed,and(purpose.eq.avatar,deleted_at.not.is.null)').limit(batch)
  if(todo.error)throw new Error(`sweep select ${todo.error.code??''}`)
  let cleaned=0,failed=0
  for(const id of ids(todo.data)){
    try{
      await deleteObject(originalKey(id),'images')
      await deleteImagePrefix(`variants/${id}/`)
      await deleteImagePrefix(`avatars/${id}/`)
      const r=await db.from('media_assets').update({cleaned_at:new Date().toISOString()}).eq('id',id)
      if(r.error)throw new Error(`sweep stamp ${r.error.code??''}`)
      cleaned++
    }catch(e){failed++;logError('image-sweep',e)}
  }
  return {expired,stuck,cleaned,failed}
}
