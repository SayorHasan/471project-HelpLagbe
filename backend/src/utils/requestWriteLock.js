export const writeActiveRequestWithQuotationLock = ({
  model,
  filter,
  update,
  session,
}) =>
  model.findOneAndUpdate(
    { ...filter, status: "active" },
    {
      ...update,
      $inc: {
        ...(update.$inc || {}),
        quotationRevisionVersion: 1,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
      session,
    }
  );
