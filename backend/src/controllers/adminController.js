
import mongoose from "mongoose";
import { syncProviderOpportunities } from "../services/syncProviderOpportunities.js";
import fs from "node:fs/promises";
import path from "node:path";
import Booking from "../models/Booking.js";
import AdminAuditLog from "../models/AdminAuditLog.js";
import ServiceRequest from "../models/ServiceRequest.js";
import User from "../models/User.js";
import { paginationMetadata, parsePagination } from "../utils/pagination.js";
import { writeAdminAuditLog } from "../utils/adminAudit.js";
import { createAdministrativeNotifications } from "../utils/administrativeNotifications.js";
import { getAdminQueueCounts } from "../utils/sidebarCounts.js";
import { disconnectUserSockets, emitToRooms } from "../realtime.js";
import { normalizePhone } from "../utils/identitySignals.js";
import { activateSuspendedIdentities, deactivateSuspendedIdentities } from "../utils/suspendedIdentities.js";

const verificationDocumentDirectory = path.resolve(
  process.cwd(),
  "private",
  "provider-verification"
);
const PROVIDER_REASON_CODES = [
  "incomplete_documents",
  "verification_failed",
  "policy_violation",
  "fraud_risk",
  "other",
];
const SUSPENSION_REASON_CODES = [
  "policy_violation",
  "safety_concern",
  "fraud_or_misrepresentation",
  "repeated_complaints",
  "other",
];

const isValidReason = (reason) =>
  typeof reason === "string" && reason.trim().length > 0 && reason.trim().length <= 1000;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const disconnectTargetSockets = (userId) => {
  try {
    disconnectUserSockets(userId);
  } catch (error) {
    console.error("Could not disconnect sessions after an admin action.", {
      userId: userId.toString(),
      error: error.message,
    });
  }
};

const notifyAdminWorkspace = () => {
  try {
    emitToRooms(["role:admin"], "admin:workspace-updated", {});
  } catch (error) {
    console.error("Admin workspace realtime update failed.", error.message);
  }
};

export const getDashboardSummary = async (req, res) => {
  try {
    const [
      totalUsers,
      verifiedProviders,
      activeRequests,
      completedBookings,
      adminQueueCounts,
    ] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({
        role: "provider",
        providerVerification: "approved",
        isActive: true,
      }),
      ServiceRequest.countDocuments({ status: "active" }),
      Booking.countDocuments({ status: "completed" }),
      getAdminQueueCounts(),
    ]);

    return res.status(200).json({
      success: true,
      summary: {
        totalUsers,
        verifiedProviders,
        pendingVerifications: adminQueueCounts.pendingVerifications,
        activeRequests,
        completedBookings,
        openComplaints: adminQueueCounts.complaints,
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
    if (req.query.verification !== undefined) {
      if (!["pending", "approved", "rejected"].includes(req.query.verification)) {
        return res.status(400).json({
          success: false,
          message: "Verification must be pending, approved, or rejected.",
        });
      }
      if (req.query.role !== undefined && req.query.role !== "provider") {
        return res.status(400).json({
          success: false,
          message: "Verification filters are only available for providers.",
        });
      }
      filter.role = "provider";
      filter.providerVerification = req.query.verification;
      if (req.query.verification === "approved") filter.isActive = true;
    }
    if (req.query.status !== undefined) {
      if (!["", "active", "suspended", "flagged"].includes(req.query.status)) {
        return res.status(400).json({ success: false, message: "Invalid account status." });
      }
      if (req.query.status === "active") filter.isActive = true;
      if (req.query.status === "suspended") filter.isActive = false;
      if (req.query.status === "flagged") filter.riskFlagged = true;
    }
    const search = req.query.search ?? req.query.q;
    if (search !== undefined && typeof search !== "string") {
      return res.status(400).json({ success: false, message: "Search must be text." });
    }
    if (typeof search === "string" && search.trim()) {
      const text = search.trim().slice(0, 100);
      const regex = new RegExp(escapeRegex(text), "i");
      const phone = normalizePhone(text);
      filter.$or = [
        { name: regex }, { email: regex }, { phone: regex },
        { registrationIp: regex }, { lastLoginIp: regex },
        ...(/^[+\d\s().-]+$/.test(text) && phone.length >= 3
          ? [{ normalizedPhone: new RegExp(escapeRegex(phone)) }] : []),
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select("name email phone role adminLevel isActive providerVerification createdAt riskFlagged riskReason riskFlaggedAt underReview underReviewReason warningCount +registrationIp +lastLoginIp")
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

export const getAdminAuditLogs = async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, message: pagination.error });
    }

    const [items, total] = await Promise.all([
      AdminAuditLog.find({})
        .populate("actorId", "name email role")
        .sort({ timestamp: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .lean(),
      AdminAuditLog.countDocuments({}),
    ]);

    return res.status(200).json({
      success: true,
      items,
      ...paginationMetadata(pagination.page, pagination.limit, total),
    });
  } catch (error) {
    console.error("Get admin audit logs error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve audit logs.",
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

export const updateProviderVerification = async (req, res) => {
  try {
    const { providerId } = req.params;
    const { status, reasonCode, reason: submittedReason } = req.body || {};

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

    const reason = typeof submittedReason === "string"
      ? submittedReason.trim()
      : "";
    if (status === "rejected") {
      if (!PROVIDER_REASON_CODES.includes(reasonCode) || !isValidReason(reason)) {
        return res.status(400).json({
          success: false,
          message: "Choose a rejection reason and provide details.",
        });
      }
    }

    const currentProvider = await User.findOne({
      _id: providerId,
      role: "provider",
    }).select("name providerVerification");
    if (!currentProvider) {
      return res.status(404).json({
        success: false,
        message: "Provider not found.",
      });
    }
    if (currentProvider.providerVerification === status) {
      return res.status(409).json({
        success: false,
        message: `Provider is already ${status}.`,
      });
    }

    const checks = req.body.checks;
    if (status === "approved" && (checks?.identity !== true || checks?.certificate !== true ||
        !await User.exists({ _id: providerId, "verificationDocument.storedName": { $exists: true } }))) {
      return res.status(400).json({ message: "Review the national ID and professional certificate first." });
    }

    const lifecycleReason =
      reason || "Provider application approved by an administrator.";
    const provider = await User.findOneAndUpdate(
      {
        _id: providerId,
        role: "provider",
        providerVerification: { $ne: status },
      },
      {
        $set: {
          providerVerification: status,
        },
        $push: {
          lifecycleHistory: {
            action: status,
            reasonCode: status === "rejected" ? reasonCode : "",
            reason: lifecycleReason,
            actorId: req.user._id,
            metadata: {
              from: currentProvider.providerVerification, to: status,
              ...(status === "approved" && { identityReviewed: true, certificateReviewed: true }),
            },
          },
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).select("name email phone providerVerification lifecycleHistory");

    if (!provider) {
      return res.status(409).json({
        success: false,
        message: "Provider verification changed before this action completed.",
      });
    }

    await writeAdminAuditLog({
      actorId: req.user._id,
      action: `provider.${status}`,
      targetType: "provider",
      targetId: provider._id,
      reason: lifecycleReason,
      metadata: {
        from: currentProvider.providerVerification,
        to: status,
        reasonCode: status === "rejected" ? reasonCode : null,
      },
    });

    if (status === "approved") {
      await createAdministrativeNotifications([{
        recipientId: provider._id,
        type: "provider-approved",
        title: "Provider application approved",
        message:
          "Your provider application was approved. You can now find requests and send quotations.",
        targetPath: "/provider/dashboard",
      }]);
      await syncProviderOpportunities(provider._id);
    }

    if (status === "rejected") {
      await createAdministrativeNotifications([{
        recipientId: provider._id,
        type: "provider-rejected",
        title: "Provider application update",
        message: `Your provider application was rejected (${reasonCode}): ${reason}`,
        targetPath: "/provider/profile",
      }]);
      disconnectTargetSockets(provider._id);
    }

    notifyAdminWorkspace();

    return res.status(200).json({
      success: true,
      message: `Provider ${status} successfully.`,
      provider,
    });
  } catch (error) {
    console.error("Update provider verification error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update provider verification.",
    });
  }
};

export const applyUserSuspension = async ({ userId, suspended, reasonCode, reason: submittedReason, actorId, appealReview = false, providerOnly = false }) => {
    const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
    if (!mongoose.isValidObjectId(userId)) {
      fail(400, "Invalid user ID.");
    }
    if (new mongoose.Types.ObjectId(userId).equals(actorId)) {
      fail(403, "You cannot suspend your own account.");
    }
    if (typeof suspended !== "boolean") {
      fail(400, "Suspended must be a boolean value.");
    }

    const reason = typeof submittedReason === "string"
      ? submittedReason.trim()
      : "";
    if (
      suspended &&
      ((reasonCode !== undefined && !SUSPENSION_REASON_CODES.includes(reasonCode)) || !isValidReason(reason))
    ) {
      fail(400, "Choose a suspension reason and provide details.");
    }
    if (!suspended && reason && !isValidReason(reason)) {
      fail(400, "Reason cannot exceed 1000 characters.");
    }

    const currentUser = await User.findOne({
      _id: userId,
      role: providerOnly ? "provider" : { $in: ["customer", "provider"] },
    }).select("name email phone isActive role +normalizedEmail +normalizedPhone +registrationIp +lastLoginIp +deviceId +deviceIds");
    if (!currentUser) {
      fail(404, "Customer or provider not found.");
    }
    if (currentUser.isActive === !suspended) {
      fail(409, suspended
          ? "User is already suspended."
          : "User is already active.");
    }

    const action = suspended ? "suspended" : "reactivated";
    const actionReason = suspended
      ? reason
      : reason || "Account access restored by an administrator.";
    const category = suspended ? (reasonCode || "other") : "";
    const actionAt = new Date();
    // Older accounts can omit isActive entirely; treat a missing field as active.
    const statusFilter = currentUser.isActive === false ? false : { $ne: false };
    const user = await User.findOneAndUpdate(
      {
        _id: userId,
        role: currentUser.role,
        isActive: statusFilter,
        ...(appealReview && { "appeal.submittedAt": { $exists: true }, "appeal.decision": null }),
      },
      {
        $set: { isActive: !suspended },
        $unset: { appeal: 1 },
        $inc: { tokenVersion: 1 },
        $push: {
          lifecycleHistory: {
            action,
            reasonCode: category,
            reason: actionReason,
            actorId,
            createdAt: actionAt,
          },
        },
      },
      { returnDocument: "after", runValidators: true }
    ).select("name email phone role isActive warningCount tokenVersion lifecycleHistory providerVerification riskFlagged riskReason riskFlaggedAt +registrationIp +lastLoginIp");

    if (!user) {
      fail(409, "User account status changed before this action completed.");
    }

    try {
      if (suspended) await activateSuspendedIdentities(currentUser);
      else await deactivateSuspendedIdentities(user._id);
    } catch (error) {
      await User.updateOne({ _id: user._id, isActive: !suspended }, {
        $set: { isActive: suspended },
        $inc: { tokenVersion: -1 },
        $pull: { lifecycleHistory: { action, actorId, reason: actionReason, createdAt: actionAt } },
      });
      throw error;
    }

    await writeAdminAuditLog({
      actorId,
      action: `${user.role}.${action}`,
      targetType: user.role,
      targetId: user._id,
      reason: actionReason,
      metadata: { reasonCode: suspended ? category : null },
    });

    await createAdministrativeNotifications([{
      recipientId: user._id,
      type: `${user.role}-${action}`,
      title: suspended
        ? user.role === "provider" ? "Provider account suspended" : "Account suspended"
        : user.role === "provider" ? "Provider account reactivated" : "Account reactivated",
      message: suspended
        ? `Your ${user.role === "provider" ? "provider account" : "account"} was suspended (${category}): ${reason}`
        : `Your ${user.role === "provider" ? "provider account" : "account"} has been reactivated.`,
      targetPath: `/${user.role}/dashboard`,
    }]);
    if (suspended) disconnectTargetSockets(user._id);
    if (!suspended && user.role === "provider") await syncProviderOpportunities(user._id);
    notifyAdminWorkspace();

    return {
      success: true,
      message: suspended
        ? user.role === "provider" ? "Provider suspended successfully." : "Customer suspended successfully."
        : user.role === "provider" ? "Provider reactivated successfully." : "Customer reactivated successfully.",
      user,
      ...(user.role === "provider" ? { provider: user } : {}),
    };
};

export const setProviderSuspension = async (req, res) => {
  try {
    const userId = req.params.userId || req.params.providerId;
    const result = await applyUserSuspension({ ...req.body, userId, actorId: req.user._id, appealReview: !!req.appealReview, providerOnly: !!req.params.providerId });
    return res.status(200).json(result);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    console.error("Set user suspension error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update user suspension.",
    });
  }
};

export const setUserSuspension = setProviderSuspension;

export const changeUserRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role, reason: submittedReason } = req.body || {};
    const reason = typeof submittedReason === "string"
      ? submittedReason.trim()
      : "";

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }
    if (!["customer", "provider", "admin"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role must be customer, provider, or admin.",
      });
    }
    if (!isValidReason(reason)) {
      return res.status(400).json({
        success: false,
        message: "A reason is required for changing a user's role.",
      });
    }
    if (new mongoose.Types.ObjectId(userId).equals(req.user._id)) {
      return res.status(409).json({
        success: false,
        message: "You cannot change your own role.",
      });
    }

    const currentUser = await User.findById(userId)
      .select("name role providerVerification")
      .lean();
    if (!currentUser) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    if (currentUser.role === role) {
      return res.status(409).json({
        success: false,
        message: "User already has this role.",
      });
    }
    if (role === "provider" && currentUser.providerVerification !== "approved") {
      return res.status(409).json({
        success: false,
        message: "Only an approved provider can be assigned the provider role.",
      });
    }

    const updatedUser = await User.findOneAndUpdate(
      { _id: userId, role: currentUser.role },
      {
        $set: { role, adminLevel:role === "admin" ? "support" : null },
        $inc: { tokenVersion: 1 },
        $push: {
          lifecycleHistory: {
            action: "role_changed",
            reason,
            actorId: req.user._id,
            metadata: { from: currentUser.role, to: role },
          },
        },
      },
      { returnDocument: "after", runValidators: true }
    ).select("name email role isActive providerVerification tokenVersion");

    if (!updatedUser) {
      return res.status(409).json({
        success: false,
        message: "User role changed before this action completed.",
      });
    }

    await writeAdminAuditLog({
      actorId: req.user._id,
      action: "user.role_changed",
      targetType: "user",
      targetId: updatedUser._id,
      reason,
      metadata: { from: currentUser.role, to: role },
    });
    disconnectTargetSockets(updatedUser._id);
    notifyAdminWorkspace();

    return res.status(200).json({
      success: true,
      message: "User role updated successfully.",
      user: updatedUser,
    });
  } catch (error) {
    console.error("Change user role error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to change user role.",
    });
  }
};
