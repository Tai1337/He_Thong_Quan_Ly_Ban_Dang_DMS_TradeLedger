# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: shop\api\shop-catalog-media.api.spec.ts >> BATCH-012 API — Shop Storefront, Customer Auth, Cart & Media RBAC (28 TCs — Zero Staging DB Mutation) >> TC-SHOP-API-028: HIGH SECURITY — @Public() POST /media/registration-signature không được cấp chữ ký Cloudinary vô điều kiện không xác thực/CAPTCHA
- Location: playwright\tests\batch-012\shop\api\shop-catalog-media.api.spec.ts:311:3

# Error details

```
Error: BUG HIGH: @Public() POST /media/registration-signature cấp chữ ký Cloudinary không có rate-limit/CAPTCHA/token

expect(received).toBe(expected) // Object.is equality

Expected: false
Received: true
```

# Test source

```ts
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
  274 |   });
  275 | 
  276 |   test('TC-SHOP-API-025: POST /media/admin-signature & /media/admin-upload từ chối 401 khi chưa đăng nhập', async ({ request }) => {
  277 |     const r1 = await request.post(`${API_URL}/media/admin-signature`, { data: { folder: 'banners' } });
  278 |     const r2 = await request.post(`${API_URL}/media/admin-upload`, { data: {} });
  279 |     expect(r1.status()).toBe(401);
  280 |     expect(r2.status()).toBe(401);
  281 |   });
  282 | 
  283 |   test('TC-SHOP-API-026: RBAC — SALES, WAREHOUSE_KEEPER, DRIVER bị chặn 403 trên POST /media/admin-signature & /media/admin-upload', async ({ request }) => {
  284 |     for (const sess of [sales, warehouse, driver]) {
  285 |       const r1 = await request.post(`${API_URL}/media/admin-signature`, {
  286 |         headers: authHeaders(sess.accessToken),
  287 |         data: { folder: 'banners' },
  288 |       });
  289 |       const r2 = await request.post(`${API_URL}/media/admin-upload`, {
  290 |         headers: authHeaders(sess.accessToken),
  291 |         data: {},
  292 |       });
  293 |       expect(r1.status()).toBe(403);
  294 |       expect(r2.status()).toBe(403);
  295 |     }
  296 |   });
  297 | 
  298 |   test('TC-SHOP-API-027: ADMIN & ACCOUNTANT gọi POST /media/admin-upload thiếu imageData trả 400 (được phép qua Guard)', async ({ request }) => {
  299 |     const rAdmin = await request.post(`${API_URL}/media/admin-upload`, {
  300 |       headers: authHeaders(admin.accessToken),
  301 |       data: { folder: 'banners' },
  302 |     });
  303 |     const rAcc = await request.post(`${API_URL}/media/admin-upload`, {
  304 |       headers: authHeaders(accountant.accessToken),
  305 |       data: { folder: 'products' },
  306 |     });
  307 |     expect(rAdmin.status()).toBe(400);
  308 |     expect(rAcc.status()).toBe(400);
  309 |   });
  310 | 
  311 |   test('TC-SHOP-API-028: HIGH SECURITY — @Public() POST /media/registration-signature không được cấp chữ ký Cloudinary vô điều kiện không xác thực/CAPTCHA', async ({ request }) => {
  312 |     const res = await request.post(`${API_URL}/media/registration-signature`);
  313 |     const body = await res.json().catch(() => ({}));
  314 |     const issuedUnprotectedSig = res.status() < 400 && Boolean(body?.data?.signature);
  315 |     expect(
  316 |       issuedUnprotectedSig,
  317 |       'BUG HIGH: @Public() POST /media/registration-signature cấp chữ ký Cloudinary không có rate-limit/CAPTCHA/token',
> 318 |     ).toBe(false);
      |       ^ Error: BUG HIGH: @Public() POST /media/registration-signature cấp chữ ký Cloudinary không có rate-limit/CAPTCHA/token
  319 |   });
  320 | });
  321 | 
  322 | 
```