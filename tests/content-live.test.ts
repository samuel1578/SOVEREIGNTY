import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.5a (D6, D37, D41, D42; R-04, R-05, R-07, F-15) — with mocks off the admin services keep their names,
// signatures and Result<T>, run the same checks, and then write through the signed-in user's Supabase client (never the
// service role, except the contact form's insert). A fake client records every call and answers as the database would.
type Op={table?:string;rpc?:string;args?:unknown;action:'select'|'update'|'insert'|'delete'|'rpc';payload?:unknown;cols?:string;returning?:string;filters:unknown[][];single?:boolean;head?:boolean}
type Answer={data?:unknown;error?:{code:string;message:string}|null;count?:number}
const fake=vi.hoisted(()=>({ops:[] as Op[],service:[] as Op[],respond:(()=>({})) as (op:Op)=>Answer}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>[],set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('@/lib/rate-limit',()=>({limitCaller:async()=>{},limit:async()=>{}}))
vi.mock('@/lib/supabase/server',()=>({SESSION_COOKIE_OPTIONS:{},userClient:async()=>client(fake.ops)}))
vi.mock('@/lib/supabase/service',()=>({serviceClient:()=>client(fake.service)}))
function client(log:Op[]){
  const build=(op:Op)=>{
    const b:Record<string,unknown>={}
    for(const m of ['eq','neq','in','is','order','limit','or','ilike','gte'])b[m]=(...a:unknown[])=>{op.filters.push([m,...a]);return b}
    b.select=(cols:string,o?:{head?:boolean})=>{if(op.action==='select'||op.action==='rpc')op.cols=cols;else op.returning=cols;op.head=o?.head;return b}
    b.update=(p:unknown)=>{op.action='update';op.payload=p;return b}
    b.insert=(p:unknown)=>{op.action='insert';op.payload=p;return b}
    b.delete=()=>{op.action='delete';return b}
    b.maybeSingle=()=>{op.single=true;return b}
    b.then=(ok:(v:unknown)=>unknown,no:(e:unknown)=>unknown)=>{log.push(op);const a=fake.respond(op);return Promise.resolve({data:a.data??(op.single?null:[]),error:a.error??null,count:a.count??null}).then(ok,no)}
    return b
  }
  return {from:(table:string)=>build({table,action:'select',filters:[]}),rpc:(rpc:string,args?:unknown)=>build({rpc,args,action:'rpc',filters:[]})}
}
import {runWith} from '@/lib/services/store'
import * as admin from '@/lib/services/admin'
import * as contact from '@/lib/services/contact'
import * as coaching from '@/lib/services/coaching'
import {TEAM_ONLY} from '@/lib/staff-session'
import type {Result,Role} from '@/lib/types'

const OWNER='00000000-0000-4000-a000-000000000001',ASSISTANT='00000000-0000-4000-a000-000000000002',MEMBER='00000000-0000-4000-a000-000000000003'
const T='00000000-0000-4000-b000-000000000021',M='00000000-0000-4000-b000-000000000031',L='00000000-0000-4000-b000-000000000041'
const ID={owner:OWNER,assistant:ASSISTANT,member:MEMBER} as Record<Role,string>
/** Runs a service as a verified caller inside a fresh request, as withRequest would after resolving them. */
function as<T>(r:Role,fn:()=>Promise<T>):Promise<T>{
  const member={id:ID[r],name:r+' name',email:r+'@example.org',role:r,joinedAt:'2026-12-01'}
  return runWith({cookies:{},mockError:false,writes:[],actor:{member,staffSessionFresh:true}},fn)
}
const writes=()=>fake.ops.filter(o=>o.action==='update'||o.action==='insert'||o.action==='delete')
const answerBy=(map:Record<string,Answer|((op:Op)=>Answer)>)=>(op:Op):Answer=>{
  const key=op.rpc?`rpc:${op.rpc}`:`${op.action}:${op.table}`
  const a=map[key]
  return typeof a==='function'?a(op):a??{}
}
let errorLog:ReturnType<typeof vi.spyOn>
beforeEach(()=>{fake.ops=[];fake.service=[];fake.respond=()=>({});errorLog=vi.spyOn(console,'error').mockImplementation(()=>{})})
afterEach(()=>{vi.restoreAllMocks()})

describe('D37 — admin writes use the signed-in user\'s client',()=>{
  it('content, settings, people and messages never touch the service role',async()=>{
    fake.respond=answerBy({
      'select:course_modules':op=>op.filters.some(f=>f[2]===M)?{data:{id:M,tier_id:T}}:{},
      'update:lessons':{data:[{id:L}]},'update:course_modules':{data:[{id:M}]},'update:audio_categories':{data:[{id:'x'}]},'update:tiers':{data:[{id:T}]},'update:contact_messages':{data:[{id:'x'}]},
      'select:profiles':{data:[{id:OWNER},{id:'00000000-0000-4000-a000-000000000009'}]},
    })
    const calls=[
      ()=>admin.saveModule({id:M,tierId:T,title:'Module',sortOrder:1}),
      ()=>admin.saveLesson({id:L,tierId:T,moduleId:M,title:'Lesson',summary:''}),
      ()=>admin.reorder('lessons',L,L),
      ()=>admin.setTierPrice(T,4900,{name:'Tier'}),
      ()=>admin.saveSiteSettings({'Contact email':'hello@example.org'}),
      ()=>admin.grantAccess(MEMBER,T),
      ()=>coaching.saveCoachingSettings({calLink:'',introMd:'',sessionLength:'',location:'',cancellationPolicy:''}),
      ()=>contact.setMessageStatus('00000000-0000-4000-b000-000000000061','read'),
    ]
    for(const call of calls)expect(await as('owner',call),call.toString()).toMatchObject({ok:true})
    expect(writes().length).toBeGreaterThan(0)
    expect(fake.service).toEqual([])
  })
  it('D14 — the contact form is the one insert through the service role, after the checks',async()=>{
    const r=await contact.sendContactMessage({name:'Ann',email:'ann@example.org',topic:'General question',message:'Hello there, a question.'})
    expect(r).toEqual({ok:true,data:null})
    expect(fake.service).toMatchObject([{table:'contact_messages',action:'insert',payload:{name:'Ann',email:'ann@example.org'}}])
    expect(fake.ops).toEqual([])
    fake.service=[]
    await contact.sendContactMessage({name:'Bot',email:'bot@example.org',topic:'General question',message:'Spam spam spam spam',website:'x'})
    expect(fake.service).toEqual([])
  })
})

describe('roles are checked before the database is asked',()=>{
  it('a member is refused every admin action without a query; the assistant every owner-only one',async()=>{
    expect(await as('member',()=>admin.saveModule({id:M,tierId:T,title:'x',sortOrder:1}))).toEqual({ok:false,error:TEAM_ONLY})
    for(const fn of [()=>admin.setStatus(L,'published'),()=>admin.setTierStatus(T,'published'),()=>admin.removeStaff(OWNER),()=>admin.saveSiteSettings({}),()=>admin.listActivity()] as (()=>Promise<Result<unknown>>)[])
      expect(await as('assistant',fn)).toEqual({ok:false,error:TEAM_ONLY})
    expect(fake.ops).toEqual([])
  })
})

describe('R-07 — status is never part of a save',()=>{
  it('saveModule and saveCategory refuse a status, even from the owner',async()=>{
    for(const fn of [()=>admin.saveModule({id:M,tierId:T,title:'x',sortOrder:1,status:'published'} as never),
      ()=>admin.saveCategory({id:M,title:'x',slug:'x',description:'',sortOrder:1,status:'published'} as never)]){
      const r=await as('owner',fn)
      expect(r).toMatchObject({ok:false,fieldErrors:{status:'This field is not accepted.'}})
    }
    expect(fake.ops).toEqual([])
  })
  it('the owner changes status with setStatus; a lesson needs an approved transcript and a file first',async()=>{
    let approved=false,file:string|null='00000000-0000-4000-c000-000000000001'
    fake.respond=answerBy({
      'select:lessons':op=>op.filters.some(f=>f[2]===L)?{data:{id:L}}:{},
      // D54 — "has audio" is a library file (audio_file_id), not r2_key.
      'rpc:admin_lessons':()=>({data:{title:'Lesson',audio_file_id:file,transcript_status:approved?'approved':'draft'}}),
      'update:lessons':{data:[{id:L}]},
    })
    expect(await as('owner',()=>admin.setStatus(L,'published'))).toEqual({ok:false,error:'A lesson needs a title, audio and an approved transcript before it can be published.'})
    approved=true;file=null
    expect(await as('owner',()=>admin.setStatus(L,'published'))).toEqual({ok:false,error:'A lesson needs a title, audio and an approved transcript before it can be published.'})
    file='00000000-0000-4000-c000-000000000001'
    expect(await as('owner',()=>admin.setStatus(L,'published'))).toMatchObject({ok:true})
    expect(writes()).toMatchObject([{table:'lessons',action:'update',payload:{status:'published'}}])
  })
})

describe('tier controls (owner only)',()=>{
  it('publishing needs a price and a published lesson; unpublish and archive do not',async()=>{
    let price:string|null=null,lessons=0
    fake.respond=answerBy({'select:tiers':()=>({data:{id:T,active_price_id:price}}),'select:lessons':()=>({count:lessons}),'update:tiers':{data:[{id:T}]}})
    expect(await as('owner',()=>admin.setTierStatus(T,'published'))).toEqual({ok:false,error:'Set a price and publish at least one lesson before this tier can go live.'})
    price='p1';lessons=1
    for(const s of ['published','draft','archived'] as const)expect(await as('owner',()=>admin.setTierStatus(T,s))).toMatchObject({ok:true})
    expect(writes().map(o=>(o.payload as {status:string}).status)).toEqual(['published','draft','archived'])
  })
})

describe('R-05 — approval approves the stored draft by version',()=>{
  beforeEach(()=>{fake.respond=answerBy({'select:lessons':op=>op.filters.some(f=>f[2]===L)?{data:{id:L,status:'draft'}}:{}})})
  it('without a version it is refused before the database is asked',async()=>{
    expect(await as('assistant',()=>admin.approveTranscript(L,'text'))).toMatchObject({ok:false,error:expect.stringContaining('Reload the page')})
    expect(fake.ops.filter(o=>o.rpc)).toEqual([])
  })
  it('calls approve_transcript with the version, never the text; a stale version gets a plain message',async()=>{
    const V='2026-12-05T10:00:00.123456+00:00'
    expect(await as('assistant',()=>admin.approveTranscript(L,'text the client sent',V))).toMatchObject({ok:true})
    expect(fake.ops.find(o=>o.rpc)).toMatchObject({rpc:'approve_transcript',args:{kind:'lessons',item:L,version:V}})
    expect(JSON.stringify(fake.ops)).not.toContain('text the client sent')
    fake.respond=answerBy({'select:lessons':{data:{id:L,status:'draft'}},'rpc:approve_transcript':{error:{code:'RT409',message:'This transcript changed since you opened it.'}}})
    expect(await as('assistant',()=>admin.approveTranscript(L,'x',V))).toEqual({ok:false,error:'This transcript changed since you opened it. Reload the page and review it again.',code:'conflict'})
  })
  it('D43 — a save is made over the loaded version (the raw string) and returns the new one',async()=>{
    const V='2026-12-05T10:00:00.123456+00:00'
    fake.respond=answerBy({'select:lessons':{data:{id:L,status:'draft'}},'update:lessons':{data:[{id:L,updated_at:'2026-12-05T11:00:00.654321+00:00'}]}})
    expect(await as('assistant',()=>admin.saveTranscript(L,'draft',V))).toEqual({ok:true,data:'2026-12-05T11:00:00.654321+00:00'})
    expect(writes()).toMatchObject([{table:'lessons',payload:{transcript_draft_md:'draft',transcript_status:'draft'}}])
    expect(writes()[0].filters).toContainEqual(['eq','updated_at',V])
  })
  it('D43 — a stale save is refused, and nothing is stored',async()=>{
    fake.respond=answerBy({'select:lessons':{data:{id:L,status:'draft'}},'update:lessons':{data:[]}})
    expect(await as('assistant',()=>admin.saveTranscript(L,'mine','2026-12-05T10:00:00.123456+00:00'))).toEqual({ok:false,error:'This transcript changed since you opened it. Reload the page and review it again.',code:'conflict'})
  })
  it('D43 — without a version (a screen that never loaded one) the save is refused before writing',async()=>{
    fake.respond=answerBy({'select:lessons':{data:{id:L,status:'draft'}}})
    expect(await as('assistant',()=>admin.saveTranscript(L,'x'))).toMatchObject({ok:false,error:expect.stringContaining('Reload the page')})
    expect(writes()).toEqual([])
  })
  it('D43 — after a reload (the current version) the save goes through, and the approval uses the version it returned',async()=>{
    let stored='2026-12-05T12:00:00.000001+00:00'
    fake.respond=answerBy({'select:lessons':{data:{id:L,status:'draft'}},
      'update:lessons':op=>op.filters.some(f=>f[1]==='updated_at'&&f[2]===stored)?{data:[{id:L,updated_at:(stored='2026-12-05T12:00:01.000002+00:00')}]}:{data:[]}})
    expect(await as('assistant',()=>admin.saveTranscript(L,'old screen','2026-12-05T09:00:00+00:00'))).toMatchObject({ok:false})
    const saved=await as('assistant',()=>admin.saveTranscript(L,'reloaded','2026-12-05T12:00:00.000001+00:00'))
    expect(saved).toEqual({ok:true,data:'2026-12-05T12:00:01.000002+00:00'})
    expect(await as('assistant',()=>admin.approveTranscript(L,'reloaded',saved.ok?saved.data:undefined))).toMatchObject({ok:true})
    expect(fake.ops.find(o=>o.rpc==='approve_transcript')?.args).toMatchObject({version:'2026-12-05T12:00:01.000002+00:00'})
  })
  it('the assistant can\'t save the transcript of live content (F-02), checked before writing',async()=>{
    fake.respond=answerBy({'select:lessons':{data:{id:L,status:'published'}}})
    expect(await as('assistant',()=>admin.saveTranscript(L,'x','2026-12-05T10:00:00+00:00'))).toEqual({ok:false,error:'Only the owner can change the transcript of live content.'})
    expect(writes()).toEqual([])
  })
})

describe('reorder runs in one transaction',()=>{
  it('one RPC call, nothing else written',async()=>{
    expect(await as('assistant',()=>admin.reorder('modules',M,'00000000-0000-4000-b000-000000000032'))).toMatchObject({ok:true})
    expect(fake.ops).toMatchObject([{rpc:'reorder_content',args:{kind:'modules',moved:M,target:'00000000-0000-4000-b000-000000000032'}}])
  })
})

describe('R-04 — settings merge',()=>{
  it('only the fields sent are written, one merge per setting',async()=>{
    expect(await as('owner',()=>admin.saveSiteSettings({'Default SEO title':'Title'}))).toMatchObject({ok:true})
    expect(fake.ops).toEqual([expect.objectContaining({rpc:'merge_site_setting',args:{setting:'seo_defaults',patch:{title:'Title'}}})])
  })
  it('the assistant\'s coaching save carries no price, so the owner\'s price stays',async()=>{
    expect(await as('assistant',()=>coaching.saveCoachingSettings({calLink:'',introMd:'Intro',sessionLength:'1h',location:'Online',cancellationPolicy:'24h'}))).toMatchObject({ok:true})
    expect((fake.ops[0].args as {patch:object}).patch).not.toHaveProperty('pricePence')
  })
})

describe('F-15 — the team',()=>{
  it('the owner can\'t remove herself or the last owner; removing someone is one call that also ends their sessions',async()=>{
    fake.respond=answerBy({'select:profiles':{data:[{id:OWNER}]}})
    expect(await as('owner',()=>admin.removeStaff(OWNER))).toEqual({ok:false,error:'You can\'t remove yourself from the team.'})
    const other='00000000-0000-4000-a000-000000000008'
    fake.respond=answerBy({'select:profiles':{data:[{id:other}]}})
    expect(await as('owner',()=>admin.removeStaff(other))).toEqual({ok:false,error:'The last owner can\'t be removed.'})
    fake.respond=answerBy({'select:profiles':{data:[{id:OWNER}]}})
    expect(await as('owner',()=>admin.removeStaff(ASSISTANT))).toMatchObject({ok:true})
    expect(fake.ops.filter(o=>o.rpc)).toMatchObject([{rpc:'remove_staff',args:{target:ASSISTANT}}])
  })
  it('the database\'s last-owner refusal reaches the screen in plain words',async()=>{
    fake.respond=answerBy({'select:profiles':{data:[{id:OWNER},{id:'00000000-0000-4000-a000-000000000008'}]},'rpc:remove_staff':{error:{code:'42501',message:'The last owner can\'t be removed.'}}})
    expect(await as('owner',()=>admin.removeStaff('00000000-0000-4000-a000-000000000008'))).toEqual({ok:false,error:'The last owner can\'t be removed.'})
  })
  it('D42 — adding an assistant needs an existing account, and changes the role through set_role',async()=>{
    expect(await as('owner',()=>admin.inviteAssistant('Sam','sam@example.org'))).toMatchObject({ok:false,error:expect.stringContaining('sign up on the website first')})
    fake.respond=answerBy({'select:profiles':{data:{id:MEMBER,role:'member'}}})
    expect(await as('owner',()=>admin.inviteAssistant('Sam','sam@example.org'))).toMatchObject({ok:true})
    expect(fake.ops.find(o=>o.rpc)).toMatchObject({rpc:'set_role',args:{target:MEMBER,new_role:'assistant'}})
  })
})

describe('database errors become plain sentences; SQL never leaks',()=>{
  const cases:[string,string,string][]=[
    ['42501','new row violates row-level security policy for table "lessons"','Only the owner can do this.'],
    ['23505','duplicate key value violates unique constraint "lessons_tier_slug_key"','Another lesson in this tier already uses this address.'],
    ['23503','insert or update on table "lessons" violates foreign key constraint "lessons_module_id_fkey"','Nothing here yet.'],
    ['23514','new row for relation "lessons" violates check constraint "lessons_title_check"','Some of these details are not valid. Check them and try again.'],
  ]
  for(const [code,message,shown] of cases)it(`${code} → "${shown}"`,async()=>{
    fake.respond=answerBy({'select:course_modules':{data:{id:M,tier_id:T}},'insert:lessons':{error:{code,message}}})
    const r=await as('owner',()=>admin.saveLesson({id:L,tierId:T,moduleId:M,title:'Lesson',summary:''}))
    expect(r).toEqual({ok:false,error:shown})
  })
  it('anything else is "Something went wrong" with a reference; the log has the code, not the SQL',async()=>{
    fake.respond=answerBy({'rpc:reorder_content':{error:{code:'XX000',message:'internal error in relation "lessons" near select * from'}}})
    const r=await as('owner',()=>admin.reorder('lessons',L,L))
    expect(r).toMatchObject({ok:false,error:expect.stringMatching(/^Something went wrong on our side\. Please try again\. \(Reference [0-9a-f]{8}\)$/)})
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain('select * from')
  })
})

describe('activity (owner only, no personal data from the database)',()=>{
  it('rows are named from the team and the content the owner already sees',async()=>{
    fake.respond=answerBy({
      'rpc:admin_activity_page':{data:[{id:9,actor:ASSISTANT,action:'update',table_name:'lessons',row_id:L,fields:['status'],created_at:'2026-12-05T10:00:00Z'},
        {id:8,actor:null,action:'insert',table_name:'tier_prices',row_id:'p1',fields:['unit_amount'],created_at:'2026-12-05T09:00:00Z'}]},
      'rpc:admin_lessons':{data:[{id:L,module_id:M,tier_id:T,slug:'one',title:'Lesson one',summary:'',duration_seconds:0,is_preview:false,sort_order:0,status:'draft',transcript_status:'none',updated_at:'x'}]},
      'select:profiles':{data:[{id:ASSISTANT,email:'a@example.org',full_name:'Alex',preferred_name:null,role:'assistant',created_at:'2026-12-01T00:00:00Z',marketing:false}]},
    })
    const r=await as('owner',()=>admin.listActivity())
    expect(r).toEqual({ok:true,data:{rows:[
      {id:'9',actorName:'Alex',action:'Status',target:'Lesson one',createdAt:'2026-12-05T10:00:00Z'},
      {id:'8',actorName:'System',action:'Price',target:'Price',createdAt:'2026-12-05T09:00:00Z'},
    ],next:null}})
    // 0015: keyset by (created_at, id), read in batches; the first page has no cursor.
    expect(fake.ops.find(o=>o.rpc==='admin_activity_page')?.args).toEqual({max_rows:100})
  })
  it('a cursor becomes before_at and before_id; a cursor the log never gave is refused before any read',async()=>{
    fake.respond=answerBy({'rpc:admin_activity_page':{data:[]},'rpc:admin_lessons':{data:[]},'select:profiles':{data:[]}})
    expect(await as('owner',()=>admin.listActivity({cursor:'2026-12-05T09:00:00Z|8'}))).toEqual({ok:true,data:{rows:[],next:null}})
    expect(fake.ops.find(o=>o.rpc==='admin_activity_page')?.args).toEqual({max_rows:100,before_at:'2026-12-05T09:00:00Z',before_id:8})
    fake.ops.length=0
    for(const cursor of ['nonsense','2026-12-05T09:00:00Z|abc','2026-12-05T09:00:00Z|1;drop'])
      expect(await as('owner',()=>admin.listActivity({cursor}))).toMatchObject({ok:false,error:'This list has changed. Start again from the newest activity.'})
    expect(fake.ops.some(o=>o.rpc==='admin_activity_page')).toBe(false)
  })
  it('the date filter "to" starts the read at the next UTC midnight',async()=>{
    fake.respond=answerBy({'rpc:admin_activity_page':{data:[]},'rpc:admin_lessons':{data:[]},'select:profiles':{data:[]}})
    await as('owner',()=>admin.listActivity({to:'2026-12-05'}))
    expect(fake.ops.find(o=>o.rpc==='admin_activity_page')?.args).toEqual({max_rows:100,before_at:'2026-12-06T00:00:00.000Z'})
  })
})
