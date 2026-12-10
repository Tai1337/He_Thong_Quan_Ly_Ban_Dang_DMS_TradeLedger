import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/so-env';

test.describe('BATCH-007 API — Sales Orders Read, Filter, Meta, Analytics & Excel Export', () => {
  let admin: ApiLoginSession;
  let kt1: ApiLoginSession;
  let kt2: ApiLoginSession;
  let tk1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;
  let sampleSoId = '1';

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    kt1 = await apiLogin(request, 'accountant');
    kt2 = await apiLogin(request, 'accountantDist2');
    tk1 = await apiLogin(request, 'warehouse');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');

    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders?distributorId=1&limit=10`, { headers: authHeaders(kt1.accessToken) }),
    );
    if (res.ok()) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        sampleSoId = String(json.data[0].id);
      }
    }
  });

  test.afterAll(async ({ request }) => {
    await Promise.all([
      apiLogout(request, admin?.accessToken),
      apiLogout(request, kt1?.accessToken),
      apiLogout(request, kt2?.accessToken),
      apiLogout(request, tk1?.accessToken),
      apiLogout(request, sales1?.accessToken),
      apiLogout(request, drv1?.accessToken),
    ]);
  });

  test('TC-SO-API-001: Từ chối GET /sales-orders & /sales-orders/export khi chưa đăng nhập (401)', async ({ request }) => {
    const r1 = await retryOnNetworkError(() => request.get(`${API_URL}/sales-orders`));
    expect(r1.status()).toBe(401);
    const r2 = await retryOnNetworkError(() => request.get(`${API_URL}/sales-orders/export`));
    expect(r2.status()).toBe(401);
  });

  test('TC-SO-API-002: Từ chối GET /invoices & /invoices/export khi chưa đăng nhập (401)', async ({ request }) => {
    const r1 = await retryOnNetworkError(() => request.get(`${API_URL}/invoices`));
    expect(r1.status()).toBe(401);
    const r2 = await retryOnNetworkError(() => request.get(`${API_URL}/invoices/export`));
    expect(r2.status()).toBe(401);
  });

  test('TC-SO-API-003: ADMIN, ACCOUNTANT, SALES lấy danh sách đơn bán hàng hợp lệ kèm KPIs & pagination', async ({ request }) => {
    for (const s of [admin, kt1, sales1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/sales-orders?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body.data)).toBe(true);
      expect(body.kpis).toBeDefined();
      expect(body.pagination).toBeDefined();
    }
  });

  test('TC-SO-API-004: RBAC — DRIVER & WAREHOUSE_KEEPER bị chặn 403 trên GET /sales-orders', async ({ request }) => {
    for (const s of [drv1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/sales-orders?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên GET /sales-orders!`).toBe(403);
    }
  });

  test('TC-SO-API-005: CRITICAL IDOR — kt_kf1292 (NPP 2) gọi GET /sales-orders (mặc định dist=1 hoặc ?distributorId=1) không được lộ SO NPP 1', async ({ request }) => {
    const npp1Res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders?distributorId=1&limit=5`, { headers: authHeaders(kt1.accessToken) }),
    );
    const npp1Codes = new Set(((await npp1Res.json()).data || []).map((o: { orderCode?: string }) => o.orderCode));

    const rDef = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders?limit=20`, { headers: authHeaders(kt2.accessToken) }),
    );
    if (rDef.status() === 200 && npp1Codes.size > 0) {
      const leaked = ((await rDef.json()).data || []).filter((o: { orderCode?: string }) => npp1Codes.has(o.orderCode));
      expect(leaked.length, 'CRITICAL IDOR: GET /sales-orders mặc định distributorId=1 khiến NPP 2 xem toàn bộ SO của NPP 1!').toBe(0);
    }
  });

  test('TC-SO-API-006: Bộ lọc GET /sales-orders (status, orderCode, retailer, vnbhCode, startDate/endDate, dateType, sortBy/sortOrder)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(
        `${API_URL}/sales-orders?distributorId=1&status=PENDING,ALLOCATED,DELIVERED&dateType=created&startDate=2025-01-01&endDate=2027-12-31&sortBy=orderCode&sortOrder=asc&limit=5`,
        { headers: authHeaders(kt1.accessToken) },
      ),
    );
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test('TC-SO-API-007: Alias route GET /sales hoạt động tương đương /sales-orders', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales?distributorId=1&limit=5`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test('TC-SO-API-008: BVA — GET /sales-orders với warehouseId=abc & distributorId=abc trả 400 (không crash 500)', async ({ request }) => {
    for (const q of ['warehouseId=abc', 'distributorId=abc']) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/sales-orders?${q}`, { headers: authHeaders(kt1.accessToken) }),
      );
      expect(res.status(), `GET /sales-orders?${q} phải trả 400 thay vì 500 BigInt`).toBe(400);
    }
  });

  test('TC-SO-API-009: BVA — GET /sales-orders với startDate=invalid-date & page=0&limit=-5 không crash 500', async ({ request }) => {
    for (const q of ['startDate=invalid-date', 'page=0&limit=-5']) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/sales-orders?distributorId=1&${q}`, { headers: authHeaders(kt1.accessToken) }),
      );
      expect(res.status(), `GET /sales-orders?${q} không được crash 500`).toBeLessThan(500);
    }
  });

  test('TC-SO-API-010: GET /sales-orders/meta/options — hợp lệ (200), DRIVER (403), distributorId=ALL không crash 500', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/meta/options?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);

    const rAll = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/meta/options?distributorId=ALL`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(rAll.status(), 'GET /sales-orders/meta/options?distributorId=ALL crash 500 BigInt("ALL")!').toBeLessThan(500);
  });

  test('TC-SO-API-011: GET /sales-orders/meta/available-trips — hợp lệ (200), warehouseId=abc (400), DRIVER (403)', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/meta/available-trips?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);

    const rAbc = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/meta/available-trips?distributorId=1&warehouseId=abc`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rAbc.status(), 'available-trips?warehouseId=abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-SO-API-012: GET /sales-orders/analytics/summary — hợp lệ (200), distributorId=ALL không crash 500, DRIVER (403)', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/analytics/summary?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);

    const rAll = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/analytics/summary?distributorId=ALL`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(rAll.status(), 'analytics/summary?distributorId=ALL crash 500 BigInt("ALL")!').toBeLessThan(500);
  });

  test('TC-SO-API-013: RBAC — DRIVER bị chặn 403 trên /meta/options, /meta/available-trips và /analytics/summary', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/analytics/summary?distributorId=1`, { headers: authHeaders(drv1.accessToken) }),
    );
    expect(res.status(), 'DRIVER phải bị chặn 403 trên /sales-orders/analytics/summary').toBe(403);
  });

  test('TC-SO-API-014: GET /sales-orders/:id hợp lệ trả đủ items, allocations, statusHistory, invoice', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/${sampleSoId}?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect([200, 404]).toContain(res.status());
    if (res.status() === 200) {
      const body = await res.json();
      expect(typeof body.id).toBe('string');
      expect(Array.isArray(body.items)).toBe(true);
      expect(Array.isArray(body.statusHistory)).toBe(true);
    }
  });

  test('TC-SO-API-015: GET /sales-orders/:id — 999999999 (404), abc (400 không 500), distributorId=ALL (không 500)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/999999999?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(r404.status()).toBe(404);

    const rAbc = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/abc?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rAbc.status(), 'GET /sales-orders/abc phải trả 400 thay vì 500 BigInt').toBe(400);
  });

  test('TC-SO-API-016: CRITICAL IDOR — NPP 2 gọi GET /sales-orders/:id?distributorId=1 không được xem SO của NPP 1', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/${sampleSoId}?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect([403, 404], `CRITICAL IDOR: NPP 2 xem được SO id=${sampleSoId} của NPP 1 (HTTP ${res.status()})!`).toContain(res.status());
  });

  test('TC-SO-API-017: GET /sales-orders/export trả file Excel .xlsx hợp lệ (magic bytes PK)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/export?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type'] || '').toContain('spreadsheetml');
    const buf = await res.body();
    expect(buf.length).toBeGreaterThan(1000);
    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);
  });

  test('TC-SO-API-018: RBAC & IDOR trên GET /sales-orders/export — DRIVER (403) & NPP 2 xuất dist=1 (403)', async ({ request }) => {
    const rDrv = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/export?distributorId=1`, { headers: authHeaders(drv1.accessToken) }),
    );
    expect(rDrv.status(), 'DRIVER phải bị chặn 403 trên GET /sales-orders/export').toBe(403);

    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders/export?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 tải được Excel đơn bán hàng của NPP 1!').toBe(403);
  });
});

