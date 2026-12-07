import {beforeEach,describe,expect,it,vi} from 'vitest'
// D47 / SECURITY-REVIEW.md §8 — a lesson's file replaced with mocks off. D24 is kept: the approved text stays public,
// only its approval stamp is cleared, so it must be approved again for the new audio. The old object is deleted only
// after the row points at the new one; a refused write removes the new object instead.
type Op={table?:string;rpc?:string;action:string;payload?:unknown;cols?:string;filters:unknown[][]}
const fake=vi.hoisted(()=>({ops:[] as Op[],deleted:[] as string[],updateError:null as null|{code:string;message:string}}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>[],set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('@/lib/rate-limit',()=>({limitCaller:async()=>{},limit:async()=>{}}))
vi.mock('@/lib/r2',()=>({deleteObject:async(key:string)=>{fake.deleted.push(key)}}))
vi.mock('@/lib/backend/uploads',()=>({verifyUpload:async(key:string)=>({key,r2Key:`audio/${key}.mp3`,mime:'audio/mpeg',sizeBytes:1000,durationSeconds:61})}))
vi.mock('@/lib/supabase/service',()=>({serviceClient:()=>{throw new Error('the service role must not be used here')}}))
vi.mock('@/lib/supabase/server',()=>({SESSION_COOKIE_OPTIONS:{},userClient:async()=>{
  const build=(op:Op)=>{
    const b:Record<string,unknown>={}
    for(const m of ['eq','in','is','order','limit'])b[m]=(...a:unknown[])=>{op.filters.push([m,...a]);return b}
    b.select=(cols:string)=>{op.cols=cols;return b}
    b.update=(p:unknown)=>{op.action='update';op.payload=p;return b}
    b.insert=(p:unknown)=>{op.action='insert';op.payload=p;return b}
    b.maybeSingle=()=>b
    b.then=(ok:(v:unknown)=>unknown,no:(e:unknown)=>unknown)=>{fake.ops.push(op);return Promise.resolve(answer(op)).then(ok,no)}
    return b
  }
  return {from:(table:string)=>build({table,action:'select',filters:[]}),rpc:(rpc:string)=>build({rpc,action:'rpc',filters:[]})}
}}))
const T='00000000-0000-4000-b000-000000000021',M='00000000-0000-4000-b000-000000000031',L='00000000-0000-4000-b000-000000000041'
const UPLOAD='00000000-0000-4000-8000-0000000000d1'
function answer(op:Op){
  if(op.table==='course_modules')return {data:{id:M,tier_id:T},error:null}
  if(op.table==='lessons'&&op.action==='select')return {data:{id:L,status:'published',tier_id:T,module_id:M,duration_seconds:60},error:null}
  if(op.rpc==='admin_lessons')return {data:{id:L,r2_key:'audio/old.mp3',transcript_draft_md:null},error:null}
  if(op.table==='lessons'&&op.action==='update')return fake.updateError?{data:null,error:fake.updateError}:{data:[{id:L}],error:null}
  return {data:null,error:null}
}
import {runWith} from '@/lib/services/store'
import * as admin from '@/lib/services/admin'

const asOwner=<T,>(fn:()=>Promise<T>)=>runWith({cookies:{},mockError:false,writes:[],
  actor:{member:{id:'00000000-0000-4000-a000-000000000001',name:'owner',email:'owner@example.org',role:'owner',joinedAt:'2026-12-01'},staffSessionFresh:true}},fn)
const save=()=>asOwner(()=>admin.saveLesson({id:L,tierId:T,moduleId:M,title:'Lesson',summary:'Summary',uploadKey:UPLOAD}))
beforeEach(()=>{fake.ops=[];fake.deleted=[];fake.updateError=null})

describe('D47 — replacing a live lesson file keeps its approved text (D24)',()=>{
  it('writes the new file, clears only the approval stamp, then deletes the old object',async()=>{
    const r=await save()
    expect(r.ok).toBe(true)
    const update=fake.ops.find(o=>o.table==='lessons'&&o.action==='update')!
    expect(update.payload).toMatchObject({r2_key:`audio/${UPLOAD}.mp3`,mime:'audio/mpeg',size_bytes:1000,duration_seconds:61,
      transcript_status:'none',transcript_approved_at:null,transcript_approved_by:null})
    // The approved text and the draft are not touched: the public page keeps the old text until a new approval.
    expect(update.payload).not.toHaveProperty('transcript_md')
    expect(update.payload).not.toHaveProperty('transcript_draft_md')
    expect(fake.deleted).toEqual(['audio/old.mp3'])
  })
  it('a refused write removes the new object and keeps the old one',async()=>{
    fake.updateError={code:'42501',message:'permission denied'}
    expect((await save()).ok).toBe(false)
    expect(fake.deleted).toEqual([`audio/${UPLOAD}.mp3`])
  })
})
