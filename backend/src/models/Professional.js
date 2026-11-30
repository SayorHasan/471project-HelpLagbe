
const mongoose = require("mongoose");

const professionalSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        serviceCategories: {
            type: [String],
            required: true
        },

        location: {
            type: String,
            required: true
        },

        skills: {
            type: [String],
            default: []
        },

        experience: {
            type: Number,
            required: true,
            min: 0
        },

        serviceCharge: {
            type: Number,
            min: 0
        },

        rating: {
            type: Number,
            default: 0,
            min: 0,
            max: 5
        },

        isAvailable: {
            type: Boolean,
            default: true
        },

        isApproved: {
            type: Boolean,
            default: false
        },

        profilePhoto: {
            type: String,
            default: ""
        },

        portfolio: {
            type: [String],
            default: []
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model(
    "Professional",
    professionalSchema
);
