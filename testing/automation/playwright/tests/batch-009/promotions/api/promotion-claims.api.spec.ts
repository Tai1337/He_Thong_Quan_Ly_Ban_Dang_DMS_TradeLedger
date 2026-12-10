import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/promo-env';

test.describe('BATCH-009 API — Promotion Claims Recovery & Approval (Safe / RBAC / IDOR — Zero DB Mutation)', () => {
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

  test('TC-PRM-API-025: GET /promotions/claims/preview — hợp lệ (200), distributorId=ALL (400), distributorId=abc (400 không 500)', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims/preview?distributorId=1&claimMonth=2026-01`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(rOk.status()).toBe(200);
    const body = await rOk.json();
    expect(body.windowInfo).toBeDefined();
    expect(Array.isArray(body.eligibleOrders)).toBe(true);

    const rAll = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims/preview?distributorId=ALL`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(rAll.status()).toBe(400);

    const rBad = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims/preview?distributorId=abc`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rBad.status(), 'distributorId=abc không được crash 500').toBe(400);
  });

  test('TC-PRM-API-026: RBAC GET /promotions/claims/preview — SALES, DRIVER, WAREHOUSE_KEEPER bị chặn 403', async ({ request }) => {
    for (const s of [sales1, drv1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/promotions/claims/preview?distributorId=1`, { headers: authHeaders(s.accessToken) }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên /claims/preview`).toBe(403);
    }
  });

  test('TC-PRM-API-027: CRITICAL IDOR GET /promotions/claims/preview?distributorId=1 bằng kt_kf1292 (NPP 2)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims/preview?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(res.status(), 'CRITICAL IDOR: NPP 2 không được preview doanh số thu hồi KM của NPP 1').toBe(403);
  });

  test('TC-PRM-API-028: GET /promotions/claims/available-balance — hợp lệ (200), ALL (200 rỗng), abc (400 không 500)', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims/available-balance?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);
    const body = await rOk.json();
    expect(typeof body.totalRemainingCash).toBe('number');

    const rAll = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims/available-balance?distributorId=ALL`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(rAll.status()).toBe(200);

    const rBad = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims/available-balance?distributorId=abc`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rBad.status(), 'available-balance?distributorId=abc không được crash 500').toBe(400);
  });

  test('TC-PRM-API-029: RBAC & IDOR GET /promotions/claims/available-balance — DRIVER/SALES (403) & NPP 2 xem dist=1 (403)', async ({ request }) => {
    const rDrv = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims/available-balance?distributorId=1`, { headers: authHeaders(drv1.accessToken) }),
    );
    expect(rDrv.status(), 'RBAC: DRIVER phải bị chặn 403').toBe(403);

    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims/available-balance?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 không được xem số dư KM của NPP 1').toBe(403);
  });

  test('TC-PRM-API-030: GET /promotions/claims — hợp lệ (200) & BVA status=INVALID_ENUM không crash 500', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);
    expect(Array.isArray(await rOk.json())).toBe(true);

    const rBad = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims?distributorId=1&status=INVALID_ENUM`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rBad.status(), 'status=INVALID_ENUM không được crash 500').toBeLessThan(500);
  });

  test('TC-PRM-API-031: RBAC & IDOR GET /promotions/claims — SALES/DRIVER (403) & NPP 2 đọc dist=1 (403)', async ({ request }) => {
    const rSales = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims?distributorId=1`, { headers: authHeaders(sales1.accessToken) }),
    );
    expect(rSales.status(), 'RBAC: SALES phải bị chặn 403 trên GET /claims').toBe(403);

    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/promotions/claims?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 không được đọc danh sách phiếu thu hồi NPP 1').toBe(403);
  });

  test('TC-PRM-API-032: POST /promotions/claims — RBAC SALES/DRIVER/WAREHOUSE_KEEPER (403) & kỳ rỗng 2020-01 trả 400 (an toàn)', async ({ request }) => {
    const rEmptyMonth = await retryOnNetworkError(() =>
      request.post(`${API_URL}/promotions/claims`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, claimMonth: '2020-01', allowOverride: true },
      }),
    );
    expect(rEmptyMonth.status()).toBe(400);

    for (const s of [sales1, drv1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/promotions/claims`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1, claimMonth: '2020-01', allowOverride: false },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên POST /claims`).toBe(403);
    }
  });

  test('TC-PRM-API-033: CRITICAL IDOR POST /promotions/claims — NPP 2 gửi distributorId=1 (safe claimMonth=2020-01) bị chặn 403', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/promotions/claims`, {
        headers: authHeaders(kt2.accessToken),
        data: { distributorId: 1, claimMonth: '2020-01', allowOverride: false },
      }),
    );
    expect(res.status(), 'CRITICAL IDOR: NPP 2 phải bị chặn 403 khi lập claim cho NPP 1').toBe(403);
  });

  test('TC-PRM-API-034: PATCH /claims/:id/approve & /reject — Non-ADMIN (403), ADMIN 999999999 (404), reject thiếu reason (400), abc (400 không 500)', async ({ request }) => {
    for (const s of [kt1, sales1, drv1]) {
      const rApp = await retryOnNetworkError(() =>
        request.patch(`${API_URL}/promotions/claims/999999999/approve`, { headers: authHeaders(s.accessToken), data: {} }),
      );
      expect(rApp.status()).toBe(403);

      const rRej = await retryOnNetworkError(() =>
        request.patch(`${API_URL}/promotions/claims/999999999/reject`, {
          headers: authHeaders(s.accessToken),
          data: { reason: 'Test' },
        }),
      );
      expect(rRej.status()).toBe(403);
    }

    const rApp404 = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/promotions/claims/999999999/approve`, { headers: authHeaders(admin.accessToken), data: {} }),
    );
    expect(rApp404.status()).toBe(404);

    const rRejNoReason = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/promotions/claims/999999999/reject`, {
        headers: authHeaders(admin.accessToken),
        data: { reason: '   ' },
      }),
    );
    expect(rRejNoReason.status()).toBe(400);

    const rBadId = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/promotions/claims/abc/approve`, { headers: authHeaders(admin.accessToken), data: {} }),
    );
    expect(rBadId.status(), 'claims/abc/approve không được crash 500').toBe(400);
  });
});

