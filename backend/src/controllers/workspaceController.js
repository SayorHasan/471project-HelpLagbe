import { can } from "../utils/adminAccess.js";
import { getMessageLengthError } from "../utils/messageValidation.js";
import mongoose from "mongoose";
import path from "node:path";
import Booking from "../models/Booking.js";
import Message from "../models/Message.js";
import { removeUploadedFiles } from "../middleware/uploadMiddleware.js";
import { emitToBookingRoom, emitToRooms } from "../realtime.js";
import {
  paginationMetadata,
  parsePagination,
} from "../utils/pagination.js";

const OPEN_STATUSES = ["confirmed", "in-progress"];
const workspaceUploadDirectory = path.resolve(
  process.cwd(),
  "uploads",
  "workspace"
);
const workspaceMimeTypes = {
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const emitWorkspaceMessage = (booking, senderId, message) => {
  const sender = String(senderId);
  const recipientId =
    booking.customer?._id.toString() === sender
      ? booking.provider?._id
      : booking.customer?._id;
  const payload = message.toObject();

  emitToRooms(
    [
      `user:${recipientId}`,
      `user:${sender}`,
      `booking:${booking._id}`,
    ],
    "new_message",
    payload
  );
  emitToBookingRoom(booking._id, "workspace:message", payload);
};

// Shared check: booking exists, user is its customer or provider, and it is active
const loadWorkspaceBooking = async (req, res) => {
  const { bookingId } = req.params;

  if (!mongoose.isValidObjectId(bookingId)) {
    res.status(400).json({ success: false, message: "Invalid booking ID." });
    return null;
  }

  const booking = await Booking.findById(bookingId)
    .populate("customer", "name profileImage")
    .populate("provider", "name profileImage");

  if (!booking) {
    res.status(404).json({ success: false, message: "Booking not found." });
    return null;
  }

  const userId = req.user._id.toString();
  const isParticipant =
    can(req.user,"cases") ||
    booking.customer?._id.toString() === userId ||
    booking.provider?._id.toString() === userId;

  if (!isParticipant) {
    res.status(403).json({ success: false, message: "You are not part of this booking." });
    return null;
  }

  if (!OPEN_STATUSES.includes(booking.status)) {
    res.status(403).json({ success: false, message: "Workspace is only available for confirmed bookings." });
    return null;
  }

  return booking;
};

export const authorizeWorkspaceBooking = async (req, res, next) => {
  try {
    const booking = await loadWorkspaceBooking(req, res);
    if (!booking) return;
    req.workspaceBooking = booking;
    return next();
  } catch (error) {
    console.error("Authorize workspace booking error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to authorize this workspace.",
    });
  }
};

// GET /api/workspaces/:bookingId
export const getWorkspace = async (req, res) => {
  try {
    const booking = await loadWorkspaceBooking(req, res);
    if (!booking) return;
    return res.status(200).json({ success: true, booking, me: req.user._id });
  } catch (error) {
    console.error("Get workspace error:", error);
    return res.status(500).json({ success: false, message: "Failed to load workspace." });
  }
};

// GET /api/workspaces/:bookingId/messages
export const getMessages = async (req, res) => {
  try {
    const booking = await loadWorkspaceBooking(req, res);
    if (!booking) return;

    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({
        success: false,
        message: pagination.error,
      });
    }

    const { page, limit, skip } = pagination;
    const [total, newestFirst] = await Promise.all([
      Message.countDocuments({ booking: booking._id }),
      Message.find({ booking: booking._id })
        .populate("sender", "name role")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit),
    ]);

    return res.status(200).json({
      success: true,
      items: newestFirst.reverse(),
      ...paginationMetadata(page, limit, total),
    });
  } catch (error) {
    console.error("Get messages error:", error);
    return res.status(500).json({ success: false, message: "Failed to load messages." });
  }
};

// Shared by GET /api/messages/unread-count and the sidebar counts endpoint,
// so both always agree on what "unread" means.
export const getUnreadConversationSummary = async (userId) => {
  const bookings = await Booking.find({
    status: { $in: OPEN_STATUSES },
    $or: [{ customer: userId }, { provider: userId }],
  })
    .select("_id")
    .lean();
  const bookingIds = bookings.map((booking) => booking._id);

  const messageGroups = await Message.aggregate([
    { $match: { booking: { $in: bookingIds } } },
    { $sort: { booking: 1, createdAt: -1, _id: -1 } },
    {
      $group: {
        _id: "$booking",
        latestMessage: { $first: "$$ROOT" },
        unreadCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $ne: ["$sender", userId] },
                  {
                    $not: [
                      {
                        $in: [
                          userId,
                          { $ifNull: ["$readBy", []] },
                        ],
                      },
                    ],
                  },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);

  const populatedLatestMessages = await Message.populate(
    messageGroups.map((group) => group.latestMessage),
    { path: "sender", select: "name role" }
  );
  const messagesByBooking = new Map(
    messageGroups.map((group, index) => [
      String(group._id),
      {
        unreadCount: group.unreadCount,
        latestMessage: populatedLatestMessages[index],
      },
    ])
  );
  const conversations = bookings.map(({ _id }) => {
    const conversation = messagesByBooking.get(String(_id));
    return {
      bookingId: String(_id),
      unreadCount: conversation?.unreadCount || 0,
      latestMessage: conversation?.latestMessage || null,
    };
  });

  return {
    totalUnread: conversations.reduce(
      (total, conversation) => total + conversation.unreadCount,
      0
    ),
    conversations,
  };
};

// GET /api/messages/unread-count
export const getUnreadMessageCount = async (req, res) => {
  try {
    const { totalUnread, conversations } = await getUnreadConversationSummary(
      req.user._id
    );

    return res.status(200).json({
      success: true,
      totalUnread,
      conversations,
    });
  } catch (error) {
    console.error("Get unread message count error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve unread message counts.",
    });
  }
};

// PATCH /api/messages/:bookingId/read
export const markMessagesRead = async (req, res) => {
  try {
    const booking = req.workspaceBooking;
    const userId = req.user._id;
    const filter = {
      booking: booking._id,
      sender: { $ne: userId },
      readBy: { $ne: userId },
    };
    const unreadMessages = await Message.find(filter)
      .select("_id sender")
      .lean();
    if (!unreadMessages.length) {
      return res.status(200).json({ success: true, readCount: 0 });
    }

    const readAt = new Date();
    const result = await Message.updateMany(filter, {
      $addToSet: { readBy: userId },
    });
    const readCount = result.modifiedCount || 0;
    if (readCount) {
      const senderIds = unreadMessages.map((message) =>
        message.sender.toString()
      );
      emitToRooms(
        [
          `user:${userId}`,
          ...senderIds.map((senderId) => `user:${senderId}`),
          `booking:${booking._id}`,
        ],
        "messages_read",
        {
          bookingId: String(booking._id),
          readerId: String(userId),
          messageIds: unreadMessages.map((message) =>
            String(message._id)
          ),
          readAt,
        }
      );
    }

    return res.status(200).json({ success: true, readCount, readAt });
  } catch (error) {
    console.error("Mark messages as read error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to mark messages as read.",
    });
  }
};

// POST /api/workspaces/:bookingId/messages   body: { text }
export const sendMessage = async (req, res) => {
  try {
    const booking = await loadWorkspaceBooking(req, res);
    if (!booking) return;

    if (typeof req.body?.text !== "string") {
      return res.status(400).json({ success: false, message: "Message must be a string." });
    }

    const text = req.body.text.trim();
    if (!text) {
      return res.status(400).json({ success: false, message: "Message cannot be empty." });
    }

    const lengthError = getMessageLengthError(text);
    if (lengthError) {
      return res.status(400).json({ success: false, message: lengthError });
    }

    const message = await Message.create({
      booking: booking._id,
      sender: req.user._id,
      text,
      readBy: [req.user._id],
    });
    await message.populate("sender", "name role");
    emitWorkspaceMessage(booking, req.user._id, message);

    return res.status(201).json({ success: true, message });
  } catch (error) {
    console.error("Send message error:", error);
    return res.status(500).json({ success: false, message: "Failed to send message." });
  }
};

// POST /api/workspaces/:bookingId/images   form-data field: image
export const shareImage = async (req, res) => {
  let messageSaved = false;
  try {
    const booking =
      req.workspaceBooking || (await loadWorkspaceBooking(req, res));
    if (!booking) {
      if (req.file) await removeUploadedFiles([req.file]);
      return;
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please choose an image." });
    }

    const captionError = getMessageLengthError(req.body.caption);
    if (captionError) {
      await removeUploadedFiles([req.file]);
      return res.status(400).json({ success: false, message: captionError.replace("Message", "Caption") });
    }

    const message = await Message.create({
      booking: booking._id,
      sender: req.user._id,
      text: (req.body.caption || "").trim(),
      readBy: [req.user._id],
      imageUrl:
        `/api/workspaces/bookings/${booking._id}/files/${req.file.filename}`,
    });
    messageSaved = true;
    await message.populate("sender", "name role");
    emitWorkspaceMessage(booking, req.user._id, message);

    return res.status(201).json({ success: true, message });
  } catch (error) {
    if (req.file && !messageSaved) {
      await removeUploadedFiles([req.file]);
    }
    console.error("Share image error:", error);
    return res.status(500).json({ success: false, message: "Failed to share image." });
  }
};

export const getWorkspaceImage = async (req, res) => {
  const { filename } = req.params;
  const extension = path.extname(filename).toLowerCase();
  if (
    path.basename(filename) !== filename ||
    !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}\.(jpg|png|webp)$/i.test(
      filename
    )
  ) {
    return res.status(400).json({ success: false, message: "Invalid file name." });
  }

  const filePath = path.resolve(workspaceUploadDirectory, filename);
  if (!filePath.startsWith(`${workspaceUploadDirectory}${path.sep}`)) {
    return res.status(400).json({ success: false, message: "Invalid file path." });
  }

  const bookingId = req.workspaceBooking._id.toString();
  const message = await Message.exists({
    booking: req.workspaceBooking._id,
    imageUrl: {
      $in: [
        `/api/workspaces/bookings/${bookingId}/files/${filename}`,
        `/uploads/workspace/${filename}`,
      ],
    },
  });
  if (!message) {
    return res.status(404).json({
      success: false,
      message: "Workspace image not found.",
    });
  }

  res.set({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  return res.type(workspaceMimeTypes[extension]).sendFile(filePath, (error) => {
    if (!error) return;
    if (!res.headersSent && error.code === "ENOENT") {
      res.status(404).json({ success: false, message: "Workspace image not found." });
      return;
    }
    if (!res.headersSent) {
      console.error("Serve workspace image error:", error);
      res.status(500).json({ success: false, message: "Unable to load workspace image." });
    }
  });
};