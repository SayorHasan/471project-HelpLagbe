const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
    {
        professionalId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Professional",
            required: true
        },

        customerName: {
            type: String,
            required: true,
            trim: true
        },

        rating: {
            type: Number,
            required: true,
            min: 1,
            max: 5
        },

        comment: {
            type: String,
            required: true,
            trim: true
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Review", reviewSchema);