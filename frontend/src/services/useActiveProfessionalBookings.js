import { useEffect, useState } from "react";
import { useAuth } from "../context/useAuth";
import { useRealtimeSocket } from "../context/useRealtimeSocket";
import { getCustomerBookings } from "./bookingService";
import { activeBookingByProvider } from "../utils/professionalContact";

export default function useActiveProfessionalBookings() {
  const { user } = useAuth();
  const socket = useRealtimeSocket();
  const owner = user?.role === "customer" ? String(user.id || user._id || "") : "";
  const [state, setState] = useState({ owner: "", bookings: [] });
  useEffect(() => {
    if (!owner) return undefined;
    let active = true;
    let version = 0;
    const refresh = async () => {
      const request = ++version;
      try {
        const { bookings = [] } = await getCustomerBookings();
        if (active && request === version) setState({ owner, bookings });
      } catch {
        if (active && request === version) setState({ owner, bookings: [] });
      }
    };
    refresh();
    socket?.on("booking:created", refresh);
    socket?.on("booking:updated", refresh);
    socket?.on("connect", refresh);
    return () => {
      active = false;
      socket?.off("booking:created", refresh);
      socket?.off("booking:updated", refresh);
      socket?.off("connect", refresh);
    };
  }, [owner, socket]);
  return {
    isCustomer: Boolean(owner),
    activeBookings: activeBookingByProvider(state.owner === owner ? state.bookings : []),
  };
}
