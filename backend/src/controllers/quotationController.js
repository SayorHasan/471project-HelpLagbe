
import ServiceRequest from "../models/ServiceRequest.js";
import Quotation from "../models/Quotation.js";

// Provider submits a quotation for an open service request
export const createQuotation = async (req, res) => {
  try {
    const { requestId } = req.params;
    const { price, estimatedDurationMinutes, proposal } = req.body;

    // Validate quotation details
    if (
      price === undefined ||
      !Number.isFinite(price) ||
      price < 1 ||
      !Number.isInteger(estimatedDurationMinutes) ||
      estimatedDurationMinutes < 15 ||
      estimatedDurationMinutes > 1440 ||
      !proposal?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid price, duration, and proposal.",
      });
    }

    // Find the requested service
    const serviceRequest = await ServiceRequest.findById(requestId);

    if (!serviceRequest) {
      return res.status(404).json({
        success: false,
        message: "Service request not found.",
      });
    }

    // Only open requests can receive quotations
    if (
      serviceRequest.status !== "active" ||
      serviceRequest.preferredStart <= new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "This service request is no longer available.",
      });
    }

    // Check whether this provider already submitted a quotation
    const existingQuotation = await Quotation.findOne({
      request: requestId,
      provider: req.user._id,
    });

    if (existingQuotation) {
      return res.status(409).json({
        success: false,
        message: "You have already submitted a quotation for this request.",
      });
    }

    // Save the quotation
    const quotation = await Quotation.create({
      request: requestId,
      provider: req.user._id,
      price,
      estimatedDurationMinutes,
      proposal: proposal.trim(),
    });

    return res.status(201).json({
      success: true,
      message: "Quotation submitted successfully.",
      quotation,
    });
  } catch (error) {
    // Handle duplicate submissions safely
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You have already submitted a quotation for this request.",
      });
    }

    console.error("Create quotation error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit quotation.",
    });
  }
};

 // Customer retrieves quotations for their own service request
export const getRequestQuotations = async (req, res) => {
  try {
    const { requestId } = req.params;

    // Verify that the request belongs to this customer
    const serviceRequest = await ServiceRequest.findOne({
      _id: requestId,
      customer: req.user._id,
    });

    if (!serviceRequest) {
      return res.status(404).json({
        success: false,
        message: "Service request not found.",
      });
    }

    // Retrieve all quotations submitted for this request
    const quotations = await Quotation.find({
      request: requestId,
      status: { $in: ["pending", "accepted", "closed"] },
    })
      .populate("provider", "name")
      .sort({ price: 1, createdAt: 1 });

    return res.status(200).json({
      success: true,
      count: quotations.length,
      quotations,
    });
  } catch (error) {
    console.error("Get request quotations error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve quotations.",
    });
  }
};
