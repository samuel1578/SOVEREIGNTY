'use client'
import {createContext,useContext,useMemo} from 'react'
import {textOf,type CopyMap,type CopyText} from '@/lib/copy'

// PLAN.md Sprint 5.5b (D39 §3) — client components read site copy from here. The server reads each page's copy once
// (lib/services/public.ts getPageCopy) and passes it down: the root layout provides `global` (header, footer, nav) and
// each route adds its own page. Providers nest and merge, so a page's keys sit beside the global ones. A key that no
// provider holds falls back to its code default, so a component never renders blank.
const Copy=createContext<CopyMap>({})

export function CopyProvider({value,children}:{value:CopyMap;children:React.ReactNode}){
  const parent=useContext(Copy)
  const merged=useMemo(()=>({...parent,...value}),[parent,value])
  return <Copy.Provider value={merged}>{children}</Copy.Provider>
}

/** `const t=useCopy()` then `t('contact.heading')`: the published text, or the code default. */
export function useCopy():CopyText{
  const m=useContext(Copy)
  return useMemo(()=>textOf(m),[m])
}
