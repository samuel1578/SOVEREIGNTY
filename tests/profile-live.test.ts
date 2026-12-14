import {describe,expect,it,vi,beforeEach} from 'vitest'
// 14 Dec 2026 — a member's name change was saved only to the mock store. With mocks off it now updates their own
// public.profiles row (RLS profiles_update_own + the full_name column grant), with their own session.
type Call={table:string;update?:unknown;filters:unknown[][];cols?:string}
const fake=vi.hoisted(()=>({calls:[] as Call[],row:null as unknown,error:null as null|{code:string;message:string}}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('@/lib/supabase/server',()=>({SESSION_COOKIE_OPTIONS:{},userClient:async()=>({
  from:(table:string)=>{
    const call:Call={table,filters:[]},b:Record<string,unknown>={}
    b.update=(v:unknown)=>{call.update=v;return b}
    b.eq=(...a:unknown[])=>{call.filters.push(['eq',...a]);return b}
    b.select=(cols:string)=>{call.cols=cols;return b}
    b.maybeSingle=async()=>{fake.calls.push(call);return {data:fake.row,error:fake.error}}
    return b
  },
})}))
import {runWith} from '@/lib/services/store'
import * as member from '@/lib/services/member'

const ME='00000000-0000-4000-a000-000000000900'
const row=(name:string)=>({id:ME,email:'m@example.org',full_name:name,preferred_name:null,role:'member',created_at:'2026-12-01T00:00:00Z',avatar_url:null,
  country:null,age_range:null,brought_you:null,practice:null,heard_from:null,notes:null,marketing:false})
const as=(signedIn:boolean)=><T,>(fn:()=>Promise<T>)=>runWith({cookies:{},mockError:false,writes:[],
  actor:signedIn?{member:{id:ME,name:'Old',email:'m@example.org',role:'member',joinedAt:'2026-12-01'},staffSessionFresh:false}:null},fn)

beforeEach(()=>{fake.calls=[];fake.row=null;fake.error=null})

describe('updateProfile (mocks off)',()=>{
  it('saves the trimmed name to the caller\'s own profile row and returns the profile',async()=>{
    fake.row=row('New Name')
    const r=await as(true)(()=>member.updateProfile('  New Name  '))
    expect(r).toMatchObject({ok:true,data:{id:ME,name:'New Name'}})
    expect(fake.calls).toEqual([{table:'profiles',update:{full_name:'New Name'},filters:[['eq','id',ME]],cols:expect.any(String)}])
  })
  it('only ever sends full_name: never a role or an email',async()=>{
    fake.row=row('X')
    await as(true)(()=>member.updateProfile('X'))
    expect(Object.keys(fake.calls[0].update as object)).toEqual(['full_name'])
  })
  it('signed out: refused, nothing written',async()=>{
    const r=await as(false)(()=>member.updateProfile('Name'))
    expect(r).toEqual({ok:false,error:'Please sign in to continue.'})
    expect(fake.calls).toEqual([])
  })
  it('an empty name is refused before the database is asked',async()=>{
    const r=await as(true)(()=>member.updateProfile('   '))
    expect(r.ok).toBe(false)
    expect(fake.calls).toEqual([])
  })
  it('a database refusal is an error, not a false "Saved"',async()=>{
    fake.error={code:'42501',message:'permission denied'}
    const r=await as(true)(()=>member.updateProfile('Name'))
    expect(r.ok).toBe(false)
  })
})
