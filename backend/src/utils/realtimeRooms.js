export const getRealtimeRooms = ({ userId, role, providerApproved }) => {
  if (!userId) {
    throw new Error("An authenticated user ID is required.");
  }

  const rooms = [`user:${userId}`];
  if (role === "provider" && providerApproved) {
    rooms.push("providers:approved");
  }
  return rooms;
};

export const publishToUsers = (socketServer, userIds, event, payload) => {
  for (const userId of new Set(userIds.filter(Boolean).map(String))) {
    socketServer.to(`user:${userId}`).emit(event, payload);
  }
};

export const publishToApprovedProviders = (socketServer, event, payload) => {
  socketServer.to("providers:approved").emit(event, payload);
};
