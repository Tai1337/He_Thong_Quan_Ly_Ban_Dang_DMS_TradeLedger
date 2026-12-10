export const MOCK_PRODUCTS = [
  { id: '11', sku: 'SKU-COLA', name: 'Nước Ngọt Cola 24 Lon', unit: 'THÙNG', basePrice: 350000 },
  { id: '12', sku: 'SKU-TEA', name: 'Trà Xanh Không Độ', unit: 'THÙNG', basePrice: 280000 },
  { id: '13', sku: 'SKU-WATER', name: 'Nước Suối Tinh Khiết', unit: 'THÙNG', basePrice: 120000 },
];

export const MOCK_DISTRIBUTORS = [
  { id: '1', code: 'NPP-TEST', name: 'Nhà Phân Phối Test' },
  { id: '2', code: 'G-10KF1292', name: 'NPP Miền Bắc' },
];

export const MOCK_CLEARANCE = [
  { product: MOCK_PRODUCTS[0], availableQty: 500, totalOnHand: 520 },
  { product: MOCK_PRODUCTS[1], availableQty: 320, totalOnHand: 320 },
];

export const MOCK_PROMOTIONS = [
  {
    id: '101',
    name: 'Giảm 15% Nước Ngọt Cola',
    description: 'Áp dụng đơn từ 5 thùng',
    promotionType: 'PERCENTAGE',
    scope: 'ALL',
    distributorId: null,
    distributor: null,
    circularCode: 'CV-KM-202612-1001',
    circularSentAt: '2026-12-01T02:00:00.000Z',
    startDate: '2026-01-01T00:00:00.000Z',
    endDate: '2027-12-31T00:00:00.000Z',
    status: true,
    percentageDiscount: {
      discountPercent: 15,
      minQuantity: 5,
      maxQuantityPerOrder: 50,
      products: [{ productId: '11', product: MOCK_PRODUCTS[0] }],
    },
  },
  {
    id: '102',
    name: 'Combo Giải Khát Mùa Hè',
    description: 'Trọn bộ 2 thùng tiết kiệm',
    promotionType: 'COMBO',
    scope: 'DISTRIBUTOR',
    distributorId: '1',
    distributor: MOCK_DISTRIBUTORS[0],
    circularCode: 'CV-KM-202612-1002',
    circularSentAt: null,
    startDate: '2026-01-01T00:00:00.000Z',
    endDate: '2027-12-31T00:00:00.000Z',
    status: true,
    combo: {
      comboPrice: 550000,
      items: [
        { productId: '11', quantity: 1, product: MOCK_PRODUCTS[0] },
        { productId: '12', quantity: 1, product: MOCK_PRODUCTS[1] },
      ],
    },
  },
  {
    id: '103',
    name: 'Mua 10 Thùng Cola Tặng 1 Trà Xanh',
    description: 'Quà FOC 0đ',
    promotionType: 'BUY_N_GET_M',
    scope: 'ALL',
    distributorId: null,
    distributor: null,
    circularCode: 'CV-KM-202612-1003',
    circularSentAt: null,
    startDate: '2027-06-01T00:00:00.000Z',
    endDate: '2027-12-31T00:00:00.000Z',
    status: true,
    buyNGetM: {
      buyQuantity: 10,
      freeQuantity: 1,
      items: [
        { buyProductId: '11', freeProductId: '12', buyProduct: MOCK_PRODUCTS[0], freeProduct: MOCK_PRODUCTS[1] },
      ],
    },
  },
  {
    id: '104',
    name: 'Chiết Khấu Đơn Từ 5 Triệu (Hết Hạn)',
    description: 'Đã hết hạn',
    promotionType: 'INVOICE_DISCOUNT',
    scope: 'ALL',
    distributorId: null,
    distributor: null,
    circularCode: 'CV-KM-202501-1004',
    circularSentAt: '2025-01-01T00:00:00.000Z',
    startDate: '2025-01-01T00:00:00.000Z',
    endDate: '2025-02-01T00:00:00.000Z',
    status: false,
    invoiceDiscount: {
      minOrderAmount: 5000000,
      discountPercent: 5,
      discountAmount: null,
    },
  },
];

export const MOCK_CLAIM_BALANCE = {
  totalRemainingCash: 2500000,
  claimsCount: 2,
  freeItemsBalance: [
    { productId: '12', sku: 'SKU-TEA', productName: 'Trà Xanh Không Độ', unit: 'THÙNG', remainingQuantity: 8 },
  ],
  claims: [],
};

export function buildMockClaimPreview(opts: { isInWindow?: boolean; eligibleCount?: number } = {}) {
  const isInWindow = opts.isInWindow ?? true;
  const eligibleCount = opts.eligibleCount ?? 2;
  return {
    distributorId: '1',
    windowInfo: {
      claimMonth: '2026-11',
      windowStart: '2026-12-01',
      windowEnd: '2026-12-10',
      isInWindow,
      windowStatus: isInWindow ? 'OPEN' : 'EXPIRED',
      message: isInWindow
        ? 'Đang trong kỳ thu hồi hợp lệ (01/12/2026 – 10/12/2026)'
        : 'Đã qua khung ngày 01–10 chuẩn (01/12/2026 – 10/12/2026) cho tháng 11/2026.',
    },
    eligibleOrdersCount: eligibleCount,
    eligibleOrders:
      eligibleCount > 0
        ? [
            {
              salesOrderId: '501',
              orderCode: 'SO-202611-501',
              createdAt: '2026-11-15T05:00:00.000Z',
              retailerName: 'Tạp Hóa Minh Phát',
              retailerCode: 'DL-001',
              cashAmount: 500000,
              freeItems: [{ productId: '12', sku: 'SKU-TEA', productName: 'Trà Xanh', unit: 'THÙNG', quantity: 2 }],
              promotionNames: ['Giảm 15% Nước Ngọt Cola'],
            },
          ]
        : [],
    totalCashAmount: eligibleCount > 0 ? 500000 : 0,
    freeItemsSummary:
      eligibleCount > 0
        ? [{ productId: '12', sku: 'SKU-TEA', productName: 'Trà Xanh Không Độ', unit: 'THÙNG', basePrice: 280000, freeQuantity: 2 }]
        : [],
    totalFreeQty: eligibleCount > 0 ? 2 : 0,
    estimatedGoodsValue: eligibleCount > 0 ? 560000 : 0,
    unclosedPromoOrdersCount: 1,
    unclosedPromoOrders: [{ id: '599', orderCode: 'SO-202611-599', status: 'SHIPPED' }],
  };
}

export const MOCK_CLAIMS_LIST = [
  {
    id: '201',
    claimCode: 'THKM-202611-2001',
    distributorId: '1',
    distributor: MOCK_DISTRIBUTORS[0],
    claimMonth: '2026-11',
    totalOrdersCount: 3,
    totalCashAmount: 1500000,
    usedCashAmount: 0,
    remainingCashAmount: 1500000,
    status: 'PENDING_APPROVAL',
    isWindowOverride: false,
    notes: 'Thu hồi KM tháng 11',
    rejectionReason: null,
    createdAt: '2026-12-05T03:00:00.000Z',
    items: [
      { id: '1', productId: '12', sku: 'SKU-TEA', productName: 'Trà Xanh Không Độ', unit: 'THÙNG', freeQuantity: 5, usedQuantity: 0, remainingQuantity: 5 },
    ],
    orders: [{ id: '1', salesOrderId: '501', orderCode: 'SO-202611-501', cashAmount: 1500000 }],
    deductions: [],
  },
  {
    id: '202',
    claimCode: 'THKM-202610-2002',
    distributorId: '1',
    distributor: MOCK_DISTRIBUTORS[0],
    claimMonth: '2026-10',
    totalOrdersCount: 5,
    totalCashAmount: 2000000,
    usedCashAmount: 1000000,
    remainingCashAmount: 1000000,
    status: 'PARTIALLY_APPLIED',
    isWindowOverride: true,
    notes: '',
    rejectionReason: null,
    createdAt: '2026-11-12T03:00:00.000Z',
    items: [
      { id: '2', productId: '12', sku: 'SKU-TEA', productName: 'Trà Xanh Không Độ', unit: 'THÙNG', freeQuantity: 10, usedQuantity: 7, remainingQuantity: 3 },
    ],
    orders: [{ id: '2', salesOrderId: '401', orderCode: 'SO-202610-401', cashAmount: 2000000 }],
    deductions: [
      { id: '91', purchaseOrderId: '701', poCode: 'PO-202611-701', cashDeducted: 1000000, freeGoodsValueDeducted: 1960000, createdAt: '2026-11-15T04:00:00.000Z' },
    ],
  },
  {
    id: '203',
    claimCode: 'THKM-202609-2003',
    distributorId: '1',
    distributor: MOCK_DISTRIBUTORS[0],
    claimMonth: '2026-09',
    totalOrdersCount: 1,
    totalCashAmount: 400000,
    usedCashAmount: 0,
    remainingCashAmount: 400000,
    status: 'REJECTED',
    isWindowOverride: false,
    notes: '',
    rejectionReason: 'Thiếu chứng từ giao nhận gốc',
    createdAt: '2026-10-03T03:00:00.000Z',
    items: [],
    orders: [],
    deductions: [],
  },
];

