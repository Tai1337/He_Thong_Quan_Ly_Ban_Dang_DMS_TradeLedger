# BATCH-011 — Báo Cáo Kết Quả Kiểm Thử Tự Động (Module 12: Tuyến Bán Hàng, Vận Hành & Thông Báo)

## 1. Thông tin chung
- **Batch:** `BATCH-011` — Module 12: Phân luồng bán hàng (`/operations/calendar`), Biểu đồ tiến độ Gantt (`/operations/gantt`), Thông báo (`Notifications`) & Sức khỏe hệ thống (`/health`)
- **Môi trường kiểm thử:** Staging (`dms-tradeledger-frontend-staging.onrender.com` & `dms-tradeledger-backend-staging.onrender.com/api`)
- **Bộ Test Case:** [batch-011-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/operations/batch-011-test-cases.md)
- **Cấu hình Playwright:** [playwright.batch-011.config.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright.batch-011.config.ts)
- **Cam kết an toàn dữ liệu Staging:** **100% đạt** (API read-only/negative/RBAC/IDOR zero DB write; E2E mock 100% thao tác ghi bằng `page.route()`).

## 2. Kết quả thực thi

| Nhóm kiểm thử | Tổng số TC | Passed | Failed (Lỗi sản phẩm) | Skipped | False Positive |
|---|---:|---:|---:|---:|---:|
| **API (`b11-api`)** | 24 | 14 | 10 | 0 | 0 |
| **E2E (`b11-e2e`)** | 32 | 27 | 5 | 0 | 0 |
| **Tổng cộng** | **56** | **41** | **15** | **0** | **0** |

## 3. Cấu trúc mã nguồn kiểm thử
- **API Specs (`testing/automation/playwright/tests/batch-011/operations/api/`):**
  - `operations-health-notif.api.spec.ts` (`24 TCs`)
- **E2E Specs (`testing/automation/playwright/tests/batch-011/operations/e2e/`):**
  - `operations-calendar-gantt.e2e.spec.ts` (`32 TCs`)

## 4. Các phát hiện trọng yếu
Chi tiết **7 nhóm lỗi gốc** (`2 CRITICAL`, `4 HIGH`, `1 LOW`) xem tại [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-011/operations/bugs.md).

## 5. Tài liệu & Bằng chứng
- JSON Result: [results.json](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-011/operations/results.json)
- Bugs Log: [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-011/operations/bugs.md)
