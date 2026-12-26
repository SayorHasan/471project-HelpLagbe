export const opportunityRooms = ({ serviceAreas, serviceCategories }) => {
  const rooms = new Set();
  for (const [prefix, values] of [["area", serviceAreas], ["category", serviceCategories]]) {
    if (!Array.isArray(values)) continue;
    for (const value of values) {
      if (typeof value === "string" && value.trim()) {
        rooms.add(`${prefix}:${value.trim()}`);
      }
    }
  }
  return rooms;
};

export const syncOpportunityRooms = (server, provider, previous) => {
  const next = opportunityRooms(provider);
  const removed = [...previous].filter((room) => !next.has(room));
  const added = [...next].filter((room) => !previous.has(room));
  if (!removed.length && !added.length) return;

  // Target all sessions, including those connected through the Redis adapter.
  const sessions = server.in(`user:${provider._id}`);
  if (removed.length) sessions.socketsLeave(removed);
  if (added.length) sessions.socketsJoin(added);
  sessions.emit("opportunities:refresh");
};

export const getRealtimeRooms = ({
  userId,
  role,
  providerApproved,
  serviceAreas = [],
  serviceCategories = [],
}) => {
  if (!userId) {
    throw new Error("An authenticated user ID is required.");
  }

  const rooms = [`user:${userId}`];
  if (role) {
    rooms.push(`role:${role}`);
  }
  rooms.push(...opportunityRooms({ serviceAreas, serviceCategories }));
  if (role === "provider" && providerApproved) {
    rooms.push("providers:approved");
  }
  return [...new Set(rooms)];
};

export const publishToUsers = (socketServer, userIds, event, payload) => {
  for (const userId of new Set(userIds.filter(Boolean).map(String))) {
    socketServer.to(`user:${userId}`).emit(event, payload);
  }
};

export const publishToRooms = (socketServer, rooms, event, payload) => {
  const uniqueRooms = [
    ...new Set(
      rooms.filter((room) => typeof room === "string" && room.trim())
    ),
  ];
  if (!uniqueRooms.length) return;

  let destination = socketServer.to(uniqueRooms[0]);
  for (const room of uniqueRooms.slice(1)) {
    destination = destination.to(room);
  }
  destination.emit(event, payload);
};

export const publishToApprovedProviders = (socketServer, event, payload) => {
  socketServer.to("providers:approved").emit(event, payload);
};
