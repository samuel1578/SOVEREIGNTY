import {makeRoute} from '@/components/route-view'
const view=makeRoute('admin/images/[section]')
export const generateMetadata=view.metadata
export default view.Page
