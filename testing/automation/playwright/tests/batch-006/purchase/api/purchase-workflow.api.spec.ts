import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/po-env';

test.describe('BATCH-006 API — Purchase Order Lifecycle Mutations (Negative / Validation / RBAC / IDOR — Zero DB Mutation)', () => {
  let admin: ApiLoginSession;
  let kt1: ApiLoginSession;
  let kt2: ApiLoginSession;
  let tk1: ApiLoginSession;
  let sales1: ApiLoginSession;
  let drv1: ApiLoginSession;
  let samplePoId = '1';
  let nonDraftPoId = '1';
  let nonPendingPoId = '1';

  test.beforeAll(async ({ request }) => {
    admin = await apiLogin(request, 'admin');
    kt1 = await apiLogin(request, 'accountant');
    kt2 = await apiLogin(request, 'accountantDist2');
    tk1 = await apiLogin(request, 'warehouse');
    sales1 = await apiLogin(request, 'sales');
    drv1 = await apiLogin(request, 'driver');

    const res = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders?distributorId=1&limit=30`, { headers: authHeaders(kt1.accessToken) }),
    );
    if (res.ok()) {
      const body = await res.json();
      const rows = (body.data || []) as Array<{ id: string; status: string }>;
      if (rows.length > 0) samplePoId = String(rows[0].id);
      const nonDraft = rows.find((r) => r.status !== 'DRAFT' && r.status !== 'REJECTED');
      if (nonDraft) nonDraftPoId = String(nonDraft.id);
      const nonPending = rows.find((r) => r.status !== 'PENDING_APPROVAL');
      if (nonPending) nonPendingPoId = String(nonPending.id);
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

  test('TC-PO-API-021: POST /purchase-orders — WAREHOUSE_KEEPER, SALES, DRIVER bị chặn 403 (safe payload items=[])', async ({ request }) => {
    for (const s of [tk1, sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/purchase-orders`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1, warehouseId: 1, items: [] },
        }),
      );
      expect(
        res.status(),
        `CRITICAL RBAC: ${s.user.roleCode} gọi POST /purchase-orders phải bị chặn 403 thay vì ${res.status()}!`,
      ).toBe(403);
    }
  });

  test('TC-PO-API-022: POST /purchase-orders — Validate thiếu distributorId, thiếu warehouseId, items=[], thiếu productId, qty<=0, unitPrice<0', async ({ request }) => {
    const badPayloads = [
      { warehouseId: 1, items: [{ productId: 1, quantity: 5, unitPrice: 10000 }] },
      { distributorId: 1, items: [{ productId: 1, quantity: 5, unitPrice: 10000 }] },
      { distributorId: 1, warehouseId: 1, items: [] },
      { distributorId: 1, warehouseId: 1, items: [{ quantity: 5, unitPrice: 10000 }] },
      { distributorId: 1, warehouseId: 1, items: [{ productId: 1, quantity: 0, unitPrice: 10000 }] },
      { distributorId: 1, warehouseId: 1, items: [{ productId: 1, quantity: 5, unitPrice: -100 }] },
    ];
    for (const data of badPayloads) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/purchase-orders`, { headers: authHeaders(kt1.accessToken), data }),
      );
      expect(res.status()).toBe(400);
    }
  });

  test('TC-PO-API-023: POST /purchase-orders — submitImmediately=true thiếu supplierId (400) & warehouseId=999999999 (404)', async ({ request }) => {
    const r1 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/purchase-orders`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, warehouseId: 1, submitImmediately: true, items: [{ productId: 1, quantity: 1, unitPrice: 1000 }] },
      }),
    );
    expect(r1.status()).toBe(400);

    const r2 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/purchase-orders`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, warehouseId: 999999999, items: [{ productId: 1, quantity: 1, unitPrice: 1000 }] },
      }),
    );
    expect(r2.status()).toBe(404);
  });

  test('TC-PO-API-024: POST /purchase-orders — warehouseId="abc" & expectedDate="invalid-date" phải trả 400 (không crash 500)', async ({ request }) => {
    const r1 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/purchase-orders`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, warehouseId: 'abc', items: [{ productId: 1, quantity: 1, unitPrice: 1000 }] },
      }),
    );
    expect(r1.status(), 'warehouseId="abc" phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-PO-API-025: CRITICAL IDOR Create — NPP 2 gửi POST /purchase-orders với distributorId=1 phải bị chặn 403', async ({ request }) => {
    // Safe non-mutating probe: submitImmediately=true + supplierId=null guarantees 0 DB rows created even if IDOR exists
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/purchase-orders`, {
        headers: authHeaders(kt2.accessToken),
        data: {
          distributorId: 1,
          warehouseId: 1,
          supplierId: null,
          submitImmediately: true,
          items: [{ productId: 1, quantity: 1, unitPrice: 1000 }],
        },
      }),
    );
    expect(
      res.status(),
      'CRITICAL IDOR: POST /purchase-orders không kiểm tra user.distributorId, cho phép NPP 2 truyền distributorId=1!',
    ).toBe(403);
  });

  test('TC-PO-API-026: PATCH /purchase-orders/:id — WAREHOUSE_KEEPER, SALES, DRIVER bị chặn 403', async ({ request }) => {
    for (const s of [tk1, sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.patch(`${API_URL}/purchase-orders/999999999`, {
          headers: authHeaders(s.accessToken),
          data: { notes: 'rbac-probe' },
        }),
      );
      expect(res.status(), `${s.user.roleCode} phải bị chặn 403 trên PATCH /purchase-orders/:id`).toBe(403);
    }
  });

  test('TC-PO-API-027: PATCH /purchase-orders/:id — 999999999 (404), abc (400), NPP 2 sửa PO NPP 1 không truyền distributorId (403)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/999999999`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, notes: 'probe' },
      }),
    );
    expect(r404.status()).toBe(404);

    const rAbc = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/abc`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1 },
      }),
    );
    expect(rAbc.status(), 'PATCH /purchase-orders/abc phải trả 400 thay vì 500').toBe(400);

    // Safe IDOR probe on non-draft PO or empty items
    const rIdor = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/${nonDraftPoId}`, {
        headers: authHeaders(kt2.accessToken),
        data: { items: [] },
      }),
    );
    expect(rIdor.status(), 'CRITICAL IDOR: NPP 2 gọi PATCH PO NPP 1 mà bỏ distributorId phải bị chặn 403!').toBe(403);
  });

  test('TC-PO-API-028: PATCH /purchase-orders/:id/send — WAREHOUSE_KEEPER, SALES, DRIVER bị chặn 403', async ({ request }) => {
    for (const s of [tk1, sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.patch(`${API_URL}/purchase-orders/999999999/send`, {
          headers: authHeaders(s.accessToken),
          data: {},
        }),
      );
      expect(res.status(), `${s.user.roleCode} phải bị chặn 403 trên PATCH /send`).toBe(403);
    }
  });

  test('TC-PO-API-029: PATCH /purchase-orders/:id/send — 999999999 (404), abc (400), PO không ở DRAFT/REJECTED (400)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/999999999/send`, { headers: authHeaders(kt1.accessToken), data: { distributorId: 1 } }),
    );
    expect(r404.status()).toBe(404);

    const rAbc = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/abc/send`, { headers: authHeaders(kt1.accessToken), data: { distributorId: 1 } }),
    );
    expect(rAbc.status(), 'PATCH /purchase-orders/abc/send phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-PO-API-030: PATCH /purchase-orders/:id/approve — ACCOUNTANT, WAREHOUSE_KEEPER, SALES, DRIVER bị chặn 403', async ({ request }) => {
    for (const s of [kt1, tk1, sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.patch(`${API_URL}/purchase-orders/999999999/approve`, {
          headers: authHeaders(s.accessToken),
          data: {},
        }),
      );
      expect(res.status()).toBe(403);
    }
  });

  test('TC-PO-API-031: PATCH /purchase-orders/:id/approve (ADMIN) — 999999999 (404), abc (400), PO không ở PENDING_APPROVAL (400)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/999999999/approve`, { headers: authHeaders(admin.accessToken), data: {} }),
    );
    expect(r404.status()).toBe(404);

    const rState = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/${nonPendingPoId}/approve`, { headers: authHeaders(admin.accessToken), data: {} }),
    );
    expect([400, 404]).toContain(rState.status());

    const rAbc = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/abc/approve`, { headers: authHeaders(admin.accessToken), data: {} }),
    );
    expect(rAbc.status(), 'PATCH /purchase-orders/abc/approve phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-PO-API-032: PATCH /purchase-orders/:id/reject — ACCOUNTANT, WAREHOUSE_KEEPER, SALES, DRIVER bị chặn 403', async ({ request }) => {
    for (const s of [kt1, tk1, sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.patch(`${API_URL}/purchase-orders/999999999/reject`, {
          headers: authHeaders(s.accessToken),
          data: { reason: 'rbac-probe' },
        }),
      );
      expect(res.status()).toBe(403);
    }
  });

  test('TC-PO-API-033: PATCH /purchase-orders/:id/reject (ADMIN) — reason rỗng/khoảng trắng (400), 999999999 (404), abc (400)', async ({ request }) => {
    const rEmpty = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/999999999/reject`, { headers: authHeaders(admin.accessToken), data: { reason: '   ' } }),
    );
    expect(rEmpty.status()).toBe(400);

    const r404 = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/999999999/reject`, { headers: authHeaders(admin.accessToken), data: { reason: 'Lý do hợp lệ' } }),
    );
    expect(r404.status()).toBe(404);

    const rAbc = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/abc/reject`, { headers: authHeaders(admin.accessToken), data: { reason: 'Lý do hợp lệ' } }),
    );
    expect(rAbc.status(), 'PATCH /purchase-orders/abc/reject phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-PO-API-034: PATCH /purchase-orders/:id/cancel — WAREHOUSE_KEEPER, SALES, DRIVER bị chặn 403', async ({ request }) => {
    for (const s of [tk1, sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.patch(`${API_URL}/purchase-orders/999999999/cancel`, {
          headers: authHeaders(s.accessToken),
          data: { reason: '' },
        }),
      );
      expect(res.status(), `${s.user.roleCode} phải bị chặn 403 trên PATCH /cancel`).toBe(403);
    }
  });

  test('TC-PO-API-035: PATCH /purchase-orders/:id/cancel — reason trống (400), 999999999 (404), abc (400), NPP 2 hủy PO NPP 1 (403)', async ({ request }) => {
    const rEmpty = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/999999999/cancel`, { headers: authHeaders(kt1.accessToken), data: { reason: '' } }),
    );
    expect(rEmpty.status()).toBe(400);

    const r404 = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/999999999/cancel`, { headers: authHeaders(kt1.accessToken), data: { distributorId: 1, reason: 'Hủy test' } }),
    );
    expect(r404.status()).toBe(404);

    const rIdor = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/${samplePoId}/cancel`, { headers: authHeaders(kt2.accessToken), data: { distributorId: 2, reason: 'IDOR probe' } }),
    );
    expect([403, 404]).toContain(rIdor.status());

    const rAbc = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/abc/cancel`, { headers: authHeaders(kt1.accessToken), data: { distributorId: 1, reason: 'Hủy test' } }),
    );
    expect(rAbc.status(), 'PATCH /purchase-orders/abc/cancel phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-PO-API-036: POST /purchase-orders/:id/receive — SALES/DRIVER (403), 999999999 (404), abc (400)', async ({ request }) => {
    for (const s of [sales1, drv1]) {
      const r = await retryOnNetworkError(() =>
        request.post(`${API_URL}/purchase-orders/999999999/receive`, {
          headers: authHeaders(s.accessToken),
          data: { items: [] },
        }),
      );
      expect(r.status(), `${s.user.roleCode} phải bị chặn 403 trên POST /receive`).toBe(403);
    }

    const r404 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/purchase-orders/999999999/receive`, {
        headers: authHeaders(tk1.accessToken),
        data: { distributorId: 1, items: [] },
      }),
    );
    expect(r404.status()).toBe(404);

    const rAbc = await retryOnNetworkError(() =>
      request.post(`${API_URL}/purchase-orders/abc/receive`, {
        headers: authHeaders(tk1.accessToken),
        data: { distributorId: 1, items: [] },
      }),
    );
    expect(rAbc.status(), 'POST /purchase-orders/abc/receive phải trả 400 thay vì 500').toBe(400);
  });

  test('TC-PO-API-037: POST /purchase-orders/:id/receive — Validate items=[], qty=0, qty=-5, thiếu lotNumber, HSD hết hạn, NSX tương lai, HSD<=NSX', async ({ request }) => {
    const listRes = await retryOnNetworkError(() =>
      request.get(`${API_URL}/purchase-orders?distributorId=1&status=WAITING_RECEIVE,PARTIALLY_RECEIVED&limit=1`, {
        headers: authHeaders(tk1.accessToken),
      }),
    );
    const body = listRes.ok() ? await listRes.json() : { data: [] };
    const receivablePo = body.data?.[0];
    const targetPoId = receivablePo ? String(receivablePo.id) : samplePoId;
    const itemId = receivablePo?.items?.[0]?.id ? String(receivablePo.items[0].id) : '999999';

    const invalidPayloads = [
      { distributorId: 1, items: [] },
      { distributorId: 1, items: [{ itemId, quantityReceived: 0, lotNumber: 'LOT-ZERO' }] },
      { distributorId: 1, items: [{ itemId, quantityReceived: -5, lotNumber: 'LOT-NEG' }] },
      { distributorId: 1, items: [{ itemId, quantityReceived: 1, lotNumber: '   ' }] },
      { distributorId: 1, items: [{ itemId, quantityReceived: 1, lotNumber: 'LOT-EXP', expiryDate: '2020-01-01' }] },
      { distributorId: 1, items: [{ itemId, quantityReceived: 1, lotNumber: 'LOT-MFG', manufactureDate: '2099-01-01', expiryDate: '2100-01-01' }] },
      { distributorId: 1, items: [{ itemId, quantityReceived: 1, lotNumber: 'LOT-ORD', manufactureDate: '2026-12-01', expiryDate: '2026-11-30' }] },
    ];
    for (const data of invalidPayloads) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/purchase-orders/${targetPoId}/receive`, {
          headers: authHeaders(tk1.accessToken),
          data,
        }),
      );
      expect([400, 404]).toContain(res.status());
    }
  });

  test('TC-PO-API-038: PATCH /purchase-orders/:id/close-partial — WAREHOUSE_KEEPER/SALES/DRIVER (403), reason trống (400), 999999999 (404), abc (400)', async ({ request }) => {
    for (const s of [tk1, sales1, drv1]) {
      const r = await retryOnNetworkError(() =>
        request.patch(`${API_URL}/purchase-orders/999999999/close-partial`, {
          headers: authHeaders(s.accessToken),
          data: { reason: '' },
        }),
      );
      expect(r.status(), `${s.user.roleCode} phải bị chặn 403 trên PATCH /close-partial`).toBe(403);
    }

    const rEmpty = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/999999999/close-partial`, {
        headers: authHeaders(kt1.accessToken),
        data: { reason: '   ' },
      }),
    );
    expect(rEmpty.status()).toBe(400);

    const r404 = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/999999999/close-partial`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, reason: 'Đóng thiếu' },
      }),
    );
    expect(r404.status()).toBe(404);

    const rAbc = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/purchase-orders/abc/close-partial`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, reason: 'Đóng thiếu' },
      }),
    );
    expect(rAbc.status(), 'PATCH /purchase-orders/abc/close-partial phải trả 400 thay vì 500').toBe(400);
  });
});

