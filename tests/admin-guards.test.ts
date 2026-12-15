import {beforeAll,afterAll,describe,expect,it,vi} from 'vitest'
// PLAN.md Sprint 5.4, SECURITY-REVIEW.md F-22 — every admin Server Action is refused for anyone who isn't staff, and
// every owner-only one for the assistant. Table-driven over the modules' exports: a new admin action fails this test
// until it is classified below, and removing an action's guard makes its refusal disappear (the exact refusal text is
// checked, so a refusal for some other reason, such as bad arguments, doesn't count).
const req=vi.hoisted(()=>({cookies:[] as {name:string;value:string}[]}))
vi.mock('next/headers',()=>({cookies:async()=>({getAll:()=>req.cookies,set:()=>{}}),headers:async()=>new Headers()}))
vi.mock('next/cache',()=>({updateTag:()=>{}}))
import * as admin from '@/app/actions/admin'
import * as media from '@/app/actions/media'
import * as coaching from '@/app/actions/coaching'
import * as contact from '@/app/actions/contact'
import * as copy from '@/app/actions/copy'
import {TEAM_ONLY} from '@/lib/staff-session'
import type {Identity,Result} from '@/lib/types'

beforeAll(()=>{vi.spyOn(globalThis,'setTimeout').mockImplementation(((fn:()=>void)=>{queueMicrotask(fn);return 0}) as unknown as typeof setTimeout)})
afterAll(()=>{vi.restoreAllMocks()})

type Level='staff'|'owner'|'public'
/** Who may call each action. Images are owner-only while ASSISTANT_CAN_EDIT_IMAGES is false (D23, D5). */
const LEVELS:Record<string,Record<string,Level>>={
  admin:{
    getWorkspace:'staff',requestUpload:'staff',confirmUpload:'staff',saveAudio:'staff',saveCategory:'staff',saveModule:'staff',
    saveLesson:'staff',saveTranscript:'staff',readTranscriptFile:'staff',approveTranscript:'staff',discardTranscript:'owner',regenerateTranscript:'staff',listMembers:'staff',
    getDashboardStats:'staff',reorder:'staff',getCourses:'staff',getCourseTier:'staff',getCourseModule:'staff',listAudioFiles:'staff',getAudioFile:'staff',deleteAudioFile:'owner',
    setStatus:'owner',setTierStatus:'owner',removeAudio:'owner',setTierPrice:'owner',grantAccess:'owner',removeAccess:'owner',inviteAssistant:'owner',
    removeStaff:'owner',listActivity:'owner',saveSiteSettings:'owner',
  },
  media:{listImageSections:'owner',getSlot:'owner',requestImageUpload:'owner',finaliseImageUpload:'owner',assignSlot:'owner',resetSlot:'owner',deleteAsset:'owner',listSlotHistory:'owner',discardSlotDraft:'owner',publishImages:'owner'},
  coaching:{saveCoachingSettings:'staff',getCoachingSettings:'public'},
  contact:{setMessageStatus:'staff',sendContactMessage:'public'},
  copy:{getDraftCopy:'staff',saveCopyDraft:'staff',discardPage:'staff',publishPage:'owner'},
}
const MODULES:Record<string,Record<string,unknown>>={admin,media,coaching,contact,copy}
/** The refusal each module gives: the team-only message, or the image service's `forbidden` code. */
const REFUSAL:Record<string,string>={admin:TEAM_ONLY,media:'forbidden',coaching:TEAM_ONLY,contact:TEAM_ONLY,copy:TEAM_ONLY}

type Fn=(...a:unknown[])=>Promise<Result<unknown>>
async function call(id:Identity,fn:Fn){req.cookies=id==='visitor'?[]:[{name:'rts-review',value:id}];return fn()}
const refused=(r:Result<unknown>,text:string)=>!r.ok&&r.error===text

describe('every admin action has a guard',()=>{
  for(const [name,mod] of Object.entries(MODULES)){
    it(`${name}: every export is classified`,()=>{
      const exported=Object.keys(mod).filter(k=>typeof mod[k]==='function').sort()
      expect(exported).toEqual(Object.keys(LEVELS[name]).sort())
    })
    for(const [action,level] of Object.entries(LEVELS[name])){
      if(level==='public')continue
      const fn=mod[action] as Fn
      it(`${name}.${action} (${level}) refuses visitor, member and member sign-ups${level==='owner'?', and the assistant':''}`,async()=>{
        const out:string[]=[]
        for(const id of ['visitor','member','empty','u-12345678'] as Identity[])if(!refused(await call(id,fn),REFUSAL[name]))out.push(id)
        if(level==='owner'&&!refused(await call('assistant',fn),REFUSAL[name]))out.push('assistant')
        expect(out,'not refused for').toEqual([])
      })
      it(`${name}.${action} lets the ${level==='owner'?'owner':'owner and the assistant'} past the guard`,async()=>{
        for(const id of (level==='owner'?['owner']:['owner','assistant']) as Identity[])
          expect(refused(await call(id,fn),REFUSAL[name]),id).toBe(false)
      })
    }
  }
})
