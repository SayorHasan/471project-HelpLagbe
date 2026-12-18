import mongoose from "mongoose";
import Complaint from "../models/Complaint.js";
import Booking from "../models/Booking.js";
import { paginationMetadata, parsePagination } from "../utils/pagination.js";

const CATEGORIES = ["service", "cancellation", "behavior", "other"];
const STATUSES = ["open", "in-review", "resolved", "rejected"];

export const createComplaint = async (req, res) => {
  try {
    const { bookingId, category, subject, description } = req.body;

    if (!CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: "Please choose a valid complaint type.",
      });
    }

    if (!subject?.trim() || !description?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Subject and description are required.",
      });
    }

    let booking = null;
    let againstUser = null;

    if (bookingId) {
      if (!mongoose.isValidObjectId(bookingId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid booking selected.",
        });
      }

      booking = await Booking.findById(bookingId);

      const userId = req.user._id.toString();
      const isCustomer = booking && booking.customer.toString() === userId;
      const isProvider = booking && booking.provider.toString() === userId;

      if (!isCustomer && !isProvider) {
        return res.status(403).json({
          success: false,
          message: "You can only complain about your own bookings.",
        });
      }

      againstUser = isCustomer ? booking.provider : booking.customer;
    }

    const complaint = await Complaint.create({
      complainant: req.user._id,
      complainantRole: req.user.role,
      booking: booking ? booking._id : null,
      againstUser,
      category,
      subject: subject.trim(),
      description: description.trim(),
    });

    return res.status(201).json({
      success: true,
      message: "Complaint submitted successfully.",
      complaint,
    });
  } catch (error) {
    console.error("Create complaint error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit complaint.",
    });
  }
};

export const getMyComplaints = async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, message: pagination.error });
    }

    const filter = { complainant: req.user._id };
    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .populate("booking", "jobTitle jobCategory startTime status")
        .populate("againstUser", "name role")
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit),
      Complaint.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: total,
      complaints,
      items: complaints,
      ...paginationMetadata(pagination.page, pagination.limit, total),
    });
  } catch (error) {
    console.error("Get my complaints error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve your complaints.",
    });
  }
};

export const getAllComplaints = async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, message: pagination.error });
    }

    const filter = {};

    if (req.query.status !== undefined && !STATUSES.includes(req.query.status)) {
      return res.status(400).json({
        success: false,
        message: "Please choose a valid complaint status.",
      });
    }
    if (req.query.status) {
      filter.status = req.query.status;
    }

    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .populate("complainant", "name email phone role")
        .populate("againstUser", "name email phone role")
        .populate("booking", "jobTitle jobCategory startTime status")
        .populate("handledBy", "name")
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit),
      Complaint.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: total,
      complaints,
      items: complaints,
      ...paginationMetadata(pagination.page, pagination.limit, total),
    });
  } catch (error) {
    console.error("Get all complaints error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve complaints.",
    });
  }
};

export const updateComplaintStatus = async (req, res) => {
  try {
    const { complaintId } = req.params;
    const { status, adminNote } = req.body;

    if (!mongoose.isValidObjectId(complaintId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid complaint ID.",
      });
    }

    if (!STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Please choose a valid status.",
      });
    }

    const complaint = await Complaint.findById(complaintId);

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found.",
      });
    }

    complaint.status = status;
    complaint.handledBy = req.user._id;

    if (typeof adminNote === "string") {
      complaint.adminNote = adminNote.trim();
    }

    if (status === "resolved" || status === "rejected") {
      complaint.resolvedAt = new Date();
    } else {
      complaint.resolvedAt = null;
    }

    await complaint.save();

    return res.status(200).json({
      success: true,
      message: "Complaint updated successfully.",
      complaint,
    });
  } catch (error) {
    console.error("Update complaint status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update complaint.",
    });
  }
};
