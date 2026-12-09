export const MOCK_COUNTS_LIST_MULTI = {
  total: 4,
  page: 1,
  limit: 10,
  data: [
    {
      id: '901',
      countCode: 'KK000901',
      countType: 'MONTHLY',
      status: 'DRAFT',
      isBlindCount: false,
      createdAt: '2026-12-09T08:00:00.000Z',
      warehouse: { id: '1', code: 'KHO-TEST', name: 'Kho Tổng NPP 1' },
      createdBy: { id: '2', fullName: 'Kế Toán 001', username: 'KETOAN001' },
      _count: { items: 2 },
      items: [
        { id: '1', systemQuantity: 100, actualQuantity: null, variance: null, reason: null },
        { id: '2', systemQuantity: 50, actualQuantity: null, variance: null, reason: null },
      ],
      summary: { totalSkus: 2, matchedCount: 0, surplusCount: 0, deficitCount: 0, uncountedCount: 2, hasVariance: false },
    },
    {
      id: '902',
      countCode: 'KK000902',
      countType: 'BY_SKU',
      status: 'WAITING_APPROVAL',
      isBlindCount: false,
      createdAt: '2026-12-08T09:00:00.000Z',
      warehouse: { id: '1', code: 'KHO-TEST', name: 'Kho Tổng NPP 1' },
      createdBy: { id: '2', fullName: 'Kế Toán 001', username: 'KETOAN001' },
      _count: { items: 2 },
      items: [
        { id: '3', systemQuantity: 100, actualQuantity: 95, variance: -5, reason: 'Vỡ 5 thùng' },
        { id: '4', systemQuantity: 50, actualQuantity: 50, variance: 0, reason: null },
      ],
      summary: { totalSkus: 2, matchedCount: 1, surplusCount: 0, deficitCount: 1, uncountedCount: 0, hasVariance: true },
    },
    {
      id: '903',
      countCode: 'KK000903',
      countType: 'CYCLE',
      status: 'COMPLETED',
      isBlindCount: false,
      cycleZone: 'A',
      createdAt: '2026-12-07T10:00:00.000Z',
      warehouse: { id: '1', code: 'KHO-TEST', name: 'Kho Tổng NPP 1' },
      createdBy: { id: '1', fullName: 'Admin Hệ Thống', username: 'admin' },
      _count: { items: 1 },
      items: [{ id: '5', systemQuantity: 40, actualQuantity: 40, variance: 0, reason: null }],
      summary: { totalSkus: 1, matchedCount: 1, surplusCount: 0, deficitCount: 0, uncountedCount: 0, hasVariance: false },
    },
    {
      id: '904',
      countCode: 'KK000904',
      countType: 'MONTHLY',
      status: 'REJECTED',
      isBlindCount: false,
      notes: 'Kiểm kê cuối kỳ\n[Lý do: Đếm lại lô LOT-001 vì chênh lớn]',
      createdAt: '2026-12-06T11:00:00.000Z',
      warehouse: { id: '1', code: 'KHO-TEST', name: 'Kho Tổng NPP 1' },
      createdBy: { id: '2', fullName: 'Kế Toán 001', username: 'KETOAN001' },
      _count: { items: 1 },
      items: [{ id: '6', systemQuantity: 30, actualQuantity: 25, variance: -5, reason: 'Thiếu' }],
      summary: { totalSkus: 1, matchedCount: 0, surplusCount: 0, deficitCount: 1, uncountedCount: 0, hasVariance: true },
    },
  ],
};

export function makeCountDetail(overrides: Record<string, unknown> = {}) {
  return {
    id: '901',
    countCode: 'KK000901',
    countType: 'MONTHLY',
    status: 'DRAFT',
    isBlindCount: false,
    blindMasked: false,
    notes: 'Kiểm kê định kỳ tháng 12',
    createdAt: '2026-12-09T08:00:00.000Z',
    warehouse: { id: '1', code: 'KHO-TEST', name: 'Kho Tổng NPP 1' },
    createdBy: { id: '2', fullName: 'Kế Toán 001', username: 'KETOAN001' },
    items: [
      {
        id: '1001',
        lotId: '501',
        systemQuantity: 100,
        actualQuantity: null,
        variance: null,
        reason: null,
        stockLot: {
          lotNumber: 'LOT-001',
          expiryDate: '2027-06-15T00:00:00.000Z',
          product: { id: '1', sku: 'SKU-NUOC-001', name: 'Nước Suối Tinh Khiết 500ml', unit: 'Thùng' },
        },
      },
      {
        id: '1002',
        lotId: '502',
        systemQuantity: 50,
        actualQuantity: null,
        variance: null,
        reason: null,
        stockLot: {
          lotNumber: 'LOT-002',
          expiryDate: '2027-08-20T00:00:00.000Z',
          product: { id: '2', sku: 'SKU-MI-002', name: 'Mì Ăn Liền Omachi', unit: 'Thùng' },
        },
      },
    ],
    ...overrides,
  };
}

export function makeBlindCountDetail() {
  return makeCountDetail({
    id: '909',
    countCode: 'KK000909-BLIND',
    isBlindCount: true,
    blindMasked: true,
    status: 'DRAFT',
    items: [
      {
        id: '1091',
        lotId: '591',
        systemQuantity: null,
        actualQuantity: null,
        variance: null,
        reason: null,
        stockLot: {
          lotNumber: 'LOT-BLIND-01',
          expiryDate: '2027-06-15T00:00:00.000Z',
          product: { id: '1', sku: 'SKU-NUOC-001', name: 'Nước Suối Tinh Khiết 500ml', unit: 'Thùng' },
        },
      },
    ],
  });
}

