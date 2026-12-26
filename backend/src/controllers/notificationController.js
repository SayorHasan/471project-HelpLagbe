import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import Booking from "../models/Booking.js";
import PaymentNoticeState from "../models/PaymentNoticeState.js";
import { paginationMetadata, parsePagination } from "../utils/pagination.js";

export const getNotifications = async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, message: pagination.error });
    }

    const filter = {
      recipient: req.user._id,
      clearedAt: null,
    };
    const [rows, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .select(
          "_id recipient type title message requestId quotationId targetPath readAt createdAt"
        )
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ ...filter, readAt: null }),
    ]);
    const notifications = rows.map((row) => ({ ...row, isRead: Boolean(row.readAt) }));

    return res.status(200).json({
      success: true,
      count: total,
      unreadCount,
      notifications,
      items: notifications,
      ...paginationMetadata(pagination.page, pagination.limit, total),
    });
  } catch (error) {
    console.error("Get notifications error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve notifications.",
    });
  }
};

export const markNotificationRead = async (req, res) => {
  const id = req.params.notificationId;
  const payment = /^payment:([a-f\d]{24}):(due|card-paid|cash-requested|cash-confirmed|cash-rejected):\d{13}$/i.exec(id);
  if (payment && ["customer", "provider"].includes(req.user.role)) {
    try {
      const owned = await Booking.exists({ _id: payment[1], [req.user.role]: req.user._id });
      if (!owned) return res.status(404).json({ success: false, message: "Notification not found." });
      await PaymentNoticeState.updateOne(
        { _id: req.user._id },
        { $addToSet: { readIds: id } },
        { upsert: true }
      );
      return res.json({ success: true, notification: { id, isRead: true } });
    } catch (error) {
      console.error("Payment notification read error:", error);
      return res.status(500).json({ success: false, message: "Failed to mark notification as read." });
    }
  }
  if (!mongoose.Types.ObjectId.isValid(req.params.notificationId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid notification ID.",
    });
  }

  try {
    const notification = await Notification.findOneAndUpdate(
      {
        _id: req.params.notificationId,
        recipient: req.user._id,
        clearedAt: null,
      },
      { $set: { readAt: new Date() } },
      { returnDocument: "after" }
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found.",
      });
    }

    return res.status(200).json({
      success: true,
      notification: { ...notification.toObject(), isRead: true },
    });
  } catch (error) {
    console.error("Mark notification read error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update notification.",
    });
  }
};

const updateAll = async (req, res, clear) => {
  try {
    const now = new Date();
    const filter = { recipient: req.user._id, clearedAt: null };
    if (!clear) filter.readAt = null;
    const result = await Notification.updateMany(
      filter,
      { $set: clear ? { clearedAt: now } : { readAt: now } }
    );
    if (["customer", "provider"].includes(req.user.role)) {
      await PaymentNoticeState.updateOne(
        { _id: req.user._id },
        { $max: { [clear ? "clearedThrough" : "readThrough"]: now }, $set: { readIds: [] } },
        { upsert: true }
      );
    }

    return res.status(200).json({
      success: true,
      updatedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error("Update notifications error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update notifications.",
    });
  }
};

export const markAllNotificationsRead = (req, res) => updateAll(req, res, false);
export const clearNotifications = (req, res) => updateAll(req, res, true);
