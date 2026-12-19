import mongoose from "mongoose";

// MODULE 2: one chat message (text and/or image) in a booking's workspace
const messageSchema = new mongoose.Schema(
  {
    booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, trim: true, maxlength: 2000, default: "" },
    imageUrl: { type: String, default: "" },
    readBy: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      default: [],
    },
  },
  { timestamps: true }
);

messageSchema.index({ booking: 1, createdAt: 1 });
messageSchema.index({ booking: 1, sender: 1, readBy: 1 });

const Message = mongoose.model("Message", messageSchema);

export default Message;