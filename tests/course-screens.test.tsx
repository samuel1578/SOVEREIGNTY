import {describe,it,expect,vi,afterEach,beforeAll,beforeEach} from 'vitest'
import {render,cleanup,screen,fireEvent,within,waitFor,act} from '@testing-library/react'
import {SWRConfig} from 'swr'
import type {ReactNode} from 'react'
import {AdminContext,type Data,type Run} from '@/components/admin/shared'
import {Toasts,ago} from '@/components/admin/toast'
import type {AudioFile,AudioFilePage,Lesson,Result,Tier} from '@/lib/types'
import type {CourseOverview,ModuleCourse,TierCourse} from '@/lib/course-admin'

// D54 — the three course screens: tier cards, a tier's modules with flags and keyboard reordering, and a module's lessons
// with the lesson editor and the audio picker. Every save gives a toast (polite for success, assertive for failure),
// "Saved · just now" beside the item, the screen's "All changes saved" line, and a disabled, pending button while it runs.
const api=vi.hoisted(()=>({getCourses:vi.fn(),getCourseTier:vi.fn(),getCourseModule:vi.fn(),listAudioFiles:vi.fn(),
  saveModule:vi.fn(),saveLesson:vi.fn(),setStatus:vi.fn(),setTierStatus:vi.fn(),setTierPrice:vi.fn(),reorder:vi.fn(),requestUpload:vi.fn()}))
vi.mock('@/app/actions/admin',()=>api)
import {Courses} from '@/components/admin/courses'

beforeAll(()=>{HTMLDialogElement.prototype.showModal??=function(this:HTMLDialogElement){this.setAttribute('open','')}})
afterEach(()=>{cleanup();vi.clearAllMocks()})

const ok=<T,>(data:T):Result<T>=>({ok:true,data})
const tier=(o:Partial<Tier>={}):Tier=>({id:'t1',key:'tier-1',theme:'brown',label:'Tier 1',name:'Foundations',tagline:'',descriptionMd:'',pricePence:4900,currency:'GBP',status:'draft',...o})
const lesson=(o:Partial<Lesson>):Lesson=>({id:'l1',slug:'l1',tierId:'t1',moduleId:'m1',title:'Lesson one',summary:'About one',durationSeconds:600,isPreview:false,transcriptStatus:'approved',status:'draft',sortOrder:0,audioFileId:'f1',...o})
const file=(o:Partial<AudioFile>):AudioFile=>({id:'f1',name:'Breathing.mp3',mime:'audio/mpeg',bytes:2_400_000,durationSeconds:600,uploadedBy:'Owner',createdAt:'2026-12-01T10:00:00Z',usedIn:[],...o})
const overview:CourseOverview={
  tiers:[tier({}),tier({id:'t2',key:'tier-2',theme:'white',label:'Tier 2',name:'Deepening',pricePence:null,status:'published'})],
  modules:[{id:'m1',tierId:'t1',title:'Module one',sortOrder:1,status:'draft'},{id:'m2',tierId:'t1',title:'Module two',sortOrder:2,status:'published'}],
  lessons:[lesson({}),lesson({id:'l2',audioFileId:undefined,transcriptStatus:'none'}),lesson({id:'l3',moduleId:'m2',status:'published'})],
}
const tierData:TierCourse={tier:overview.tiers[0],modules:overview.modules,lessons:overview.lessons}
const moduleData=(o:Partial<ModuleCourse>={}):ModuleCourse=>({tier:overview.tiers[0],module:overview.modules[0],modules:overview.modules,
  lessons:[lesson({}),lesson({id:'l2',title:'Lesson two',audioFileId:undefined,transcriptStatus:'none',sortOrder:1}),lesson({id:'l4',title:'Live lesson',status:'published',sortOrder:2,isPreview:true})],
  files:[file({})],...o})

// The workspace's run, as far as these saves need it: call, report ok.
const run:Run=async fn=>(await fn()).ok
const confirm=(_t:string,_l:string,fn:()=>Promise<unknown>)=>{void fn()}
const wrap=(node:ReactNode,owner=true)=>render(<SWRConfig value={{provider:()=>new Map(),dedupingInterval:0}}><Toasts><AdminContext.Provider value={{d:{} as Data,owner,run,confirm}}>{node}</AdminContext.Provider></Toasts></SWRConfig>)
const toast=()=>screen.getAllByRole('status').find(e=>e.closest('.toasts'))!
const saveLine=()=>document.querySelector('.save-line')!
function deferred(){let resolve!:(r:Result<unknown>)=>void;const promise=new Promise<Result<unknown>>(r=>{resolve=r});return {promise,resolve}}

describe('/admin/courses — one card per tier',()=>{
  it('shows each tier with its status, price, counts and what needs attention, and opens the tier',async()=>{
    api.getCourses.mockResolvedValue(ok(overview))
    wrap(<Courses/>)
    const card=(await screen.findByRole('heading',{name:'Tier 1'})).closest('li')!
    expect(within(card).getByText('Draft')).toBeTruthy()
    expect(within(card).getByText('£49.00')).toBeTruthy()
    expect(within(card).getByText('Modules').nextElementSibling!.textContent).toBe('2')
    expect(within(card).getByText('Lessons').nextElementSibling!.textContent).toBe('3')
    expect(within(card).getByText('1 lesson needs attention')).toBeTruthy()
    expect(within(card).getByRole('link',{name:'Open Tier 1'}).getAttribute('href')).toBe('/admin/courses/t1')
    const other=screen.getByRole('heading',{name:'Tier 2'}).closest('li')!
    expect(within(other).getByText('Not set')).toBeTruthy()
    expect(within(other).getByText('Nothing needs attention')).toBeTruthy()
  })
  it('a failed load offers a retry, which loads again',async()=>{
    api.getCourses.mockResolvedValueOnce({ok:false,error:'database error'}).mockResolvedValue(ok(overview))
    wrap(<Courses/>)
    fireEvent.click(await screen.findByRole('button',{name:'Try again'}))
    expect(await screen.findByRole('heading',{name:'Tier 1'})).toBeTruthy()
  })
})

describe('/admin/courses/[tier] — modules',()=>{
  beforeEach(()=>{api.getCourseTier.mockResolvedValue(ok(tierData))})
  it('each module shows its flags; a missing file and a draft are called out, a finished module is Ready',async()=>{
    wrap(<Courses tier="t1"/>)
    const one=(await screen.findByText('Module one')).closest('li')!
    expect([...one.querySelectorAll('.flag')].map(f=>f.textContent)).toEqual(['1 lesson needs audio','Draft change'])
    const two=screen.getByText('Module two').closest('li')!
    expect([...two.querySelectorAll('.flag')].map(f=>f.textContent)).toEqual(['Ready'])
    expect(within(one).getByRole('link',{name:'Open module Module one'}).getAttribute('href')).toBe('/admin/courses/t1/m1')
    expect(saveLine().textContent).toBe('All changes saved')
    expect(saveLine().getAttribute('role')).toBe('status')
  })
  it('Move up and Move down are real buttons that reorder, and the ends are disabled',async()=>{
    api.reorder.mockResolvedValue(ok(null))
    wrap(<Courses tier="t1"/>)
    const up=await screen.findByRole('button',{name:'Move Module one up'})
    expect((up as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button',{name:'Move Module two down'}) as HTMLButtonElement).disabled).toBe(true)
    await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Move Module one down'}))})
    expect(api.reorder).toHaveBeenCalledWith('modules','m1','m2')
    await waitFor(()=>expect(toast().textContent).toContain('Order saved'))
  })
  it('adding a module: Saving… and disabled while pending, one save only, then "Module saved" and the dialog closes',async()=>{
    const p=deferred();api.saveModule.mockReturnValue(p.promise)
    wrap(<Courses tier="t1"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Add module'}))
    const dialog=screen.getByRole('dialog',{name:'Add module'})
    fireEvent.change(within(dialog).getByLabelText('Title'),{target:{value:'New module'}})
    fireEvent.submit(dialog.querySelector('form')!)
    const button=await within(dialog).findByRole('button',{name:'Saving…'})
    expect((button as HTMLButtonElement).disabled).toBe(true)
    expect(saveLine().textContent).toBe('Saving…')
    fireEvent.submit(dialog.querySelector('form')!)
    expect(api.saveModule).toHaveBeenCalledTimes(1)
    expect(api.saveModule.mock.calls[0][0]).toMatchObject({tierId:'t1',title:'New module',sortOrder:3})
    await act(async()=>{p.resolve({ok:true,data:null})})
    await waitFor(()=>expect(toast().textContent).toContain('Module saved'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(saveLine().textContent).toBe('All changes saved')
  })
  it('a refused save: an alert toast in the server\u2019s words, the dialog stays, the line says so',async()=>{
    api.saveModule.mockResolvedValue({ok:false,error:'Please enter a title.'})
    wrap(<Courses tier="t1"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Add module'}))
    const dialog=screen.getByRole('dialog',{name:'Add module'})
    fireEvent.change(within(dialog).getByLabelText('Title'),{target:{value:'x'}})
    await act(async()=>{fireEvent.submit(dialog.querySelector('form')!)})
    await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('Module not saved. Please enter a title.'))
    expect(screen.getByRole('dialog',{name:'Add module'})).toBeTruthy()
    expect((within(dialog).getByRole('button',{name:'Save module'}) as HTMLButtonElement).disabled).toBe(false)
    expect(saveLine().textContent).toBe('Your last change wasn’t saved.')
  })
  it('a network failure gets the plain message',async()=>{
    api.saveModule.mockRejectedValue(new Error('fetch failed'))
    wrap(<Courses tier="t1"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Add module'}))
    const dialog=screen.getByRole('dialog',{name:'Add module'})
    fireEvent.change(within(dialog).getByLabelText('Title'),{target:{value:'x'}})
    await act(async()=>{fireEvent.submit(dialog.querySelector('form')!)})
    await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('Module not saved. Please check your connection and try again.'))
  })
  it('the owner has the tier status and price controls; publishing toasts and marks the tier; a toast can be dismissed',async()=>{
    api.setTierStatus.mockResolvedValue(ok(null));api.setTierPrice.mockResolvedValue(ok(null))
    wrap(<Courses tier="t1"/>)
    await act(async()=>{fireEvent.click(await screen.findByRole('button',{name:'Publish tier'}))})
    await waitFor(()=>expect(toast().textContent).toContain('Tier 1: Published'))
    expect(screen.getByRole('heading',{name:'Foundations'}).parentElement!.querySelector('.saved-note')?.textContent).toBe('Saved · just now')
    fireEvent.click(within(toast()).getByRole('button',{name:'Dismiss'}))
    expect(toast().textContent).toBe('')
    fireEvent.change(screen.getByLabelText(/^Price \(GBP\)/),{target:{value:'59'}})
    await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Save price'}))})
    expect(api.setTierPrice).toHaveBeenCalledWith('t1',5900)
    await waitFor(()=>expect(toast().textContent).toContain('Price saved'))
  })
  it('an assistant sees no tier status, price or module publish controls',async()=>{
    wrap(<Courses tier="t1"/>,false)
    await screen.findByText('Module one')
    for(const name of ['Publish tier','Archive tier','Save price','Publish module','Unpublish module'])expect(screen.queryByRole('button',{name})).toBeNull()
    expect(screen.queryByLabelText(/^Price \(GBP\)/)).toBeNull()
    expect(screen.getByRole('button',{name:'Add module'})).toBeTruthy()
  })
  it('a tier with no modules says what to do next; an unknown tier links back',async()=>{
    api.getCourseTier.mockResolvedValue(ok({...tierData,modules:[],lessons:[]}))
    wrap(<Courses tier="t1"/>)
    expect(await screen.findByText('This tier has no modules yet. Add a module, then your first lesson.')).toBeTruthy()
    cleanup()
    api.getCourseTier.mockResolvedValue({ok:false,error:'Nothing here yet.'})
    wrap(<Courses tier="nope"/>)
    expect((await screen.findByRole('link',{name:'Back to Courses'})).getAttribute('href')).toBe('/admin/courses')
  })
})

describe('/admin/courses/[tier]/[module] — lessons and the editor',()=>{
  beforeEach(()=>{api.getCourseModule.mockResolvedValue(ok(moduleData()))})
  it('lists the lessons with their audio and transcript line; the first is open in the editor',async()=>{
    wrap(<Courses tier="t1" module="m1"/>)
    await screen.findByLabelText('Title')
    expect(document.querySelectorAll('.lesson-list .lesson-pick').length).toBe(3)
    const two=screen.getByRole('button',{name:/^Lesson two/})
    expect(two.textContent).toContain('Needs audio · No transcript yet')
    expect(screen.getByRole('button',{name:/^Lesson one/}).textContent).toContain('Audio · 10 min · Transcript approved')
    expect(screen.getByRole('button',{name:/^Lesson one/}).getAttribute('aria-current')).toBe('true')
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Lesson one')
    expect(screen.getByText('Breathing.mp3')).toBeTruthy()
    expect(screen.getByRole('link',{name:'Open in Transcripts'}).getAttribute('href')).toBe('/admin/transcripts/l1')
  })
  it('a lesson without audio shows the empty audio card',async()=>{
    wrap(<Courses tier="t1" module="m1"/>)
    fireEvent.click(await screen.findByRole('button',{name:/^Lesson two/}))
    expect(screen.getByText('No audio yet.')).toBeTruthy()
    expect(screen.getByRole('button',{name:'Choose from library'})).toBeTruthy()
    expect(screen.getByRole('button',{name:'Upload new'})).toBeTruthy()
  })
  it('Save lesson: Saving… while pending, then the toast, "Saved · just now" on the row and by the button',async()=>{
    const p=deferred();api.saveLesson.mockReturnValue(p.promise)
    wrap(<Courses tier="t1" module="m1"/>)
    fireEvent.change(await screen.findByLabelText('Title'),{target:{value:'Lesson one, renamed'}})
    fireEvent.submit(document.querySelector('.lesson-form')!)
    expect(await screen.findByRole('button',{name:'Saving…'})).toBeTruthy()
    await act(async()=>{p.resolve({ok:true,data:null})})
    await waitFor(()=>expect(toast().textContent).toContain('Lesson saved'))
    expect(api.saveLesson.mock.calls[0][0]).toEqual({id:'l1',tierId:'t1',moduleId:'m1',title:'Lesson one, renamed',summary:'About one',sortOrder:0,isPreview:false})
    expect(document.querySelectorAll('.saved-note').length).toBe(2)
    expect(saveLine().textContent).toBe('All changes saved')
  })
  it('the picker searches on the server, pages with Load more, says where each file is used, and Use attaches on save',async()=>{
    const page1:AudioFilePage={files:[file({id:'f2',name:'Evening.mp3',usedIn:[{kind:'lesson',id:'l9',title:'Rest',status:'published'}]})],next:'2026-12-01T10:00:00Z|f2'}
    const page2:AudioFilePage={files:[file({id:'f3',name:'Morning.mp3'})],next:null}
    api.listAudioFiles.mockImplementation(async(q:{search?:string;cursor?:string})=>ok(q.cursor?page2:q.search?{files:[page2.files[0]],next:null}:page1))
    api.saveLesson.mockResolvedValue(ok(null))
    wrap(<Courses tier="t1" module="m1"/>)
    fireEvent.click(await screen.findByRole('button',{name:/^Lesson two/}))
    fireEvent.click(screen.getByRole('button',{name:'Choose from library'}))
    const dialog=screen.getByRole('dialog',{name:'Choose audio'})
    expect(await within(dialog).findByText('Evening.mp3')).toBeTruthy()
    expect(within(dialog).getByText('Used in Rest')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button',{name:'Load more'}))
    expect(await within(dialog).findByText('Morning.mp3')).toBeTruthy()
    expect(api.listAudioFiles).toHaveBeenLastCalledWith({cursor:'2026-12-01T10:00:00Z|f2'})
    fireEvent.change(within(dialog).getByLabelText('Search audio files'),{target:{value:'  morn '}})
    await waitFor(()=>expect(api.listAudioFiles).toHaveBeenCalledWith({search:'morn'}))
    await waitFor(()=>expect(within(dialog).queryByText('Evening.mp3')).toBeNull())
    fireEvent.click(within(dialog).getByRole('button',{name:'Use Morning.mp3'}))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('Morning.mp3')).toBeTruthy()
    expect(screen.getByText('Not saved yet — Save lesson to use it.')).toBeTruthy()
    await act(async()=>{fireEvent.submit(document.querySelector('.lesson-form')!)})
    expect(api.saveLesson.mock.calls[0][0]).toMatchObject({id:'l2',audioFileId:'f3'})
  })
  it('the picker shows an empty state when nothing matches',async()=>{
    api.listAudioFiles.mockResolvedValue(ok({files:[],next:null}))
    wrap(<Courses tier="t1" module="m1"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Choose from library'}))
    expect(await screen.findByText('No audio files yet. Upload one to get started.')).toBeTruthy()
  })
  it('the owner has the free-preview toggle and Publish; an assistant has neither',async()=>{
    wrap(<Courses tier="t1" module="m1"/>)
    expect(await screen.findByRole('checkbox',{name:/Free preview/})).toBeTruthy()
    expect(screen.getByRole('button',{name:'Publish lesson'})).toBeTruthy()
    cleanup()
    wrap(<Courses tier="t1" module="m1"/>,false)
    await screen.findByLabelText('Title')
    expect(screen.queryByRole('checkbox',{name:/Free preview/})).toBeNull()
    expect(screen.getByText('Free preview: no. Only the owner can change this.')).toBeTruthy()
    expect(screen.queryByRole('button',{name:'Publish lesson'})).toBeNull()
  })
  it('an assistant can\u2019t change the audio of a live lesson; the owner can',async()=>{
    wrap(<Courses tier="t1" module="m1"/>,false)
    fireEvent.click(await screen.findByRole('button',{name:/^Live lesson/}))
    expect(screen.queryByRole('button',{name:'Choose from library'})).toBeNull()
    expect(screen.getByText('Only the owner can change the audio of a live lesson.')).toBeTruthy()
    cleanup()
    wrap(<Courses tier="t1" module="m1"/>)
    fireEvent.click(await screen.findByRole('button',{name:/^Live lesson/}))
    expect(screen.getByRole('button',{name:'Choose from library'})).toBeTruthy()
  })
  it('a module with no lessons opens a new lesson; Save makes one with the module\u2019s ids',async()=>{
    api.getCourseModule.mockResolvedValue(ok(moduleData({lessons:[],files:[]})))
    api.saveLesson.mockResolvedValue(ok(null))
    wrap(<Courses tier="t1" module="m1"/>)
    expect(await screen.findByRole('heading',{name:'New lesson'})).toBeTruthy()
    expect(screen.getByText('Save the lesson, then add its transcript in Transcripts.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Title'),{target:{value:'First'}})
    await act(async()=>{fireEvent.submit(document.querySelector('.lesson-form')!)})
    expect(api.saveLesson.mock.calls[0][0]).toMatchObject({tierId:'t1',moduleId:'m1',title:'First',sortOrder:0})
  })
  it('ago: just now, minutes, then the time',()=>{
    const t=Date.UTC(2026,11,14,10,0,0)
    expect(ago(t,t+59_000)).toBe('just now')
    expect(ago(t,t+5*60_000)).toBe('5 min ago')
    expect(ago(t,t+2*3600_000)).toMatch(/^\d\d:\d\d$/)
  })
})
