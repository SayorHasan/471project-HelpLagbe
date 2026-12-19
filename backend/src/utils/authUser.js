// One shape for "the signed-in user", used by login and /api/auth/me so both
// always return the same fields, including the saved profile photo.
export const serializeAuthUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone || "",
  profileImage: user.profileImage || "",
  emailVerified: user.emailVerified ?? true,
  createdAt: user.createdAt,
  providerVerification: user.providerVerification,
});
