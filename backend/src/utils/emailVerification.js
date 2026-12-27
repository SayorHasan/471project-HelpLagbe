// Explicit opt-in for isolated demos. Never infer this from missing mail credentials.
export const skipEmailVerification = () => process.env.SKIP_EMAIL_VERIFICATION === "true";
