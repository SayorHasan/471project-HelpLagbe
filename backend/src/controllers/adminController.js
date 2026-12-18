
import mongoose from "mongoose";
import fs from "node:fs/promises";
import path from "node:path";
import Booking from "../models/Booking.js";
import ServiceRequest from "../models/ServiceRequest.js";
import User from "../models/User.js";
import { paginationMetadata, parsePagination } from "../utils/pagination.js";

const verificationDocumentDirectory = path.resolve(
  process.cwd(),
  "private",
  "provider-verification"
);

export const getDashboardSummary = async (req, res) => {
  try {
    const [
      totalUsers,
      verifiedProviders,
      pendingVerifications,
      activeRequests,
      completedBookings,
    ] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({
        role: "provider",
        providerVerification: "approved",
        isActive: true,
      }),
      User.countDocuments({
        role: "provider",
        providerVerification: "pending",
        isActive: true,
      }),
      ServiceRequest.countDocuments({ status: "active" }),
      Booking.countDocuments({ status: "completed" }),
    ]);

    return res.status(200).json({
      success: true,
      summary: {
        totalUsers,
        verifiedProviders,
        pendingVerifications,
        activeRequests,
        completedBookings,
      },
    });
  } catch (error) {
    console.error("Get admin dashboard summary error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve dashboard summary.",
    });
  }
};

// Get all pending provider applications
export const getPendingProviders = async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, message: pagination.error });
    }

    const filter = {
      role: "provider",
      providerVerification: "pending",
    };
    const [providers, total] = await Promise.all([
      User.find(filter)
        .select("name email phone address profileImage createdAt")
        .select("experienceYears serviceCategories skills serviceAreas +verificationDocument")
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit),
      User.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: total,
      providers,
      items: providers,
      ...paginationMetadata(pagination.page, pagination.limit, total),
    });
  } catch (error) {
    console.error("Get pending providers error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve pending providers.",
    });
  }
};

export const getAdminUsers = async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, message: pagination.error });
    }

    const filter = {};
    if (req.query.role !== undefined) {
      if (!["customer", "provider", "admin"].includes(req.query.role)) {
        return res.status(400).json({
          success: false,
          message: "Role must be customer, provider, or admin.",
        });
      }
      filter.role = req.query.role;
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select("name email phone role isActive providerVerification createdAt")
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: total,
      users,
      items: users,
      ...paginationMetadata(pagination.page, pagination.limit, total),
    });
  } catch (error) {
    console.error("Get admin users error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve users.",
    });
  }
};

export const getAdminBookings = async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, message: pagination.error });
    }

    const filter = {};
    if (req.query.status !== undefined) {
      if (!["confirmed", "in-progress", "completed", "cancelled"].includes(req.query.status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid booking status.",
        });
      }
      filter.status = req.query.status;
    }

    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .select("jobTitle jobCategory startTime endTime agreedPrice status createdAt customer provider")
        .populate("customer", "name email")
        .populate("provider", "name email")
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .lean(),
      Booking.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: total,
      bookings,
      items: bookings,
      ...paginationMetadata(pagination.page, pagination.limit, total),
    });
  } catch (error) {
    console.error("Get admin bookings error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve bookings.",
    });
  }
};

export const downloadProviderVerificationDocument = async (req, res) => {
  try {
    const { providerId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(providerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid provider ID.",
      });
    }

    const provider = await User.findOne({
      _id: providerId,
      role: "provider",
    }).select("+verificationDocument");

    if (!provider) {
      return res.status(404).json({
        success: false,
        message: "Provider not found.",
      });
    }

    const document = provider.verificationDocument;
    if (!document) {
      return res.status(404).json({
        success: false,
        message: "No verification document was submitted.",
      });
    }

    if (!/^[a-f0-9-]{36}\.(pdf|jpg|png|webp)$/.test(document.storedName)) {
      return res.status(404).json({
        success: false,
        message: "Verification document is unavailable.",
      });
    }

    const documentPath = path.resolve(
      verificationDocumentDirectory,
      document.storedName
    );
    if (!documentPath.startsWith(`${verificationDocumentDirectory}${path.sep}`)) {
      return res.status(404).json({
        success: false,
        message: "Verification document is unavailable.",
      });
    }

    try {
      await fs.access(documentPath);
    } catch {
      return res.status(404).json({
        success: false,
        message: "Verification document is unavailable.",
      });
    }

    return res.download(documentPath, document.originalName, (error) => {
      if (error && !res.headersSent) {
        console.error("Provider verification document download failed:", error);
        res.status(500).json({
          success: false,
          message: "Failed to download the verification document.",
        });
      }
    });
  } catch (error) {
    console.error("Provider verification document error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve the verification document.",
    });
  }
};

// Approve or reject a provider
export const updateProviderVerification = async (req, res) => {
  try {
    const { providerId } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(providerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid provider ID.",
      });
    }

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved or rejected.",
      });
    }

    const provider = await User.findOneAndUpdate(
      {
        _id: providerId,
        role: "provider",
      },
      {
        $set: {
          providerVerification: status,
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).select("name email phone providerVerification");

    if (!provider) {
      return res.status(404).json({
        success: false,
        message: "Provider not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Provider ${status} successfully.`,
      provider,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to update provider verification.",
    });
  }
};
