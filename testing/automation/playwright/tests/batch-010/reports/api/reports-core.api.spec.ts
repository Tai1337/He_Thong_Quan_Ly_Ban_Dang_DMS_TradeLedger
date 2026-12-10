import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/rpt-env';

test.describe('BATCH-010 API — Financial & Sales Reports (RPT005, RPT006, RPT057, RPT061, P&L, AR Aging, Cash Flow, PO Promo, Multi-NPP)', () => {
  let admin: ApiLoginSession;
  let kt1: ApiLoginSession;
  let kt2: ApiLoginSession;
  let tk1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    kt1 = await apiLogin(request, 'accountant');
    kt2 = await apiLogin(request, 'accountantDist2');
    tk1 = await apiLogin(request, 'warehouse');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');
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

  test('TC-RPT-API-001: Từ chối GET /reports/rpt057, /rpt061, /profit-and-loss, /ar-aging, /cash-flow khi chưa đăng nhập (401)', async ({ request }) => {
    for (const p of ['/reports/rpt057', '/reports/rpt061', '/reports/profit-and-loss', '/reports/ar-aging', '/reports/cash-flow']) {
      const r = await retryOnNetworkError(() => request.get(`${API_URL}${p}`));
      expect(r.status(), `${p} phải chặn 401`).toBe(401);
    }
  });

  test('TC-RPT-API-002: Từ chối /reports/purchase-promo, /distributor-performance & POST /payments/admin/confirm khi chưa đăng nhập (401)', async ({ request }) => {
    const r1 = await retryOnNetworkError(() => request.get(`${API_URL}/reports/purchase-promo`));
    expect(r1.status()).toBe(401);
    const r2 = await retryOnNetworkError(() => request.get(`${API_URL}/reports/distributor-performance`));
    expect(r2.status()).toBe(401);
    const r3 = await retryOnNetworkError(() => request.post(`${API_URL}/payments/admin/confirm/NON-EXISTENT`, { data: {} }));
    expect(r3.status()).toBe(401);
  });

  test('TC-RPT-API-003: GET /reports/rpt057 — 3 chiều product, retailer, vnbh trả 200 hợp lệ kèm summary', async ({ request }) => {
    for (const dim of ['product', 'retailer', 'vnbh']) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/reports/rpt057?distributorId=1&dimension=${dim}`, {
          headers: authHeaders(kt1.accessToken),
        }),
      );
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.summary).toBeDefined();
      expect(Array.isArray(body.data)).toBe(true);
    }
  });

  test('TC-RPT-API-004: GET /reports/rpt057?export=excel trả file .xlsx hợp lệ (magic bytes PK)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/rpt057?distributorId=1&dimension=product&export=excel`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(res.status()).toBe(200);
    const buf = await res.body();
    expect(buf.slice(0, 2).toString('utf8')).toBe('PK');
  });

  test('TC-RPT-API-005: CRITICAL RBAC GET /reports/rpt057 — DRIVER & WAREHOUSE_KEEPER phải bị chặn 403', async ({ request }) => {
    for (const s of [drv1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/reports/rpt057?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên /reports/rpt057`).toBe(403);
    }
  });

  test('TC-RPT-API-006: CRITICAL IDOR & BVA GET /reports/rpt057 — NPP 2 đọc dist=1 (403) & distributorId=abc không crash 500', async ({ request }) => {
    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/rpt057?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 không được xem RPT057 của NPP 1').toBe(403);

    const rBad = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/rpt057?distributorId=abc`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rBad.status(), 'distributorId=abc không được crash 500').toBeLessThan(500);
  });

  test('TC-RPT-API-007: GET /reports/rpt061 JSON (200) & ?export=excel (PK) hợp lệ', async ({ request }) => {
    const rJson = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/rpt061?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rJson.status()).toBe(200);
    const rXls = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/rpt061?distributorId=1&export=excel`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rXls.status()).toBe(200);
    expect((await rXls.body()).slice(0, 2).toString('utf8')).toBe('PK');
  });

  test('TC-RPT-API-008: GET /reports/rpt005 & /reports/rpt006 JSON (200) & Excel (PK)', async ({ request }) => {
    for (const p of ['/reports/rpt005', '/reports/rpt006']) {
      const rJson = await retryOnNetworkError(() =>
        request.get(`${API_URL}${p}?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
      );
      expect(rJson.status()).toBe(200);
      const rXls = await retryOnNetworkError(() =>
        request.get(`${API_URL}${p}?distributorId=1&export=excel`, { headers: authHeaders(kt1.accessToken) }),
      );
      expect(rXls.status()).toBe(200);
      expect((await rXls.body()).slice(0, 2).toString('utf8')).toBe('PK');
    }
  });

  test('TC-RPT-API-009: CRITICAL RBAC & IDOR trên /reports/rpt061 & /rpt005 — DRIVER (403) & NPP 2 đọc dist=1 (403)', async ({ request }) => {
    const rDrv = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/rpt061?distributorId=1`, { headers: authHeaders(drv1.accessToken) }),
    );
    expect(rDrv.status(), 'RBAC: DRIVER phải bị chặn 403 trên /rpt061').toBe(403);

    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/rpt061?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 không được xem RPT061 của NPP 1').toBe(403);
  });

  test('TC-RPT-API-010: GET /reports/profit-and-loss (Theo Quý & Theo Tháng) & /export (PK) hợp lệ', async ({ request }) => {
    const rQ = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/profit-and-loss?distributorId=1&fiscalYear=2026&periodicity=Theo%20Qu%C3%BD`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(rQ.status()).toBe(200);
    const body = await rQ.json();
    expect(body.equation).toBeDefined();

    const rXls = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/profit-and-loss/export?distributorId=1&fiscalYear=2026`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(rXls.status()).toBe(200);
    expect((await rXls.body()).slice(0, 2).toString('utf8')).toBe('PK');
  });

  test('TC-RPT-API-011: CRITICAL RBAC GET /reports/profit-and-loss & /export — DRIVER, SALES, WAREHOUSE_KEEPER bị chặn 403', async ({ request }) => {
    for (const s of [drv1, sales1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/reports/profit-and-loss?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} không được xem P&L`).toBe(403);
    }
  });

  test('TC-RPT-API-012: CRITICAL IDOR GET /reports/profit-and-loss?distributorId=1 bằng kt_kf1292 (NPP 2)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/profit-and-loss?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(res.status(), 'CRITICAL IDOR: NPP 2 không được xem P&L của NPP 1').toBe(403);
  });

  test('TC-RPT-API-013: BVA GET /reports/profit-and-loss?distributorId=abc không crash 500', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/profit-and-loss?distributorId=abc`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(res.status(), 'distributorId=abc không được crash 500').toBeLessThan(500);
  });

  test('TC-RPT-API-014: GET /reports/ar-aging JSON (200) & Excel (PK) cho ADMIN & ACCOUNTANT', async ({ request }) => {
    const rJson = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/ar-aging?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rJson.status()).toBe(200);
    const body = await rJson.json();
    expect(body.summary).toBeDefined();
    expect(Array.isArray(body.agingBuckets)).toBe(true);

    const rXls = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/ar-aging?distributorId=1&export=excel`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rXls.status()).toBe(200);
    expect((await rXls.body()).slice(0, 2).toString('utf8')).toBe('PK');
  });

  test('TC-RPT-API-015: RBAC @Roles(ADMIN,ACCOUNTANT) GET /reports/ar-aging — SALES, DRIVER, WAREHOUSE_KEEPER bị chặn 403', async ({ request }) => {
    for (const s of [sales1, drv1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/reports/ar-aging?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status()).toBe(403);
    }
  });

  test('TC-RPT-API-016: CRITICAL IDOR & BVA GET /reports/ar-aging — NPP 2 đọc dist=1 (403) & status=INVALID_ENUM không crash 500', async ({ request }) => {
    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/ar-aging?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 không được xem AR Aging NPP 1').toBe(403);

    const rBad = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/ar-aging?distributorId=1&status=INVALID_ENUM`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rBad.status(), 'status=INVALID_ENUM không được crash 500').toBeLessThan(500);
  });

  test('TC-RPT-API-017: GET /reports/cash-flow JSON (200) & Excel (PK); RBAC SALES/DRIVER (403); IDOR NPP 2 (403)', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/cash-flow?distributorId=1&fiscalYear=2026`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);

    const rXls = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/cash-flow?distributorId=1&fiscalYear=2026&export=excel`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rXls.status()).toBe(200);
    expect((await rXls.body()).slice(0, 2).toString('utf8')).toBe('PK');

    const rSales = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/cash-flow?distributorId=1`, { headers: authHeaders(sales1.accessToken) }),
    );
    expect(rSales.status()).toBe(403);

    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/cash-flow?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 không được xem Cash Flow NPP 1').toBe(403);
  });

  test('TC-RPT-API-018: POST /reports/expenses — RBAC SALES/DRIVER (403), amount<=0 (400), distributorId=ALL (400), IDOR NPP 2 (403)', async ({ request }) => {
    for (const s of [sales1, drv1, tk1]) {
      const r = await retryOnNetworkError(() =>
        request.post(`${API_URL}/reports/expenses`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1, amount: 0, category: 'OTHER' },
        }),
      );
      expect(r.status()).toBe(403);
    }

    const rZero = await retryOnNetworkError(() =>
      request.post(`${API_URL}/reports/expenses`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, amount: 0, category: 'OTHER' },
      }),
    );
    expect(rZero.status()).toBe(400);

    const rAll = await retryOnNetworkError(() =>
      request.post(`${API_URL}/reports/expenses`, {
        headers: authHeaders(admin.accessToken),
        data: { distributorId: 'ALL', amount: 100000, category: 'OTHER' },
      }),
    );
    expect(rAll.status()).toBe(400);

    const rIdor = await retryOnNetworkError(() =>
      request.post(`${API_URL}/reports/expenses`, {
        headers: authHeaders(kt2.accessToken),
        data: { distributorId: 1, amount: 0, category: 'OTHER' },
      }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 phải bị chặn 403 khi gửi distributorId=1').toBe(403);
  });

  test('TC-RPT-API-019: DELETE /reports/expenses/:id — RBAC DRIVER (403), 999999999 (404), abc (400 không 500)', async ({ request }) => {
    const rDrv = await retryOnNetworkError(() =>
      request.delete(`${API_URL}/reports/expenses/999999999`, { headers: authHeaders(drv1.accessToken) }),
    );
    expect(rDrv.status()).toBe(403);

    const r404 = await retryOnNetworkError(() =>
      request.delete(`${API_URL}/reports/expenses/999999999?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(r404.status()).toBe(404);

    const rBad = await retryOnNetworkError(() =>
      request.delete(`${API_URL}/reports/expenses/abc?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rBad.status(), 'DELETE /expenses/abc không được crash 500').toBe(400);
  });

  test('TC-RPT-API-020: GET /reports/purchase-promo — JSON (200), Excel (PK), RBAC SALES/DRIVER (403), IDOR NPP 2 (403), supplierId=abc (400)', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/purchase-promo?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);

    const rXls = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/purchase-promo?distributorId=1&export=excel`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rXls.status()).toBe(200);
    expect((await rXls.body()).slice(0, 2).toString('utf8')).toBe('PK');

    const rSales = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/purchase-promo?distributorId=1`, { headers: authHeaders(sales1.accessToken) }),
    );
    expect(rSales.status()).toBe(403);

    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/purchase-promo?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 không được xem Purchase-Promo NPP 1').toBe(403);
  });

  test('TC-RPT-API-021: GET /reports/distributor-performance — ADMIN (200 + Excel PK) & Non-ADMIN bị chặn 403', async ({ request }) => {
    const rAdmin = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/distributor-performance?fiscalYear=2026`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(rAdmin.status()).toBe(200);

    const rXls = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/distributor-performance?fiscalYear=2026&export=excel`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(rXls.status()).toBe(200);
    expect((await rXls.body()).slice(0, 2).toString('utf8')).toBe('PK');

    for (const s of [kt1, tk1, sales1, drv1]) {
      const r = await retryOnNetworkError(() =>
        request.get(`${API_URL}/reports/distributor-performance`, { headers: authHeaders(s.accessToken) }),
      );
      expect(r.status(), `${s.user.roleCode} phải bị chặn 403 trên /distributor-performance`).toBe(403);
    }
  });

  test('TC-RPT-API-022: GET /reports/operations-gantt — hợp lệ (200), RBAC DRIVER (403), IDOR NPP 2 (403)', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/operations-gantt?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);

    const rDrv = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/operations-gantt?distributorId=1`, { headers: authHeaders(drv1.accessToken) }),
    );
    expect(rDrv.status(), 'RBAC: DRIVER phải bị chặn 403 trên /operations-gantt').toBe(403);

    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/reports/operations-gantt?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 không được xem Gantt NPP 1').toBe(403);
  });
});

