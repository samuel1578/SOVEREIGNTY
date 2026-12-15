import {describe,it,expect,vi,afterEach,beforeAll,beforeEach} from 'vitest'
import {render,cleanup,screen,fireEvent,within,waitFor,act} from '@testing-library/react'
import {SWRConfig} from 'swr'
import type {ReactNode} from 'react'
import {AdminContext,type Data,type Run} from '@/components/admin/shared'
import {Toasts} from '@/components/admin/toast'
import type {AudioCategory,AudioFile,AudioFilePage,AudioItem,Result} from '@/lib/types'

// D54 — the free-audio editor has the same audio card and picker as a lesson: the track's file (loading, error, empty),
// Choose from library (server-side search, paging, "Used in…", Use), Upload new through the ticket flow, the same
// save feedback, and an assistant locked out of a live track's file. The picker lets the owner delete an unused file.
const api=vi.hoisted(()=>({getAudioFile:vi.fn(),listAudioFiles:vi.fn(),saveAudio:vi.fn(),deleteAudioFile:vi.fn(),requestUpload:vi.fn(),
  setStatus:vi.fn(),removeAudio:vi.fn(),saveCategory:vi.fn(),reorder:vi.fn(),confirmUpload:vi.fn()}))
vi.mock('@/app/actions/admin',()=>api)
vi.mock('@/components/player',()=>({Controls:()=>null}))
vi.mock('@/lib/upload-client',()=>({putFile:async(_u:string,_f:File,progress:(p:number)=>void)=>{progress(100)}}))
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn()})}))
import {AudioAdmin} from '@/components/admin/audio'

beforeAll(()=>{HTMLDialogElement.prototype.showModal??=function(this:HTMLDialogElement){this.setAttribute('open','')}})
afterEach(()=>{cleanup();vi.clearAllMocks()})

const ok=<T,>(data:T):Result<T>=>({ok:true,data})
const cat:AudioCategory={id:'c1',title:'Sleep',slug:'sleep',description:'',sortOrder:0,status:'published'}
const track=(o:Partial<AudioItem>={}):AudioItem=>({id:'a2',slug:'a2',categoryId:'c1',title:'Night walk',description:'About',durationSeconds:600,status:'draft',transcriptStatus:'none',sortOrder:0,audioFileId:'f1',...o})
const file=(o:Partial<AudioFile>):AudioFile=>({id:'f1',name:'Night.mp3',mime:'audio/mpeg',bytes:2_400_000,durationSeconds:600,uploadedBy:'Owner',createdAt:'2026-12-01T10:00:00Z',usedIn:[],...o})
const asked:string[]=[]
const run:Run=async fn=>(await fn()).ok
const confirm=(q:string,_l:string,fn:()=>Promise<unknown>)=>{asked.push(q);void fn()}
function wrap(node:ReactNode,{owner=true,audio=[track()]}:{owner?:boolean;audio?:AudioItem[]}={}){
  const d={audio,categories:[cat]} as unknown as Data
  return render(<SWRConfig value={{provider:()=>new Map(),dedupingInterval:0}}><Toasts><AdminContext.Provider value={{d,owner,run,confirm}}>{node}</AdminContext.Provider></Toasts></SWRConfig>)
}
const toast=()=>screen.getAllByRole('status').find(e=>e.closest('.toasts'))!
const saveLine=()=>document.querySelector('.save-line')!
const submit=()=>fireEvent.submit(document.querySelector('#audio-form')!)
function deferred(){let resolve!:(r:Result<unknown>)=>void;const promise=new Promise<Result<unknown>>(r=>{resolve=r});return {promise,resolve}}

beforeEach(()=>{asked.length=0;api.getAudioFile.mockResolvedValue(ok(file({})))})

describe('the free-audio audio card',()=>{
  it('loads the track’s file and shows its name and length',async()=>{
    wrap(<AudioAdmin id="a2"/>)
    expect(await screen.findByText('Night.mp3')).toBeTruthy()
    expect(screen.getByText('10:00 · 2.4 MB')).toBeTruthy()
    expect(api.getAudioFile).toHaveBeenCalledWith('f1')
  })
  it('a failed load offers a retry, which loads again',async()=>{
    api.getAudioFile.mockResolvedValueOnce({ok:false,error:'database error'})
    wrap(<AudioAdmin id="a2"/>)
    const alert=(await screen.findByText(/Couldn't load this file's details\./)).closest('[role=alert]') as HTMLElement
    expect(alert).toBeTruthy()
    fireEvent.click(within(alert).getByRole('button',{name:'Try again'}))
    expect(await screen.findByText('Night.mp3')).toBeTruthy()
  })
  it('a track without a file shows the empty state and asks for nothing',async()=>{
    wrap(<AudioAdmin id="a2"/>,{audio:[track({audioFileId:undefined})]})
    expect(screen.getByText('No audio yet.')).toBeTruthy()
    expect(screen.getByRole('button',{name:'Choose from library'})).toBeTruthy()
    expect(api.getAudioFile).not.toHaveBeenCalled()
  })
  it('Save changes: Saving… while pending, then the toast, "Saved · just now" and "All changes saved"',async()=>{
    const p=deferred();api.saveAudio.mockReturnValue(p.promise)
    wrap(<AudioAdmin id="a2"/>)
    await screen.findByText('Night.mp3')
    submit()
    const button=await screen.findByRole('button',{name:'Saving…'})
    expect((button as HTMLButtonElement).disabled).toBe(true)
    expect(saveLine().textContent).toBe('Saving…')
    submit()
    expect(api.saveAudio).toHaveBeenCalledTimes(1)
    await act(async()=>{p.resolve({ok:true,data:null})})
    await waitFor(()=>expect(toast().textContent).toContain('Audio saved'))
    expect(document.querySelector('.saved-note')?.textContent).toBe('Saved · just now')
    expect(saveLine().textContent).toBe('All changes saved')
    expect(api.saveAudio.mock.calls[0]).toEqual(['a2',{title:'Night walk',categoryId:'c1',description:'About',coverAlt:''}])
  })
  it('a refused save: an alert toast in the server’s words and the line says so',async()=>{
    api.saveAudio.mockResolvedValue({ok:false,error:'Only the owner can change live content.'})
    wrap(<AudioAdmin id="a2"/>)
    await act(async()=>{submit()})
    await waitFor(()=>expect(screen.getAllByRole('alert').some(a=>a.textContent?.includes('Audio not saved. Only the owner can change live content.'))).toBe(true))
    expect(saveLine().textContent).toBe('Your last change wasn’t saved.')
  })
})

describe('the picker on free audio',()=>{
  const page1:AudioFilePage={files:[file({id:'f2',name:'Evening.mp3',usedIn:[{kind:'lesson',id:'l9',title:'Rest',status:'published'}]})],next:'2026-12-01T10:00:00Z|f2'}
  const page2:AudioFilePage={files:[file({id:'f3',name:'Morning.mp3'})],next:null}
  beforeEach(()=>{api.listAudioFiles.mockImplementation(async(q:{search?:string;cursor?:string})=>ok(q.cursor?page2:q.search?{files:[page2.files[0]],next:null}:page1))})
  it('searches on the server, pages with Load more, says where each file is used; Use attaches it on save',async()=>{
    api.saveAudio.mockResolvedValue(ok(null))
    wrap(<AudioAdmin id="a2"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Choose from library'}))
    const dialog=screen.getByRole('dialog',{name:'Choose audio'})
    expect(await within(dialog).findByText('Evening.mp3')).toBeTruthy()
    expect(within(dialog).getByText('Used in Rest')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button',{name:'Load more'}))
    expect(await within(dialog).findByText('Morning.mp3')).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText('Search audio files'),{target:{value:' morn '}})
    await waitFor(()=>expect(api.listAudioFiles).toHaveBeenCalledWith({search:'morn'}))
    await waitFor(()=>expect(within(dialog).queryByText('Evening.mp3')).toBeNull())
    fireEvent.click(within(dialog).getByRole('button',{name:'Use Morning.mp3'}))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('Not saved yet — Save changes to use it.')).toBeTruthy()
    await act(async()=>{submit()})
    expect(api.saveAudio.mock.calls[0][1]).toMatchObject({audioFileId:'f3'})
    await waitFor(()=>expect(screen.queryByText('Not saved yet — Save changes to use it.')).toBeNull())
  })
  it('Upload new: the file goes up on a ticket and the save claims it',async()=>{
    api.requestUpload.mockResolvedValue(ok({uploadUrl:'https://r2.example/put',key:'00000000-0000-4000-8000-0000000000d1',size:3}))
    api.saveAudio.mockResolvedValue(ok(null))
    wrap(<AudioAdmin id="a2"/>)
    await screen.findByText('Night.mp3')
    const input=document.querySelector<HTMLInputElement>('.audio-card input[type=file]')!
    await act(async()=>{fireEvent.change(input,{target:{files:[new File(['abc'],'New take.mp3',{type:'audio/mpeg'})]}})})
    expect(await screen.findByText('New take.mp3')).toBeTruthy()
    await act(async()=>{submit()})
    expect(api.saveAudio.mock.calls[0][1]).toMatchObject({uploadKey:'00000000-0000-4000-8000-0000000000d1'})
    expect(api.saveAudio.mock.calls[0][1]).not.toHaveProperty('durationSeconds')
  })
  it('Remove audio takes the file off on save',async()=>{
    api.saveAudio.mockResolvedValue(ok(null))
    wrap(<AudioAdmin id="a2"/>)
    await screen.findByText('Night.mp3')
    fireEvent.click(screen.getByRole('button',{name:'Remove audio'}))
    expect(screen.getByText('The audio comes off when you save changes.')).toBeTruthy()
    await act(async()=>{submit()})
    expect(api.saveAudio.mock.calls[0][1]).toMatchObject({audioFileId:null})
  })
  it('an empty library says so',async()=>{
    api.listAudioFiles.mockResolvedValue(ok({files:[],next:null}))
    wrap(<AudioAdmin id="a2"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Choose from library'}))
    expect(await screen.findByText('No audio files yet. Upload one to get started.')).toBeTruthy()
  })
  it('an assistant can’t change the file of a live track, but can on a draft one',async()=>{
    wrap(<AudioAdmin id="a2"/>,{owner:false,audio:[track({status:'published'})]})
    await screen.findByText('Night.mp3')
    expect(screen.queryByRole('button',{name:'Choose from library'})).toBeNull()
    expect(screen.getByText('Only the owner can change the file of live audio.')).toBeTruthy()
    cleanup()
    wrap(<AudioAdmin id="a2"/>,{owner:false})
    expect(await screen.findByRole('button',{name:'Choose from library'})).toBeTruthy()
  })
})

describe('deleting an unused file from the picker',()=>{
  const files:AudioFile[]=[file({id:'f2',name:'Used.mp3',usedIn:[{kind:'audio',id:'a9',title:'Other',status:'draft'}]}),file({id:'f4',name:'Spare take.mp3'})]
  beforeEach(()=>{api.listAudioFiles.mockResolvedValue(ok({files,next:null}))})
  it('the owner sees Delete on unused files only; the confirm names the file; the list reloads',async()=>{
    api.deleteAudioFile.mockResolvedValue(ok(null))
    wrap(<AudioAdmin id="a2"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Choose from library'}))
    const dialog=screen.getByRole('dialog',{name:'Choose audio'})
    await within(dialog).findByText('Spare take.mp3')
    expect(within(dialog).queryByRole('button',{name:'Delete Used.mp3'})).toBeNull()
    const calls=api.listAudioFiles.mock.calls.length
    await act(async()=>{fireEvent.click(within(dialog).getByRole('button',{name:'Delete Spare take.mp3'}))})
    expect(asked[0]).toContain('Delete “Spare take.mp3”?')
    expect(api.deleteAudioFile).toHaveBeenCalledWith('f4')
    await waitFor(()=>expect(toast().textContent).toContain('“Spare take.mp3” deleted'))
    await waitFor(()=>expect(api.listAudioFiles.mock.calls.length).toBeGreaterThan(calls))
  })
  it('a refused delete is an alert toast in the server’s words',async()=>{
    api.deleteAudioFile.mockResolvedValue({ok:false,error:'This file is still used by a lesson or a free audio. Remove it from them first.'})
    wrap(<AudioAdmin id="a2"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Choose from library'}))
    await act(async()=>{fireEvent.click(await screen.findByRole('button',{name:'Delete Spare take.mp3'}))})
    await waitFor(()=>expect(screen.getAllByRole('alert').some(a=>a.textContent?.includes('File not deleted. This file is still used by a lesson or a free audio.'))).toBe(true))
  })
  it('the file in use here has no Delete; an assistant sees no Delete at all',async()=>{
    api.listAudioFiles.mockResolvedValue(ok({files:[file({}),files[1]],next:null}))
    wrap(<AudioAdmin id="a2"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Choose from library'}))
    await screen.findByText('Spare take.mp3')
    expect(screen.getByText('In use here')).toBeTruthy()
    expect(screen.queryByRole('button',{name:'Delete Night.mp3'})).toBeNull()
    cleanup()
    wrap(<AudioAdmin id="a2"/>,{owner:false})
    fireEvent.click(await screen.findByRole('button',{name:'Choose from library'}))
    await screen.findByText('Spare take.mp3')
    expect(screen.queryByRole('button',{name:/^Delete /})).toBeNull()
  })
})
