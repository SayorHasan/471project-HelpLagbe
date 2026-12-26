
import mongoose from "mongoose";
import Availability from "../models/Availability.js";
import { syncProviderOpportunities } from "../services/syncProviderOpportunities.js";
import Booking from "../models/Booking.js";
import { isScheduleConfigured } from "../utils/scheduleSetup.js";
import {
  buildConflictMessage,
  findBookingConflicts,
} from "../utils/availabilityBookingConflicts.js";

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const isValidDate = (date) => {
  if (typeof date !== "string" || !datePattern.test(date)) {
    return false;
  }

  const parsedDate = new Date(`${date}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === date
  );
};

const isValidTime = (time) => {
  return typeof time === "string" && timePattern.test(time);
};

const isValidPeriod = (period) => {
  if (
    !period ||
    typeof period !== "object" ||
    Array.isArray(period) ||
    typeof period.startDate !== "string" ||
    typeof period.endDate !== "string" ||
    !/(?:Z|[+-]\d{2}:\d{2})$/i.test(period.startDate) ||
    !/(?:Z|[+-]\d{2}:\d{2})$/i.test(period.endDate)
  ) {
    return false;
  }

  const start = new Date(period.startDate);
  const end = new Date(period.endDate);

  return (
    !Number.isNaN(start.getTime()) &&
    !Number.isNaN(end.getTime()) &&
    start < end
  );
};

// Read-only: tells the dashboard whether the provider has saved their schedule.
// Unlike getMyAvailability it never creates a record.
export const getAvailabilityStatus = async (req, res) => {
  try {
    const availability = await Availability.findOne({ provider: req.user._id })
      .select("bookingVersion")
      .lean();

    return res.status(200).json({
      success: true,
      isConfigured: isScheduleConfigured(availability),
    });
  } catch (error) {
    console.error("Get availability status error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve availability status.",
    });
  }
};

// Get the logged-in provider's availability
export const getMyAvailability = async (req, res) => {
  try {
    let availability = await Availability.findOne({
      provider: req.user._id,
    });

    if (!availability) {
      availability = await Availability.create({
        provider: req.user._id,
      });
    }

    return res.status(200).json({
      success: true,
      availability,
    });
  } catch (error) {
    console.error("Get availability error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve availability.",
    });
  }
};

// Create or update the logged-in provider's availability
export const updateMyAvailability = async (req, res) => {
  try {
    const { workingDays, holidays, unavailablePeriods } = req.body;

    if (
      !Array.isArray(workingDays) ||
      workingDays.length !== 7
    ) {
      return res.status(400).json({
        success: false,
        message: "You must provide all seven working days.",
      });
    }

    if (
      workingDays.some(
        (day) => !day || typeof day !== "object" || Array.isArray(day)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Each working day must be a valid object.",
      });
    }

    const dayNumbers = workingDays.map((day) => day.day);

    if (
      dayNumbers.some(
        (day) => !Number.isInteger(day) || day < 0 || day > 6
      ) ||
      new Set(dayNumbers).size !== 7
    ) {
      return res.status(400).json({
        success: false,
        message: "Each weekday must appear exactly once.",
      });
    }

    for (const day of workingDays) {
      if (typeof day.isWorking !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "Each day must have a valid working status.",
        });
      }

      if (day.isWorking) {
        if (
          !isValidTime(day.startTime) ||
          !isValidTime(day.endTime) ||
          day.startTime >= day.endTime
        ) {
          return res.status(400).json({
            success: false,
            message: `Invalid working hours for weekday ${day.day}.`,
          });
        }
      }
    }

    if (!Array.isArray(holidays)) {
      return res.status(400).json({
        success: false,
        message: "Holidays must be provided as an array.",
      });
    }

    if (!holidays.every(isValidDate)) {
      return res.status(400).json({
        success: false,
        message: "Holiday dates must use YYYY-MM-DD format.",
      });
    }

    if (new Set(holidays).size !== holidays.length) {
      return res.status(400).json({
        success: false,
        message: "Duplicate holiday dates are not allowed.",
      });
    }

    if (!Array.isArray(unavailablePeriods)) {
      return res.status(400).json({
        success: false,
        message: "Unavailable periods must be provided as an array.",
      });
    }

    for (const period of unavailablePeriods) {
      if (
        !period.startDate ||
        !period.endDate ||
        !isValidPeriod(period)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid unavailable period date range.",
        });
      }

      if (
        period.title !== undefined &&
        (typeof period.title !== "string" ||
          period.title.length > 100)
      ) {
        return res.status(400).json({
          success: false,
          message: "Unavailable period title is invalid.",
        });
      }

      if (
        period.reason !== undefined &&
        (typeof period.reason !== "string" ||
          period.reason.length > 300)
      ) {
        return res.status(400).json({
          success: false,
          message: "Unavailable period reason is invalid.",
        });
      }
    }

    // A schedule change must not invalidate bookings customers already confirmed.
    const upcomingBookings = await Booking.find({
      provider: req.user._id,
      status: "confirmed",
      startTime: { $gt: new Date() },
    })
      .select("startTime endTime jobTitle jobCategory")
      .lean();
    const conflicts = findBookingConflicts({
      proposedSchedule: { workingDays, holidays, unavailablePeriods },
      bookings: upcomingBookings,
    });
    if (conflicts.length) {
      return res.status(409).json({
        success: false,
        message: buildConflictMessage(conflicts),
        conflicts,
      });
    }

    const availability = await Availability.findOneAndUpdate(
      { provider: req.user._id },
      {
        $set: {
          workingDays,
          holidays,
          unavailablePeriods,
        },
        $inc: {
          bookingVersion: 1,
        },
        $setOnInsert: {
          provider: req.user._id,
          timezone: "Asia/Dhaka",
        },
      },
      {
        returnDocument: "after",
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    await syncProviderOpportunities(req.user._id);
    return res.status(200).json({
      success: true,
      message: "Availability updated successfully.",
      availability,
    });
  } catch (error) {
    console.error("Update availability error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update availability.",
    });
  }
};
