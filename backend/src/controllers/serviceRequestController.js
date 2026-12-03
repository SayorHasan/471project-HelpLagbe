
import ServiceRequest from "../models/ServiceRequest.js";

// Create a service request (customer only)
export const createServiceRequest = async (req, res) => {
  try {
    const {
      title,
      category,
      description,
      address,
      preferredStart,
      estimatedDurationMinutes,
    } = req.body;

    if (
      !title?.trim() ||
      !category?.trim() ||
      !description?.trim() ||
      !address?.trim() ||
      !preferredStart ||
      estimatedDurationMinutes === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required service request details.",
      });
    }

    const startDate = new Date(preferredStart);

    if (
      Number.isNaN(startDate.getTime()) ||
      startDate <= new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "The preferred service date must be in the future.",
      });
    }

    if (
      !Number.isInteger(estimatedDurationMinutes) ||
      estimatedDurationMinutes < 15 ||
      estimatedDurationMinutes > 1440
    ) {
      return res.status(400).json({
        success: false,
        message: "Duration must be between 15 and 1440 minutes.",
      });
    }

    const serviceRequest = await ServiceRequest.create({
      customer: req.user._id,
      title: title.trim(),
      category: category.trim(),
      description: description.trim(),
      address: address.trim(),
      preferredStart: startDate,
      estimatedDurationMinutes,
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

// Get requests created by the logged-in customer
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

// Get open requests for approved providers
export const getOpenServiceRequests = async (req, res) => {
  try {
    const serviceRequests = await ServiceRequest.find({
      status: "open",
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
