import type {Metadata} from 'next'
import {brand} from '@/lib/editorial'
import {STEPS} from '@/lib/guide/steps'
import {GUIDE_TESTING_MODE,GUIDE_WHATSAPP_NUMBER} from '@/lib/guide/config'
import {GuideWizard} from '@/components/guide/wizard'

// The owner's admin guide: a step-by-step walk through the admin while she tests it, and her manual after launch.
// Public but never indexed (meta here, X-Robots-Tag in next.config.mjs) and not in the sitemap. Static content only
// (lib/guide/steps.ts), no database: the page is prerendered.
export const metadata:Metadata={
  title:{absolute:`Admin guide — ${brand}`},
  robots:{index:false,follow:false,nocache:true,googleBot:{index:false,follow:false}},
}

export default function AdminGuide(){
  return <div className="guide gw-page">
    <header className="guide-hero"><div className="wrap">
      <p className="guide-num">Admin guide</p>
      <h1>Your admin, step by step</h1>
      <p className="guide-lede">{GUIDE_TESTING_MODE?'Work through each area at your own pace, try things out, and tell us how it went.':'A short manual for every part of your admin.'}</p>
    </div></header>
    <div className="wrap"><GuideWizard steps={STEPS} testing={GUIDE_TESTING_MODE} whatsapp={GUIDE_TESTING_MODE?GUIDE_WHATSAPP_NUMBER:undefined}/></div>
  </div>
}
