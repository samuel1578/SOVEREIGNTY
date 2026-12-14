import {serveImage} from '@/lib/img-response'

// PLAN.md Sprint 5.7, D53 — site images: /img/<asset id>/<width>.webp, from variants/ only (lib/img-response.ts).
// Not /media: public/media already serves the films. Profile photos have their own route, /img/a/<id>/<width>.webp.
type Props={params:Promise<{id:string;file:string}>}

export async function GET(_:Request,{params}:Props){
  const {id,file}=await params
  return serveImage('site',id,file)
}
