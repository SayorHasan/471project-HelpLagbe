import jwt from "jsonwebtoken";

const serializeProfile = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone || "",
  role: user.role,
  createdAt: user.createdAt,
});

const isValidPhone = (phone) => {
  const digits = phone.replace(/\D/g, "");
  const compactPhone = phone.replace(/[\s()-]/g, "");
  let parenthesisDepth = 0;
  for (const character of phone) {
    if (character === "(") parenthesisDepth += 1;
    if (character === ")") parenthesisDepth -= 1;
    if (parenthesisDepth < 0) return false;
  }

  return (
    /^\+?\d+$/.test(compactPhone) &&
    parenthesisDepth === 0 &&
    digits.length >= 7 &&
    digits.length <= 15
  );
};

export const getCustomerProfile = (req, res) => {
  return res.status(200).json({
    success: true,
    user: serializeProfile(req.user),
  });
};

export const updateCustomerProfile = async (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email =
    typeof body.email === "string"
      ? body.email.trim().toLowerCase()
      : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";

  if (!name) {
    return res.status(400).json({
      success: false,
      message: "Name is required.",
    });
  }
  if (name.length > 80) {
    return res.status(400).json({
      success: false,
      message: "Name cannot exceed 80 characters.",
    });
  }
  if (
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid email address.",
    });
  }
  if (!phone || !isValidPhone(phone)) {
    return res.status(400).json({
      success: false,
      message: "Enter a phone number with 7 to 15 digits.",
    });
  }

  try {
    const updatedUser = req.user;
    updatedUser.name = name;
    updatedUser.email = email;
    updatedUser.phone = phone;
    await updatedUser.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      user: serializeProfile(updatedUser),
      token: jwt.sign(
        { id: updatedUser._id, role: updatedUser.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
      ),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: Object.values(error.errors)[0]?.message || "Invalid profile details.",
      });
    }

    console.error("Update customer profile error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update your profile.",
    });
  }
};
