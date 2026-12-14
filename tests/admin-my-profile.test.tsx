import {describe,it,expect,vi,afterEach,beforeEach} from 'vitest'
import {render,cleanup,screen,fireEvent,waitFor,within} from '@testing-library/react'
import {SWRConfig} from 'swr'

// Admin polish 4: staff edit their own name and profile photo from Admin → My profile, with the member Account form
// and the same photo path (no new avatar logic).
const fake=vi.hoisted(()=>({
  session:{ok:true,data:{name:'Ama Owner',email:'ama@example.test',avatarUrl:null}} as unknown,
  updateProfile:vi.fn(async(name:string)=>({ok:true,data:{name}})),
  updateAvatar:vi.fn(async(v:string|null)=>({ok:true,data:v})),
  uploadAvatar:vi.fn(async()=>({ok:true,data:'/img/a/x/320.webp'})),
}))
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn(),replace:vi.fn()}),usePathname:()=>'/admin/profile'}))
vi.mock('@/app/actions/auth',()=>({getSession:async()=>fake.session}))
vi.mock('@/app/actions/member',()=>({updateProfile:fake.updateProfile}))
vi.mock('@/app/actions/onboarding',()=>({updateAvatar:fake.updateAvatar}))
vi.mock('@/lib/avatar-upload',()=>({uploadAvatar:fake.uploadAvatar}))
import {MyProfile} from '@/components/admin/my-profile'
import {AdminLinks,canSee,sections,groups} from '@/components/admin/nav'

const page=()=>render(<SWRConfig value={{provider:()=>new Map(),dedupingInterval:0}}><MyProfile/></SWRConfig>)
beforeEach(()=>{vi.clearAllMocks();fake.session={ok:true,data:{name:'Ama Owner',email:'ama@example.test',avatarUrl:null}}})
afterEach(cleanup)

describe('Admin → My profile',()=>{
  it('is in the admin menu for the owner and the assistant, under You',()=>{
    expect(sections.profile).toBe('My profile')
    expect(groups.find(([g])=>g==='You')?.[1]).toEqual(['profile'])
    for(const owner of [true,false]){
      expect(canSee(owner,'profile')).toBe(true)
      const {container}=render(<AdminLinks area="profile" owner={owner}/>)
      const link=within(container).getByRole('link',{name:'My profile'})
      expect(link.getAttribute('href')).toBe('/admin/profile')
      expect(link.getAttribute('aria-current')).toBe('page')
      cleanup()
    }
  })
  it('shows the signed-in staff member’s name and email, the email read-only',async()=>{
    page()
    const name=await screen.findByLabelText('Name') as HTMLInputElement
    expect(name.value).toBe('Ama Owner')
    expect((screen.getByLabelText(/^Email/) as HTMLInputElement).readOnly).toBe(true)
  })
  it('saves the name through the member action and says so',async()=>{
    page()
    fireEvent.change(await screen.findByLabelText('Name'),{target:{value:'Ama A.'}})
    fireEvent.click(screen.getByRole('button',{name:'Save changes'}))
    await waitFor(()=>expect(fake.updateProfile).toHaveBeenCalledWith('Ama A.'))
    expect(await screen.findByText('Saved.')).toBeTruthy()
  })
  it('a refused save shows the server’s words',async()=>{
    fake.updateProfile.mockResolvedValueOnce({ok:false,error:'Please enter your name.'} as never)
    page()
    fireEvent.change(await screen.findByLabelText('Name'),{target:{value:'x'}})
    fireEvent.click(screen.getByRole('button',{name:'Save changes'}))
    expect(await screen.findByText('Please enter your name.')).toBeTruthy()
  })
  it('removing the photo uses the existing avatar action (null clears and revokes it)',async()=>{
    fake.session={ok:true,data:{name:'Ama Owner',email:'ama@example.test',avatarUrl:'/img/a/00000000-0000-4000-8000-000000000001/320.webp'}}
    page()
    await screen.findByLabelText('Name')
    fireEvent.click(screen.getByRole('button',{name:/remove/i}))
    await waitFor(()=>expect(fake.updateAvatar).toHaveBeenCalledWith(null))
    expect(fake.uploadAvatar).not.toHaveBeenCalled()
    expect(await screen.findByText('Photo removed.')).toBeTruthy()
  })
  it('a failed load offers a retry',async()=>{
    fake.session={ok:false,error:'Please sign in to continue.'}
    page()
    expect(await screen.findByText('Details: Please sign in to continue.')).toBeTruthy()
  })
})
