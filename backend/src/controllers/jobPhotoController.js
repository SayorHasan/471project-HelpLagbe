import { can } from "../utils/adminAccess.js";
import path from "node:path";
import Booking from "../models/Booking.js";
import ServiceRequest from "../models/ServiceRequest.js";
import { providerRequestVisibility } from "../utils/directRequests.js";

const PHOTO_FILENAME =
  /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\.(jpg|png|webp)$/;

// Request photos: the customer who made the request, admins, the hired
// provider, and approved providers while the request is open to them.
export const canViewRequestPhoto = async (user, imageUrl) => {
  if (can(user,"cases")) {
    return Boolean(await ServiceRequest.exists({ referenceImages: imageUrl }));
  }

  if (user.role === "customer") {
    return Boolean(
      await ServiceRequest.exists({
        customer: user._id,
        referenceImages: imageUrl,
      })
    );
  }

  if (user.role !== "provider" || user.providerVerification !== "approved") {
    return false;
  }

  const hiredRequests = await Booking.distinct("request", {
    provider: user._id,
  });
  return Boolean(
    await ServiceRequest.exists({
      referenceImages: imageUrl,
      $or: [
        { _id: { $in: hiredRequests } },
        { status: "active", ...providerRequestVisibility(user._id) },
      ],
    })
  );
};

// Work evidence: only the two people on the booking, and admins.
export const canViewEvidencePhoto = async (user, imageUrl) => {
  const filter = {
    $or: [{ beforeImages: imageUrl }, { afterImages: imageUrl }],
  };
  if (user.role === "customer") filter.customer = user._id;
  else if (user.role === "provider") filter.provider = user._id;
  else if (!can(user,"cases")) return false;

  return Boolean(await Booking.exists(filter));
};

const createPhotoHandler = (folder, canView) => async (req, res) => {
  // The same answer for "missing" and "not allowed" reveals nothing about
  // other people's photos.
  const sendNotFound = () =>
    res.status(404).json({ success: false, message: "Photo not found." });

  try {
    const { filename } = req.params;
    if (
      !PHOTO_FILENAME.test(filename) ||
      !(await canView(req.user, `/uploads/${folder}/${filename}`))
    ) {
      return sendNotFound();
    }

    // "no-cache" makes the browser ask again each time, so access is rechecked.
    res.set({
      "Cache-Control": "private, no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    return res.sendFile(
      filename,
      { root: path.resolve(process.cwd(), "uploads", folder) },
      (error) => {
        if (!error || res.headersSent) return;
        if (error.code === "ENOENT") {
          sendNotFound();
          return;
        }
        console.error("Serve job photo error:", error);
        res
          .status(500)
          .json({ success: false, message: "Unable to load photo." });
      }
    );
  } catch (error) {
    console.error("Get job photo error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to load photo." });
  }
};

export const getRequestPhoto = createPhotoHandler(
  "requests",
  canViewRequestPhoto
);
export const getEvidencePhoto = createPhotoHandler(
  "evidence",
  canViewEvidencePhoto
);
