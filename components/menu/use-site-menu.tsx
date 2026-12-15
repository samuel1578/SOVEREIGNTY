'use client'
import {useCallback,useEffect,useRef,useState,type RefObject} from 'react'
import {Menu} from 'lucide-react'

/** Below this width the header shows only the hamburger; the desktop nav needs about 920px plus the page margins. */
export const NAV_QUERY='(min-width: 1024px)'

/**
 * The site menu's open state. It closes on a route change, and cleanly when the viewport crosses the nav breakpoint
 * (a foldable opening or closing, a rotation): focus goes back to the trigger, and the scroll lock is released by
 * HamburgerMenu's effect cleanup.
 */
export function useSiteMenu(path:string){
  const [open,setOpen]=useState(false),triggerRef=useRef<HTMLButtonElement>(null)
  // Close on navigation (a render-time reset, not an effect).
  const [seen,setSeen]=useState(path)
  if(seen!==path){setSeen(path);setOpen(false)}
  const close=useCallback(()=>{setOpen(false);triggerRef.current?.focus()},[])
  useEffect(()=>{
    if(!open)return
    const m=matchMedia(NAV_QUERY)
    m.addEventListener('change',close)
    return()=>m.removeEventListener('change',close)
  },[open,close])
  return {open,triggerRef,close,show:()=>setOpen(true),navigate:()=>setOpen(false)}
}
export type SiteMenu=ReturnType<typeof useSiteMenu>

/** The hamburger: a real button, labelled, with its state; shown at every width. */
export function MenuTrigger({open,onOpen,triggerRef}:{open:boolean;onOpen:()=>void;triggerRef:SiteMenu['triggerRef']}){
  return <button ref={triggerRef} type="button" className="mobile-button icon menu-trigger" aria-label="Menu" aria-expanded={open}
    aria-controls={open?'site-menu':undefined} aria-haspopup="dialog" onClick={onOpen}><Menu aria-hidden/></button>
}

/**
 * Hides the desktop nav when the header's contents don't fit at a desktop width (a long admin badge, the phone's large
 * text, a translation), so the header never shows half a nav: the hamburger carries it instead. It remembers the width
 * that was needed and shows the nav again once the header is that wide.
 */
export function useNavFit(inner:RefObject<HTMLElement|null>){
  const [tight,setTight]=useState(false),need=useRef(0)
  useEffect(()=>{
    const el=inner.current;if(!el)return
    const check=()=>{
      const nav=el.querySelector<HTMLElement>('.desktop-nav');if(!nav)return
      if(getComputedStyle(nav).display==='none'){
        if(need.current&&el.clientWidth>=need.current){need.current=0;setTight(false)}
        return
      }
      if(el.scrollWidth>el.clientWidth+1){need.current=el.scrollWidth;setTight(true)}
    }
    check()
    window.addEventListener('resize',check)
    const ro=typeof ResizeObserver==='undefined'?null:new ResizeObserver(check);ro?.observe(el)
    void document.fonts?.ready.then(check)
    return()=>{window.removeEventListener('resize',check);ro?.disconnect()}
  },[inner,tight])
  return tight
}
