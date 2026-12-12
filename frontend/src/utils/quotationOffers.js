const idOf = (value) => String(value?._id || value || "");

export const canUserRespondToQuotation = (quotation, user) => {
  const offers = quotation.offers?.length
    ? quotation.offers
    : [
        {
          proposedBy: quotation.provider,
          price: quotation.price,
        },
      ];
  const latestOffer = offers.at(-1);
  return (
    quotation.status === "pending" &&
    Boolean(latestOffer) &&
    idOf(latestOffer.proposedBy) !== idOf(user?.id || user?._id)
  );
};
