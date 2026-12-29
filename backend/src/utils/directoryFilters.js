import { DateTime } from "luxon";

// Search dates come from a Dhaka datetime-local input, independent of server TZ.
export function directoryFilters(query, now = new Date()) {
  const { sort = "", start = "", duration = "", maxPrice = "", packages = "", category } = query;
  if (!["", "rating", "reviews", "price"].includes(sort) ||
      !["", "true"].includes(packages) || typeof start !== "string" ||
      typeof maxPrice !== "string" || typeof duration !== "string") {
    return { error: "Invalid directory filters." };
  }
  if ((sort === "price" || maxPrice) && !category?.trim()) {
    return { error: "Select a category to compare per-job rates." };
  }
  if (maxPrice && !/^[1-9]\d{0,8}$/.test(maxPrice)) {
    return { error: "Enter a positive whole taka amount." };
  }
  if (duration && (!start || !["30","60","90","120","180","240","480"].includes(duration))) {
    return { error: "Choose a valid visit duration and start time." };
  }
  let from = now;
  if (start) {
    const date = DateTime.fromFormat(start, "yyyy-MM-dd'T'HH:mm", { zone: "Asia/Dhaka" });
    if (!date.isValid || date.toMillis() <= now.getTime() || query.availableNow === "true") {
      return { error: "Choose a future Dhaka time or use Available now." };
    }
    from = date.toJSDate();
  }
  const filter = {};
  if (packages) filter.servicePackages = { $elemMatch: category ? { category } : { price: { $gt: 0 } } };
  if (maxPrice || sort === "price") {
    const amount = { $gt: 0 };
    if (maxPrice) amount.$lte = Number(maxPrice);
    filter.serviceCharges = { $elemMatch: { category, unit: "per job", amount } };
  }
  const scores = {
    rating: pro => 1 + pro.rating.averageRating,
    reviews: pro => 1 + pro.rating.reviewCount,
    price: pro => {
      const amounts = pro.serviceCharges.filter(rate =>
        rate.category === category && rate.unit === "per job" && rate.amount > 0
      ).map(rate => rate.amount);
      return 1 / Math.min(...amounts);
    },
  };
  return {
    filter, score: scores[sort], from,
    end: new Date(from.getTime() + (start ? Number(duration || 60) : 30) * 60000),
  };
}
