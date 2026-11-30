import 'server-only'
import {UserError} from './errors'
import {result,store,guard,log} from './store'
import {checkFields,valid} from './fields'
import {adminArgs,type CoachingInput} from '../schemas/admin'
// TODO(backend): Supabase — read public coaching settings.
export const getCoachingSettings=()=>result(()=>({...store.coaching}))
// TODO(backend): Supabase — persist staff edits.
export const saveCoachingSettings=(input:CoachingInput)=>result(()=>{guard();checkFields('saveCoachingSettings',input);const [{calLink,introMd,sessionLength,location,cancellationPolicy,pricePence=store.coaching.pricePence}]=valid(adminArgs.saveCoachingSettings,[input]);if(calLink&&!/^https:\/\/cal\.com\//.test(calLink))throw new UserError('Booking link (Cal.com)');store.coaching={calLink,introMd,sessionLength,location,cancellationPolicy,pricePence};log('Saved','Coaching settings')})
