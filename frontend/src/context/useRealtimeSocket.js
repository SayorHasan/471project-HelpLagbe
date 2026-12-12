import { useContext } from "react";
import RealtimeContext from "./RealtimeContext";

export const useRealtimeSocket = () => {
  const socket = useContext(RealtimeContext);
  if (socket === undefined) {
    throw new Error("useRealtimeSocket must be used inside RealtimeProvider.");
  }
  return socket;
};
