import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.5c (D7, D26, D37, D46) — the catalogue and member reads with mocks off. Public reads use the anon
// client (cookie-less, cacheable) and a fixed number of queries per area; member reads use the signed-in user's client
// and are filtered by their id; nothing uses the service role. A failed public read is cached for a minute and shown as
// an error, never as sample data. A fake client records each call and answers as the database would.
type Op={table?:string;rpc?:string;args?:unknown;cols?:string;filters:unknown[][];via:'user'|'anon'}
type Answer={data?:unknown;error?:{code:string;message:string}|null}
const fake=vi.hoisted(()=>({ops:[] as Op[],respond:(()=>({})) as (op:Op)=>Answer,service:0,life:[] as string[],tags:[] as string[]}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>[],set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('next/cache',()=>({cacheLife:(p:string)=>{fake.life.push(p)},cacheTag:(...t:string[])=>{fake.tags.push(...t)},updateTag:()=>{}}))
vi.mock('@/lib/supabase/server',()=>({SESSION_COOKIE_OPTIONS:{},userClient:async()=>client('user')}))
vi.mock('@/lib/supabase/anon',()=>({anonClient:()=>client('anon')}))
vi.mock('@/lib/supabase/service',()=>({serviceClient:()=>{fake.service++;return client('user')}}))
function client(via:Op['via']){
  const build=(op:Op)=>{
    const b:Record<string,unknown>={}
    for(const f of ['eq','in','is','neq','gt','order','limit'])b[f]=(...a:unknown[])=>{op.filters.push([f,...a]);return b}
    b.select=(cols:string)=>{op.cols=cols;return b}
    b.then=(ok:(v:unknown)=>unknown,no:(e:unknown)=>unknown)=>{fake.ops.push(op);const a=fake.respond(op);return Promise.resolve({data:a.data??[],error:a.error??null}).then(ok,no)}
    return b
  }
  return {from:(table:string)=>build({table,filters:[],via}),rpc:(rpc:string,args?:unknown)=>build({rpc,args,filters:[],via})}
}
import {runWith} from '@/lib/services/store'
import * as catalog from '@/lib/services/catalog'
import * as courses from '@/lib/services/courses'
import * as audio from '@/lib/services/audio'
import * as member from '@/lib/services/member'
import {getPublicTiers,getPublicCatalogue} from '@/lib/services/public'

const U=(n:number)=>`00000000-0000-4000-a000-${String(n).padStart(12,'0')}`
const ME=U(900)
const tierRow=(n:number,status='published',price:number|null=4900)=>({id:U(n),slug:`tier-${n}`,name:`Name ${n}`,tagline:'t',description_md:'d',theme_key:'brown',sort_order:n,status,tier_prices:price===null?[]:[{unit_amount:price}]})
const outline=(id:number,tier:number,o:Partial<{is_preview:boolean;has_transcript:boolean;module:number;status:string}>={})=>({id:U(id),module_id:U(o.module??10+tier),tier_id:U(tier),slug:`lesson-${id}`,title:`L${id}`,summary:'',duration_seconds:60,is_preview:o.is_preview??false,sort_order:id,status:o.status??'published',has_transcript:o.has_transcript??false})
const db={
  tiers:[tierRow(1),tierRow(2)],
  lessons:[outline(101,1,{is_preview:true,has_transcript:true}),outline(102,1),outline(201,2)],
  modules:[{id:U(11),tier_id:U(1),title:'M1',description:'',sort_order:0,status:'published'}],
  categories:[{id:U(31),slug:'category-1',title:'C1',description:'',sort_order:0,status:'published',audio_tracks:[
    {id:U(41),category_id:U(31),slug:'track',title:'Track',description:'',transcript_md:'Approved',duration_seconds:90,cover_alt:null,status:'published',published_at:null,sort_order:0}]}],
}
/** The database as anon and as the member who owns tier 3 (archived) and tier 1. */
function answer(op:Op):Answer{
  if(op.rpc==='tier_addresses')return {data:['tier-1','tier-2','tier-3']}
  if(op.rpc==='lesson_transcript')return {data:(op.args as {lesson:string}).lesson===U(101)?'Preview text':op.via==='user'?'Owned text':null}
  switch(op.table){
    case 'tiers':return {data:db.tiers}
    case 'lessons_public':return {data:op.cols==='tier_id,duration_seconds'?db.lessons.map(l=>({tier_id:l.tier_id,duration_seconds:l.duration_seconds})):db.lessons.filter(l=>op.filters.some(f=>f[0]==='eq'&&f[1]==='tier_id'&&f[2]===l.tier_id)||op.filters.some(f=>f[0]==='in'&&(f[2] as string[]).includes(l.tier_id)))}
    case 'course_modules':return {data:op.filters.some(f=>f[0]==='in')?[...db.modules,{id:U(13),tier_id:U(3),title:'M3',description:'',sort_order:0,status:'published'}]:db.modules}
    case 'audio_categories':return {data:db.categories}
    case 'entitlements':return {data:op.cols?.includes('!inner')?(op.filters.some(f=>f[1]==='tiers.slug'&&(f[2]==='tier-1'||f[2]==='tier-3'))?[{tier_id:U(1)}]:[]):
      op.cols==='tier_id'?[{tier_id:U(1)},{tier_id:U(3)}]:[{tier_id:U(1),tiers:tierRow(1)},{tier_id:U(3),tiers:tierRow(3,'archived')}]}
    case 'lesson_progress':return {data:[{lesson_id:U(102),position_seconds:30,completed_at:null,updated_at:'2026-12-01'}]}
    case 'purchases':return {data:[{amount_total:4900,created_at:'2026-12-01T10:00:00Z',status:'paid',tiers:{name:'Name 1'}}]}
  }
  return {}
}
const visitor=<T,>(fn:()=>Promise<T>)=>runWith({cookies:{},mockError:false,writes:[],actor:null},fn)
const signedIn=<T,>(fn:()=>Promise<T>)=>runWith({cookies:{},mockError:false,writes:[],actor:{member:{id:ME,name:'m',email:'m@example.org',role:'member',joinedAt:'2026-12-01'},staffSessionFresh:false}},fn)
const count=(via:Op['via'])=>fake.ops.filter(o=>o.via===via).length
beforeEach(()=>{fake.ops=[];fake.service=0;fake.life=[];fake.tags=[];fake.respond=answer;vi.spyOn(console,'error').mockImplementation(()=>{})})
afterEach(()=>{vi.restoreAllMocks();expect(fake.service).toBe(0)})

describe('public catalogue (anon, cached)',()=>{
  it('tiers: 2 queries as anon, with the active price embedded; tagged tiers and each tier:<slug>',async()=>{
    const r=await catalog.catalogTiers()
    expect(r.ok&&r.data.map(t=>[t.key,t.label,t.pricePence,t.lessonCount])).toEqual([['tier-1','Tier 1',4900,2],['tier-2','Tier 2',4900,1]])
    expect(fake.ops.map(o=>[o.via,o.table])).toEqual([['anon','tiers'],['anon','lessons_public']])
    expect(fake.ops[0].cols).toContain('tier_prices!tier_prices_tier_id_fkey(unit_amount)')
    expect(fake.ops[0].filters).toContainEqual(['eq','tier_prices.is_active',true])
    expect(fake.tags).toEqual(expect.arrayContaining(['catalog','tiers','tier:tier-1','tier:tier-2']))
    expect(fake.life).toEqual(['content'])
  })
  it('one tier: 2 more queries filtered by the tier; outlines say whether a transcript exists and carry no text',async()=>{
    const r=await catalog.catalogTier('tier-1')
    expect(fake.ops.map(o=>o.table)).toEqual(['tiers','lessons_public','course_modules','lessons_public'])
    expect(fake.ops.slice(2).every(o=>o.via==='anon'&&o.filters.some(f=>f[0]==='eq'&&f[1]==='tier_id'&&f[2]===U(1)))).toBe(true)
    expect(fake.ops[3].cols).not.toContain('transcript_md')
    expect(r.ok&&r.data?.lessons.map(l=>[l.slug,l.transcriptStatus,l.transcriptMd])).toEqual([['lesson-101','approved',undefined],['lesson-102','none',undefined]])
    expect(fake.tags).toContain('tier:tier-1')
  })
  it('an unknown or archived slug is not public: null, with no content query',async()=>{
    const r=await catalog.catalogTier('tier-3')
    expect(r).toEqual({ok:true,data:null})
    expect(fake.ops.map(o=>o.table)).toEqual(['tiers','lessons_public'])
  })
  it('audio: 1 query, tracks embedded with approved transcripts; tagged audio and each category:<slug>',async()=>{
    const r=await catalog.catalogAudio()
    expect(fake.ops.map(o=>[o.via,o.table])).toEqual([['anon','audio_categories']])
    expect(fake.ops[0].cols).toContain('audio_tracks(')
    expect(r.ok&&r.data.audio.map(a=>[a.slug,a.transcriptMd])).toEqual([['track','Approved']])
    expect(fake.tags).toEqual(expect.arrayContaining(['catalog','audio','category:category-1']))
  })
  it('tier addresses (published and archived, for the route 404) are one rpc as anon, tagged tiers',async()=>{
    expect(await catalog.catalogTierAddresses()).toEqual({ok:true,data:['tier-1','tier-2','tier-3']})
    expect(fake.ops).toEqual([{rpc:'tier_addresses',filters:[],via:'anon'}])
    expect(fake.tags).toEqual(expect.arrayContaining(['catalog','tiers']))
  })
  it('a preview transcript comes through lesson_transcript() as anon',async()=>{
    expect(await catalog.catalogPreviewTranscript('tier-1',U(101))).toEqual({ok:true,data:'Preview text'})
    expect(fake.ops).toEqual([{rpc:'lesson_transcript',args:{lesson:U(101)},filters:[],via:'anon'}])
  })
})

describe('a failed read',()=>{
  beforeEach(()=>{fake.respond=()=>({error:{code:'08006',message:'connection failure'}})})
  it('is cached for a minute and returned as failed, with a logged reference',async()=>{
    expect(await catalog.catalogTiers()).toEqual({ok:false})
    expect(fake.life).toEqual(['minutes'])
    expect(console.error).toHaveBeenCalled()
  })
  it('the services show their error state, never sample data',async()=>{
    for(const r of [await visitor(()=>courses.listTiers()),await visitor(()=>courses.getTier('tier-1')),await visitor(()=>audio.listAudio())])expect(r.ok).toBe(false)
  })
  it('the server-component reads fall back to empty, so static params keep their placeholder',async()=>{
    expect(await getPublicTiers()).toEqual([])
    expect(await getPublicCatalogue()).toEqual({audio:[],categories:[]})
  })
})

describe('the services with mocks off',()=>{
  it('a visitor: public tiers only, no member query; a paid lesson has no transcript and no rpc',async()=>{
    const t=await visitor(()=>courses.listTiers())
    expect(t.ok&&t.data.map(x=>x.key)).toEqual(['tier-1','tier-2'])
    expect(count('user')).toBe(0)
    fake.ops=[]
    const l=await visitor(()=>courses.getLesson('tier-1','lesson-102'))
    expect(l.ok&&l.data).toMatchObject({slug:'lesson-102',moduleTitle:'M1'})
    expect(l.ok&&l.data&&'transcriptMd' in l.data).toBe(false)
    expect(fake.ops.some(o=>o.rpc)).toBe(false)
    expect(await visitor(()=>courses.getTier('tier-3'))).toEqual({ok:true,data:undefined})
  })
  it('a preview lesson has its transcript for anyone',async()=>{
    const l=await visitor(()=>courses.getLesson('tier-1','lesson-101'))
    expect(l.ok&&l.data?.transcriptMd).toBe('Preview text')
  })
  it('an owner: the paid transcript through lesson_transcript() with their own session',async()=>{
    const l=await signedIn(()=>courses.getLesson('tier-1','lesson-102'))
    expect(l.ok&&l.data?.transcriptMd).toBe('Owned text')
    expect(fake.ops.filter(o=>o.rpc)).toEqual([{rpc:'lesson_transcript',args:{lesson:U(102)},filters:[],via:'user'}])
  })
  it('an owner of an archived tier still sees it (D26), read with their session; a visitor does not',async()=>{
    const t=await signedIn(()=>courses.listTiers())
    expect(t.ok&&t.data.map(x=>[x.key,x.status])).toEqual([['tier-1','published'],['tier-2','published'],['tier-3','archived']])
    const g=await signedIn(()=>courses.getTier('tier-3'))
    expect(g.ok&&g.data?.key).toBe('tier-3')
    expect(fake.ops.filter(o=>o.table==='entitlements').every(o=>o.via==='user'&&o.filters.some(f=>f[1]==='user_id'&&f[2]===ME))).toBe(true)
  })
})

describe('member reads (the user\'s client, never cached)',()=>{
  it('my library: owned tiers, archived included, with visible lessons and progress; 4 queries',async()=>{
    const r=await signedIn(()=>member.getLibrary())
    expect(r.ok&&r.data.map(t=>[t.key,t.status,t.publishedCount,t.percent])).toEqual([['tier-1','published',2,25],['tier-3','archived',0,0]])
    expect(fake.ops.map(o=>[o.via,o.table])).toEqual([['user','entitlements'],['user','course_modules'],['user','lessons_public'],['user','lesson_progress']])
    expect(fake.ops[3].filters).toContainEqual(['eq','user_id',ME])
    expect(fake.life).toEqual([])
  })
  it('entitlement, progress, continue listening and purchases go to the member\'s own rows',async()=>{
    expect(await signedIn(()=>member.getEntitlement('tier-1'))).toEqual({ok:true,data:true})
    expect(await signedIn(()=>member.getEntitlement('tier-2'))).toEqual({ok:true,data:false})
    const p=await signedIn(()=>member.getProgress(U(102)))
    expect(p.ok&&p.data.positionSeconds).toBe(30)
    const c=await signedIn(()=>member.listPurchases())
    expect(c.ok&&c.data).toHaveLength(1)
    expect(fake.ops.every(o=>o.via==='user'&&o.filters.some(f=>f[1]==='user_id'&&f[2]===ME))).toBe(true)
    expect(fake.life).toEqual([])
  })
  it('a tier’s progress is one query for all its lessons, in the order asked',async()=>{
    const r=await signedIn(()=>member.listProgress([U(101),U(102)]))
    expect(r.ok&&r.data.map(p=>p.positionSeconds)).toEqual([0,30])
    expect(fake.ops.map(o=>o.table)).toEqual(['lesson_progress'])
  })
  it('signed out: empty answers and no query',async()=>{
    expect(await visitor(()=>member.getLibrary())).toEqual({ok:true,data:[]})
    expect(await visitor(()=>member.getEntitlement('tier-1'))).toEqual({ok:true,data:false})
    expect(await visitor(()=>member.getContinueListening())).toEqual({ok:true,data:null})
    expect(await visitor(()=>member.listPurchases())).toEqual({ok:true,data:[]})
    expect(fake.ops).toEqual([])
  })
})
