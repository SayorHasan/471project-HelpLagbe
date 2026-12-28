import { eligibleAdmins } from "../utils/adminAccess.js";
import mongoose from "mongoose";
import Complaint from "../models/Complaint.js";
import Booking from "../models/Booking.js";
import User from "../models/User.js";
import { paginationMetadata, parsePagination } from "../utils/pagination.js";
import { getComplaintSla, createComplaintSlaDueAt } from "../utils/complaintSla.js";
import { writeAdminAuditLog } from "../utils/adminAudit.js";
import { createAdministrativeNotifications } from "../utils/administrativeNotifications.js";
import { notifyAllAdmins } from "../utils/adminAlerts.js";
import { emitToUsers } from "../realtime.js";

// Lets the sidebar complaint badge refresh for both people on the case.
const emitComplaintChanged = (complaint) => {
  try {
    emitToUsers(
      [complaint.complainant, complaint.againstUser].filter(Boolean),
      "complaint:updated",
      { complaintId: complaint._id.toString(), status: complaint.status }
    );
  } catch (error) {
    console.error("Complaint realtime update failed.", error.message);
  }
};

const CATEGORIES = ["service", "cancellation", "behavior", "other"];
const STATUSES = ["open", "in-review", "resolved", "rejected"];

const presentComplaint = (complaint) => {
  const result =
    typeof complaint.toObject === "function" ? complaint.toObject() : complaint;
  return { ...result, sla: getComplaintSla(result) };
};

async function notifyOtherParty(complaint,actor) {
  if (!complaint.booking || !complaint.againstUser) return;
  const filedByActor = String(complaint.complainant)===String(actor._id);
  const role = actor.role==="customer" ? "provider" : "customer";
  try {
    await createAdministrativeNotifications([{
      recipientId:filedByActor ? complaint.againstUser : complaint.complainant,
      type:"complaint-updated", title:"Booking dispute",
      message:"A booking dispute has been updated. Review the case and respond in Complaints.",
      targetPath:"/"+role+"/complaints",
    }]);
  } catch { console.warn("Dispute participant notification unavailable."); }
}

export const createComplaint = async (req, res) => {
  try {
    const { bookingId, category, subject, description } = req.body || {};

    if (!CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: "Please choose a valid complaint type.",
      });
    }

    if (
      typeof subject !== "string" ||
      typeof description !== "string" ||
      !subject.trim() ||
      !description.trim()
    ) {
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

    const createdAt = new Date();
    const complaint = await Complaint.create({
      complainant: req.user._id,
      complainantRole: req.user.role,
      booking: booking ? booking._id : null,
      againstUser,
      category,
      subject: subject.trim(),
      description: description.trim(),
      slaDueAt: createComplaintSlaDueAt(createdAt),
      timeline: [{
        status: "open",
        note: "Complaint submitted.",
        actorRole: req.user.role,
        actorId: req.user._id,
        createdAt,
      }],
    });

    emitComplaintChanged(complaint);
    await notifyOtherParty(complaint,req.user);
    try {
      await notifyAllAdmins({
        type: "admin-new-complaint",
        title: "New complaint",
        message: `Complaint "${complaint.subject}" was submitted. Review within 24 hours.`,
        targetPath: "/admin/complaints",
      });
    } catch (error) {
      console.error("Could not notify admins about a new complaint.", error);
    }

    return res.status(201).json({
      success: true,
      message: "Complaint submitted successfully.",
      complaint: presentComplaint(complaint),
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

    const filter = {
      $or: [{ complainant: req.user._id }, { againstUser: req.user._id }],
    };
    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .populate("booking", "jobTitle jobCategory startTime status")
        .populate("againstUser", "name role")
        .populate("assignedTo", "name role")
        .populate("timeline.actorId", "name role")
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit),
      Complaint.countDocuments(filter),
    ]);
    const items = complaints.map(presentComplaint);

    return res.status(200).json({
      success: true,
      count: total,
      complaints: items,
      items,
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

export const addStatement = async (req,res) => {
  const text = req.body?.text;
  if (!mongoose.isObjectIdOrHexString(req.params.complaintId) ||
      typeof text !== "string" || !text.trim() || text.length>1000)
    return res.status(400).json({message:"Enter a statement of 1–1000 characters."});
  const updated = await Complaint.findOneAndUpdate({
    _id:req.params.complaintId, booking:{$ne:null},status:{$in:["open","in-review"]},
    $or:[{complainant:req.user._id},{againstUser:req.user._id}],
    "statements.19":{$exists:false},
  },{$push:{statements:{role:req.user.role,text:text.trim()}}},
  {returnDocument:"after",runValidators:true});
  if (!updated) return res.status(404).json({message:"Case unavailable, closed or at the 20-statement limit."});
  emitComplaintChanged(updated);
  await notifyOtherParty(updated,req.user);
  try {
    await notifyAllAdmins({type:"admin-new-complaint",title:"New dispute statement",
      message:"A booking dispute has a new statement.",targetPath:"/admin/disputes?complaintId="+updated.id});
  } catch { console.warn("Dispute notification unavailable."); }
  res.status(201).json({statements:updated.statements});
};

export const getAllComplaints = async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, message: pagination.error });
    }

    const filter = {};

    if (req.query.disputes === "true") filter.booking = {$ne:null};
    if (req.query.complaintId !== undefined) {
      if (!mongoose.isObjectIdOrHexString(req.query.complaintId)) {
        return res.status(400).json({ message: "Invalid complaint ID." });
      }
      filter._id = req.query.complaintId;
    }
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
        .populate("assignedTo", "name role")
        .populate("timeline.actorId", "name role")
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit),
      Complaint.countDocuments(filter),
    ]);
    const items = complaints.map(presentComplaint);

    return res.status(200).json({
      success: true,
      count: total,
      complaints: items,
      items,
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
    const {
      status,
      adminNote,
      resolutionOutcome: submittedOutcome,
      assignedTo: submittedAssignee,
    } = req.body || {};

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

    if (adminNote !== undefined && typeof adminNote !== "string") {
      return res.status(400).json({
        success: false,
        message: "Admin note must be text.",
      });
    }
    if (
      submittedOutcome !== undefined &&
      typeof submittedOutcome !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Resolution outcome must be text.",
      });
    }

    const note = typeof adminNote === "string" ? adminNote.trim() : "";
    const resolutionOutcome =
      typeof submittedOutcome === "string"
        ? submittedOutcome.trim()
        : status === "resolved" || status === "rejected"
          ? note
          : "";
    if (
      (status === "resolved" || status === "rejected") &&
      !resolutionOutcome
    ) {
      return res.status(400).json({
        success: false,
        message: "Add a resolution outcome before closing this complaint.",
      });
    }
    if (note.length > 1000 || resolutionOutcome.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Complaint notes cannot exceed 1000 characters.",
      });
    }

    const hasAssigneeUpdate = Object.prototype.hasOwnProperty.call(
      req.body || {},
      "assignedTo"
    );
    let assignedTo = undefined;
    if (hasAssigneeUpdate) {
      if (submittedAssignee === null || submittedAssignee === "") {
        assignedTo = null;
      } else if (!mongoose.isValidObjectId(submittedAssignee)) {
        return res.status(400).json({
          success: false,
          message: "Select a valid admin assignee.",
        });
      } else {
        const adminAssignee = await User.findOne({
          _id: submittedAssignee,
          ...eligibleAdmins("cases"),
        }).select("_id");
        if (!adminAssignee) {
          return res.status(400).json({
            success: false,
            message: "The selected assignee is not an active admin.",
          });
        }
        assignedTo = adminAssignee._id;
      }
    }

    const complaint = await Complaint.findById(complaintId);

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found.",
      });
    }

    const previousStatus = complaint.status;
    const previousAssignee = complaint.assignedTo?.toString() || null;
    complaint.status = status;
    complaint.handledBy = req.user._id;

    if (typeof adminNote === "string" && note) {
      complaint.adminNote = note;
    }
    if (submittedOutcome !== undefined) {
      complaint.resolutionOutcome = resolutionOutcome || null;
    } else if (status === "resolved" || status === "rejected") {
      complaint.resolutionOutcome = resolutionOutcome;
    } else if (previousStatus === "resolved" || previousStatus === "rejected") {
      complaint.resolutionOutcome = null;
    }

    if (status === "resolved" || status === "rejected") {
      if (
        previousStatus !== "resolved" &&
        previousStatus !== "rejected"
      ) {
        complaint.resolvedAt = new Date();
        complaint.slaCompletedAt = complaint.resolvedAt;
      }
    } else {
      complaint.resolvedAt = null;
      complaint.slaCompletedAt = null;
    }

    if (hasAssigneeUpdate) {
      complaint.assignedTo = assignedTo;
    } else if (status === "in-review" && !complaint.assignedTo) {
      complaint.assignedTo = req.user._id;
    }

    const newAssignee = complaint.assignedTo?.toString() || null;
    const timelineNote =
      note ||
      complaint.resolutionOutcome ||
      (previousAssignee !== newAssignee
        ? newAssignee
          ? "Complaint assigned to an admin."
          : "Complaint assignment cleared."
        : `Status changed to ${status}.`);
    complaint.timeline.push({
      status,
      note: timelineNote,
      actorRole: req.user.role,
      actorId: req.user._id,
    });

    await complaint.save();
    await complaint.populate([
      { path: "assignedTo", select: "name role" },
      { path: "timeline.actorId", select: "name role" },
    ]);

    const auditReason =
      complaint.resolutionOutcome || timelineNote || "Complaint updated.";
    await writeAdminAuditLog({
      actorId: req.user._id,
      action:
        status === "resolved" || status === "rejected"
          ? `complaint.${status}`
          : "complaint.updated",
      targetType: "complaint",
      targetId: complaint._id,
      reason: auditReason,
      metadata: {
        fromStatus: previousStatus,
        toStatus: status,
        assignedTo: complaint.assignedTo?._id || complaint.assignedTo || null,
        resolutionOutcome: complaint.resolutionOutcome || null,
      },
    });

    const notificationMessage =
      `An admin updated your complaint "${complaint.subject}" to ${status}.` +
      (complaint.resolutionOutcome
        ? ` Outcome: ${complaint.resolutionOutcome}`
        : "");
    const participantIds = [
      complaint.complainant,
      complaint.againstUser,
    ].filter(Boolean);
    const complainantId = complaint.complainant.toString();
    const complainantPath = `/${complaint.complainantRole}/complaints`;
    const otherRole =
      complaint.complainantRole === "provider" ? "customer" : "provider";
    await createAdministrativeNotifications(
      participantIds.map((recipientId) => ({
        recipientId,
        type: "complaint-updated",
        title: "Complaint case updated",
        message: notificationMessage,
        targetPath:
          recipientId.toString() === complainantId
            ? complainantPath
            : `/${otherRole}/complaints`,
      }))
    );

    emitComplaintChanged(complaint);

    return res.status(200).json({
      success: true,
      message: "Complaint updated successfully.",
      complaint: presentComplaint(complaint),
    });
  } catch (error) {
    console.error("Update complaint status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update complaint.",
    });
  }
};
