# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: shop\e2e\shop-storefront-auth.e2e.spec.ts >> BATCH-012 E2E — Web Bán Hàng B2B Storefront (/shop) >> TC-SHOP-E2E-012: Phím Esc phải đóng được Modal Tra cứu mã đơn (kiểm tra BUG thiếu phím Esc)
- Location: playwright\tests\batch-012\shop\e2e\shop-storefront-auth.e2e.spec.ts:134:3

# Error details

```
Error: BUG: ShopShell Modal Tra cứu mã đơn thiếu phím Esc

expect(received).toBe(expected) // Object.is equality

Expected: false
Received: true
```

# Page snapshot

```yaml
- generic [ref=e2]:
  - generic [ref=e3]:
    - banner [ref=e4]:
      - generic [ref=e6]:
        - generic [ref=e7]:
          - link "Kênh Quản Trị ERP" [ref=e8] [cursor=pointer]:
            - /url: /
          - link "Trở thành Điểm bán B2B" [ref=e10] [cursor=pointer]:
            - /url: /shop/auth?tab=register
          - button "Tra cứu mã đơn" [ref=e12] [cursor=pointer]
        - generic [ref=e20]:
          - link "Chiến dịch KM" [ref=e21] [cursor=pointer]:
            - /url: "#campaigns"
          - link "Đơn hàng của tôi" [ref=e26] [cursor=pointer]:
            - /url: /shop/account
          - generic [ref=e32]:
            - link "Đăng Ký" [ref=e33] [cursor=pointer]:
              - /url: /shop/auth?tab=register
            - link "Đăng Nhập" [ref=e35] [cursor=pointer]:
              - /url: /shop/auth
      - generic [ref=e37]:
        - link "Logo DMS-NPP TradeLedger TradeLedger DMS-NPP Shop" [ref=e38] [cursor=pointer]:
          - /url: /shop
          - img "Logo DMS-NPP TradeLedger" [ref=e40]
          - generic [ref=e41]:
            - strong [ref=e42]: TradeLedger
            - generic [ref=e43]: DMS-NPP Shop
        - generic [ref=e44]:
          - generic [ref=e45]:
            - textbox "Tìm kiếm sản phẩm, mã SKU, ngành hàng phân phối..." [ref=e46]
            - button "Tìm kiếm" [ref=e47] [cursor=pointer]
          - generic [ref=e51]:
            - button "Nước Giải Khát" [ref=e52] [cursor=pointer]
            - button "Thực Phẩm Khô" [ref=e53] [cursor=pointer]
        - link "3" [ref=e54] [cursor=pointer]:
          - /url: /shop/checkout
    - main [ref=e61]:
      - generic [ref=e63]:
        - generic [ref=e64]:
          - img "Siêu Sale Đại Lý Tháng 12" [ref=e68] [cursor=pointer]
          - generic [ref=e69]:
            - link "ƯU ĐÃI ĐIỂM BÁN Giá Sỉ Đại Lý -12% Đăng ký xác minh GPS & nhập hàng ngay" [ref=e70] [cursor=pointer]:
              - /url: /shop/auth?tab=register
              - generic [ref=e71]: ƯU ĐÃI ĐIỂM BÁN
              - strong [ref=e72]: Giá Sỉ Đại Lý -12%
              - generic [ref=e73]: Đăng ký xác minh GPS & nhập hàng ngay
            - link "THANH TOÁN 0Đ PHÍ VietQR 24/7 Tự Động Quét mã xác nhận tức thì • Hỗ trợ COD" [ref=e74] [cursor=pointer]:
              - /url: /shop/checkout
              - generic [ref=e75]: THANH TOÁN 0Đ PHÍ
              - strong [ref=e76]: VietQR 24/7 Tự Động
              - generic [ref=e77]: Quét mã xác nhận tức thì • Hỗ trợ COD
        - generic [ref=e78]:
          - button "Chiến dịch KM" [ref=e79] [cursor=pointer]
          - button "Giá Sỉ Đại Lý -12%" [ref=e86] [cursor=pointer]
          - button "Đặt Nhanh B2B" [ref=e93] [cursor=pointer]
          - button "VietQR Tự Động" [ref=e98] [cursor=pointer]
          - button "Giao Nhanh OSRM" [ref=e107] [cursor=pointer]
          - button "Hàng Chuẩn FEFO" [ref=e115] [cursor=pointer]
      - generic [ref=e121]:
        - generic [ref=e122]:
          - generic [ref=e123]:
            - heading "DANH MỤC" [level=2] [ref=e124]
            - generic [ref=e125]:
              - generic [ref=e130]: "Kho NPP:"
              - combobox [ref=e131]:
                - option "Tất cả Nhà Phân Phối" [selected]
                - option "NPP Miền Nam 1 (HCM)"
                - option "NPP Miền Bắc 2 (HN)"
          - generic [ref=e132]:
            - button "Tất Cả Sản Phẩm 2 SP" [ref=e133] [cursor=pointer]:
              - generic [ref=e140]: Tất Cả Sản Phẩm
              - generic [ref=e141]: 2 SP
            - button "Nước Giải Khát 2 SP" [ref=e142] [cursor=pointer]:
              - generic [ref=e148]: Nước Giải Khát
              - generic [ref=e149]: 2 SP
            - button "Thực Phẩm Khô 1 SP" [ref=e150] [cursor=pointer]:
              - generic [ref=e156]: Thực Phẩm Khô
              - generic [ref=e157]: 1 SP
        - generic [ref=e159]:
          - generic [ref=e160]:
            - heading "CHƯƠNG TRÌNH KHUYẾN MÃI ĐANG CHẠY" [level=2] [ref=e161]
            - generic [ref=e166]: Tự động áp dụng khi đặt hàng
          - generic [ref=e167]:
            - generic [ref=e168]:
              - generic [ref=e169]: GIẢM 10%
              - strong [ref=e170]: Giảm 10% Nước Giải Khát
              - generic [ref=e171]: Áp dụng đến 1/1/2027
            - generic [ref=e172]:
              - generic [ref=e173]: MUA 5 TẶNG 1
              - strong [ref=e174]: Mua 5 Thùng Tặng 1 Thùng
              - generic [ref=e175]: Áp dụng đến 1/1/2027
        - generic [ref=e176]:
          - generic [ref=e177]:
            - generic [ref=e178]:
              - generic [ref=e179]: Sắp xếp theo
              - button "Phổ biến" [ref=e181] [cursor=pointer]
              - button "Mới nhất" [ref=e182] [cursor=pointer]
              - combobox "Sắp xếp theo giá hoặc tên" [ref=e183] [cursor=pointer]:
                - option "Giá / Tên" [selected]
                - 'option "Giá: Thấp đến Cao"'
                - 'option "Giá: Cao đến Thấp"'
                - 'option "Tên: A → Z"'
              - button "Khoảng giá" [ref=e186] [cursor=pointer]
              - generic [ref=e190] [cursor=pointer]:
                - checkbox "Chỉ hiện còn hàng" [ref=e191]
                - generic [ref=e192]: Chỉ hiện còn hàng
            - generic [ref=e193]:
              - generic [ref=e194]:
                - strong [ref=e195]: "4"
                - text: / 2 SP
              - generic [ref=e196]:
                - button "Lưới" [ref=e197] [cursor=pointer]
                - button "Đặt nhanh B2B" [ref=e203] [cursor=pointer]
          - generic [ref=e205]:
            - article [ref=e206]:
              - 'link "SKU-PEPSI-24 Kho: 150" [ref=e207] [cursor=pointer]':
                - /url: /shop/product/1001
                - generic [ref=e208]: SKU-PEPSI-24
                - generic [ref=e214]: "Kho: 150"
              - generic [ref=e215]:
                - link "Thùng Pepsi Lon 330ml (24 Lon)" [ref=e216] [cursor=pointer]:
                  - /url: /shop/product/1001
                - generic [ref=e217]:
                  - generic [ref=e218]: THÙNG
                  - generic [ref=e219]: • 24 LON
                - strong [ref=e221]: 240.000 đ
                - button "Thêm vào giỏ" [ref=e222] [cursor=pointer]
            - article [ref=e229]:
              - link "SKU-AQUA-24 Hết hàng" [ref=e230] [cursor=pointer]:
                - /url: /shop/product/1002
                - generic [ref=e231]: SKU-AQUA-24
                - generic [ref=e237]: Hết hàng
              - generic [ref=e238]:
                - link "Thùng Nước Suối Aquafina 500ml" [ref=e239] [cursor=pointer]:
                  - /url: /shop/product/1002
                - generic [ref=e240]:
                  - generic [ref=e241]: THÙNG
                  - generic [ref=e242]: • 24 CHAI
                - strong [ref=e244]: 120.000 đ
                - button "Tạm hết" [disabled] [ref=e245]
            - article [ref=e252]:
              - 'link "SKU-MI-HAOHAO Kho: 45" [ref=e253] [cursor=pointer]':
                - /url: /shop/product/1003
                - generic [ref=e254]: SKU-MI-HAOHAO
                - generic [ref=e260]: "Kho: 45"
              - generic [ref=e261]:
                - link "Thùng Mì Hảo Hảo Tôm Chua Cay (30 Gói)" [ref=e262] [cursor=pointer]:
                  - /url: /shop/product/1003
                - generic [ref=e263]:
                  - generic [ref=e264]: THÙNG
                  - generic [ref=e265]: • 30 GÓI
                - strong [ref=e267]: 560.000 đ
                - button "Thêm vào giỏ" [ref=e268] [cursor=pointer]
            - article [ref=e275]:
              - 'link "SKU-7UP-24 Kho: 150" [ref=e276] [cursor=pointer]':
                - /url: /shop/product/1004
                - generic [ref=e277]: SKU-7UP-24
                - generic [ref=e283]: "Kho: 150"
              - generic [ref=e284]:
                - link "Thùng 7Up Lon 330ml (Trang 2)" [ref=e285] [cursor=pointer]:
                  - /url: /shop/product/1004
                - generic [ref=e286]:
                  - generic [ref=e287]: THÙNG
                  - generic [ref=e288]: • 24 LON
                - strong [ref=e290]: 240.000 đ
                - button "Thêm vào giỏ" [ref=e291] [cursor=pointer]
          - generic [ref=e298]: Đã hiển thị toàn bộ 2 sản phẩm
    - contentinfo [ref=e303]:
      - generic [ref=e304]:
        - generic [ref=e305]:
          - generic [ref=e306]:
            - img "Logo DMS-NPP TradeLedger" [ref=e307]
            - strong [ref=e308]: DMS-NPP TradeLedger Shop
          - paragraph [ref=e309]: Cổng đặt hàng trực tuyến chuẩn doanh nghiệp phân phối — quản lý tồn kho lô FEFO, định vị giao nhận GPS chính xác, thanh toán COD & VietQR 24/7 tự động đối soát.
        - generic [ref=e310]:
          - heading "Chăm sóc khách hàng" [level=4] [ref=e311]
          - list [ref=e312]:
            - listitem [ref=e313]: Đăng ký Điểm bán B2B hưởng chiết khấu sỉ -12%
            - listitem [ref=e314]: Admin xác minh thông tin, địa chỉ & tọa độ GPS
            - listitem [ref=e315]: Hỗ trợ thanh toán VietQR tự động & COD khi nhận hàng
        - generic [ref=e316]:
          - heading "Liên kết nhanh" [level=4] [ref=e317]
          - list [ref=e318]:
            - listitem [ref=e319]:
              - link "Trang chủ Cửa hàng" [ref=e320] [cursor=pointer]:
                - /url: /shop
            - listitem [ref=e321]:
              - link "Đăng ký mở tài khoản" [ref=e322] [cursor=pointer]:
                - /url: /shop/auth?tab=register
            - listitem [ref=e323]:
              - link "Theo dõi hồ sơ & Đơn hàng" [ref=e324] [cursor=pointer]:
                - /url: /shop/account
            - listitem [ref=e325]:
              - link "Đăng nhập ERP Nội bộ" [ref=e326] [cursor=pointer]:
                - /url: /login
      - generic [ref=e327]: © 2026 DMS-NPP TradeLedger. All rights reserved.
  - generic:
    - status [ref=e330]:
      - generic [ref=e334]:
        - generic [ref=e335]: Thông báo lỗi
        - generic [ref=e336]: Giá tối thiểu không được lớn hơn giá tối đa
      - button "Đóng thông báo" [ref=e337] [cursor=pointer]
    - status [ref=e341]:
      - generic [ref=e346]:
        - generic [ref=e347]: Thành công
        - generic [ref=e348]: Đã thêm 3 THÙNG Thùng Pepsi Lon 330ml (24 Lon) vào giỏ
      - button "Đóng thông báo" [ref=e349] [cursor=pointer]
```

# Test source

```ts
  40  |     await page.locator('select.sp-sort-select').selectOption('price_asc');
  41  |     await expect(page.locator('.sp-product-card').first()).toContainText('Aquafina');
  42  |     await page.locator('select.sp-sort-select').selectOption('price_desc');
  43  |     await expect(page.locator('.sp-product-card').first()).toContainText('Hảo Hảo');
  44  |     await page.locator('.sp-sort-btn', { hasText: 'Phổ biến' }).click();
  45  |   });
  46  | 
  47  |   test('TC-SHOP-E2E-004: Popover lọc giá — Preset "Dưới 200.000 đ" lọc đúng SP & hiển thị chip', async () => {
  48  |     await page.locator('.sp-price-filter-wrap .sp-filter-chip-btn').click();
  49  |     await expect(page.locator('.sp-price-popover')).toBeVisible();
  50  |     await page.locator('.sp-price-presets button', { hasText: 'Dưới 200.000 đ' }).click();
  51  |     await expect(page.locator('.sp-product-card')).toHaveCount(1);
  52  |     await expect(page.locator('.sp-product-card').first()).toContainText('Aquafina');
  53  |   });
  54  | 
  55  |   test('TC-SHOP-E2E-005: Popover lọc giá — Nhập custom min > max báo lỗi toast không áp dụng; nhập khoảng hợp lệ lọc đúng', async () => {
  56  |     await page.locator('.sp-price-filter-wrap .sp-filter-chip-btn').click();
  57  |     await page.locator('.sp-price-inputs input').nth(0).fill('500000');
  58  |     await page.locator('.sp-price-inputs input').nth(1).fill('100000');
  59  |     await page.locator('.sp-price-apply-btn').click();
  60  |     await expect(page.locator('.global-toast-message')).toContainText('Giá tối thiểu không được lớn hơn giá tối đa');
  61  | 
  62  |     await page.locator('.sp-price-inputs input').nth(0).fill('200000');
  63  |     await page.locator('.sp-price-inputs input').nth(1).fill('300000');
  64  |     await page.locator('.sp-price-apply-btn').click();
  65  |     await expect(page.locator('.sp-product-card')).toHaveCount(1);
  66  |     await expect(page.locator('.sp-product-card').first()).toContainText('Pepsi');
  67  |   });
  68  | 
  69  |   test('TC-SHOP-E2E-006: Toggle "Chỉ hiện còn hàng" & nút "Xóa lọc" đặt lại toàn bộ bộ lọc', async () => {
  70  |     await page.locator('button.sp-reset-filter-btn').click();
  71  |     await expect(page.locator('.sp-product-card')).toHaveCount(3);
  72  | 
  73  |     await page.locator('.sp-stock-toggle input[type="checkbox"]').check();
  74  |     await expect(page.locator('.sp-product-card')).toHaveCount(2);
  75  |     await page.locator('button.sp-reset-filter-btn').click();
  76  |     await expect(page.locator('.sp-product-card')).toHaveCount(3);
  77  |   });
  78  | 
  79  |   test('TC-SHOP-E2E-007: Tìm kiếm theo tên/SKU & chống XSS trên ô tìm kiếm Header', async () => {
  80  |     let xssTriggered = false;
  81  |     page.once('dialog', async (d) => { xssTriggered = true; await d.dismiss(); });
  82  | 
  83  |     const searchInput = page.locator('.sh-search-box input');
  84  |     await searchInput.fill('Pepsi');
  85  |     await expect(page.locator('.sp-product-card')).toHaveCount(1);
  86  | 
  87  |     await searchInput.fill(XSS_PAYLOAD);
  88  |     await expect(page.locator('.sp-empty-card')).toContainText('Không tìm thấy sản phẩm phù hợp');
  89  |     expect(xssTriggered).toBe(false);
  90  | 
  91  |     await page.locator('.sh-search-clear').click();
  92  |     await expect(page.locator('.sp-product-card')).toHaveCount(3);
  93  |   });
  94  | 
  95  |   test('TC-SHOP-E2E-008: Chuyển chế độ Lưới <-> Đặt nhanh B2B (Matrix), nhập SL=3 & thêm vào giỏ tăng badge giỏ hàng', async () => {
  96  |     await page.locator('.sp-view-toggle button', { hasText: 'Đặt nhanh B2B' }).click();
  97  |     await expect(page.locator('table.sp-matrix-table')).toBeVisible();
  98  | 
  99  |     const firstRow = page.locator('table.sp-matrix-table tbody tr').first();
  100 |     await firstRow.locator('input.matrix-qty-input').fill('3');
  101 |     await firstRow.locator('button.matrix-add-btn').click();
  102 |     await expect(page.locator('.sh-cart-count')).toHaveText('3');
  103 | 
  104 |     await page.locator('.sp-view-toggle button', { hasText: 'Lưới' }).click();
  105 |     await expect(page.locator('.sp-products-grid')).toBeVisible();
  106 |   });
  107 | 
  108 |   test('TC-SHOP-E2E-009: Sản phẩm hết hàng (Aquafina) vô hiệu hóa nút Thêm vào giỏ', async () => {
  109 |     const outCard = page.locator('.sp-product-card', { hasText: 'Aquafina' });
  110 |     await expect(outCard.locator('button.sp-prod-add')).toBeDisabled();
  111 |     await expect(outCard.locator('button.sp-prod-add')).toContainText('Tạm hết');
  112 |   });
  113 | 
  114 |   test('TC-SHOP-E2E-010: Nút "Xem thêm sản phẩm" (Load More) tải trang 2 và nối thêm sản phẩm', async () => {
  115 |     await page.locator('button.sp-load-more-btn').click();
  116 |     await expect(page.locator('.sp-product-card', { hasText: '7Up' })).toBeVisible();
  117 |     await expect(page.locator('.sp-product-card')).toHaveCount(4);
  118 |   });
  119 | 
  120 |   test('TC-SHOP-E2E-011: Modal "Tra cứu mã đơn" (ShopShell) — Mã hợp lệ hiện thông tin đơn, mã sai báo lỗi', async () => {
  121 |     await page.locator('.sh-topbar button', { hasText: 'Tra cứu mã đơn' }).click();
  122 |     await expect(page.locator('.tl-modal-card')).toBeVisible();
  123 | 
  124 |     await page.locator('.tl-lookup-form input').fill('KHONG-TON-TAI');
  125 |     await page.locator('.tl-lookup-form button[type="submit"]').click();
  126 |     await expect(page.locator('.tl-alert.error')).toBeVisible();
  127 | 
  128 |     await page.locator('.tl-lookup-form input').fill('R-20261210-QR001');
  129 |     await page.locator('.tl-lookup-form button[type="submit"]').click();
  130 |     await expect(page.locator('.tl-lookup-result')).toContainText('R-20261210-QR001');
  131 |     await page.locator('.tl-modal-head .tl-icon-btn').click();
  132 |   });
  133 | 
  134 |   test('TC-SHOP-E2E-012: Phím Esc phải đóng được Modal Tra cứu mã đơn (kiểm tra BUG thiếu phím Esc)', async () => {
  135 |     await page.locator('.sh-topbar button', { hasText: 'Tra cứu mã đơn' }).click();
  136 |     await expect(page.locator('.tl-modal-card')).toBeVisible();
  137 |     await page.keyboard.press('Escape');
  138 |     const stillOpen = await page.locator('.tl-modal-card').isVisible();
  139 |     if (stillOpen) await page.locator('.tl-modal-head .tl-icon-btn').click();
> 140 |     expect(stillOpen, 'BUG: ShopShell Modal Tra cứu mã đơn thiếu phím Esc').toBe(false);
      |                                                                             ^ Error: BUG: ShopShell Modal Tra cứu mã đơn thiếu phím Esc
  141 |   });
  142 | });
  143 | 
  144 | // =========================================================================
  145 | // GROUP B: CHI TIẾT SẢN PHẨM (/shop/product/:id) — TC-SHOP-E2E-013..017
  146 | // =========================================================================
  147 | test.describe('BATCH-012 E2E — Chi Tiết Sản Phẩm (/shop/product/:id)', () => {
  148 |   let page: Page;
  149 | 
  150 |   test.beforeAll(async ({ browser }) => {
  151 |     const context = await browser.newContext();
  152 |     page = await context.newPage();
  153 |     await installShopMocks(page);
  154 |     await page.goto('/shop/product/1001', { waitUntil: 'domcontentloaded' });
  155 |     await expect(page.locator('.detail-info-card h1')).toContainText('Pepsi', { timeout: 20_000 });
  156 |   });
  157 | 
  158 |   test.afterAll(async () => {
  159 |     await page?.context().close();
  160 |   });
  161 | 
  162 |   test('TC-SHOP-E2E-013: Hiển thị đầy đủ SKU, giá, quy cách 1 THÙNG = 24 LON, tồn kho FEFO & sản phẩm cùng ngành hàng', async () => {
  163 |     await expect(page.locator('.detail-sku-badge')).toContainText('SKU-PEPSI-24');
  164 |     await expect(page.locator('.detail-specs-grid')).toContainText('1 THÙNG = 24 LON');
  165 |     await expect(page.locator('.detail-related-sec .related-card')).toHaveCount(2);
  166 |     await saveEvidenceScreenshot(page, 'b12-shop-product-detail.png');
  167 |   });
  168 | 
  169 |   test('TC-SHOP-E2E-014: Chuyển đổi thumbnail Thùng / Kiện <-> Đơn vị lẻ hoạt động mượt', async () => {
  170 |     await page.locator('.detail-thumb-row button', { hasText: 'Đơn vị lẻ' }).click();
  171 |     await expect(page.locator('.detail-thumb-row button', { hasText: 'Đơn vị lẻ' })).toHaveClass(/active/);
  172 |     await page.locator('.detail-thumb-row button', { hasText: 'Thùng / Kiện' }).click();
  173 |     await expect(page.locator('.detail-thumb-row button', { hasText: 'Thùng / Kiện' })).toHaveClass(/active/);
  174 |   });
  175 | 
  176 |   test('TC-SHOP-E2E-015: Tăng/giảm số lượng (biên min=1) cập nhật Tạm tính và Thêm vào giỏ tăng badge', async () => {
  177 |     const qtyInput = page.locator('.qty-stepper input[type="number"]');
  178 |     await page.locator('.qty-stepper button[aria-label="Giảm"]').click();
  179 |     await expect(qtyInput).toHaveValue('1');
  180 | 
  181 |     await page.locator('.qty-stepper button[aria-label="Tăng"]').click();
  182 |     await expect(qtyInput).toHaveValue('2');
  183 |     await expect(page.locator('.qty-line-total')).toContainText('480.000 đ');
  184 | 
  185 |     await page.locator('button.detail-btn-outline', { hasText: 'Thêm vào giỏ hàng' }).click();
  186 |     await expect(page.locator('.sh-cart-count')).toHaveText('2');
  187 |   });
  188 | 
  189 |   test('TC-SHOP-E2E-016: Sản phẩm hết hàng (ID 1002) khóa cả nút Thêm vào giỏ và Đặt mua ngay', async () => {
  190 |     await page.goto('/shop/product/1002', { waitUntil: 'domcontentloaded' });
  191 |     await expect(page.locator('.detail-info-card h1')).toContainText('Aquafina');
  192 |     await expect(page.locator('button.detail-btn-outline')).toBeDisabled();
  193 |     await expect(page.locator('button.detail-btn-primary')).toBeDisabled();
  194 |   });
  195 | 
  196 |   test('TC-SHOP-E2E-017: Truy cập ID sản phẩm không tồn tại (/shop/product/999999) hiện màn hình lỗi sạch', async () => {
  197 |     await page.goto('/shop/product/999999', { waitUntil: 'domcontentloaded' });
  198 |     await expect(page.locator('.detail-error-card')).toBeVisible();
  199 |     await expect(page.locator('.detail-error-card')).toContainText('Không tìm thấy sản phẩm');
  200 |   });
  201 | });
  202 | 
  203 | // =========================================================================
  204 | // GROUP C: ĐĂNG NHẬP & ĐĂNG KÝ KHÁCH HÀNG 3 BƯỚC (/shop/auth) — TC-SHOP-E2E-018..026
  205 | // =========================================================================
  206 | test.describe('BATCH-012 E2E — Đăng Nhập & Đăng Ký Khách Hàng B2B/B2C (/shop/auth)', () => {
  207 |   let page: Page;
  208 | 
  209 |   test.beforeAll(async ({ browser }) => {
  210 |     const context = await browser.newContext();
  211 |     page = await context.newPage();
  212 |     await installShopMocks(page, { loginShouldFail: true });
  213 |     await page.goto('/shop/auth', { waitUntil: 'domcontentloaded' });
  214 |     await expect(page.locator('.sp-auth-card h3')).toContainText('Đăng nhập', { timeout: 20_000 });
  215 |   });
  216 | 
  217 |   test.afterAll(async () => {
  218 |     await page?.context().close();
  219 |   });
  220 | 
  221 |   test('TC-SHOP-E2E-018: Default State Đăng nhập — Nút submit khóa khi trống, nút mắt ẩn/hiện mật khẩu hoạt động', async () => {
  222 |     const submitBtn = page.locator('button.sp-primary-submit');
  223 |     await expect(submitBtn).toBeDisabled();
  224 | 
  225 |     const passInput = page.locator('.sp-password-wrap input');
  226 |     await expect(passInput).toHaveAttribute('type', 'password');
  227 |     await page.locator('.sp-eye-btn').click();
  228 |     await expect(passInput).toHaveAttribute('type', 'text');
  229 |     await page.locator('.sp-eye-btn').click();
  230 |     await expect(passInput).toHaveAttribute('type', 'password');
  231 |   });
  232 | 
  233 |   test('TC-SHOP-E2E-019: Đăng nhập sai mật khẩu hiển thị banner lỗi màu đỏ và ở lại /shop/auth', async () => {
  234 |     await page.locator('.sp-login-form input[type="tel"]').fill('0912345678');
  235 |     await page.locator('.sp-password-wrap input').fill('wrongpass');
  236 |     await page.locator('button.sp-primary-submit').click();
  237 |     await expect(page.locator('.sp-error-banner')).toContainText('không chính xác');
  238 |     await expect(page).toHaveURL(/\/shop\/auth/);
  239 |   });
  240 | 
```