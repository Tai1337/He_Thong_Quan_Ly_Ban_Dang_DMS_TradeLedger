import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  type ApiLoginSession,
} from '../helpers/wms-env';

test.describe('BATCH-004 API — Stock Expiry (FEFO) & Auto-Replenishment', () => {
  let kt1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;

  test.beforeAll(async ({ request }) => {
    kt1 = await apiLogin(request, 'accountant');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');
  });

  test.afterAll(async ({ request }) => {
    await Promise.all([
      apiLogout(request, kt1?.accessToken),
      apiLogout(request, sales1?.accessToken),
      apiLogout(request, drv1?.accessToken),
    ]);
  });

  test('TC-WMS-API-019: Từ chối GET /inventory/expiry/monitor khi chưa đăng nhập (401)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/expiry/monitor`);
    expect(res.status()).toBe(401);
  });

  test('TC-WMS-API-020: GET /inventory/expiry/monitor trả đủ 5 tầng summary & sắp xếp FEFO tăng dần', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/expiry/monitor`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    for (const k of ['expired', 'critical30', 'warning60', 'safe', 'defective']) {
      expect(body.summary).toHaveProperty(k);
    }
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThan(0);

    // Verify FEFO ascending order by expiryDateIso (when present)
    const dates = body.data
      .map((r: { expiryDateIso: string | null }) => r.expiryDateIso)
      .filter((d: string | null): d is string => Boolean(d));
    for (let i = 1; i < dates.length; i++) {
      expect(dates[i] >= dates[i - 1]).toBe(true);
    }
  });

  test('TC-WMS-API-021: Lọc alertLevel (SAFE/EXPIRED/CRITICAL_30/WARNING_60/DEFECTIVE) & search có khoảng trắng thừa', async ({ request }) => {
    for (const level of ['SAFE', 'EXPIRED', 'CRITICAL_30', 'WARNING_60', 'DEFECTIVE']) {
      const res = await request.get(`${API_URL}/inventory/expiry/monitor?alertLevel=${level}`, {
        headers: authHeaders(kt1.accessToken),
      });
      expect(res.status()).toBe(200);
      const body = await res.json();
      for (const row of body.data) {
        if (level === 'DEFECTIVE') {
          expect(row.status).toBe('DEFECTIVE');
        } else {
          expect(row.alertLevel).toBe(level);
        }
      }
    }

    const searchRes = await request.get(
      `${API_URL}/inventory/expiry/monitor?search=${encodeURIComponent('  SKU-NUOC  ')}`,
      { headers: authHeaders(kt1.accessToken) },
    );
    expect(searchRes.status()).toBe(200);
    const searchBody = await searchRes.json();
    expect(searchBody.data.length).toBeGreaterThan(0);
  });

  test('TC-WMS-API-022: GET /inventory/expiry/monitor với warehouseId=abc & status=INVALID_STATUS trả 400 (không 500)', async ({ request }) => {
    const resWh = await request.get(`${API_URL}/inventory/expiry/monitor?warehouseId=abc`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(resWh.status(), 'warehouseId=abc phải trả 400 thay vì 500').toBe(400);

    const resSt = await request.get(`${API_URL}/inventory/expiry/monitor?status=INVALID_STATUS`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(resSt.status(), 'status=INVALID_STATUS phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-WMS-API-023: DRIVER bị chặn 403 khi gọi GET /inventory/expiry/monitor', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/expiry/monitor`, {
      headers: authHeaders(drv1.accessToken),
    });
    expect(res.status()).toBe(403);
  });

  test('TC-WMS-API-024: POST /inventory/expiry/scan chặn SALES và DRIVER với 403', async ({ request }) => {
    const resSales = await request.post(`${API_URL}/inventory/expiry/scan`, {
      headers: authHeaders(sales1.accessToken),
      data: {},
    });
    expect(resSales.status()).toBe(403);

    const resDrv = await request.post(`${API_URL}/inventory/expiry/scan`, {
      headers: authHeaders(drv1.accessToken),
      data: {},
    });
    expect(resDrv.status()).toBe(403);
  });

  test('TC-WMS-API-025: GET /inventory/replenishment phải quét được sản phẩm đang hoạt động (totalProductsChecked > 0)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/replenishment?onlySuggested=false`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(
      body.summary.totalProductsChecked,
      'MySQL NOT (product_type = "REJECTED") đang loại toàn bộ sản phẩm có product_type IS NULL!',
    ).toBeGreaterThan(0);
  });

  test('TC-WMS-API-026: GET /inventory/replenishment với safetyStockDays=0 không được âm thầm ép thành 4', async ({ request }) => {
    const res = await request.get(
      `${API_URL}/inventory/replenishment?onlySuggested=false&safetyStockDays=0&leadTimeDays=1`,
      { headers: authHeaders(kt1.accessToken) },
    );
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.data.length, 'Cần có sản phẩm để kiểm chứng safetyStockDays=0').toBeGreaterThan(0);
    expect(body.data[0].safetyStockDays).toBe(0);
  });

  test('TC-WMS-API-027: GET /inventory/replenishment clamp biên reviewWindowDays (1 -> 7, 999 -> 90)', async ({ request }) => {
    const resLow = await request.get(`${API_URL}/inventory/replenishment?reviewWindowDays=1`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(resLow.status()).toBe(200);
    expect((await resLow.json()).reviewWindowDays).toBe(7);

    const resHigh = await request.get(`${API_URL}/inventory/replenishment?reviewWindowDays=999`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(resHigh.status()).toBe(200);
    expect((await resHigh.json()).reviewWindowDays).toBe(90);
  });

  test('TC-WMS-API-028: GET /inventory/replenishment với warehouseId=abc trả 400 (không 500)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/replenishment?warehouseId=abc`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(res.status(), 'warehouseId=abc phải trả 400 thay vì 500 BigInt').toBe(400);
  });

  test('TC-WMS-API-029: DRIVER bị chặn 403 khi gọi GET /inventory/replenishment', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/replenishment`, {
      headers: authHeaders(drv1.accessToken),
    });
    expect(res.status()).toBe(403);
  });

  test('TC-WMS-API-030: POST /inventory/replenishment/rules — SALES 403 & payload rỗng trả 400 (không 500)', async ({ request }) => {
    const salesRes = await request.post(`${API_URL}/inventory/replenishment/rules`, {
      headers: authHeaders(sales1.accessToken),
      data: { warehouseId: 1, productId: 1 },
    });
    expect(salesRes.status()).toBe(403);

    const emptyRes = await request.post(`${API_URL}/inventory/replenishment/rules`, {
      headers: authHeaders(kt1.accessToken),
      data: {},
    });
    expect(emptyRes.status(), 'Thiếu warehouseId/productId phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-WMS-API-031: POST /inventory/replenishment/create-po — SALES 403 & items=[] trả 400', async ({ request }) => {
    const salesRes = await request.post(`${API_URL}/inventory/replenishment/create-po`, {
      headers: authHeaders(sales1.accessToken),
      data: { warehouseId: 1, items: [] },
    });
    expect(salesRes.status()).toBe(403);

    const emptyRes = await request.post(`${API_URL}/inventory/replenishment/create-po`, {
      headers: authHeaders(kt1.accessToken),
      data: { warehouseId: 1, items: [] },
    });
    expect(emptyRes.status()).toBe(400);
  });

  test('TC-WMS-API-032: POST /inventory/replenishment/create-po — thiếu warehouseId trả 400 (không 500)', async ({ request }) => {
    const res = await request.post(`${API_URL}/inventory/replenishment/create-po`, {
      headers: authHeaders(kt1.accessToken),
      data: { items: [{ productId: 1, quantity: 5 }] },
    });
    expect(res.status(), 'Thiếu warehouseId phải trả 400 thay vì crash BigInt 500').toBe(400);
  });
});

