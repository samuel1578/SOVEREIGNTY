import {serveImage} from '@/lib/img-response'

// D53 — profile photos: /img/a/<asset id>/<width>.webp, from avatars/ only (lib/img-response.ts). Revocable: removing
// or replacing a photo deletes these objects, and the response may only be cached by the member's own browser.
type Props={params:Promise<{id:string;file:string}>}

export async function GET(_:Request,{params}:Props){
  const {id,file}=await params
  return serveImage('avatar',id,file)
}
