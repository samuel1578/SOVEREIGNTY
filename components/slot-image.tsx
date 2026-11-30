'use client'
import {createContext,useCallback,useContext,type ReactNode} from 'react'
import Image,{type ImageProps} from 'next/image'
import {getImage,focalStyle,type GetImage,type SlotKey} from '@/lib/home-media'
import type {SlotImages} from '@/lib/media-types'

// PLAN.md Sprint 4.1 — uploaded images reach every component from here (read once, cached, in app/layout.tsx).
const ImagesContext=createContext<SlotImages>({})
export const ImagesProvider=({images,children}:{images:SlotImages;children:ReactNode})=><ImagesContext.Provider value={images}>{children}</ImagesContext.Provider>

/** `getImage` bound to the uploaded images. */
export function useImages():GetImage{const images=useContext(ImagesContext);return useCallback((k:SlotKey)=>getImage(k,images),[images])}

/** next/image for a slot. Pass `alt=""` where the same photo sits beside text that already says it. */
export function SlotImage({slot,alt,...props}:Omit<ImageProps,'src'|'alt'|'style'>&{slot:SlotKey;alt?:''}){
  const img=useImages()(slot)
  return <Image {...props} src={img.src} alt={alt??img.alt} style={focalStyle(img.focal)}/>
}
