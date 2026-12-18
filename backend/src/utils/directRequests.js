// MongoDB null matches both null and legacy records without targetProvider.
export const providerRequestVisibility = (providerId) => ({
  $or: [{ targetProvider: null }, { targetProvider: providerId }],
});

export function providerMatchesRequest(provider, { category, area }) {
  return Boolean(provider?.role === "provider" &&
    provider.isActive === true &&
    provider.providerVerification === "approved" &&
    provider.serviceCategories?.includes(category?.trim()) &&
    provider.serviceAreas?.includes(area));
}

export function canProviderAccessRequest(request, providerId) {
  return Boolean(request && (!request.targetProvider ||
    String(request.targetProvider) === String(providerId)));
}
