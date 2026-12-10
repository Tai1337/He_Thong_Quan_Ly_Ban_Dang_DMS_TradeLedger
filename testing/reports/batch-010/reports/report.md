# BATCH-010 — Báo Cáo Kết Quả Kiểm Thử Tự Động (Module 11: Báo Cáo Tài Chính, Kế Toán & Thanh Toán)

## 1. Thông tin chung
- **Batch:** `BATCH-010` — Module 11: Báo cáo Doanh số (`RPT057`, `RPT061`, `RPT005`), Lãi lỗ (`P&L`), Công nợ (`AR Aging`), Dòng tiền & Chi phí (`Cash Flow`), Bù trừ PO KM (`Purchase Promo`), Hiệu suất Đa NPP & Thanh toán Webhook VietQR
- **Môi trường kiểm thử:** Staging (`dms-tradeledger-frontend-staging.onrender.com` & `dms-tradeledger-backend-staging.onrender.com/api`)
- **Bộ Test Case:** [batch-010-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/reports/batch-010-test-cases.md)
- **Cấu hình Playwright:** [playwright.batch-010.config.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright.batch-010.config.ts)
- **Cam kết an toàn dữ liệu Staging:** **100% đạt** (API read-only/negative/RBAC/IDOR zero DB write; E2E mock 100% thao tác ghi bằng `page.route()`).

## 2. Kết quả thực thi

| Nhóm kiểm thử | Tổng số TC | Passed | Failed (Lỗi sản phẩm) | Skipped | False Positive |
|---|---:|---:|---:|---:|---:|
| **API (`b10-api`)** | 38 | 24 | 14 | 0 | 0 |
| **E2E (`b10-e2e`)** | 41 | 37 | 4 | 0 | 0 |
| **Tổng cộng** | **79** | **61** | **18** | **0** | **0** |

## 3. Cấu trúc mã nguồn kiểm thử
- **API Specs (`testing/automation/playwright/tests/batch-010/reports/api/`):**
  - `reports-core.api.spec.ts` (`22 TCs`)
  - `payments-webhook.api.spec.ts` (`16 TCs`)
- **E2E Specs (`testing/automation/playwright/tests/batch-010/reports/e2e/`):**
  - `reports-sales-pnl.e2e.spec.ts` (`26 TCs`)
  - `reports-finance-rbac.e2e.spec.ts` (`15 TCs`)

## 4. Các phát hiện trọng yếu
Chi tiết **10 nhóm lỗi gốc** (`3 CRITICAL`, `3 HIGH`, `3 MEDIUM`, `1 LOW`) xem tại [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-010/reports/bugs.md).

## 5. Tài liệu & Bằng chứng
- JSON Result: [results.json](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-010/reports/results.json)
- Bugs Log: [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-010/reports/bugs.md)
