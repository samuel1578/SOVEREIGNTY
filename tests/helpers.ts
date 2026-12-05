import {runWith} from '@/lib/services/store'
import type {Identity} from '@/lib/types'
// Runs a service call inside a mock request context (D6) as a review identity. There is no second factor (D33).
export function as<T>(id:Identity,fn:()=>Promise<T>):Promise<T>{
  const cookies:Record<string,string>={'rts-review':id}
  return runWith({cookies,mockError:false,writes:[]},fn)
}
