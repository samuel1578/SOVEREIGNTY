// PLAN.md Sprint 0.2, SECURITY-REVIEW.md F-04 — the deploy guard. It fails closed: every build and every start
// must say what it is. NODE_ENV is not used, because `next build` always sets it to production.

/** The only valid values of DEPLOY_TARGET. There is no default. */
export const DEPLOY_TARGETS=['local','preview','production']

/**
 * True where review mode and mocks may run.
 * @param {string | undefined} target
 * @returns {boolean}
 */
export const isDemoTarget=target=>target==='local'||target==='preview'

/**
 * Returns an error message when DEPLOY_TARGET is missing or unknown, or when a production build would ship
 * review mode or the mock backend; otherwise null. Pure: reads only the values passed in.
 * @param {Record<string, string | undefined>} env
 * @returns {string | null}
 */
export function deployGuardError(env){
  const target=env.DEPLOY_TARGET
  if(!target||!DEPLOY_TARGETS.includes(target))
    return `Refusing to build or start: DEPLOY_TARGET is ${target?`"${target}"`:'missing'}. Set it to exactly one of: ${DEPLOY_TARGETS.join(', ')}. See .env.example.`
  if(target==='preview'){
    const missing=[]
    if(!env.PREVIEW_AUTH_USER?.trim())missing.push('PREVIEW_AUTH_USER')
    if(!env.PREVIEW_AUTH_PASSWORD?.trim())missing.push('PREVIEW_AUTH_PASSWORD')
    if(missing.length)return `Refusing to build or start: DEPLOY_TARGET=preview, but ${missing.join(' and ')} ${missing.length===1?'is':'are'} missing or empty. `+
      'The preview demo must be password-protected. Set both PREVIEW_AUTH_USER and PREVIEW_AUTH_PASSWORD (server-only). See .env.example.'
  }
  if(target!=='production')return null
  const problems=[]
  if(env.NEXT_PUBLIC_REVIEW==='1')problems.push("NEXT_PUBLIC_REVIEW is '1' (review mode: role switcher, any-6-digit security code, sample prices)")
  if(env.NEXT_PUBLIC_USE_MOCKS==='true')problems.push("NEXT_PUBLIC_USE_MOCKS is 'true' (the in-memory mock backend is on)")
  if(!problems.length)return null
  return `Refusing to build or start: DEPLOY_TARGET=production, but ${problems.join(' and ')}. `+
    'Unset both for production. They are only for DEPLOY_TARGET=local or preview.'
}
