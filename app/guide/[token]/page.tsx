import type {Metadata} from 'next'
import {notFound} from 'next/navigation'
import {brand} from '@/lib/editorial'
import {STEPS} from '@/lib/guide/steps'
import {guideAllowed,guideTesting,guideWhatsApp} from '@/lib/guide/access'
import {GuideWizard} from '@/components/guide/wizard'

// The owner's admin guide: a step-by-step walk through the admin while she tests it, and her manual after launch.
// Reached only with the secret token in ADMIN_GUIDE_TOKEN; anything else is a 404. Never indexed, never in the sitemap,
// linked from nowhere. next.config.mjs adds X-Robots-Tag and Referrer-Policy: no-referrer for /guide/:token.
// Static content only (lib/guide/steps.ts): no database, so the page is cacheable.
export const metadata:Metadata={
  title:{absolute:`Admin guide — ${brand}`},
  robots:{index:false,follow:false,nocache:true,googleBot:{index:false,follow:false}},
  referrer:'no-referrer',
}
// cacheComponents needs at least one param at build time. The placeholder is never a valid token, so it is a 404.
export const generateStaticParams=()=>[{token:'__placeholder__'}]

export default async function AdminGuide({params}:{params:Promise<{token:string}>}){
  const {token}=await params
  if(!guideAllowed(token))notFound()
  const testing=guideTesting()
  return <div className="guide gw-page">
    <header className="guide-hero"><div className="wrap">
      <p className="guide-num">Admin guide</p>
      <h1>Your admin, step by step</h1>
      <p className="guide-lede">{testing?'Work through each area at your own pace, try things out, and tell us how it went.':'A short manual for every part of your admin.'}</p>
    </div></header>
    <div className="wrap"><GuideWizard steps={STEPS} testing={testing} whatsapp={testing?guideWhatsApp():undefined}/></div>
  </div>
}
