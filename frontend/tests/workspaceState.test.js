import assert from "node:assert/strict";
import test from "node:test";
import { refreshWorkspaceState, subscribeToWorkspaceState } from "../src/utils/workspaceState.js";

test("workspace refresh notifies all subscribers and unsubscribes cleanly", (t) => {
  const original = globalThis.window;
  const target = new EventTarget();
  globalThis.window = target;
  t.after(() => {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  });
  let overview = 0;
  let sidebar = 0;
  const stopOverview = subscribeToWorkspaceState(() => { overview += 1; });
  const stopSidebar = subscribeToWorkspaceState(() => { sidebar += 1; });

  refreshWorkspaceState();
  assert.deepEqual([overview, sidebar], [1, 1]);
  stopOverview();
  refreshWorkspaceState();
  assert.deepEqual([overview, sidebar], [1, 2]);
  stopSidebar();
  refreshWorkspaceState();
  assert.deepEqual([overview, sidebar], [1, 2]);
});
