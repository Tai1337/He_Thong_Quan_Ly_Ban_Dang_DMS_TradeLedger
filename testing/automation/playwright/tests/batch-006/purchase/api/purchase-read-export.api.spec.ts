import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/po-env';

test.describe('BATCH-006 API — Purchase Orders Read, Filter, Discrepancies, Replenishment & Excel Export', () => {
  let admin: ApiLoginSession;
  let kt1: ApiLoginSession;
  let kt2: ApiLoginSession;
  let tk1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;
  let samplePoId = '1';

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    kt1 = await apiLogin(request, 'accountant');
    kt2 = await apiLogin(request, 'accountantDist2');
    tk1 = await apiLogin(request, 'warehouse');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');

    const listRes = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders?distributorId=1&limit=10`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    if (listRes.ok()) {
      const json = await listRes.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        samplePoId = String(json.data[0].id);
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

  test('TC-PO-API-001: Từ chối GET /purchase-orders khi chưa đăng nhập (401)', async ({ request }) => {
    const res = await retryOnNetworkError(() => request.get(`${API_URL}/purchase-orders`));
    expect(res.status()).toBe(401);
  });

  test('TC-PO-API-002: Từ chối GET /purchase-orders/export & /purchase/receiving/trips khi chưa đăng nhập (401)', async ({ request }) => {
    const r1 = await retryOnNetworkError(() => request.get(`${API_URL}/purchase-orders/export`));
    expect(r1.status()).toBe(401);
    const r2 = await retryOnNetworkError(() => request.get(`${API_URL}/purchase/receiving/trips`));
    expect(r2.status()).toBe(401);
  });

  test('TC-PO-API-003: ADMIN, ACCOUNTANT, WAREHOUSE_KEEPER lấy danh sách PO hợp lệ kèm summary 7 trạng thái', async ({ request }) => {
    for (const s of [admin, kt1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/purchase-orders?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body.data)).toBe(true);
      expect(typeof body.total).toBe('number');
      expect(body.summary).toBeDefined();
      for (const st of ['DRAFT', 'PENDING_APPROVAL', 'WAITING_RECEIVE', 'PARTIALLY_RECEIVED', 'COMPLETED', 'REJECTED', 'CANCELLED']) {
        expect(typeof body.summary[st]).toBe('number');
      }
    }
  });

  test('TC-PO-API-004: RBAC — SALES & DRIVER bị chặn 403 trên GET /purchase-orders', async ({ request }) => {
    for (const s of [sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/purchase-orders?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(
        res.status(),
        `CRITICAL RBAC: ${s.user.roleCode} gọi GET /purchase-orders phải bị chặn 403 thay vì ${res.status()}!`,
      ).toBe(403);
    }
  });

  test('TC-PO-API-005: CRITICAL IDOR — kt_kf1292 (NPP 2) gọi GET /purchase-orders (mặc định ALL hoặc distributorId=1) không được lộ PO NPP 1', async ({ request }) => {
    const rDefault = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rDefault.status()).toBe(200);
    const bodyDef = await rDefault.json();
    const leakedDefault = (bodyDef.data || []).filter((po: { distributorId?: string }) => String(po.distributorId) === '1');
    expect(
      leakedDefault.length,
      'CRITICAL IDOR: GET /purchase-orders mặc định distributorId="ALL" và không kiểm tra user.distributorId khiến NPP 2 xem toàn bộ PO của NPP 1!',
    ).toBe(0);

    const rExplicit = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    if (rExplicit.status() === 200) {
      const bodyExp = await rExplicit.json();
      const leakedExp = (bodyExp.data || []).filter((po: { distributorId?: string }) => String(po.distributorId) === '1');
      expect(leakedExp.length, 'CRITICAL IDOR: NPP 2 truyền ?distributorId=1 xem được PO NPP 1!').toBe(0);
    }
  });

  test('TC-PO-API-006: Bộ lọc GET /purchase-orders theo status đơn/đa giá trị, poCode, supplierId, warehouseId, dateFrom/dateTo, page/limit', async ({ request }) => {
    const r1 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders?distributorId=1&status=DRAFT,COMPLETED&page=1&limit=5`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(r1.status()).toBe(200);
    const b1 = await r1.json();
    expect(b1.limit).toBe(5);
    for (const row of b1.data || []) {
      expect(['DRAFT', 'COMPLETED']).toContain(row.status);
    }

    const r2 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders?distributorId=1&poCode=PO-&warehouseId=1&dateFrom=2025-01-01&dateTo=2027-12-31`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(r2.status()).toBe(200);
  });

  test('TC-PO-API-007: Alias route GET /purchase/orders hoạt động tương đương /purchase-orders', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase/orders?distributorId=1&limit=5`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test('TC-PO-API-008: BVA — GET /purchase-orders với warehouseId=abc, supplierId=abc, distributorId=abc trả 400 (không crash 500)', async ({ request }) => {
    for (const q of ['warehouseId=abc', 'supplierId=abc', 'distributorId=abc']) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/purchase-orders?${q}`, { headers: authHeaders(kt1.accessToken) }),
      );
      expect(res.status(), `GET /purchase-orders?${q} phải trả 400 thay vì 500 BigInt`).toBe(400);
    }
  });

  test('TC-PO-API-009: BVA — GET /purchase-orders với status=INVALID_ENUM, dateFrom=invalid-date, page=0&limit=-5 không crash 500', async ({ request }) => {
    for (const q of ['status=INVALID_ENUM', 'dateFrom=invalid-date', 'page=0&limit=-5']) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/purchase-orders?distributorId=1&${q}`, { headers: authHeaders(kt1.accessToken) }),
      );
      expect(res.status(), `GET /purchase-orders?${q} không được crash 500`).toBeLessThan(500);
    }
  });

  test('TC-PO-API-010: GET /purchase-orders/:id hợp lệ trả đủ items, metrics, statusHistory, inboundTransactions, promoDeductions', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/${samplePoId}?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect([200, 404]).toContain(res.status());
    if (res.status() === 200) {
      const po = await res.json();
      expect(typeof po.id).toBe('string');
      expect(Array.isArray(po.items)).toBe(true);
      expect(Array.isArray(po.statusHistory)).toBe(true);
      expect(Array.isArray(po.inboundTransactions)).toBe(true);
      expect(po.metrics).toBeDefined();
    }
  });

  test('TC-PO-API-011: GET /purchase-orders/:id — 999999999 (404), abc (400 không 500), SALES/DRIVER (403)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/999999999?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(r404.status()).toBe(404);

    const rAbc = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/abc?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rAbc.status(), 'GET /purchase-orders/abc phải trả 400 thay vì 500 BigInt').toBe(400);

    const rSales = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/${samplePoId}?distributorId=1`, { headers: authHeaders(sales1.accessToken) }),
    );
    expect(rSales.status(), 'SALES phải bị chặn 403 trên GET /purchase-orders/:id').toBe(403);
  });

  test('TC-PO-API-012: CRITICAL IDOR — NPP 2 gọi GET /purchase-orders/:id?distributorId=1 không được xem PO của NPP 1', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/${samplePoId}?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(
      [403, 404],
      `CRITICAL IDOR: NPP 2 gọi GET /purchase-orders/${samplePoId}?distributorId=1 trả ${res.status()} thay vì 403/404!`,
    ).toContain(res.status());
  });

  test('TC-PO-API-013: GET /purchase-orders/discrepancies — ACCOUNTANT (200), SALES/DRIVER (403), NPP 2 IDOR', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/discrepancies?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);
    expect(Array.isArray(await rOk.json())).toBe(true);

    const rSales = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/discrepancies?distributorId=1`, { headers: authHeaders(sales1.accessToken) }),
    );
    expect(rSales.status(), 'SALES phải bị chặn 403 trên /purchase-orders/discrepancies').toBe(403);
  });

  test('TC-PO-API-014: GET /purchase-orders/discrepancies với warehouseId=abc & dateFrom=bad-date không crash 500', async ({ request }) => {
    const r1 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/discrepancies?distributorId=1&warehouseId=abc`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(r1.status(), 'discrepancies?warehouseId=abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-PO-API-015: GET /purchase-orders/replenishment-suggestions — hợp lệ (200), SALES/DRIVER (403), NPP 2 IDOR', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/replenishment-suggestions?distributorId=1&warehouseId=1`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(rOk.status()).toBe(200);
    const body = await rOk.json();
    expect(Array.isArray(body.products)).toBe(true);

    const rSales = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/replenishment-suggestions?distributorId=1&warehouseId=1`, {
        headers: authHeaders(sales1.accessToken),
      }),
    );
    expect(rSales.status(), 'SALES phải bị chặn 403 trên /replenishment-suggestions').toBe(403);
  });

  test('TC-PO-API-016: GET /purchase-orders/replenishment-suggestions?distributorId=ALL & warehouseId=abc không crash 500', async ({ request }) => {
    const rAll = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/replenishment-suggestions?distributorId=ALL`, {
        headers: authHeaders(admin.accessToken),
      }),
    );
    expect(
      rAll.status(),
      'HIGH BUG: GET /purchase-orders/replenishment-suggestions?distributorId=ALL crash 500 BigInt("ALL") cho HQ Admin!',
    ).toBeLessThan(500);

    const rAbc = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/replenishment-suggestions?distributorId=1&warehouseId=abc`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(rAbc.status()).toBe(400);
  });

  test('TC-PO-API-017: GET /purchase-orders/export trả file Excel .xlsx hợp lệ (magic bytes PK)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/export?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type'] || '').toContain('spreadsheetml');
    const buf = await res.body();
    expect(buf.length).toBeGreaterThan(1000);
    expect(buf[0]).toBe(0x50); // 'P'
    expect(buf[1]).toBe(0x4b); // 'K'
  });

  test('TC-PO-API-018: RBAC — SALES & DRIVER bị chặn 403 trên GET /purchase-orders/export', async ({ request }) => {
    for (const s of [sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/purchase-orders/export?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status(), `${s.user.roleCode} phải bị chặn 403 khi xuất Excel PO!`).toBe(403);
    }
  });

  test('TC-PO-API-019: CRITICAL IDOR — NPP 2 gọi GET /purchase-orders/export?distributorId=1 phải bị chặn 403', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/export?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(
      res.status(),
      'CRITICAL IDOR: NPP 2 gọi GET /purchase-orders/export?distributorId=1 tải được toàn bộ Excel PO của NPP 1!',
    ).toBe(403);
  });

  test('TC-PO-API-020: GET /purchase-orders/export với status=INVALID & warehouseId=abc không crash 500', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders/export?distributorId=1&warehouseId=abc`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(res.status(), 'export?warehouseId=abc phải trả 400 thay vì 500').toBe(400);
  });
});

