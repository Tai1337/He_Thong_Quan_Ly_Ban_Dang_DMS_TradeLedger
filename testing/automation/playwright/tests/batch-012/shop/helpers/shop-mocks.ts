import type { Page } from '@playwright/test';

export const MOCK_DISTRIBUTORS = [
  { id: '1', code: 'NPP01', name: 'NPP Miền Nam 1', region: 'HCM', address: '123 Lê Duẩn, Q1', hasVietQrBank: true },
  { id: '2', code: 'NPP02', name: 'NPP Miền Bắc 2', region: 'HN', address: '45 Giải Phóng, HN', hasVietQrBank: true },
];

export const MOCK_CATEGORIES = [
  { id: '10', name: 'Nước Giải Khát', imageUrl: '', productCount: 2 },
  { id: '20', name: 'Thực Phẩm Khô', imageUrl: '', productCount: 1 },
];

export const MOCK_BANNERS = [
  {
    id: '1',
    title: 'Siêu Sale Đại Lý Tháng 12',
    subtitle: 'Chiết khấu sỉ 12% toàn ngành hàng',
    badgeText: 'HOT B2B',
    placement: 'HERO_MAIN',
    imageUrl: '',
    linkUrl: '/shop#campaigns',
  },
];

export const MOCK_PROMOTIONS = [
  {
    id: '701',
    name: 'Giảm 10% Nước Giải Khát',
    endDate: '2026-12-31T23:59:59.000Z',
    percentageDiscount: { discountPercent: 10 },
  },
  {
    id: '702',
    name: 'Mua 5 Thùng Tặng 1 Thùng',
    endDate: '2026-12-31T23:59:59.000Z',
    buyNGetM: { buyQuantity: 5, freeQuantity: 1 },
  },
];

export const MOCK_PRODUCTS = [
  {
    id: '1001',
    sku: 'SKU-PEPSI-24',
    name: 'Thùng Pepsi Lon 330ml (24 Lon)',
    categoryId: '10',
    categoryName: 'Nước Giải Khát',
    unit: 'THÙNG',
    retailUnit: 'LON',
    conversionRate: 24,
    basePrice: 240000,
    wholesalePrice: 211200,
    activePrice: 240000,
    retailUnitPrice: 10000,
    availableQty: 150,
    inStock: true,
    isSample: false,
    expiryDate: '2027-06-30',
    weightKg: 8.5,
    imageUrl: '',
    retailImageUrl: '',
  },
  {
    id: '1002',
    sku: 'SKU-AQUA-24',
    name: 'Thùng Nước Suối Aquafina 500ml',
    categoryId: '10',
    categoryName: 'Nước Giải Khát',
    unit: 'THÙNG',
    retailUnit: 'CHAI',
    conversionRate: 24,
    basePrice: 120000,
    wholesalePrice: 105600,
    activePrice: 120000,
    retailUnitPrice: 5000,
    availableQty: 0,
    inStock: false,
    isSample: false,
    expiryDate: '2027-05-01',
    weightKg: 12,
    imageUrl: '',
    retailImageUrl: '',
  },
  {
    id: '1003',
    sku: 'SKU-MI-HAOHAO',
    name: 'Thùng Mì Hảo Hảo Tôm Chua Cay (30 Gói)',
    categoryId: '20',
    categoryName: 'Thực Phẩm Khô',
    unit: 'THÙNG',
    retailUnit: 'GÓI',
    conversionRate: 30,
    basePrice: 560000,
    wholesalePrice: 492800,
    activePrice: 560000,
    retailUnitPrice: 18666,
    availableQty: 45,
    inStock: true,
    isSample: false,
    expiryDate: '2027-03-15',
    weightKg: 3.2,
    imageUrl: '',
    retailImageUrl: '',
  },
];

export function buildCustomerProfile(status: 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED', accountType: 'STORE' | 'CONSUMER' = 'STORE') {
  return {
    id: '5001',
    phone: '0912345678',
    email: 'cuahang.demo@example.com',
    fullName: 'Nguyễn Văn Chủ Tiệm',
    idCardNumber: '079090001234',
    accountType,
    approvalStatus: status,
    rejectionReason: status === 'REJECTED' ? 'Ảnh mặt tiền cửa hàng bị mờ, vui lòng chụp lại rõ bảng hiệu.' : null,
    storeName: accountType === 'STORE' ? 'Tạp Hóa Minh Quân B2B' : null,
    storeCategory: 'TAP_HOA',
    taxCode: '0312345678',
    province: 'TP. Hồ Chí Minh',
    district: 'Quận 1',
    ward: 'Phường Bến Nghé',
    streetAddress: '15 Nguyễn Huệ',
    address: '15 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    retailerCode: status === 'APPROVED' ? 'CH-B2B-501' : null,
    retailerAddress: '15 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    latitude: 10.7769,
    longitude: 106.7009,
    retailerLatitude: 10.7769,
    retailerLongitude: 106.7009,
    approvedAt: status === 'APPROVED' ? '2026-12-01T08:00:00.000Z' : null,
    distributor: status === 'APPROVED' ? { id: '1', name: 'NPP Miền Nam 1', code: 'NPP01' } : null,
  };
}

export function buildMockPaymentInfo(
  orderCode: string,
  mode: 'VIETQR_PENDING' | 'VIETQR_EXPIRED' | 'VIETQR_PAID' | 'COD',
) {
  const isPaid = mode === 'VIETQR_PAID';
  const isCod = mode === 'COD';
  const isExpired = mode === 'VIETQR_EXPIRED';
  return {
    sandboxEnabled: !isPaid && !isCod,
    order: {
      orderCode,
      status: isPaid ? 'ALLOCATED' : 'SUBMITTED',
      paymentMethod: isCod ? 'COD' : 'VIETQR',
      paymentStatus: isPaid ? 'PAID' : 'UNPAID',
      payableAmount: 422400,
      totalAmount: 422400,
      discountAmount: 20000,
      invoiceCode: isPaid ? 'INV-2026-9901' : null,
      shippingAddress: '15 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
      distributor: { id: '1', name: 'NPP Miền Nam 1' },
      items: [
        { productName: 'Thùng Pepsi Lon 330ml (24 Lon)', sku: 'SKU-PEPSI-24', quantity: 2, unitPrice: 211200, totalPrice: 422400 },
      ],
    },
    transaction: isCod
      ? null
      : {
          transactionCode: 'TXN-9901',
          providerTxnId: isPaid ? 'SEPAY-887766' : null,
          status: isPaid ? 'PAID' : isExpired ? 'EXPIRED' : 'PENDING',
          amount: 422400,
          bankCode: 'MB',
          bankName: 'MB Bank',
          bankAccountNo: '0987654321',
          bankAccountName: 'CONG TY NPP MIEN NAM 1',
          transferContent: `TL ${orderCode}`,
          qrImageUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><rect width="180" height="180" fill="%23eef6ff"/><text x="50%" y="50%" text-anchor="middle" fill="%230066da" font-size="14">MOCK VIETQR</text></svg>',
          expiredAt: isExpired
            ? new Date(Date.now() - 60_000).toISOString()
            : new Date(Date.now() + 15 * 60_000).toISOString(),
          paidAt: isPaid ? new Date().toISOString() : null,
        },
  };
}

export async function installShopMocks(
  page: Page,
  options?: {
    customer?: any;
    paymentMode?: 'VIETQR_PENDING' | 'VIETQR_EXPIRED' | 'VIETQR_PAID' | 'COD';
    hasMorePage1?: boolean;
    loginShouldFail?: boolean;
    duplicatePhoneCheck?: boolean;
    placeOrderDelayMs?: number;
    onPlaceOrder?: (body: any) => void;
    onRegister?: (body: any) => void;
    onResubmit?: (body: any) => void;
    onRegenerateQr?: (url: string) => void;
    onSandboxConfirm?: (url: string) => void;
  },
) {
  let currentPaymentMode = options?.paymentMode ?? 'VIETQR_PENDING';
  let currentCustomer = options?.customer ?? null;

  await page.route('**/api/shop/distributors**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: MOCK_DISTRIBUTORS }) });
  });

  await page.route('**/api/shop/banners**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: MOCK_BANNERS }) });
  });

  await page.route('**/api/shop/categories**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: MOCK_CATEGORIES }) });
  });

  await page.route('**/api/shop/promotions**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: MOCK_PROMOTIONS }) });
  });

  await page.route(/\/api\/shop\/products(\?.*)?$/, async (route) => {
    const url = new URL(route.request().url());
    const cat = url.searchParams.get('categoryId');
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const inStockOnly = url.searchParams.get('inStockOnly') === 'true';
    const minPrice = url.searchParams.get('minPrice') ? Number(url.searchParams.get('minPrice')) : null;
    const maxPrice = url.searchParams.get('maxPrice') ? Number(url.searchParams.get('maxPrice')) : null;
    const sortBy = url.searchParams.get('sortBy') || 'popular';
    const accountType = url.searchParams.get('accountType') || 'CONSUMER';
    const pageNum = Number(url.searchParams.get('page') || 1);

    let items = MOCK_PRODUCTS.map((p) => ({
      ...p,
      activePrice: accountType === 'STORE' ? p.wholesalePrice : p.basePrice,
    }));

    if (cat) items = items.filter((p) => p.categoryId === cat);
    if (search) items = items.filter((p) => p.name.toLowerCase().includes(search) || p.sku.toLowerCase().includes(search));
    if (inStockOnly) items = items.filter((p) => p.inStock);
    if (minPrice !== null) items = items.filter((p) => p.activePrice >= minPrice);
    if (maxPrice !== null) items = items.filter((p) => p.activePrice <= maxPrice);
    if (sortBy === 'price_asc') items.sort((a, b) => a.activePrice - b.activePrice);
    if (sortBy === 'price_desc') items.sort((a, b) => b.activePrice - a.activePrice);
    if (sortBy === 'name_asc') items.sort((a, b) => a.name.localeCompare(b.name));

    if (options?.hasMorePage1 && pageNum === 2) {
      items = [
        {
          ...MOCK_PRODUCTS[0],
          id: '1004',
          sku: 'SKU-7UP-24',
          name: 'Thùng 7Up Lon 330ml (Trang 2)',
        },
      ];
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: items,
        page: pageNum,
        hasMore: Boolean(options?.hasMorePage1 && pageNum === 1),
        totalCount: options?.hasMorePage1 ? items.length + 1 : items.length,
      }),
    });
  });

  await page.route(/\/api\/shop\/products\/[^/?]+(\?.*)?$/, async (route) => {
    const url = new URL(route.request().url());
    const id = url.pathname.split('/').pop();
    const found = MOCK_PRODUCTS.find((p) => p.id === id);
    if (!found) {
      await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Không tìm thấy sản phẩm' }) });
      return;
    }
    const accountType = url.searchParams.get('accountType') || 'CONSUMER';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          ...found,
          activePrice: accountType === 'STORE' ? found.wholesalePrice : found.basePrice,
          imageUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
          retailImageUrl: 'https://res.cloudinary.com/demo/image/upload/woman.jpg',
          relatedProducts: MOCK_PRODUCTS.filter((p) => p.id !== found.id),
        },
      }),
    });
  });

  await page.route('**/api/shop/cart/evaluate**', async (route) => {
    const body = route.request().postDataJSON?.() ?? {};
    const isStore = body.accountType === 'STORE';
    let subtotal = 0;
    for (const it of body.items || []) {
      const p = MOCK_PRODUCTS.find((x) => String(x.id) === String(it.productId));
      if (p) subtotal += (isStore ? p.wholesalePrice : p.basePrice) * Number(it.quantity || 1);
    }
    const discount = subtotal >= 400000 ? 20000 : 0;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          subtotal,
          totalDiscount: discount,
          finalTotal: Math.max(0, subtotal - discount),
          freeItems: subtotal >= 400000 ? [{ productId: '1002', productName: 'Chai Aquafina 500ml (Quà tặng)', quantity: 2 }] : [],
        },
      }),
    });
  });

  await page.route('**/api/shop/auth/check-availability**', async (route) => {
    const body = route.request().postDataJSON?.() ?? {};
    if (options?.duplicatePhoneCheck && body.phone) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          valid: false,
          fieldErrors: { phone: 'Số điện thoại này đã được đăng ký tài khoản khác' },
        }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, valid: true, fieldErrors: {} }) });
  });

  await page.route('**/api/shop/auth/login**', async (route) => {
    if (options?.loginShouldFail) {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Số điện thoại hoặc mật khẩu không chính xác' }) });
      return;
    }
    const profile = currentCustomer || buildCustomerProfile('APPROVED', 'STORE');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, token: 'mock-shop-session-token', customer: profile }),
    });
  });

  await page.route('**/api/shop/auth/register**', async (route) => {
    const body = route.request().postDataJSON?.() ?? {};
    options?.onRegister?.(body);
    const pending = buildCustomerProfile('PENDING_APPROVAL', body.accountType || 'STORE');
    currentCustomer = pending;
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, token: 'mock-shop-session-token', customer: pending }),
    });
  });

  await page.route('**/api/shop/auth/me**', async (route) => {
    if (!currentCustomer) {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Chưa đăng nhập' }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, customer: currentCustomer }),
    });
  });

  await page.route('**/api/shop/auth/resubmit**', async (route) => {
    const body = route.request().postDataJSON?.() ?? {};
    options?.onResubmit?.(body);
    currentCustomer = { ...(currentCustomer || buildCustomerProfile('PENDING_APPROVAL')), ...body, approvalStatus: 'PENDING_APPROVAL', rejectionReason: null };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, customer: currentCustomer }),
    });
  });

  await page.route('**/api/shop/orders', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON?.() ?? {};
      options?.onPlaceOrder?.(body);
      if (options?.placeOrderDelayMs) await new Promise((r) => setTimeout(r, options.placeOrderDelayMs));
      const orderCode = body.paymentMethod === 'COD' ? 'R-20261210-COD01' : 'R-20261210-QR001';
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, order: { id: '9501', orderCode } }),
      });
      return;
    }
    await route.continue();
  });

  await page.route(/\/api\/shop\/orders\/[^/?]+$/, async (route) => {
    const code = decodeURIComponent(route.request().url().split('/').pop() || '');
    if (code === 'R-20261210-QR001') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            orderCode: 'R-20261210-QR001',
            status: 'SUBMITTED',
            paymentMethod: 'VIETQR',
            paymentStatus: 'UNPAID',
            totalAmount: 422400,
          },
        }),
      });
      return;
    }
    await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Không tìm thấy đơn hàng với mã này' }) });
  });

  await page.route('**/api/shop/my-orders**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: [
          {
            id: '9501',
            orderCode: 'R-20261210-QR001',
            createdAt: '2026-12-10T02:00:00.000Z',
            status: 'SUBMITTED',
            paymentMethod: 'VIETQR',
            paymentStatus: 'UNPAID',
            totalAmount: 422400,
            shippingAddress: '15 Nguyễn Huệ, Q1',
            items: [{ productName: 'Thùng Pepsi Lon 330ml', quantity: 2, unitPrice: 211200 }],
          },
        ],
      }),
    });
  });

  await page.route(/\/api\/payments\/orders\/[^/?]+$/, async (route) => {
    const code = decodeURIComponent(route.request().url().split('/').pop() || '');
    if (code.includes('NOTFOUND')) {
      await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Không tìm thấy đơn hàng' }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: buildMockPaymentInfo(code, currentPaymentMode) }),
    });
  });

  await page.route(/\/api\/payments\/orders\/[^/?]+\/regenerate-vietqr$/, async (route) => {
    options?.onRegenerateQr?.(route.request().url());
    currentPaymentMode = 'VIETQR_PENDING';
    const parts = route.request().url().split('/');
    const code = decodeURIComponent(parts[parts.length - 2] || 'R-20261210-QR001');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: buildMockPaymentInfo(code, 'VIETQR_PENDING') }),
    });
  });

  await page.route(/\/api\/payments\/sandbox\/confirm\/[^/?]+$/, async (route) => {
    options?.onSandboxConfirm?.(route.request().url());
    currentPaymentMode = 'VIETQR_PAID';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, message: 'Sandbox paid' }),
    });
  });
}

export async function seedShopSession(page: Page, customer: any, cartItems: any[] = []) {
  await page.addInitScript(
    ({ cust, cart }) => {
      if (cust) {
        localStorage.setItem('shop_access_token', 'mock-shop-session-token');
        localStorage.setItem('shop_customer', JSON.stringify(cust));
      } else {
        localStorage.removeItem('shop_access_token');
        localStorage.removeItem('shop_customer');
      }
      if (cart.length > 0) {
        localStorage.setItem('tradeledger_shop_cart', JSON.stringify(cart));
      } else {
        localStorage.removeItem('tradeledger_shop_cart');
      }
    },
    { cust: customer, cart: cartItems },
  );
}
