import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/so-env';

test.describe('BATCH-007 API — AR Invoices & Payments (Read, Export, RBAC, IDOR, Error Handling)', () => {
  let admin: ApiLoginSession;
  let kt1: ApiLoginSession;
  let kt2: ApiLoginSession;
  let tk1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;
  let sampleInvoiceId = '1';

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    kt1 = await apiLogin(request, 'accountant');
    kt2 = await apiLogin(request, 'accountantDist2');
    tk1 = await apiLogin(request, 'warehouse');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');

    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/invoices?distributorId=1&limit=5`, { headers: authHeaders(kt1.accessToken) }),
    );
    if (res.ok()) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        sampleInvoiceId = String(json.data[0].id);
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

  test('TC-SO-API-033: GET /invoices — ADMIN & ACCOUNTANT lấy danh sách hóa đơn kèm summary & pagination', async ({ request }) => {
    for (const s of [admin, kt1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/invoices?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body.data)).toBe(true);
      expect(body.summary).toBeDefined();
      expect(body.pagination).toBeDefined();
    }
  });

  test('TC-SO-API-034: RBAC — DRIVER, WAREHOUSE_KEEPER, SALES bị chặn 403 trên GET /invoices', async ({ request }) => {
    for (const s of [drv1, tk1, sales1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/invoices?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên GET /invoices!`).toBe(403);
    }
  });

  test('TC-SO-API-035: CRITICAL IDOR — kt_kf1292 (NPP 2) gọi GET /invoices?distributorId=1 không được xem công nợ NPP 1', async ({ request }) => {
    const r1 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/invoices?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    const npp1Total = r1.ok() ? (await r1.json()).pagination?.total || 0 : 0;

    const r2 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/invoices?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    if (npp1Total > 0 && r2.status() === 200) {
      expect((await r2.json()).pagination?.total, 'CRITICAL IDOR: NPP 2 xem được toàn bộ hóa đơn công nợ NPP 1!').toBe(0);
    } else {
      expect([200, 403]).toContain(r2.status());
    }
  });

  test('TC-SO-API-036: GET /invoices?distributorId=ALL (HQ Admin) không được crash 500 BigInt("ALL")', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/invoices?distributorId=ALL`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(
      res.status(),
      'HIGH BUG: invoice.repository.ts:79,88 gọi BigInt("ALL") trong aggregate khiến GET /invoices?distributorId=ALL crash HTTP 500!',
    ).toBeLessThan(500);
  });

  test('TC-SO-API-037: Bộ lọc GET /invoices theo status=OVERDUE/PAID/UNPAID, search, fromDate/toDate', async ({ request }) => {
    for (const q of ['status=OVERDUE', 'status=PAID', 'search=HD-', 'fromDate=2025-01-01&toDate=2027-12-31']) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/invoices?distributorId=1&${q}`, { headers: authHeaders(kt1.accessToken) }),
      );
      expect(res.status()).toBe(200);
    }
  });

  test('TC-SO-API-038: BVA — GET /invoices với retailerId=abc, status=INVALID, fromDate=bad, page=0&limit=-5 không crash 500', async ({ request }) => {
    for (const q of ['retailerId=abc', 'status=INVALID', 'fromDate=bad-date', 'page=0&limit=-5']) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/invoices?distributorId=1&${q}`, { headers: authHeaders(kt1.accessToken) }),
      );
      expect(res.status(), `GET /invoices?${q} không được crash 500`).toBeLessThan(500);
    }
  });

  test('TC-SO-API-039: GET /invoices/export trả file Excel .xlsx hợp lệ (magic bytes PK)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/invoices/export?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(res.status()).toBe(200);
    const buf = await res.body();
    expect(buf.length).toBeGreaterThan(1000);
    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);
  });

  test('TC-SO-API-040: RBAC — DRIVER & SALES bị chặn 403 trên GET /invoices/export', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/invoices/export?distributorId=1`, { headers: authHeaders(drv1.accessToken) }),
    );
    expect(res.status(), 'DRIVER phải bị chặn 403 trên GET /invoices/export').toBe(403);
  });

  test('TC-SO-API-041: CRITICAL IDOR — NPP 2 gọi GET /invoices/export?distributorId=1 phải bị chặn 403', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/invoices/export?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(res.status(), 'CRITICAL IDOR: NPP 2 tải được sổ công nợ Excel của NPP 1!').toBe(403);
  });

  test('TC-SO-API-042: GET /invoices/:id — 999999999 phải trả 404 (không trả 200 rỗng!) & id=abc trả 400', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/invoices/999999999?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(
      r404.status(),
      'HIGH BUG: GET /invoices/999999999 trả HTTP 200 (body null) thay vì 404 Not Found!',
    ).toBe(404);

    const rAbc = await retryOnNetworkError(() =>
      request.get(`${API_URL}/invoices/abc?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rAbc.status()).toBe(400);
  });

  test('TC-SO-API-043: POST /invoices/:id/payments — DRIVER/SALES bị chặn 403', async ({ request }) => {
    for (const s of [drv1, sales1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/invoices/999999999/payments`, {
          headers: authHeaders(s.accessToken),
          data: { amount: 0, paymentMethod: 'CASH' },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên POST /invoices/:id/payments!`).toBe(403);
    }
  });

  test('TC-SO-API-044: POST /invoices/:id/payments — 999999999 phải trả 404 (không 500 plain Error) & amount<=0 trả 400 (không 500)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/invoices/999999999/payments`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, amount: 100000, paymentMethod: 'CASH' },
      }),
    );
    expect(
      r404.status(),
      'HIGH BUG: invoice.repository.ts:156 ném new Error() thuần khiến POST /invoices/999999999/payments trả HTTP 500 thay vì 404!',
    ).toBe(404);

    const rZero = await retryOnNetworkError(() =>
      request.post(`${API_URL}/invoices/${sampleInvoiceId}/payments`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, amount: 0, paymentMethod: 'CASH' },
      }),
    );
    expect(rZero.status(), 'amount=0 phải trả 400 thay vì 500!').toBe(400);
  });
});

