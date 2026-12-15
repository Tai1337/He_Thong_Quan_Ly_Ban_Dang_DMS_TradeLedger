export const AUTH_TEST_DATA = {
  invalidPassword: 'wrong_password_qa_999',
  nonExistentUser: 'notfound_qa_user@example.com',
  sampleSecretText: 'secret123',
  invalidPasswordErrorText: 'Tài khoản hoặc mật khẩu không chính xác',
  protectedRoutes: ['/', '/sales/sales-orders', '/admin/users'],
};

export const SALES_ORDER_DATA = {
  searchKeywordExisting: 'SO-202611',
  searchKeywordNonExistent: 'SO-KHONG-TON-TAI-999',
  nppTestValue: '1',
  nppAllValue: 'ALL',
  emptyProductError: 'Vui lòng chọn ít nhất 1 sản phẩm và nhập số lượng hợp lệ',
};

export const INVENTORY_DATA = {
  sampleSku: 'SKU-NUOC-002',
  sampleCountCode: 'KK-202611-9001',
};

export const DELIVERY_DATA = {
  sampleTripCode: 'TRIP-20260909-002',
  sampleDriverName: 'Đỗ Quốc Bảo',
};

export const PROMOTION_DATA = {
  emptyMessage: 'Chưa có chương trình khuyến mãi nào phù hợp',
};

export const ADMIN_DATA = {
  sampleSearchUser: 'KETOAN001',
  sampleSearchUserName: 'Trần Minh Kế Toán',
  expectedRoles: ['ADMIN', 'ACCOUNTANT', 'SALES', 'DRIVER', 'WAREHOUSE_KEEPER'],
  expectedDistributorCount: 3,
};

export const REPORT_ROUTES = [
  { id: 'P&L', path: '/reports/profit-and-loss', heading: /Lãi Lỗ/i },
  { id: 'CashFlow', path: '/reports/cash-flow', heading: /Dòng tiền/i },
  { id: 'ARAging', path: '/reports/ar-aging', heading: /Công nợ/i },
  { id: 'PurchasePromo', path: '/reports/purchase-promo', heading: /Mua hàng/i },
  { id: 'DistributorPerf', path: '/reports/distributor-performance', heading: /Hiệu suất/i },
];

export const WEB_SHOP_DATA = {
  emptyCatalogText: 'Không tìm thấy sản phẩm phù hợp',
  invalidPhone: '0999999999',
  shortPassword: '12345',
  validPhoneSample: '0912345678',
};

