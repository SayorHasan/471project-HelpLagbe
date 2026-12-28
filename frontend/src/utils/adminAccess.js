const sections = {
  live:"matching", users:"users", providers:"providers", bookings:"users", disputes:"cases", complaints:"cases", finance:"finance",
  "audit-logs":"audit", unmatched:"requests", reports:"reports", people:"users", jobs:"bookings",
};
export function hasAccess(user,permission) {
  return user?.role === "admin" && user.permissions?.includes(permission);
}
export function adminPage(user,path) {
  const key = sections[path.split("/")[2]];
  return !key || hasAccess(user,key);
}
