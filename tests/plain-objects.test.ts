import {describe,expect,it,vi} from 'vitest'
// 14 Dec 2026 — live admin was broken: loadAccess/loadProgress returned Object.create(null) maps, and React refuses to
// send null-prototype objects from the server ("Only plain objects… null prototypes are not supported"), so every
// admin load failed with React error #441. Anything a server action returns must be plain all the way down.
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('@/lib/supabase/server',()=>({SESSION_COOKIE_OPTIONS:{},userClient:async()=>({
  from:(table:string)=>{
    const rows=table==='entitlements'?[{user_id:'u1',tier_id:'t1'},{user_id:'u1',tier_id:'t2'}]
      :[{user_id:'u1',lesson_id:'l1',position_seconds:30}]
    const b:Record<string,unknown>={}
    for(const f of ['select','is','eq','order','limit'])b[f]=()=>b
    b.then=(ok:(v:unknown)=>unknown)=>Promise.resolve({data:rows,error:null}).then(ok)
    return b
  },
})}))
import * as people from '@/lib/backend/people'

/** What React's server serializer accepts for objects: arrays, or objects whose prototype is Object.prototype. */
function nonPlain(v:unknown,path='result'):string[]{
  if(v===null||typeof v!=='object')return []
  if(Array.isArray(v))return v.flatMap((x,i)=>nonPlain(x,`${path}[${i}]`))
  const bad=Object.getPrototypeOf(v)===Object.prototype?[]:[path]
  return [...bad,...Object.entries(v).flatMap(([k,x])=>nonPlain(x,`${path}.${k}`))]
}

describe('server results are plain objects',()=>{
  it('loadAccess',async()=>{
    const r=await people.loadAccess()
    expect(r).toEqual({u1:['t1','t2']})
    expect(nonPlain(r)).toEqual([])
  })
  it('loadProgress',async()=>{
    const r=await people.loadProgress()
    expect(r).toEqual({'u1:l1':30})
    expect(nonPlain(r)).toEqual([])
  })
  it('the check itself catches a null-prototype map',()=>{
    expect(nonPlain({access:Object.create(null)})).toEqual(['result.access'])
  })
})
