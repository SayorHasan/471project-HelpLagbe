import { eligibleAdmins } from "../utils/adminAccess.js";
import mongoose from "mongoose";
import path from "node:path";
import Complaint from "../models/Complaint.js";
import Booking from "../models/Booking.js";
import User from "../models/User.js";
import { paginationMetadata, parsePagination } from "../utils/pagination.js";
import { getComplaintSla, createComplaintSlaDueAt, getComplaintPriority, getComplaintSlaHours } from "../utils/complaintSla.js";
import { writeAdminAuditLog } from "../utils/adminAudit.js";
import { createAdministrativeNotifications } from "../utils/administrativeNotifications.js";
import { notifyAllAdmins } from "../utils/adminAlerts.js";
import { emitToRooms, emitToUsers } from "../realtime.js";
import { removeUploadedFiles } from "../middleware/uploadMiddleware.js";
import { applyUserSuspension } from "./adminController.js";
import { captureBookingEvidence, casePath, caseRole, evidenceFiles, flagRepeatOffender, presentCase, syncBookingDispute, VERDICTS, visibleMessages } from "../utils/complaintResolution.js";

// Refresh participant and admin sidebar complaint badges.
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
  try {
    emitToRooms(["role:admin"], "complaint:updated", {
      complaintId: complaint._id.toString(),
      status: complaint.status,
    });
  } catch (error) {
    console.error("Complaint realtime update failed.", error.message);
  }
};

const CATEGORIES = ["service", "service_quality", "cancellation", "behavior", "other", "harassment", "safety", "fraud", "payment", "no-show", "no_show"];
const STATUSES = ["open", "in-review", "resolved", "rejected"];

const presentComplaint = (complaint, user) => {
  const result = presentCase(complaint, user);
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
const attachment = (file) => ({
  storedName: file.filename, originalName: file.originalname, mimeType: file.mimetype, size: file.size,
});
const emitMessage = (complaint, message) => {
  const payload = { complaintId: complaint._id.toString(), message };
  try {
    const recipients = message.channel === "internal" ? [] :
      [message.channel === "complainant" ? complaint.complainant : complaint.againstUser].filter(Boolean);
    if (recipients.length) emitToUsers(recipients, "complaint:message", payload);
    emitToRooms(["role:admin"], "complaint:message", payload);
  } catch (error) { console.error("Complaint message realtime update failed.", error.message); }
};
const notifyCase = async (complaint, type, title, message, recipients) => {
  const unique = [...new Map(recipients.filter(Boolean).map((recipient) => [String(recipient.id), recipient])).values()];
  if (!unique.length) return;
  await createAdministrativeNotifications(unique.map((recipient) => ({
    recipientId: recipient.id, type, title, message, targetPath: casePath(recipient.role, complaint._id),
  })));
};
const reportedRole = (complaint) => complaint.complainantRole === "provider" ? "customer" : "provider";
const participantId = (participant) => participant?._id?.toString() || participant?.toString();
const enforcementTypes = { warn: "formal_warning", suspend: "account_suspended", lift: "suspension_lifted" };
const enforcementLabels = { warn: "Formal warning issued", suspend: "Account suspended", lift: "Suspension lifted" };
const enforcementAction = (action) => ["unsuspend", "reactivate", "lift_suspension"].includes(action) ? "lift" : action;
const getStatusCounts = async (filter) => {
  const groups = await Complaint.aggregate([{ $match: filter }, { $group: { _id: "$status", count: { $sum: 1 } } }]);
  return Object.fromEntries(groups.map((group) => [group._id, group.count]));
};

export const createComplaint = async (req, res) => {
  let complaint;
  try {
    const { bookingId, category, subject, description } = req.body || {};

    if (!CATEGORIES.includes(category)) {
      await removeUploadedFiles(req.files);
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
      await removeUploadedFiles(req.files);
      return res.status(400).json({
        success: false,
        message: "Subject and description are required.",
      });
    }

    let booking = null;
    let againstUser = null;

    if (bookingId) {
      if (!mongoose.isValidObjectId(bookingId)) {
        await removeUploadedFiles(req.files);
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
        await removeUploadedFiles(req.files);
        return res.status(403).json({
          success: false,
          message: "You can only complain about your own bookings.",
        });
      }

      againstUser = isCustomer ? booking.provider : booking.customer;
    }

    const createdAt = new Date();
    const priority = getComplaintPriority(category);
    const evidenceSnapshot = booking ? await captureBookingEvidence(booking) : undefined;
    complaint = await Complaint.create({
      complainant: req.user._id,
      complainantRole: req.user.role,
      booking: booking ? booking._id : null,
      againstUser,
      category,
      priority,
      evidenceSnapshot,
      evidence: (req.files || []).map(attachment),
      subject: subject.trim(),
      description: description.trim(),
      slaDueAt: createComplaintSlaDueAt(createdAt, priority),
      timeline: [{
        status: "open",
        note: "Complaint submitted.",
        actorRole: req.user.role,
        actorId: req.user._id,
        createdAt,
      }],
    });

    if (booking) await syncBookingDispute(booking._id, [booking.customer, booking.provider]);
    if (againstUser) await flagRepeatOffender(againstUser);
    emitComplaintChanged(complaint);
    if (againstUser) {
      await notifyCase(complaint, "complaint-opened", "A support case has been opened",
        `A support case has been opened regarding Booking #${booking._id}. You can view the summary and reply in Complaints.`,
        [{ id: againstUser, role: reportedRole(complaint) }]);
    }
    try {
      await notifyAllAdmins({
        type: "admin-new-complaint",
        title: "New complaint",
        message: `Complaint "${complaint.subject}" was submitted (${priority}). Review within ${getComplaintSlaHours(priority)} hours.`,
        targetPath: casePath("admin", complaint._id),
      });
    } catch (error) {
      console.error("Could not notify admins about a new complaint.", error);
    }

    return res.status(201).json({
      success: true,
      message: "Complaint submitted successfully.",
      complaint: presentComplaint(complaint, req.user),
    });
  } catch (error) {
    if (!complaint) await removeUploadedFiles(req.files);
    else console.error("Complaint post-create processing failed.", error.message);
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
    const statusCounts = req.query.counts === "true" ? await getStatusCounts(filter) : undefined;
    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .populate("booking", "jobTitle jobCategory startTime status")
        .populate("againstUser", "name role")
        .populate("assignedTo", "name role")
        .populate("timeline.actorId", "name role")
        .populate("messages.sender", "name role")
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit),
      Complaint.countDocuments(filter),
    ]);
    const items = complaints.map((complaint) => presentComplaint(complaint, req.user));

    return res.status(200).json({
      success: true,
      count: total,
      complaints: items,
      items,
      ...(statusCounts ? { statusCounts } : {}),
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
    const statusCounts = req.query.counts === "true" ? await getStatusCounts({}) : undefined;

    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .populate("complainant", "name email phone role isActive warningCount")
        .populate("againstUser", "name email phone role isActive warningCount")
        .populate("booking", "jobTitle jobCategory startTime status")
        .populate("handledBy", "name")
        .populate("assignedTo", "name role")
        .populate("timeline.actorId", "name role")
        .populate("messages.sender", "name role")
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit),
      Complaint.countDocuments(filter),
    ]);
    const items = complaints.map((complaint) => presentComplaint(complaint, req.user));

    return res.status(200).json({
      success: true,
      count: total,
      complaints: items,
      items,
      ...(statusCounts ? { statusCounts } : {}),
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
      status: submittedStatus,
      adminNote,
      resolutionOutcome: submittedOutcome,
      assignedTo: submittedAssignee,
      verdict,
    } = req.body || {};
    const status = verdict && Object.hasOwn(VERDICTS, verdict) ? VERDICTS[verdict].status : submittedStatus;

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
    if (verdict !== undefined && verdict !== null && !Object.hasOwn(VERDICTS, verdict)) {
      return res.status(400).json({ success: false, message: "Please choose a valid verdict." });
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
      typeof submittedOutcome === "string" && submittedOutcome.trim()
        ? submittedOutcome.trim()
        : verdict ? VERDICTS[verdict].label : status === "resolved" || status === "rejected"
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
    if (verdict !== undefined) complaint.verdict = verdict;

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
    await syncBookingDispute(complaint.booking, [complaint.complainant, complaint.againstUser]);
    if (complaint.againstUser) await flagRepeatOffender(complaint.againstUser);
    await complaint.populate([
      { path: "assignedTo", select: "name role" },
      { path: "timeline.actorId", select: "name role" },
      { path: "messages.sender", select: "name role" },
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
        verdict: complaint.verdict || null,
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
    const complainantPath = casePath(complaint.complainantRole, complaint._id);
    const otherRole = reportedRole(complaint);
    await createAdministrativeNotifications(
      participantIds.map((recipientId) => ({
        recipientId,
        type: "complaint-updated",
        title: "Complaint case updated",
        message: notificationMessage,
        targetPath:
          recipientId.toString() === complainantId
            ? complainantPath
            : casePath(otherRole, complaint._id),
      }))
    );

    emitComplaintChanged(complaint);

    return res.status(200).json({
      success: true,
      message: "Complaint updated successfully.",
      complaint: presentComplaint(complaint, req.user),
    });
  } catch (error) {
    console.error("Update complaint status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update complaint.",
    });
  }
};

const loadCase = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.complaintId)) {
    res.status(400).json({ success: false, message: "Invalid complaint ID." });
    return null;
  }
  const complaint = await Complaint.findById(req.params.complaintId);
  if (!complaint) {
    res.status(404).json({ success: false, message: "Complaint not found." });
    return null;
  }
  if (!caseRole(complaint, req.user)) {
    res.status(403).json({ success: false, message: "You are not part of this support case." });
    return null;
  }
  return complaint;
};

export const getMyComplaint = async (req, res) => {
  try {
    const complaint = await loadCase(req, res);
    if (!complaint) return;
    await complaint.populate([
      { path: "booking", select: "jobTitle jobCategory startTime status" },
      { path: "againstUser", select: "name role" },
      { path: "assignedTo", select: "name role" },
      { path: "timeline.actorId", select: "name role" },
      { path: "messages.sender", select: "name role" },
    ]);
    return res.status(200).json({ success: true, complaint: presentComplaint(complaint, req.user) });
  } catch (error) {
    console.error("Get complaint error:", error);
    return res.status(500).json({ success: false, message: "Failed to load complaint." });
  }
};

export const getComplaintMessages = async (req, res) => {
  try {
    const complaint = await loadCase(req, res);
    if (!complaint) return;
    await complaint.populate("messages.sender", "name role");
    return res.status(200).json({ success: true, messages: visibleMessages(complaint, req.user) });
  } catch (error) {
    console.error("Get complaint messages error:", error);
    return res.status(500).json({ success: false, message: "Failed to load case messages." });
  }
};

export const sendComplaintMessage = async (req, res) => {
  let saved = false;
  try {
    const complaint = await loadCase(req, res);
    if (!complaint) { await removeUploadedFiles(req.files); return; }
    const role = caseRole(complaint, req.user);
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const files = req.files || [];
    const requested = req.body?.channel;
    if (!text && !files.length) {
      await removeUploadedFiles(files);
      return res.status(400).json({ success: false, message: "Write a message or attach evidence." });
    }
    if (text.length > 2000) {
      await removeUploadedFiles(files);
      return res.status(400).json({ success: false, message: "Case messages cannot exceed 2000 characters." });
    }
    const channel = role === "admin" ? requested : role;
    if (!["complainant", "reported", "internal"].includes(channel) ||
        role !== "admin" && requested && requested !== role ||
        channel === "reported" && !complaint.againstUser) {
      await removeUploadedFiles(files);
      return res.status(400).json({ success: false, message: "Choose a valid, available case channel." });
    }
    const message = {
      _id: new mongoose.Types.ObjectId(), sender: req.user._id, senderRole: req.user.role,
      channel, text, attachments: files.map(attachment), createdAt: new Date(),
    };
    await Complaint.updateOne({ _id: complaint._id }, { $push: { messages: message } });
    saved = true;
    const presented = { ...message, sender: { _id: req.user._id, name: req.user.name, role: req.user.role } };
    emitMessage(complaint, presented);
    if (role === "admin") {
      await writeAdminAuditLog({
        actorId: req.user._id, action: "complaint.message", targetType: "complaint",
        targetId: complaint._id, reason: `Sent a ${channel} case message.`,
        metadata: { channel, messageId: message._id },
      });
    }
    if (channel !== "internal") {
      if (role === "admin") {
        const recipient = channel === "complainant" ? complaint.complainant : complaint.againstUser;
        await notifyCase(complaint, "complaint-message", "New support case message",
          `An admin sent a message on case "${complaint.subject}".`,
          [{ id: recipient, role: channel === "complainant" ? complaint.complainantRole : reportedRole(complaint) }]);
      } else {
        await notifyAllAdmins({ type: "complaint-message", title: "New support case reply",
          message: `A party replied to "${complaint.subject}".`, targetPath: casePath("admin", complaint._id) });
      }
    }
    return res.status(201).json({ success: true, message: presented });
  } catch (error) {
    if (!saved) await removeUploadedFiles(req.files);
    console.error("Send complaint message error:", error);
    return res.status(500).json({ success: false, message: "Failed to send case message." });
  }
};

export const getComplaintEvidence = async (req, res) => {
  try {
    const complaint = await loadCase(req, res);
    if (!complaint) return;
    const file = evidenceFiles(complaint).find((item) => item.storedName === req.params.fileId);
    if (!file || !/^[a-f0-9-]{36}\.(pdf|jpg|png|webp)$/.test(file.storedName)) {
      return res.status(404).json({ success: false, message: "Evidence file not found." });
    }
    if (req.user.role !== "admin") {
      const channel = caseRole(complaint, req.user);
      const allowed = (channel === "complainant" && (complaint.evidence || []).some((item) => item.storedName === file.storedName)) ||
        visibleMessages(complaint, req.user).some((message) => (message.attachments || []).some((item) => item.storedName === file.storedName));
      if (!allowed) return res.status(403).json({ success: false, message: "This evidence is private to another case channel." });
    }
    const folder = path.resolve(process.cwd(), "private", "complaint-evidence");
    return res.download(path.join(folder, file.storedName), file.originalName);
  } catch (error) {
    console.error("Get complaint evidence error:", error);
    return res.status(500).json({ success: false, message: "Failed to download evidence." });
  }
};

export const enforceComplaint = async (req, res) => {
  try {
    const complaint = await loadCase(req, res);
    if (!complaint) return;
    if (req.user.role !== "admin") return res.status(403).json({ success: false, message: "Only admins can enforce a case." });
    const { userId, reason: rawReason } = req.body || {};
    const action = enforcementAction(req.body?.action);
    const reason = typeof rawReason === "string" ? rawReason.trim() : "";
    if (typeof action !== "string" || !Object.hasOwn(enforcementTypes, action) || !reason || reason.length > 1000) {
      return res.status(400).json({ success: false, message: "Choose an action and provide a reason (up to 1000 characters)." });
    }
    const target = [complaint.complainant, complaint.againstUser].filter(Boolean)
      .find((value) => participantId(value) === userId);
    if (!target) return res.status(400).json({ success: false, message: "Choose a participant in this case." });
    const targetId = participantId(target);
    let user;
    if (action === "suspend" || action === "lift") {
      ({ user } = await applyUserSuspension({ userId: targetId, suspended: action === "suspend", reason, reasonCode: "other", actorId: req.user._id }));
    } else {
      user = await User.findOneAndUpdate({ _id: targetId, role: { $in: ["customer", "provider"] } }, {
        $inc: { warningCount: 1 },
        $push: { lifecycleHistory: { action: "warned", reason, actorId: req.user._id, metadata: { complaintId: complaint._id } } },
      }, { returnDocument: "after", runValidators: true }).select("name role warningCount isActive");
      if (!user) return res.status(404).json({ success: false, message: "User not found." });
    }
    const enforcement = {
      _id: new mongoose.Types.ObjectId(), target: targetId, action, type: enforcementTypes[action],
      reason, actorId: req.user._id, createdAt: new Date(),
    };
    await Complaint.updateOne({ _id: complaint._id }, { $push: { enforcements: enforcement } });
    await writeAdminAuditLog({ actorId: req.user._id, action: `complaint.${action}`, targetType: "complaint",
      targetId: complaint._id, reason, metadata: { userId: targetId } });
    const targetRole = targetId === participantId(complaint.complainant) ? complaint.complainantRole : reportedRole(complaint);
    await notifyCase(complaint, "complaint-updated", enforcementLabels[action],
      `${enforcementLabels[action]} regarding your support case: ${reason}`,
      [{ id: targetId, role: targetRole }]);
    emitComplaintChanged(complaint);
    return res.status(200).json({ success: true, user, enforcement, message: `${enforcementLabels[action]}.` });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    console.error("Complaint enforcement error:", error);
    return res.status(500).json({ success: false, message: "Failed to apply enforcement." });
  }
};
