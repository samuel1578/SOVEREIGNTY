import 'server-only'
import {UserError} from './errors'
import {result,store,guard,log,coachingDefaults} from './store'
import {checkFields,valid} from './fields'
import {adminArgs,type CoachingInput} from '../schemas/admin'
import {mocksOn} from '../runtime-target'
import {loadCoaching,saveCoaching} from '../backend/settings'
// Sprint 5.5a — mocks off, coaching settings live in public.site_settings ('coaching'): readable by everyone, written by
// staff (an assistant may write this one setting, never its price; D23, 0004). Saves merge keys (R-04).
export const getCoachingSettings=()=>result(()=>mocksOn()?{...store.coaching}:loadCoaching(coachingDefaults()),{live:true})
export const saveCoachingSettings=(input:CoachingInput)=>result(async()=>{
  guard();checkFields('saveCoachingSettings',input)
  const [{calLink,introMd,sessionLength,location,cancellationPolicy,pricePence}]=valid(adminArgs.saveCoachingSettings,[input])
  if(calLink&&!/^https:\/\/cal\.com\//.test(calLink))throw new UserError('Booking link (Cal.com)')
  if(!mocksOn())return saveCoaching({calLink,introMd,sessionLength,location,cancellationPolicy,...(pricePence!==undefined&&{pricePence})})
  store.coaching={calLink,introMd,sessionLength,location,cancellationPolicy,pricePence:pricePence===undefined?store.coaching.pricePence:pricePence};log('Saved','Coaching settings')
},{live:true})
