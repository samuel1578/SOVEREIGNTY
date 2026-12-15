import {afterAll,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest'
// SECURITY-REVIEW.md F-16 (PLAN.md Sprint 5.1) — every non-admin action refuses a wrong type, an unknown field and an
// oversized value, with the generic message only. Each call is sent the way a hand-made POST is: any arguments, no types.
import {as} from './helpers'
import {store} from '@/lib/services/store'
import {resetRateLimits} from '@/lib/rate-limit'
import {publicArgs} from '@/lib/schemas/public'
import {TOPICS} from '@/lib/contact'
import * as auth from '@/lib/services/auth'
import * as onboarding from '@/lib/services/onboarding'
import * as member from '@/lib/services/member'
import * as contact from '@/lib/services/contact'
import * as checkout from '@/lib/services/checkout'
import * as audio from '@/lib/services/audio'
import * as courses from '@/lib/services/courses'
import type {Identity,Result} from '@/lib/types'

const GENERIC='Some of these details are not valid. Check them and try again.'
const pristine=structuredClone(store)
beforeAll(()=>{vi.spyOn(globalThis,'setTimeout').mockImplementation(((fn:()=>void)=>{queueMicrotask(fn);return 0}) as unknown as typeof setTimeout)})
afterAll(()=>{vi.restoreAllMocks()})
beforeEach(()=>{Object.assign(store,structuredClone(pristine));resetRateLimits()})

type Fn=(...a:never[])=>Promise<Result<unknown>>
type Row={fn:Fn;who?:Identity;ok:unknown[];wrongType:unknown[];oversized:unknown[];unknownField?:unknown[]}
const long=(n:number)=>'x'.repeat(n)
const signUp={name:'Sam',email:'sam.args@example.org',terms:true,answers:{marketing:false}}
const message={name:'Sam',email:'sam@example.org',topic:TOPICS[0],message:'Hello, a question about the course.'}

/** One row per action in lib/schemas/public.ts. `ok` is a well-formed call: it may still be refused, but not by the schema. */
const rows:Record<keyof typeof publicArgs,Row>={
  switchIdentity:{fn:auth.switchIdentity,ok:['member'],wrongType:[42],oversized:['u-'+long(5000)]},
  sendMagicLink:{fn:auth.sendMagicLink,ok:['a@b.co','/account/library'],wrongType:[{email:'a@b.co'}],oversized:[long(400)+'@b.co']},
  verifyEmailCode:{fn:auth.verifyEmailCode,ok:['a@b.co','123456','/account/library'],wrongType:['a@b.co',123456],oversized:['a@b.co','1'.repeat(60)]},
  signInWithGoogle:{fn:auth.signInWithGoogle,ok:['/account/library'],wrongType:[7],oversized:['/'+long(3000)]},
  requireRole:{fn:auth.requireRole,ok:[['owner']],wrongType:['owner'],oversized:[['owner','owner','owner','owner','owner']]},
  startSignUp:{fn:onboarding.startSignUp,ok:[signUp],wrongType:[{...signUp,terms:'yes'}],oversized:[{...signUp,name:long(501)}],unknownField:[{...signUp,role:'owner'}]},
  confirmSignUp:{fn:onboarding.confirmSignUp,ok:['0'.repeat(32)],wrongType:[null],oversized:[long(65)]},
  updateAvatar:{fn:onboarding.updateAvatar,who:'member',ok:[null],wrongType:[42],oversized:['data:image/png;base64,'+'A'.repeat(500_001)]},
  requestAvatarUpload:{fn:onboarding.requestAvatarUpload,who:'member',ok:[{name:'me.jpg',type:'image/jpeg',size:1000}],wrongType:[42],oversized:[{name:long(256),type:'image/jpeg',size:1000}],unknownField:[{name:'me.jpg',type:'image/jpeg',size:1000,url:'x'}]},
  finaliseAvatarUpload:{fn:onboarding.finaliseAvatarUpload,who:'member',ok:['00000000-0000-4000-8000-000000000000'],wrongType:[42],oversized:[long(5000)]},
  getEntitlement:{fn:member.getEntitlement,who:'member',ok:['tier-1'],wrongType:[1],oversized:[long(201)]},
  getProgress:{fn:member.getProgress,who:'member',ok:['l1'],wrongType:[{id:'l1'}],oversized:[long(201)]},
  listProgress:{fn:member.listProgress,who:'member',ok:[['l1','l2']],wrongType:['l1'],oversized:[Array(501).fill('l1')]},
  saveProgress:{fn:member.saveProgress,who:'member',ok:['l1',10,false],wrongType:['l1','10',false],oversized:['l1',1e9,false]},
  updateProfile:{fn:member.updateProfile,who:'member',ok:['Sam'],wrongType:[{name:'Sam'}],oversized:[long(501)]},
  sendContactMessage:{fn:contact.sendContactMessage,ok:[message],wrongType:[{...message,message:5}],oversized:[{...message,message:long(20_001)}],unknownField:[{...message,status:'read'}]},
  startCheckout:{fn:checkout.startCheckout,who:'member',ok:['tier-1'],wrongType:[['tier-1']],oversized:[long(201)]},
  listAudio:{fn:audio.listAudio,ok:[{}],wrongType:[{includeDrafts:'yes'}],oversized:[{categorySlug:long(201)}],unknownField:[{status:'draft'}]},
  getAudio:{fn:audio.getAudio,ok:['some-audio'],wrongType:[5],oversized:[long(201)]},
  getPlaybackUrl:{fn:audio.getPlaybackUrl,ok:[{kind:'lesson',id:'l1'}],wrongType:[{kind:'video',id:'l1'}],oversized:[{kind:'audio',id:long(201)}],unknownField:[{kind:'audio',id:'a1',signed:true}]},
  getTier:{fn:courses.getTier,ok:['tier-1'],wrongType:[{key:'tier-1'}],oversized:[long(201)]},
  listModules:{fn:courses.listModules,ok:['tier-1'],wrongType:[1],oversized:[long(201)]},
  listLessons:{fn:courses.listLessons,ok:['tier-1'],wrongType:[null],oversized:[long(201)]},
  getLesson:{fn:courses.getLesson,ok:['tier-1','trial-lesson'],wrongType:['tier-1',3],oversized:['tier-1',long(201)]},
}
const call=(row:Row,args:unknown[])=>as(row.who??'visitor',()=>(row.fn as unknown as (...a:unknown[])=>Promise<Result<unknown>>)(...args))
const refusedBySchema=(r:Result<unknown>)=>!r.ok&&r.error===GENERIC
/** No internal text: no zod wording, no stack, no type names. */
const clean=(r:Result<unknown>)=>!/zod|Expected|Invalid input|at \w+ \(|TypeError|undefined/.test(JSON.stringify(r))

describe('F-16 — non-admin actions validate their arguments',()=>{
  it('every schema has a row here',()=>{expect(Object.keys(rows).sort()).toEqual(Object.keys(publicArgs).sort())})
  for(const [name,row] of Object.entries(rows)){
    describe(name,()=>{
      it('accepts a well-formed call',async()=>{expect(refusedBySchema(await call(row,row.ok))).toBe(false)})
      it('refuses a wrong type',async()=>{const r=await call(row,row.wrongType);expect(refusedBySchema(r)).toBe(true);expect(clean(r)).toBe(true)})
      it('refuses an oversized value',async()=>{const r=await call(row,row.oversized);expect(refusedBySchema(r)).toBe(true);expect(clean(r)).toBe(true)})
      if(row.unknownField)it('refuses an unknown field',async()=>{const r=await call(row,row.unknownField!);expect(refusedBySchema(r)).toBe(true);expect(clean(r)).toBe(true)})
    })
  }
  it('a refused sign-up or message stores nothing',async()=>{
    const people=store.people.length,pending=store.pending.size,messages=store.messages.length
    await call(rows.startSignUp,rows.startSignUp.unknownField!)
    await call(rows.sendContactMessage,rows.sendContactMessage.unknownField!)
    expect([store.people.length,store.pending.size,store.messages.length]).toEqual([people,pending,messages])
  })
})
