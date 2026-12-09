export const MOCK_WAREHOUSES = [
  { id: '1', code: 'KHO-TEST-01', name: 'Kho Hàng NPP Test', type: 'SALES', distributorId: '1', status: true },
  { id: '2', code: 'KHO-KM-01', name: 'Kho Khuyến Mãi NPP Test', type: 'PROMO', distributorId: '1', status: true },
];

export const MOCK_SUPPLIERS = [
  { id: '1', code: 'NCC-MASAN', name: 'Công ty TNHH Hàng Tiêu Dùng Masan', phone: '028-3827-9999', address: 'Quận 1, TP.HCM' },
  { id: '2', code: 'NCC-UNILEVER', name: 'Công ty TNHH Unilever Việt Nam', phone: '028-5413-5686', address: 'Quận 7, TP.HCM' },
];

export const MOCK_REPLENISHMENT = {
  warehouse: { id: '1', code: 'KHO-TEST-01', name: 'Kho Hàng NPP Test', type: 'SALES' },
  products: [
    {
      id: '101',
      sku: 'SKU-NUOC-001',
      name: 'Nước mắm Nam Ngư 500ml',
      unit: 'Thùng',
      retailUnit: 'Chai',
      conversionRate: 24,
      basePrice: 360000,
      weightKg: 12,
      imageUrl: null,
      categoryName: 'Gia vị',
      onHand: 5,
      reserved: 0,
      available: 5,
    },
    {
      id: '102',
      sku: 'SKU-MI-002',
      name: 'Mì Omachi Xốt Bò Hầm',
      unit: 'Thùng',
      retailUnit: 'Gói',
      conversionRate: 30,
      basePrice: 220000,
      weightKg: 4.5,
      imageUrl: null,
      categoryName: 'Thực phẩm khô',
      onHand: 0,
      reserved: 0,
      available: 0,
    },
    {
      id: '103',
      sku: 'SKU-SUA-003',
      name: 'Sữa tươi Vinamilk 1L',
      unit: 'Thùng',
      retailUnit: 'Hộp',
      conversionRate: 12,
      basePrice: 410000,
      weightKg: 13,
      imageUrl: null,
      categoryName: 'Đồ uống',
      onHand: 65,
      reserved: 5,
      available: 60,
    },
  ],
};

export const MOCK_PROMO_RECOVERY = {
  totalRemainingCash: 500000,
  freeItemsBalance: [
    { productId: '101', sku: 'SKU-NUOC-001', productName: 'Nước mắm Nam Ngư 500ml', remainingQuantity: 2 },
  ],
};

export function makePo(overrides: Record<string, unknown> = {}) {
  const id = String(overrides.id ?? '901');
  const status = String(overrides.status ?? 'DRAFT');
  const items = (overrides.items as Array<Record<string, unknown>>) ?? [
    {
      id: '5001',
      purchaseOrderId: id,
      productId: '101',
      quantity: 20,
      quantityReceived: status === 'COMPLETED' ? 20 : status === 'PARTIALLY_RECEIVED' ? 10 : 0,
      quantityRemaining: status === 'COMPLETED' ? 0 : status === 'PARTIALLY_RECEIVED' ? 10 : 20,
      promoCompensatedQty: 2,
      chargeableQty: 18,
      unitPrice: 360000,
      lineTotal: 7200000,
      netLineTotal: 6480000,
      receivedPercentage: status === 'COMPLETED' ? 100 : status === 'PARTIALLY_RECEIVED' ? 50 : 0,
      product: {
        id: '101',
        sku: 'SKU-NUOC-001',
        name: 'Nước mắm Nam Ngư 500ml',
        unit: 'Thùng',
        retailUnit: 'Chai',
        conversionRate: 24,
        weightKg: 12,
        basePrice: 360000,
      },
    },
    {
      id: '5002',
      purchaseOrderId: id,
      productId: '102',
      quantity: 10,
      quantityReceived: status === 'COMPLETED' ? 10 : 0,
      quantityRemaining: status === 'COMPLETED' ? 0 : 10,
      promoCompensatedQty: 0,
      chargeableQty: 10,
      unitPrice: 220000,
      lineTotal: 2200000,
      netLineTotal: 2200000,
      receivedPercentage: status === 'COMPLETED' ? 100 : 0,
      product: {
        id: '102',
        sku: 'SKU-MI-002',
        name: 'Mì Omachi Xốt Bò Hầm',
        unit: 'Thùng',
        retailUnit: 'Gói',
        conversionRate: 30,
        weightKg: 4.5,
        basePrice: 220000,
      },
    },
  ];

  const totalOrderedQty = 30;
  const totalReceivedQty = status === 'COMPLETED' ? 30 : status === 'PARTIALLY_RECEIVED' ? 10 : 0;
  const receivedPercentage = status === 'COMPLETED' ? 100 : status === 'PARTIALLY_RECEIVED' ? 33 : 0;

  return {
    id,
    poCode: overrides.poCode ?? `PO-202612-00${id}`,
    distributorId: '1',
    distributor: { id: '1', code: 'NPP-TEST', name: 'NPP Miền Bắc Test' },
    warehouseId: '1',
    supplierId: '1',
    deliveryTripId: ['WAITING_RECEIVE', 'PARTIALLY_RECEIVED', 'COMPLETED'].includes(status) ? '701' : null,
    status,
    expectedDate: overrides.expectedDate ?? '2026-12-15',
    notes: overrides.notes ?? 'Giao hàng trước 10h tại kho chính',
    cancelReason: status === 'CANCELLED' ? 'NCC báo hết hàng đợt này' : null,
    closeReason: status === 'COMPLETED' && overrides.closeReason ? overrides.closeReason : null,
    rejectionReason: status === 'REJECTED' ? 'Vượt định mức nhập hàng tháng 12' : null,
    approvedById: ['WAITING_RECEIVE', 'REJECTED'].includes(status) ? '1' : null,
    approvedAt: ['WAITING_RECEIVE', 'REJECTED'].includes(status) ? '2026-12-09T09:00:00.000Z' : null,
    approvedBy: ['WAITING_RECEIVE', 'REJECTED'].includes(status)
      ? { id: '1', fullName: 'Quản Trị Hệ Thống', username: 'admin' }
      : null,
    promoCashDeducted: 500000,
    promoGoodsDeducted: 720000,
    totalPromoDeducted: 1220000,
    finalPayableAmount: 8180000,
    promoDeductions: [],
    createdById: '2',
    createdAt: '2026-12-09T08:00:00.000Z',
    updatedAt: '2026-12-09T09:00:00.000Z',
    supplier: MOCK_SUPPLIERS[0],
    warehouse: MOCK_WAREHOUSES[0],
    deliveryTrip: ['WAITING_RECEIVE', 'PARTIALLY_RECEIVED', 'COMPLETED'].includes(status)
      ? {
          id: '701',
          tripCode: 'TRIP-IN-20261209-7001',
          tripType: 'INBOUND',
          status: status === 'COMPLETED' ? 'COMPLETED' : 'SHIPPING',
          expectedDeliveryDate: '2026-12-12',
          driver: null,
        }
      : null,
    createdBy: { id: '2', fullName: 'Nguyễn Thị Kế Toán', username: 'KETOAN001' },
    items,
    statusHistory: [
      {
        id: '1',
        purchaseOrderId: id,
        fromStatus: null,
        toStatus: 'DRAFT',
        changedById: '2',
        changedAt: '2026-12-09T08:00:00.000Z',
        notes: 'Khởi tạo đơn đặt hàng mua (Nháp)',
        changedBy: { id: '2', fullName: 'Nguyễn Thị Kế Toán', username: 'KETOAN001' },
      },
    ],
    inboundTransactions:
      status === 'PARTIALLY_RECEIVED' || status === 'COMPLETED'
        ? [
            {
              id: '8001',
              transactionCode: 'TXN-IN-20261209-801001',
              direction: 'IN',
              quantity: 10,
              unitPrice: 360000,
              createdAt: '2026-12-09T10:30:00.000Z',
              warehouse: { id: '1', code: 'KHO-TEST-01', name: 'Kho Hàng NPP Test' },
              stockLot: {
                id: '301',
                productId: '101',
                lotNumber: 'LOT-NUOC-20261209',
                manufactureDate: '2026-12-01',
                expiryDate: '2027-12-01',
                locationCode: 'KHO-A1',
                status: 'GOOD',
              },
              createdBy: { id: '4', fullName: 'Trần Thủ Kho', username: 'THUKHO001' },
            },
          ]
        : [],
    metrics: {
      totalOrderedQty,
      totalReceivedQty,
      totalRemainingQty: Math.max(0, totalOrderedQty - totalReceivedQty),
      totalAmount: 9400000,
      promoCashDeducted: 500000,
      promoGoodsDeducted: 720000,
      totalPromoDeducted: 1220000,
      finalPayableAmount: 8180000,
      totalReceivedAmount: totalReceivedQty * 360000,
      totalWeightKg: 285,
      receivedPercentage,
    },
    ...overrides,
  };
}

export const MOCK_PO_LIST_ALL_STATUSES = {
  data: [
    makePo({ id: '901', poCode: 'PO-202612-DRAFT', status: 'DRAFT' }),
    makePo({ id: '902', poCode: 'PO-202612-PEND', status: 'PENDING_APPROVAL' }),
    makePo({ id: '903', poCode: 'PO-202612-WAIT', status: 'WAITING_RECEIVE', expectedDate: '2025-01-01' }),
    makePo({ id: '904', poCode: 'PO-202612-PART', status: 'PARTIALLY_RECEIVED' }),
    makePo({ id: '905', poCode: 'PO-202612-COMP', status: 'COMPLETED' }),
    makePo({ id: '906', poCode: 'PO-202612-REJ', status: 'REJECTED' }),
    makePo({ id: '907', poCode: 'PO-202612-CANC', status: 'CANCELLED' }),
  ],
  total: 7,
  page: 1,
  limit: 15,
  summary: {
    totalOrders: 7,
    DRAFT: 1,
    PENDING_APPROVAL: 1,
    WAITING_RECEIVE: 1,
    PARTIALLY_RECEIVED: 1,
    COMPLETED: 1,
    REJECTED: 1,
    CANCELLED: 1,
  },
};

export const MOCK_INBOUND_TRIPS_LIST = {
  data: [
    {
      id: '701',
      tripCode: 'TRIP-IN-20261209-7001',
      tripType: 'INBOUND',
      status: 'SHIPPING',
      expectedDeliveryDate: '2025-12-01',
      isDueForReceiving: true,
      createdAt: '2026-12-09T08:00:00.000Z',
      supplier: MOCK_SUPPLIERS[0],
      warehouse: MOCK_WAREHOUSES[0],
      driver: null,
      purchaseOrders: [{ id: '903', poCode: 'PO-202612-WAIT', status: 'WAITING_RECEIVE' }],
      metrics: {
        totalItemsCount: 2,
        totalOrderedQty: 30,
        totalReceivedQty: 0,
        remainingQty: 30,
        receivingPercentage: 0,
      },
    },
    {
      id: '702',
      tripCode: 'TRIP-IN-20261209-7002',
      tripType: 'INBOUND',
      status: 'COMPLETED',
      expectedDeliveryDate: '2026-12-08',
      isDueForReceiving: true,
      createdAt: '2026-12-05T08:00:00.000Z',
      supplier: MOCK_SUPPLIERS[1],
      warehouse: MOCK_WAREHOUSES[0],
      driver: null,
      purchaseOrders: [{ id: '905', poCode: 'PO-202612-COMP', status: 'COMPLETED' }],
      metrics: {
        totalItemsCount: 1,
        totalOrderedQty: 20,
        totalReceivedQty: 20,
        remainingQty: 0,
        receivingPercentage: 100,
      },
    },
  ],
  total: 2,
  page: 1,
  limit: 15,
};

export function makeInboundTripDetail(overrides: Record<string, unknown> = {}) {
  const status = String(overrides.status ?? 'SHIPPING');
  return {
    id: String(overrides.id ?? '701'),
    tripCode: overrides.tripCode ?? 'TRIP-IN-20261209-7001',
    tripType: 'INBOUND',
    status,
    distributorId: '1',
    expectedDeliveryDate: '2026-12-12',
    supplier: { id: '1', name: 'Công ty TNHH Hàng Tiêu Dùng Masan', code: 'NCC-MASAN' },
    warehouse: { id: '1', name: 'Kho Hàng NPP Test' },
    items: [
      {
        purchaseOrderId: '903',
        poCode: 'PO-202612-WAIT',
        poItemId: '5001',
        productId: '101',
        productName: 'Nước mắm Nam Ngư 500ml',
        productSku: 'SKU-NUOC-001',
        unit: 'Thùng',
        unitPrice: 360000,
        quantityOrdered: 20,
        quantityReceived: status === 'COMPLETED' ? 20 : 5,
        quantityRemaining: status === 'COMPLETED' ? 0 : 15,
      },
      {
        purchaseOrderId: '903',
        poCode: 'PO-202612-WAIT',
        poItemId: '5002',
        productId: '102',
        productName: 'Mì Omachi Xốt Bò Hầm',
        productSku: 'SKU-MI-002',
        unit: 'Thùng',
        unitPrice: 220000,
        quantityOrdered: 10,
        quantityReceived: status === 'COMPLETED' ? 10 : 0,
        quantityRemaining: status === 'COMPLETED' ? 0 : 10,
      },
    ],
    ...overrides,
  };
}

