import type {Metadata} from 'next'
import {Suspense,type ReactNode} from 'react'
import {notFound} from 'next/navigation'
import {getPageCopy,getPublicCatalogue,getPublicTiers} from '@/lib/services/public'
import {catalogAudio,catalogTier,catalogTierAddresses,catalogTiers} from '@/lib/services/catalog'
import {mocksOn} from '@/lib/runtime-target'
import {brand,isLegalSlug,isSeoPage,legalTitleKey,routeCopyPage} from '@/lib/editorial'
import {textOf} from '@/lib/copy'
import {CopyProvider} from '@/components/copy-context'
import {isoDuration} from '@/lib/format'
import {seo} from '@/lib/seo'
import {AudioLibrary,Courses,TierLanding} from '@/components/catalog'
import {Reading} from '@/components/reading'
import {Coaching} from '@/components/coaching'
import {Contact} from '@/components/contact'
import {SignIn} from '@/components/sign-in'
import {SignUp} from '@/components/sign-up'
import {Library,Learn,Account,Checkout} from '@/components/member'
import {Workspace} from '@/components/admin/workspace'
import {MockErrorGate} from '@/components/retry'
import {SkeletonPage} from '@/components/states'

// D7 — public routes read only cached, cookie-less data and never touch searchParams, so they
// prerender. `?mockError=1` is handled client-side (MockErrorGate / service actions).
type RouteProps={params:Promise<Record<string,string>>}
const resolve=(pattern:string,p:Record<string,string>)=>pattern.split('/').map(s=>s.startsWith('[')?p[s.slice(1,-1)]:s)
const PARAM_ROUTES=['listen/[category]','listen/[category]/[audio]','courses/[tier]']

export function makeRoute(pattern:string){
  return {
    metadata:async(props:RouteProps)=>metadataFor(pattern,PARAM_ROUTES.includes(pattern)?resolve(pattern,await props.params):pattern.split('/')),
    Page:async(props:RouteProps)=>Page({pattern,path:pattern.includes('[')?resolve(pattern,await props.params):pattern.split('/')}),
  }
}

/** Static params for public dynamic routes (prerendered; new slugs render on demand and are cached). */
export async function staticParams(pattern:string){
  const params=await knownParams(pattern)
  // Cache Components needs at least one param per dynamic route. With nothing published yet (or mocks off, as in the
  // production CI build, R-03) a placeholder stands in: no such slug exists, so the page answers notFound() for it
  // (bundled docs, generate-static-params "With Cache Components").
  return params.length?params:[Object.fromEntries(pattern.split('/').filter(s=>s.startsWith('[')).map(s=>[s.slice(1,-1),'__placeholder__']))]
}
async function knownParams(pattern:string):Promise<Record<string,string>[]>{
  const {audio,categories}=await getPublicCatalogue()
  if(pattern==='listen/[category]')return categories.map(c=>({category:c.slug}))
  if(pattern==='listen/[category]/[audio]')return audio.map(a=>({category:categories.find(c=>c.id===a.categoryId)?.slug||'',audio:a.slug})).filter(p=>p.category)
  if(pattern==='courses/[tier]')return (await getPublicTiers()).map(t=>({tier:t.key}))
  return []
}

async function metadataFor(pattern:string,[first,sub,id]:string[]):Promise<Metadata>{
  const path='/'+pattern.split('/').map((s,i)=>[first,sub,id][i]??s).join('/')
  // With mocks off a missing name (an outage, or an archived tier) falls back to the section name, never a sample one.
  const sample=(placeholder:string,section:string)=>mocksOn()?placeholder:section
  if(first==='listen'&&sub){
    const {audio,categories}=await getPublicCatalogue(),cat=categories.find(c=>c.slug===sub)
    if(id){const a=audio.find(x=>x.slug===id&&x.categoryId===cat?.id);return seo({title:`${a?.title||sample('[Audio title]','Listen')} — ${brand}`,description:a?.description,path,image:a?.coverUrl})}
    return seo({title:`${cat?.title||sample('[Category name]','Listen')} — ${brand}`,description:cat?.description,path})
  }
  if(first==='courses'&&sub&&!id){
    // PLAN.md 5.5c — an address that isn't a public tier (archived: its owner still opens it, D26; a visitor sees the
    // in-page "not found" with status 200) is never indexed. The page is the same for everyone, so this applies to all.
    const read=await catalogTiers(),t=read.ok?read.data.find(t=>t.key===sub):undefined
    return seo({title:`${t?.name||sample(`[TIER ${sub.slice(-1)} NAME]`,'Courses')} — ${brand}`,description:t?.tagline,path,noindex:read.ok&&!t})
  }
  if(isSeoPage(first)&&!sub){const t=textOf(await getPageCopy(first));return seo({title:t(`${first}.seo.title`),description:t(`${first}.seo.description`),path})}
  if(isLegalSlug(first)){const t=textOf(await getPageCopy(first));return seo({title:`${t(legalTitleKey(first))} — ${brand}`,path})}
  const name=first==='sign-in'?'Sign in':first==='sign-up'?'Sign up':first==='admin'?'Dashboard':first==='account'?(sub?'My library':'Account'):first==='checkout'?'Welcome, member.':brand
  return {title:{absolute:name===brand?brand:`${name} — ${brand}`},robots:{index:false,follow:false}}
}

/** PLAN.md 5.5c — is this a tier address anyone may visit? With mocks on, the three sample tiers as before. With mocks
 *  off, the published and archived slugs (an owner keeps an archived tier, D26; drafts are a 404). If they couldn't be
 *  read, the page renders and shows its error state. */
async function tierAddress(slug:string){
  if(mocksOn())return /^tier-[123]$/.test(slug)
  const r=await catalogTierAddresses()
  return !r.ok||r.data.includes(slug)
}
/** A lesson address that a public tier doesn't have. Mocks on, and archived tiers (their outline is the owner's, read in
 *  the page with their session), leave it to the page. */
async function unknownLesson(tier:string,slug:string){
  if(mocksOn())return false
  const r=await catalogTier(tier)
  return r.ok&&!!r.data&&!r.data.lessons.some(l=>l.slug===slug)
}

const lazy=(node:ReactNode,fallback:ReactNode=<SkeletonPage/>)=><Suspense fallback={fallback}>{node}</Suspense>

/** Each public route gets its page's copy (D39 §3); the root layout already provides `global`. */
async function Page({pattern,path}:{pattern:string;path:string[]}){
  const node=await Route({pattern,path}),page=path[0]===undefined?undefined:routeCopyPage(path[0])
  return page?<CopyProvider value={await getPageCopy(page)}>{node}</CopyProvider>:node
}

async function Route({pattern,path}:{pattern:string;path:string[]}){
  const [area,b,c,e]=path
  // Admin addresses are /admin/<area>/<item>; Courses has one level more, /admin/courses/<tier>/<module> (D54).
  if(area==='admin'){if(path.length>(b==='courses'?4:3)||c&&!['audio','courses','transcripts','messages','images','text'].includes(b))notFound();return lazy(<Workspace parts={path.slice(1)}/>)}
  if(area==='listen'&&path.length<=3){
    if(b){
      // PLAN.md 5.5c — an address the catalogue doesn't have is a 404. If the catalogue couldn't be read, the page
      // renders and shows its error state with a retry (the failed read is cached for a minute, not as a 404).
      const read=await catalogAudio(),{audio,categories}=read.ok?read.data:{audio:[],categories:[]},cat=categories.find(x=>x.slug===b)
      if(read.ok&&!cat)notFound()
      const a=c&&cat?audio.find(x=>x.slug===c&&x.categoryId===cat.id):undefined
      if(read.ok&&c&&!a)notFound()
      // F-015 — AudioObject JSON-LD rendered on the server with real values.
      const ld=a&&{'@context':'https://schema.org','@type':'AudioObject',name:a.title,description:a.description,duration:isoDuration(a.durationSeconds),inLanguage:'en-GB',isAccessibleForFree:true}
      return <>{lazy(<AudioLibrary parts={path.slice(1)}/>,<SkeletonPage cards={c?0:6} player={!!c}/>)}{ld&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(ld).replace(/</g,'\\u003c')}}/>}</>
    }
    return lazy(<AudioLibrary/>,<SkeletonPage cards={6}/>)
  }
  if(area==='courses'){
    if(!b)return <Courses/>
    if(!await tierAddress(b))notFound()
    if(!c)return lazy(<TierLanding id={b}/>)
    if(c==='learn'&&e&&path.length===4&&!await unknownLesson(b,e))return lazy(<Learn key={e} id={b} slug={e}/>,<SkeletonPage player/>)
  }
  if(area==='account'){if(path.length===1)return lazy(<Account/>);if(b==='library'&&path.length===2)return lazy(<Library/>,<SkeletonPage cards={3}/>)}
  if(area==='checkout'&&b==='success'&&path.length===2)return lazy(<Checkout/>)
  if(path.length===1){
    if(area==='philosophy'||area==='about'||isLegalSlug(area)){const [g,p]=await Promise.all([getPageCopy('global'),getPageCopy(area)]);return <MockErrorGate><Reading slug={area} copy={{...g,...p}}/></MockErrorGate>}
    if(area==='coaching')return <Coaching/>
    if(area==='contact')return <Contact/>
    if(area==='sign-in')return lazy(<SignIn/>)
    if(area==='sign-up')return lazy(<SignUp/>)
  }
  void pattern
  notFound()
}
