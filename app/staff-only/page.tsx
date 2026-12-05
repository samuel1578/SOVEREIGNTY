import {seo} from '@/lib/seo'
import {brand} from '@/lib/editorial'
import {Action} from '@/components/editorial'
import {TEAM_ONLY} from '@/lib/staff-session'
// PLAN.md Sprint 5.4 — where proxy.ts sends a signed-in member who opens /admin: a polite "not available", with no
// admin navigation and no admin data. Static: it says the same thing to everyone.
export const metadata=seo({title:`Team only — ${brand}`,path:'/staff-only',noindex:true})
export default function StaffOnly(){
  return <div className="welcome section"><h1>{TEAM_ONLY}</h1><p>If you’re on the team, sign in with the email address your invitation was sent to.</p><Action href="/">Go to the website</Action></div>
}
