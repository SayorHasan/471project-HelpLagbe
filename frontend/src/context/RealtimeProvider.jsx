import { useEffect, useMemo } from "react";
import { io } from "socket.io-client";
import { useAuth } from "./useAuth";
import RealtimeContext from "./RealtimeContext";
import api from "../services/api";

function RealtimeProvider({ children }) {
  const { isAuthenticated, refreshWorkspaceState } = useAuth();
  const socket = useMemo(() => {
    if (!isAuthenticated) return null;

    return io(new URL(api.defaults.baseURL, window.location.origin).origin, {
      withCredentials: true,
      autoConnect: false,
    });
  }, [isAuthenticated]);

  useEffect(() => {
    if (!socket) return undefined;

    const handleDisconnect = (reason) => {
      if (reason === "io server disconnect") {
        window.dispatchEvent(new Event("auth:session-expired"));
      }
    };
    socket.on("disconnect", handleDisconnect);
    socket.on("workspace:sync", refreshWorkspaceState);
    socket.on("opportunities:refresh", refreshWorkspaceState);
    socket.connect();
    return () => {
      socket.off("disconnect", handleDisconnect);
      socket.off("workspace:sync", refreshWorkspaceState);
      socket.off("opportunities:refresh", refreshWorkspaceState);
      socket.disconnect();
    };
  }, [socket, refreshWorkspaceState]);

  return (
    <RealtimeContext.Provider value={socket}>
      {children}
    </RealtimeContext.Provider>
  );
}

export default RealtimeProvider;
