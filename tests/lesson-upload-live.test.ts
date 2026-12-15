import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// D54 (keeps D24/D47) — a lesson's audio with mocks off, against a fake database. A file comes from a new upload or is
// picked from the library; either way the lesson points at it with audio_file_id, takes its duration, and loses only the
// approval stamp of its old text. Another item's approved transcript of the same file becomes this lesson's draft,
// never its approved text. Nothing deletes a file: not a replacement, not a refused save. The picker pages by keyset.
type Op={table?:string;rpc?:string;args?:unknown;action:'select'|'update'|'insert'|'delete'|'rpc';payload?:unknown;cols?:string;filters:unknown[][];single?:boolean}
type Answer={data?:unknown;error?:{code:string;message:string}|null}
const fake=vi.hoisted(()=>({ops:[] as Op[],deleted:[] as string[],verified:[] as string[],respond:(()=>({})) as (op:Op)=>Answer}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>[],set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('@/lib/rate-limit',()=>({limitCaller:async()=>{},limit:async()=>{}}))
vi.mock('@/lib/r2',()=>({deleteObject:async(key:string)=>{fake.deleted.push(key)}}))
vi.mock('@/lib/backend/uploads',()=>({verifyUpload:async(key:string)=>{fake.verified.push(key);return {key,r2Key:`audio/${key}.mp3`,mime:'audio/mpeg',sizeBytes:1000,durationSeconds:61,audioFileId:NEW_FILE}}}))
vi.mock('@/lib/supabase/service',()=>({serviceClient:()=>{throw new Error('the service role must not be used here')}}))
vi.mock('@/lib/supabase/server',()=>({SESSION_COOKIE_OPTIONS:{},userClient:async()=>{
  const build=(op:Op)=>{
    const b:Record<string,unknown>={}
    for(const m of ['eq','neq','in','is','order','limit'])b[m]=(...a:unknown[])=>{op.filters.push([m,...a]);return b}
    b.select=(cols:string)=>{op.cols=cols;return b}
    b.update=(p:unknown)=>{op.action='update';op.payload=p;return b}
    b.insert=(p:unknown)=>{op.action='insert';op.payload=p;return b}
    b.maybeSingle=()=>{op.single=true;return b}
    b.then=(ok:(v:unknown)=>unknown,no:(e:unknown)=>unknown)=>{fake.ops.push(op);const a=fake.respond(op);return Promise.resolve({data:a.data??(op.single?null:[]),error:a.error??null}).then(ok,no)}
    return b
  }
  return {from:(table:string)=>build({table,action:'select',filters:[]}),rpc:(rpc:string,args?:unknown)=>build({rpc,args,action:'rpc',filters:[]})}
}}))
const NEW_FILE='00000000-0000-4000-c000-0000000000f9',OLD_FILE='00000000-0000-4000-c000-0000000000f1',LIB_FILE='00000000-0000-4000-c000-0000000000f2'
const T='00000000-0000-4000-b000-000000000021',M='00000000-0000-4000-b000-000000000031',L='00000000-0000-4000-b000-000000000041'
const UPLOAD='00000000-0000-4000-8000-0000000000d1'
import {runWith} from '@/lib/services/store'
import * as admin from '@/lib/services/admin'
import {PICK_FILE} from '@/lib/backend/content'
import {BAD_FILE_CURSOR,AUDIO_PAGE} from '@/lib/course-admin'
import type {Role} from '@/lib/types'

/** The lesson as admin_lessons returns it; `other` is another item using the picked file. */
const db={lesson:{id:L,status:'published',tier_id:T,module_id:M,duration_seconds:60,audio_file_id:OLD_FILE as string|null,transcript_draft_md:null as string|null} as Record<string,unknown>|null,
  other:null as null|{id:string;transcript_md:string},updateError:null as null|{code:string;message:string},files:[] as unknown[]}
function respond(op:Op):Answer{
  const has=(col:string,v:unknown)=>op.filters.some(f=>f[0]==='eq'&&f[1]===col&&f[2]===v)
  if(op.table==='course_modules')return {data:{id:M,tier_id:T}}
  if(op.rpc==='admin_lessons'&&has('id',L))return {data:db.lesson}
  if(op.rpc==='admin_lessons'&&op.filters.some(f=>f[1]==='audio_file_id'))return {data:db.other?[db.other]:[]}
  if(op.rpc==='admin_audio_tracks')return {data:[]}
  if(op.table==='audio_files'&&has('id',LIB_FILE))return {data:{id:LIB_FILE,duration_seconds:300}}
  if(op.table==='lessons'&&op.action==='update')return db.updateError?{error:db.updateError}:{data:[{id:L}]}
  if(op.rpc==='admin_audio_files')return {data:db.files}
  return {}
}
const as=<T,>(r:Role,fn:()=>Promise<T>)=>runWith({cookies:{},mockError:false,writes:[],
  actor:{member:{id:`00000000-0000-4000-a000-00000000000${r==='owner'?1:2}`,name:r,email:`${r}@example.org`,role:r,joinedAt:'2026-12-01'},staffSessionFresh:true}},fn)
const base={id:L,tierId:T,moduleId:M,title:'Lesson',summary:'Summary'}
const written=()=>fake.ops.find(o=>o.table==='lessons'&&(o.action==='update'||o.action==='insert'))?.payload as Record<string,unknown>|undefined
beforeEach(()=>{
  fake.ops=[];fake.deleted=[];fake.verified=[];fake.respond=respond
  db.lesson={id:L,status:'published',tier_id:T,module_id:M,duration_seconds:60,audio_file_id:OLD_FILE,transcript_draft_md:null}
  db.other=null;db.updateError=null;db.files=[]
})
afterEach(()=>{vi.restoreAllMocks()})

describe('D54 — a new upload on a live lesson (owner)',()=>{
  it('points the lesson at the new file, takes its duration, clears only the approval stamp, and deletes nothing',async()=>{
    expect((await as('owner',()=>admin.saveLesson({...base,uploadKey:UPLOAD}))).ok).toBe(true)
    expect(written()).toMatchObject({audio_file_id:NEW_FILE,duration_seconds:61,transcript_status:'none',transcript_approved_at:null,transcript_approved_by:null})
    // The approved text stays public until a new approval (D24); r2_key is the database's to fill (0016).
    expect(written()).not.toHaveProperty('transcript_md')
    expect(written()).not.toHaveProperty('transcript_draft_md')
    expect(written()).not.toHaveProperty('r2_key')
    expect(fake.deleted).toEqual([])
  })
  it('a refused write keeps both files',async()=>{
    db.updateError={code:'42501',message:'permission denied'}
    expect((await as('owner',()=>admin.saveLesson({...base,uploadKey:UPLOAD}))).ok).toBe(false)
    expect(fake.deleted).toEqual([])
  })
})

describe('D54 — picking a library file',()=>{
  it('an assistant attaches any file to a draft lesson; the duration is the file’s, not the browser’s',async()=>{
    db.lesson={...db.lesson,status:'draft'}
    expect((await as('assistant',()=>admin.saveLesson({...base,audioFileId:LIB_FILE,durationSeconds:5}))).ok).toBe(true)
    expect(written()).toMatchObject({audio_file_id:LIB_FILE,duration_seconds:300,transcript_status:'none'})
    expect(fake.verified).toEqual([])
  })
  it('another item’s approved transcript of the file becomes this lesson’s draft, never its approved text',async()=>{
    db.lesson={...db.lesson,status:'draft'};db.other={id:'00000000-0000-4000-b000-000000000099',transcript_md:'The words.'}
    expect((await as('assistant',()=>admin.saveLesson({...base,audioFileId:LIB_FILE}))).ok).toBe(true)
    expect(written()).toMatchObject({transcript_draft_md:'The words.',transcript_status:'draft'})
    expect(written()).not.toHaveProperty('transcript_md')
    // Only approved text of OTHER items is looked for.
    const look=fake.ops.find(o=>o.rpc==='admin_lessons'&&o.filters.some(f=>f[1]==='audio_file_id'))!
    expect(look.filters).toEqual(expect.arrayContaining([['eq','audio_file_id',LIB_FILE],['eq','transcript_status','approved'],['neq','id',L]]))
  })
  it('a draft the lesson already has is kept, not replaced by the copy',async()=>{
    db.lesson={...db.lesson,status:'draft',transcript_draft_md:'My own draft'};db.other={id:'x',transcript_md:'The words.'}
    expect((await as('assistant',()=>admin.saveLesson({...base,audioFileId:LIB_FILE}))).ok).toBe(true)
    expect(written()).toMatchObject({transcript_status:'draft'})
    expect(written()).not.toHaveProperty('transcript_draft_md')
  })
  it('a new lesson can start with a library file',async()=>{
    db.lesson=null
    expect((await as('assistant',()=>admin.saveLesson({...base,audioFileId:LIB_FILE}))).ok).toBe(true)
    const insert=fake.ops.find(o=>o.table==='lessons'&&o.action==='insert')!
    expect(insert.payload).toMatchObject({id:L,slug:L,audio_file_id:LIB_FILE,duration_seconds:300})
    expect(insert.payload).not.toHaveProperty('transcript_approved_at')
  })
  it('an assistant cannot change the file of a live lesson: refused before anything is read or verified',async()=>{
    const r=await as('assistant',()=>admin.saveLesson({...base,audioFileId:LIB_FILE}))
    expect(r).toMatchObject({ok:false,error:'forbidden',fieldErrors:{audioFileId:expect.any(String)}})
    const r2=await as('assistant',()=>admin.saveLesson({...base,uploadKey:UPLOAD}))
    expect(r2).toMatchObject({ok:false,error:'forbidden'})
    expect(fake.verified).toEqual([])
    expect(fake.ops.some(o=>o.table==='audio_files'||o.action==='update')).toBe(false)
  })
  it('sending the file a live lesson already has is not a change',async()=>{
    expect((await as('assistant',()=>admin.saveLesson({...base,audioFileId:OLD_FILE}))).ok).toBe(true)
    expect(written()).not.toHaveProperty('audio_file_id')
  })
  it('a file that isn’t in the library is refused',async()=>{
    db.lesson={...db.lesson,status:'draft'}
    expect(await as('owner',()=>admin.saveLesson({...base,audioFileId:'00000000-0000-4000-c000-0000000000ee'}))).toEqual({ok:false,error:PICK_FILE})
  })
  it('an upload and a picked file in one save are refused',async()=>{
    db.lesson={...db.lesson,status:'draft'}
    const r=await as('owner',()=>admin.saveLesson({...base,uploadKey:UPLOAD,audioFileId:LIB_FILE}))
    expect(r.ok).toBe(false)
    expect(fake.verified).toEqual([])
  })
  it('the file can be taken off a draft',async()=>{
    db.lesson={...db.lesson,status:'draft'}
    expect((await as('assistant',()=>admin.saveLesson({...base,audioFileId:null}))).ok).toBe(true)
    expect(written()).toMatchObject({audio_file_id:null,duration_seconds:0})
    expect(fake.deleted).toEqual([])
  })
})

describe('D54 — the picker (listAudioFiles) with mocks off',()=>{
  const row=(i:number)=>({id:`00000000-0000-4000-c000-0000000001${String(i).padStart(2,'0')}`,original_name:`File ${i}.mp3`,mime:'audio/mpeg',bytes:1000,duration_seconds:60,uploaded_by:null,
    uploader_name:'Owner',created_at:`2026-12-${String(20-i).padStart(2,'0')}T10:00:00.000Z`,used_in:i===0?[{kind:'lesson',id:L,title:'Lesson',status:'draft',tier_id:T,module_id:M}]:[]})
  it('asks for one row more than a page, and returns the cursor of the last file shown',async()=>{
    db.files=Array.from({length:AUDIO_PAGE+1},(_,i)=>row(i))
    const r=await as('assistant',()=>admin.listAudioFiles({search:'  breath  '}))
    if(!r.ok)throw new Error(r.error)
    expect(r.data.files).toHaveLength(AUDIO_PAGE)
    expect(r.data.files[0]).toMatchObject({name:'File 0.mp3',usedIn:[{kind:'lesson',id:L,title:'Lesson',tierId:T,moduleId:M}]})
    const call=fake.ops.find(o=>o.rpc==='admin_audio_files')!
    expect(call.args).toEqual({search:'breath',before_at:null,before_id:null,max_rows:AUDIO_PAGE+1})
    const last=r.data.files[AUDIO_PAGE-1]
    expect(r.data.next).toBe(`${last.createdAt}|${last.id}`)
  })
  it('the next page starts after the cursor; the last page has no cursor',async()=>{
    db.files=[row(3)]
    const r=await as('assistant',()=>admin.listAudioFiles({cursor:'2026-12-18T10:00:00.000Z|00000000-0000-4000-c000-000000000102'}))
    expect(r).toMatchObject({ok:true,data:{next:null}})
    expect(fake.ops.find(o=>o.rpc==='admin_audio_files')!.args).toEqual({search:null,before_at:'2026-12-18T10:00:00.000Z',before_id:'00000000-0000-4000-c000-000000000102',max_rows:AUDIO_PAGE+1})
  })
  it('a cursor it didn’t write is refused without a query',async()=>{
    expect(await as('assistant',()=>admin.listAudioFiles({cursor:'not a cursor'}))).toEqual({ok:false,error:BAD_FILE_CURSOR})
    expect(fake.ops).toEqual([])
  })
})

describe('D54 — admin pages load what they show',()=>{
  it('a non-content area doesn’t read the content lists; the dashboard does',async()=>{
    await as('owner',()=>admin.getWorkspace('messages'))
    expect(fake.ops.some(o=>o.rpc==='admin_lessons'||o.rpc==='admin_audio_tracks'||o.table==='course_modules')).toBe(false)
    fake.ops=[]
    await as('owner',()=>admin.getWorkspace(''))
    expect(fake.ops.some(o=>o.rpc==='admin_lessons')).toBe(true)
  })
  it('a module screen reads only that module’s lessons',async()=>{
    fake.respond=op=>op.table==='course_modules'&&op.single?{data:{id:M,tier_id:T,title:'Module',description:'',sort_order:1,status:'draft'}}
      :op.table==='tiers'?{data:[{id:T,slug:'tier-1',name:'One',tagline:'',description_md:'',theme_key:'brown',sort_order:0,status:'draft'}]}:{}
    const r=await as('assistant',()=>admin.getCourseModule(M))
    expect(r).toMatchObject({ok:true,data:{tier:{id:T,label:'Tier 1'},module:{id:M}}})
    expect(fake.ops.find(o=>o.rpc==='admin_lessons')!.filters).toEqual([['eq','module_id',M]])
  })
})
