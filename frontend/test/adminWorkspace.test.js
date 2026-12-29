import test from "node:test";
import assert from "node:assert/strict";
import { adminPage, adminWorkspace } from "../src/utils/adminAccess.js";
import { permissions } from "../../backend/src/utils/adminAccess.js";

for (const [adminLevel, action, denied] of [
  ["super", "live", []],
  ["operations", "live", ["finance", "audit-logs"]],
  ["support", "complaints", ["live", "providers", "reports", "finance", "audit-logs"]],
  ["finance", "finance", ["live", "users", "bookings", "complaints", "providers", "audit-logs"]],
]) {
  test(`${adminLevel} overview uses an authorized action and respects server grants`, () => {
    const user = { role: "admin", adminLevel };
    user.permissions = permissions(user);
    const workspace = adminWorkspace(user);
    assert.ok(workspace.action);
    assert.equal(workspace.to, "/admin/" + action);
    assert.ok(adminPage(user, workspace.to));
    for (const page of denied) assert.equal(adminPage(user, "/admin/" + page), false);
    assert.equal(adminWorkspace({ ...user, permissions: [] }).action, null);
  });
}
