import {describe,it,expect,vi,afterEach,beforeEach} from 'vitest'
import {render,cleanup,screen,fireEvent,act,waitFor} from '@testing-library/react'

// The code input on the sign-in and sign-up "check your email" screens: labelled, numeric keypad, one-time-code
// autofill, pasted spaces dropped, its length the project's; errors announced; Resend waits Supabase's interval.
const api=vi.hoisted(()=>({verifyEmailCode:vi.fn()}))
vi.mock('@/app/actions/auth',()=>api)
import {EmailCode,cleanCode} from '@/components/email-code'
import {OTP_LENGTH,RESEND_SECONDS} from '@/lib/config'

const CODE='4'.repeat(OTP_LENGTH)
const assign=vi.fn()
beforeEach(()=>{vi.stubGlobal('location',{...window.location,assign})})
afterEach(()=>{cleanup();vi.clearAllMocks();vi.unstubAllGlobals();vi.useRealTimers()})
const input=()=>screen.getByLabelText('Sign-in code') as HTMLInputElement

describe('the code input',()=>{
  it('is labelled, numeric, offers one-time-code autofill and says the intro line',()=>{
    render(<EmailCode email="sam@example.org" next="/account/library" resend={async()=>({ok:true,data:true})}/>)
    expect(screen.getByText("We've emailed you a link and a code. Enter the code here to sign in on this device.")).toBeTruthy()
    expect(input().getAttribute('inputmode')).toBe('numeric')
    expect(input().getAttribute('autocomplete')).toBe('one-time-code')
    expect(input().hasAttribute('maxlength')).toBe(false)
  })
  it('a pasted code keeps only its digits, up to the project’s length',()=>{
    render(<EmailCode email="sam@example.org" next="/" resend={async()=>({ok:true,data:true})}/>)
    fireEvent.change(input(),{target:{value:` ${CODE.slice(0,3)} ${CODE.slice(3)} 99`}})
    expect(input().value).toBe(CODE)
    expect(cleanCode('12-34 56 78 90 12')).toBe('123456789012'.slice(0,OTP_LENGTH))
  })
  it('a correct code goes where the link would',async()=>{
    api.verifyEmailCode.mockResolvedValue({ok:true,data:{next:'/courses/tier-1'}})
    render(<EmailCode email="sam@example.org" next="/courses/tier-1" resend={async()=>({ok:true,data:true})}/>)
    fireEvent.change(input(),{target:{value:CODE}})
    await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Sign in with this code'}))})
    expect(api.verifyEmailCode).toHaveBeenCalledWith('sam@example.org',CODE,'/courses/tier-1')
    expect(assign).toHaveBeenCalledWith('/courses/tier-1')
  })
  it('a refused code is announced as an alert and the input is marked invalid',async()=>{
    api.verifyEmailCode.mockResolvedValue({ok:false,error:"That code isn't right, or it has expired. Check it, or send a new code."})
    render(<EmailCode email="sam@example.org" next="/" resend={async()=>({ok:true,data:true})}/>)
    fireEvent.change(input(),{target:{value:CODE}})
    await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Sign in with this code'}))})
    expect(screen.getByRole('alert').textContent).toBe("That code isn't right, or it has expired. Check it, or send a new code.")
    expect(input().getAttribute('aria-invalid')).toBe('true')
    expect(assign).not.toHaveBeenCalled()
  })
  it('too short: says how many digits, without asking the server',async()=>{
    render(<EmailCode email="sam@example.org" next="/" resend={async()=>({ok:true,data:true})}/>)
    fireEvent.change(input(),{target:{value:'12'}})
    await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Sign in with this code'}))})
    expect(screen.getByRole('alert').textContent).toBe(`Enter the ${OTP_LENGTH}-digit code from the email.`)
    expect(api.verifyEmailCode).not.toHaveBeenCalled()
  })
})

describe('Resend',()=>{
  it('waits Supabase’s interval, then sends again and waits again',async()=>{
    vi.useFakeTimers({shouldAdvanceTime:true})
    const resend=vi.fn(async()=>({ok:true as const,data:true}))
    render(<EmailCode email="sam@example.org" next="/" resend={resend}/>)
    const button=()=>screen.getByRole('button',{name:/^Resend/}) as HTMLButtonElement
    expect(button().disabled).toBe(true)
    expect(button().textContent).toBe(`Resend in ${RESEND_SECONDS}s`)
    await act(async()=>{vi.advanceTimersByTime(RESEND_SECONDS*1000+400)})
    await waitFor(()=>expect(button().disabled).toBe(false))
    await act(async()=>{fireEvent.click(button())})
    expect(resend).toHaveBeenCalledTimes(1)
    expect(screen.getByText('We’ve sent a new link and code. Use the newest one.')).toBeTruthy()
    expect(button().disabled).toBe(true)
  })
  it('a refused resend is announced',async()=>{
    vi.useFakeTimers({shouldAdvanceTime:true})
    render(<EmailCode email="sam@example.org" next="/" resend={async()=>({ok:false,error:'Too many attempts.'})}/>)
    await act(async()=>{vi.advanceTimersByTime(RESEND_SECONDS*1000+400)})
    await waitFor(()=>expect((screen.getByRole('button',{name:/^Resend/}) as HTMLButtonElement).disabled).toBe(false))
    await act(async()=>{fireEvent.click(screen.getByRole('button',{name:/^Resend/}))})
    expect(screen.getByRole('alert').textContent).toBe('Too many attempts.')
  })
})
