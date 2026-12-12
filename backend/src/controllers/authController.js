
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import {
  SERVICE_CATEGORIES,
  SERVICE_AREAS,
} from "../utils/serviceOptions.js";
import { removeUploadedFiles } from "../middleware/uploadMiddleware.js";

const normalizeList = (value) => {
  let items = value;

  if (typeof value === "string") {
    try {
      items = JSON.parse(value);
    } catch {
      items = value.split(",");
    }
  }

  if (!Array.isArray(items)) return [];

  return [...new Set(
    items
      .filter((item) => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean)
  )];
};

const rejectRegistration = async (res, file, status, message) => {
  if (file) await removeUploadedFiles([file]);
  return res.status(status).json({ success: false, message });
};

const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    }
  );
};

export const register = async (req, res) => {
  const uploadedFile = req.file;
  let createdUser;

  try {
    const body = req.body || {};
    const { name, email, password, role, phone } = body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 80 ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return rejectRegistration(
        res,
        uploadedFile,
        400,
        "Name, email, and password are required."
      );
    }

    if (password.length < 8 || password.length > 128) {
      return rejectRegistration(
        res,
        uploadedFile,
        400,
        "Password must be between 8 and 128 characters."
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      return rejectRegistration(
        res,
        uploadedFile,
        400,
        "Enter a valid email address."
      );
    }

    if (typeof phone === "string" && phone.trim().length > 30) {
      return rejectRegistration(
        res,
        uploadedFile,
        400,
        "Phone number must be 30 characters or fewer."
      );
    }

    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      return rejectRegistration(
        res,
        uploadedFile,
        409,
        "An account with this email already exists."
      );
    }

    const userRole = role === "provider" ? "provider" : "customer";
    const serviceCategories = normalizeList(body.serviceCategories);
    const serviceAreas = normalizeList(body.serviceAreas);
    const skills = normalizeList(body.skills);
    const experienceYears = Number(body.experienceYears);

    if (uploadedFile && userRole !== "provider") {
      return rejectRegistration(
        res,
        uploadedFile,
        400,
        "Verification documents can only be uploaded for provider accounts."
      );
    }

    if (userRole === "provider") {
      if (
        typeof phone !== "string" ||
        !phone.trim() ||
        phone.trim().length > 30
      ) {
        return rejectRegistration(
          res,
          uploadedFile,
          400,
          "A phone number is required for provider accounts."
        );
      }

      if (!serviceCategories.length || serviceCategories.some(
        (category) => !SERVICE_CATEGORIES.includes(category)
      )) {
        return rejectRegistration(
          res,
          uploadedFile,
          400,
          "Choose at least one valid service category."
        );
      }

      if (!serviceAreas.length || serviceAreas.some(
        (serviceArea) => !SERVICE_AREAS.includes(serviceArea)
      )) {
        return rejectRegistration(
          res,
          uploadedFile,
          400,
          "Choose at least one valid service area."
        );
      }

      if (
        !skills.length ||
        skills.length > 20 ||
        skills.some((skill) => skill.length > 80)
      ) {
        return rejectRegistration(
          res,
          uploadedFile,
          400,
          "Enter between 1 and 20 skills, each 80 characters or fewer."
        );
      }

      if (
        !Number.isInteger(experienceYears) ||
        experienceYears < 0 ||
        experienceYears > 60
      ) {
        return rejectRegistration(
          res,
          uploadedFile,
          400,
          "Experience must be a whole number between 0 and 60."
        );
      }

      if (!uploadedFile) {
        return res.status(400).json({
          success: false,
          message: "Upload one verification document to submit your application.",
        });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const originalName = uploadedFile
      ? String(uploadedFile.originalname).split(/[\\/]/).pop()
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .slice(0, 120) || "verification-document"
      : undefined;

    createdUser = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: userRole,
      phone: typeof phone === "string" ? phone.trim() : "",
      address: typeof body.address === "string" ? body.address.trim() : "",
      providerVerification:
        userRole === "provider" ? "pending" : "not-applicable",
      ...(userRole === "provider" && {
        skills,
        experienceYears,
        serviceCategories,
        serviceAreas,
        verificationDocument: {
          storedName: uploadedFile.filename,
          originalName,
          mimeType: uploadedFile.mimetype,
          size: uploadedFile.size,
        },
      }),
    });

    const token = generateToken(createdUser);

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      token,
      user: {
        id: createdUser._id,
        name: createdUser.name,
        email: createdUser.email,
        role: createdUser.role,
        providerVerification: createdUser.providerVerification,
      },
    });
  } catch (error) {
    console.error("Registration error:", error);

    if (uploadedFile && !createdUser) {
      await removeUploadedFiles([uploadedFile]);
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Registration failed",
    });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account has been deactivated",
      });
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        providerVerification: user.providerVerification,
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Login failed",
    });
  }
};


export const getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      phone: req.user.phone || "",
      createdAt: req.user.createdAt,
      providerVerification: req.user.providerVerification,
    },
  });
};