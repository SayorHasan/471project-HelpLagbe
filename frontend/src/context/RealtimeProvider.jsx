import { useEffect, useMemo } from "react";
import { io } from "socket.io-client";
import { useAuth } from "./AuthContext";
import RealtimeContext from "./RealtimeContext";
import api from "../services/api";

function RealtimeProvider({ children }) {
  const { token } = useAuth();
  const socket = useMemo(() => {
    if (!token) return null;

    return io(new URL(api.defaults.baseURL).origin, {
      auth: { token },
      autoConnect: false,
    });
  }, [token]);

  useEffect(() => {
    if (!socket) return undefined;

    socket.connect();
    return () => socket.disconnect();
  }, [socket]);

  return (
    <RealtimeContext.Provider value={socket}>
      {children}
    </RealtimeContext.Provider>
  );
}

export default RealtimeProvider;
