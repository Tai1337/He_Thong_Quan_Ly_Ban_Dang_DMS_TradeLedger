# BATCH-007 — Báo Cáo Kết Quả Kiểm Thử Tự Động (Module 5: Bán Hàng SO & Hóa Đơn AR)

## 1. Thông tin chung
- **Batch:** `BATCH-007` — Module 5: Bán hàng (`Sales Orders`) & Công nợ Hóa đơn (`AR Invoices`)
- **Môi trường kiểm thử:** Staging (`dms-tradeledger-frontend-staging.onrender.com` & `dms-tradeledger-backend-staging.onrender.com/api`)
- **Bộ Test Case:** [batch-007-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/sales/batch-007-test-cases.md)
- **Cấu hình Playwright:** [playwright.batch-007.config.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright.batch-007.config.ts)
- **Cam kết an toàn dữ liệu Staging:** **100% đạt** (API chỉ gọi read-only / negative / RBAC / IDOR không tạo bản ghi; E2E mock 100% thao tác ghi bằng `page.route()`).

## 2. Kết quả thực thi

| Nhóm kiểm thử | Tổng số TC | Passed | Failed (Lỗi sản phẩm) | Skipped | False Positive |
|---|---:|---:|---:|---:|---:|
| **API (`b7-api`)** | 44 | 10 | 34 | 0 | 0 |
| **E2E (`b7-e2e`)** | 84 | 75 | 9 | 0 | 0 |
| **Tổng cộng** | **128** | **85** | **43** | **0** | **0** |

## 3. Cấu trúc mã nguồn kiểm thử
- **API Specs (`testing/automation/playwright/tests/batch-007/sales/api/`):**
  - `sales-read-export.api.spec.ts` (`18 TCs`)
  - `sales-workflow.api.spec.ts` (`14 TCs`)
  - `invoice-ar.api.spec.ts` (`12 TCs`)
- **E2E Specs (`testing/automation/playwright/tests/batch-007/sales/e2e/`):**
  - `sales-order-list.e2e.spec.ts` (`24 TCs`)
  - `sales-order-modals.e2e.spec.ts` (`20 TCs`)
  - `sales-order-detail.e2e.spec.ts` (`28 TCs`)
  - `sales-rbac-isolation.e2e.spec.ts` (`12 TCs`)

## 4. Các phát hiện trọng yếu
Chi tiết toàn bộ **13 lỗi sản phẩm** (`3 CRITICAL`, `5 HIGH`, `3 MEDIUM`, `2 LOW`) xem tại [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-007/sales/bugs.md).
- **Nhóm bảo mật khẩn cấp (CRITICAL):** Thiếu `@Roles`/`@RequirePermissions` trên toàn bộ 24 endpoint `SalesOrderController` & `InvoiceController`, Multi-NPP IDOR cho phép NPP 2 đọc/tải Excel công nợ & đơn bán hàng NPP 1, và Frontend hardcode `distributorId=1` / `[NPP-TEST] Nhà Phân Phối Test`.
- **Nhóm ổn định (HIGH):** Crash `500` do `BigInt("ALL")` & `BigInt("abc")`, `GET /invoices/999999999` trả `200 null`, `POST /invoices/:id/payments` ném raw `Error` gây `500`.
- **Nhóm UI/UX (MEDIUM/LOW):** Thiếu `DELIVERY_FAILED` trong bộ lọc, typo `"VNBH"`, raw enum `"PENDING"` trong `Rpt005Modal`, thiếu phím `Esc` trên 3 modal.

## 5. Tài liệu & Bằng chứng
- JSON Result: [results.json](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-007/sales/results.json)
- Bugs Log: [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-007/sales/bugs.md)
