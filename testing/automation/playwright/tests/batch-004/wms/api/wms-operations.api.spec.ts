import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  type ApiLoginSession,
} from '../helpers/wms-env';

test.describe('BATCH-004 API — Adjustments, Stock Transfers & Sales Returns', () => {
  let admin: ApiLoginSession;
  let kt1: ApiLoginSession;
  let tk1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    kt1 = await apiLogin(request, 'accountant');
    tk1 = await apiLogin(request, 'warehouse');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');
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

  test('TC-WMS-API-033: GET /inventory/adjustments hợp lệ (phân trang) & DRIVER bị chặn 403', async ({ request }) => {
    const okRes = await request.get(`${API_URL}/inventory/adjustments?page=1&limit=10`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(okRes.status()).toBe(200);
    const body = await okRes.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.pagination).toMatchObject({ page: 1, limit: 10 });

    const drvRes = await request.get(`${API_URL}/inventory/adjustments`, {
      headers: authHeaders(drv1.accessToken),
    });
    expect(drvRes.status()).toBe(403);
  });

  test('TC-WMS-API-034: GET /inventory/adjustments với warehouseId=abc, adjustmentType=INVALID, status=INVALID trả 400 (không 500)', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/inventory/adjustments?warehouseId=abc`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(r1.status(), 'warehouseId=abc phải trả 400').toBe(400);

    const r2 = await request.get(`${API_URL}/inventory/adjustments?adjustmentType=INVALID`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(r2.status(), 'adjustmentType=INVALID phải trả 400').toBe(400);

    const r3 = await request.get(`${API_URL}/inventory/adjustments?status=INVALID`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(r3.status(), 'status=INVALID phải trả 400').toBe(400);
  });

  test('TC-WMS-API-035: POST /inventory/adjustments — SALES bị chặn 403', async ({ request }) => {
    const res = await request.post(`${API_URL}/inventory/adjustments`, {
      headers: authHeaders(sales1.accessToken),
      data: {},
    });
    expect(res.status()).toBe(403);
  });

  test('TC-WMS-API-036: POST /inventory/adjustments — Ma trận validate (thiếu warehouseId, loại sai, lý do trống, items=[], kho 999999999)', async ({ request }) => {
    const badType = await request.post(`${API_URL}/inventory/adjustments`, {
      headers: authHeaders(kt1.accessToken),
      data: { warehouseId: 1, adjustmentType: 'BAD', reason: 'Test', items: [{ lotId: 1, quantity: 1 }] },
    });
    expect(badType.status()).toBe(400);

    const blankReason = await request.post(`${API_URL}/inventory/adjustments`, {
      headers: authHeaders(kt1.accessToken),
      data: { warehouseId: 1, adjustmentType: 'EXPORT', reason: '   ', items: [{ lotId: 1, quantity: 1 }] },
    });
    expect(blankReason.status()).toBe(400);

    const emptyItems = await request.post(`${API_URL}/inventory/adjustments`, {
      headers: authHeaders(kt1.accessToken),
      data: { warehouseId: 1, adjustmentType: 'EXPORT', reason: 'Hủy', items: [] },
    });
    expect(emptyItems.status()).toBe(400);

    const notFoundWh = await request.post(`${API_URL}/inventory/adjustments`, {
      headers: authHeaders(kt1.accessToken),
      data: { warehouseId: 999999999, adjustmentType: 'EXPORT', reason: 'Hủy', items: [{ lotId: 1, quantity: 1 }] },
    });
    expect(notFoundWh.status()).toBe(404);

    const missingWh = await request.post(`${API_URL}/inventory/adjustments`, {
      headers: authHeaders(kt1.accessToken),
      data: { adjustmentType: 'EXPORT', reason: 'Hủy', items: [{ lotId: 1, quantity: 1 }] },
    });
    expect(missingWh.status(), 'Thiếu warehouseId phải trả 400 thay vì crash BigInt 500').toBe(400);
  });

  test('TC-WMS-API-037: POST /adjustments/:id/approve & /reject — chỉ ADMIN được duyệt (KT/THUKHO trả 403)', async ({ request }) => {
    for (const s of [kt1, tk1]) {
      const a = await request.post(`${API_URL}/inventory/adjustments/999999999/approve`, {
        headers: authHeaders(s.accessToken),
      });
      expect(a.status()).toBe(403);
      const r = await request.post(`${API_URL}/inventory/adjustments/999999999/reject`, {
        headers: authHeaders(s.accessToken),
        data: { reason: 'Test' },
      });
      expect(r.status()).toBe(403);
    }
  });

  test('TC-WMS-API-038: POST /adjustments/:id/approve & /reject (ADMIN) — lý do rỗng 400, 999999999 -> 404, abc -> 400', async ({ request }) => {
    const emptyReason = await request.post(`${API_URL}/inventory/adjustments/999999999/reject`, {
      headers: authHeaders(admin.accessToken),
      data: { reason: '   ' },
    });
    expect(emptyReason.status()).toBe(400);

    const notFound = await request.post(`${API_URL}/inventory/adjustments/999999999/approve`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(notFound.status()).toBe(404);

    const badId = await request.post(`${API_URL}/inventory/adjustments/abc/approve`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(badId.status(), 'id=abc phải trả 400 thay vì crash BigInt 500').toBe(400);
  });

  test('TC-WMS-API-039: GET /inventory/transfers hợp lệ & DRIVER bị chặn 403', async ({ request }) => {
    const okRes = await request.get(`${API_URL}/inventory/transfers`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(okRes.status()).toBe(200);
    const body = await okRes.json();
    expect(Array.isArray(body.data)).toBe(true);

    const drvRes = await request.get(`${API_URL}/inventory/transfers`, {
      headers: authHeaders(drv1.accessToken),
    });
    expect(drvRes.status()).toBe(403);
  });

  test('TC-WMS-API-040: GET /inventory/transfers với transferType=INVALID & status=INVALID trả 400 (không 500)', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/inventory/transfers?transferType=INVALID`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(r1.status()).toBe(400);

    const r2 = await request.get(`${API_URL}/inventory/transfers?status=INVALID`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(r2.status()).toBe(400);
  });

  test('TC-WMS-API-041: POST /inventory/transfers — SALES bị chặn 403', async ({ request }) => {
    const res = await request.post(`${API_URL}/inventory/transfers`, {
      headers: authHeaders(sales1.accessToken),
      data: {},
    });
    expect(res.status()).toBe(403);
  });

  test('TC-WMS-API-042: POST /inventory/transfers — Validate items=[], kho nguồn=đích (400), kho 999999999 (404), thiếu fromWarehouseId (400)', async ({ request }) => {
    const emptyItems = await request.post(`${API_URL}/inventory/transfers`, {
      headers: authHeaders(kt1.accessToken),
      data: { transferType: 'INTERNAL_WAREHOUSE', fromWarehouseId: 1, toWarehouseId: 2, items: [] },
    });
    expect(emptyItems.status()).toBe(400);

    const sameWh = await request.post(`${API_URL}/inventory/transfers`, {
      headers: authHeaders(kt1.accessToken),
      data: {
        transferType: 'INTERNAL_WAREHOUSE',
        fromWarehouseId: 1,
        toWarehouseId: 1,
        items: [{ lotId: 1, quantity: 1 }],
      },
    });
    expect(sameWh.status()).toBe(400);

    const notFoundWh = await request.post(`${API_URL}/inventory/transfers`, {
      headers: authHeaders(kt1.accessToken),
      data: {
        transferType: 'INTERNAL_WAREHOUSE',
        fromWarehouseId: 999999998,
        toWarehouseId: 999999999,
        items: [{ lotId: 1, quantity: 1 }],
      },
    });
    expect(notFoundWh.status()).toBe(404);

    const missingFrom = await request.post(`${API_URL}/inventory/transfers`, {
      headers: authHeaders(kt1.accessToken),
      data: { transferType: 'INTERNAL_WAREHOUSE', items: [{ lotId: 1, quantity: 1 }] },
    });
    expect(missingFrom.status(), 'Thiếu fromWarehouseId phải trả 400 thay vì crash BigInt 500').toBe(400);
  });

  test('TC-WMS-API-043: POST /transfers/:id/approve & /reject — KT/THUKHO bị chặn 403', async ({ request }) => {
    for (const s of [kt1, tk1]) {
      const a = await request.post(`${API_URL}/inventory/transfers/999999999/approve`, {
        headers: authHeaders(s.accessToken),
      });
      expect(a.status()).toBe(403);
      const r = await request.post(`${API_URL}/inventory/transfers/999999999/reject`, {
        headers: authHeaders(s.accessToken),
        data: { reason: 'Test' },
      });
      expect(r.status()).toBe(403);
    }
  });

  test('TC-WMS-API-044: POST /transfers/:id/approve & /reject (ADMIN) — lý do rỗng 400, 999999999 -> 404, abc -> 400', async ({ request }) => {
    const emptyReason = await request.post(`${API_URL}/inventory/transfers/999999999/reject`, {
      headers: authHeaders(admin.accessToken),
      data: { reason: '' },
    });
    expect(emptyReason.status()).toBe(400);

    const notFound = await request.post(`${API_URL}/inventory/transfers/999999999/approve`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(notFound.status()).toBe(404);

    const badId = await request.post(`${API_URL}/inventory/transfers/abc/approve`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(badId.status(), 'id=abc phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-WMS-API-045: GET /inventory/sales-returns hợp lệ & DRIVER bị chặn 403', async ({ request }) => {
    const okRes = await request.get(`${API_URL}/inventory/sales-returns`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(okRes.status()).toBe(200);
    const body = await okRes.json();
    expect(Array.isArray(body.data)).toBe(true);

    const drvRes = await request.get(`${API_URL}/inventory/sales-returns`, {
      headers: authHeaders(drv1.accessToken),
    });
    expect(drvRes.status()).toBe(403);
  });

  test('TC-WMS-API-046: GET /inventory/sales-returns với status=INVALID & resolutionType=INVALID trả 400', async ({ request }) => {
    const r1 = await request.get(`${API_URL}/inventory/sales-returns?status=INVALID`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(r1.status()).toBe(400);

    const r2 = await request.get(`${API_URL}/inventory/sales-returns?resolutionType=INVALID`, {
      headers: authHeaders(kt1.accessToken),
    });
    expect(r2.status()).toBe(400);
  });

  test('TC-WMS-API-047: POST /inventory/sales-returns — DRIVER 403; SALES qua được guard & nhận 400 khi items=[]', async ({ request }) => {
    const drvRes = await request.post(`${API_URL}/inventory/sales-returns`, {
      headers: authHeaders(drv1.accessToken),
      data: {},
    });
    expect(drvRes.status()).toBe(403);

    const salesRes = await request.post(`${API_URL}/inventory/sales-returns`, {
      headers: authHeaders(sales1.accessToken),
      data: { retailerId: 1, holdingWarehouseId: 1, items: [] },
    });
    expect(salesRes.status()).toBe(400);
  });

  test('TC-WMS-API-048: POST /inventory/sales-returns — EXCHANGE thiếu salesWarehouseId (400) & thiếu retailerId (400 không 500)', async ({ request }) => {
    const exRes = await request.post(`${API_URL}/inventory/sales-returns`, {
      headers: authHeaders(kt1.accessToken),
      data: {
        retailerId: 1,
        holdingWarehouseId: 1,
        resolutionType: 'EXCHANGE',
        items: [{ productId: 1, quantity: 1 }],
      },
    });
    expect(exRes.status()).toBe(400);

    const missingRet = await request.post(`${API_URL}/inventory/sales-returns`, {
      headers: authHeaders(kt1.accessToken),
      data: { items: [{ productId: 1, quantity: 1 }] },
    });
    expect(missingRet.status(), 'Thiếu retailerId/holdingWarehouseId phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-WMS-API-049: POST /sales-returns/:id/approve & /reject — KT & SALES bị chặn 403', async ({ request }) => {
    for (const s of [kt1, sales1]) {
      const a = await request.post(`${API_URL}/inventory/sales-returns/999999999/approve`, {
        headers: authHeaders(s.accessToken),
      });
      expect(a.status()).toBe(403);
      const r = await request.post(`${API_URL}/inventory/sales-returns/999999999/reject`, {
        headers: authHeaders(s.accessToken),
        data: { reason: 'Test' },
      });
      expect(r.status()).toBe(403);
    }
  });

  test('TC-WMS-API-050: POST /sales-returns/999999999/reject phải trả 404 (không crash P2025 500) & id=abc trả 400', async ({ request }) => {
    const emptyReason = await request.post(`${API_URL}/inventory/sales-returns/999999999/reject`, {
      headers: authHeaders(admin.accessToken),
      data: { reason: '   ' },
    });
    expect(emptyReason.status()).toBe(400);

    const notFoundReject = await request.post(`${API_URL}/inventory/sales-returns/999999999/reject`, {
      headers: authHeaders(admin.accessToken),
      data: { reason: 'Không hợp lệ' },
    });
    expect(
      notFoundReject.status(),
      'rejectSalesReturn thiếu findUnique nên Prisma ném P2025 gây HTTP 500 thay vì 404!',
    ).toBe(404);

    const badId = await request.post(`${API_URL}/inventory/sales-returns/abc/approve`, {
      headers: authHeaders(admin.accessToken),
    });
    expect(badId.status()).toBe(400);
  });
});

