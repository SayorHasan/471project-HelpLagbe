
const Message = require("../models/Message");

// View booking and workspace details
const getWorkspace = async (req, res) => {
    try {
        await req.booking.populate(
            "professionalId",
            "name serviceCategories location rating"
        );

        return res.status(200).json({
            message: "Workspace retrieved successfully",
            booking: req.booking
        });
    } catch (error) {
        return res.status(500).json({
            message: "Failed to retrieve workspace"
        });
    }
};

// Retrieve conversation
const getMessages = async (req, res) => {
    try {
        const messages = await Message.find({
            bookingId: req.booking._id
        }).sort({ createdAt: 1 });

        return res.status(200).json({
            message: "Messages retrieved successfully",
            count: messages.length,
            messages
        });
    } catch (error) {
        return res.status(500).json({
            message: "Failed to retrieve messages"
        });
    }
};

// Send text message
const sendMessage = async (req, res) => {
    try {
        const { content } = req.body || {};

        if (typeof content !== "string" || !content.trim()) {
            return res.status(400).json({
                message: "Message content is required"
            });
        }

        const message = await Message.create({
            bookingId: req.booking._id,
            senderId: req.senderId,
            senderRole: req.senderRole,
            messageType: "text",
            content: content.trim()
        });

        return res.status(201).json({
            message: "Message sent successfully",
            data: message
        });
    } catch (error) {
        return res.status(500).json({
            message: "Failed to send message"
        });
    }
};

// Share image
const shareImage = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                message: "Image is required"
            });
        }

        const message = await Message.create({
            bookingId: req.booking._id,
            senderId: req.senderId,
            senderRole: req.senderRole,
            messageType: "image",
            content: req.file.filename
        });

        return res.status(201).json({
            message: "Image shared successfully",
            data: message
        });
    } catch (error) {
        return res.status(500).json({
            message: "Failed to share image"
        });
    }
};

module.exports = {
    getWorkspace,
    getMessages,
    sendMessage,
    shareImage
};
