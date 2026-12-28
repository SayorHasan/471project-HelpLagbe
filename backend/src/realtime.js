import { can } from "./utils/adminAccess.js";
import { sendPush } from "./services/push.js";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { createClient } from "redis";
import User from "./models/User.js";
import Booking from "./models/Booking.js";
import {
  getClientOrigin,
  isAllowedSocketOrigin,
} from "./utils/clientOrigin.js";
import {
  getRealtimeRooms,
  syncOpportunityRooms,
  publishToApprovedProviders,
  publishToRooms,
  publishToUsers,
} from "./utils/realtimeRooms.js";
import {
  ACCESS_COOKIE_NAME,
  readCookie,
} from "./utils/authCookies.js";
import { isCurrentTokenVersion } from "./utils/accessToken.js";

let io;
let redisClients;
// Only an invalidation signal crosses the socket. The API checks access again.
let operationsTimer;
function notifyOperations() {
  if (!io || operationsTimer) return;
  operationsTimer = setTimeout(() => {
    operationsTimer = undefined;
    io?.to("admin:operations").emit("operations:changed");
  }, 1200);
  operationsTimer.unref();
}

export async function connectedProviders() {
  if (!io) return null;
  try {
    const sessions = await io.in("role:provider").fetchSockets();
    return [...new Set(sessions.map(s => s.data.userId))];
  } catch {
    // A Redis outage must not show a misleading zero or hide the job queues.
    return null;
  }
}

const OPEN_WORKSPACE_STATUSES = ["confirmed", "in-progress"];

const acknowledge = (callback, response) => {
  if (typeof callback === "function") callback(response);
};

export const initializeRealtime = async (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: getClientOrigin(),
      credentials: true,
    },
    // CORS does not cover WebSockets, so another website could otherwise open
    // a connection using a logged-in visitor's cookie.
    allowRequest: (req, callback) =>
      callback(null, isAllowedSocketOrigin(req.headers.origin)),
  });

  if (process.env.REDIS_URL) {
    const pubClient = createClient({ url: process.env.REDIS_URL });
    const subClient = pubClient.duplicate();
    pubClient.on("error", () => {
      console.error("Socket.IO Redis publisher connection error.");
    });
    subClient.on("error", () => {
      console.error("Socket.IO Redis subscriber connection error.");
    });

    const connections = await Promise.allSettled([
      pubClient.connect(),
      subClient.connect(),
    ]);
    const connectionError = connections.find(
      (connection) => connection.status === "rejected"
    );
    if (connectionError) {
      clearTimeout(operationsTimer);
  operationsTimer = undefined;
  const realtimeServer = io;
      io = undefined;
      if (realtimeServer) {
        await new Promise((resolve) => realtimeServer.close(resolve));
      }
      await Promise.allSettled([pubClient.destroy(), subClient.destroy()]);
      throw new Error("Unable to connect the Socket.IO Redis adapter.", {
        cause: connectionError.reason,
      });
    }

    io.adapter(createAdapter(pubClient, subClient));
    redisClients = { pubClient, subClient };
    console.info("Socket.IO Redis adapter enabled.");
  } else {
    console.info("REDIS_URL is unset; using the in-memory Socket.IO adapter.");
  }

  io.use(async (socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      readCookie(socket.handshake.headers.cookie, ACCESS_COOKIE_NAME);
    if (!token) {
      return next(new Error("Authentication required."));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return next(new Error("Invalid authentication token."));
    }

    try {
      const user = await User.findById(decoded.id).select(
        "_id role adminLevel isActive providerVerification serviceAreas serviceCategories tokenVersion"
      );

      if (
        !user ||
        !user.isActive ||
        !isCurrentTokenVersion(decoded, user)
      ) {
        return next(new Error("Your account is not authorized."));
      }

      socket.data.userId = user._id.toString();
      socket.data.operations = can(user, "matching");
      socket.data.canInvestigate = can(user,"cases");
      socket.data.role = user.role;
      socket.data.providerApproved =
        user.role === "provider" &&
        user.providerVerification === "approved";
      socket.data.serviceAreas = user.serviceAreas;
      socket.data.serviceCategories = user.serviceCategories;
      socket.data.tokenExpiresAt = decoded.exp
        ? decoded.exp * 1000
        : null;

      return next();
    } catch {
      console.error("Socket user lookup failed during authentication.");
      return next(new Error("Unable to authenticate this connection."));
    }
  });

  io.on("connection", (socket) => {
    for (const room of getRealtimeRooms(socket.data)) {
      socket.join(room);
    }

    if (socket.data.operations) socket.join("admin:operations");
    if (socket.data.role === "provider") {
      notifyOperations();
      socket.on("disconnect", notifyOperations);
    }

    socket.on("workspace:join", async (bookingId, callback) => {
      if (typeof bookingId !== "string" || !mongoose.isValidObjectId(bookingId)) {
        acknowledge(callback, { success: false, message: "Invalid booking ID." });
        return;
      }

      try {
        const booking = await Booking.findById(bookingId).select(
          "customer provider status"
        );
        if (!booking || !OPEN_WORKSPACE_STATUSES.includes(booking.status)) {
          acknowledge(callback, {
            success: false,
            message: "Workspace is not available.",
          });
          return;
        }

        const userId = socket.data.userId;
        const isParticipant =
          socket.data.canInvestigate ||
          booking.customer?.toString() === userId ||
          booking.provider?.toString() === userId;
        if (!isParticipant) {
          acknowledge(callback, {
            success: false,
            message: "You are not part of this booking.",
          });
          return;
        }

        const room = `booking:${booking._id}`;
        await socket.join(room);
        acknowledge(callback, { success: true });
      } catch {
        acknowledge(callback, {
          success: false,
          message: "Unable to join this workspace.",
        });
      }
    });

    socket.on("workspace:leave", (bookingId) => {
      if (typeof bookingId === "string" && mongoose.isValidObjectId(bookingId)) {
        socket.leave(`booking:${bookingId.toLowerCase()}`);
      }
    });

    if (socket.data.tokenExpiresAt) {
      const expiryTimeout = setTimeout(
        () => socket.disconnect(true),
        Math.max(0, socket.data.tokenExpiresAt - Date.now())
      );
      expiryTimeout.unref?.();
      socket.on("disconnect", () => clearTimeout(expiryTimeout));
    }
  });

  return io;
};

export const refreshProviderOpportunities = (provider, previous) => {
  if (!io) return;
  try {
    if (provider.role === "provider" && previous) {
      syncOpportunityRooms(io, provider, previous);
    }
    const sessions = io.to(`user:${provider._id}`);
    if (provider.role === "provider" && !previous) {
      const rooms = getRealtimeRooms({
        userId: String(provider._id),
        role: provider.role,
        serviceAreas: provider.serviceAreas,
        serviceCategories: provider.serviceCategories,
        providerApproved: provider.isActive && provider.providerVerification === "approved",
      });
      sessions.socketsJoin(rooms);
    }
    notifyOperations();
    sessions.emit("workspace:sync");
  } catch (error) {
    // A realtime failure must not turn a committed save into an HTTP error.
    console.error("Failed to refresh provider opportunities", error);
  }
};

export const emitToUsers = (userIds, event, payload) => {
  if (!io) {
    throw new Error("Realtime server has not been initialized.");
  }

  if (event === "notification:new") sendPush(userIds).catch(() => console.warn("Push queue unavailable"));
  if (/^(booking|request|quotation):/.test(event)) notifyOperations();
  publishToUsers(io, userIds, event, payload);
};

export const emitToRooms = (rooms, event, payload) => {
  if (!io) {
    throw new Error("Realtime server has not been initialized.");
  }

  publishToRooms(io, rooms, event, payload);
};

export const emitToApprovedProviders = (event, payload) => {
  if (!io) {
    throw new Error("Realtime server has not been initialized.");
  }

  publishToApprovedProviders(io, event, payload);
};

export const emitToBookingRoom = (bookingId, event, payload) => {
  if (!io) {
    throw new Error("Realtime server has not been initialized.");
  }

  io.to(`booking:${bookingId}`).emit(event, payload);
};

export const closeRealtime = async () => {
  const realtimeServer = io;
  io = undefined;
  const clients = redisClients;
  redisClients = undefined;
  try {
    if (realtimeServer) {
      await new Promise((resolve) => realtimeServer.close(resolve));
    }
  } finally {
    if (clients) {
      await Promise.allSettled([
        clients.pubClient.quit(),
        clients.subClient.quit(),
      ]);
    }
  }
};

export const disconnectUserSockets = (userId) => {
  if (!io) {
    throw new Error("Realtime server has not been initialized.");
  }

  io.in(`user:${userId}`).disconnectSockets(true);
};
