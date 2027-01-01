import { CheckCircle2, Clock3, XCircle } from "lucide-react";

export const categoryLabels = {
  service: "Service quality",
  service_quality: "Service quality",
  cancellation: "Cancellation",
  behavior: "Inappropriate behaviour",
  other: "Other",
  harassment: "Harassment",
  safety: "Safety",
  fraud: "Fraud",
  payment: "Payment",
  "no-show": "No-show",
  no_show: "No-show",
};

export const verdictLabels = {
  favor_complainant: "Resolved - Favor Complainant",
  favor_reported: "Resolved - Favor Reported User",
  mutual_settlement: "Mutual Settlement / Partial Refund",
  formal_warning: "Formal Warning Issued",
  account_suspended: "Account Suspended",
  dismissed: "Dismissed - Unfounded",
};

export const enforcementLabels = {
  formal_warning: "Formal warning",
  account_suspended: "Account suspended",
  suspension_lifted: "Suspension lifted",
};

export const priorityHours = { CRITICAL: 2, HIGH: 6, STANDARD: 24 };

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
