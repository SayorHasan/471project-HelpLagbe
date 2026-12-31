import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";

const imageExtensions = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const verificationDocumentExtensions = {
  ...imageExtensions,
  "application/pdf": ".pdf",
};

export const getMimeTypeFromMagicBytes = (buffer) => {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    )
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (buffer.length >= 5 && buffer.toString("ascii", 0, 5) === "%PDF-") {
    return "application/pdf";
  }
  return null;
};

const getUploadedFiles = (req) => {
  if (req.file) return [req.file];
  if (Array.isArray(req.files)) return req.files;
  return Object.values(req.files || {}).flat();
};

const hasValidFileSignature = async (file, allowedExtensions) => {
  const handle = await fs.promises.open(file.path, "r");
  const header = Buffer.alloc(12);
  let bytesRead;
  try {
    ({ bytesRead } = await handle.read(header, 0, header.length, 0));
  } finally {
    await handle.close();
  }

  const detectedMimeType = getMimeTypeFromMagicBytes(
    header.subarray(0, bytesRead)
  );
  return (
    detectedMimeType === file.mimetype &&
    Object.hasOwn(allowedExtensions, detectedMimeType)
  );
};

const createImageUpload = (
  folder,
  fileSize,
  fileCount,
  extensions = imageExtensions,
  typeErrorMessage = "Only JPG, PNG, or WEBP images are allowed."
) => {
  const uploadFolder = folder.startsWith("private/")
    ? path.resolve(process.cwd(), folder)
    : path.resolve(process.cwd(), "uploads", folder);
  fs.mkdirSync(uploadFolder, { recursive: true });

  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, callback) => callback(null, uploadFolder),
      filename: (_req, file, callback) => {
        callback(null, `${crypto.randomUUID()}${extensions[file.mimetype]}`);
      },
    }),
    limits: { fileSize, files: fileCount },
    fileFilter: (_req, file, callback) => {
      if (extensions[file.mimetype]) {
        callback(null, true);
      } else {
        callback(new Error(typeErrorMessage));
      }
    },
  });
};

const profileUpload = createImageUpload("profile", 2 * 1024 * 1024, 1);
const requestUpload = createImageUpload("requests", 1024 * 1024, 5);
const evidenceUpload = createImageUpload("evidence", 5 * 1024 * 1024, 10);
const verificationUploadFolder = path.resolve(
  process.cwd(),
  "private",
  "provider-verification"
);
fs.mkdirSync(verificationUploadFolder, { recursive: true });

const verificationDocumentUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) =>
      callback(null, verificationUploadFolder),
    filename: (_req, file, callback) => {
      callback(
        null,
        `${crypto.randomUUID()}${verificationDocumentExtensions[file.mimetype]}`
      );
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (verificationDocumentExtensions[file.mimetype]) {
      callback(null, true);
    } else {
      callback(new Error("Only PDF, JPG, PNG, or WEBP documents are allowed."));
    }
  },
});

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
export const uploadProviderVerificationDocument = handleUpload(
  verificationDocumentUpload.single("verificationDocument"),
  "Verification document must be 5 MB or smaller.",
  verificationDocumentExtensions
);
export const uploadWorkspaceImage = handleUpload(
  createImageUpload("workspace", 5 * 1024 * 1024, 1).single("image"),
  "Image must be 5 MB or smaller."
);
export const uploadComplaintEvidence = handleUpload(
  createImageUpload("private/complaint-evidence", 5 * 1024 * 1024, 5, verificationDocumentExtensions,
    "Only PDF, JPG, PNG, or WEBP evidence is allowed.").array("evidence", 5),
  "Each evidence file must be 5 MB or smaller.", verificationDocumentExtensions
);

function handleUpload(upload, sizeMessage, allowedExtensions = imageExtensions) {
  return (req, res, next) => {
    upload(req, res, async (error) => {
      const files = getUploadedFiles(req);
      if (error) {
        await removeUploadedFiles(files);
        const message =
          error.code === "LIMIT_FILE_SIZE"
            ? sizeMessage
            : error.code === "LIMIT_FILE_COUNT"
              ? "Too many images were selected."
              : error.code === "LIMIT_UNEXPECTED_FILE"
                ? "Unexpected image field or too many images."
                : error.message;

        return res.status(400).json({ success: false, message });
      }

      try {
        for (const file of files) {
          if (!(await hasValidFileSignature(file, allowedExtensions))) {
            await removeUploadedFiles(files);
            return res.status(400).json({
              success: false,
              message: "Uploaded file content does not match its allowed type.",
            });
          }
        }
        return next();
      } catch (verificationError) {
        await removeUploadedFiles(files);
        console.error("Uploaded file signature validation failed:", verificationError);
        return res.status(500).json({
          success: false,
          message: "Unable to validate the uploaded file.",
        });
      }
    });
  };
}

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
