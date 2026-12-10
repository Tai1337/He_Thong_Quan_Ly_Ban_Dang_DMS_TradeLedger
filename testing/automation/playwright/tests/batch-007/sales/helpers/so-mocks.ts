export const MOCK_WAREHOUSES = [
  { id: '1', code: 'KHO-TEST-01', name: 'Kho Hàng NPP Test', type: 'SALES', distributorId: '1' },
  { id: '2', code: 'KHO-KM-01', name: 'Kho Khuyến Mãi', type: 'PROMO', distributorId: '1' },
];

export const MOCK_SALES_REPS = [
  { id: '5', username: 'NVBH001', fullName: 'Lê Văn Bán Hàng', phone: '0901234567' },
];

export const MOCK_RETAILERS = [
  { id: '10', code: 'DL-001', name: 'Tạp hóa Minh Tâm', phone: '0912345678', address: '123 Lê Lợi, Q.1, TP.HCM' },
  { id: '11', code: 'DL-002', name: 'Siêu thị Mini Hạnh Phúc', phone: '0987654321', address: '45 Nguyễn Huệ, Q.1, TP.HCM' },
];

export const MOCK_PRODUCTS = [
  { id: '101', sku: 'SKU-NUOC-001', name: 'Nước mắm Nam Ngư 500ml', unit: 'Thùng', basePrice: 360000, price: 360000 },
  { id: '102', sku: 'SKU-MI-002', name: 'Mì Omachi Xốt Bò Hầm', unit: 'Thùng', basePrice: 220000, price: 220000 },
  { id: '103', sku: 'SKU-SUA-003', name: 'Sữa tươi Vinamilk 1L', unit: 'Thùng', basePrice: 410000, price: 410000 },
];

export const MOCK_TRIPS = [
  { id: '801', tripCode: 'TRIP-OUT-20261209-01', status: 'WAITING_CONFIRM', driverName: 'Nguyễn Văn Tài Xế' },
];

export const MOCK_PROMO_EVAL = {
  subtotal: 3600000,
  itemDiscounts: [{ productId: '101', promotionId: '201', discountAmount: 180000 }],
  totalItemDiscountAmount: 180000,
  freeItems: [
    {
      productId: '102',
      productSku: 'SKU-MI-002',
      productName: 'Mì Omachi Xốt Bò Hầm',
      unit: 'Thùng',
      quantity: 1,
      appliedPromotionId: '202',
      promotionName: 'Mua 10 thùng tặng 1 thùng Mì',
    },
  ],
  invoiceDiscount: { promotionId: '203', discountPercent: 5, discountAmount: 171000 },
  appliedPromotions: [
    { id: '201', name: 'Giảm 5% Nước mắm', description: 'Chiết khấu trực tiếp 5% SKU-NUOC-001' },
    { id: '202', name: 'Mua 10 tặng 1', description: 'Tặng 1 thùng Mì Omachi FOC' },
  ],
  upsellHints: ['Mua thêm 2 thùng nữa để đạt chiết khấu bậc 2 (8%)'],
  totalDiscountAmount: 351000,
  finalAmount: 3249000,
};

export const MOCK_SO_LIST = {
  data: [
    {
      id: '901',
      orderCode: 'SO-202612-001',
      retailerCode: 'DL-001',
      retailerName: 'Tạp hóa Minh Tâm',
      phone: '0912345678',
      address: '123 Lê Lợi, Q.1',
      expectedDate: '2026-12-10',
      createdAt: '2026-12-09T08:00:00.000Z',
      vnbhName: 'Lê Văn Bán Hàng',
      vnbhCode: 'NVBH001',
      truckCode: 'Chưa gán',
      driverName: null,
      status: 'PENDING',
      isShortage: false,
      itemCount: 2,
      totalAmount: 3600000,
      discount: 180000,
      hasPromotion: true,
      freeGiftsCount: 1,
    },
    {
      id: '902',
      orderCode: 'R-202612-002',
      retailerCode: 'DL-002',
      retailerName: 'Siêu thị Mini Hạnh Phúc',
      phone: '0987654321',
      address: '45 Nguyễn Huệ, Q.1',
      expectedDate: '2026-12-10',
      createdAt: '2026-12-09T08:30:00.000Z',
      vnbhName: 'Lê Văn Bán Hàng',
      vnbhCode: 'NVBH001',
      truckCode: 'Chưa gán',
      driverName: null,
      status: 'PENDING',
      isShortage: true,
      itemCount: 1,
      totalAmount: 2200000,
      discount: 0,
      hasPromotion: false,
      freeGiftsCount: 0,
    },
    {
      id: '903',
      orderCode: 'SO-202612-003',
      retailerCode: 'DL-001',
      retailerName: 'Tạp hóa Minh Tâm',
      phone: '0912345678',
      address: '123 Lê Lợi, Q.1',
      expectedDate: '2026-12-10',
      createdAt: '2026-12-09T09:00:00.000Z',
      vnbhName: 'Lê Văn Bán Hàng',
      vnbhCode: 'NVBH001',
      truckCode: 'Chưa gán',
      driverName: null,
      status: 'ALLOCATED',
      isShortage: false,
      itemCount: 1,
      totalAmount: 4100000,
      discount: 0,
      hasPromotion: false,
      freeGiftsCount: 0,
    },
  ],
  kpis: {
    totalOrders: 3,
    totalAmount: 9900000,
    totalDiscount: 180000,
    totalOrderValue: 9720000,
    totalTons: '0.3500',
    totalCbm: '1.2500',
    unclosedOrdersCount: 1,
    unclosedOrdersAmount: 4100000,
  },
  pagination: { page: 1, limit: 10, total: 3 },
};

export const MOCK_RPT005 = {
  data: [
    {
      itemId: '7001',
      orderId: '902',
      orderCode: 'R-202612-002',
      orderDate: '09/12/2026',
      retailerCode: 'DL-002',
      retailerName: 'Siêu thị Mini Hạnh Phúc',
      sku: 'SKU-MI-002',
      productName: 'Mì Omachi Xốt Bò Hầm',
      unit: 'Thùng',
      orderQty: 15,
      availableQty: 5,
      shortageQty: 10,
      isShortage: true,
      status: 'PENDING',
    },
  ],
};

export function makeSoDetail(overrides: Record<string, unknown> = {}) {
  const id = String(overrides.id ?? '901');
  const status = String(overrides.status ?? 'PENDING');
  const isShortage = Boolean(overrides.isShortage ?? false);
  return {
    id,
    orderCode: overrides.orderCode ?? `SO-202612-00${id}`,
    distributorId: '1',
    status,
    orderType: 'LATER',
    expectedDate: '2026-12-10',
    createdAt: '2026-12-09T08:00:00.000Z',
    retailerId: '10',
    retailerCode: 'DL-001',
    retailerName: 'Tạp hóa Minh Tâm',
    retailerPhone: '0912345678',
    retailerAddress: '123 Lê Lợi, Q.1, TP.HCM',
    warehouseId: '1',
    warehouseName: 'Kho Hàng NPP Test',
    vnbhName: 'Lê Văn Bán Hàng',
    vnbhCode: 'NVBH001',
    notes: 'Giao trước 11h trưa',
    totalAmount: 3600000,
    totalDiscountAmount: 180000,
    finalAmount: 3420000,
    deliveryTripId: overrides.deliveryTripId ?? null,
    deliveryTrip: overrides.deliveryTrip ?? null,
    invoice: status === 'INVOICED' || status === 'PAID'
      ? { id: '301', invoiceCode: 'HD-202612-001', totalAmount: 3420000, paidAmount: status === 'PAID' ? 3420000 : 0, status: status === 'PAID' ? 'PAID' : 'UNPAID' }
      : null,
    items: (overrides.items as Array<Record<string, unknown>>) ?? [
      {
        id: '6001',
        productId: '101',
        productSku: 'SKU-NUOC-001',
        productName: 'Nước mắm Nam Ngư 500ml',
        unit: 'Thùng',
        quantity: 10,
        unitPrice: 360000,
        totalAmount: 3600000,
        discountAmount: 180000,
        isPromotion: false,
        promotionName: '',
        isShortage,
        availableStock: isShortage ? 4 : 50,
        allocations: status === 'ALLOCATED' || status === 'SHIPPED'
          ? [{ id: '1', lotNumber: 'LOT-NM-01', expiryDate: '2027-12-01', quantity: 10 }]
          : [],
      },
    ],
    statusHistory: [
      {
        id: '1',
        fromStatus: null,
        toStatus: 'PENDING',
        changedAt: '2026-12-09T08:00:00.000Z',
        changedByName: 'Lê Văn Bán Hàng',
        notes: 'Khởi tạo đơn bán hàng mới',
      },
    ],
    ...overrides,
  };
}

