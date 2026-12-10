# BATCH-012 — Báo Cáo Kết Quả Kiểm Thử Tự Động (Module 13: Web Bán Hàng B2B & Thanh Toán Trực Tuyến)

## 1. Thông tin chung
- **Batch:** `BATCH-012` — Module 13: Cổng Web Bán hàng B2B/B2C (`/shop`), Chi tiết Sản phẩm (`/shop/products/:id`), Đăng ký & Đăng nhập Khách hàng 3 bước (`/shop/auth`), Hồ sơ & Đơn hàng (`/shop/account`), Giỏ hàng & Đặt hàng (`/shop/checkout`), Thanh toán VietQR / PayOS / COD (`/shop/payment/:orderCode`) & Cloudinary Media RBAC.
- **Môi trường kiểm thử:** Staging (`dms-tradeledger-frontend-staging.onrender.com` & `dms-tradeledger-backend-staging.onrender.com/api`)
- **Bộ Test Case:** [batch-012-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/shop/batch-012-test-cases.md)
- **Cấu hình Playwright:** [playwright.batch-012.config.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright.batch-012.config.ts)
- **Cam kết an toàn dữ liệu Staging:** **100% đạt** (API chỉ đọc/negative/RBAC/PII/signature zero DB mutation; E2E mock 100% thao tác ghi `register`, `resubmit`, `orders`, `payment`, `sandbox` qua `page.route()`).

## 2. Kết quả thực thi

| Nhóm kiểm thử | Spec File | Tổng số TC | Passed | Failed (Lỗi sản phẩm) | Skipped | False Positive |
|---|---|---:|---:|---:|---:|---:|
| **API (`b12-api`)** | `shop-catalog-media.api.spec.ts` | 28 | 22 | 6 | 0 | 0 |
| **E2E (`b12-e2e`)** | `shop-storefront-auth.e2e.spec.ts` | 26 | 25 | 1 | 0 | 0 |
| **E2E (`b12-e2e`)** | `shop-checkout-payment-account.e2e.spec.ts` | 22 | 22 | 0 | 0 | 0 |
| **Tổng cộng** | | **76** | **69** | **7** | **0** | **0** |

## 3. Cấu trúc mã nguồn kiểm thử
- **Helpers (`testing/automation/playwright/tests/batch-012/shop/helpers/`):**
  - [shop-env.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-012/shop/helpers/shop-env.ts)
  - [shop-mocks.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-012/shop/helpers/shop-mocks.ts)
- **API Specs (`testing/automation/playwright/tests/batch-012/shop/api/`):**
  - [shop-catalog-media.api.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-012/shop/api/shop-catalog-media.api.spec.ts) (`28 TCs`)
- **E2E Specs (`testing/automation/playwright/tests/batch-012/shop/e2e/`):**
  - [shop-storefront-auth.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-012/shop/e2e/shop-storefront-auth.e2e.spec.ts) (`26 TCs`)
  - [shop-checkout-payment-account.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-012/shop/e2e/shop-checkout-payment-account.e2e.spec.ts) (`22 TCs`)

## 4. Tóm tắt các lỗi phát hiện

| Mã lỗi | Mức độ | Test Case | Tóm tắt |
|---|---|---|---|
| `BUG-B12-001` | **HIGH (Security)** | `TC-SHOP-API-022` | `@Public() GET /shop/orders/:orderCode` trả thông tin địa chỉ & SĐT khách hàng không cần xác thực |
| `BUG-B12-002` | **HIGH (Security)** | `TC-SHOP-API-028` | `@Public() POST /media/registration-signature` & `registration-upload` không có auth/rate-limit/CAPTCHA |
| `BUG-B12-003` | **HIGH (Backend)** | `TC-SHOP-API-009, 010, 011, 013` | Crash HTTP `500` do `BigInt("abc")` trên 4 endpoint Shop (`/promotions`, `/products`, `/products/:id`, `/cart/evaluate`) |
| `BUG-B12-005` | **MEDIUM (Frontend)** | `TC-SHOP-E2E-024 -> 025` | `ShopAuth.jsx` validate `taxCode`/`contactPhone` ngay cả khi đổi sang `CONSUMER` (input đã ẩn khỏi DOM) |
| `BUG-B12-004` | **LOW (UX)** | `TC-SHOP-E2E-012` | `ShopShell` Modal `"Tra cứu mã đơn"` thiếu phím `Escape` để đóng |

Chi tiết nguyên nhân, dòng mã nguồn và khuyến nghị sửa lỗi xem tại [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-012/shop/bugs.md).

## 5. Tài liệu & Bằng chứng
- JSON Result: [results.json](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-012/shop/results.json)
- Bugs Log: [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-012/shop/bugs.md)
- Ảnh chụp bằng chứng (`testing/reports/batch-012/shop/screenshots/`):
  - [b12-shop-home.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-012/shop/screenshots/b12-shop-home.png)
  - [b12-shop-product-detail.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-012/shop/screenshots/b12-shop-product-detail.png)
  - [b12-shop-register-step1-errors.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-012/shop/screenshots/b12-shop-register-step1-errors.png)
  - [b12-shop-checkout.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-012/shop/screenshots/b12-shop-checkout.png)
  - [b12-shop-payment-vietqr.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-012/shop/screenshots/b12-shop-payment-vietqr.png)
  - [b12-shop-account-approved.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-012/shop/screenshots/b12-shop-account-approved.png)
