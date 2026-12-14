import {makeRoute} from '@/components/route-view'
const view=makeRoute('admin/text/[page]')
export const generateMetadata=view.metadata
export default view.Page
