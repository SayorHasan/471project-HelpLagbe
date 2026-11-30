
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Professional = require("../models/Professional");
const Review = require("../models/Review");

const seedReviews = async () => {
    try {
        await connectDB();

        const professional = await Professional.findOne({
            name: "Rahim Ahmed",
            isApproved: true
        });

        if (!professional) {
            throw new Error("Professional not found");
        }

        const reviews = [
            {
                professionalId: professional._id,
                customerName: "Farhan Ahmed",
                rating: 5,
                comment: "Excellent service and timely completion."
            },
            {
                professionalId: professional._id,
                customerName: "Ayesha Rahman",
                rating: 4,
                comment: "Good service at a reasonable price."
            }
        ];

        for (const review of reviews) {
            await Review.updateOne(
                {
                    professionalId: review.professionalId,
                    customerName: review.customerName
                },
                { $setOnInsert: review },
                { upsert: true }
            );
        }

        console.log("Sample reviews seeded successfully");

    } catch (error) {
        console.error("Seeding failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

seedReviews();
