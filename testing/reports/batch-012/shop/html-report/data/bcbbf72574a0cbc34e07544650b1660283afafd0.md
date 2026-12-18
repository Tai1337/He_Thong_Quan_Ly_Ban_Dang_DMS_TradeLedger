# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: shop\api\shop-catalog-media.api.spec.ts >> BATCH-012 API — Shop Storefront, Customer Auth, Cart & Media RBAC (28 TCs — Zero Staging DB Mutation) >> TC-SHOP-API-013: BVA — POST /shop/cart/evaluate với productId="abc" hoặc distributorId="abc" phải trả 400 (không crash 500)
- Location: playwright\tests\batch-012\shop\api\shop-catalog-media.api.spec.ts:169:3

# Error details

```
Error: BUG: POST /shop/cart/evaluate với productId="abc" crash 500

expect(received).toBe(expected) // Object.is equality

Expected: 400
Received: 500
```

# Test source

```ts
  73  |     expect(body.success).toBe(true);
  74  |     expect(Array.isArray(body.data)).toBe(true);
  75  |   });
  76  | 
  77  |   test('TC-SHOP-API-004: GET /shop/promotions công khai (không lọc và lọc ?distributorId=1) trả 200', async ({ request }) => {
  78  |     const r1 = await request.get(`${API_URL}/shop/promotions`);
  79  |     const r2 = await request.get(`${API_URL}/shop/promotions?distributorId=1`);
  80  |     expect(r1.status()).toBe(200);
  81  |     expect(r2.status()).toBe(200);
  82  |     expect(Array.isArray((await r1.json()).data)).toBe(true);
  83  |     expect(Array.isArray((await r2.json()).data)).toBe(true);
  84  |   });
  85  | 
  86  |   test('TC-SHOP-API-005: GET /shop/products hỗ trợ phân trang, lọc inStockOnly, sortBy & minPrice/maxPrice', async ({ request }) => {
  87  |     const res = await request.get(
  88  |       `${API_URL}/shop/products?page=1&limit=10&sortBy=price_asc&inStockOnly=true&minPrice=1000&maxPrice=5000000`,
  89  |     );
  90  |     expect(res.status()).toBe(200);
  91  |     const body = await res.json();
  92  |     expect(body.success).toBe(true);
  93  |     expect(Array.isArray(body.data)).toBe(true);
  94  |     for (const p of body.data) {
  95  |       expect(p.inStock).toBe(true);
  96  |     }
  97  |   });
  98  | 
  99  |   test('TC-SHOP-API-006: GET /shop/products?accountType=STORE áp dụng chiết khấu giá sỉ B2B (-12%) so với CONSUMER', async ({ request }) => {
  100 |     const rCons = await request.get(`${API_URL}/shop/products?limit=5&accountType=CONSUMER`);
  101 |     const rStore = await request.get(`${API_URL}/shop/products?limit=5&accountType=STORE`);
  102 |     expect(rCons.status()).toBe(200);
  103 |     expect(rStore.status()).toBe(200);
  104 |     const bCons = await rCons.json();
  105 |     const bStore = await rStore.json();
  106 |     if (bCons.data?.length > 0 && bStore.data?.length > 0) {
  107 |       const pStore = bStore.data.find((x: any) => String(x.id) === String(bCons.data[0].id));
  108 |       if (pStore && Number(bCons.data[0].activePrice) > 0) {
  109 |         expect(Number(pStore.activePrice)).toBeLessThanOrEqual(Number(bCons.data[0].activePrice));
  110 |       }
  111 |     }
  112 |   });
  113 | 
  114 |   test('TC-SHOP-API-007: GET /shop/products/:id với ID sản phẩm hợp lệ trả 200 kèm quy cách & sản phẩm liên quan', async ({ request }) => {
  115 |     const pid = sampleProductId || '1';
  116 |     const res = await request.get(`${API_URL}/shop/products/${pid}`);
  117 |     expect([200, 404]).toContain(res.status());
  118 |     if (res.status() === 200) {
  119 |       const body = await res.json();
  120 |       expect(body.data?.id).toBeTruthy();
  121 |       expect(body.data?.sku).toBeTruthy();
  122 |     }
  123 |   });
  124 | 
  125 |   test('TC-SHOP-API-008: GET /shop/products/999999999 không tồn tại trả 404 NotFound', async ({ request }) => {
  126 |     const res = await request.get(`${API_URL}/shop/products/999999999`);
  127 |     expect(res.status()).toBe(404);
  128 |   });
  129 | 
  130 |   // =========================================================================
  131 |   // 2. BVA BigInt & CART PROMOTION EVALUATION — TC-SHOP-API-009..013
  132 |   // =========================================================================
  133 |   test('TC-SHOP-API-009: BVA — GET /shop/promotions?distributorId=abc phải trả 400 (không crash 500 BigInt)', async ({ request }) => {
  134 |     const res = await request.get(`${API_URL}/shop/promotions?distributorId=abc`);
  135 |     expect(res.status(), 'BUG: GET /shop/promotions?distributorId=abc crash 500 BigInt').toBe(400);
  136 |   });
  137 | 
  138 |   test('TC-SHOP-API-010: BVA — GET /shop/products?categoryId=abc & ?distributorId=abc phải trả 400 (không crash 500 BigInt)', async ({ request }) => {
  139 |     const r1 = await request.get(`${API_URL}/shop/products?categoryId=abc`);
  140 |     const r2 = await request.get(`${API_URL}/shop/products?distributorId=abc`);
  141 |     expect.soft(r1.status(), 'BUG: categoryId=abc crash 500').toBe(400);
  142 |     expect.soft(r2.status(), 'BUG: distributorId=abc crash 500').toBe(400);
  143 |     expect(r1.status()).toBe(400);
  144 |     expect(r2.status()).toBe(400);
  145 |   });
  146 | 
  147 |   test('TC-SHOP-API-011: BVA — GET /shop/products/abc phải trả 400 (không crash 500 BigInt)', async ({ request }) => {
  148 |     const res = await request.get(`${API_URL}/shop/products/abc`);
  149 |     expect(res.status(), 'BUG: GET /shop/products/abc crash 500 BigInt').toBe(400);
  150 |   });
  151 | 
  152 |   test('TC-SHOP-API-012: POST /shop/cart/evaluate tính tạm tính & khuyến mãi hợp lệ (items rỗng & items hợp lệ)', async ({ request }) => {
  153 |     const rEmpty = await request.post(`${API_URL}/shop/cart/evaluate`, {
  154 |       data: { accountType: 'CONSUMER', items: [] },
  155 |     });
  156 |     expect(rEmpty.status()).toBeLessThan(500);
  157 | 
  158 |     if (sampleProductId) {
  159 |       const rValid = await request.post(`${API_URL}/shop/cart/evaluate`, {
  160 |         data: { accountType: 'STORE', distributorId: '1', items: [{ productId: sampleProductId, quantity: 2 }] },
  161 |       });
  162 |       expect([200, 201]).toContain(rValid.status());
  163 |       const body = await rValid.json();
  164 |       expect(body.success).toBe(true);
  165 |       expect(Number(body.data?.subtotal)).toBeGreaterThanOrEqual(0);
  166 |     }
  167 |   });
  168 | 
  169 |   test('TC-SHOP-API-013: BVA — POST /shop/cart/evaluate với productId="abc" hoặc distributorId="abc" phải trả 400 (không crash 500)', async ({ request }) => {
  170 |     const res = await request.post(`${API_URL}/shop/cart/evaluate`, {
  171 |       data: { accountType: 'STORE', distributorId: 'abc', items: [{ productId: 'abc', quantity: 1 }] },
  172 |     });
> 173 |     expect(res.status(), 'BUG: POST /shop/cart/evaluate với productId="abc" crash 500').toBe(400);
      |                                                                                         ^ Error: BUG: POST /shop/cart/evaluate với productId="abc" crash 500
  174 |   });
  175 | 
  176 |   // =========================================================================
  177 |   // 3. CUSTOMER AUTH & PROTECTED ENDPOINTS — TC-SHOP-API-014..020
  178 |   // =========================================================================
  179 |   test('TC-SHOP-API-014: GET /shop/auth/me & PATCH /shop/auth/resubmit từ chối 401 khi không có Customer JWT', async ({ request }) => {
  180 |     const r1 = await request.get(`${API_URL}/shop/auth/me`);
  181 |     const r2 = await request.patch(`${API_URL}/shop/auth/resubmit`, { data: {} });
  182 |     expect(r1.status()).toBe(401);
  183 |     expect(r2.status()).toBe(401);
  184 |   });
  185 | 
  186 |   test('TC-SHOP-API-015: POST /shop/orders & GET /shop/my-orders từ chối 401 khi chưa đăng nhập khách hàng', async ({ request }) => {
  187 |     const r1 = await request.post(`${API_URL}/shop/orders`, { data: { items: [] } });
  188 |     const r2 = await request.get(`${API_URL}/shop/my-orders`);
  189 |     expect(r1.status()).toBe(401);
  190 |     expect(r2.status()).toBe(401);
  191 |   });
  192 | 
  193 |   test('TC-SHOP-API-016: ERP Staff JWT (ADMIN) không được dùng thay cho CustomerJwtGuard trên /shop/auth/me & /shop/my-orders (401)', async ({ request }) => {
  194 |     const r1 = await request.get(`${API_URL}/shop/auth/me`, { headers: authHeaders(admin.accessToken) });
  195 |     const r2 = await request.get(`${API_URL}/shop/my-orders`, { headers: authHeaders(admin.accessToken) });
  196 |     expect(r1.status()).toBe(401);
  197 |     expect(r2.status()).toBe(401);
  198 |   });
  199 | 
  200 |   test('TC-SHOP-API-017: POST /shop/auth/login với SĐT không tồn tại hoặc sai mật khẩu trả 401/400 (không lộ stack trace)', async ({ request }) => {
  201 |     const r1 = await request.post(`${API_URL}/shop/auth/login`, {
  202 |       data: { phone: '0999999998', password: 'wrongpassword' },
  203 |     });
  204 |     const r2 = await request.post(`${API_URL}/shop/auth/login`, {
  205 |       data: { phone: '', password: '' },
  206 |     });
  207 |     expect([400, 401]).toContain(r1.status());
  208 |     expect([400, 401]).toContain(r2.status());
  209 |   });
  210 | 
  211 |   test('TC-SHOP-API-018: POST /shop/auth/register thiếu trường bắt buộc trả 400 BadRequest (không tạo rác DB)', async ({ request }) => {
  212 |     const res = await request.post(`${API_URL}/shop/auth/register`, {
  213 |       data: { accountType: 'STORE', phone: '123', password: '12' },
  214 |     });
  215 |     expect(res.status()).toBe(400);
  216 |   });
  217 | 
  218 |   test('TC-SHOP-API-019: POST /shop/auth/check-availability với SĐT chưa tồn tại trả 200/201 valid=true', async ({ request }) => {
  219 |     const res = await request.post(`${API_URL}/shop/auth/check-availability`, {
  220 |       data: { step: 1, phone: '0989999991' },
  221 |     });
  222 |     expect([200, 201]).toContain(res.status());
  223 |     const body = await res.json();
  224 |     expect(body.success).toBe(true);
  225 |     expect(body.valid).toBe(true);
  226 |   });
  227 | 
  228 |   test('TC-SHOP-API-020: POST /shop/auth/check-availability với định dạng SĐT/Email sai trả về fieldErrors rõ ràng', async ({ request }) => {
  229 |     const res = await request.post(`${API_URL}/shop/auth/check-availability`, {
  230 |       data: { step: 1, phone: 'invalid-phone', email: 'not-an-email' },
  231 |     });
  232 |     expect(res.status()).toBeLessThan(500);
  233 |   });
  234 | 
  235 |   // =========================================================================
  236 |   // 4. PUBLIC ORDER LOOKUP SECURITY — TC-SHOP-API-021..022
  237 |   // =========================================================================
  238 |   test('TC-SHOP-API-021: GET /shop/orders/KHONG-TON-TAI-999 trả 404 NotFound', async ({ request }) => {
  239 |     const res = await request.get(`${API_URL}/shop/orders/KHONG-TON-TAI-999`);
  240 |     expect(res.status()).toBe(404);
  241 |   });
  242 | 
  243 |   test('TC-SHOP-API-022: HIGH SECURITY — GET /shop/orders/:orderCode công khai không được rò rỉ PII (SĐT/địa chỉ chi tiết) khi không xác thực', async ({ request }) => {
  244 |     const targetCode = sampleOrderCode || 'SO-202612-001';
  245 |     const res = await request.get(`${API_URL}/shop/orders/${encodeURIComponent(targetCode)}`);
  246 |     if (res.status() === 200) {
  247 |       const body = await res.json();
  248 |       const d = body.data || {};
  249 |       const leaksPii = Boolean(
  250 |         d.retailer?.phone || d.customerPhone || d.shippingAddress || d.retailer?.address,
  251 |       );
  252 |       expect(
  253 |         leaksPii,
  254 |         `BUG HIGH PII LEAK: @Public() GET /shop/orders/${targetCode} trả thông tin địa chỉ/SĐT khách hàng không cần xác thực`,
  255 |       ).toBe(false);
  256 |     } else {
  257 |       expect([401, 403, 404]).toContain(res.status());
  258 |     }
  259 |   });
  260 | 
  261 |   // =========================================================================
  262 |   // 5. MEDIA & CLOUDINARY RBAC — TC-SHOP-API-023..028
  263 |   // =========================================================================
  264 |   test('TC-SHOP-API-023: GET /media/cloudinary-config công khai trả 200 và KHÔNG lộ apiSecret', async ({ request }) => {
  265 |     const res = await request.get(`${API_URL}/media/cloudinary-config`);
  266 |     expect(res.status()).toBe(200);
  267 |     const raw = await res.text();
  268 |     expect(raw).not.toMatch(/apiSecret|CLOUDINARY_API_SECRET/i);
  269 |   });
  270 | 
  271 |   test('TC-SHOP-API-024: POST /media/registration-upload thiếu imageData trả 400 BadRequest', async ({ request }) => {
  272 |     const res = await request.post(`${API_URL}/media/registration-upload`, { data: {} });
  273 |     expect(res.status()).toBe(400);
```