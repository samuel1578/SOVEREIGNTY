import {Home} from '@/components/home'
import {getPublicPage} from '@/lib/services/public'
import {copy} from '@/lib/copy'
import {seo} from '@/lib/seo'
import {MockErrorGate} from '@/components/retry'
export async function generateMetadata(){const r=await getPublicPage('home');return seo({title:r.ok&&r.data.seoTitle||copy('home.seo.title'),description:r.ok&&r.data.seoDescription||copy('home.seo.description'),path:'/'})}
export default async function Page(){const r=await getPublicPage('home');return <MockErrorGate><Home welcome={r.ok?r.data.body:undefined}/></MockErrorGate>}
