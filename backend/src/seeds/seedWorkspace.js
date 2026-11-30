
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Professional = require("../models/Professional");
const Booking = require("../models/Booking");

const seedWorkspace = async () => {
    try {
        await connectDB();

        const professional = await Professional.findOne({
            name: "Rahim Ahmed",
            isApproved: true
        });

        if (!professional) {
            throw new Error("Professional not found");
        }

        const customerId = new mongoose.Types.ObjectId(
            "507f1f77bcf86cd799439011"
        );

        for (const status of ["Confirmed", "Pending"]) {
            const booking = await Booking.findOneAndUpdate(
                {
                    customerId,
                    professionalId: professional._id,
                    status
                },
                {
                    $setOnInsert: {
                        customerName: "Farhan Ahmed",
                        serviceCategory: "Plumbing",
                        location: "Mirpur",
                        description: "Repair bathroom water leakage",
                        scheduledDate: new Date("2026-12-05T10:00:00+06:00"),
                        agreedPrice: 800
                    }
                },
                {
                    upsert: true,
                    new: true,
                    runValidators: true
                }
            );

            console.log(`${status} Booking ID:`, booking._id.toString());
        }

        console.log("Customer ID:", customerId.toString());
        console.log("Professional ID:", professional._id.toString());

        console.log("Workspace data seeded successfully");

    } catch (error) {
        console.error("Seeding failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

seedWorkspace();
