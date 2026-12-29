const sections = {
  executive:"controls", live:"matching", users:"users", providers:"providers", bookings:"users", disputes:"cases", complaints:"cases", finance:"finance",
  "audit-logs":"audit", unmatched:"requests", reports:"reports", people:"users", jobs:"bookings",
};
export function hasAccess(user,permission) {
  return user?.role === "admin" && user.permissions?.includes(permission);
}
export function adminPage(user,path) {
  const key = sections[path.split("/")[2]];
  return !key || hasAccess(user,key);
}

const workspaces = {
  super: ["Super admin", "Marketplace overview", "Manage access, operations and finances.", "live", "Live Operations"],
  operations: ["Operations admin", "Service operations", "Review applications and match open requests with providers.", "live", "Live Operations"],
  support: ["Support admin", "Customer and provider support", "Prioritize overdue complaints and investigate bookings.", "complaints", "Complaints"],
  finance: ["Finance admin", "Financial overview", "Review refunds, withdrawals and payment discrepancies.", "finance", "Refunds & payouts"],
};

export function adminWorkspace(user) {
  const [label, title, description, path, action] = workspaces[user?.adminLevel] ??
    ["Admin", "Marketplace overview", "Review your assigned queues.", "attention", "Needs Attention"];
  const to = "/admin/" + path;
  return { label, title, description, to, action: adminPage(user, to) ? action : null };
}
