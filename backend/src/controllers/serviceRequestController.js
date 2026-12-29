import { instantBooking } from "../services/instant.js";
import { publishBooking } from "./bookingController.js";
import { acceptsNewJob } from "../services/catalogue.js";
import fs from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import ServiceRequest from "../models/ServiceRequest.js";
import Booking from "../models/Booking.js";
import Quotation from "../models/Quotation.js";
import User from "../models/User.js";
import {
  providerMatchesRequest,
  providerRequestVisibility,
} from "../utils/directRequests.js";
import { emitRequestToProviders } from "../utils/requestRealtime.js";
import { removeUploadedFiles } from "../middleware/uploadMiddleware.js";
import {
  emitToUsers,
} from "../realtime.js";
import { isValidLocationCoordinates } from "../utils/locationCoordinates.js";
import {
  buildProviderMatchFilter,
  createProviderNotifications,
  emitProviderNotifications,
} from "../utils/providerNotifications.js";
import { sendEmailToUsersSafely } from "../utils/emailNotifications.js";
import { buildEmailHtml } from "../utils/emailTemplates.js";
import { getServiceAreaError } from "../utils/serviceAreaValidation.js";
import { filterAvailableProviders } from "../utils/providerAvailability.js";
import { writeActiveRequestWithQuotationLock } from "../utils/requestWriteLock.js";

const requiredFieldsMessage =
  "Service category, location, preferred date and time, and job description are required.";

const isValidCoordinatePair = (coordinates) => {
  if (coordinates == null) return true;

  return isValidLocationCoordinates(coordinates);
};

const isValidReferenceImage = (image) => {
  if (typeof image !== "string" || !image.trim()) return false;
  if (/^\/uploads\/requests\/[a-f0-9-]+\.(jpg|png|webp)$/.test(image)) {
    return true;
  }
  if (image.length > 2000 && !image.startsWith("data:image/")) return false;

  const dataUrlMatch = image.match(
    /^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/
  );
  if (dataUrlMatch) {
    const decoded = Buffer.from(dataUrlMatch[2], "base64");
    return (
      decoded.toString("base64") === dataUrlMatch[2] &&
      decoded.length <= 1024 * 1024
    );
  }
  if (image.startsWith("data:")) return false;

  try {
    return ["http:", "https:"].includes(new URL(image).protocol);
  } catch {
    return false;
  }
};

const validateOptionalFields = (data) => {
  if (data.budget !== undefined && data.budget !== null && data.budget !== "") {
    const budget =
      typeof data.budget === "number" || typeof data.budget === "string"
        ? Number(data.budget)
        : Number.NaN;
    if (!Number.isFinite(budget) || budget < 0) {
      return "Budget must be a non-negative number.";
    }
    data.budget = budget;
  } else if (Object.prototype.hasOwnProperty.call(data, "budget")) {
    data.budget = undefined;
  }

  if (!isValidCoordinatePair(data.coordinates)) {
    return "Location coordinates must contain a valid latitude and longitude.";
  }

  if (data.referenceImages !== undefined) {
    if (
      !Array.isArray(data.referenceImages) ||
      data.referenceImages.length > 5 ||
        data.referenceImages.some((image) => !isValidReferenceImage(image))
    ) {
        return "Provide up to 5 image URLs or image files (maximum 1 MB per file).";
    }
    data.referenceImages = data.referenceImages.map((image) => image.trim());
  }

  return null;
};

const validateRequiredFields = (data) => {
  if (
    typeof data.category !== "string" ||
    !data.category.trim() ||
    typeof data.address !== "string" ||
    !data.address.trim() ||
    typeof data.description !== "string" ||
    !data.description.trim() ||
    !data.preferredStart
  ) {
    return requiredFieldsMessage;
  }
  if (!data.coordinates || !isValidCoordinatePair(data.coordinates)) {
    return "Search for the address or choose the exact service location on the map.";
  }
  const areaError = getServiceAreaError(data.area);
  if (areaError) return areaError;
  if (data.customArea !== undefined && data.customArea !== "" &&
      (typeof data.customArea !== "string" || !data.customArea.trim() || data.customArea.length > 100)) {
    return "Enter an area name of up to 100 characters.";
  }

  const preferredStart = new Date(data.preferredStart);
  if (Number.isNaN(preferredStart.getTime())) {
    return "Please provide a valid preferred date and time.";
  }
  if (preferredStart <= new Date()) {
    return "The preferred service date must be in the future.";
  }
  if (data.category.trim().length > 120) {
    return "Service category cannot exceed 120 characters.";
  }
  if (data.address.trim().length > 300) {
    return "Location cannot exceed 300 characters.";
  }
  if (typeof data.title === "string" && data.title.trim().length > 120) {
    return "Request title cannot exceed 120 characters.";
  }
  if (data.description.trim().length > 2000) {
    return "Job description cannot exceed 2000 characters.";
  }

  return null;
};

const requestFields = [
  "title",
  "category",
  "description",
  "address",
  "area",
  "customArea",
  "coordinates",
  "preferredStart",
  "estimatedDurationMinutes",
  "budget",
  "referenceImages",
];

const coreRequestFields = [
  "title",
  "category",
  "description",
  "address",
  "area",
  "customArea",
  "coordinates",
  "preferredStart",
  "estimatedDurationMinutes",
  "budget",
  "referenceImages",
];

const isSameValue = (field, oldValue, newValue) => {
  if (field === "preferredStart") {
    return new Date(oldValue).getTime() === new Date(newValue).getTime();
  }
  if (field === "coordinates") {
    return (
      Number(oldValue?.lat) === Number(newValue?.lat) &&
      Number(oldValue?.lng) === Number(newValue?.lng)
    );
  }
  if (field === "estimatedDurationMinutes") {
    return Number(oldValue) === Number(newValue);
  }
  return String(oldValue ?? "").trim() === String(newValue ?? "").trim();
};

const getChangedCoreFields = (serviceRequest, data) =>
  coreRequestFields.filter(
    (field) =>
      data[field] !== undefined &&
      !isSameValue(field, serviceRequest[field], data[field])
  );

const flagOutdatedQuotations = async (
  serviceRequest,
  outdatedQuotations,
  session
) => {
  if (outdatedQuotations.length) {
    await Quotation.updateMany(
      {
        _id: { $in: outdatedQuotations.map((quotation) => quotation._id) },
        status: { $in: ["pending", "counter_declined", "terms_updated"] },
      },
      { $set: { status: "terms_updated" } },
      { session }
    );
  }

  const providerIds = outdatedQuotations.map((quotation) => quotation.provider);
  const requestName = serviceRequest.title || serviceRequest.category;
  const area = serviceRequest.customArea || serviceRequest.area || serviceRequest.address || "your area";
  const message =
    `Customer updated details for '${requestName}' in ${area}. ` +
    "Your previous offer is marked as needing review; submit an updated offer.";

  const notifications = await createProviderNotifications({
    entries: outdatedQuotations.map((quotation) => ({
      providerId: quotation.provider,
      quotationId: quotation._id,
      targetPath:
        `/provider/quotations?requestId=${serviceRequest._id}&quotationId=${quotation._id}&revise=1`,
    })),
    type: "request-updated",
    title: "Request updated",
    message,
    requestId: serviceRequest._id,
    session,
    emit: false,
  });

  return {
    notifications,
    providerIds: [...new Set(providerIds.map((id) => id.toString()))],
    message,
    requestName,
  };
};

const pickRequestFields = (body) =>
  Object.fromEntries(
    requestFields
      .filter((field) => Object.prototype.hasOwnProperty.call(body, field))
      .map((field) => [field, body[field]])
  );

const getRequestBody = (req) => {
  if (typeof req.body?.payload !== "string") return req.body || {};
  return JSON.parse(req.body.payload);
};

async function validateDirectProvider(targetProvider, data) {
  if (typeof targetProvider !== "string" || !mongoose.isValidObjectId(targetProvider)) {
    return "Invalid selected professional.";
  }
  const provider = await User.findById(targetProvider)
    .select("role isActive providerVerification serviceCategories serviceAreas")
    .lean();
  return providerMatchesRequest(provider, data)
    ? null
    : "The selected professional is unavailable for this service category or area.";
}

// Uploaded photos can only be kept on the request they were uploaded to.
// Otherwise someone could add another customer's photo link to their own
// request to gain access to it, or delete it by removing it again.
export const hasForeignUploadedImage = (images, ownImages = []) =>
  Array.isArray(images) &&
  images.some(
    (image) =>
      typeof image === "string" &&
      image.trim().startsWith("/uploads/") &&
      !ownImages.includes(image.trim())
  );

const foreignImageMessage =
  "Uploaded photos from another request cannot be reused. Please upload the photo again.";

const requestImageUrl = (file) => `/uploads/requests/${file.filename}`;

const removeRequestImages = async (images = []) => {
  const uploadsRoot = path.resolve(process.cwd(), "uploads", "requests");
  await Promise.all(
    images
      .filter((image) => image.startsWith("/uploads/requests/"))
      .map(async (image) => {
        const filePath = path.resolve(process.cwd(), image.slice(1));
        if (!filePath.startsWith(`${uploadsRoot}${path.sep}`)) return;
        try {
          await fs.unlink(filePath);
        } catch (error) {
          if (error.code !== "ENOENT") {
            console.error("Failed to remove request image:", error);
          }
        }
      })
  );
};

// Create a service request (customer only).
export const createServiceRequest = async (req, res) => {
  let keepUploadedFiles = false;
  try {
    let body;
    try {
      body = getRequestBody(req);
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid service request data.",
      });
    }

    const data = pickRequestFields(body);
    if (body.urgent !== undefined && typeof body.urgent !== "boolean")
      return res.status(400).json({ message: "Urgency must be true or false." });
    if (!acceptsNewJob(data)) return res.status(400).json({ message: "Choose an active area and service category." });
    data.urgent = body.urgent === true;
    if (
      data.referenceImages !== undefined &&
      !Array.isArray(data.referenceImages)
    ) {
      return res.status(400).json({
        success: false,
        message: "Reference images must be provided as a list.",
      });
    }
    if (hasForeignUploadedImage(data.referenceImages)) {
      return res.status(400).json({
        success: false,
        message: foreignImageMessage,
      });
    }
    data.referenceImages = [
      ...(data.referenceImages || []),
      ...(req.files || []).map(requestImageUrl),
    ];
    if (data.referenceImages.length > 5) {
      return res.status(400).json({
        success: false,
        message: "A maximum of 5 reference images is allowed.",
      });
    }
    const requiredError = validateRequiredFields(data);
    if (requiredError) {
      return res.status(400).json({ success: false, message: requiredError });
    }

    const optionalError = validateOptionalFields(data);
    if (optionalError) {
      return res.status(400).json({ success: false, message: optionalError });
    }

    const duration = data.estimatedDurationMinutes === undefined
      ? 60
      : Number(data.estimatedDurationMinutes);
    if (!Number.isInteger(duration) || duration < 15 || duration > 1440) {
      return res.status(400).json({
        success: false,
        message: "Duration must be between 15 and 1440 minutes.",
      });
    }

    const targetProvider = body.targetProvider == null ? null : body.targetProvider;
    if (targetProvider !== null) {
      const directError = await validateDirectProvider(targetProvider, data);
      if (directError) {
        return res.status(400).json({ success: false, message: directError });
      }
    }

    const repeat = body.repeat;
    if (repeat !== undefined && (!repeat || ![7,14].includes(repeat.days) ||
        !Number.isInteger(repeat.count) || repeat.count<2 || repeat.count>8 || data.urgent))
      return res.status(400).json({message:"Choose 2–8 weekly or fortnightly visits for a non-urgent request."});
    if (body.packageTier !== undefined) {
      const provider = targetProvider && await User.findById(targetProvider).select("servicePackages").lean();
      const selected = provider?.servicePackages?.find(p=>p.category===data.category && p.tier===body.packageTier);
      if (!selected || selected.price!==Number(data.budget) || selected.minutes!==duration || selected.scope!==body.packageScope)
        return res.status(409).json({message:"Package details changed. Reload and choose the package again."});
      data.requestedPackage = selected;
    }
    if (body.instant && (!targetProvider || !data.requestedPackage || repeat || body.instant !== true)) {
      return res.status(400).json({message:"Choose a single, fixed package for instant booking."});
    }
    let confirmed;
    const visits = Array.from({length:repeat?.count ?? 1}, (_,i)=>
      new Date(+new Date(data.preferredStart)+i*(repeat?.days ?? 0)*86400000));
    const seriesId = repeat ? new mongoose.Types.ObjectId() : null;
    let created;
    let providerNotifications = [];
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        created = [];
        providerNotifications = [];
        for (const [index,preferredStart] of visits.entries()) {
          const [serviceRequest] = await ServiceRequest.create(
            [{
              customer: req.user._id,
              ...data,
              targetProvider,
              title: typeof data.title === "string" && data.title.trim()
                ? data.title.trim()
                : data.category.trim(),
              category: data.category.trim(),
              description: data.description.trim(),
              address: data.address.trim(),
              preferredStart,
              ...(seriesId && {seriesId,visitNumber:index+1,visitCount:visits.length}),
              estimatedDurationMinutes: duration,
              status: "active",
              progressStatus: "requested",
              statusHistory: [
                {
                  status: "requested",
                  changedAt: new Date(),
                  changedBy: req.user._id,
                },
              ],
            }],
            { session }
          );

          if (body.instant) {
            confirmed = await instantBooking(serviceRequest,body,req.user,session);
            continue;
          }
          const providerMatchFilter = targetProvider
            ? null
            : buildProviderMatchFilter(serviceRequest);
          const matchingProviders = targetProvider
            ? [{ _id: targetProvider }]
            : providerMatchFilter
              ? await User.find(providerMatchFilter)
                .select("_id")
                .session(session)
                .lean()
              : [];
          const availableProviderIds = await filterAvailableProviders(
              matchingProviders.map((provider) => provider._id),
              serviceRequest
            );
          const area = serviceRequest.customArea || serviceRequest.area || serviceRequest.address;
          const notices = await createProviderNotifications({
            entries: availableProviderIds.map((providerId) => ({
              providerId,
              targetPath: `/provider/requests?requestId=${serviceRequest._id}`,
            })),
            type: "new-job-available",
            title: serviceRequest.urgent ? "Urgent repair request" : "New job request",
            message: (serviceRequest.urgent ? "Urgent: " : "") + serviceRequest.category + " job available in " + area + ".",
            requestId: serviceRequest._id,
            session,
            emit: false,
          });
          created.push(serviceRequest);
          providerNotifications.push(...notices);
        }
      });
    } finally {
      await session.endSession();
    }

    keepUploadedFiles = true;
    if (confirmed) {
      publishBooking(confirmed);
      return res.status(201).json({success:true, booking:confirmed.booking});
    }
    emitProviderNotifications(providerNotifications);

    for (const serviceRequest of created) {
      emitToUsers([serviceRequest.customer], "request:updated", {
        requestId: serviceRequest._id.toString(),
        status: serviceRequest.status,
      });
      emitRequestToProviders(serviceRequest.targetProvider, {
        requestId: serviceRequest._id.toString(),
        status: serviceRequest.status,
        ...(serviceRequest.targetProvider ? {
          directRequest: true,
          message: "A customer sent you a direct service request.",
        } : {}),
      });
    }
    return res.status(201).json({
      success: true,
      message: "Service request created successfully.",
      serviceRequest:created[0],
      ...(seriesId && {seriesId,visitIds:created.map(item=>item._id)}),
    });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({message:error.message});
    console.error("Create service request error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create service request.",
    });
  } finally {
    if (!keepUploadedFiles) await removeUploadedFiles(req.files || []);
  }
};

// Get requests created by the logged-in customer.
export const getMyServiceRequests = async (req, res) => {
  try {
    const [serviceRequests, customerBookings] = await Promise.all([
      ServiceRequest.find({
        customer: req.user._id,
      })
        .populate("hiredQuotation")
        .populate("targetProvider", "name serviceCategories serviceAreas")
        .populate("cancelledBy", "name role")
        .sort({ createdAt: -1 })
        .lean(),
      Booking.find({ customer: req.user._id })
        .select("_id request status cancelledBy cancelledAt cancellationReason createdAt")
        .populate("cancelledBy", "name role")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const requestIds = serviceRequests.map((request) => request._id);
    const requestIdSet = new Set(requestIds.map((id) => id.toString()));
    const bookingsByRequest = new Map();
    let unlinkedBookingCount = 0;
    for (const booking of customerBookings) {
      const requestId = booking.request?.toString();
      if (!requestId || !requestIdSet.has(requestId)) {
        unlinkedBookingCount += 1;
        continue;
      }

      const requestBookings = bookingsByRequest.get(requestId) || [];
      requestBookings.push(booking);
      bookingsByRequest.set(requestId, requestBookings);
    }
    const duplicateBookingCount = [...bookingsByRequest.values()].reduce(
      (count, requestBookings) => count + Math.max(requestBookings.length - 1, 0),
      0
    );

    const quotationCounts = requestIds.length
      ? await Quotation.aggregate([
          {
            $match: {
              request: { $in: requestIds },
              status: { $in: ["pending", "accepted", "closed"] },
            },
          },
          {
            $group: {
              _id: "$request",
              count: { $sum: 1 },
            },
          },
        ])
      : [];
    const quotationCountByRequest = new Map(
      quotationCounts.map(({ _id, count }) => [_id.toString(), count])
    );
    const requestsWithQuotationCounts = serviceRequests.map((request) => {
      const requestBookings = bookingsByRequest.get(request._id.toString()) || [];
      const referencedBookingId = request.booking?.toString();
      const booking =
        requestBookings.find(
          (candidate) => candidate._id.toString() === referencedBookingId
        ) ||
        requestBookings[0] ||
        null;

      return {
        ...request,
        booking,
        quotationCount: quotationCountByRequest.get(request._id.toString()) || 0,
      };
    });

    return res.status(200).json({
      success: true,
      count: requestsWithQuotationCounts.length,
      bookingCount: customerBookings.length,
      unlinkedBookingCount,
      duplicateBookingCount,
      serviceRequests: requestsWithQuotationCounts,
    });
  } catch (error) {
    console.error("Get customer service requests error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve your service requests.",
    });
  }
};

// Edit an active request owned by the logged-in customer.
export const updateServiceRequest = async (req, res) => {
  let keepUploadedFiles = false;
  try {
    const serviceRequest = await ServiceRequest.findOne({
      requestId: req.params.requestId,
    });

    if (!serviceRequest) {
      return res.status(404).json({
        success: false,
        message: "Service request not found.",
      });
    }
    if (serviceRequest.customer.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to edit this service request.",
      });
    }
    if (serviceRequest.status !== "active") {
      return res.status(400).json({
        success: false,
        message: "Only active service requests can be edited.",
      });
    }

    let body;
    try {
      body = getRequestBody(req);
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid service request data.",
      });
    }

    const data = pickRequestFields(body);
    if (
      hasForeignUploadedImage(
        data.referenceImages,
        serviceRequest.referenceImages
      )
    ) {
      return res.status(400).json({
        success: false,
        message: foreignImageMessage,
      });
    }
    if (req.files?.length) {
      data.referenceImages = [
        ...(Array.isArray(data.referenceImages)
          ? data.referenceImages
          : serviceRequest.referenceImages),
        ...req.files.map(requestImageUrl),
      ];
    }
    if (
      data.referenceImages !== undefined &&
      (!Array.isArray(data.referenceImages) ||
        data.referenceImages.length > 5)
    ) {
      return res.status(400).json({
        success: false,
        message: "A maximum of 5 reference images is allowed.",
      });
    }
    const merged = { ...serviceRequest.toObject(), ...data };
    const requiredError = validateRequiredFields(merged);
    if (requiredError) {
      return res.status(400).json({ success: false, message: requiredError });
    }
    const optionalError = validateOptionalFields(data);
    if (optionalError) {
      return res.status(400).json({ success: false, message: optionalError });
    }

    // The recipient of a direct request is immutable. Edits must still fit
    // that provider's current service categories and areas.
    if (serviceRequest.targetProvider) {
      const directError = await validateDirectProvider(String(serviceRequest.targetProvider), merged);
      if (directError) return res.status(400).json({ success: false, message: directError });
    }

    if (serviceRequest.requestedPackage && (merged.category !== serviceRequest.category ||
        Number(merged.budget)!==serviceRequest.requestedPackage.price ||
        Number(merged.estimatedDurationMinutes)!==serviceRequest.requestedPackage.minutes))
      data.requestedPackage = null;

    const changedCoreFields = getChangedCoreFields(serviceRequest, data);

    if (data.estimatedDurationMinutes !== undefined) {
      const duration = Number(data.estimatedDurationMinutes);
      if (!Number.isInteger(duration) || duration < 15 || duration > 1440) {
        return res.status(400).json({
          success: false,
          message: "Duration must be between 15 and 1440 minutes.",
        });
      }
      data.estimatedDurationMinutes = duration;
    }
    if (data.title !== undefined) {
      data.title = typeof data.title === "string" && data.title.trim()
        ? data.title.trim()
        : merged.category.trim();
    }
    if (data.category !== undefined) data.category = data.category.trim();
    if (data.description !== undefined) data.description = data.description.trim();
    if (data.address !== undefined) data.address = data.address.trim();
    if (data.preferredStart !== undefined) {
      data.preferredStart = new Date(data.preferredStart);
    }

    const updateFields = { ...data };
    const unsetFields = {};
    if (
      Object.prototype.hasOwnProperty.call(updateFields, "budget") &&
      updateFields.budget === undefined
    ) {
      delete updateFields.budget;
      unsetFields.budget = 1;
    }

    const update = { $set: updateFields };
    if (Object.keys(unsetFields).length > 0) update.$unset = unsetFields;
    let updatedRequest;
    let updateNotificationData = null;
    let outdatedQuotations = [];
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        updatedRequest = await writeActiveRequestWithQuotationLock({
          model: ServiceRequest,
          filter: {
            _id: serviceRequest._id,
            customer: req.user._id,
          },
          update,
          session,
        });
        if (!updatedRequest) {
          const error = new Error(
            "This service request is no longer active and cannot be edited."
          );
          error.statusCode = 400;
          throw error;
        }

        if (changedCoreFields.length > 0) {
          const submittedQuotations = await Quotation.find({
            request: updatedRequest._id,
          })
            .select("_id provider status")
            .session(session)
            .lean();
          outdatedQuotations = submittedQuotations.filter((quotation) =>
            ["pending", "counter_declined", "terms_updated"].includes(
              quotation.status
            )
          );
        }

        if (outdatedQuotations.length > 0) {
          updateNotificationData = await flagOutdatedQuotations(
            updatedRequest,
            outdatedQuotations,
            session
          );
        }
      });
    } finally {
      await session.endSession();
    }

    keepUploadedFiles = true;

    if (updateNotificationData) {
      emitProviderNotifications(updateNotificationData.notifications);
      emitToUsers([req.user._id], "quotation:updated", {
        requestId: updatedRequest._id.toString(),
      });
      emitToUsers(updateNotificationData.providerIds, "quotation:outdated", {
        requestId: updatedRequest._id.toString(),
        message: updateNotificationData.message,
      });
      emitToUsers(updateNotificationData.providerIds, "quotation:updated", {
        requestId: updatedRequest._id.toString(),
        action: "terms_updated",
      });
      await sendEmailToUsersSafely({
        userIds: updateNotificationData.providerIds,
        subject: "Request details changed on HelpLagbe",
        text: updateNotificationData.message,
        html: buildEmailHtml({
          heading: "Request details changed",
          message: updateNotificationData.message,
          details: [
            { label: "Request", value: updateNotificationData.requestName },
          ],
        }),
        event: "quotation.outdated",
        referenceIds: { requestId: updatedRequest._id.toString() },
      });
    }

    const retainedImages = new Set(updatedRequest.referenceImages);
    const removed = serviceRequest.referenceImages.filter(image=>!retainedImages.has(image));
    // Repeated visits share the original customer uploads.
    const shared = removed.length ? await ServiceRequest.distinct("referenceImages",{
      customer:req.user._id, referenceImages:{$in:removed},
    }) : [];
    await removeRequestImages(removed.filter(image=>!shared.includes(image)));

    emitToUsers([updatedRequest.customer], "request:updated", {
      requestId: updatedRequest._id.toString(),
      status: updatedRequest.status,
    });
    emitRequestToProviders(updatedRequest.targetProvider, {
      requestId: updatedRequest._id.toString(),
      status: updatedRequest.status,
    });

    return res.status(200).json({
      success: true,
      message:
        outdatedQuotations.length > 0
          ? "Service request updated. Existing offers were marked as needing review because the details changed."
          : "Service request updated successfully.",
      removedQuotations: outdatedQuotations.length,
      serviceRequest: updatedRequest,
    });
  } catch (error) {
    console.error("Update service request error:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Failed to update service request.",
    });
  } finally {
    if (!keepUploadedFiles) await removeUploadedFiles(req.files || []);
  }
};

// Cancel an active request owned by the logged-in customer.
export const cancelServiceRequest = async (req, res) => {
  let session;
  try {
    const serviceRequest = await ServiceRequest.findOne({
      requestId: req.params.requestId,
    });

    if (!serviceRequest) {
      return res.status(404).json({
        success: false,
        message: "Service request not found.",
      });
    }
    if (serviceRequest.customer.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to cancel this service request.",
      });
    }
    if (serviceRequest.status !== "active") {
      return res.status(400).json({
        success: false,
        message: "Only active service requests can be cancelled.",
      });
    }

    if (["completed", "cancelled"].includes(serviceRequest.progressStatus)) {
      return res.status(400).json({
        success: false,
        message: "This job can no longer be cancelled.",
      });
    }

    const changedAt = new Date();
    const cancellationReason =
      typeof req.body?.cancellationReason === "string"
        ? req.body.cancellationReason.trim()
        : "";
    if (!cancellationReason) {
      return res.status(400).json({
        success: false,
        message: "A cancellation reason is required.",
      });
    }
    if (cancellationReason.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Cancellation reason cannot exceed 500 characters.",
      });
    }

    session = await mongoose.startSession();
    let cancelledRequest;
    let providerNotifications = [];
    let quotationProviders = [];
    await session.withTransaction(async () => {
      const currentRequest = await ServiceRequest.findOne({
        _id: serviceRequest._id,
        customer: req.user._id,
        status: "active",
        progressStatus: { $nin: ["completed", "cancelled"] },
      }).session(session);
      if (!currentRequest) {
        const error = new Error(
          "This service request is no longer active and cannot be cancelled."
        );
        error.statusCode = 409;
        throw error;
      }

      let priorHistory = currentRequest.statusHistory || [];
      if (!priorHistory.length) {
        priorHistory = [
          {
            status: "requested",
            changedAt: currentRequest.createdAt || changedAt,
            changedBy: currentRequest.customer,
          },
        ];
        const firstQuotation = await Quotation.findOne({
          request: currentRequest._id,
        })
          .sort({ createdAt: 1 })
          .select("createdAt provider")
          .session(session);
        if (firstQuotation) {
          priorHistory.push({
            status: "quotation-received",
            changedAt: firstQuotation.createdAt,
            changedBy: firstQuotation.provider,
          });
        }
      }

      cancelledRequest = await writeActiveRequestWithQuotationLock({
        model: ServiceRequest,
        filter: {
          _id: serviceRequest._id,
          customer: req.user._id,
        },
        update: {
          $set: {
            status: "cancelled",
            progressStatus: "cancelled",
            cancelledBy: req.user._id,
            cancelledAt: changedAt,
            cancellationReason: cancellationReason || null,
            statusHistory: [
              ...priorHistory,
              {
                status: "cancelled",
                changedAt,
                changedBy: req.user._id,
              },
            ],
          },
        },
        session,
      });
      if (!cancelledRequest) {
        const error = new Error(
          "This service request is no longer active and cannot be cancelled."
        );
        error.statusCode = 409;
        throw error;
      }

      const submittedQuotations = await Quotation.find({
        request: cancelledRequest._id,
      })
        .select("_id provider")
        .session(session)
        .lean();
      quotationProviders = [
        ...new Set(
          submittedQuotations.map((quotation) => quotation.provider.toString())
        ),
      ];

      await Quotation.updateMany(
        { request: cancelledRequest._id, status: "pending" },
        {
          $set: {
            status: "cancelled",
            progressStatus: "cancelled",
            statusHistory: cancelledRequest.statusHistory,
          },
        },
        { session }
      );
      await Quotation.updateMany(
        { request: cancelledRequest._id, status: { $ne: "pending" } },
        {
          $set: {
            status: "closed",
            progressStatus: "cancelled",
            statusHistory: cancelledRequest.statusHistory,
          },
        },
        { session }
      );
      providerNotifications = await createProviderNotifications({
        entries: submittedQuotations.map((quotation) => ({
          providerId: quotation.provider,
          quotationId: quotation._id,
          targetPath: `/provider/quotations?requestId=${cancelledRequest._id}&quotationId=${quotation._id}`,
        })),
        type: "request-cancelled",
        title: "Request cancelled",
        message: `Customer cancelled the request '${cancelledRequest.title || cancelledRequest.category}'.`,
        requestId: cancelledRequest._id,
        session,
        emit: false,
      });
    });

    emitProviderNotifications(providerNotifications);
    emitToUsers(
      [cancelledRequest.customer, ...quotationProviders],
      "request:updated",
      {
        requestId: cancelledRequest._id.toString(),
        status: cancelledRequest.status,
      }
    );
    emitRequestToProviders(cancelledRequest.targetProvider, {
      requestId: cancelledRequest._id.toString(),
      status: cancelledRequest.status,
    });

    return res.status(200).json({
      success: true,
      message: "Service request cancelled successfully.",
      serviceRequest: cancelledRequest,
    });
  } catch (error) {
    if (!error.statusCode) {
      console.error("Cancel service request error:", error);
    }
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Failed to cancel service request.",
    });
  } finally {
    if (session) await session.endSession();
  }
};

// Get active requests for approved providers.
export const getOpenServiceRequests = async (req, res) => {
  try {
    const serviceRequests = await ServiceRequest.find({
      status: "active",
      preferredStart: { $gt: new Date() },
      ...providerRequestVisibility(req.user._id),
    })
      .populate("customer", "name")
      .sort({ urgent: -1, preferredStart: 1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: serviceRequests.length,
      serviceRequests,
    });
  } catch (error) {
    console.error("Get open service requests error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve open service requests.",
    });
  }
};
