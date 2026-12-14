import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest'
import {render,cleanup,screen,fireEvent,waitFor,within} from '@testing-library/react'
import {SWRConfig} from 'swr'
import type {ReactNode} from 'react'

// D53 — Admin → Images with mocks off. The owner deletes an earlier image from a slot's history after confirming it;
// an image still in use is refused with the slots' names. A publish that the copy rules stop names each text field,
// with a link to it in Site text.
const ID='11111111-1111-4111-8111-111111111111'
const fake=vi.hoisted(()=>({
  history:[] as unknown[],
  remove:vi.fn(async(_id:string)=>({ok:true,data:undefined}) as {ok:boolean;data?:undefined;error?:string;fieldErrors?:Record<string,string>}),
  publish:vi.fn(async(_s:string)=>({ok:true,data:[]}) as {ok:boolean;data?:string[];error?:string;fieldErrors?:Record<string,string>}),
}))
vi.mock('@/lib/config',async o=>({...await o<object>(),USE_MOCKS:false}))
vi.mock('@/components/shell',()=>({useRole:()=>'owner'}))
vi.mock('next/image',()=>({default:({alt}:{alt:string})=><span role="img" aria-label={alt}/>}))
vi.mock('@/app/actions/media',()=>({
  listImageSections:async()=>({ok:true,data:[section()]}),
  listSlotHistory:async()=>({ok:true,data:fake.history}),
  deleteAsset:fake.remove,publishImages:fake.publish,
  assignSlot:vi.fn(),resetSlot:vi.fn(),discardSlotDraft:vi.fn(),requestImageUpload:vi.fn(),finaliseImageUpload:vi.fn(),
}))
import {Images} from '@/components/admin/images'
import {AdminContext,type Data} from '@/components/admin/shared'

function section(){
  const def={key:'page.about',section:'about',label:'About portrait',usage:'About page',aspect:'4:5',minWidth:800,decorative:false}
  return {key:'about',label:'About',page:'about',slots:[{def,value:{key:def.key,assetId:null,alt:'',focal:{x:.5,y:.5},updatedAt:'',updatedBy:''},
    src:'/x.jpg',alt:'Her',isDefault:false,pending:true}]}
}
const entry={assetId:ID,src:`/img/${ID}/640.webp`,originalName:'old.jpg',alt:'Old',focal:{x:.5,y:.5},assignedAt:'2026-12-01T00:00:00Z',assignedBy:'Owner'}
let messages:string[]=[]
const ui=(owner:boolean,node:ReactNode)=>{
  // The workspace's run: shows the message, and on success refreshes every list (here: the history's fetch again).
  const run=vi.fn(async(fn:()=>Promise<{ok:boolean;error?:string}>,m?:string)=>{const r=await fn();messages.push(r.ok?m??'':r.error??'');return r.ok})
  const confirm=vi.fn((_t:string,_l:string,fn:()=>Promise<unknown>)=>void fn())
  render(<SWRConfig value={{provider:()=>new Map(),dedupingInterval:0}}><AdminContext.Provider value={{d:{} as Data,owner,run,confirm}}>{node}</AdminContext.Provider></SWRConfig>)
}
beforeEach(()=>{
  fake.history=[entry];messages=[];fake.remove.mockReset();fake.publish.mockReset()
  fake.remove.mockImplementation(async()=>({ok:true,data:undefined}));fake.publish.mockImplementation(async()=>({ok:true,data:[]}))
  HTMLDialogElement.prototype.showModal??=function(this:HTMLDialogElement){this.setAttribute('open','')}
})
afterEach(cleanup)

async function openHistory(owner=true){
  ui(owner,<Images section="about"/>)
  fireEvent.click(await screen.findByRole('button',{name:/^History\s*of About portrait$/}))
  return screen.findByText('old.jpg')
}

describe('Images history: delete (owner)',()=>{
  it('an assistant is never offered Delete',async()=>{
    await openHistory(false)
    expect(screen.queryByRole('button',{name:/^Delete:\s*old\.jpg$/})).toBeNull()
  })
  it('asks first, with focus on the confirm button; Keep it returns focus and deletes nothing',async()=>{
    await openHistory()
    const del=screen.getByRole('button',{name:/^Delete:\s*old\.jpg$/})
    fireEvent.click(del)
    const yes=screen.getByRole('button',{name:'Delete image'})
    await waitFor(()=>expect(document.activeElement).toBe(yes))
    expect(del.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(screen.getByRole('button',{name:'Keep it'}))
    await waitFor(()=>expect(document.activeElement).toBe(del))
    expect(screen.queryByRole('button',{name:'Delete image'})).toBeNull()
    expect(fake.remove).not.toHaveBeenCalled()
  })
  it('deletes the asset and the list updates',async()=>{
    await openHistory()
    let done!:()=>void
    fake.remove.mockImplementation(()=>new Promise(r=>{done=()=>r({ok:true,data:undefined})}))
    fireEvent.click(screen.getByRole('button',{name:/^Delete:\s*old\.jpg$/}))
    fireEvent.click(screen.getByRole('button',{name:'Delete image'}))
    // Pending: the button says so and nothing can be pressed twice.
    const busy=await screen.findByRole('button',{name:'Deleting…'}) as HTMLButtonElement
    expect(busy.disabled).toBe(true)
    expect(fake.remove).toHaveBeenCalledWith(ID)
    fake.history=[]
    done()
    expect(await screen.findByText('No previous images yet.')).toBeTruthy()
    expect(messages).toEqual(['Image deleted.'])
  })
  it('an image still in use is refused, naming the slots in plain words',async()=>{
    fake.remove.mockImplementation(async()=>({ok:false,error:'in-use',fieldErrors:{slots:'About portrait, Tier 1 photo'}}))
    await openHistory()
    fireEvent.click(screen.getByRole('button',{name:/^Delete:\s*old\.jpg$/}))
    fireEvent.click(screen.getByRole('button',{name:'Delete image'}))
    const alert=await screen.findByText('This image is still in use: About portrait, Tier 1 photo. Replace it there first.')
    expect(alert.getAttribute('role')).toBe('alert')
    expect(screen.getByText('old.jpg')).toBeTruthy()
  })
  it('any other failure shows its message, and the image stays',async()=>{
    fake.remove.mockImplementation(async()=>({ok:false,error:'Something went wrong. Please try again.'}))
    await openHistory()
    fireEvent.click(screen.getByRole('button',{name:/^Delete:\s*old\.jpg$/}))
    fireEvent.click(screen.getByRole('button',{name:'Delete image'}))
    expect(await screen.findByText('Something went wrong. Please try again.')).toBeTruthy()
    expect(screen.getByText('old.jpg')).toBeTruthy()
    await waitFor(()=>expect(document.activeElement).toBe(screen.getByRole('button',{name:/^Delete:\s*old\.jpg$/})))
  })
  it('a dropped connection is a plain failure, not a crash',async()=>{
    fake.remove.mockImplementation(async()=>{throw new Error('fetch failed')})
    await openHistory()
    fireEvent.click(screen.getByRole('button',{name:/^Delete:\s*old\.jpg$/}))
    fireEvent.click(screen.getByRole('button',{name:'Delete image'}))
    await waitFor(()=>expect(messages).toHaveLength(1))
    expect(screen.getByText('old.jpg')).toBeTruthy()
  })
})

describe('Images publish blocked by text',()=>{
  it('names each field and its section, with a link to the field in Site text',async()=>{
    fake.publish.mockImplementation(async()=>({ok:false,error:'Some required text is empty. Fill it in before publishing.',fieldErrors:{'home.coaching.cta':'This can’t be empty.'}}))
    ui(true,<Images section="about"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Publish page'}))
    const box=(await screen.findByText(/wasn.t published/)).closest('div')!
    expect(box.getAttribute('role')).toBe('alert')
    const link=within(box).getByRole('link',{name:'Coaching button'})
    expect(link.getAttribute('href')).toBe('/admin/text/home#copy-home-coaching-cta')
    expect(within(box).getByText('(coaching)')).toBeTruthy()
    expect(box.textContent).toContain('This can’t be empty.')
    expect(messages).toEqual(['Some required text is empty. Fill it in before publishing.'])
    expect(fake.publish).toHaveBeenCalledWith('about')
  })
  it('a publish that succeeds shows no list',async()=>{
    ui(true,<Images section="about"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Publish page'}))
    await waitFor(()=>expect(messages).toEqual(['Published. The website now shows the new images.']))
    expect(screen.queryByText(/wasn.t published/)).toBeNull()
  })
})
