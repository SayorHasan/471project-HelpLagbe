import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import User from "./models/User.js";
import { getClientOrigin } from "./utils/clientOrigin.js";
import {
  getRealtimeRooms,
  publishToApprovedProviders,
  publishToUsers,
} from "./utils/realtimeRooms.js";
import {
  ACCESS_COOKIE_NAME,
  readCookie,
} from "./utils/authCookies.js";
import { isCurrentTokenVersion } from "./utils/accessToken.js";

let io;

export const initializeRealtime = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: getClientOrigin(),
      credentials: true,
    },
  });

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
        "_id role isActive providerVerification serviceAreas tokenVersion"
      );

      if (
        !user ||
        !user.isActive ||
        !isCurrentTokenVersion(decoded, user)
      ) {
        return next(new Error("Your account is not authorized."));
      }

      socket.data.userId = user._id.toString();
      socket.data.role = user.role;
      socket.data.providerApproved =
        user.role === "provider" &&
        user.providerVerification === "approved";
      socket.data.serviceAreas = user.serviceAreas;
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

export const emitToUsers = (userIds, event, payload) => {
  if (!io) {
    throw new Error("Realtime server has not been initialized.");
  }

  publishToUsers(io, userIds, event, payload);
};

export const emitToApprovedProviders = (event, payload) => {
  if (!io) {
    throw new Error("Realtime server has not been initialized.");
  }

  publishToApprovedProviders(io, event, payload);
};

export const disconnectUserSockets = (userId) => {
  if (!io) {
    throw new Error("Realtime server has not been initialized.");
  }

  io.in(`user:${userId}`).disconnectSockets(true);
};
