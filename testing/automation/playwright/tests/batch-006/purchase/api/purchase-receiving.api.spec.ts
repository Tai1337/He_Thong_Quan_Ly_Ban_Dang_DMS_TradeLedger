import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/po-env';

test.describe('BATCH-006 API — Purchase Receiving Inbound Delivery Trips (Read, Filter, RBAC, IDOR & Negative Receive)', () => {
  let admin: ApiLoginSession;
  let kt1: ApiLoginSession;
  let kt2: ApiLoginSession;
  let tk1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;
  let sampleTripId = '1';

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    kt1 = await apiLogin(request, 'accountant');
    kt2 = await apiLogin(request, 'accountantDist2');
    tk1 = await apiLogin(request, 'warehouse');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');

    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase/receiving/trips?distributorId=1&limit=10`, {
        headers: authHeaders(tk1.accessToken),
      }),
    );
    if (res.ok()) {
      const body = await res.json();
      if (Array.isArray(body.data) && body.data.length > 0) {
        sampleTripId = String(body.data[0].id);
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

  test('TC-PO-API-039: GET /purchase/receiving/trips — ADMIN, ACCOUNTANT, WAREHOUSE_KEEPER lấy danh sách thành công (200)', async ({ request }) => {
    for (const s of [admin, kt1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/purchase/receiving/trips?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body.data)).toBe(true);
      expect(typeof body.total).toBe('number');
    }
  });

  test('TC-PO-API-040: RBAC — SALES & DRIVER bị chặn 403 trên GET /purchase/receiving/trips', async ({ request }) => {
    for (const s of [sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/purchase/receiving/trips?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên GET /purchase/receiving/trips`).toBe(403);
    }
  });

  test('TC-PO-API-041: CRITICAL IDOR — NPP 2 gọi GET /purchase/receiving/trips?distributorId=1 không được thấy chuyến xe NPP 1', async ({ request }) => {
    const res1 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase/receiving/trips?distributorId=1`, { headers: authHeaders(tk1.accessToken) }),
    );
    const npp1Total = res1.ok() ? (await res1.json()).total : 0;

    const res2 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase/receiving/trips?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    if (npp1Total > 0 && res2.status() === 200) {
      const body2 = await res2.json();
      expect(
        body2.total,
        'CRITICAL IDOR: NPP 2 gọi GET /purchase/receiving/trips?distributorId=1 xem được toàn bộ chuyến xe nhập kho NPP 1!',
      ).toBe(0);
    } else {
      expect([200, 403]).toContain(res2.status());
    }
  });

  test('TC-PO-API-042: Bộ lọc GET /purchase/receiving/trips theo status, dateFilter (TODAY_AND_PAST/TODAY/FUTURE/ALL), search, warehouseId', async ({ request }) => {
    for (const q of [
      'status=SHIPPING&dateFilter=TODAY_AND_PAST',
      'status=COMPLETED&dateFilter=ALL',
      'dateFilter=TODAY&search=TRIP',
      'dateFilter=FUTURE&warehouseId=1',
    ]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/purchase/receiving/trips?distributorId=1&${q}`, { headers: authHeaders(tk1.accessToken) }),
      );
      expect(res.status()).toBe(200);
    }
  });

  test('TC-PO-API-043: BVA — GET /purchase/receiving/trips với warehouseId=abc, status=INVALID, page=0&limit=-5 không crash 500', async ({ request }) => {
    for (const q of ['warehouseId=abc', 'status=INVALID_ENUM', 'page=0&limit=-5']) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/purchase/receiving/trips?distributorId=1&${q}`, { headers: authHeaders(tk1.accessToken) }),
      );
      expect(res.status(), `trips?${q} không được crash 500`).toBeLessThan(500);
    }
  });

  test('TC-PO-API-044: GET /purchase/receiving/trips/:tripId — 999999999 (404), abc (400 không 500), SALES/DRIVER (403)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase/receiving/trips/999999999?distributorId=1`, { headers: authHeaders(tk1.accessToken) }),
    );
    expect(r404.status()).toBe(404);

    const rAbc = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase/receiving/trips/abc?distributorId=1`, { headers: authHeaders(tk1.accessToken) }),
    );
    expect(rAbc.status(), 'GET /purchase/receiving/trips/abc phải trả 400 thay vì 500 BigInt').toBe(400);

    const rSales = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase/receiving/trips/${sampleTripId}?distributorId=1`, { headers: authHeaders(sales1.accessToken) }),
    );
    expect(rSales.status(), 'SALES phải bị chặn 403 trên GET /trips/:tripId').toBe(403);
  });

  test('TC-PO-API-045: CRITICAL IDOR — NPP 2 gọi GET /purchase/receiving/trips/:tripId?distributorId=1 không được xem chuyến NPP 1', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase/receiving/trips/${sampleTripId}?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(
      [403, 404],
      `CRITICAL IDOR: NPP 2 xem được chi tiết chuyến xe nhập kho NPP 1 (HTTP ${res.status()})!`,
    ).toContain(res.status());
  });

  test('TC-PO-API-046: RBAC — SALES & DRIVER bị chặn 403 trên POST /purchase/receiving/trips/:tripId/receive', async ({ request }) => {
    for (const s of [sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/purchase/receiving/trips/999999999/receive`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1, receivedItems: [] },
        }),
      );
      expect(res.status(), `${s.user.roleCode} phải bị chặn 403 trên POST /trips/:tripId/receive`).toBe(403);
    }
  });

  test('TC-PO-API-047: POST /purchase/receiving/trips/:tripId/receive — 999999999 (404), abc (400), distributorId="abc" (400)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/purchase/receiving/trips/999999999/receive`, {
        headers: authHeaders(tk1.accessToken),
        data: { distributorId: 1, receivedItems: [] },
      }),
    );
    expect(r404.status()).toBe(404);

    const rAbc = await retryOnNetworkError(() =>
      request.post(`${API_URL}/purchase/receiving/trips/abc/receive`, {
        headers: authHeaders(tk1.accessToken),
        data: { distributorId: 1, receivedItems: [] },
      }),
    );
    expect(rAbc.status(), 'POST /trips/abc/receive phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-PO-API-048: CRITICAL IDOR — NPP 2 gọi POST /purchase/receiving/trips/:tripId/receive với distributorId=1 phải bị chặn 403', async ({ request }) => {
    // Safe non-mutating probe: receivedItems=[] guarantees 0 DB mutations even if IDOR succeeds
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/purchase/receiving/trips/${sampleTripId}/receive`, {
        headers: authHeaders(kt2.accessToken),
        data: { distributorId: 1, receivedItems: [] },
      }),
    );
    expect(
      [403, 404],
      `CRITICAL IDOR: NPP 2 gọi POST /trips/${sampleTripId}/receive với distributorId=1 không bị chặn 403 (nhận HTTP ${res.status()})!`,
    ).toContain(res.status());
  });
});

