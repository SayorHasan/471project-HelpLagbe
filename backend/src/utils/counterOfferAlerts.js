// Builds the in-app notification and the email for a counter-offer, so both
// always name the same sender, price and quotation link and always go to the
// OTHER participant (customer -> provider, provider -> customer).
export const buildCounterOfferAlert = ({
  senderRole,
  senderName,
  price,
  isRevision = false,
  requestId,
  quotationId,
  customerId,
  providerId,
  clientOrigin,
}) => {
  const customerSent = senderRole === "customer";
  const sender = senderName || (customerSent ? "The customer" : "The provider");
  const offerName = isRevision ? "a revised counter-offer" : "a counter-offer";
  const targetPath = customerSent
    ? `/provider/quotations?requestId=${requestId}&quotationId=${quotationId}`
    : `/customer/requests/${requestId}/quotations`;
  const message = `${sender} submitted ${offerName} of ৳${price}.`;
  const title = isRevision ? "Revised counter-offer received" : "Counter-offer received";

  return {
    recipientId: customerSent ? providerId : customerId,
    targetPath,
    title,
    message,
    email: {
      subject: `${title} on HelpLagbe`,
      heading: title,
      message,
      details: [
        { label: "From", value: sender },
        { label: "Proposed price", value: `BDT ${price}` },
      ],
      // Optional: omitted when the frontend URL is not configured.
      actionUrl: clientOrigin ? new URL(targetPath, clientOrigin).toString() : "",
    },
  };
};
