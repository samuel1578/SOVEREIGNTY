// C2 — the tier intent carried through sign-in / sign-up (`?intent=purchase:tier-1`).
// `purchase:` is the canonical form; `buy:` is still accepted so links already shared keep working.
export const purchaseIntent=(tierId:string)=>`purchase:${tierId}`
/** The tier number ('1' | '2' | '3') named by an intent, or undefined. */
export function intentTier(v:string|null|undefined):string|undefined{
  return v?.match(/^(?:purchase|buy):tier-([123])$/)?.[1]
}
