import ServiceRequest from "../models/ServiceRequest.js";

const requiredFieldsMessage =
  "Service category, location, preferred date and time, and job description are required.";

const isValidCoordinatePair = (coordinates) => {
  if (coordinates == null) return true;

  return (
    Number.isFinite(coordinates.lat) &&
    coordinates.lat >= -90 &&
    coordinates.lat <= 90 &&
    Number.isFinite(coordinates.lng) &&
    coordinates.lng >= -180 &&
    coordinates.lng <= 180
  );
};

const isValidReferenceImage = (image) => {
  if (typeof image !== "string" || !image.trim()) return false;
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
  "coordinates",
  "preferredStart",
  "estimatedDurationMinutes",
  "budget",
  "referenceImages",
];

const pickRequestFields = (body) =>
  Object.fromEntries(
    requestFields
      .filter((field) => Object.prototype.hasOwnProperty.call(body, field))
      .map((field) => [field, body[field]])
  );

// Create a service request (customer only).
export const createServiceRequest = async (req, res) => {
  try {
    const data = pickRequestFields(req.body || {});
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

    const serviceRequest = await ServiceRequest.create({
      customer: req.user._id,
      ...data,
      title: typeof data.title === "string" && data.title.trim()
        ? data.title.trim()
        : data.category.trim(),
      category: data.category.trim(),
      description: data.description.trim(),
      address: data.address.trim(),
      preferredStart: new Date(data.preferredStart),
      estimatedDurationMinutes: duration,
      status: "active",
    });

    return res.status(201).json({
      success: true,
      message: "Service request created successfully.",
      serviceRequest,
    });
  } catch (error) {
    console.error("Create service request error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create service request.",
    });
  }
};

// Get requests created by the logged-in customer.
export const getMyServiceRequests = async (req, res) => {
  try {
    const serviceRequests = await ServiceRequest.find({
      customer: req.user._id,
    })
      .populate("hiredQuotation")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: serviceRequests.length,
      serviceRequests,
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
      return res.status(409).json({
        success: false,
        message: "Only active service requests can be edited.",
      });
    }

    const data = pickRequestFields(req.body || {});
    const merged = { ...serviceRequest.toObject(), ...data };
    const requiredError = validateRequiredFields(merged);
    if (requiredError) {
      return res.status(400).json({ success: false, message: requiredError });
    }
    const optionalError = validateOptionalFields(data);
    if (optionalError) {
      return res.status(400).json({ success: false, message: optionalError });
    }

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
    const updatedRequest = await ServiceRequest.findOneAndUpdate(
      {
        _id: serviceRequest._id,
        customer: req.user._id,
        status: "active",
      },
      update,
      { new: true, runValidators: true }
    );
    if (!updatedRequest) {
      return res.status(409).json({
        success: false,
        message: "This service request is no longer active and cannot be edited.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Service request updated successfully.",
      serviceRequest: updatedRequest,
    });
  } catch (error) {
    console.error("Update service request error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update service request.",
    });
  }
};

// Cancel an active request owned by the logged-in customer.
export const cancelServiceRequest = async (req, res) => {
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
      return res.status(409).json({
        success: false,
        message: "Only active service requests can be cancelled.",
      });
    }

    const cancelledRequest = await ServiceRequest.findOneAndUpdate(
      {
        _id: serviceRequest._id,
        customer: req.user._id,
        status: "active",
      },
      { $set: { status: "cancelled" } },
      { new: true, runValidators: true }
    );
    if (!cancelledRequest) {
      return res.status(409).json({
        success: false,
        message: "This service request is no longer active and cannot be cancelled.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Service request cancelled successfully.",
      serviceRequest: cancelledRequest,
    });
  } catch (error) {
    console.error("Cancel service request error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to cancel service request.",
    });
  }
};

// Get active requests for approved providers.
export const getOpenServiceRequests = async (req, res) => {
  try {
    const serviceRequests = await ServiceRequest.find({
      status: "active",
      preferredStart: { $gt: new Date() },
    })
      .populate("customer", "name")
      .sort({ preferredStart: 1, createdAt: -1 });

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
