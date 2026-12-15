'use client'
import {useCopy} from '@/components/copy-context'
import {useEffect,useRef,useState,type CSSProperties} from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {ArrowUpRight,ArrowRight,X,UserRound,Sun,Moon,LogOut,Globe,ALargeSmall} from 'lucide-react'
import {brand,navLinks} from '@/lib/editorial'
import {useMedia} from '../hooks'
import type {Identity} from '@/lib/types'
import {SovereigntySymbol} from './sovereignty-symbol'
import {AdminLinks,areaOf,TEXT_SIZE_EVENT} from '../admin/nav'
import {SignOutForm} from '../sign-out'
import './menu.css'

const CLOSE_MS=480
const stagger=(i:number)=>({'--i':i} as CSSProperties)

type MenuProps={
  open:boolean
  /** Close and return focus to the trigger (Escape, close button). */
  onClose:()=>void
  /** Close after following a link (focus moves to the new page). */
  onNavigate:()=>void
  role:Identity; path:string; dark:boolean
  onTheme:()=>void
}

/** Keeps the overlay mounted for its closing animation; `phase` drives the CSS. */
function usePresence(open:boolean){
  const reduce=useMedia('(prefers-reduced-motion: reduce)')
  const [shown,setShown]=useState(open)
  if(open&&!shown)setShown(true)
  useEffect(()=>{if(open||!shown)return;const t=setTimeout(()=>setShown(false),reduce?0:CLOSE_MS);return()=>clearTimeout(t)},[open,shown,reduce])
  return shown
}

/** Background scroll lock (with scrollbar compensation), focus-in, Tab trap and Escape. */
function useDialogBehaviour(open:boolean,panel:React.RefObject<HTMLDivElement|null>,onClose:()=>void){
  const close=useRef(onClose)
  useEffect(()=>{close.current=onClose})
  useEffect(()=>{
    if(!open)return
    const html=document.documentElement,body=document.body,gap=window.innerWidth-html.clientWidth
    const prev={overflow:html.style.overflow,body:body.style.overflow,pad:body.style.paddingRight}
    html.style.overflow='hidden';body.style.overflow='hidden';if(gap>0)body.style.paddingRight=gap+'px'
    const el=panel.current
    el?.querySelector<HTMLElement>('.hm-nav a,.hm-admin a')?.focus({preventScroll:true})
    function onKey(e:KeyboardEvent){
      if(e.key==='Escape'){e.preventDefault();close.current();return}
      if(e.key!=='Tab'||!el)return
      const items=Array.from(el.querySelectorAll<HTMLElement>('a[href],button:not([disabled])'))
      if(!items.length)return
      const i=items.indexOf(document.activeElement as HTMLElement)
      e.preventDefault();items[(i+(e.shiftKey?-1:1)+items.length)%items.length].focus()
    }
    document.addEventListener('keydown',onKey)
    return()=>{document.removeEventListener('keydown',onKey);html.style.overflow=prev.overflow;body.style.overflow=prev.body;body.style.paddingRight=prev.pad}
  },[open,panel])
}

export function HamburgerMenu(props:MenuProps){
  const {open,onClose}=props,panel=useRef<HTMLDivElement>(null),shown=usePresence(open)
  useDialogBehaviour(open,panel,onClose)
  if(!shown)return null
  const visitor=props.role==='visitor',admin=isAdminMode(props.role,props.path)
  return <div ref={panel} id="site-menu" className={'hmenu'+(admin?' hm-admin-mode':'')} data-state={open?'open':'closed'} role="dialog" aria-modal="true" aria-label={admin?'Admin menu':'Menu'}>
    <div className="hm-inner">
      <MenuHeader onClose={onClose} onNavigate={props.onNavigate}/>
      <div className="hm-body">
        {admin?<AdminMenuLinks role={props.role} path={props.path} onNavigate={props.onNavigate}/>:<>
          <SovereigntySymbol className="hm-symbol"/>
          <NavigationLinks path={props.path} onNavigate={props.onNavigate}/></>}
      </div>
      <div className={'hm-foot'+(visitor?'':' hm-foot-member')}>
        <AccountActions {...props}/>
        {visitor&&<SignupCTA onNavigate={props.onNavigate}/>}
      </div>
    </div>
  </div>
}

/** D52 — staff on an /admin page get the admin areas in the menu, the same list as the desktop sidebar. */
export const isAdminMode=(role:Identity,path:string)=>(role==='owner'||role==='assistant')&&(path==='/admin'||path.startsWith('/admin/'))

export function AdminMenuLinks({role,path,onNavigate}:{role:Identity;path:string;onNavigate:()=>void}){
  return <nav className="hm-admin" aria-label="Admin"><small className="eyebrow hm-admin-title">{role==='owner'?'Owner':'Assistant'} · Admin</small>
    <AdminLinks area={areaOf(path)} owner={role==='owner'} pick={onNavigate}/>
  </nav>
}

export function MenuHeader({onClose,onNavigate}:{onClose:()=>void;onNavigate:()=>void}){
  return <div className="hm-top">
    <Link href="/" className="hm-logo" onClick={onNavigate} aria-label={`${brand} — home`}>
      <Image className="logo-light" src="/brand/rts-logo-light.png" alt="" width={1600} height={507} sizes="(min-width: 1024px) 320px, 200px"/>
      <Image className="logo-dark" src="/brand/rts-logo-dark.png" alt="" width={1600} height={507} sizes="(min-width: 1024px) 320px, 200px"/>
    </Link>
    <button type="button" className="hm-close" onClick={onClose} aria-label="Close menu"><span className="hm-close-label" aria-hidden>Close</span><X aria-hidden/></button>
  </div>
}

export function NavigationLinks({path,onNavigate}:{path:string;onNavigate:()=>void}){
  const t=useCopy()
  return <nav className="hm-nav" aria-label="Main"><ol>
    {navLinks.map((l,i)=>{const href=l.href,current=path===href||path.startsWith(href+'/')
      return <li key={l.slug} style={stagger(i)}><Link href={href} aria-current={current?'page':undefined} onClick={onNavigate}>
        <span className="hm-num" aria-hidden>{String(i+1).padStart(2,'0')}</span>
        <span className="hm-label">{t(l.label)}</span>
        <ArrowUpRight className="hm-arrow" aria-hidden/>
      </Link></li>})}
  </ol></nav>
}

export function AccountActions({role,path,dark,onTheme,onNavigate}:MenuProps){
  const staff=role==='owner'||role==='assistant',admin=isAdminMode(role,path)
  return <div className="hm-utility">
    {role==='visitor'
      ?<Link className="hm-util" href="/sign-in" onClick={onNavigate}><UserRound aria-hidden/>Sign in</Link>
      :<>
        {/* D52 — staff have no member pages: admin, or the public website from admin. */}
        {admin?<Link className="hm-util" href="/" onClick={onNavigate}><Globe aria-hidden/>View website</Link>
          :<Link className="hm-util" href={staff?'/admin':'/account/library'} onClick={onNavigate}><UserRound aria-hidden/>{staff?'Dashboard':'My library'}</Link>}
        {!staff&&<Link className="hm-util" href="/account" onClick={onNavigate}>Account</Link>}
        {admin&&<button type="button" className="hm-util" onClick={()=>{onNavigate();window.dispatchEvent(new Event(TEXT_SIZE_EVENT))}}><ALargeSmall aria-hidden/>Text size</button>}
        {/* The menu stays open (and its form mounted) until the sign-out has gone through; then it closes, releasing the scroll lock, and / loads. */}
        <SignOutForm className="hm-util" icon={<LogOut aria-hidden/>} onSignedOut={onNavigate}/>
      </>}
    <button type="button" className="hm-util" onClick={onTheme} aria-label={dark?'Switch to light mode':'Switch to dark mode'}>{dark?<Sun aria-hidden/>:<Moon aria-hidden/>}{dark?'Light mode':'Dark mode'}</button>
  </div>
}

export function SignupCTA({onNavigate}:{onNavigate:()=>void}){
  return <Link className="hm-cta" href="/sign-up" onClick={onNavigate}>
    <span className="hm-cta-text">Begin your journey.</span>
    <span className="hm-cta-action">Sign up<ArrowRight aria-hidden/></span>
  </Link>
}
