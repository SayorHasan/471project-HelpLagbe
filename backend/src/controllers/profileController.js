import { opportunityRooms } from "../utils/realtimeRooms.js";
import { syncProviderOpportunities } from "../services/syncProviderOpportunities.js";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import User from "../models/User.js";
import { saveImageToDb, deleteImageFromDb } from "../utils/saveImageToDb.js";
import { isValidLocationCoordinates } from "../utils/locationCoordinates.js";
import { normalizePhone } from "../utils/identitySignals.js";

const MAX_PORTFOLIO_IMAGES = 10;

const deleteImageFile = (imageUrl) => {
  if (!imageUrl || !imageUrl.startsWith("/uploads/profile/")) {
    return;
  }

  const filePath = path.join(process.cwd(), imageUrl);

  fs.unlink(filePath, () => {});
};

const cleanTextList = (list) => {
  if (!Array.isArray(list)) {
    return [];
  }

  const cleaned = list
    .map((item) => String(item).trim())
    .filter((item) => item !== "");

  return [...new Set(cleaned)];
};

export const getMyProfile = async (req, res) => {
  return res.status(200).json({
    success: true,
    profile: req.user,
  });
};

export const updateMyProfile = async (req, res) => {
  try {
    const user = req.user;
    const body = req.body || {};
    const previousRooms = user.role === "provider" ? opportunityRooms(user) : null;

    if (body.name !== undefined) {
      if (!body.name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Name cannot be empty.",
        });
      }
      user.name = body.name.trim();
    }

    if (body.phone !== undefined) {
      user.phone = body.phone.trim();
      user.normalizedPhone = normalizePhone(user.phone);
    }

    if (body.address !== undefined) {
      user.address = body.address.trim();
    }

    if (user.role === "provider") {
      if (body.skills !== undefined) {
        user.skills = cleanTextList(body.skills);
      }

      if (body.experienceYears !== undefined) {
        user.experienceYears = Number(body.experienceYears);
      }

      if (body.serviceCategories !== undefined) {
        user.serviceCategories = cleanTextList(body.serviceCategories);
      }

      if (body.serviceAreas !== undefined) {
        user.serviceAreas = cleanTextList(body.serviceAreas);
      }

      if (body.serviceLocation !== undefined) {
        if (
          body.serviceLocation !== null &&
          !isValidLocationCoordinates(body.serviceLocation)
        ) {
          return res.status(400).json({
            success: false,
            message: "Service location must contain a valid latitude and longitude.",
          });
        }
        user.serviceLocation = body.serviceLocation;
      }

      if (body.servicePackages !== undefined) {
        const packages = body.servicePackages;
        const keys = new Set();
        if (!Array.isArray(packages) || packages.length > 30)
          return res.status(400).json({message:"Choose up to 30 packages."});
        for (const item of packages) {
          if (!item || typeof item.category !== "string" || !user.serviceCategories.includes(item.category) ||
              !["Basic","Standard","Premium"].includes(item.tier) ||
              typeof item.scope !== "string" || !item.scope.trim() || item.scope.length > 300 ||
              !Number.isInteger(item.price) || item.price < 1 || item.price > 10000000 ||
              (item.instant !== undefined && typeof item.instant !== "boolean") ||
              [ ["discountCap", 50], ["warrantyDays", 365] ].some(([key,max]) => item[key] !== undefined &&
                (!Number.isInteger(item[key]) || item[key] < 0 || item[key] > max)) ||
              !Number.isInteger(item.minutes) || item.minutes < 15 || item.minutes > 1440)
            return res.status(400).json({message:"Check the category, scope, whole taka price and duration of each package."});
          const key = JSON.stringify([item.category,item.tier]);
          if (keys.has(key)) return res.status(400).json({message:"Use each tier once per category."});
          keys.add(key);
        }
        user.servicePackages = packages.map(({category,tier,scope,price,minutes,instant=false,discountCap=0,warrantyDays=0}) =>
          ({category,tier,scope:scope.trim(),price,minutes,instant,discountCap,warrantyDays}));
      } else if (body.serviceCategories !== undefined) {
        user.servicePackages = (user.servicePackages || []).filter(p=>user.serviceCategories.includes(p.category));
      }

      if (body.serviceCharges !== undefined) {
        if (!Array.isArray(body.serviceCharges)) {
          return res.status(400).json({
            success: false,
            message: "Service charges must be a list.",
          });
        }

        for (const charge of body.serviceCharges) {
          if (!user.serviceCategories.includes(charge.category)) {
            return res.status(400).json({
              success: false,
              message: `Add "${charge.category}" to your service categories before setting its charge.`,
            });
          }
        }

        user.serviceCharges = body.serviceCharges.map((charge) => ({
          category: charge.category,
          amount: Number(charge.amount),
          unit: charge.unit,
        }));
      }
    }

    await user.save();
    if (previousRooms) await syncProviderOpportunities(user._id, previousRooms);

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      profile: user,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      const firstError = Object.values(error.errors)[0];

      return res.status(400).json({
        success: false,
        message: firstError.message,
      });
    }

    console.error("Update profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update profile.",
    });
  }
};

export const uploadProfilePhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please choose an image to upload.",
      });
    }

    const user = req.user;
    const oldImageUrl = user.profileImage;

    user.profileImage = await saveImageToDb(req.file);
    await user.save();
    if (user.role === "provider") await syncProviderOpportunities(user._id);

    deleteImageFile(oldImageUrl);
    await deleteImageFromDb(oldImageUrl);

    return res.status(200).json({
      success: true,
      message: "Profile photo updated.",
      profile: user,
    });
  } catch (error) {
    console.error("Upload profile photo error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to upload profile photo.",
    });
  }
};

export const removeProfilePhoto = async (req, res) => {
  try {
    const user = req.user;
    const oldImageUrl = user.profileImage;

    user.profileImage = "";
    await user.save();
    if (user.role === "provider") await syncProviderOpportunities(user._id);

    deleteImageFile(oldImageUrl);
    await deleteImageFromDb(oldImageUrl);

    return res.status(200).json({
      success: true,
      message: "Profile photo removed.",
      profile: user,
    });
  } catch (error) {
    console.error("Remove profile photo error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to remove profile photo.",
    });
  }
};

export const addPortfolioImage = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please choose an image to upload.",
      });
    }

    const user = req.user;

    if (user.portfolioImages.length >= MAX_PORTFOLIO_IMAGES) {
      await fs.promises.unlink(req.file.path).catch(() => {});

      return res.status(400).json({
        success: false,
        message: `You can upload up to ${MAX_PORTFOLIO_IMAGES} portfolio images.`,
      });
    }

    const imageUrl = await saveImageToDb(req.file);

    user.portfolioImages.push({
      imageUrl,
      caption: (req.body?.caption || "").trim(),
    });

    await user.save();
    await syncProviderOpportunities(user._id);

    return res.status(201).json({
      success: true,
      message: "Portfolio image added.",
      profile: user,
    });
  } catch (error) {
    if (req.file) {
      await fs.promises.unlink(req.file.path).catch(() => {});
    }

    if (error.name === "ValidationError") {
      const firstError = Object.values(error.errors)[0];

      return res.status(400).json({
        success: false,
        message: firstError.message,
      });
    }

    console.error("Add portfolio image error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to add portfolio image.",
    });
  }
};

export const deletePortfolioImage = async (req, res) => {
  try {
    const user = req.user;

    const image = user.portfolioImages.id(req.params.imageId);

    if (!image) {
      return res.status(404).json({
        success: false,
        message: "Portfolio image not found.",
      });
    }

    const imageUrl = image.imageUrl;

    image.deleteOne();
    await user.save();
    await syncProviderOpportunities(user._id);

    deleteImageFile(imageUrl);
    await deleteImageFromDb(imageUrl);

    return res.status(200).json({
      success: true,
      message: "Portfolio image removed.",
      profile: user,
    });
  } catch (error) {
    console.error("Delete portfolio image error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to remove portfolio image.",
    });
  }
};

export const getProviderPublicProfile = async (req, res) => {
  try {
    const { providerId } = req.params;

    if (!mongoose.isValidObjectId(providerId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid provider ID.",
      });
    }

    const provider = await User.findOne({
      _id: providerId,
      role: "provider",
      providerVerification: "approved",
      isActive: true,
    }).select(
      "name profileImage skills experienceYears serviceCategories serviceAreas serviceCharges servicePackages portfolioImages createdAt"
    );

    if (!provider) {
      return res.status(404).json({
        success: false,
        message: "Provider not found.",
      });
    }

    return res.status(200).json({
      success: true,
      profile: provider,
    });
  } catch (error) {
    console.error("Get provider profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load provider profile.",
    });
  }
};
