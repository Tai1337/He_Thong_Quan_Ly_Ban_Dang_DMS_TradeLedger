# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: shop\api\shop-catalog-media.api.spec.ts >> BATCH-012 API — Shop Storefront, Customer Auth, Cart & Media RBAC (28 TCs — Zero Staging DB Mutation) >> TC-SHOP-API-022: HIGH SECURITY — GET /shop/orders/:orderCode công khai không được rò rỉ PII (SĐT/địa chỉ chi tiết) khi không xác thực
- Location: playwright\tests\batch-012\shop\api\shop-catalog-media.api.spec.ts:243:3

# Error details

```
Error: BUG HIGH PII LEAK: @Public() GET /shop/orders/SO-202611-3002 trả thông tin địa chỉ/SĐT khách hàng không cần xác thực

expect(received).toBe(expected) // Object.is equality

Expected: false
Received: true
```

# Test source

```ts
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
  173 |     expect(res.status(), 'BUG: POST /shop/cart/evaluate với productId="abc" crash 500').toBe(400);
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
> 255 |       ).toBe(false);
      |         ^ Error: BUG HIGH PII LEAK: @Public() GET /shop/orders/SO-202611-3002 trả thông tin địa chỉ/SĐT khách hàng không cần xác thực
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
  318 |     ).toBe(false);
  319 |   });
  320 | });
  321 | 
  322 | 
```