import fs from "node:fs";
import Image from "../models/Image.js";

export const saveImageToDb = async (file) => {
  const data = await fs.promises.readFile(file.path);

  const image = await Image.create({
    data,
    contentType: file.mimetype,
    originalName: file.originalname,
  });

  await fs.promises.unlink(file.path).catch(() => {});

  return `/api/images/${image._id}`;
};

export const deleteImageFromDb = async (imageUrl) => {
  if (!imageUrl || !imageUrl.startsWith("/api/images/")) {
    return;
  }

  const imageId = imageUrl.split("/").pop();
  await Image.findByIdAndDelete(imageId).catch(() => {});
};