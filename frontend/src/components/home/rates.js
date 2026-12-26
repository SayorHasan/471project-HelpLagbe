export function lowestCharge(charges, category) {
  return (charges || []).reduce((best, charge) => {
    if (category && charge.category !== category) return best;
    if (charge.amount == null || charge.amount === "" || !Number.isFinite(Number(charge.amount)) || charge.amount < 0) return best;
    return !best || Number(charge.amount) < Number(best.amount) ? charge : best;
  }, null);
}

export function formatRate(charge) {
  if (!charge) return "Quote on request";
  return `From ৳${Number(charge.amount).toLocaleString("en-BD")}${charge.unit ? " " + charge.unit : ""}`;
}
