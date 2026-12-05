import type {Metadata} from 'next'
import {Suspense,type ReactNode} from 'react'
import {notFound} from 'next/navigation'
import {getPageCopy,getPublicCatalogue,getPublicTiers} from '@/lib/services/public'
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
  if(first==='listen'&&sub){
    const {audio,categories}=await getPublicCatalogue(),cat=categories.find(c=>c.slug===sub)
    if(id){const a=audio.find(x=>x.slug===id&&x.categoryId===cat?.id);return seo({title:`${a?.title||'[Audio title]'} — ${brand}`,description:a?.description,path,image:a?.coverUrl})}
    return seo({title:`${cat?.title||'[Category name]'} — ${brand}`,description:cat?.description,path})
  }
  if(first==='courses'&&sub&&!id){const t=(await getPublicTiers()).find(t=>t.key===sub);return seo({title:`${t?.name||`[TIER ${sub.slice(-1)} NAME]`} — ${brand}`,description:t?.tagline,path})}
  if(isSeoPage(first)&&!sub){const t=textOf(await getPageCopy(first));return seo({title:t(`${first}.seo.title`),description:t(`${first}.seo.description`),path})}
  if(isLegalSlug(first)){const t=textOf(await getPageCopy(first));return seo({title:`${t(legalTitleKey(first))} — ${brand}`,path})}
  const name=first==='sign-in'?'Sign in':first==='sign-up'?'Sign up':first==='admin'?'Dashboard':first==='account'?(sub?'My library':'Account'):first==='checkout'?'Welcome, member.':brand
  return {title:{absolute:name===brand?brand:`${name} — ${brand}`},robots:{index:false,follow:false}}
}

const lazy=(node:ReactNode,fallback:ReactNode=<SkeletonPage/>)=><Suspense fallback={fallback}>{node}</Suspense>

/** Each public route gets its page's copy (D39 §3); the root layout already provides `global`. */
async function Page({pattern,path}:{pattern:string;path:string[]}){
  const node=await Route({pattern,path}),page=path[0]===undefined?undefined:routeCopyPage(path[0])
  return page?<CopyProvider value={await getPageCopy(page)}>{node}</CopyProvider>:node
}

async function Route({pattern,path}:{pattern:string;path:string[]}){
  const [area,b,c,e]=path
  if(area==='admin'){if(path.length>3||c&&!['audio','courses','transcripts','messages','images'].includes(b))notFound();return lazy(<Workspace parts={path.slice(1)}/>)}
  if(area==='listen'&&path.length<=3){
    if(b){
      const {audio,categories}=await getPublicCatalogue(),cat=categories.find(x=>x.slug===b)
      if(!cat)notFound()
      const a=c?audio.find(x=>x.slug===c&&x.categoryId===cat.id):undefined
      if(c&&!a)notFound()
      // F-015 — AudioObject JSON-LD rendered on the server with real values.
      const ld=a&&{'@context':'https://schema.org','@type':'AudioObject',name:a.title,description:a.description,duration:isoDuration(a.durationSeconds),inLanguage:'en-GB',isAccessibleForFree:true}
      return <>{lazy(<AudioLibrary parts={path.slice(1)}/>,<SkeletonPage cards={c?0:6} player={!!c}/>)}{ld&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(ld).replace(/</g,'\\u003c')}}/>}</>
    }
    return lazy(<AudioLibrary/>,<SkeletonPage cards={6}/>)
  }
  if(area==='courses'){
    if(!b)return <Courses/>
    if(!/^tier-[123]$/.test(b))notFound()
    if(!c)return lazy(<TierLanding id={b}/>)
    if(c==='learn'&&e&&path.length===4)return lazy(<Learn key={e} id={b} slug={e}/>,<SkeletonPage player/>)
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
