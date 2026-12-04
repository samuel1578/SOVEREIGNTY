import {connection} from 'next/server'
import {envProblems} from '@/lib/env'

// PLAN.md Sprint 5.1 — health check for the host and for uptime monitoring. 200 when the running environment meets the
// contract for this sprint (lib/env.ts), 503 when it doesn't. The response never names a variable or shows a value;
// the server log names the variables only.
export async function GET(){
  await connection()
  const problems=envProblems()
  const headers={'Cache-Control':'no-store'}
  if(problems.length){
    console.error('[rts health] environment:',problems.map(p=>`${p.name} ${p.problem}`).join(', '))
    return Response.json({status:'unavailable'},{status:503,headers})
  }
  return Response.json({status:'ok'},{headers})
}
