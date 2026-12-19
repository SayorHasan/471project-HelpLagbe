// Demo/presentation switch. Only the exact text "true" turns it on, so a
// missing or misspelled value keeps the normal email-verification rules.
export const isEmailVerificationSkipped = (env = process.env) =>
  env.SKIP_EMAIL_VERIFICATION === "true";
