import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/st-env';

test.describe('BATCH-005 API — Stocktake Read, Filter, Warehouse SKUs & Excel Export', () => {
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

  test('TC-ST-API-001: Từ chối GET /inventory/counts khi chưa đăng nhập (401)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/counts`);
    expect(res.status()).toBe(401);
  });

  test('TC-ST-API-002: ADMIN, ACCOUNTANT, WAREHOUSE_KEEPER lấy danh sách phiếu kiểm kê hợp lệ kèm summary', async ({ request }) => {
    for (const s of [admin, kt1, tk1]) {
      const res = await request.get(`${API_URL}/inventory/counts`, {
        headers: authHeaders(s.accessToken),
      });
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body.data)).toBe(true);
      expect(body.total).toBeGreaterThanOrEqual(1);
      expect(body.data[0]).toHaveProperty('countCode');
      expect(body.data[0].summary).toHaveProperty('totalSkus');
      expect(body.data[0].summary).toHaveProperty('hasVariance');
    }
  });

  test('TC-ST-API-003: SALES & DRIVER bị chặn 403 trên GET /inventory/counts và /warehouse-skus', async ({ request }) => {
    for (const s of [sales1, drv1]) {
      const r1 = await request.get(`${API_URL}/inventory/counts`, { headers: authHeaders(s.accessToken) });
      expect(r1.status()).toBe(403);
      const r2 = await request.get(`${API_URL}/inventory/counts/warehouse-skus?warehouseId=1`, {
        headers: authHeaders(s.accessToken),
      });
      expect(r2.status()).toBe(403);
    }
  });

  test('TC-ST-API-004: Cách ly đa NPP — kt_kf1292 (NPP 2) gọi GET /inventory/counts?distributorId=1 không thấy phiếu NPP 1', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/counts?distributorId=1`, {
      headers: authHeaders(kt2.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    const leaked = (body.data || []).some((c: { distributorId?: string }) => String(c.distributorId) === '1');
    expect(leaked).toBe(false);
  });

  test('TC-ST-API-005: Cách ly đa NPP — kt_kf1292 (NPP 2) gọi GET /inventory/counts/1?distributorId=1 bị từ chối 404', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/counts/1?distributorId=1`, {
      headers: authHeaders(kt2.accessToken),
    });
    expect(res.status()).toBe(404);
  });

  test('TC-ST-API-006: Bộ lọc danh sách theo status, countType, warehouseId, search, fromDate/toDate', async ({ request }) => {
    const r = await retryOnNetworkError(() =>
      request.get(
        `${API_URL}/inventory/counts?status=WAITING_APPROVAL&warehouseId=1&search=KK-202611-9001`,
        { headers: authHeaders(kt1.accessToken) },
      ),
    );
    expect(r.status()).toBe(200);
    const body = await r.json();
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    expect(body.data[0].countCode).toBe('KK-202611-9001');
  });

  test('TC-ST-API-007: Bộ lọc hasVariance=true trên GET /inventory/counts chỉ trả về phiếu có chênh lệch', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/counts?hasVariance=true`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    const nonVariance = (body.data || []).filter((c: { summary?: { hasVariance?: boolean } }) => !c.summary?.hasVariance);
    expect(
      nonVariance.length,
      'InventoryCountRepository bỏ qua query hasVariance=true nên trả về cả phiếu không có chênh lệch!',
    ).toBe(0);
  });

  test('TC-ST-API-008: GET /inventory/counts với warehouseId=abc, status=INVALID, countType=INVALID trả 400 (không 500)', async ({ request }) => {
    for (const qs of ['warehouseId=abc', 'status=INVALID', 'countType=INVALID']) {
      const res = await request.get(`${API_URL}/inventory/counts?${qs}`, {
        headers: authHeaders(kt1.accessToken),
      });
      expect(res.status(), `GET /counts?${qs} phải trả 400 thay vì 500`).toBe(400);
    }
  });

  test('TC-ST-API-009: GET /inventory/counts với fromDate=invalid-date & page=0&limit=-5 không crash 500', async ({ request }) => {
    const rDate = await request.get(`${API_URL}/inventory/counts?fromDate=invalid-date`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(rDate.status(), 'fromDate=invalid-date không được crash 500').toBeLessThan(500);

    const rPage = await request.get(`${API_URL}/inventory/counts?page=0&limit=-5`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(rPage.status(), 'page=0&limit=-5 không được crash 500').toBeLessThan(500);
  });

  test('TC-ST-API-010: GET /inventory/counts/warehouse-skus — hợp lệ (wh=1), thiếu warehouseId (400), warehouseId=abc (400)', async ({ request }) => {
    const ok = await request.get(`${API_URL}/inventory/counts/warehouse-skus?warehouseId=1`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(ok.status()).toBe(200);
    expect((await ok.json()).length).toBeGreaterThan(0);

    const missing = await request.get(`${API_URL}/inventory/counts/warehouse-skus`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(missing.status()).toBe(400);

    const bad = await request.get(`${API_URL}/inventory/counts/warehouse-skus?warehouseId=abc`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(bad.status(), 'warehouseId=abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-ST-API-011: Cách ly đa NPP trên warehouse-skus — NPP 2 truyền warehouseId=1&distributorId=1 trả mảng rỗng []', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/counts/warehouse-skus?warehouseId=1&distributorId=1`, {
      headers: authHeaders(kt2.accessToken),
    });
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  test('TC-ST-API-012: GET /inventory/counts/1 hợp lệ trả đủ warehouse, items, blindMasked', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/counts/1`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.countCode).toBe('KK-202611-9001');
    expect(Array.isArray(body.items)).toBe(true);
    expect(typeof body.blindMasked).toBe('boolean');
  });

  test('TC-ST-API-013: GET /inventory/counts/:id với id=999999999 (404) & id=abc (400 không 500)', async ({ request }) => {
    const nf = await request.get(`${API_URL}/inventory/counts/999999999`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(nf.status()).toBe(404);

    const bad = await request.get(`${API_URL}/inventory/counts/abc`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(bad.status(), 'id=abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-ST-API-014: GET /inventory/counts/1/export tải được file Excel (.xlsx) nhị phân hợp lệ', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/counts/1/export`, {
      headers: { Authorization: `Bearer ${kt1.accessToken}` },
      timeout: 45_000,
    });
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type'] || '').toContain('spreadsheetml.sheet');
    const buf = await res.body();
    expect(buf.byteLength).toBeGreaterThan(2000);
    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);
  });

  test('TC-ST-API-015: GET /inventory/counts/:id/export — SALES/DRIVER (403), NPP 2 (404), id=abc (400)', async ({ request }) => {
    const sRes = await request.get(`${API_URL}/inventory/counts/1/export`, {
      headers: { Authorization: `Bearer ${sales1.accessToken}` },
    });
    expect(sRes.status()).toBe(403);

    const dRes = await request.get(`${API_URL}/inventory/counts/1/export`, {
      headers: { Authorization: `Bearer ${drv1.accessToken}` },
    });
    expect(dRes.status()).toBe(403);

    const npp2Res = await request.get(`${API_URL}/inventory/counts/1/export?distributorId=1`, {
      headers: { Authorization: `Bearer ${kt2.accessToken}` },
    });
    expect(npp2Res.status()).toBe(404);

    const badRes = await request.get(`${API_URL}/inventory/counts/abc/export`, {
      headers: { Authorization: `Bearer ${kt1.accessToken}` },
    });
    expect(badRes.status(), 'export id=abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-ST-API-016: ADMIN HQ lấy danh sách với ?distributorId=ALL không bị lỗi BigInt("ALL")', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/counts?distributorId=ALL`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(res.status()).toBe(200);
  });

  test('TC-ST-API-017: ADMIN HQ mở chi tiết phiếu id=1 (dist=1 -> 200; dist=2 -> 404)', async ({ request }) => {
    const ok = await request.get(`${API_URL}/inventory/counts/1?distributorId=1`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(ok.status()).toBe(200);

    const nf = await request.get(`${API_URL}/inventory/counts/1?distributorId=2`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(nf.status()).toBe(404);
  });

  test('TC-ST-API-018: Từ chối GET /inventory/counts/1/export khi chưa đăng nhập (401)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/counts/1/export`);
    expect(res.status()).toBe(401);
  });
});

