import {makeRoute} from '@/components/route-view'
const view=makeRoute('admin/courses/[tier]/[module]')
export const generateMetadata=view.metadata
export default view.Page
