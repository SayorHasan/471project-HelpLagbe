import User from "../models/User.js";
import { sendEmailSafely } from "../services/mailtrapEmailService.js";
import { buildEmailHtml } from "./emailTemplates.js";

export const sendEmailToUsersSafely = async ({
  userIds,
  subject,
  text,
  html,
  event,
  referenceIds,
}) => {
  try {
    const users = await User.find({
      _id: { $in: userIds },
    })
      .select("email")
      .lean();

    return await sendEmailSafely({
      to: users.map((user) => user.email),
      subject,
      text,
      html,
      event,
      referenceIds,
    });
  } catch (error) {
    console.error("Email recipient lookup failed.", {
      event,
      ...referenceIds,
      error: error?.message || "Unknown error",
    });
    return false;
  }
};

export const getProviderAcceptanceEmailAlert = ({
  booking,
  bookingTime,
}) => {
  const acceptedMessage =
    `Bid accepted and booking confirmed for BDT ` +
    `${booking.agreedPrice} at ${bookingTime}.`;

  return {
    userIds: [booking.customer],
    subject: "Your bid was accepted and the job is confirmed",
    text:
      `The provider accepted your bid and the job is confirmed. ` +
      `${acceptedMessage} Open HelpLagbe to view the booking.`,
    html: buildEmailHtml({
      heading: "Your bid was accepted",
      message:
        `The provider accepted your bid and the job is confirmed. ` +
        acceptedMessage,
      details: [
        { label: "Agreed price", value: `BDT ${booking.agreedPrice}` },
        { label: "Service time", value: bookingTime },
      ],
    }),
    event: "quotation.accepted_by_provider",
    referenceIds: {
      bookingId: booking._id?.toString(),
      requestId: booking.request?.toString(),
      quotationId: booking.quotation?.toString(),
    },
  };
};

export const getProviderProgressEmailAlert = ({ booking, status }) => {
  if (!booking || !["in-progress", "completed"].includes(status)) {
    return null;
  }

  const isStarted = status === "in-progress";
  const message = isStarted
    ? "The provider has started your job."
    : "The provider has completed your job.";
  const jobName = booking.jobTitle || booking.jobCategory || "your job";
  const serviceTime = Number.isFinite(
    new Date(booking.startTime).getTime()
  )
    ? new Date(booking.startTime).toLocaleString("en-GB", {
        timeZone: "Asia/Dhaka",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";

  return {
    userIds: [booking.customer],
    subject: "Your HelpLagbe job status was updated",
    text: `${message} ${jobName}.${serviceTime ? ` Scheduled: ${serviceTime}.` : ""}`,
    html: buildEmailHtml({
      heading: "Job status updated",
      message,
      details: [
        { label: "Job", value: jobName },
        { label: "Status", value: status },
        ...(serviceTime
          ? [{ label: "Service time", value: serviceTime }]
          : []),
      ],
    }),
    event:
      status === "in-progress"
        ? "booking.progress.in_progress"
        : "booking.progress.completed",
    referenceIds: {
      bookingId: booking._id?.toString(),
      requestId: booking.request?.toString(),
      quotationId: booking.quotation?.toString(),
    },
  };
};
