import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.5b (D37, D39) — site copy with mocks off: drafts and publishing go through the signed-in user's client
// to the functions of migration 0006 (never the service role); public reads use the anon client and see published values
// only. A fake client records each call and answers as the database would.
type Op={table?:string;rpc?:string;args?:unknown;cols?:string;filters:unknown[][];via:'user'|'anon'}
type Answer={data?:unknown;error?:{code:string;message:string}|null}
const fake=vi.hoisted(()=>({ops:[] as Op[],respond:(()=>({})) as (op:Op)=>Answer,service:0}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>[],set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('@/lib/supabase/server',()=>({SESSION_COOKIE_OPTIONS:{},userClient:async()=>client('user')}))
vi.mock('@/lib/supabase/anon',()=>({anonClient:()=>client('anon')}))
vi.mock('@/lib/supabase/service',()=>({serviceClient:()=>{fake.service++;return client('user')}}))
function client(via:Op['via']){
  const build=(op:Op)=>{
    const b:Record<string,unknown>={}
    b.eq=(...a:unknown[])=>{op.filters.push(['eq',...a]);return b}
    b.select=(cols:string)=>{op.cols=cols;return b}
    b.then=(ok:(v:unknown)=>unknown,no:(e:unknown)=>unknown)=>{fake.ops.push(op);const a=fake.respond(op);return Promise.resolve({data:a.data??[],error:a.error??null}).then(ok,no)}
    return b
  }
  return {from:(table:string)=>build({table,filters:[],via}),rpc:(rpc:string,args?:unknown)=>build({rpc,args,filters:[],via})}
}
import {runWith} from '@/lib/services/store'
import * as copy from '@/lib/services/copy'
import {TEAM_ONLY} from '@/lib/staff-session'
import type {Role} from '@/lib/types'

const V='2026-12-05T10:00:00.123456+00:00'
function as<T>(r:Role,fn:()=>Promise<T>):Promise<T>{
  const member={id:'00000000-0000-4000-a000-00000000000'+({owner:1,assistant:2,member:3} as Record<string,number>)[r],name:r,email:r+'@example.org',role:r,joinedAt:'2026-12-01'}
  return runWith({cookies:{},mockError:false,writes:[],actor:{member,staffSessionFresh:true}},fn)
}
beforeEach(()=>{fake.ops=[];fake.service=0;fake.respond=()=>({});vi.spyOn(console,'error').mockImplementation(()=>{})})
afterEach(()=>{vi.restoreAllMocks()})

describe('drafts',()=>{
  it('a save goes to save_copy_draft with the key, its registry page and the loaded version, as the user',async()=>{
    fake.respond=op=>op.rpc==='save_copy_draft'?{data:'2026-12-05T10:01:00.654321+00:00'}:{}
    const r=await as('assistant',()=>copy.saveCopyDraft('home.welcome','New welcome',V))
    expect(r).toEqual({ok:true,data:'2026-12-05T10:01:00.654321+00:00'})
    expect(fake.ops).toEqual([{rpc:'save_copy_draft',args:{copy_key:'home.welcome',copy_page:'home',value:'New welcome',expected:V},filters:[],via:'user'}])
    expect(fake.service).toBe(0)
  })
  it('a stale save is refused as a conflict',async()=>{
    fake.respond=()=>({error:{code:'RT409',message:'This text changed since you opened it.'}})
    const r=await as('assistant',()=>copy.saveCopyDraft('home.welcome','x',V))
    expect(r.ok).toBe(false)
    if(!r.ok){expect(r.code).toBe('conflict');expect(r.error).toMatch(/changed since you opened it/)}
  })
  it('the first save of a key sends no version, and null resets a draft to the code default',async()=>{
    fake.respond=()=>({data:V})
    await as('owner',()=>copy.saveCopyDraft('nav.about',null))
    expect(fake.ops[0].args).toEqual({copy_key:'nav.about',copy_page:'global',value:null,expected:null})
  })
  it('is refused before any call: unknown keys, admin text, too long, two lines in a one-line key, HTML, unsafe links',async()=>{
    const bad:[string,string][]=[['home.nothing','x'],['admin.messages.heading','x'],['contact.error.name','x'],
      ['nav.about','x'.repeat(41)],['home.listen.heading','one\ntwo'],['home.welcome','<script>x</script>'],
      ['home.welcome','[click](javascript:alert(1))'],['home.welcome','[x](//evil.example)'],['home.welcome','[x](http://plain.example)']]
    for(const [k,v] of bad){
      const r=await as('owner',()=>copy.saveCopyDraft(k,v))
      expect(r.ok,`${k}: ${v}`).toBe(false)
    }
    expect(fake.ops).toEqual([])
  })
  it('accepts site paths and https links in Markdown',async()=>{
    fake.respond=()=>({data:V})
    for(const v of ['See [the courses](/courses).','[Her site](https://example.org)'])
      expect((await as('owner',()=>copy.saveCopyDraft('home.welcome',v))).ok,v).toBe(true)
  })
  it('a member or visitor is refused without a call',async()=>{
    expect(await as('member',()=>copy.saveCopyDraft('home.welcome','x'))).toEqual({ok:false,error:TEAM_ONLY})
    expect(await as('member',()=>copy.getDraftCopy('home'))).toEqual({ok:false,error:TEAM_ONLY})
    expect(fake.ops).toEqual([])
  })
  it('staff read drafts through admin_site_copy, with every editable key of the page and the version as sent',async()=>{
    fake.respond=()=>({data:[{key:'home.welcome',page:'home',draft_value:'Draft',published_value:'Live',updated_at:V,published_at:null}]})
    const r=await as('assistant',()=>copy.getDraftCopy('home'))
    expect(fake.ops[0]).toMatchObject({rpc:'admin_site_copy',args:{copy_page:'home'},via:'user'})
    if(!r.ok)throw new Error(r.error)
    expect(r.data.find(d=>d.key==='home.welcome')).toMatchObject({draft:'Draft',published:'Live',changed:true,version:V})
    expect(r.data.find(d=>d.key==='home.closing')).toMatchObject({draft:null,published:null,changed:false})
    expect(r.data.find(d=>d.key==='home.closing')?.version).toBeUndefined()
    expect(r.data.map(d=>d.key)).not.toContain('coaching.hero.heading')
  })
})

describe('publishing',()=>{
  it('only the owner publishes, through publish_page as herself',async()=>{
    fake.respond=op=>op.rpc==='publish_page'?{data:['home.welcome']}:{}
    expect(await as('assistant',()=>copy.publishPage('home'))).toEqual({ok:false,error:TEAM_ONLY})
    expect(fake.ops).toEqual([])
    expect(await as('owner',()=>copy.publishPage('home'))).toEqual({ok:true,data:['home.welcome']})
    expect(fake.ops.map(o=>o.rpc)).toEqual(['admin_site_copy','publish_page'])
    expect(fake.ops.every(o=>o.via==='user')).toBe(true)
  })
  it('a required key can\'t be published empty',async()=>{
    fake.respond=op=>op.rpc==='admin_site_copy'?{data:[{key:'philosophy.body',page:'philosophy',draft_value:'  ',published_value:null,updated_at:V,published_at:null}]}:{}
    const r=await as('owner',()=>copy.publishPage('philosophy'))
    expect(r.ok).toBe(false)
    if(!r.ok)expect(r.fieldErrors).toHaveProperty('philosophy.body')
    expect(fake.ops.map(o=>o.rpc)).toEqual(['admin_site_copy'])
  })
  it('an unknown page is refused before any call',async()=>{
    for(const p of ['admin','nowhere','__proto__'])expect((await as('owner',()=>copy.publishPage(p))).ok,p).toBe(false)
    expect(fake.ops).toEqual([])
  })
  it('publishing expires only that page\'s tag',()=>{
    expect(copy.copyTags('home')).toEqual(['copy:home'])
    expect(copy.copyTags('global')).toEqual(['copy:global'])
  })
})

describe('public reads',()=>{
  it('read published values of one page with the anon client, and ignore keys the registry doesn\'t place there',async()=>{
    fake.respond=()=>({data:[{key:'home.welcome',published_value:'Live welcome'},{key:'home.closing',published_value:null},
      {key:'nav.about',published_value:'Wrong page'},{key:'admin.messages.heading',published_value:'Not editable'},{key:'old.key',published_value:'Gone'}]})
    const m=await copy.publishedCopy('home')
    expect(m).toEqual({'home.welcome':'Live welcome'})
    expect(fake.ops).toEqual([{table:'site_copy',cols:'key,published_value',filters:[['eq','page','home']],via:'anon'}])
  })
})
