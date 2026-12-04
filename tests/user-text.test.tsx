import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest'
import {render,cleanup,fireEvent} from '@testing-library/react'
import type {ReactNode} from 'react'
import type {Data} from '@/components/admin/shared'
import {AdminContext} from '@/components/admin/shared'
import {Plain,Copy,Article} from '@/components/editorial'
import {SignIn} from '@/components/sign-in'
import {Members} from '@/components/admin/people'
import {Dashboard} from '@/components/admin/dashboard'
import {Messages} from '@/components/admin/messages'

// SECURITY-REVIEW.md F-09 — user-typed text is inert; only trusted copy and sanitised editorial Markdown may carry links.
const link='[Open your sign-in link](//evil.com)'
const js='[Click me](javascript:alert(1))'
const html='<img src=x onerror=alert(1)>'

vi.mock('next/navigation',()=>({
  useRouter:()=>({replace:vi.fn(),push:vi.fn()}),
  useSearchParams:()=>new URLSearchParams('sent=1&email='+encodeURIComponent(link)),
}))
vi.mock('@/app/actions/auth',()=>({sendMagicLink:vi.fn(),signInWithGoogle:vi.fn()}))
vi.mock('@/app/actions/admin',()=>({grantAccess:vi.fn(),removeAccess:vi.fn(),removeStaff:vi.fn(),inviteAssistant:vi.fn()}))
vi.mock('@/app/actions/contact',()=>({setMessageStatus:vi.fn()}))

const d:Data={
  audio:[],categories:[],tiers:[],modules:[],
  lessons:[],
  people:[{id:'u-evil',name:link,email:'evil@example.com',role:'member',joinedAt:'2026-11-19',onboarding:{broughtYou:`${js} ${html}`,marketing:false}}],
  access:{member:[],empty:[]},progress:{'member:l1':0},pages:{},settings:{},
  coaching:{calLink:'',introMd:'',sessionLength:'',pricePence:null,location:'',cancellationPolicy:''},
  messages:[{id:'m1',name:link,email:'evil@example.com',topic:'Feedback on the site or content',message:`${link} ${js} ${html}`,status:'read',createdAt:'2026-11-20T16:05:00Z'}],
  activity:[{id:'a1',actorName:link,action:'Saved',target:`${js} ${html}`,createdAt:'2026-11-20T16:05:00Z'}],
  me:link,
}
const wrap=(children:ReactNode)=>render(<AdminContext.Provider value={{d,owner:true,run:async()=>true,confirm:()=>{}}}>{children}</AdminContext.Provider>)
const evil=(container:HTMLElement)=>container.querySelector('a[href*="evil.com"],a[href^="javascript:"]')

beforeEach(()=>{
  if(!HTMLDialogElement.prototype.showModal)
    Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(this:HTMLDialogElement){this.open=true}})
})
afterEach(cleanup)

describe('F-09 — Plain renders user text inert', ()=>{
  it('keeps a link, javascript: and HTML as text, with no element or attribute', ()=>{
    const {container}=render(<Plain s={`${link} ${js} ${html}`}/>)
    expect(container.textContent).toBe(`${link} ${js} ${html}`)
    expect(container.querySelector('a')).toBeNull()
    expect(container.querySelector('img,script')).toBeNull()
  })
  it('still shows the [PLACEHOLDER] pill without interpreting it', ()=>{
    const {container}=render(<Plain s="[TIER 1 NAME]"/>)
    expect(container.querySelector('.placeholder')?.textContent).toBe('[TIER 1 NAME]')
    expect(container.querySelector('a')).toBeNull()
  })
})

describe('F-09 — places the report lists', ()=>{
  it('the sign-in screen echoes the email as plain text', ()=>{
    const {container}=render(<SignIn/>)
    expect(container.textContent).toContain(link)
    expect(evil(container)).toBeNull()
  })
  it('the Members table, the profile dialog and the access dialog show a name as plain text', ()=>{
    const {container,getByText}=wrap(<Members/>)
    expect(container.textContent).toContain(link)
    expect(evil(container)).toBeNull()
    fireEvent.click(getByText('View profile'))
    const dialog=container.querySelector('dialog')!
    expect(dialog.textContent).toContain(link)
    expect(dialog.textContent).toContain(js)
    expect(dialog.textContent).toContain(html)
    expect(evil(dialog)).toBeNull()
  })
  it('the dashboard greeting and activity show the name and admin text as plain text', ()=>{
    const {container}=wrap(<Dashboard stats={{}} greeting={link}/>)
    expect(container.textContent).toContain(link)
    expect(container.textContent).toContain(js)
    expect(container.textContent).toContain(html)
    expect(evil(container)).toBeNull()
  })
  it('a contact message shows the visitor text as plain text', ()=>{
    const {container}=wrap(<Messages id="m1"/>)
    expect(container.querySelector('.message-body')?.textContent).toBe(`${link} ${js} ${html}`)
    expect(evil(container)).toBeNull()
  })
})

describe('F-09 — trusted Markdown is still restricted', ()=>{
  const slashHost='/'+String.fromCharCode(92)+'evil.com'
  it('keeps a backslash-host Markdown target on our own site', ()=>{
    const {container}=render(<Article value={`[x](${slashHost})`}/>)
    const href=container.querySelector('a')?.getAttribute('href')??''
    expect(new URL(href,'https://site.test').origin).toBe('https://site.test')
  })
  it('Copy refuses to turn a backslash host into a link', ()=>{
    const {container}=render(<Copy s={`[x](${slashHost})`}/>)
    expect(container.textContent).toContain('[x]('+slashHost+')')
    expect(container.querySelector('a')).toBeNull()
  })
  it('renders an image only from our own image route', ()=>{
    const {container}=render(<Article value={'![remote](https://evil.test/a.png)\n\n![ours](/img/asset/640.webp)'}/>)
    const images=Array.from(container.querySelectorAll('img'))
    expect(images.some(i=>i.getAttribute('src')==='/img/asset/640.webp')).toBe(true)
    expect(images.some(i=>i.getAttribute('src')?.includes('evil.test'))).toBe(false)
  })
})
