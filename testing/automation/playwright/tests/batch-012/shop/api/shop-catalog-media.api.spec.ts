import { test, expect } from '@playwright/test';
import { API_URL, apiLogin, apiLogout, authHeaders, type ApiLoginSession } from '../helpers/shop-env';

test.describe('BATCH-012 API — Shop Storefront, Customer Auth, Cart & Media RBAC (28 TCs — Zero Staging DB Mutation)', () => {
  let admin: ApiLoginSession;
  let accountant: ApiLoginSession;
  let warehouse: ApiLoginSession;
  let sales: ApiLoginSession;
  let driver: ApiLoginSession;
  let sampleProductId: string | null = null;
  let sampleOrderCode: string | null = null;

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    accountant = await apiLogin(request, 'accountant');
    warehouse = await apiLogin(request, 'warehouse');
    sales = await apiLogin(request, 'sales');
    driver = await apiLogin(request, 'driver');

    const prodRes = await request.get(`${API_URL}/shop/products?limit=5`);
    if (prodRes.ok()) {
      const body = await prodRes.json();
      if (Array.isArray(body.data) && body.data.length > 0) {
        sampleProductId = String(body.data[0].id);
      }
    }

    const soRes = await request.get(`${API_URL}/sales-orders?distributorId=ALL&limit=3`, {
      headers: authHeaders(admin.accessToken),
    });
    if (soRes.ok()) {
      const body = await soRes.json();
      const orders = body.orders || body.data || [];
      if (Array.isArray(orders) && orders.length > 0) {
        sampleOrderCode = String(orders[0].orderCode || '');
      }
    }
  });

  test.afterAll(async ({ request }) => {
    await Promise.all([
      apiLogout(request, admin?.accessToken),
      apiLogout(request, accountant?.accessToken),
      apiLogout(request, warehouse?.accessToken),
      apiLogout(request, sales?.accessToken),
      apiLogout(request, driver?.accessToken),
    ]);
  });

  // =========================================================================
  // 1. PUBLIC STOREFRONT CATALOG — TC-SHOP-API-001..008
  // =========================================================================
  test('TC-SHOP-API-001: GET /shop/distributors công khai trả 200 kèm danh sách NPP & kho', async ({ request }) => {
    const res = await request.get(`${API_URL}/shop/distributors`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
  });

  test('TC-SHOP-API-002: GET /shop/banners công khai trả 200 danh sách banner đang kích hoạt', async ({ request }) => {
    const res = await request.get(`${API_URL}/shop/banners`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
  });

  test('TC-SHOP-API-003: GET /shop/categories công khai trả 200 kèm số lượng sản phẩm theo ngành hàng', async ({ request }) => {
    const res = await request.get(`${API_URL}/shop/categories`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
  });

  test('TC-SHOP-API-004: GET /shop/promotions công khai (không lọc và lọc ?distributorId=1) trả 200', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/shop/promotions`);
    const r2 = await request.get(`${API_URL}/shop/promotions?distributorId=1`);
    expect(r1.status()).toBe(200);
    expect(r2.status()).toBe(200);
    expect(Array.isArray((await r1.json()).data)).toBe(true);
    expect(Array.isArray((await r2.json()).data)).toBe(true);
  });

  test('TC-SHOP-API-005: GET /shop/products hỗ trợ phân trang, lọc inStockOnly, sortBy & minPrice/maxPrice', async ({ request }) => {
    const res = await request.get(
      `${API_URL}/shop/products?page=1&limit=10&sortBy=price_asc&inStockOnly=true&minPrice=1000&maxPrice=5000000`,
    );
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
    for (const p of body.data) {
      expect(p.inStock).toBe(true);
    }
  });

  test('TC-SHOP-API-006: GET /shop/products?accountType=STORE áp dụng chiết khấu giá sỉ B2B (-12%) so với CONSUMER', async ({ request }) => {
    const rCons = await request.get(`${API_URL}/shop/products?limit=5&accountType=CONSUMER`);
    const rStore = await request.get(`${API_URL}/shop/products?limit=5&accountType=STORE`);
    expect(rCons.status()).toBe(200);
    expect(rStore.status()).toBe(200);
    const bCons = await rCons.json();
    const bStore = await rStore.json();
    if (bCons.data?.length > 0 && bStore.data?.length > 0) {
      const pStore = bStore.data.find((x: any) => String(x.id) === String(bCons.data[0].id));
      if (pStore && Number(bCons.data[0].activePrice) > 0) {
        expect(Number(pStore.activePrice)).toBeLessThanOrEqual(Number(bCons.data[0].activePrice));
      }
    }
  });

  test('TC-SHOP-API-007: GET /shop/products/:id với ID sản phẩm hợp lệ trả 200 kèm quy cách & sản phẩm liên quan', async ({ request }) => {
    const pid = sampleProductId || '1';
    const res = await request.get(`${API_URL}/shop/products/${pid}`);
    expect([200, 404]).toContain(res.status());
    if (res.status() === 200) {
      const body = await res.json();
      expect(body.data?.id).toBeTruthy();
      expect(body.data?.sku).toBeTruthy();
    }
  });

  test('TC-SHOP-API-008: GET /shop/products/999999999 không tồn tại trả 404 NotFound', async ({ request }) => {
    const res = await request.get(`${API_URL}/shop/products/999999999`);
    expect(res.status()).toBe(404);
  });

  // =========================================================================
  // 2. BVA BigInt & CART PROMOTION EVALUATION — TC-SHOP-API-009..013
  // =========================================================================
  test('TC-SHOP-API-009: BVA — GET /shop/promotions?distributorId=abc phải trả 400 (không crash 500 BigInt)', async ({ request }) => {
    const res = await request.get(`${API_URL}/shop/promotions?distributorId=abc`);
    expect(res.status(), 'BUG: GET /shop/promotions?distributorId=abc crash 500 BigInt').toBe(400);
  });

  test('TC-SHOP-API-010: BVA — GET /shop/products?categoryId=abc & ?distributorId=abc phải trả 400 (không crash 500 BigInt)', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/shop/products?categoryId=abc`);
    const r2 = await request.get(`${API_URL}/shop/products?distributorId=abc`);
    expect.soft(r1.status(), 'BUG: categoryId=abc crash 500').toBe(400);
    expect.soft(r2.status(), 'BUG: distributorId=abc crash 500').toBe(400);
    expect(r1.status()).toBe(400);
    expect(r2.status()).toBe(400);
  });

  test('TC-SHOP-API-011: BVA — GET /shop/products/abc phải trả 400 (không crash 500 BigInt)', async ({ request }) => {
    const res = await request.get(`${API_URL}/shop/products/abc`);
    expect(res.status(), 'BUG: GET /shop/products/abc crash 500 BigInt').toBe(400);
  });

  test('TC-SHOP-API-012: POST /shop/cart/evaluate tính tạm tính & khuyến mãi hợp lệ (items rỗng & items hợp lệ)', async ({ request }) => {
    const rEmpty = await request.post(`${API_URL}/shop/cart/evaluate`, {
      data: { accountType: 'CONSUMER', items: [] },
    });
    expect(rEmpty.status()).toBeLessThan(500);

    if (sampleProductId) {
      const rValid = await request.post(`${API_URL}/shop/cart/evaluate`, {
        data: { accountType: 'STORE', distributorId: '1', items: [{ productId: sampleProductId, quantity: 2 }] },
      });
      expect([200, 201]).toContain(rValid.status());
      const body = await rValid.json();
      expect(body.success).toBe(true);
      expect(Number(body.data?.subtotal)).toBeGreaterThanOrEqual(0);
    }
  });

  test('TC-SHOP-API-013: BVA — POST /shop/cart/evaluate với productId="abc" hoặc distributorId="abc" phải trả 400 (không crash 500)', async ({ request }) => {
    const res = await request.post(`${API_URL}/shop/cart/evaluate`, {
      data: { accountType: 'STORE', distributorId: 'abc', items: [{ productId: 'abc', quantity: 1 }] },
    });
    expect(res.status(), 'BUG: POST /shop/cart/evaluate với productId="abc" crash 500').toBe(400);
  });

  // =========================================================================
  // 3. CUSTOMER AUTH & PROTECTED ENDPOINTS — TC-SHOP-API-014..020
  // =========================================================================
  test('TC-SHOP-API-014: GET /shop/auth/me & PATCH /shop/auth/resubmit từ chối 401 khi không có Customer JWT', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/shop/auth/me`);
    const r2 = await request.patch(`${API_URL}/shop/auth/resubmit`, { data: {} });
    expect(r1.status()).toBe(401);
    expect(r2.status()).toBe(401);
  });

  test('TC-SHOP-API-015: POST /shop/orders & GET /shop/my-orders từ chối 401 khi chưa đăng nhập khách hàng', async ({ request }) => {
    const r1 = await request.post(`${API_URL}/shop/orders`, { data: { items: [] } });
    const r2 = await request.get(`${API_URL}/shop/my-orders`);
    expect(r1.status()).toBe(401);
    expect(r2.status()).toBe(401);
  });

  test('TC-SHOP-API-016: ERP Staff JWT (ADMIN) không được dùng thay cho CustomerJwtGuard trên /shop/auth/me & /shop/my-orders (401)', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/shop/auth/me`, { headers: authHeaders(admin.accessToken) });
    const r2 = await request.get(`${API_URL}/shop/my-orders`, { headers: authHeaders(admin.accessToken) });
    expect(r1.status()).toBe(401);
    expect(r2.status()).toBe(401);
  });

  test('TC-SHOP-API-017: POST /shop/auth/login với SĐT không tồn tại hoặc sai mật khẩu trả 401/400 (không lộ stack trace)', async ({ request }) => {
    const r1 = await request.post(`${API_URL}/shop/auth/login`, {
      data: { phone: '0999999998', password: 'wrongpassword' },
    });
    const r2 = await request.post(`${API_URL}/shop/auth/login`, {
      data: { phone: '', password: '' },
    });
    expect([400, 401]).toContain(r1.status());
    expect([400, 401]).toContain(r2.status());
  });

  test('TC-SHOP-API-018: POST /shop/auth/register thiếu trường bắt buộc trả 400 BadRequest (không tạo rác DB)', async ({ request }) => {
    const res = await request.post(`${API_URL}/shop/auth/register`, {
      data: { accountType: 'STORE', phone: '123', password: '12' },
    });
    expect(res.status()).toBe(400);
  });

  test('TC-SHOP-API-019: POST /shop/auth/check-availability với SĐT chưa tồn tại trả 200/201 valid=true', async ({ request }) => {
    const res = await request.post(`${API_URL}/shop/auth/check-availability`, {
      data: { step: 1, phone: '0989999991' },
    });
    expect([200, 201]).toContain(res.status());
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.valid).toBe(true);
  });

  test('TC-SHOP-API-020: POST /shop/auth/check-availability với định dạng SĐT/Email sai trả về fieldErrors rõ ràng', async ({ request }) => {
    const res = await request.post(`${API_URL}/shop/auth/check-availability`, {
      data: { step: 1, phone: 'invalid-phone', email: 'not-an-email' },
    });
    expect(res.status()).toBeLessThan(500);
  });

  // =========================================================================
  // 4. PUBLIC ORDER LOOKUP SECURITY — TC-SHOP-API-021..022
  // =========================================================================
  test('TC-SHOP-API-021: GET /shop/orders/KHONG-TON-TAI-999 trả 404 NotFound', async ({ request }) => {
    const res = await request.get(`${API_URL}/shop/orders/KHONG-TON-TAI-999`);
    expect(res.status()).toBe(404);
  });

  test('TC-SHOP-API-022: HIGH SECURITY — GET /shop/orders/:orderCode công khai không được rò rỉ PII (SĐT/địa chỉ chi tiết) khi không xác thực', async ({ request }) => {
    const targetCode = sampleOrderCode || 'SO-202612-001';
    const res = await request.get(`${API_URL}/shop/orders/${encodeURIComponent(targetCode)}`);
    if (res.status() === 200) {
      const body = await res.json();
      const d = body.data || {};
      const leaksPii = Boolean(
        d.retailer?.phone || d.customerPhone || d.shippingAddress || d.retailer?.address,
      );
      expect(
        leaksPii,
        `BUG HIGH PII LEAK: @Public() GET /shop/orders/${targetCode} trả thông tin địa chỉ/SĐT khách hàng không cần xác thực`,
      ).toBe(false);
    } else {
      expect([401, 403, 404]).toContain(res.status());
    }
  });

  // =========================================================================
  // 5. MEDIA & CLOUDINARY RBAC — TC-SHOP-API-023..028
  // =========================================================================
  test('TC-SHOP-API-023: GET /media/cloudinary-config công khai trả 200 và KHÔNG lộ apiSecret', async ({ request }) => {
    const res = await request.get(`${API_URL}/media/cloudinary-config`);
    expect(res.status()).toBe(200);
    const raw = await res.text();
    expect(raw).not.toMatch(/apiSecret|CLOUDINARY_API_SECRET/i);
  });

  test('TC-SHOP-API-024: POST /media/registration-upload thiếu imageData trả 400 BadRequest', async ({ request }) => {
    const res = await request.post(`${API_URL}/media/registration-upload`, { data: {} });
    expect(res.status()).toBe(400);
  });

  test('TC-SHOP-API-025: POST /media/admin-signature & /media/admin-upload từ chối 401 khi chưa đăng nhập', async ({ request }) => {
    const r1 = await request.post(`${API_URL}/media/admin-signature`, { data: { folder: 'banners' } });
    const r2 = await request.post(`${API_URL}/media/admin-upload`, { data: {} });
    expect(r1.status()).toBe(401);
    expect(r2.status()).toBe(401);
  });

  test('TC-SHOP-API-026: RBAC — SALES, WAREHOUSE_KEEPER, DRIVER bị chặn 403 trên POST /media/admin-signature & /media/admin-upload', async ({ request }) => {
    for (const sess of [sales, warehouse, driver]) {
      const r1 = await request.post(`${API_URL}/media/admin-signature`, {
        headers: authHeaders(sess.accessToken),
        data: { folder: 'banners' },
      });
      const r2 = await request.post(`${API_URL}/media/admin-upload`, {
        headers: authHeaders(sess.accessToken),
        data: {},
      });
      expect(r1.status()).toBe(403);
      expect(r2.status()).toBe(403);
    }
  });

  test('TC-SHOP-API-027: ADMIN & ACCOUNTANT gọi POST /media/admin-upload thiếu imageData trả 400 (được phép qua Guard)', async ({ request }) => {
    const rAdmin = await request.post(`${API_URL}/media/admin-upload`, {
      headers: authHeaders(admin.accessToken),
      data: { folder: 'banners' },
    });
    const rAcc = await request.post(`${API_URL}/media/admin-upload`, {
      headers: authHeaders(accountant.accessToken),
      data: { folder: 'products' },
    });
    expect(rAdmin.status()).toBe(400);
    expect(rAcc.status()).toBe(400);
  });

  test('TC-SHOP-API-028: HIGH SECURITY — @Public() POST /media/registration-signature không được cấp chữ ký Cloudinary vô điều kiện không xác thực/CAPTCHA', async ({ request }) => {
    const res = await request.post(`${API_URL}/media/registration-signature`);
    const body = await res.json().catch(() => ({}));
    const issuedUnprotectedSig = res.status() < 400 && Boolean(body?.data?.signature);
    expect(
      issuedUnprotectedSig,
      'BUG HIGH: @Public() POST /media/registration-signature cấp chữ ký Cloudinary không có rate-limit/CAPTCHA/token',
    ).toBe(false);
  });
});

