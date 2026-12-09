import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";

const imageExtensions = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const createImageUpload = (folder, fileSize, fileCount) => {
  const uploadFolder = path.resolve(process.cwd(), "uploads", folder);
  fs.mkdirSync(uploadFolder, { recursive: true });

  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, callback) => callback(null, uploadFolder),
      filename: (_req, file, callback) => {
        callback(
          null,
          `${crypto.randomUUID()}${imageExtensions[file.mimetype]}`
        );
      },
    }),
    limits: { fileSize, files: fileCount },
    fileFilter: (_req, file, callback) => {
      if (imageExtensions[file.mimetype]) {
        callback(null, true);
      } else {
        callback(new Error("Only JPG, PNG, or WEBP images are allowed."));
      }
    },
  });
};

const profileUpload = createImageUpload("profile", 2 * 1024 * 1024, 1);
const requestUpload = createImageUpload("requests", 1024 * 1024, 5);
const evidenceUpload = createImageUpload("evidence", 5 * 1024 * 1024, 10);

const handleUpload = (upload, sizeMessage) => (req, res, next) => {
  upload(req, res, (error) => {
    if (!error) {
      next();
      return;
    }

    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? sizeMessage
        : error.code === "LIMIT_FILE_COUNT"
          ? "Too many images were selected."
          : error.code === "LIMIT_UNEXPECTED_FILE"
            ? "Unexpected image field or too many images."
            : error.message;

    return res.status(400).json({ success: false, message });
  });
};

export const uploadSingleImage = handleUpload(
  profileUpload.single("image"),
  "Image must be 2 MB or smaller."
);
export const uploadReferenceImages = handleUpload(
  requestUpload.array("referenceImages", 5),
  "Each reference image must be 1 MB or smaller."
);
export const uploadWorkEvidence = handleUpload(
  evidenceUpload.fields([
    { name: "beforeImages", maxCount: 5 },
    { name: "afterImages", maxCount: 5 },
  ]),
  "Each evidence image must be 5 MB or smaller."
);

export const removeUploadedFiles = async (files = []) => {
  await Promise.all(
    files.map(async (file) => {
      try {
        await fs.promises.unlink(file.path);
      } catch (error) {
        if (error.code !== "ENOENT") {
          console.error("Failed to remove uploaded image:", error);
        }
      }
    })
  );
};
