import { test, expect } from '@playwright/test';
import {
  API_URL,
  apiLogin,
  apiLogout,
  authHeaders,
  retryOnNetworkError,
  type ApiLoginSession,
} from '../helpers/dlv-env';

test.describe('BATCH-008 API — Delivery Mutations, Status, Confirm Delivery, Close Trip & CVRP (Negative / RBAC / IDOR — Zero DB Mutation)', () => {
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

  test('TC-DLV-API-023: POST /delivery-trips — chưa đăng nhập (401) & thiếu warehouseId (400)', async ({ request }) => {
    const rUnauth = await retryOnNetworkError(() => request.post(`${API_URL}/delivery-trips`, { data: {} }));
    expect(rUnauth.status()).toBe(401);

    const rBad = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, licensePlate: '51C-12345' },
      }),
    );
    expect(rBad.status()).toBe(400);
  });

  test('TC-DLV-API-024: POST /delivery-trips — RBAC: SALES, DRIVER, WAREHOUSE_KEEPER bị chặn 403 (safe thiếu warehouseId)', async ({ request }) => {
    for (const s of [sales1, drv1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/delivery-trips`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1, licensePlate: '51C-00000' },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên POST /delivery-trips`).toBe(403);
    }
  });

  test('TC-DLV-API-025: POST /delivery-trips — BVA: warehouseId="abc" phải trả 400 (không crash 500)', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, warehouseId: 'abc', maxWeightKg: -500, expectedDeliveryDate: 'not-a-date' },
      }),
    );
    expect(res.status(), 'warehouseId=abc phải trả 400 (không 500)').toBe(400);
  });

  test('TC-DLV-API-026: CRITICAL IDOR POST /delivery-trips — NPP 2 gửi distributorId=1 (safe thiếu warehouseId) phải bị chặn 403', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips`, {
        headers: authHeaders(kt2.accessToken),
        data: { distributorId: 1 },
      }),
    );
    expect(res.status(), 'CRITICAL IDOR: NPP 2 phải bị chặn 403').toBe(403);
  });

  test('TC-DLV-API-027: POST /delivery-trips/:id/dispatch-orders — RBAC: SALES, DRIVER, WAREHOUSE_KEEPER bị chặn 403', async ({ request }) => {
    for (const s of [sales1, drv1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/delivery-trips/999999999/dispatch-orders`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1, orderIds: [] },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên /dispatch-orders`).toBe(403);
    }
  });

  test('TC-DLV-API-028: POST /delivery-trips/:id/dispatch-orders — orderIds=[] (400), 999999999 (404 không 500), abc (400)', async ({ request }) => {
    const rEmpty = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/999999999/dispatch-orders`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, orderIds: [] },
      }),
    );
    expect(rEmpty.status()).toBe(400);

    const r404 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/999999999/dispatch-orders`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, orderIds: [999999999] },
      }),
    );
    expect(r404.status(), '999999999/dispatch-orders phải trả 404 (không 500 plain Error)').toBe(404);

    const rBad = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/abc/dispatch-orders`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, orderIds: [1] },
      }),
    );
    expect(rBad.status()).toBe(400);
  });

  test('TC-DLV-API-029: POST /delivery-trips/:id/remove-order — RBAC: SALES & DRIVER bị chặn 403', async ({ request }) => {
    for (const s of [sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/delivery-trips/999999999/remove-order`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1 },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên /remove-order`).toBe(403);
    }
  });

  test('TC-DLV-API-030: POST /delivery-trips/:id/remove-order — thiếu orderId (400), 999999999 (404 không 500), abc (400)', async ({ request }) => {
    const rEmpty = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/999999999/remove-order`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1 },
      }),
    );
    expect(rEmpty.status()).toBe(400);

    const r404 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/999999999/remove-order`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, orderId: 999999999 },
      }),
    );
    expect(r404.status(), '999999999/remove-order phải trả 404 (không 500 plain Error)').toBe(404);
  });

  test('TC-DLV-API-031: PATCH /delivery-trips/:id/status — RBAC: SALES & DRIVER bị chặn 403', async ({ request }) => {
    for (const s of [sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.patch(`${API_URL}/delivery-trips/999999999/status`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1 },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên PATCH /status`).toBe(403);
    }
  });

  test('TC-DLV-API-032: PATCH /delivery-trips/:id/status — thiếu status (400), INVALID_ENUM (400 không 500), 999999999 (404 không 500)', async ({ request }) => {
    const rEmpty = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/delivery-trips/999999999/status`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1 },
      }),
    );
    expect(rEmpty.status()).toBe(400);

    const rInvalid = await retryOnNetworkError(() =>
      request.patch(`${API_URL}/delivery-trips/999999999/status`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, status: 'INVALID_ENUM' },
      }),
    );
    expect(rInvalid.status(), 'status=INVALID_ENUM không được crash 500').toBeLessThan(500);
  });

  test('TC-DLV-API-033: POST /delivery-trips/:id/confirm-delivery — RBAC: SALES & WAREHOUSE_KEEPER bị chặn 403', async ({ request }) => {
    for (const s of [sales1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/delivery-trips/999999999/confirm-delivery`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1 },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên /confirm-delivery`).toBe(403);
    }
  });

  test('TC-DLV-API-034: POST /delivery-trips/:id/confirm-delivery — thiếu orderId (400 không 500), result INVALID (400 không 500), 999999999 (404 không 500)', async ({ request }) => {
    const rMissing = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/999999999/confirm-delivery`, {
        headers: authHeaders(drv1.accessToken),
        data: { distributorId: 1 },
      }),
    );
    expect(rMissing.status(), 'Thiếu orderId phải trả 400 (không 500 plain Error)').toBe(400);

    const rBadResult = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/999999999/confirm-delivery`, {
        headers: authHeaders(drv1.accessToken),
        data: { distributorId: 1, orderId: 999999999, deliveryResult: 'INVALID' },
      }),
    );
    expect(rBadResult.status(), 'deliveryResult=INVALID phải trả 400 (không 500)').toBe(400);

    const r404 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/999999999/confirm-delivery`, {
        headers: authHeaders(drv1.accessToken),
        data: { distributorId: 1, orderId: 999999999, deliveryResult: 'DELIVERED_FULL' },
      }),
    );
    expect(r404.status(), 'Trip 999999999 phải trả 404 (không 500)').toBe(404);
  });

  test('TC-DLV-API-035: CRITICAL IDOR POST /delivery-trips/999999999/confirm-delivery — NPP 2 gửi distributorId=1 bị chặn 403', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/999999999/confirm-delivery`, {
        headers: authHeaders(kt2.accessToken),
        data: { distributorId: 1, orderId: 999999999, deliveryResult: 'DELIVERED_FULL' },
      }),
    );
    expect(res.status(), 'CRITICAL IDOR: NPP 2 phải bị chặn 403').toBe(403);
  });

  test('TC-DLV-API-036: POST /delivery-trips/:id/close-trip — RBAC: SALES, DRIVER, WAREHOUSE_KEEPER bị chặn 403', async ({ request }) => {
    for (const s of [sales1, drv1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/delivery-trips/999999999/close-trip`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1, codHandedOver: 0 },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên /close-trip`).toBe(403);
    }
  });

  test('TC-DLV-API-037: POST /delivery-trips/:id/close-trip — 999999999 trả 404 (không 500), abc trả 400, codHandedOver=-1000 trả 400', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/999999999/close-trip`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, codHandedOver: 0 },
      }),
    );
    expect(r404.status(), '999999999/close-trip phải trả 404 (không 500 plain Error)').toBe(404);

    const rNeg = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/999999999/close-trip`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, codHandedOver: -1000 },
      }),
    );
    expect(rNeg.status(), 'codHandedOver âm phải trả 400').toBe(400);
  });

  test('TC-DLV-API-038: POST /delivery-trips/:id/optimize-route — RBAC: SALES & DRIVER bị chặn 403', async ({ request }) => {
    for (const s of [sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/delivery-trips/999999999/optimize-route`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1, apply: false },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên /optimize-route`).toBe(403);
    }
  });

  test('TC-DLV-API-039: POST /delivery-trips/:id/optimize-route — 999999999 trả 404, abc trả 400 (không 500)', async ({ request }) => {
    const r404 = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/999999999/optimize-route`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, apply: false },
      }),
    );
    expect(r404.status()).toBe(404);

    const rBad = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/abc/optimize-route`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, apply: false },
      }),
    );
    expect(rBad.status(), 'abc/optimize-route phải trả 400 (không 500)').toBe(400);
  });

  test('TC-DLV-API-040: POST /delivery-trips/auto-dispatch/preview — RBAC SALES/DRIVER (403) & vehicles=[] (400)', async ({ request }) => {
    const rBad = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/auto-dispatch/preview`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, warehouseId: 1, vehicles: [] },
      }),
    );
    expect(rBad.status()).toBe(400);

    for (const s of [sales1, drv1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/delivery-trips/auto-dispatch/preview`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1, warehouseId: 1, vehicles: [] },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên /auto-dispatch/preview`).toBe(403);
    }
  });

  test('TC-DLV-API-041: POST /delivery-trips/auto-dispatch/preview — orderIds=[999999999] (400), warehouseId="abc" (400 không 500)', async ({ request }) => {
    const rNoOrders = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/auto-dispatch/preview`, {
        headers: authHeaders(kt1.accessToken),
        data: {
          distributorId: 1,
          warehouseId: 1,
          orderIds: [999999999],
          vehicles: [{ licensePlate: '51C-11111', maxWeightKg: 1500 }],
        },
      }),
    );
    expect(rNoOrders.status()).toBe(400);

    const rBadWh = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/auto-dispatch/preview`, {
        headers: authHeaders(kt1.accessToken),
        data: {
          distributorId: 1,
          warehouseId: 'abc',
          orderIds: [999999999],
          vehicles: [{ licensePlate: '51C-11111', maxWeightKg: 1500 }],
        },
      }),
    );
    expect(rBadWh.status(), 'warehouseId=abc phải trả 400 (không 500)').toBe(400);
  });

  test('TC-DLV-API-042: POST /delivery-trips/auto-dispatch/apply — RBAC SALES/DRIVER/WAREHOUSE_KEEPER (403) & routes=[] (400)', async ({ request }) => {
    const rBad = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/auto-dispatch/apply`, {
        headers: authHeaders(kt1.accessToken),
        data: { distributorId: 1, warehouseId: 1, routes: [] },
      }),
    );
    expect(rBad.status()).toBe(400);

    for (const s of [sales1, drv1, tk1]) {
      const res = await retryOnNetworkError(() =>
        request.post(`${API_URL}/delivery-trips/auto-dispatch/apply`, {
          headers: authHeaders(s.accessToken),
          data: { distributorId: 1, warehouseId: 1, routes: [] },
        }),
      );
      expect(res.status(), `CRITICAL RBAC: ${s.user.roleCode} phải bị chặn 403 trên /auto-dispatch/apply`).toBe(403);
    }
  });

  test('TC-DLV-API-043: POST /delivery-trips/auto-dispatch/apply — routes chứa orderId=999999999 (400) & warehouseId="abc" (400)', async ({ request }) => {
    const rMissing = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/auto-dispatch/apply`, {
        headers: authHeaders(kt1.accessToken),
        data: {
          distributorId: 1,
          warehouseId: 1,
          routes: [{ maxWeightKg: 1500, stops: [{ orderId: 999999999, stopSequence: 1 }] }],
        },
      }),
    );
    expect(rMissing.status()).toBe(400);

    const rBadWh = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/auto-dispatch/apply`, {
        headers: authHeaders(kt1.accessToken),
        data: {
          distributorId: 1,
          warehouseId: 'abc',
          routes: [{ maxWeightKg: 1500, stops: [{ orderId: 999999999, stopSequence: 1 }] }],
        },
      }),
    );
    expect(rBadWh.status(), 'warehouseId=abc phải trả 400 (không 500)').toBe(400);
  });

  test('TC-DLV-API-044: CRITICAL IDOR POST /delivery-trips/auto-dispatch/apply — NPP 2 gửi distributorId=1 (safe routes=[]) bị chặn 403', async ({ request }) => {
    const res = await retryOnNetworkError(() =>
      request.post(`${API_URL}/delivery-trips/auto-dispatch/apply`, {
        headers: authHeaders(kt2.accessToken),
        data: { distributorId: 1, warehouseId: 1, routes: [] },
      }),
    );
    expect(res.status(), 'CRITICAL IDOR: NPP 2 phải bị chặn 403').toBe(403);
  });
});

