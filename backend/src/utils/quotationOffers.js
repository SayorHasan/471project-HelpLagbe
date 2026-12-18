const idOf = (value) => String(value?._id || value || "");

export const MAX_QUOTATION_REVISIONS = 3;

export const normalizeDeclineReason = (reason) => {
  if (typeof reason !== "string") return null;
  const trimmedReason = reason.trim();
  return trimmedReason && trimmedReason.length <= 500 ? trimmedReason : null;
};

export const isRequestOpenForRevision = (serviceRequest, now = new Date()) =>
  serviceRequest.status === "active" &&
  !["completed", "cancelled"].includes(serviceRequest.progressStatus) &&
  new Date(serviceRequest.preferredStart).getTime() > now.getTime();

export const canSubmitQuotationRevision = (
  quotation,
  serviceRequest,
  now = new Date()
) =>
  ["counter_declined", "terms_updated"].includes(quotation.status) &&
  isRequestOpenForRevision(serviceRequest, now) &&
  Number(quotation.revisionCount || 0) < MAX_QUOTATION_REVISIONS;

export const isDifferentFromDeclinedPrice = (quotation, price) =>
  quotation.declinedPrice === null ||
  quotation.declinedPrice === undefined ||
  price !== quotation.declinedPrice;

export const getQuotationOffers = (quotation) => {
  if (Array.isArray(quotation.offers) && quotation.offers.length > 0) {
    return quotation.offers;
  }

  if (!quotation.price || !quotation.provider) {
    return [];
  }

  return [
    {
      price: quotation.price,
      proposedBy: quotation.provider,
      createdAt: quotation.createdAt || new Date(),
    },
  ];
};

export const getLatestQuotationOffer = (quotation) => {
  const offers = getQuotationOffers(quotation);
  return offers[offers.length - 1] || null;
};

export const canRespondToQuotation = ({
  quotation,
  serviceRequest,
  user,
}) => {
  if (quotation.status !== "pending" || serviceRequest.status !== "active") {
    return false;
  }

  const isCustomer =
    user.role === "customer" &&
    idOf(serviceRequest.customer) === idOf(user._id);
  const isProvider =
    user.role === "provider" &&
    idOf(quotation.provider) === idOf(user._id);

  if (!isCustomer && !isProvider) {
    return false;
  }

  const latestOffer = getLatestQuotationOffer(quotation);
  return Boolean(latestOffer) && idOf(latestOffer.proposedBy) !== idOf(user._id);
};
