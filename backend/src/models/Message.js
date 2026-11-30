
const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
    {
        bookingId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Booking",
            required: true
        },
        senderId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true
        },
        senderRole: {
            type: String,
            enum: ["customer", "professional"],
            required: true
        },
        messageType: {
            type: String,
            enum: ["text", "image"],
            required: true
        },
        content: {
            type: String,
            required: true,
            trim: true
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Message", messageSchema);
