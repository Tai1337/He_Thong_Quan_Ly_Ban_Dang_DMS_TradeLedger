import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/rpt-env';

test.describe('BATCH-010 API — Payments, VietQR, Webhooks (SePay/PayOS), Sandbox Exposure & Manual Confirm (Zero DB Mutation)', () => {
  let admin: ApiLoginSession;
  let kt1: ApiLoginSession;
  let tk1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;
  let sampleOrderCode = '';

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    kt1 = await apiLogin(request, 'accountant');
    tk1 = await apiLogin(request, 'warehouse');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');

    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/sales-orders?distributorId=1&limit=3`, { headers: authHeaders(kt1.accessToken) }),
    );
    if (res.ok()) {
      const body = await res.json();
      if (Array.isArray(body.data) && body.data.length > 0) {
        sampleOrderCode = String(body.data[0].orderCode || '');
      }
    }
  });

  test.afterAll(async ({ request }) => {
    await Promise.all([
      apiLogout(request, admin?.accessToken),
      apiLogout(request, kt1?.accessToken),
      apiLogout(request, tk1?.accessToken),
      apiLogout(request, sales1?.accessToken),
      apiLogout(request, drv1?.accessToken),
    ]);
  });

  test('TC-RPT-API-023: GET /payments/orders/NON-EXISTENT-999999 trả 404 (không 500)', async ({ request }) => {
    const res = await retryOnNetworkError(() => request.get(`${API_URL}/payments/orders/NON-EXISTENT-999999`));
    expect(res.status()).toBe(404);
  });

  test('TC-RPT-API-024: GET /payments/orders/:orderCode với ký tự đặc biệt / XSS trả 404 (không 500)', async ({ request }) => {
    const res = await retryOnNetworkError(() => request.get(`${API_URL}/payments/orders/${encodeURIComponent('<script>alert(1)</script>')}`));
    expect(res.status()).toBe(404);
  });

  test('TC-RPT-API-025: SECURITY — Kiểm tra GET /payments/orders/:orderCode trên Staging không lộ sandboxEnabled=true công khai', async ({ request }) => {
    if (!sampleOrderCode) {
      const r = await retryOnNetworkError(() => request.post(`${API_URL}/payments/sandbox/confirm/NON-EXISTENT-999999`));
      expect(r.status(), 'CRITICAL: Sandbox payment đang mở công khai trên Staging!').toBe(403);
      return;
    }
    const res = await retryOnNetworkError(() => request.get(`${API_URL}/payments/orders/${encodeURIComponent(sampleOrderCode)}`));
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(
      body?.data?.sandboxEnabled,
      'CRITICAL SECURITY: PAYMENT_SANDBOX_MODE mặc định TRUE khiến sandboxEnabled=true công khai trên Staging!',
    ).toBe(false);
  });

  test('TC-RPT-API-026: POST /payments/orders/NON-EXISTENT-999999/regenerate-vietqr trả 404', async ({ request }) => {
    const res = await retryOnNetworkError(() => request.post(`${API_URL}/payments/orders/NON-EXISTENT-999999/regenerate-vietqr`));
    expect(res.status()).toBe(404);
  });

  test('TC-RPT-API-027: POST /payments/orders/%20%20/regenerate-vietqr (khoảng trắng) trả 404 không 500', async ({ request }) => {
    const res = await retryOnNetworkError(() => request.post(`${API_URL}/payments/orders/%20%20/regenerate-vietqr`));
    expect(res.status()).toBeLessThan(500);
  });

  test('TC-RPT-API-028: POST /payments/webhooks/sepay — thiếu Authorization header phải bị chặn 401', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/payments/webhooks/sepay`, {
        data: { transferType: 'in', content: 'NON-EXISTENT', transferAmount: 100000 },
      }),
    );
    expect(res.status(), 'SePay webhook thiếu API key phải trả 401').toBe(401);
  });

  test('TC-RPT-API-029: POST /payments/webhooks/sepay — sai API key giả mạo phải bị chặn 401', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/payments/webhooks/sepay`, {
        headers: { Authorization: 'Apikey FAKE_KEY_123456' },
        data: { transferType: 'in', content: 'NON-EXISTENT', transferAmount: 100000 },
      }),
    );
    expect(res.status(), 'SePay webhook sai API key phải trả 401').toBe(401);
  });

  test('TC-RPT-API-030: POST /payments/webhooks/sepay — body rỗng không crash 500', async ({ request }) => {
    const res = await retryOnNetworkError(() => request.post(`${API_URL}/payments/webhooks/sepay`, { data: {} }));
    expect(res.status()).toBeLessThan(500);
  });

  test('TC-RPT-API-031: POST /payments/webhooks/sepay — header Bearer sai định dạng bị chặn 401', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/payments/webhooks/sepay`, {
        headers: { Authorization: 'Bearer invalid-token' },
        data: { transferType: 'in', content: 'SO-999999', transferAmount: 50000 },
      }),
    );
    expect(res.status()).toBe(401);
  });

  test('TC-RPT-API-032: POST /payments/webhooks/payos — thiếu signature bị chặn 401', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/payments/webhooks/payos`, {
        data: { data: { description: 'NON-EXISTENT', amount: 100000 } },
      }),
    );
    expect(res.status(), 'PayOS webhook thiếu signature phải trả 401').toBe(401);
  });

  test('TC-RPT-API-033: POST /payments/webhooks/payos — chữ ký HMAC giả mạo bị chặn 401', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/payments/webhooks/payos`, {
        data: { signature: 'deadbeef1234567890', data: { description: 'NON-EXISTENT', amount: 100000 } },
      }),
    );
    expect(res.status(), 'PayOS webhook sai HMAC signature phải trả 401').toBe(401);
  });

  test('TC-RPT-API-034: POST /payments/webhooks/payos — body rỗng không crash 500', async ({ request }) => {
    const res = await retryOnNetworkError(() => request.post(`${API_URL}/payments/webhooks/payos`, { data: {} }));
    expect(res.status()).toBeLessThan(500);
  });

  test('TC-RPT-API-035: CRITICAL SECURITY — POST /payments/sandbox/confirm/NON-EXISTENT-999999 phải bị tắt (403) trên Staging', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/payments/sandbox/confirm/NON-EXISTENT-999999`),
    );
    expect(
      res.status(),
      'CRITICAL SECURITY: POST /payments/sandbox/confirm đang mở công khai (trả 404 tìm đơn thay vì 403 chặn Sandbox)!',
    ).toBe(403);
  });

  test('TC-RPT-API-036: POST /payments/sandbox/confirm với ký tự đặc biệt không crash 500', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/payments/sandbox/confirm/${encodeURIComponent('INVALID@#$')}`),
    );
    expect(res.status()).toBeLessThan(500);
  });

  test('TC-RPT-API-037: RBAC POST /payments/admin/confirm/NON-EXISTENT — SALES, DRIVER, WAREHOUSE_KEEPER bị chặn 403', async ({ request }) => {
    for (const s of [sales1, drv1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/payments/admin/confirm/NON-EXISTENT-999999`, {
          headers: authHeaders(s.accessToken),
          data: { note: 'Unauthorized' },
        }),
      );
      expect(res.status(), `${s.user.roleCode} phải bị chặn 403 trên /payments/admin/confirm`).toBe(403);
    }
  });

  test('TC-RPT-API-038: POST /payments/admin/confirm/NON-EXISTENT-999999 — ADMIN & ACCOUNTANT nhận 404 chuẩn (không 500)', async ({ request }) => {
    for (const s of [admin, kt1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/payments/admin/confirm/NON-EXISTENT-999999`, {
          headers: authHeaders(s.accessToken),
          data: { note: 'QA safe non-existent check' },
        }),
      );
      expect(res.status()).toBe(404);
    }
  });
});

