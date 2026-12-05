import {Home} from '@/components/home'
import {getPageCopy} from '@/lib/services/public'
import {textOf} from '@/lib/copy'
import {seo} from '@/lib/seo'
import {MockErrorGate} from '@/components/retry'
export async function generateMetadata(){const t=textOf(await getPageCopy('home'));return seo({title:t('home.seo.title'),description:t('home.seo.description'),path:'/'})}
export default async function Page(){return <MockErrorGate><Home copy={await getPageCopy('home')}/></MockErrorGate>}
