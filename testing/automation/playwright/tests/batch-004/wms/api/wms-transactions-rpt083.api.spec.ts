import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  type ApiLoginSession,
} from '../helpers/wms-env';

test.describe('BATCH-004 API — Inventory Transactions & RPT-083 (Bao gồm Excel Export & IDOR)', () => {
  let kt1: ApiLoginSession;
  let kt2: ApiLoginSession;
  let drv1: ApiLoginSession;

  test.beforeAll(async ({ request }) => {
    kt1 = await apiLogin(request, 'accountant');
    kt2 = await apiLogin(request, 'accountantDist2');
    drv1 = await apiLogin(request, 'driver');
  });

  test.afterAll(async ({ request }) => {
    await Promise.all([
      apiLogout(request, kt1?.accessToken),
      apiLogout(request, kt2?.accessToken),
      apiLogout(request, drv1?.accessToken),
    ]);
  });

  test('TC-WMS-API-051: Từ chối GET /inventory/rpt083 và /inventory/transactions khi chưa đăng nhập (401)', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/inventory/rpt083`);
    expect(r1.status()).toBe(401);
    const r2 = await request.get(`${API_URL}/inventory/transactions`);
    expect(r2.status()).toBe(401);
  });

  test('TC-WMS-API-052: GET /inventory/rpt083 trả đủ trường nghiệp vụ chẵn/lẻ/FEFO & phân trang chuẩn', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/rpt083?distributorId=1&page=1&limit=20`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThan(0);
    const row = body.data[0];
    expect(row).toHaveProperty('productCode');
    expect(row).toHaveProperty('qtyBig');
    expect(row).toHaveProperty('qtySmall');
    expect(row).toHaveProperty('totalSmall');
    expect(row).toHaveProperty('amount');
    expect(row).toHaveProperty('expiryAlertLevel');
    expect(body.pagination.total).toBeGreaterThanOrEqual(1);
  });

  test('TC-WMS-API-053: CRITICAL IDOR — ACCOUNTANT NPP 2 đọc tồn kho RPT-083 của NPP 1 (?distributorId=1)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/rpt083?distributorId=1`, {
      headers: authHeaders(kt2.accessToken),
    });
    if (res.status() === 200) {
      const body = await res.json();
      const leakedNpp1 = (body.data || []).some((r: { warehouseCode?: string }) => r.warehouseCode === 'KHO-TEST');
      expect(leakedNpp1, 'CRITICAL IDOR: NPP 2 đọc được lô hàng thuộc KHO-TEST của NPP 1!').toBe(false);
    } else {
      expect(res.status()).toBe(403);
    }
  });

  test('TC-WMS-API-054: DRIVER bị chặn 403 khi gọi GET /inventory/rpt083', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/rpt083?distributorId=1`, {
      headers: authHeaders(drv1.accessToken),
    });
    expect(res.status()).toBe(403);
  });

  test('TC-WMS-API-055: Bộ lọc RPT-083 (status=GOOD, stockFilter=POSITIVE/ZERO, productType=FG, searchProduct)', async ({ request }) => {
    const posRes = await request.get(
      `${API_URL}/inventory/rpt083?distributorId=1&status=GOOD&stockFilter=POSITIVE`,
      { headers: authHeaders(kt1.accessToken) },
    );
    expect(posRes.status()).toBe(200);
    const posBody = await posRes.json();
    for (const r of posBody.data) {
      expect(r.status).toBe('GOOD');
      expect(r.totalSmall).toBeGreaterThan(0);
    }

    const zeroRes = await request.get(`${API_URL}/inventory/rpt083?distributorId=1&stockFilter=ZERO`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(zeroRes.status()).toBe(200);
    for (const r of (await zeroRes.json()).data) {
      expect(r.totalSmall).toBe(0);
    }

    const searchRes = await request.get(
      `${API_URL}/inventory/rpt083?distributorId=1&searchProduct=SKU-NUOC`,
      { headers: authHeaders(kt1.accessToken) },
    );
    expect(searchRes.status()).toBe(200);
    expect((await searchRes.json()).data.length).toBeGreaterThan(0);
  });

  test('TC-WMS-API-056: RPT-083 với warehouseId=abc, distributorId=abc, status=INVALID trả 400 (không 500)', async ({ request }) => {
    for (const qs of ['warehouseId=abc', 'distributorId=abc', 'status=INVALID']) {
      const res = await request.get(`${API_URL}/inventory/rpt083?${qs}`, {
        headers: authHeaders(kt1.accessToken),
      });
      expect(res.status(), `RPT083 ?${qs} phải trả 400 thay vì 500`).toBe(400);
    }
  });

  test('TC-WMS-API-057: RPT-083 với fromDate=invalid-date và phân trang biên page=0, limit=-5 không crash 500', async ({ request }) => {
    const badDate = await request.get(
      `${API_URL}/inventory/rpt083?distributorId=1&dateType=EXP&fromDate=invalid-date`,
      { headers: authHeaders(kt1.accessToken) },
    );
    expect(badDate.status(), 'fromDate=invalid-date không được crash 500').toBeLessThan(500);

    const badPage = await request.get(`${API_URL}/inventory/rpt083?distributorId=1&page=0&limit=-5`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(badPage.status(), 'page=0&limit=-5 không được crash 500').toBeLessThan(500);
  });

  test('TC-WMS-API-058: GET /inventory/rpt083/export tải được file Excel (.xlsx) nhị phân hợp lệ', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/rpt083/export?distributorId=1`, {
      headers: { Authorization: `Bearer ${kt1.accessToken}` },
    });
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type'] || '').toContain('spreadsheetml.sheet');
    const buf = await res.body();
    expect(buf.byteLength).toBeGreaterThan(2000);
    expect(buf[0]).toBe(0x50); // 'P'
    expect(buf[1]).toBe(0x4b); // 'K'
  });

  test('TC-WMS-API-059: CRITICAL IDOR — ACCOUNTANT NPP 2 xuất Excel RPT-083 của NPP 1 (?distributorId=1)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/rpt083/export?distributorId=1`, {
      headers: { Authorization: `Bearer ${kt2.accessToken}` },
    });
    expect(res.status(), 'CRITICAL IDOR: NPP 2 không được xuất Excel tồn kho của NPP 1!').toBe(403);
  });

  test('TC-WMS-API-060: GET /inventory/transactions trả đủ cấu trúc data, summary, pagination', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/transactions?distributorId=1&page=1&limit=25`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.summary).toHaveProperty('totalTransactions');
    expect(body.summary).toHaveProperty('totalInQty');
    expect(body.summary).toHaveProperty('totalOutQty');
    expect(body.pagination.totalPages).toBeGreaterThanOrEqual(1);
  });

  test('TC-WMS-API-061: CRITICAL IDOR — ACCOUNTANT NPP 2 đọc nhật ký giao dịch kho của NPP 1 (?distributorId=1)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/transactions?distributorId=1`, {
      headers: authHeaders(kt2.accessToken),
    });
    expect(res.status(), 'CRITICAL IDOR: NPP 2 không được truy vấn giao dịch kho của NPP 1!').toBe(403);
  });

  test('TC-WMS-API-062: DRIVER bị chặn 403 khi gọi GET /inventory/transactions', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/transactions?distributorId=1`, {
      headers: authHeaders(drv1.accessToken),
    });
    expect(res.status()).toBe(403);
  });

  test('TC-WMS-API-063: Bộ lọc transactions (direction=IN/OUT, referenceType=SALES_RETURN, search, fromDate/toDate)', async ({ request }) => {
    const res = await request.get(
      `${API_URL}/inventory/transactions?distributorId=1&direction=IN&referenceType=SALES_RETURN&search=SKU&fromDate=2026-01-01&toDate=2026-12-31`,
      { headers: authHeaders(kt1.accessToken) },
    );
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test('TC-WMS-API-064: transactions với warehouseId=abc, productId=abc, referenceType=INVALID, fromDate=invalid-date, page=0 không crash 500', async ({ request }) => {
    for (const qs of [
      'warehouseId=abc',
      'productId=abc',
      'referenceType=INVALID',
      'fromDate=invalid-date',
      'page=0&limit=-10',
    ]) {
      const res = await request.get(`${API_URL}/inventory/transactions?distributorId=1&${qs}`, {
        headers: authHeaders(kt1.accessToken),
      });
      expect(res.status(), `transactions ?${qs} không được crash 500`).toBeLessThan(500);
    }
  });

  test('TC-WMS-API-065: GET /inventory/transactions/export tải được file Excel (.xlsx) nhị phân hợp lệ', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/transactions/export?distributorId=1`, {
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

  test('TC-WMS-API-066: CRITICAL IDOR — ACCOUNTANT NPP 2 xuất Excel giao dịch kho của NPP 1 (?distributorId=1)', async ({ request }) => {
    const res = await request.get(`${API_URL}/inventory/transactions/export?distributorId=1`, {
      headers: { Authorization: `Bearer ${kt2.accessToken}` },
    });
    expect(res.status(), 'CRITICAL IDOR: NPP 2 không được xuất Excel giao dịch kho của NPP 1!').toBe(403);
  });
});

