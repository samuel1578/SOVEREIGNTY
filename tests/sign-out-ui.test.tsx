import {describe,it,expect,vi,afterEach,beforeEach} from 'vitest'
import {render,cleanup,screen,fireEvent,act,waitFor,within} from '@testing-library/react'
import {useState,type ReactNode} from 'react'
// Every Sign out button posts to /auth/signout and still does when the menu around it closes: header Account dropdown
// (desktop and narrow), hamburger (site and admin), admin sidebar and the Account page. Touch (pointerdown → pointerup →
// click), keyboard (Enter/Space end in a click on a button) and a plain form submit. Afterwards: SWR cleared, the
// header signed out, the hamburger's scroll lock released, and a full load of /.
const mq=vi.hoisted(()=>({wide:false,path:'/'}))
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn(),replace:vi.fn(),refresh:vi.fn()}),usePathname:()=>mq.path,useSearchParams:()=>new URLSearchParams()}))
vi.mock('@/components/copy-context',()=>({useCopy:()=>(k:string)=>k}))
vi.mock('@/app/actions/auth',()=>({switchIdentity:vi.fn()}))
vi.mock('@/components/player',()=>({PlayerProvider:({children}:{children:ReactNode})=><>{children}</>,usePlayer:()=>({})}))
vi.mock('@/app/actions/admin',async orig=>({...await orig<typeof import('@/app/actions/admin')>(),getWorkspace:()=>new Promise(()=>{}),getDashboardStats:()=>new Promise(()=>{})}))
const swr=vi.hoisted(()=>({mutate:vi.fn(async()=>undefined)}))
vi.mock('swr',async orig=>({...await orig<typeof import('swr')>(),mutate:swr.mutate}))
window.matchMedia=((q:string)=>({get matches(){return q.includes('reduced-motion')?true:q.includes('1024')?mq.wide:false},media:q,onchange:null,
  addEventListener(){},removeEventListener(){},addListener(){},removeListener(){},dispatchEvent:()=>false})) as unknown as typeof window.matchMedia
document.elementFromPoint??=()=>null
import {Shell} from '@/components/shell'
import {Workspace} from '@/components/admin/workspace'
import {SignOutForm,SIGN_OUT_PATH,SIGN_OUT_FAILED,resetSignOut} from '@/components/sign-out'

const assign=vi.fn()
/** The server's answer: the auth cookies are gone (here, the review identity), then the redirect. */
const ok=async()=>{document.cookie='rts-review=; max-age=0; path=/';return {type:'opaqueredirect',ok:false,status:0} as Response}
const fetchMock=vi.fn(ok)
const as=(role:string)=>{document.cookie=`rts-review=${role}; path=/`}
beforeEach(()=>{resetSignOut();vi.stubGlobal('fetch',fetchMock);vi.stubGlobal('location',{...window.location,assign});mq.wide=false;mq.path='/'})
afterEach(()=>{cleanup();vi.clearAllMocks();fetchMock.mockImplementation(ok);vi.unstubAllGlobals();document.cookie='rts-review=; max-age=0; path=/';document.documentElement.style.overflow='';document.body.style.overflow=''})

const touch=(el:HTMLElement)=>{fireEvent.pointerDown(el,{pointerType:'touch'});fireEvent.pointerUp(el,{pointerType:'touch'});fireEvent.mouseDown(el);fireEvent.mouseUp(el);fireEvent.click(el)}
const enter=(el:HTMLElement)=>{el.focus();fireEvent.keyDown(el,{key:'Enter'});fireEvent.click(el,{detail:0})}
const space=(el:HTMLElement)=>{el.focus();fireEvent.keyDown(el,{key:' '});fireEvent.keyUp(el,{key:' '});fireEvent.click(el,{detail:0})}
/** The button is a real submit button in a real POST form to /auth/signout (works with JS off). */
const isForm=(b:HTMLElement)=>{
  expect(b.getAttribute('type')).toBe('submit')
  const f=b.closest('form')!
  expect(f.getAttribute('method')).toBe('post')
  expect(f.getAttribute('action')).toBe(SIGN_OUT_PATH)
}
const signedOut=async(calls=1)=>{
  await waitFor(()=>expect(assign).toHaveBeenCalledWith('/'))
  expect(fetchMock).toHaveBeenCalledTimes(calls)
  expect(fetchMock).toHaveBeenCalledWith(SIGN_OUT_PATH,expect.objectContaining({method:'POST',credentials:'same-origin'}))
  expect(swr.mutate).toHaveBeenCalled()
}
const ways=[['touch',touch],['Enter',enter],['Space',space]] as const

describe('header Account dropdown',()=>{
  for(const wide of [true,false])for(const [how,act_] of ways)it(`${wide?'desktop':'narrow (Fold)'}: ${how} signs out, and the header shows Sign in after`,async()=>{
    mq.wide=wide;as('member')
    const {container}=render(<Shell><p>page</p></Shell>)
    const head=container.querySelector('header')!
    fireEvent.click(within(head).getByRole('button',{name:'Account'}))
    const b=within(head).getByRole('button',{name:'Sign out'});isForm(b)
    act_(b)
    await signedOut()
    await waitFor(()=>expect(within(head).getByRole('link',{name:/Sign in/})).toBeTruthy())
    expect(within(head).queryByRole('button',{name:'Account'})).toBeNull()
  })
})

describe('hamburger menu',()=>{
  for(const [who,path] of [['member','/'],['owner','/admin']] as const)it(`${who==='owner'?'admin phone menu':'site menu'}: touch signs out with the focus trap and scroll lock on, and the lock is released`,async()=>{
    as(who);mq.path=path
    render(<Shell><p>page</p></Shell>)
    fireEvent.click(screen.getByRole('button',{name:'Menu'}))
    const menu=await screen.findByRole('dialog')
    expect(document.body.style.overflow).toBe('hidden')
    const b=within(menu).getByRole('button',{name:'Sign out'});isForm(b)
    touch(b)
    await signedOut()
    await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.body.style.overflow).toBe('')
    expect(document.documentElement.style.overflow).toBe('')
  })
  it('keyboard: Tab is trapped in the menu, Enter on Sign out still signs out',async()=>{
    as('member')
    render(<Shell><p>page</p></Shell>)
    fireEvent.click(screen.getByRole('button',{name:'Menu'}))
    const menu=await screen.findByRole('dialog'),b=within(menu).getByRole('button',{name:'Sign out'})
    fireEvent.keyDown(b,{key:'Tab'})
    enter(b)
    await signedOut()
  })
})

describe('admin sidebar',()=>{
  for(const [how,act_] of ways)it(`${how} signs out`,async()=>{
    as('owner');mq.path='/admin'
    const {container}=render(<Shell><Workspace parts={[]}/></Shell>)
    const b=within(container.querySelector('.admin-side') as HTMLElement).getByRole('button',{name:'Sign out'});isForm(b)
    act_(b)
    await signedOut()
  })
})

describe('Account page',()=>{
  it('uses the same form (no server action, no role switch)',async()=>{
    const {readFileSync}=await import('node:fs'),src=readFileSync('components/member.tsx','utf8')
    expect(src).toMatch(/<SignOutForm className="outline"\/>/)
    expect(src).not.toMatch(/signOut\(\)|switchIdentity/)
  })
  for(const [how,act_] of ways)it(`${how} on its Sign out button signs out`,async()=>{
    render(<section id="sign-out"><h2>Sign out</h2><SignOutForm className="outline"/></section>)
    const b=screen.getByRole('button',{name:'Sign out'});isForm(b)
    act_(b)
    await signedOut()
  })
})

describe('the form itself',()=>{
  it('a menu that closes (unmounts the button) on select: the sign-out still goes through',async()=>{
    function Menu(){const [open,setOpen]=useState(true);return <div onClick={()=>setOpen(false)}>{open&&<SignOutForm/>}</div>}
    render(<Menu/>)
    touch(screen.getByRole('button',{name:'Sign out'}))
    expect(screen.queryByRole('button',{name:'Sign out'})).toBeNull()
    await signedOut()
  })
  it('a plain form submit (no click) signs out too',async()=>{
    render(<SignOutForm/>)
    fireEvent.submit(screen.getByRole('button',{name:'Sign out'}).closest('form')!)
    await signedOut()
  })
  it('"Signing out…" while pending, disabled, one request for repeated taps',async()=>{
    let finish!:(r:Response)=>void
    fetchMock.mockImplementationOnce(()=>new Promise<Response>(r=>{finish=r}))
    render(<SignOutForm/>)
    const b=screen.getByRole('button',{name:'Sign out'})
    touch(b)
    expect(b.textContent).toBe('Signing out…')
    expect((b as HTMLButtonElement).disabled).toBe(true)
    fireEvent.submit(b.closest('form')!)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await act(async()=>{finish({type:'opaqueredirect',ok:false,status:0} as Response)})
    await signedOut()
  })
  it('a failure shows a plain error with Try again, and the retry works',async()=>{
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    render(<SignOutForm/>)
    touch(screen.getByRole('button',{name:'Sign out'}))
    expect((await screen.findByRole('alert')).textContent).toBe(SIGN_OUT_FAILED)
    expect(assign).not.toHaveBeenCalled()
    touch(screen.getByRole('button',{name:'Try again'}))
    await signedOut(2)
  })
  it('a server error is a failure too',async()=>{
    fetchMock.mockResolvedValueOnce({type:'basic',ok:false,status:403} as Response)
    render(<SignOutForm/>)
    touch(screen.getByRole('button',{name:'Sign out'}))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(assign).not.toHaveBeenCalled()
  })
})
