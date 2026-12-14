import {describe,it,expect,vi,afterEach} from 'vitest'
import {render,cleanup} from '@testing-library/react'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import type {ReactNode} from 'react'

// Admin polish: the logo always shows in the site header, with an Admin badge on admin pages (desktop by CSS);
// at 1024px and up the admin sidebar sticks under the header and scrolls on its own.
const fake=vi.hoisted(()=>({role:'owner' as string,path:'/admin'}))
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn(),replace:vi.fn(),refresh:vi.fn()}),usePathname:()=>fake.path}))
vi.mock('@/components/hooks',async orig=>({...await orig<typeof import('@/components/hooks')>(),useIdentity:()=>fake.role}))
vi.mock('@/components/copy-context',()=>({useCopy:()=>(k:string)=>k}))
vi.mock('@/app/actions/auth',()=>({switchIdentity:vi.fn()}))
vi.mock('@/components/player',()=>({PlayerProvider:({children}:{children:ReactNode})=><>{children}</>}))
vi.mock('@/components/menu/hamburger-menu',()=>({HamburgerMenu:()=>null}))
import {Shell,isAdminPath} from '@/components/shell'

// jsdom has no matchMedia (the theme hook asks for prefers-color-scheme).
window.matchMedia??=((q:string)=>({matches:false,media:q,onchange:null,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){},dispatchEvent:()=>false})) as unknown as typeof window.matchMedia
// Nor elementFromPoint (the header checks what sits under it while scrolling).
document.elementFromPoint??=()=>null
afterEach(cleanup)
const header=(role:string,path:string)=>{fake.role=role;fake.path=path;return render(<Shell><p>page</p></Shell>).container.querySelector('header')!}

describe('site header on admin pages',()=>{
  it('shows the logo and an Admin badge linking to /admin, for owner and assistant',()=>{
    for(const role of ['owner','assistant']){
      for(const path of ['/admin','/admin/activity','/admin/courses/tier-1']){
        const h=header(role,path)
        expect(h.querySelector('.brand-group .brand .logo')).toBeTruthy()
        const badge=h.querySelector<HTMLAnchorElement>('.brand-group .admin-badge')
        expect(badge?.textContent).toBe('Admin')
        expect(badge?.getAttribute('href')).toBe('/admin')
        cleanup()
      }
    }
  })
  it('no badge outside admin, or for members and visitors',()=>{
    for(const [role,path] of [['owner','/'],['owner','/about'],['member','/admin'],['visitor','/admin'],['member','/account']] as const){
      const h=header(role,path)
      expect(h.querySelector('.brand .logo')).toBeTruthy()
      expect(h.querySelector('.admin-badge')).toBeNull()
      cleanup()
    }
  })
  it('isAdminPath matches /admin and its pages only',()=>{
    expect(['/admin','/admin/','/admin/text/home'].every(isAdminPath)).toBe(true)
    expect(['/','/administer','/about/admin',''].some(isAdminPath)).toBe(false)
  })
})

describe('admin CSS',()=>{
  const css=readFileSync(join(__dirname,'..','app','globals.css'),'utf8')
  const desktop=[...css.matchAll(/@media\(min-width:1024px\)\{([\s\S]*?)\n\}/g)].map(m=>m[1]).join('\n')
  it('at 1024px and up the sidebar is sticky under the header with its own scroll',()=>{
    expect(desktop).toMatch(/\.admin-side\{[^}]*position:sticky/)
    expect(desktop).toMatch(/\.admin-side\{[^}]*top:97px/)
    expect(desktop).toMatch(/\.admin-side\{[^}]*overflow-y:auto/)
    expect(desktop).toMatch(/\.admin-side\{[^}]*height:calc\(100dvh - 97px\)/)
  })
  it('the Admin badge is hidden below 1024px and shown at 1024px and up',()=>{
    expect(css).toMatch(/\n\.admin-badge\{display:none\}/)
    expect(desktop).toMatch(/\.admin-badge\{display:inline-flex/)
  })
})
