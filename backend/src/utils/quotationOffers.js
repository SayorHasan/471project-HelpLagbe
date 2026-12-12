const idOf = (value) => String(value?._id || value || "");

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
