const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const parsePositiveInteger = (value, fallback) => {
  if (value === undefined || value === "") return fallback;
  if (typeof value !== "string" && typeof value !== "number") return null;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

export const parsePagination = (query = {}) => {
  const requestedPage = parsePositiveInteger(query.page, DEFAULT_PAGE);
  const requestedLimit = parsePositiveInteger(query.limit, DEFAULT_LIMIT);

  if (requestedPage === null || requestedLimit === null) {
    return {
      error: "Page and limit must be positive integers.",
    };
  }

  const limit = Math.min(requestedLimit, MAX_LIMIT);
  const skip = (requestedPage - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    return {
      error: "Page number is too large.",
    };
  }

  return {
    page: requestedPage,
    limit,
    skip,
  };
};

export const paginationMetadata = (page, limit, total) => ({
  total,
  page,
  totalPages: Math.ceil(total / limit),
});
