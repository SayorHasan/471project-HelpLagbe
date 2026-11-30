
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Professional = require("../models/Professional");

const professionals = [
    {
        name: "Rahim Ahmed",
        serviceCategories: ["Plumbing"],
        location: "Mirpur",
        skills: ["Pipe Repair", "Water Installation"],
        experience: 5,
        serviceCharge: 800,
        rating: 4.5,
        isAvailable: true,
        isApproved: true
    },
    {
        name: "Karim Hasan",
        serviceCategories: ["Electrical"],
        location: "Dhanmondi",
        skills: ["Wiring", "Electrical Repair"],
        experience: 8,
        serviceCharge: 1200,
        rating: 4.8,
        isAvailable: true,
        isApproved: true
    },
    {
        name: "Nusrat Jahan",
        serviceCategories: ["Tutoring"],
        location: "Uttara",
        skills: ["Mathematics", "Physics"],
        experience: 3,
        serviceCharge: 600,
        rating: 4.2,
        isAvailable: false,
        isApproved: true
    },
    {
        name: "Sakib Islam",
        serviceCategories: ["Plumbing"],
        location: "Mirpur",
        skills: ["Bathroom Repair"],
        experience: 2,
        serviceCharge: 500,
        rating: 3.8,
        isAvailable: true,
        isApproved: true
    },
    {
        name: "Tanvir Hossain",
        serviceCategories: ["Electrical"],
        location: "Mirpur",
        skills: ["Electrical Installation"],
        experience: 4,
        serviceCharge: 700,
        rating: 4.6,
        isAvailable: true,
        isApproved: false
    }
];

const seedProfessionals = async () => {
    try {
        await connectDB();

        for (const professional of professionals) {
            await Professional.updateOne(
                { name: professional.name },
                { $setOnInsert: professional },
                { upsert: true }
            );
        }

        console.log("Sample professionals seeded successfully");

    } catch (error) {
        console.error("Seeding failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

seedProfessionals();
