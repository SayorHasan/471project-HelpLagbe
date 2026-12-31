const WORKSPACE_STATE_REFRESH = "helplagbe:workspace-state-refresh";

export const refreshWorkspaceState = () => {
  window.dispatchEvent(new Event(WORKSPACE_STATE_REFRESH));
};

export const subscribeToWorkspaceState = (listener) => {
  window.addEventListener(WORKSPACE_STATE_REFRESH, listener);
  return () => window.removeEventListener(WORKSPACE_STATE_REFRESH, listener);
};
