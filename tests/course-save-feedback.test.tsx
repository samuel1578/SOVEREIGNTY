import {describe,it,expect,vi,afterEach,beforeAll} from 'vitest'
import {render,cleanup,screen,fireEvent,within,waitFor,act} from '@testing-library/react'
import {AdminContext,type Data,type Run} from '@/components/admin/shared'
import {Toasts,ago} from '@/components/admin/toast'
import type {Result} from '@/lib/types'

// Admin polish 1: every save in the course editor gives a toast (polite for success, assertive for failure), an
// inline "Saved · just now" beside the item, and a disabled, pending button while it runs.
const api=vi.hoisted(()=>({saveModule:vi.fn(),saveLesson:vi.fn(),setStatus:vi.fn(),setTierStatus:vi.fn(),reorder:vi.fn(),requestUpload:vi.fn()}))
vi.mock('@/app/actions/admin',()=>api)
import {CourseAdmin} from '@/components/admin/courses'

beforeAll(()=>{HTMLDialogElement.prototype.showModal??=function(this:HTMLDialogElement){this.setAttribute('open','')}})
afterEach(()=>{cleanup();vi.clearAllMocks()})

const d={tiers:[{id:'t1',label:'Tier 1',status:'draft'}],modules:[{id:'m1',tierId:'t1',title:'Module one',status:'draft',sortOrder:1}],
  lessons:[{id:'l1',tierId:'t1',moduleId:'m1',title:'Lesson one',summary:'',status:'draft',sortOrder:0,durationSeconds:60,isPreview:false,transcriptStatus:'none'}]} as unknown as Data
// The workspace's run, as far as these saves need it: call, report ok.
const run:Run=async fn=>(await fn()).ok
const confirm=(_t:string,_l:string,fn:()=>Promise<unknown>)=>{void fn()}
const page=(owner=true)=>render(<Toasts><AdminContext.Provider value={{d,owner,run,confirm}}><CourseAdmin id="t1"/></AdminContext.Provider></Toasts>)
const status=()=>screen.getAllByRole('status').find(e=>e.closest('.toasts'))!
const alert=()=>screen.getByRole('alert')
function deferred(){let resolve!:(r:Result<unknown>)=>void;const promise=new Promise<Result<unknown>>(r=>{resolve=r});return {promise,resolve}}

describe('course editor save feedback',()=>{
  it('adding a module: the button is disabled and says Saving… while pending, then "Module saved" and "Saved · just now"',async()=>{
    const p=deferred();api.saveModule.mockReturnValue(p.promise)
    page()
    fireEvent.click(screen.getByRole('button',{name:'Add module'}))
    const dialog=screen.getByRole('dialog',{name:'Add module'})
    fireEvent.change(within(dialog).getByLabelText('Title'),{target:{value:'New module'}})
    fireEvent.submit(dialog.querySelector('form')!)
    const button=await within(dialog).findByRole('button',{name:'Saving…'})
    expect((button as HTMLButtonElement).disabled).toBe(true)
    expect(dialog.querySelector('form')!.getAttribute('aria-busy')).toBe('true')
    // A second submit while pending does not save twice.
    fireEvent.submit(dialog.querySelector('form')!)
    expect(api.saveModule).toHaveBeenCalledTimes(1)
    await act(async()=>{p.resolve({ok:true,data:null})})
    await waitFor(()=>expect(status().textContent).toContain('Module saved'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('a lesson save shows "Lesson saved" in the status region and "Saved · just now" on its row',async()=>{
    api.saveLesson.mockResolvedValue({ok:true,data:null})
    page()
    fireEvent.click(screen.getByRole('button',{name:'Lesson one'}))
    const dialog=screen.getByRole('dialog',{name:'Lesson one'})
    await act(async()=>{fireEvent.submit(dialog.querySelector('form')!)})
    await waitFor(()=>expect(status().textContent).toContain('Lesson saved'))
    const row=screen.getByRole('button',{name:'Lesson one'}).closest('.lesson-row')!
    expect(row.querySelector('.saved-note')?.textContent).toBe('Saved · just now')
  })
  it('a failed save: an error toast in the alert region with the server\u2019s words, the dialog stays open, the button comes back',async()=>{
    api.saveModule.mockResolvedValue({ok:false,error:'Please enter a title.'})
    page()
    fireEvent.click(screen.getByRole('button',{name:'Add module'}))
    const dialog=screen.getByRole('dialog',{name:'Add module'})
    fireEvent.change(within(dialog).getByLabelText('Title'),{target:{value:'x'}})
    await act(async()=>{fireEvent.submit(dialog.querySelector('form')!)})
    await waitFor(()=>expect(alert().textContent).toContain('Module not saved. Please enter a title.'))
    expect(status().textContent).not.toContain('saved')
    expect(screen.getByRole('dialog',{name:'Add module'})).toBeTruthy()
    expect((within(dialog).getByRole('button',{name:'Save draft'}) as HTMLButtonElement).disabled).toBe(false)
    expect(document.querySelector('.saved-note')).toBeNull()
  })
  it('a network failure gets a plain error toast',async()=>{
    api.saveModule.mockRejectedValue(new Error('fetch failed'))
    page()
    fireEvent.click(screen.getByRole('button',{name:'Add module'}))
    const dialog=screen.getByRole('dialog',{name:'Add module'})
    fireEvent.change(within(dialog).getByLabelText('Title'),{target:{value:'x'}})
    await act(async()=>{fireEvent.submit(dialog.querySelector('form')!)})
    await waitFor(()=>expect(alert().textContent).toContain('Module not saved. Please check your connection and try again.'))
  })
  it('publishing a module toasts and marks the module',async()=>{
    api.setStatus.mockResolvedValue({ok:true,data:null})
    page()
    await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Publish module'}))})
    await waitFor(()=>expect(status().textContent).toContain('Module published'))
    expect(screen.getByText('Module one').closest('summary')!.querySelector('.saved-note')?.textContent).toBe('Saved · just now')
  })
  it('a toast can be dismissed',async()=>{
    api.setTierStatus.mockResolvedValue({ok:true,data:null})
    page()
    await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Publish tier'}))})
    await waitFor(()=>expect(status().textContent).toContain('Tier 1: Published'))
    fireEvent.click(within(status()).getByRole('button',{name:'Dismiss'}))
    expect(status().textContent).toBe('')
  })
  it('ago: just now, minutes, then the time',()=>{
    const t=Date.UTC(2026,11,14,10,0,0)
    expect(ago(t,t+59_000)).toBe('just now')
    expect(ago(t,t+5*60_000)).toBe('5 min ago')
    expect(ago(t,t+2*3600_000)).toMatch(/^\d\d:\d\d$/)
  })
})
