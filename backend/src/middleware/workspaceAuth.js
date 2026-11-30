
const mongoose = require("mongoose");
const Booking = require("../models/Booking");

const workspaceAuth = async (req, res, next) => {
    try {
        const { bookingId } = req.params;
        const userId = req.headers["x-user-id"];

        if (!mongoose.isValidObjectId(bookingId)) {
            return res.status(400).json({
                message: "Invalid booking ID"
            });
        }

        if (!userId || !mongoose.isValidObjectId(userId)) {
            return res.status(401).json({
                message: "Valid user ID required"
            });
        }

        const booking = await Booking.findById(bookingId);

        if (!booking) {
            return res.status(404).json({
                message: "Booking not found"
            });
        }

        if (booking.customerId.toString() === userId) {
            req.senderRole = "customer";
        } else if (booking.professionalId.toString() === userId) {
            req.senderRole = "professional";
        } else {
            return res.status(403).json({
                message: "Access denied"
            });
        }

        if (!["Confirmed", "In Progress"].includes(booking.status)) {
            return res.status(403).json({
                message: "Workspace requires a confirmed booking"
            });
        }

        req.booking = booking;
        req.senderId = userId;

        next();

    } catch (error) {
        return res.status(500).json({
            message: "Workspace access failed"
        });
    }
};

module.exports = workspaceAuth;
