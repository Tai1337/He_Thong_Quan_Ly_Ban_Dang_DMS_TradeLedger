export function serializeCustomerAccount(acc: any) {
  if (!acc) return null;
  const distributor = acc.retailer?.distributor || acc.preferredDistributor || null;

  return {
    id: acc.id.toString(),
    phone: acc.phone,
    fullName: acc.fullName,
    accountType: acc.accountType,
    storeName: acc.storeName || null,
    storeCategory: acc.storeCategory || null,
    idCardNumber: acc.idCardNumber || null,
    taxCode: acc.taxCode || null,
    contactPhone: acc.contactPhone || null,
    province: acc.province || null,
    district: acc.district || null,
    ward: acc.ward || null,
    streetAddress: acc.streetAddress || null,
    address: acc.address || null,
    latitude: acc.latitude !== null && acc.latitude !== undefined ? Number(acc.latitude) : null,
    longitude: acc.longitude !== null && acc.longitude !== undefined ? Number(acc.longitude) : null,
    storePhotoUrl: acc.storePhotoUrl || null,
    email: acc.email || null,
    preferredDistributorId: acc.preferredDistributorId ? acc.preferredDistributorId.toString() : null,
    registrationNotes: acc.registrationNotes || null,
    approvalStatus: acc.approvalStatus,
    addressVerified: Boolean(acc.addressVerified),
    coordinatesVerified: Boolean(acc.coordinatesVerified),
    approvedAt: acc.approvedAt || null,
    approvedByName: acc.approvedBy?.fullName || null,
    rejectionReason: acc.rejectionReason || null,
    status: Boolean(acc.status),
    retailerId: acc.retailerId ? acc.retailerId.toString() : null,
    retailerCode: acc.retailer?.code || null,
    retailerName: acc.retailer?.name || null,
    retailerAddress: acc.retailer?.address || null,
    retailerLatitude:
      acc.retailer?.latitude !== null && acc.retailer?.latitude !== undefined
        ? Number(acc.retailer.latitude)
        : null,
    retailerLongitude:
      acc.retailer?.longitude !== null && acc.retailer?.longitude !== undefined
        ? Number(acc.retailer.longitude)
        : null,
    distributor: distributor
      ? {
          id: distributor.id.toString(),
          code: distributor.code,
          name: distributor.name,
          region: distributor.region || null,
          phone: distributor.phone || null,
          address: distributor.address || null,
        }
      : null,
    createdAt: acc.createdAt,
    updatedAt: acc.updatedAt,
  };
}

export function computeHaversineKm(
  lat1?: number | null,
  lon1?: number | null,
  lat2?: number | null,
  lon2?: number | null,
): number | null {
  if (
    lat1 === null ||
    lat1 === undefined ||
    lon1 === null ||
    lon1 === undefined ||
    lat2 === null ||
    lat2 === undefined ||
    lon2 === null ||
    lon2 === undefined
  ) {
    return null;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}
