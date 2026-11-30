
const express = require("express");
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");

const workspaceAuth = require("../middleware/workspaceAuth");

const {
    getWorkspace,
    getMessages,
    sendMessage,
    shareImage
} = require("../controllers/workspaceController");

const router = express.Router();

const storage = multer.diskStorage({
    destination: path.join(__dirname, "../../uploads"),

    filename: (req, file, cb) => {
        const extensions = {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp"
        };

        cb(null,
            crypto.randomUUID() + extensions[file.mimetype]
        );
    }
});

const upload = multer({
    storage,
    limits: {
        fileSize: 5 * 1024 * 1024
    },
    fileFilter: (req, file, cb) => {
        const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Only JPG, PNG and WEBP images are allowed"));
        }
    }
});

router.get(
    "/:bookingId",
    workspaceAuth,
    getWorkspace
);

router.get(
    "/:bookingId/messages",
    workspaceAuth,
    getMessages
);

router.post(
    "/:bookingId/messages",
    workspaceAuth,
    sendMessage
);

router.post(
    "/:bookingId/images",
    workspaceAuth,
    upload.single("image"),
    shareImage
);

router.use((error, req, res, next) => {
    return res.status(400).json({
        message: error.message
    });
});

module.exports = router;
