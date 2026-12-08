import { test, expect } from '@playwright/test';
import { API_URL, apiLogin, apiLogout, authHeaders } from '../helpers/admin-env';

test.describe('BATCH-002 API — Quản trị Web Shop & Duyệt Khách Hàng', () => {
  let adminToken = '';

  test.beforeAll(async ({ request }) => {
    const session = await apiLogin(request, 'admin');
    adminToken = session.accessToken;
  });

  test.afterAll(async ({ request }) => {
    await apiLogout(request, adminToken);
  });

  test('TC-ADM-API-020: GET /api/shop/admin/registrations lọc theo status, accountType, search & đối chiếu summary', async ({
    request,
  }) => {
    for (const status of ['PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'ALL']) {
      const res = await request.get(`${API_URL}/shop/admin/registrations?status=${status}`, {
        headers: authHeaders(adminToken),
      });
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(Array.isArray(body.data)).toBe(true);
      expect(body.summary.totalCount).toBe(
        body.summary.pendingCount + body.summary.approvedCount + body.summary.rejectedCount,
      );
    }

    for (const accountType of ['STORE', 'CONSUMER', 'ALL']) {
      const res = await request.get(
        `${API_URL}/shop/admin/registrations?status=ALL&accountType=${accountType}&search=test`,
        { headers: authHeaders(adminToken) },
      );
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(Array.isArray(body.data)).toBe(true);
    }
  });

  test('TC-ADM-API-021: GET /api/shop/admin/registrations với Enum sai (INVALID_STATUS / INVALID_TYPE) không được crash 500', async ({
    request,
  }) => {
    const badStatus = await request.get(`${API_URL}/shop/admin/registrations?status=INVALID_STATUS`, {
      headers: authHeaders(adminToken),
    });
    expect(
      [200, 400],
      `status=INVALID_STATUS gây crash HTTP ${badStatus.status()} thay vì 400`,
    ).toContain(badStatus.status());

    const badType = await request.get(`${API_URL}/shop/admin/registrations?accountType=INVALID_TYPE`, {
      headers: authHeaders(adminToken),
    });
    expect(
      [200, 400],
      `accountType=INVALID_TYPE gây crash HTTP ${badType.status()} thay vì 400`,
    ).toContain(badType.status());
  });

  test('TC-ADM-API-022: GET /api/shop/admin/registrations/:id với ID 999999 (404) và ID abc (400)', async ({
    request,
  }) => {
    const notFoundRes = await request.get(`${API_URL}/shop/admin/registrations/999999`, {
      headers: authHeaders(adminToken),
    });
    expect(notFoundRes.status()).toBe(404);

    const badIdRes = await request.get(`${API_URL}/shop/admin/registrations/abc`, {
      headers: authHeaders(adminToken),
    });
    expect(
      badIdRes.status(),
      `GET /shop/admin/registrations/abc không được crash 500 (thực tế: ${badIdRes.status()})`,
    ).toBe(400);
  });

  test('TC-ADM-API-023: PATCH /api/shop/admin/registrations/999999/approve kiểm tra Guard Clauses bắt buộc', async ({
    request,
  }) => {
    const invalidPayloads = [
      {
        label: 'addressVerified=false',
        data: { addressVerified: false, coordinatesVerified: true, distributorId: '1', latitude: 10.77, longitude: 106.7 },
      },
      {
        label: 'coordinatesVerified=false',
        data: { addressVerified: true, coordinatesVerified: false, distributorId: '1', latitude: 10.77, longitude: 106.7 },
      },
      {
        label: 'thiếu distributorId',
        data: { addressVerified: true, coordinatesVerified: true, distributorId: '', latitude: 10.77, longitude: 106.7 },
      },
    ];

    for (const item of invalidPayloads) {
      const res = await request.patch(`${API_URL}/shop/admin/registrations/999999/approve`, {
        headers: authHeaders(adminToken),
        data: item.data,
      });
      expect(res.status(), `Approve ${item.label} phải trả 400`).toBe(400);
    }
  });

  test('TC-ADM-API-024: PATCH /approve kiểm thử Giá trị biên GPS (-90..90 / -180..180) và Null/Empty coercion', async ({
    request,
  }) => {
    const baseValid = {
      addressVerified: true,
      coordinatesVerified: true,
      distributorId: '1',
    };

    // Ngoài biên & NaN -> 400
    const outOfRange = [
      { label: 'lat=-90.01', latitude: -90.01, longitude: 0 },
      { label: 'lat=90.01', latitude: 90.01, longitude: 0 },
      { label: 'lng=-180.01', latitude: 0, longitude: -180.01 },
      { label: 'lng=180.01', latitude: 0, longitude: 180.01 },
      { label: 'lat=NaN', latitude: 'not-a-number', longitude: 106.7 },
    ];
    for (const c of outOfRange) {
      const res = await request.patch(`${API_URL}/shop/admin/registrations/999999/approve`, {
        headers: authHeaders(adminToken),
        data: { ...baseValid, latitude: c.latitude, longitude: c.longitude },
      });
      expect(res.status(), `GPS ngoài biên (${c.label}) phải trả 400`).toBe(400);
    }

    // Biên hợp lệ (-90/-180, 90/180) -> vượt GPS guard và trả 404 do hồ sơ 999999 không tồn tại
    for (const edge of [
      { latitude: -90, longitude: -180 },
      { latitude: 90, longitude: 180 },
    ]) {
      const res = await request.patch(`${API_URL}/shop/admin/registrations/999999/approve`, {
        headers: authHeaders(adminToken),
        data: { ...baseValid, ...edge },
      });
      expect(res.status(), `GPS đúng biên (${edge.latitude}, ${edge.longitude}) phải qua guard và trả 404`).toBe(404);
    }

    // Null & Empty string -> PHẢI trả 400 (bắt bug Number(null) === 0 lọt qua guard!)
    for (const nullCase of [
      { label: 'null/null', latitude: null, longitude: null },
      { label: 'empty/empty', latitude: '', longitude: '' },
    ]) {
      const res = await request.patch(`${API_URL}/shop/admin/registrations/999999/approve`, {
        headers: authHeaders(adminToken),
        data: { ...baseValid, latitude: nullCase.latitude, longitude: nullCase.longitude },
      });
      expect(
        res.status(),
        `GPS ${nullCase.label} phải bị chặn 400 (thực tế ${res.status()} do Number(null/'')===0 lọt qua guard)`,
      ).toBe(400);
    }
  });

  test('TC-ADM-API-025: PATCH /approve với distributorId không tồn tại (404), distributorId chữ & customer ID chữ (400)', async ({
    request,
  }) => {
    const base = { addressVerified: true, coordinatesVerified: true, latitude: 10.77, longitude: 106.7 };

    const missingDist = await request.patch(`${API_URL}/shop/admin/registrations/999999/approve`, {
      headers: authHeaders(adminToken),
      data: { ...base, distributorId: '999999' },
    });
    expect(missingDist.status()).toBe(404);

    const badDistId = await request.patch(`${API_URL}/shop/admin/registrations/999999/approve`, {
      headers: authHeaders(adminToken),
      data: { ...base, distributorId: 'abc' },
    });
    expect(badDistId.status(), `distributorId="abc" không được crash 500 (thực tế: ${badDistId.status()})`).toBe(400);

    const badCustId = await request.patch(`${API_URL}/shop/admin/registrations/abc/approve`, {
      headers: authHeaders(adminToken),
      data: { ...base, distributorId: '1' },
    });
    expect(badCustId.status(), `customerId="abc" không được crash 500 (thực tế: ${badCustId.status()})`).toBe(400);
  });

  test('TC-ADM-API-026: PATCH /reject kiểm tra reason rỗng/khoảng trắng/null (400), sai kiểu (400), ID 999999 (404), ID abc (400)', async ({
    request,
  }) => {
    for (const reason of ['', '   ', null]) {
      const res = await request.patch(`${API_URL}/shop/admin/registrations/999999/reject`, {
        headers: authHeaders(adminToken),
        data: { reason },
      });
      expect(res.status(), `Reject với reason=${JSON.stringify(reason)} phải trả 400`).toBe(400);
    }

    const notFound = await request.patch(`${API_URL}/shop/admin/registrations/999999/reject`, {
      headers: authHeaders(adminToken),
      data: { reason: 'Thiếu ảnh mặt tiền cửa hàng' },
    });
    expect(notFound.status()).toBe(404);

    const badType = await request.patch(`${API_URL}/shop/admin/registrations/999999/reject`, {
      headers: authHeaders(adminToken),
      data: { reason: 12345 },
    });
    expect(badType.status(), `reason=12345 không được crash 500 (thực tế: ${badType.status()})`).toBe(400);

    const badId = await request.patch(`${API_URL}/shop/admin/registrations/abc/reject`, {
      headers: authHeaders(adminToken),
      data: { reason: 'Lý do hợp lệ' },
    });
    expect(badId.status(), `reject ID="abc" không được crash 500 (thực tế: ${badId.status()})`).toBe(400);
  });

  test('TC-ADM-API-027: Đọc dữ liệu banners, products-media (+ search) & categories-media đúng schema', async ({
    request,
  }) => {
    const [bannersRes, productsRes, catsRes] = await Promise.all([
      request.get(`${API_URL}/shop/admin/banners`, { headers: authHeaders(adminToken) }),
      request.get(`${API_URL}/shop/admin/products-media`, { headers: authHeaders(adminToken) }),
      request.get(`${API_URL}/shop/admin/categories-media`, { headers: authHeaders(adminToken) }),
    ]);

    expect(bannersRes.status()).toBe(200);
    const banners = await bannersRes.json();
    expect(banners.success).toBe(true);
    expect(Array.isArray(banners.data)).toBe(true);

    expect(productsRes.status()).toBe(200);
    const products = await productsRes.json();
    expect(products.success).toBe(true);
    expect(Array.isArray(products.data)).toBe(true);
    expect(products.data.length).toBeGreaterThanOrEqual(1);

    const firstSku = products.data[0].sku;
    const searchProdRes = await request.get(
      `${API_URL}/shop/admin/products-media?search=${encodeURIComponent(firstSku)}`,
      { headers: authHeaders(adminToken) },
    );
    expect(searchProdRes.status()).toBe(200);
    const searchProd = await searchProdRes.json();
    expect(searchProd.data.some((p: any) => p.sku === firstSku)).toBe(true);

    const emptyProdRes = await request.get(`${API_URL}/shop/admin/products-media?search=__khong_ton_tai__`, {
      headers: authHeaders(adminToken),
    });
    expect(emptyProdRes.status()).toBe(200);
    expect((await emptyProdRes.json()).data).toEqual([]);

    expect(catsRes.status()).toBe(200);
    const cats = await catsRes.json();
    expect(cats.success).toBe(true);
    expect(Array.isArray(cats.data)).toBe(true);
  });

  test('TC-ADM-API-028: POST /api/shop/admin/banners chặn imageUrl rỗng/null, startDate > endDate, ngày sai định dạng & sai kiểu', async ({
    request,
  }) => {
    // 1. imageUrl rỗng / khoảng trắng / null -> 400
    for (const imageUrl of ['', '   ', null]) {
      const res = await request.post(`${API_URL}/shop/admin/banners`, {
        headers: authHeaders(adminToken),
        data: { imageUrl, placement: 'HERO_MAIN' },
      });
      expect(res.status()).toBe(400);
    }

    // 2. startDate > endDate -> 400
    const badRange = await request.post(`${API_URL}/shop/admin/banners`, {
      headers: authHeaders(adminToken),
      data: {
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
        startDate: '2026-12-31',
        endDate: '2026-01-01',
      },
    });
    expect(badRange.status()).toBe(400);

    // 3. startDate sai định dạng ("not-a-date") -> phải trả 400, không crash 500
    const invalidDate = await request.post(`${API_URL}/shop/admin/banners`, {
      headers: authHeaders(adminToken),
      data: {
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
        startDate: 'not-a-date',
      },
    });
    if (invalidDate.status() === 201) {
      const created = await invalidDate.json();
      if (created?.data?.id) {
        await request.delete(`${API_URL}/shop/admin/banners/${created.data.id}`, {
          headers: authHeaders(adminToken),
        });
      }
    }
    expect(
      invalidDate.status(),
      `startDate="not-a-date" không được crash 500 (thực tế: ${invalidDate.status()})`,
    ).toBe(400);

    // 4. imageUrl sai kiểu (number) -> phải trả 400, không crash 500
    const badType = await request.post(`${API_URL}/shop/admin/banners`, {
      headers: authHeaders(adminToken),
      data: { imageUrl: 12345 },
    });
    expect(badType.status(), `imageUrl=12345 không được crash 500 (thực tế: ${badType.status()})`).toBe(400);
  });

  test('TC-ADM-API-029: PATCH & DELETE /api/shop/admin/banners/:id với ID 999999 (404) và ID abc (400)', async ({
    request,
  }) => {
    const patch404 = await request.patch(`${API_URL}/shop/admin/banners/999999`, {
      headers: authHeaders(adminToken),
      data: { isActive: false },
    });
    expect(patch404.status()).toBe(404);

    const del404 = await request.delete(`${API_URL}/shop/admin/banners/999999`, {
      headers: authHeaders(adminToken),
    });
    expect(del404.status()).toBe(404);

    const patchBad = await request.patch(`${API_URL}/shop/admin/banners/abc`, {
      headers: authHeaders(adminToken),
      data: { isActive: false },
    });
    expect(patchBad.status(), `PATCH /banners/abc không được crash 500 (thực tế: ${patchBad.status()})`).toBe(400);

    const delBad = await request.delete(`${API_URL}/shop/admin/banners/abc`, {
      headers: authHeaders(adminToken),
    });
    expect(delBad.status(), `DELETE /banners/abc không được crash 500 (thực tế: ${delBad.status()})`).toBe(400);
  });

  test('TC-ADM-API-030: PATCH ảnh Sản phẩm, ảnh Danh mục & Ngân hàng VietQR NPP với ID 999999 (404) và ID abc (400)', async ({
    request,
  }) => {
    const prod404 = await request.patch(`${API_URL}/shop/admin/products/999999/images`, {
      headers: authHeaders(adminToken),
      data: { imageUrl: 'https://example.com/p.jpg' },
    });
    expect(prod404.status()).toBe(404);

    const cat404 = await request.patch(`${API_URL}/shop/admin/categories/999999/image`, {
      headers: authHeaders(adminToken),
      data: { imageUrl: 'https://example.com/c.jpg' },
    });
    expect(cat404.status()).toBe(404);

    const bank404 = await request.patch(`${API_URL}/shop/admin/distributors/999999/bank`, {
      headers: authHeaders(adminToken),
      data: { bankCode: 'MB', bankAccountNo: '0901234567', bankAccountName: 'TEST' },
    });
    expect(bank404.status()).toBe(404);

    const prodBad = await request.patch(`${API_URL}/shop/admin/products/abc/images`, {
      headers: authHeaders(adminToken),
      data: { imageUrl: 'https://example.com/p.jpg' },
    });
    expect(prodBad.status(), `PATCH /products/abc/images trả ${prodBad.status()} thay vì 400`).toBe(400);

    const catBad = await request.patch(`${API_URL}/shop/admin/categories/abc/image`, {
      headers: authHeaders(adminToken),
      data: { imageUrl: 'https://example.com/c.jpg' },
    });
    expect(catBad.status(), `PATCH /categories/abc/image trả ${catBad.status()} thay vì 400`).toBe(400);

    const bankBad = await request.patch(`${API_URL}/shop/admin/distributors/abc/bank`, {
      headers: authHeaders(adminToken),
      data: { bankCode: 'MB' },
    });
    expect(bankBad.status(), `PATCH /distributors/abc/bank trả ${bankBad.status()} thay vì 400`).toBe(400);
  });
});

