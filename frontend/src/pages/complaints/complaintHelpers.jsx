import { CheckCircle2, Clock3, XCircle } from "lucide-react";

export const categoryLabels = {
  service: "Service quality",
  cancellation: "Cancellation",
  behavior: "Inappropriate behaviour",
  other: "Other",
};

export const statusLabels = {
  open: "Open",
  "in-review": "In Review",
  resolved: "Resolved",
  rejected: "Rejected",
};

export const formatDate = (date) =>
  new Date(date).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

export const getStatusIcon = (status) => {
  if (status === "resolved") return <CheckCircle2 size={14} />;
  if (status === "rejected") return <XCircle size={14} />;
  return <Clock3 size={14} />;
};
