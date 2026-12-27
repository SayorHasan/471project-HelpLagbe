const grants = {
  super: ["users","bookings","cases","providers","finance","audit","roles","controls","reports","matching","requests"],
  operations: ["users","bookings","cases","providers","matching","requests","reports"],
  support: ["users","bookings","cases","requests"],
  finance: ["bookings","finance","reports"],
};

// Accounts created before scoped access existed retain their original privileges.
export const adminLevel = user => user.adminLevel ?? "super";
export const permissions = user => user.role === "admin" && Object.hasOwn(grants,adminLevel(user))
  ? grants[adminLevel(user)] : [];
export const can = (user,permission) => permissions(user).includes(permission);
export const requireAccess = permission => (req,res,next) => {
  if (req.user.role !== "admin" || can(req.user,permission)) return next();
  return res.status(403).json({ message:"Your admin role does not allow this action." });
};
export const eligibleAdmins = permission => ({
  role:"admin", isActive:true,
  adminLevel:{ $in:[null,...Object.keys(grants).filter(level => grants[level].includes(permission))] },
});
