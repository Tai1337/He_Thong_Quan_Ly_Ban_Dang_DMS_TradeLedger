export const MOCK_RPT057 = {
  summary: {
    totalRevenue: 45000000,
    totalVolume: 120,
    totalOrders: 15,
    averageOrderValue: 3000000,
    uniqueProducts: 2,
    uniqueRetailers: 2,
  },
  data: [
    {
      sku: 'SKU-COLA',
      productName: 'Nước Ngọt Cola 24 Lon',
      unit: 'THÙNG',
      orderCount: 10,
      totalQuantity: 80,
      avgPrice: 350000,
      totalAmount: 28000000,
      revenueShare: 62.2,
      retailerCode: 'DL-001',
      retailerName: 'Tạp Hóa Minh Phát',
      address: '124 Hai Bà Trưng, Q1',
      phone: '0901234567',
      vnbhCode: 'NVBH001',
      vnbhName: 'Nguyễn Văn An',
      totalOrders: 10,
    },
    {
      sku: 'SKU-TEA',
      productName: 'Trà Xanh Không Độ',
      unit: 'THÙNG',
      orderCount: 5,
      totalQuantity: 40,
      avgPrice: 425000,
      totalAmount: 17000000,
      revenueShare: 37.8,
      retailerCode: 'DL-002',
      retailerName: 'Siêu Thị Mini Hòa Bình',
      address: '88 Nguyễn Trãi, Q5',
      phone: '0902345678',
      vnbhCode: 'NVBH002',
      vnbhName: 'Trần Thị Mai',
      totalOrders: 5,
    },
  ],
};

export const MOCK_RPT061 = {
  data: [
    {
      orderCode: 'SO-202612-001',
      orderDate: '05/12/2026',
      retailerCode: 'DL-001',
      retailerName: 'Tạp Hóa Minh Phát',
      vnbhName: 'Nguyễn Văn An',
      sku: 'SKU-COLA',
      productName: 'Nước Ngọt Cola 24 Lon',
      unit: 'THÙNG',
      quantity: 10,
      unitPrice: 350000,
      discountAmount: 100000,
      totalAmount: 3400000,
      isPromotion: false,
      allocatedLots: 'LOT-COLA-01',
      status: 'PAID',
    },
    {
      orderCode: 'SO-202612-001',
      orderDate: '05/12/2026',
      retailerCode: 'DL-001',
      retailerName: 'Tạp Hóa Minh Phát',
      vnbhName: 'Nguyễn Văn An',
      sku: 'SKU-TEA',
      productName: 'Trà Xanh Không Độ (KM)',
      unit: 'THÙNG',
      quantity: 1,
      unitPrice: 0,
      discountAmount: 0,
      totalAmount: 0,
      isPromotion: true,
      allocatedLots: 'LOT-TEA-01',
      status: 'PAID',
    },
  ],
};

export const MOCK_PNL = {
  fiscalYear: 2026,
  periodicity: 'Theo Quý',
  totalOrdersCount: 25,
  equation: {
    totalIncome: 120000000,
    totalExpense: 85000000,
    totalDiscounts: 4000000,
    netProfit: 35000000,
    profitMargin: 29.2,
  },
  costSummary: { actualPurchaseOrderLines: 20, fallbackCostLines: 5 },
  channelBreakdown: { 'Bán lẻ tạp hóa': 80000000, 'Web B2B': 40000000 },
  chartData: [
    { period: 'Q1', income: 30000000, expense: 20000000, netProfit: 10000000 },
    { period: 'Q2', income: 40000000, expense: 28000000, netProfit: 12000000 },
    { period: 'Q3', income: 25000000, expense: 19000000, netProfit: 6000000 },
    { period: 'Q4', income: 25000000, expense: 18000000, netProfit: 7000000 },
  ],
  tableColumns: ['Q1', 'Q2', 'Q3', 'Q4'],
  treeData: [
    {
      key: 'income',
      label: 'Doanh thu thuần (Income)',
      values: { Q1: 30000000, Q2: 40000000, Q3: 25000000, Q4: 25000000 },
      total: 120000000,
      children: [
        {
          key: 'sales',
          label: 'Doanh thu bán hàng',
          values: { Q1: 30000000, Q2: 40000000, Q3: 25000000, Q4: 25000000 },
          total: 120000000,
        },
      ],
    },
    {
      key: 'expense',
      label: 'Giá vốn & Chi phí (Expense)',
      values: { Q1: 20000000, Q2: 28000000, Q3: 19000000, Q4: 18000000 },
      total: 85000000,
      children: [
        {
          key: 'cogs',
          label: 'Giá vốn hàng bán (COGS)',
          values: { Q1: 20000000, Q2: 28000000, Q3: 19000000, Q4: 18000000 },
          total: 85000000,
        },
      ],
    },
  ],
};

export const MOCK_AR_AGING = {
  summary: {
    totalInvoices: 2,
    totalInvoiced: 15000000,
    totalCollected: 9000000,
    totalReceivable: 6000000,
    totalOverdue: 4000000,
    overdueInvoicesCount: 1,
    collectionRate: 60.0,
  },
  agingBuckets: [
    { key: 'CURRENT', label: 'Chưa đến hạn / Đã tất toán', amount: 2000000, count: 1 },
    { key: 'BUCKET_1_15', label: 'Quá hạn 1–15 ngày', amount: 0, count: 0 },
    { key: 'BUCKET_16_30', label: 'Quá hạn 16–30 ngày', amount: 4000000, count: 1 },
    { key: 'BUCKET_OVER_30', label: 'Quá hạn > 30 ngày', amount: 0, count: 0 },
  ],
  statusBreakdown: [
    { status: 'PAID', name: 'Đã thanh toán', count: 0, value: 0 },
    { status: 'PARTIALLY_PAID', name: 'Thanh toán 1 phần', count: 1, value: 2000000 },
    { status: 'OVERDUE', name: 'Quá hạn', count: 1, value: 4000000 },
  ],
  retailerSummary: [
    { retailerId: '101', retailerCode: 'DL-001', retailerName: 'Tạp Hóa Minh Phát', invoiceCount: 2, totalInvoiced: 15000000, totalPaid: 9000000, remainingDebt: 6000000, overdueDebt: 4000000, maxDaysOverdue: 20 },
  ],
  rows: [
    { id: '1', invoiceCode: 'INV-2026-001', orderCode: 'SO-2026-001', distributorName: 'NPP Test', retailerCode: 'DL-001', retailerName: 'Tạp Hóa Minh Phát', salesRepName: 'Nguyễn Văn An', invoiceDate: '2026-11-01', dueDate: '2026-11-15', totalAmount: 10000000, paidAmount: 6000000, remainingDebt: 4000000, daysOverdue: 20, agingBucket: 'BUCKET_16_30', agingLabel: 'Quá hạn 16–30 ngày', status: 'OVERDUE' },
    { id: '2', invoiceCode: 'INV-2026-002', orderCode: 'SO-2026-002', distributorName: 'NPP Test', retailerCode: 'DL-001', retailerName: 'Tạp Hóa Minh Phát', salesRepName: 'Nguyễn Văn An', invoiceDate: '2026-12-01', dueDate: '2026-12-25', totalAmount: 5000000, paidAmount: 3000000, remainingDebt: 2000000, daysOverdue: 0, agingBucket: 'CURRENT', agingLabel: 'Chưa đến hạn / Đã tất toán', status: 'PARTIALLY_PAID' },
  ],
};

export const MOCK_CASH_FLOW = {
  fiscalYear: 2026,
  summary: {
    totalCashIn: 80000000,
    totalPoOut: 45000000,
    totalPromoSavings: 3000000,
    totalExpenseOut: 12000000,
    netCashFlow: 23000000,
    paymentsCount: 18,
    expensesCount: 2,
  },
  monthlySeries: [
    { period: 'T1', cashIn: 20000000, poOut: 10000000, expenseOut: 5000000, totalOut: 15000000, netCashFlow: 5000000, cumulativeCashFlow: 5000000 },
    { period: 'T2', cashIn: 60000000, poOut: 35000000, expenseOut: 7000000, totalOut: 42000000, netCashFlow: 18000000, cumulativeCashFlow: 23000000 },
  ],
  paymentMethodBreakdown: [{ method: 'CASH', name: 'Tiền mặt (COD)', value: 50000000 }, { method: 'VIETQR', name: 'Chuyển khoản VietQR', value: 30000000 }],
  expenseCategoryBreakdown: [{ category: 'RENT', name: 'Thuê kho & Mặt bằng', value: 8000000 }, { category: 'LOGISTICS', name: 'Vận chuyển & Xăng dầu', value: 4000000 }],
  expenses: [
    { id: '901', expenseCode: 'CP-20261201-0001', distributorName: 'NPP Test', category: 'RENT', categoryLabel: 'Thuê kho & Mặt bằng', amount: 8000000, expenseDate: '2026-12-01', description: 'Tiền thuê kho tháng 12', createdBy: 'Trần Minh Kế Toán' },
    { id: '902', expenseCode: 'CP-20261202-0002', distributorName: 'NPP Test', category: 'LOGISTICS', categoryLabel: 'Vận chuyển & Xăng dầu', amount: 4000000, expenseDate: '2026-12-02', description: 'Xăng dầu đội xe', createdBy: 'Trần Minh Kế Toán' },
  ],
};

export const MOCK_PURCHASE_PROMO = {
  summary: {
    totalPoCount: 2,
    pendingApprovalCount: 1,
    rejectedCount: 0,
    grossPoAmount: 50000000,
    promoCashDeducted: 2000000,
    promoGoodsDeducted: 1500000,
    totalPromoDeducted: 3500000,
    netPayableAmount: 46500000,
    savingsRate: 7.0,
    remainingClaimCash: 1000000,
    remainingClaimFreeQty: 5,
  },
  bySupplier: [{ supplierId: '1', supplierName: 'Masan Consumer', grossAmount: 50000000, promoDeducted: 3500000, netPayable: 46500000 }],
  statusBreakdown: [{ status: 'COMPLETED', count: 1, value: 30000000 }, { status: 'PENDING_APPROVAL', count: 1, value: 20000000 }],
  rows: [
    { id: '1', poCode: 'PO-202612-001', createdAt: '2026-12-01', distributorName: 'NPP Test', supplierName: 'Masan Consumer', status: 'COMPLETED', grossAmount: 30000000, promoGoodsDeducted: 1500000, promoCashDeducted: 2000000, netPayableAmount: 26500000, claimCodes: 'THKM-202611-2001' },
  ],
};

export const MOCK_DIST_PERF = {
  fiscalYear: 2026,
  summary: {
    totalDistributors: 2,
    totalNetRevenue: 200000000,
    totalGrossProfit: 65000000,
    totalNetProfit: 48000000,
    totalReceivableDebt: 12000000,
    totalPoSpend: 110000000,
  },
  rows: [
    { distributorId: '1', code: 'NPP-TEST', name: 'Nhà Phân Phối Test', region: 'Miền Nam', channel: 'GT', closedOrders: 20, totalOrders: 25, netRevenue: 120000000, cogs: 80000000, operatingExpense: 10000000, netProfit: 30000000, profitMargin: 25.0, receivableDebt: 7000000, poSpend: 65000000 },
    { distributorId: '2', code: 'G-10KF1292', name: 'NPP Miền Bắc', region: 'Miền Bắc', channel: 'GT', closedOrders: 15, totalOrders: 18, netRevenue: 80000000, cogs: 55000000, operatingExpense: 7000000, netProfit: 18000000, profitMargin: 22.5, receivableDebt: 5000000, poSpend: 45000000 },
  ],
};

