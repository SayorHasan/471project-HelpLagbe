
import "dotenv/config";

import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";

const createAdmin = async () => {
  try {
    if (
      !process.env.ADMIN_NAME ||
      !process.env.ADMIN_EMAIL ||
      !process.env.ADMIN_PASSWORD
    ) {
      throw new Error("Admin environment variables are missing.");
    }

    if (process.env.ADMIN_PASSWORD.length < 8) {
      throw new Error("Admin password must contain at least 8 characters.");
    }

    const adminLevel = process.argv[2] ?? "super";
    if (process.argv.length > 3 || !["super","operations","support","finance"].includes(adminLevel)) {
      throw new Error("Choose super, operations, support or finance.");
    }
    await mongoose.connect(process.env.MONGODB_URI);

    const email = process.env.ADMIN_EMAIL.toLowerCase().trim();

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      if (existingUser.role === "admin") {
        console.log("An admin account with this email already exists.");
        return;
      }

      throw new Error(
        "This email already belongs to a non-admin account. Choose another email."
      );
    }

    const hashedPassword = await bcrypt.hash(
      process.env.ADMIN_PASSWORD,
      12
    );

    await User.create({
      name: process.env.ADMIN_NAME,
      email,
      password: hashedPassword,
      role: "admin",
      adminLevel,
      emailVerified: true,
      providerVerification: "not-applicable",
      isActive: true,
    });

    console.log("Admin account created successfully.");
    console.log(`Admin level: ${adminLevel}`);
    console.log(`Admin email: ${email}`);
  } catch (error) {
    console.error("Admin creation failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

createAdmin();
