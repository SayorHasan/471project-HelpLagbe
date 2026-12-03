
import mongoose from "mongoose";
import User from "../models/User.js";

// Get all pending provider applications
export const getPendingProviders = async (req, res) => {
  try {
    const providers = await User.find({
      role: "provider",
      providerVerification: "pending",
    })
      .select("name email phone address profileImage createdAt")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: providers.length,
      providers,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve pending providers.",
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
        new: true,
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
