# BATCH-009 — Báo Cáo Kết Quả Kiểm Thử Tự Động (Module 10: Khuyến Mãi & Bù Trừ Thu Hồi KM)

## 1. Thông tin chung
- **Batch:** `BATCH-009` — Module 10: Chương trình Khuyến mãi (`PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT`), Công văn A4, Gợi ý Xả kho & Thu hồi Bù trừ KM (`Claims`)
- **Môi trường kiểm thử:** Staging (`dms-tradeledger-frontend-staging.onrender.com` & `dms-tradeledger-backend-staging.onrender.com/api`)
- **Bộ Test Case:** [batch-009-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/promotions/batch-009-test-cases.md)
- **Cấu hình Playwright:** [playwright.batch-009.config.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright.batch-009.config.ts)
- **Cam kết an toàn dữ liệu Staging:** **100% đạt** (API read-only/negative/RBAC/IDOR zero DB write; E2E mock 100% thao tác ghi bằng `page.route()`).

## 2. Kết quả thực thi

| Nhóm kiểm thử | Tổng số TC | Passed | Failed (Lỗi sản phẩm) | Skipped | False Positive |
|---|---:|---:|---:|---:|---:|
| **API (`b9-api`)** | 34 | 16 | 18 | 0 | 0 |
| **E2E (`b9-e2e`)** | 54 | 43 | 11 | 0 | 0 |
| **Tổng cộng** | **88** | **59** | **29** | **0** | **0** |

## 3. Cấu trúc mã nguồn kiểm thử
- **API Specs (`testing/automation/playwright/tests/batch-009/promotions/api/`):**
  - `promotion-crud-eval.api.spec.ts` (`24 TCs`)
  - `promotion-claims.api.spec.ts` (`10 TCs`)
- **E2E Specs (`testing/automation/playwright/tests/batch-009/promotions/e2e/`):**
  - `promotion-list-modals.e2e.spec.ts` (`32 TCs`)
  - `promotion-claims-rbac.e2e.spec.ts` (`22 TCs`)

## 4. Các phát hiện trọng yếu
Chi tiết **12 nhóm lỗi gốc** (`2 CRITICAL`, `4 HIGH`, `5 MEDIUM`, `1 LOW`) xem tại [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-009/promotions/bugs.md).

## 5. Tài liệu & Bằng chứng
- JSON Result: [results.json](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-009/promotions/results.json)
- Bugs Log: [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-009/promotions/bugs.md)
