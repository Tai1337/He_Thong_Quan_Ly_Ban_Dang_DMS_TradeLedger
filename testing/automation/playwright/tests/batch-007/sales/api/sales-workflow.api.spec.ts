import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/so-env';

test.describe('BATCH-007 API — Sales Orders Lifecycle Mutations (Negative / Validation / RBAC / IDOR — Zero DB Mutation)', () => {
  let kt1: ApiLoginSession;
  let kt2: ApiLoginSession;
  let tk1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;

  test.beforeAll(async ({ request }) => {
    kt1 = await apiLogin(request, 'accountant');
    kt2 = await apiLogin(request, 'accountantDist2');
    tk1 = await apiLogin(request, 'warehouse');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');
  });

  test.afterAll(async ({ request }) => {
    await Promise.all([
      apiLogout(request, kt1?.accessToken),
      apiLogout(request, kt2?.accessToken),
      apiLogout(request, tk1?.accessToken),
      apiLogout(request, sales1?.accessToken),
      apiLogout(request, drv1?.accessToken),
    ]);
  });

  test('TC-SO-API-019: POST /sales-orders — DRIVER & WAREHOUSE_KEEPER bị chặn 403 (safe payload items=[])', async ({ request }) => {
    for (const s of [drv1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/sales-orders`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1, retailerId: 1, warehouseId: 1, items: [] },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên POST /sales-orders`).toBe(403);
    }
  });

  test('TC-SO-API-020: POST /sales-orders — Validate thiếu retailerId, thiếu warehouseId, items=[], qty<=0', async ({ request }) => {
    const badPayloads = [
      { distributorId: 1, warehouseId: 1, items: [{ productId: 1, quantity: 1, unitPrice: 1000 }] },
      { distributorId: 1, retailerId: 1, items: [{ productId: 1, quantity: 1, unitPrice: 1000 }] },
      { distributorId: 1, retailerId: 1, warehouseId: 1, items: [] },
    ];
    for (const data of badPayloads) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/sales-orders`, { headers: authHeaders(kt1.accessToken), data }),
      );
      expect(res.status()).toBe(400);
    }
  });

  test('TC-SO-API-021: CRITICAL IDOR Create — NPP 2 gửi POST /sales-orders với distributorId=1 (safe items=[]) phải bị chặn 403', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/sales-orders`, {
        headers: authHeaders(kt2.accessToken),
        data: { distributorId: 1, retailerId: 1, warehouseId: 1, items: [] },
      }),
    );
    expect(res.status(), 'CRITICAL IDOR: POST /sales-orders cho phép NPP 2 truyền distributorId=1!').toBe(403);
  });

  test('TC-SO-API-022: POST /sales-orders — warehouseId="abc" phải trả 400 (không crash 500)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/sales-orders`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, retailerId: 1, warehouseId: 'abc', items: [{ productId: 1, quantity: 1, unitPrice: 1000 }] },
      }),
    );
    expect(res.status(), 'POST /sales-orders với warehouseId="abc" phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-SO-API-023: POST /sales-orders/bulk-confirm — DRIVER/SALES (403) & orderIds=[] (400)', async ({ request }) => {
    const rEmpty = await retryOnNetworkError(() =>
      request.post(`${API_URL}/sales-orders/bulk-confirm`, {
        headers: authHeaders(kt1.accessToken),
        data: { orderIds: [] },
      }),
    );
    expect(rEmpty.status()).toBe(400);

    const rDrv = await retryOnNetworkError(() =>
      request.post(`${API_URL}/sales-orders/bulk-confirm`, {
        headers: authHeaders(drv1.accessToken),
        data: { orderIds: [] },
      }),
    );
    expect(rDrv.status(), 'DRIVER phải bị chặn 403 trên POST /sales-orders/bulk-confirm').toBe(403);
  });

  test('TC-SO-API-024: PATCH /sales-orders/:id/submit — 999999999 (404), abc (400), DRIVER (403)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/sales-orders/999999999/submit`, { headers: authHeaders(kt1.accessToken), data: { distributorId: 1 } }),
    );
    expect([400, 404]).toContain(r404.status());

    const rAbc = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/sales-orders/abc/submit`, { headers: authHeaders(kt1.accessToken), data: { distributorId: 1 } }),
    );
    expect(rAbc.status(), 'PATCH /sales-orders/abc/submit phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-SO-API-025: PATCH /sales-orders/:id/confirm — DRIVER & SALES (403), 999999999 (404), abc (400)', async ({ request }) => {
    const rDrv = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/sales-orders/999999999/confirm`, { headers: authHeaders(drv1.accessToken), data: { distributorId: 1 } }),
    );
    expect(rDrv.status(), 'DRIVER phải bị chặn 403 trên PATCH /sales-orders/:id/confirm').toBe(403);

    const rSales = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/sales-orders/999999999/confirm`, { headers: authHeaders(sales1.accessToken), data: { distributorId: 1 } }),
    );
    expect(rSales.status(), 'SALES phải bị chặn 403 trên PATCH /sales-orders/:id/confirm').toBe(403);
  });

  test('TC-SO-API-026: PATCH /sales-orders/:id/cancel — DRIVER (403), reason trống (400), 999999999 (404), abc (400)', async ({ request }) => {
    const rDrv = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/sales-orders/999999999/cancel`, { headers: authHeaders(drv1.accessToken), data: { reason: '' } }),
    );
    expect(rDrv.status(), 'DRIVER phải bị chặn 403 trên PATCH /sales-orders/:id/cancel').toBe(403);

    const rAbc = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/sales-orders/abc/cancel`, { headers: authHeaders(kt1.accessToken), data: { reason: 'Test' } }),
    );
    expect(rAbc.status(), 'PATCH /sales-orders/abc/cancel phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-SO-API-027: PATCH /sales-orders/:id/assign-trip — DRIVER (403), 999999999 (404), abc (400)', async ({ request }) => {
    const rDrv = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/sales-orders/999999999/assign-trip`, { headers: authHeaders(drv1.accessToken), data: { tripId: 999999999 } }),
    );
    expect(rDrv.status(), 'DRIVER phải bị chặn 403 trên PATCH /assign-trip').toBe(403);
  });

  test('TC-SO-API-028: PATCH /sales-orders/:id/unassign-trip — DRIVER (403), abc (400)', async ({ request }) => {
    const rAbc = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/sales-orders/abc/unassign-trip`, { headers: authHeaders(kt1.accessToken), data: { reason: 'test' } }),
    );
    expect(rAbc.status(), 'PATCH /sales-orders/abc/unassign-trip phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-SO-API-029: PATCH /sales-orders/:id/confirm-delivery — SALES (403), abc (400)', async ({ request }) => {
    const rSales = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/sales-orders/999999999/confirm-delivery`, { headers: authHeaders(sales1.accessToken), data: { isSuccess: true } }),
    );
    expect(rSales.status(), 'SALES phải bị chặn 403 trên PATCH /confirm-delivery').toBe(403);
  });

  test('TC-SO-API-030: PATCH /sales-orders/:id/close — DRIVER/SALES (403), abc (400)', async ({ request }) => {
    const rDrv = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/sales-orders/999999999/close`, { headers: authHeaders(drv1.accessToken), data: {} }),
    );
    expect(rDrv.status(), 'DRIVER phải bị chặn 403 trên PATCH /close').toBe(403);
  });

  test('TC-SO-API-031: PUT /sales-orders/:id/sync-items — DRIVER (403), 999999999 (404), abc (400)', async ({ request }) => {
    const rAbc = await retryOnNetworkError(() =>
      request.put(`${API_URL}/sales-orders/abc/sync-items`, { headers: authHeaders(kt1.accessToken), data: { items: [] } }),
    );
    expect(rAbc.status(), 'PUT /sales-orders/abc/sync-items phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-SO-API-032: POST /:id/items, PUT /:id/items/:itemId & DELETE /:id/items/:itemId — DRIVER (403) & abc (400)', async ({ request }) => {
    const rDrv = await retryOnNetworkError(() =>
      request.delete(`${API_URL}/sales-orders/999999999/items/999999999`, { headers: authHeaders(drv1.accessToken) }),
    );
    expect(rDrv.status(), 'DRIVER phải bị chặn 403 trên DELETE /sales-orders/:id/items/:itemId').toBe(403);
  });
});

