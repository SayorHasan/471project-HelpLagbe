const paymentTitles = {
  due: { customer: "Service completed — payment due", provider: "Service completed — awaiting customer payment" },
  "local-paid": { customer: "Local payment successful", provider: "Local payment received" },
  "card-paid": { customer: "Card payment successful", provider: "Card payment received" },
  "cash-requested": { customer: "Cash payment awaiting confirmation", provider: "Confirm the customer's cash payment" },
  "cash-confirmed": { customer: "Cash payment confirmed", provider: "Cash payment recorded" },
  "cash-rejected": { customer: "Cash not received — please choose a payment method", provider: "Cash marked as not received" },
};

const adminNotificationActions = {
  "admin-new-complaint": {
    path: "/admin/complaints",
    actionLabel: "Review complaint",
  },
  "admin-complaint-reminder": {
    path: "/admin/complaints",
    actionLabel: "Review complaint",
  },
  "complaint-message": {
    path: "/admin/complaints",
    actionLabel: "View case",
  },
  "admin-new-provider": {
    path: "/admin/providers",
    actionLabel: "Review provider",
  },
  "admin-suspension-appeal": {
    path: "/admin/dashboard",
    actionLabel: "Review suspension appeal",
  },
  "admin-verification-reminder": {
    path: "/admin/providers",
    actionLabel: "Review provider",
  },
};

const isObjectId = (id) => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id);

export function getNotificationAction(event, payload, role) {
  if (role === "admin" && event === "notification:new") {
    const action = adminNotificationActions[payload?.type];
    if (!action) return null;
    return {
      title: payload.title,
      ...action,
      ...(payload.targetPath ? { path: payload.targetPath } : {}),
      popup: true,
    };
  }
  if (!["customer", "provider"].includes(role)) return null;
  if (event === "notification:new" && ["complaint-opened", "complaint-message", "complaint-updated"].includes(payload?.type) && payload.targetPath?.startsWith(`/${role}/complaints`)) {
    return { title: payload.title, path: payload.targetPath, actionLabel: "View case", popup: true };
  }
  const paymentTitle = Object.hasOwn(paymentTitles, payload?.paymentAction)
    ? paymentTitles[payload.paymentAction][role] : null;
  if (event === "booking:updated" && paymentTitle && isObjectId(payload.bookingId)) {
    const actionLabel = payload.paymentAction === "due" && role === "customer"
      ? "Pay now" : payload.paymentAction === "cash-requested" && role === "provider"
        ? "Confirm payment" : "View payment";
    return {
      title: paymentTitle,
      path: `/${role}/bookings/${payload.bookingId}/payment`,
      actionLabel,
      popup: !(role === "customer" && payload.paymentAction === "due"),
    };
  }
  if (event === "request:updated" && role === "provider" && payload?.directRequest && isObjectId(payload.requestId)) {
    return {
      title: "A customer sent you a direct service request",
      path: `/provider/requests?request=${payload.requestId}`,
      actionLabel: "View request",
      popup: true,
    };
  }
  return null;
}
