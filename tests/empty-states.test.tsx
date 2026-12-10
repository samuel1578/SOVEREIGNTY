import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest'
import {render,cleanup,screen,waitFor} from '@testing-library/react'
import {SWRConfig} from 'swr'
import type {ReactNode} from 'react'
import type {TierSummary} from '@/lib/types'

// Gate 1 (docs/reports/member-live-test-2026-12-10.md) — B2: /checkout/success never claims a payment it can't see;
// S3/S4 and the courses page: no tier section renders as an empty grid.
const fake=vi.hoisted(()=>({role:'member' as string,query:'',tiers:[] as unknown[],entitlement:vi.fn(async()=>({ok:true,data:false}))}))
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn(),replace:vi.fn()}),useSearchParams:()=>new URLSearchParams(fake.query),usePathname:()=>'/'}))
vi.mock('@/components/shell',()=>({useRole:()=>fake.role}))
vi.mock('@/app/actions/member',()=>({getEntitlement:fake.entitlement,getLibrary:async()=>({ok:true,data:[]}),getProgress:vi.fn(),listProgress:vi.fn(),
  getContinueListening:async()=>({ok:true,data:null}),listPurchases:vi.fn(),updateProfile:vi.fn(),deleteAccount:vi.fn()}))
vi.mock('@/app/actions/courses',()=>({listTiers:async()=>({ok:true,data:fake.tiers}),getTier:vi.fn(),listLessons:vi.fn(),listModules:vi.fn(),getLesson:vi.fn()}))
vi.mock('@/app/actions/auth',()=>({getSession:async()=>({ok:true,data:{name:'Test',email:'test@example.test'}}),signOut:vi.fn()}))
vi.mock('@/app/actions/audio',()=>({listAudio:async()=>({ok:true,data:[]}),listCategories:vi.fn(),getPlaybackUrl:vi.fn()}))
vi.mock('@/app/actions/checkout',()=>({startCheckout:vi.fn()}))
// Gate 1 B1 — the pages load through one action each, once the identity is known.
vi.mock('@/components/hooks',async orig=>({...await orig<typeof import('@/components/hooks')>(),useKnownRole:()=>fake.role}))
vi.mock('@/app/actions/pages',()=>({
  tierGrid:async()=>({ok:true,data:{tiers:fake.tiers,library:[]}}),
  libraryPage:async()=>({ok:true,data:{session:{name:'Test',email:'test@example.test'},library:[],tiers:fake.tiers,resume:null,audio:[],outlines:{},resumeLesson:null}}),
  learnPage:vi.fn(),tierPage:vi.fn(),accountPage:vi.fn(),
}))
import {Checkout,Library} from '@/components/member'
import {TierGrid,OtherTiers} from '@/components/catalog'

const tier=(key:string,i:number):TierSummary=>({id:'t'+i,key,theme:'brown',label:`Tier ${i}`,name:`Tier ${i} name`,tagline:'',descriptionMd:'',pricePence:4900,currency:'GBP',status:'published',lessonCount:1,totalSeconds:60,samplePrice:false} as unknown as TierSummary)
const fresh=(ui:ReactNode)=>render(<SWRConfig value={{provider:()=>new Map(),dedupingInterval:0}}>{ui}</SWRConfig>)
beforeEach(()=>{fake.role='member';fake.query='';fake.tiers=[];fake.entitlement.mockClear()})
afterEach(cleanup)

describe('/checkout/success (B2)',()=>{
  it('without a session id: a neutral page, no polling, no payment claim',async()=>{
    const {container}=fresh(<Checkout/>)
    expect(screen.getByRole('heading',{name:'Nothing to confirm here'})).toBeTruthy()
    expect(container.textContent).not.toMatch(/payment went through|Confirming your payment/i)
    expect(container.querySelector('a[href="/account/library"]')).toBeTruthy()
    expect(container.querySelector('a[href="/courses"]')).toBeTruthy()
    await new Promise(r=>setTimeout(r,50))
    expect(fake.entitlement).not.toHaveBeenCalled()
  })
  it('a session id starts the confirmation (polls the entitlement)',async()=>{
    fake.query='session_id=cs_test_made_up&tier=tier-1'
    fresh(<Checkout/>)
    expect(screen.getByRole('heading',{name:/Confirming your payment/})).toBeTruthy()
    await waitFor(()=>expect(fake.entitlement).toHaveBeenCalledWith('tier-1'))
  })
  it('signed out: the sign-in prompt, never the neutral or the waiting page',()=>{
    fake.role='visitor'
    fresh(<Checkout/>)
    expect(screen.getByRole('heading',{name:/Please sign in/})).toBeTruthy()
  })
})

describe('tier sections never render empty (S3, S4)',()=>{
  it('the courses grid says so when no tier is published',async()=>{
    fresh(<TierGrid/>)
    await waitFor(()=>expect(screen.getByRole('status').textContent).toBe('No course tiers are available yet. Please check back soon.'))
  })
  it('"Explore other tiers" is hidden when no other tier exists, and shown when one does',async()=>{
    fake.tiers=[tier('tier-1',1)]
    const a=fresh(<OtherTiers id="tier-1"/>)
    await waitFor(()=>expect(a.container.textContent).toBe(''))
    a.unmount()
    fake.tiers=[tier('tier-1',1),tier('tier-2',2)]
    fresh(<OtherTiers id="tier-1"/>)
    await waitFor(()=>expect(screen.getByRole('heading',{name:'Explore other tiers'})).toBeTruthy())
    await waitFor(()=>expect(screen.getByText('Tier 2 name')).toBeTruthy())
  })
  it('the library has no "Explore the tiers" section when no tier is published',async()=>{
    const {container}=fresh(<Library/>)
    await waitFor(()=>expect(container.textContent).toMatch(/Your library is empty/i))
    expect(container.textContent).not.toMatch(/Explore the tiers/)
  })
})
