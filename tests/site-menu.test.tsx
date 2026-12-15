import {describe,it,expect,vi,afterEach,beforeEach} from 'vitest'
import {render,cleanup,screen,fireEvent,waitFor,act} from '@testing-library/react'
import {useRef} from 'react'

// The open hamburger menu on a foldable: a labelled button with its state, focus into the menu and trapped there,
// Escape and Close return focus to the button, the page behind stays still, and the menu closes on a route change
// and when the viewport crosses the nav breakpoint (unfolding, rotating), with nothing left locked.
const mq=vi.hoisted(()=>({wide:false,listeners:new Map<string,Set<()=>void>>()}))
vi.mock('next/navigation',()=>({useRouter:()=>({replace:vi.fn(),push:vi.fn()}),usePathname:()=>'/'}))
window.matchMedia=((q:string)=>({
  get matches(){return q.includes('reduced-motion')?true:q.includes('1024')?mq.wide:false},media:q,
  addEventListener:(_:string,f:()=>void)=>{if(!mq.listeners.has(q))mq.listeners.set(q,new Set());mq.listeners.get(q)!.add(f)},
  removeEventListener:(_:string,f:()=>void)=>{mq.listeners.get(q)?.delete(f)},
}) as unknown as MediaQueryList)
import {HamburgerMenu} from '@/components/menu/hamburger-menu'
import {MenuTrigger,NAV_QUERY,useNavFit,useSiteMenu} from '@/components/menu/use-site-menu'

function Header({path='/'}:{path?:string}){
  const m=useSiteMenu(path)
  return <><MenuTrigger open={m.open} onOpen={m.show} triggerRef={m.triggerRef}/><main><a href="#page">On the page</a></main>
    <HamburgerMenu open={m.open} onClose={m.close} onNavigate={m.navigate} role="visitor" path={path} dark={false} onTheme={()=>{}} onSignOut={()=>{}}/></>
}
const trigger=()=>screen.getByRole('button',{name:'Menu'})
const locked=()=>document.documentElement.style.overflow==='hidden'&&document.body.style.overflow==='hidden'
const open=()=>fireEvent.click(trigger())
/** The viewport crosses 1024px, as when the Fold opens or closes. */
const cross=(wide:boolean)=>act(()=>{mq.wide=wide;for(const f of [...mq.listeners.get(NAV_QUERY)??[]])f()})

beforeEach(()=>{mq.wide=false;mq.listeners.clear()})
afterEach(()=>{cleanup();document.documentElement.style.overflow='';document.body.style.overflow=''})

describe('the hamburger',()=>{
  it('is a labelled button that says whether the menu is open and which element it controls',()=>{
    render(<Header/>)
    expect(trigger().tagName).toBe('BUTTON')
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(trigger().hasAttribute('aria-controls')).toBe(false)
    open()
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(trigger().getAttribute('aria-controls')).toBe('site-menu')
    expect(screen.getByRole('dialog',{name:'Menu'}).id).toBe('site-menu')
  })
})

describe('opening and closing',()=>{
  it('opening moves focus into the menu and locks the page behind',()=>{
    render(<Header/>)
    open()
    const dialog=screen.getByRole('dialog',{name:'Menu'})
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.closest('.hm-nav')).toBeTruthy()
    expect(locked()).toBe(true)
  })
  it('Tab and Shift+Tab stay inside the menu',()=>{
    render(<Header/>)
    open()
    const dialog=screen.getByRole('dialog'),items=[...dialog.querySelectorAll<HTMLElement>('a[href],button:not([disabled])')]
    items[items.length-1].focus()
    fireEvent.keyDown(document,{key:'Tab'})
    expect(document.activeElement).toBe(items[0])
    fireEvent.keyDown(document,{key:'Tab',shiftKey:true})
    expect(document.activeElement).toBe(items[items.length-1])
  })
  it('Escape closes it, returns focus to the hamburger and releases the scroll lock',async()=>{
    render(<Header/>)
    open()
    fireEvent.keyDown(document,{key:'Escape'})
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger())
    expect(locked()).toBe(false)
    await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull())
  })
  it('the Close button does the same',async()=>{
    render(<Header/>)
    open()
    fireEvent.click(screen.getByRole('button',{name:'Close menu'}))
    expect(document.activeElement).toBe(trigger())
    expect(locked()).toBe(false)
    await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull())
  })
  it('a route change closes it and releases the lock',async()=>{
    const {rerender}=render(<Header path="/"/>)
    open()
    rerender(<Header path="/listen"/>)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(locked()).toBe(false)
    await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('unfolding or rotating while the menu is open',()=>{
  it('crossing the nav breakpoint closes it cleanly: focus on the hamburger, no lock, no overlay, no listener left',async()=>{
    render(<Header/>)
    open()
    expect(locked()).toBe(true)
    cross(true)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger())
    expect(locked()).toBe(false)
    await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull())
    expect(mq.listeners.get(NAV_QUERY)?.size??0).toBe(0)
  })
  it('folding back (wide to narrow) does the same, and the menu opens again afterwards',async()=>{
    mq.wide=true
    render(<Header/>)
    open()
    cross(false)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(locked()).toBe(false)
    await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull())
    open()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(locked()).toBe(true)
  })
  it('a resize that stays on one side of the breakpoint leaves it open',()=>{
    render(<Header/>)
    open()
    act(()=>{window.dispatchEvent(new Event('resize'))})
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
  })
})

describe('the desktop nav never shows half-fitted',()=>{
  const size={client:1100,scroll:1100}
  function Fit(){
    const inner=useRef<HTMLDivElement>(null),tight=useNavFit(inner)
    return <div ref={inner} data-testid="inner"><nav className="desktop-nav" style={tight?{display:'none'}:undefined}/><output>{tight?'tight':'fits'}</output></div>
  }
  beforeEach(()=>{
    vi.spyOn(HTMLElement.prototype,'clientWidth','get').mockImplementation(function(this:HTMLElement){return this.dataset.testid==='inner'?size.client:0})
    vi.spyOn(HTMLElement.prototype,'scrollWidth','get').mockImplementation(function(this:HTMLElement){return this.dataset.testid==='inner'?size.scroll:0})
  })
  afterEach(()=>{vi.restoreAllMocks()})
  it('hides the nav when the header overflows, and shows it again once the header is wide enough',()=>{
    size.client=1100;size.scroll=1100
    render(<Fit/>)
    expect(screen.getByText('fits')).toBeTruthy()
    size.client=1040;size.scroll=1180
    act(()=>{window.dispatchEvent(new Event('resize'))})
    expect(screen.getByText('tight')).toBeTruthy()
    size.client=1120;size.scroll=1120
    act(()=>{window.dispatchEvent(new Event('resize'))})
    expect(screen.getByText('tight')).toBeTruthy()
    size.client=1200;size.scroll=1200
    act(()=>{window.dispatchEvent(new Event('resize'))})
    expect(screen.getByText('fits')).toBeTruthy()
  })
})
