import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/dlv-env';

test.describe('BATCH-008 API — Delivery Trips Read, Filter, Drivers, Optimizer Health, Batch, Manifest, Map & Return Summary', () => {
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
      request.get(`${API_URL}/delivery-trips?distributorId=1&limit=10`, { headers: authHeaders(kt1.accessToken) }),
    );
    if (res.ok()) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        sampleTripId = String(json.data[0].id);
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

  test('TC-DLV-API-001: Từ chối GET /delivery-trips & /dispatchable-orders khi chưa đăng nhập (401)', async ({ request }) => {
    const r1 = await retryOnNetworkError(() => request.get(`${API_URL}/delivery-trips`));
    expect(r1.status()).toBe(401);
    const r2 = await retryOnNetworkError(() => request.get(`${API_URL}/delivery-trips/dispatchable-orders`));
    expect(r2.status()).toBe(401);
  });

  test('TC-DLV-API-002: Từ chối GET /drivers/availability & /optimizer/health khi chưa đăng nhập (401)', async ({ request }) => {
    const r1 = await retryOnNetworkError(() => request.get(`${API_URL}/delivery-trips/drivers/availability`));
    expect(r1.status()).toBe(401);
    const r2 = await retryOnNetworkError(() => request.get(`${API_URL}/delivery-trips/optimizer/health`));
    expect(r2.status()).toBe(401);
  });

  test('TC-DLV-API-003: GET /delivery-trips — ADMIN, ACCOUNTANT, WAREHOUSE_KEEPER, DRIVER đọc danh sách hợp lệ', async ({ request }) => {
    for (const s of [admin, kt1, tk1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/delivery-trips?distributorId=1&page=1&limit=10`, {
          headers: authHeaders(s.accessToken),
        }),
      );
      expect(res.status(), `${s.user.roleCode} phải đọc được /delivery-trips`).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body.data)).toBe(true);
      expect(typeof body.total).toBe('number');
    }
  });

  test('TC-DLV-API-004: Alias GET /delivery hoạt động tương đương GET /delivery-trips', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery?distributorId=1&limit=5`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(typeof body.total).toBe('number');
  });

  test('TC-DLV-API-005: RBAC — SALES không có quyền delivery_trips:view phải bị chặn 403 trên GET /delivery-trips', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips?distributorId=1`, { headers: authHeaders(sales1.accessToken) }),
    );
    expect(res.status(), 'CRITICAL RBAC: SALES phải bị chặn 403 trên GET /delivery-trips').toBe(403);
  });

  test('TC-DLV-API-006: CRITICAL IDOR — kt_kf1292 (NPP 2) gọi GET /delivery-trips (mặc định hoặc ?distributorId=1) không được lộ chuyến NPP 1', async ({ request }) => {
    const rDefault = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips?limit=5`, { headers: authHeaders(kt2.accessToken) }),
    );
    const rDist1 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips?distributorId=1&limit=5`, { headers: authHeaders(kt2.accessToken) }),
    );
    if (rDist1.status() === 200) {
      const b1 = await rDist1.json();
      const bDef = rDefault.ok() ? await rDefault.json() : { data: [] };
      const dist1Trips = (b1.data || []).filter((t: any) => String(t.id) === sampleTripId);
      expect(
        dist1Trips.length === 0 && (bDef.data || []).every((t: any) => String(t.id) !== sampleTripId),
        `CRITICAL IDOR: NPP 2 xem được chuyến xe NPP 1 (${sampleTripId})`,
      ).toBe(true);
    } else {
      expect(rDist1.status()).toBe(403);
    }
  });

  test('TC-DLV-API-007: Bộ lọc GET /delivery-trips theo status, tripType=OUTBOUND/INBOUND, search', async ({ request }) => {
    const queries = [
      'distributorId=1&status=COMPLETED&limit=5',
      'distributorId=1&tripType=OUTBOUND&limit=5',
      'distributorId=1&tripType=INBOUND&limit=5',
      'distributorId=1&search=TRIP&limit=5',
    ];
    for (const q of queries) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/delivery-trips?${q}`, { headers: authHeaders(kt1.accessToken) }),
      );
      expect(res.status(), `Query ${q} phải trả 200`).toBe(200);
    }
  });

  test('TC-DLV-API-008: BVA — GET /delivery-trips với warehouseId=abc, distributorId=abc, status=INVALID, page=0&limit=-5 không crash 500', async ({ request }) => {
    const badQueries = [
      'distributorId=1&warehouseId=abc',
      'distributorId=abc',
      'distributorId=1&status=INVALID_ENUM',
      'distributorId=1&page=0&limit=-5',
    ];
    for (const q of badQueries) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/delivery-trips?${q}`, { headers: authHeaders(kt1.accessToken) }),
      );
      expect(res.status(), `Query ${q} không được crash HTTP 500`).toBeLessThan(500);
    }
  });

  test('TC-DLV-API-009: GET /delivery-trips/dispatchable-orders — hợp lệ (200), SALES/DRIVER bị chặn (403), IDOR NPP 2 (403)', async ({ request }) => {
    const okRes = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/dispatchable-orders?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(okRes.status()).toBe(200);
    const body = await okRes.json();
    expect(Array.isArray(body.data)).toBe(true);

    const rSales = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/dispatchable-orders?distributorId=1`, { headers: authHeaders(sales1.accessToken) }),
    );
    expect(rSales.status(), 'RBAC: SALES phải bị chặn 403').toBe(403);

    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/dispatchable-orders?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'IDOR: NPP 2 phải bị chặn 403').toBe(403);
  });

  test('TC-DLV-API-010: BVA — GET /delivery-trips/dispatchable-orders?warehouseId=abc & distributorId=ALL không crash 500', async ({ request }) => {
    const rAll = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/dispatchable-orders?distributorId=ALL`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(rAll.status()).toBe(200);
    const rBad = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/dispatchable-orders?distributorId=1&warehouseId=abc`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(rBad.status(), 'warehouseId=abc không được crash 500').toBe(400);
  });

  test('TC-DLV-API-011: GET /delivery-trips/drivers/availability — hợp lệ (200), distributorId=ALL không crash 500 BigInt("ALL")', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/drivers/availability?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);
    const body = await rOk.json();
    expect(Array.isArray(body.data)).toBe(true);

    const rAll = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/drivers/availability?distributorId=ALL`, { headers: authHeaders(admin.accessToken) }),
    );
    expect(rAll.status(), 'BUG BigInt("ALL"): /drivers/availability?distributorId=ALL không được crash 500').toBeLessThan(500);
  });

  test('TC-DLV-API-012: RBAC & IDOR GET /delivery-trips/drivers/availability — SALES (403), NPP 2 xem NPP 1 (403)', async ({ request }) => {
    const rSales = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/drivers/availability?distributorId=1`, { headers: authHeaders(sales1.accessToken) }),
    );
    expect(rSales.status(), 'RBAC: SALES phải bị chặn 403').toBe(403);

    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/drivers/availability?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'IDOR: NPP 2 phải bị chặn 403').toBe(403);
  });

  test('TC-DLV-API-013: GET /delivery-trips/optimizer/health trả JSON chuẩn (online, url) & chặn SALES (403)', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/optimizer/health`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);
    const body = await rOk.json();
    expect(typeof body.online).toBe('boolean');

    const rSales = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/optimizer/health`, { headers: authHeaders(sales1.accessToken) }),
    );
    expect(rSales.status(), 'RBAC: SALES phải bị chặn 403').toBe(403);
  });

  test('TC-DLV-API-014: GET /delivery-trips/batch — hợp lệ, ids rỗng, ids=sample,999999999 không sập, ids=abc (400)', async ({ request }) => {
    const rEmpty = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/batch?ids=&distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rEmpty.status()).toBe(200);

    const rMixed = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/batch?ids=${sampleTripId},999999999&distributorId=1`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(rMixed.status(), 'Batch không được sập toàn bộ khi 1 ID không tồn tại').toBe(200);

    const rBad = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/batch?ids=abc&distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rBad.status(), 'ids=abc phải trả 400 (không 500)').toBe(400);
  });

  test('TC-DLV-API-015: CRITICAL IDOR GET /delivery-trips/batch?ids=<id1>&distributorId=1 bằng NPP 2', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/batch?ids=${sampleTripId}&distributorId=1`, {
        headers: authHeaders(kt2.accessToken),
      }),
    );
    expect(res.status(), 'CRITICAL IDOR: NPP 2 phải bị chặn 403 khi batch read chuyến NPP 1').toBe(403);
  });

  test('TC-DLV-API-016: GET /delivery-trips/:id hợp lệ trả đủ orders, summary, driver, warehouse', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/${sampleTripId}?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(String(body.id)).toBe(sampleTripId);
    expect(Array.isArray(body.orders)).toBe(true);
    expect(body.summary).toBeDefined();
  });

  test('TC-DLV-API-017: GET /delivery-trips/:id — 999999999 trả 404, id=abc trả 400 (không 500)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/999999999?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(r404.status()).toBe(404);
    const rBad = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/abc?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rBad.status(), 'id=abc phải trả 400 (không 500)').toBe(400);
  });

  test('TC-DLV-API-018: RBAC & IDOR GET /delivery-trips/:id — SALES (403) & NPP 2 xem chuyến NPP 1 (403)', async ({ request }) => {
    const rSales = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/${sampleTripId}?distributorId=1`, { headers: authHeaders(sales1.accessToken) }),
    );
    expect(rSales.status(), 'RBAC: SALES phải bị chặn 403').toBe(403);

    const rIdor = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/${sampleTripId}?distributorId=1`, { headers: authHeaders(kt2.accessToken) }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 phải bị chặn 403').toBe(403);
  });

  test('TC-DLV-API-019: GET /delivery-trips/:id/manifest — hợp lệ (200), 999999999 phải trả 404 (không 200 null), abc trả 400', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/${sampleTripId}/manifest?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);
    const r404 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/999999999/manifest?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(r404.status(), '999999999/manifest phải trả 404 (không trả 200 rỗng)').toBe(404);
    const rBad = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/abc/manifest?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rBad.status()).toBe(400);
  });

  test('TC-DLV-API-020: GET /delivery-trips/:id/map — hợp lệ (200), 999999999 phải trả 404 (không 200 rỗng), abc trả 400', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/${sampleTripId}/map?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rOk.status()).toBe(200);
    const r404 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/999999999/map?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(r404.status(), '999999999/map phải trả 404 (không trả 200 stops=[])').toBe(404);
    const rBad = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/abc/map?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rBad.status()).toBe(400);
  });

  test('TC-DLV-API-021: GET /delivery-trips/:id/return-summary — hợp lệ (200), 999999999 trả 404 (không 500 plain Error), abc trả 400', async ({ request }) => {
    const rOk = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/${sampleTripId}/return-summary?distributorId=1`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(rOk.status()).toBe(200);
    const r404 = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/999999999/return-summary?distributorId=1`, {
        headers: authHeaders(kt1.accessToken),
      }),
    );
    expect(r404.status(), '999999999/return-summary phải trả 404 (không 500 plain Error)').toBe(404);
    const rBad = await retryOnNetworkError(() =>
      request.get(`${API_URL}/delivery-trips/abc/return-summary?distributorId=1`, { headers: authHeaders(kt1.accessToken) }),
    );
    expect(rBad.status()).toBe(400);
  });

  test('TC-DLV-API-022: IDOR trên /manifest, /map, /return-summary — NPP 2 truy cập chuyến NPP 1 phải bị chặn 403', async ({ request }) => {
    for (const sub of ['manifest', 'map', 'return-summary']) {
      const res = await retryOnNetworkError(() =>
        request.get(`${API_URL}/delivery-trips/${sampleTripId}/${sub}?distributorId=1`, {
          headers: authHeaders(kt2.accessToken),
        }),
      );
      expect(res.status(), `CRITICAL IDOR: NPP 2 phải bị chặn 403 trên /${sub}`).toBe(403);
    }
  });
});

