// The owner's admin guide (/guide) and the sign-in code: fixed settings, kept in code rather than env vars.

/** Shows the questions, per-step results and the "Send your answers" step. false → a plain manual. */
export const GUIDE_TESTING_MODE:boolean=true
/** Where "Send on WhatsApp" goes: country code first, digits only. */
export const GUIDE_WHATSAPP_NUMBER='233505643297'
/** The sign-in code's length: must match Supabase → Authentication → Email → "Email OTP Length". */
export const AUTH_OTP_LENGTH=6
