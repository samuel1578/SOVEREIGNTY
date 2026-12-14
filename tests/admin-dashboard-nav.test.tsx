import {describe,it,expect,vi,afterEach} from 'vitest'
import {render,cleanup,within} from '@testing-library/react'
import type {Data} from '@/components/admin/shared'
import {AdminContext} from '@/components/admin/shared'
import {Dashboard,sentence} from '@/components/admin/dashboard'
import {HamburgerMenu} from '@/components/menu/hamburger-menu'

// D52 — dashboard option B with navigation cards; the hamburger carries the admin areas for staff on /admin.
vi.mock('next/navigation',()=>({useRouter:()=>({replace:vi.fn(),push:vi.fn()}),usePathname:()=>'/admin'}))
afterEach(cleanup)
window.matchMedia??=((q:string)=>({matches:false,media:q,addEventListener(){},removeEventListener(){}}) as unknown as MediaQueryList)

const d:Data={
  audio:[],categories:[],tiers:[{id:'t1',label:'Tier 1'}] as Data['tiers'],modules:[],lessons:[],
  people:[{id:'u1',name:'Ama',email:'ama@example.com',role:'member',joinedAt:new Date().toISOString()}] as Data['people'],
  access:{},progress:{},settings:{},
  coaching:{calLink:'',introMd:'',sessionLength:'',pricePence:null,location:'',cancellationPolicy:''},
  messages:[{id:'m1',name:'A',email:'a@example.com',topic:'x',message:'hi',status:'new',createdAt:new Date().toISOString()}] as Data['messages'],
  activity:[{id:'a1',actorName:'System',action:'Team',target:'Team',createdAt:new Date().toISOString()}],
  me:'Admin',
}
const dash=(owner:boolean)=>render(<AdminContext.Provider value={{d,owner,run:async()=>true,confirm:()=>{}}}><Dashboard stats={{Members:1}} greeting="Good morning, Admin."/></AdminContext.Provider>)

describe('D52 — admin dashboard',()=>{
  it('activity reads as a sentence and drops targets that only repeat the change',()=>{
    expect(sentence({actorName:'System',action:'Team',target:'Team'})).toEqual({who:'System',verb:'changed the team',what:''})
    expect(sentence({actorName:'Ama',action:'Status',target:'Tier 1'})).toEqual({who:'Ama',verb:'changed the status of',what:'Tier 1'})
    expect(sentence({actorName:'Ama',action:'Created',target:'Lesson'})).toEqual({who:'Ama',verb:'created',what:'Lesson'})
  })
  it('shows what needs you, and a navigation card for every area the owner can use',()=>{
    const {getByRole}=dash(true)
    expect(within(getByRole('region',{name:'Needs you'})).getByRole('link').getAttribute('href')).toBe('/admin/messages')
    const cards=within(getByRole('region',{name:'Go to'})).getAllByRole('link').map(a=>a.getAttribute('href'))
    expect(cards).toEqual(expect.arrayContaining(['/admin/messages','/admin/tiers','/admin/team','/admin/settings','/admin/activity','/admin/text']))
    expect(cards).not.toContain('/admin')
  })
  it('an assistant gets no cards for owner-only areas',()=>{
    const cards=within(dash(false).getByRole('region',{name:'Go to'})).getAllByRole('link').map(a=>a.getAttribute('href'))
    for(const k of ['/admin/tiers','/admin/team','/admin/settings','/admin/activity'])expect(cards).not.toContain(k)
    expect(cards).toContain('/admin/text')
  })
})

describe('D52 — admin hamburger',()=>{
  const menu=(role:'owner'|'member',path:string)=>render(<HamburgerMenu open onClose={()=>{}} onNavigate={()=>{}} role={role} path={path} dark={false} onTheme={()=>{}} onSignOut={()=>{}}/>)
  it('staff on /admin see the admin areas, View website and no member links',()=>{
    const {getByRole,queryByRole}=menu('owner','/admin/text/home')
    const nav=getByRole('navigation',{name:'Admin'})
    expect(within(nav).getByRole('link',{name:/Site text/}).getAttribute('aria-current')).toBe('page')
    expect(within(nav).getByRole('link',{name:/Team/})).toBeTruthy()
    expect(queryByRole('navigation',{name:'Main'})).toBeNull()
    expect(getByRole('link',{name:/View website/}).getAttribute('href')).toBe('/')
    expect(queryByRole('link',{name:'Account'})).toBeNull()
  })
  it('on public pages and for members the menu is the website menu',()=>{
    expect(menu('owner','/courses').queryByRole('navigation',{name:'Admin'})).toBeNull()
    cleanup()
    const m=menu('member','/admin')
    expect(m.queryByRole('navigation',{name:'Admin'})).toBeNull()
    expect(m.getByRole('link',{name:'Account'})).toBeTruthy()
  })
})
