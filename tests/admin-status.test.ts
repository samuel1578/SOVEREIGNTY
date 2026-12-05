import {afterAll,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.5a — the mock (review) side of the new rules, through the Server Actions: tier controls for each
// status and role with public visibility following lib/services/visibility.ts; module and category status through
// setStatus only (R-07); settings saves merge (R-04); the team (F-15: never yourself, never the last owner; removal
// demotes); deleteAccount refuses staff.
const req=vi.hoisted(()=>({cookies:[] as {name:string;value:string}[]}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>req.cookies,set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('next/cache',()=>({updateTag:()=>{}}))
import * as admin from '@/app/actions/admin'
import * as member from '@/app/actions/member'
import {store,runWith} from '@/lib/services/store'
import {tierVisible} from '@/lib/services/visibility'
import {TEAM_ONLY} from '@/lib/staff-session'
import {STAFF_CANNOT_DELETE} from '@/lib/services/member'
import type {ContentStatus,Identity,Result} from '@/lib/types'

const pristine=structuredClone(store)
beforeAll(()=>{vi.spyOn(globalThis,'setTimeout').mockImplementation(((fn:()=>void)=>{queueMicrotask(fn);return 0}) as unknown as typeof setTimeout)})
afterAll(()=>{vi.restoreAllMocks()})
beforeEach(()=>{Object.assign(store,structuredClone(pristine))})
async function as<T>(id:Identity,fn:()=>Promise<Result<T>>){req.cookies=[{name:'rts-review',value:id}];return fn()}
/** Is the tier visible to this identity, as the public reads decide it? */
const visibleTo=(id:Identity,tierId:string)=>runWith({cookies:{'rts-review':id},mockError:false,writes:[]},()=>tierVisible(store.tiers.find(t=>t.id===tierId)))
const tier=()=>store.tiers.find(t=>t.id==='tier-1')!

describe('tier controls',()=>{
  it('only the owner changes a tier\'s status; the assistant, members and visitors are refused',async()=>{
    for(const id of ['assistant','member','visitor'] as Identity[])
      for(const s of ['draft','published','archived'] as ContentStatus[])expect(await as(id,()=>admin.setTierStatus('tier-1',s))).toEqual({ok:false,error:TEAM_ONLY})
    expect(tier().status).toBe('published')
  })
  it('each status, and what the public sees (D26: an owner of an archived tier keeps it)',async()=>{
    expect(await as('owner',()=>admin.setTierStatus('tier-1','draft'))).toMatchObject({ok:true})
    expect([visibleTo('visitor','tier-1'),visibleTo('member','tier-1')]).toEqual([false,false])
    expect(await as('owner',()=>admin.setTierStatus('tier-1','archived'))).toMatchObject({ok:true})
    expect([visibleTo('visitor','tier-1'),visibleTo('empty','tier-1'),visibleTo('member','tier-1')]).toEqual([false,false,true])
    tier().pricePence=4900
    expect(await as('owner',()=>admin.setTierStatus('tier-1','published'))).toMatchObject({ok:true})
    expect([visibleTo('visitor','tier-1'),visibleTo('member','tier-1')]).toEqual([true,true])
  })
  it('publishing needs a price and a published lesson',async()=>{
    tier().status='draft';tier().pricePence=null
    expect(await as('owner',()=>admin.setTierStatus('tier-1','published'))).toEqual({ok:false,error:'Set a price and publish at least one lesson before this tier can go live.'})
    tier().pricePence=4900;for(const l of store.lessons.filter(l=>l.tierId==='tier-1'))l.status='draft'
    expect(await as('owner',()=>admin.setTierStatus('tier-1','published'))).toMatchObject({ok:false})
    expect(tier().status).toBe('draft')
  })
})

describe('R-07 — module and category status only through setStatus',()=>{
  it('the owner publishes a module and a category with setStatus; a save carrying status is refused',async()=>{
    const m=store.modules[0],c=store.categories[0]
    expect(await as('owner',()=>admin.saveModule({id:m.id,tierId:m.tierId,title:m.title,sortOrder:m.sortOrder,status:'draft'} as never))).toMatchObject({ok:false})
    expect(await as('owner',()=>admin.setStatus(m.id,'draft'))).toMatchObject({ok:true})
    expect(await as('owner',()=>admin.setStatus(c.id,'archived'))).toMatchObject({ok:true})
    expect([m.status,c.status]).toEqual(['draft','archived'])
    expect(await as('assistant',()=>admin.setStatus(m.id,'published'))).toEqual({ok:false,error:TEAM_ONLY})
  })
  it('a new module or category is a draft, whoever creates it',async()=>{
    expect(await as('owner',()=>admin.saveModule({id:'new-module',tierId:'tier-1',title:'New',sortOrder:9}))).toMatchObject({ok:true})
    expect(await as('owner',()=>admin.saveCategory({id:'new-cat',title:'New',slug:'new-cat',description:'',sortOrder:9}))).toMatchObject({ok:true})
    expect([store.modules.find(m=>m.id==='new-module')?.status,store.categories.find(c=>c.id==='new-cat')?.status]).toEqual(['draft','draft'])
  })
})

describe('R-04 — saveSiteSettings merges',()=>{
  it('saving one key keeps the others',async()=>{
    expect(await as('owner',()=>admin.saveSiteSettings({'Contact email':'a@example.org','Social links':'https://example.org'}))).toMatchObject({ok:true})
    expect(await as('owner',()=>admin.saveSiteSettings({'Contact email':'b@example.org'}))).toMatchObject({ok:true})
    expect({...store.settings}).toEqual({'Contact email':'b@example.org','Social links':'https://example.org'})
  })
})

describe('F-15 — the team and account deletion',()=>{
  it('removing an assistant demotes them to member; the owner can\'t remove herself or the last owner',async()=>{
    expect(await as('owner',()=>admin.removeStaff('assistant'))).toMatchObject({ok:true})
    expect(store.people.find(p=>p.id==='assistant')?.role).toBe('member')
    expect(await as('owner',()=>admin.removeStaff('owner'))).toEqual({ok:false,error:'You can\'t remove yourself from the team.'})
    // The only owner left in the store is someone else (the caller's guard reads the review identity, not this list).
    store.people.push({id:'second-owner',name:'[Owner name]',email:'second@example.com',role:'owner',joinedAt:'2026-11-19'})
    store.people.find(p=>p.id==='owner')!.role='member'
    expect(await as('owner',()=>admin.removeStaff('second-owner'))).toEqual({ok:false,error:'The last owner can\'t be removed.'})
    expect(store.people.find(p=>p.id==='second-owner')?.role).toBe('owner')
  })
  it('deleteAccount refuses staff and leaves their account as it was',async()=>{
    for(const id of ['owner','assistant'] as Identity[])expect(await as(id,()=>member.deleteAccount())).toEqual({ok:false,error:STAFF_CANNOT_DELETE})
    expect(store.people.filter(p=>p.role==='owner'||p.role==='assistant').length).toBe(2)
    expect((await as('member',()=>member.deleteAccount())).ok).toBe(true)
  })
})
