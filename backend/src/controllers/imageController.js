import mongoose from "mongoose";
import Image from "../models/Image.js";

export const getImage = async (req, res) => {
  try {
    const { imageId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(imageId)) {
      return res.status(404).json({ success: false, message: "Image not found." });
    }

    const image = await Image.findById(imageId);

    if (!image) {
      return res.status(404).json({ success: false, message: "Image not found." });
    }

    res.set("Content-Type", image.contentType);
    res.set("Cache-Control", "public, max-age=86400");
    return res.send(image.data);
  } catch (error) {
    console.error("Get image error:", error);
    return res.status(500).json({ success: false, message: "Failed to load image." });
  }
};