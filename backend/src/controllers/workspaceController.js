import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Message from "../models/Message.js";

const OPEN_STATUSES = ["confirmed", "in-progress"];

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
    booking.customer._id.toString() === userId || booking.provider._id.toString() === userId;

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

    const messages = await Message.find({ booking: booking._id })
      .populate("sender", "name role")
      .sort({ createdAt: 1 });

    return res.status(200).json({ success: true, count: messages.length, messages });
  } catch (error) {
    console.error("Get messages error:", error);
    return res.status(500).json({ success: false, message: "Failed to load messages." });
  }
};

// POST /api/workspaces/:bookingId/messages   body: { text }
export const sendMessage = async (req, res) => {
  try {
    const booking = await loadWorkspaceBooking(req, res);
    if (!booking) return;

    const text = (req.body.text || "").trim();
    if (!text) {
      return res.status(400).json({ success: false, message: "Message cannot be empty." });
    }

    const message = await Message.create({ booking: booking._id, sender: req.user._id, text });
    await message.populate("sender", "name role");

    return res.status(201).json({ success: true, message });
  } catch (error) {
    console.error("Send message error:", error);
    return res.status(500).json({ success: false, message: "Failed to send message." });
  }
};

// POST /api/workspaces/:bookingId/images   form-data field: image
export const shareImage = async (req, res) => {
  try {
    const booking = await loadWorkspaceBooking(req, res);
    if (!booking) return;

    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please choose an image." });
    }

    const message = await Message.create({
      booking: booking._id,
      sender: req.user._id,
      text: (req.body.caption || "").trim(),
      imageUrl: `/uploads/workspace/${req.file.filename}`,
    });
    await message.populate("sender", "name role");

    return res.status(201).json({ success: true, message });
  } catch (error) {
    console.error("Share image error:", error);
    return res.status(500).json({ success: false, message: "Failed to share image." });
  }
};