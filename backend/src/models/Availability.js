
import mongoose from "mongoose";

const workingDaySchema = new mongoose.Schema(
  {
    day: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
    },

    isWorking: {
      type: Boolean,
      default: false,
    },

    startTime: {
      type: String,
      default: "09:00",
    },

    endTime: {
      type: String,
      default: "17:00",
    },
  },
  { _id: false }
);

const unavailablePeriodSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      trim: true,
      default: "Unavailable",
    },

    startDate: {
      type: Date,
      required: true,
    },

    endDate: {
      type: Date,
      required: true,
    },

    reason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { _id: true }
);

const availabilitySchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
        bookingVersion: {
        type: Number,
        default: 0,
    },

    revisitSlots: [{ booking: mongoose.Schema.Types.ObjectId, startTime:Date, endTime:Date }],
    timezone: {
      type: String,
      default: "Asia/Dhaka",
    },

    online: { type: Boolean, default: true },
    radiusKm: { type: Number, default: 0, min: 0, max: 200 },
    bufferMinutes: { type: Number, default: 0, min: 0, max: 240 },
    dailyLimit: { type: Number, default: 0, min: 0, max: 50 },
    quoteTemplates: { type: [{ label: String, price: Number, estimatedDurationMinutes: Number,
      proposal: String, warrantyDays: Number }], select: false, default: [] },
    workingDays: {
      type: [workingDaySchema],
      default: [
        { day: 0, isWorking: true, startTime: "09:00", endTime: "17:00" },
        { day: 1, isWorking: true, startTime: "09:00", endTime: "17:00" },
        { day: 2, isWorking: true, startTime: "09:00", endTime: "17:00" },
        { day: 3, isWorking: true, startTime: "09:00", endTime: "17:00" },
        { day: 4, isWorking: true, startTime: "09:00", endTime: "17:00" },
        { day: 5, isWorking: false, startTime: "09:00", endTime: "17:00" },
        { day: 6, isWorking: false, startTime: "09:00", endTime: "17:00" },
      ],
    },

    holidays: {
      type: [String],
      default: [],
    },

    unavailablePeriods: {
      type: [unavailablePeriodSchema],
      default: [],
    },
  },
  { timestamps: true }
);

const Availability = mongoose.model(
  "Availability",
  availabilitySchema
);

export default Availability;
