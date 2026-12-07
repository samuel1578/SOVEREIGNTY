import {beforeEach,describe,expect,it,vi} from 'vitest'
// SECURITY-REVIEW.md §8 — regressions for the 5.10 review fixes, with mocks off.
//   S-05: one database call, as the caller, decides playback and returns the key; the service role is never used.
//   S-06: a progress save that isn't the end of the listen never clears an earlier completion.
type Op={table?:string;rpc?:string;args?:unknown;action:string;payload?:unknown;options?:unknown}
const fake=vi.hoisted(()=>({ops:[] as Op[],service:0,playback:[] as unknown[],signed:[] as string[]}))
vi.mock('@/lib/runtime-target',()=>({mocksOn:()=>false,reviewOn:()=>false}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>[],set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('@/lib/rate-limit',()=>({limitCaller:async()=>{},limit:async()=>{}}))
vi.mock('@/lib/r2',()=>({presignGet:(key:string)=>{fake.signed.push(key);return `https://r2.example/${key}?X-Amz-Signature=test`}}))
vi.mock('@/lib/supabase/service',()=>({serviceClient:()=>{fake.service++;throw new Error('the service role must not be used here')}}))
vi.mock('@/lib/supabase/server',()=>({SESSION_COOKIE_OPTIONS:{},userClient:async()=>({
  rpc:(rpc:string,args:unknown)=>{fake.ops.push({rpc,args,action:'rpc'});return Promise.resolve({data:fake.playback,error:null})},
  from:(table:string)=>({upsert:(payload:unknown,options:unknown)=>{fake.ops.push({table,action:'upsert',payload,options});return Promise.resolve({data:null,error:null})}}),
})}))
import {runWith} from '@/lib/services/store'
import * as audio from '@/lib/services/audio'
import * as member from '@/lib/services/member'

const MEMBER='00000000-0000-4000-a000-000000000003',LESSON='00000000-0000-4000-b000-000000000042',TRACK='00000000-0000-4000-b000-000000000011'
const asMember=<T,>(fn:()=>Promise<T>)=>runWith({cookies:{},mockError:false,writes:[],
  actor:{member:{id:MEMBER,name:'member name',email:'member@example.org',role:'member',joinedAt:'2026-12-01'},staffSessionFresh:false}},fn)
beforeEach(()=>{fake.ops=[];fake.service=0;fake.playback=[];fake.signed=[]})

describe('S-05 — playback asks the database once, as the caller',()=>{
  it('signs the key playback_key returned to an allowed caller',async()=>{
    fake.playback=[{allowed:true,object_key:'audio/paid.mp3'}]
    const r=await asMember(()=>audio.getPlaybackUrl({kind:'lesson',id:LESSON}))
    expect(r.ok&&r.data).toBe('https://r2.example/audio/paid.mp3?X-Amz-Signature=test')
    expect(fake.ops).toEqual([{rpc:'playback_key',args:{kind:'lesson',item:LESSON},action:'rpc'}])
    expect(fake.service).toBe(0)
  })
  it('refuses, and signs nothing, when the database says no',async()=>{
    fake.playback=[{allowed:false,object_key:null}]
    const r=await asMember(()=>audio.getPlaybackUrl({kind:'lesson',id:LESSON}))
    expect(r.ok).toBe(false)
    expect(fake.signed).toEqual([])
    expect(fake.service).toBe(0)
  })
  it('an allowed item with no file yet is "not ready", not signed',async()=>{
    fake.playback=[{allowed:true,object_key:null}]
    const r=await asMember(()=>audio.getPlaybackUrl({kind:'audio',id:TRACK}))
    expect(r.ok).toBe(false)
    if(!r.ok)expect(r.error).toMatch(/isn’t ready yet/)
    expect(fake.signed).toEqual([])
  })
})

describe('S-06 — a replay never clears an earlier completion',()=>{
  it.each([
    ['lesson','lesson_progress',()=>member.saveProgress(LESSON,42,false)],
    ['free audio','audio_progress',()=>member.saveAudioProgress(TRACK,42,false)],
  ] as const)('%s: a position save sends no completed_at',async(_label,table,save)=>{
    expect((await asMember(save)).ok).toBe(true)
    const op=fake.ops.find(o=>o.table===table)
    expect(op?.action).toBe('upsert')
    expect(op?.payload).toMatchObject({user_id:MEMBER,position_seconds:42})
    expect(op?.payload).not.toHaveProperty('completed_at')
  })
  it.each([
    ['lesson','lesson_progress',()=>member.saveProgress(LESSON,300,true)],
    ['free audio','audio_progress',()=>member.saveAudioProgress(TRACK,300,true)],
  ] as const)('%s: the end of the listen records completed_at',async(_label,table,save)=>{
    expect((await asMember(save)).ok).toBe(true)
    const op=fake.ops.find(o=>o.table===table)
    expect(op?.payload).toHaveProperty('completed_at')
  })
})
