// MongoDB null matches both null and legacy records without targetProvider.
import { areasMatch } from "./areaMatching.js";

export const providerRequestVisibility = (providerId) => ({
  $or: [{ targetProvider: null }, { targetProvider: providerId }],
});

export function providerMatchesRequest(provider, { category, area }) {
  return Boolean(provider?.role === "provider" &&
    provider.isActive === true &&
    provider.providerVerification === "approved" &&
    provider.serviceCategories?.includes(category?.trim()) &&
    areasMatch(area, provider.serviceAreas));
}

export function canProviderAccessRequest(request, providerId) {
  return Boolean(request && (!request.targetProvider ||
    String(request.targetProvider) === String(providerId)));
}
