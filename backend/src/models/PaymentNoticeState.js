import mongoose from "mongoose";

// Payment alerts derive from booking timestamps. Reading one must never
// change a booking's updatedAt or affect the other participant's bell.
const schema = new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  readIds: [String],
  readThrough: Date,
  clearedThrough: Date,
});

export default mongoose.model("PaymentNoticeState", schema);
