import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest'
import {render,cleanup,screen,fireEvent,waitFor} from '@testing-library/react'
import {SWRConfig} from 'swr'
import type {ReactNode} from 'react'

// Phase A (D51) — the "Site text" admin area over the 5.5b copy actions. Drafts are saved field by field with the
// version that was loaded; only the owner is offered Publish page (the action re-checks anyway).
const fake=vi.hoisted(()=>({
  fields:[] as unknown[],
  save:vi.fn(async(..._a:unknown[])=>({ok:true,data:'v2'})),publish:vi.fn(async()=>({ok:true,data:['home.hero.title']})),
  discard:vi.fn(async()=>({ok:true,data:[]})),
}))
vi.mock('@/app/actions/copy',()=>({getDraftCopy:async()=>({ok:true,data:fake.fields}),saveCopyDraft:fake.save,publishPage:fake.publish,discardPage:fake.discard}))
import {SiteText} from '@/components/admin/site-text'
import {AdminContext,type Data} from '@/components/admin/shared'

const field=(o:Record<string,unknown>={})=>({key:'home.hero.title',label:'Hero title',section:'Hero',kind:'text',maxLength:80,required:true,
  defaultValue:'Original',draft:null,published:null,changed:false,...o})
const ui=(owner:boolean,node:ReactNode)=>{
  const run=vi.fn(async(fn:()=>Promise<{ok:boolean}>)=>(await fn()).ok)
  const confirm=vi.fn((_t:string,_l:string,fn:()=>Promise<unknown>)=>void fn())
  render(<SWRConfig value={{provider:()=>new Map(),dedupingInterval:0}}><AdminContext.Provider value={{d:{} as Data,owner,run,confirm}}>{node}</AdminContext.Provider></SWRConfig>)
}
beforeEach(()=>{fake.fields=[field()];fake.save.mockClear();fake.publish.mockClear();fake.discard.mockClear()})
afterEach(cleanup)

describe('Site text',()=>{
  it('lists every editable page',()=>{
    ui(true,<SiteText/>)
    expect(screen.getByRole('link',{name:'Home'}).getAttribute('href')).toBe('/admin/text/home')
    expect(screen.getByRole('link',{name:'Privacy Policy'})).toBeTruthy()
  })
  it('an unknown page is not found',()=>{
    ui(true,<SiteText page="admin"/>)
    expect(screen.queryByRole('textbox')).toBeNull()
  })
  it('shows the original text, and saves a changed draft with the version it loaded',async()=>{
    fake.fields=[field({draft:'Draft',published:'Live',changed:true,version:'v1'})]
    ui(true,<SiteText page="home"/>)
    const box=await screen.findByRole('textbox') as HTMLInputElement
    expect(box.value).toBe('Draft')
    fireEvent.change(box,{target:{value:'New words'}})
    fireEvent.click(screen.getByRole('button',{name:'Save draft'}))
    await waitFor(()=>expect(fake.save).toHaveBeenCalledWith('home.hero.title','New words','v1'))
  })
  it('the owner publishes a page with changes',async()=>{
    fake.fields=[field({draft:'Draft',published:null,changed:true,version:'v1'})]
    ui(true,<SiteText page="home"/>)
    fireEvent.click(await screen.findByRole('button',{name:'Publish page'}))
    await waitFor(()=>expect(fake.publish).toHaveBeenCalledWith('home'))
  })
  it('an assistant is never offered Publish page',async()=>{
    fake.fields=[field({draft:'Draft',published:null,changed:true,version:'v1'})]
    ui(false,<SiteText page="home"/>)
    await screen.findByRole('textbox')
    expect(screen.queryByRole('button',{name:'Publish page'})).toBeNull()
    expect(screen.getByText('The owner publishes these changes.')).toBeTruthy()
  })
  it('nothing changed: no Publish or Discard',async()=>{
    ui(true,<SiteText page="home"/>)
    await screen.findByRole('textbox')
    expect(screen.queryByRole('button',{name:'Publish page'})).toBeNull()
    expect(screen.queryByRole('button',{name:'Discard'})).toBeNull()
  })
  it('each field has the id a refused publish links to, and a link with it lands on the field',async()=>{
    history.replaceState(null,'','/admin/text/home#copy-home-hero-title')
    try{
      ui(true,<SiteText page="home"/>)
      const box=await screen.findByRole('textbox')
      expect(box.id).toBe('copy-home-hero-title')
      await waitFor(()=>expect(document.activeElement).toBe(box))
    }finally{history.replaceState(null,'','/')}
  })
})
