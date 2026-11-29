// PLAN.md Sprint 0.2 — production build guard.
// "Production build" has one explicit definition: DEPLOY_TARGET=production. NODE_ENV is not used,
// because `next build` always sets NODE_ENV=production and the review/demo deploy must keep building.
// Mocks follow lib/config.ts: they are on unless NEXT_PUBLIC_USE_MOCKS is exactly 'false'.

/**
 * Returns an error message when a production build would ship review mode or the mock backend,
 * otherwise null. Pure: reads only the values passed in.
 * @param {Record<string, string | undefined>} env
 * @returns {string | null}
 */
export function deployGuardError(env){
  if(env.DEPLOY_TARGET!=='production')return null
  const problems=[]
  if(env.NEXT_PUBLIC_REVIEW==='1')problems.push("NEXT_PUBLIC_REVIEW is '1' (review mode: role switcher, any-6-digit security code, sample prices)")
  if(env.NEXT_PUBLIC_USE_MOCKS!=='false')problems.push("NEXT_PUBLIC_USE_MOCKS is not 'false' (the in-memory mock backend is on)")
  if(!problems.length)return null
  return `Refusing to build: DEPLOY_TARGET=production, but ${problems.join(' and ')}. `+
    "Unset NEXT_PUBLIC_REVIEW and set NEXT_PUBLIC_USE_MOCKS=false for production, or leave DEPLOY_TARGET unset (or 'preview') for a review build."
}
