
const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
    {
        customerId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true
        },
        customerName: {
            type: String,
            required: true
        },
        professionalId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Professional",
            required: true
        },
        serviceCategory: {
            type: String,
            required: true
        },
        location: {
            type: String,
            required: true
        },
        description: {
            type: String,
            required: true
        },
        scheduledDate: {
            type: Date,
            required: true
        },
        agreedPrice: {
            type: Number,
            required: true,
            min: 0
        },
        status: {
            type: String,
            enum: [
                "Pending",
                "Confirmed",
                "In Progress",
                "Completed",
                "Cancelled"
            ],
            default: "Pending"
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Booking", bookingSchema);
