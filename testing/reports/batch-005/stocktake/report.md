# BATCH-005 — Báo Cáo Kết Quả Kiểm Thử Module 8: Kiểm Kê Kho (Stocktake)

## 1. Thông Tin Chung
- **Batch / Module:** `BATCH-005` — Module 8: Kiểm Kê Kho (`Stocktake`)
- **Môi trường kiểm thử:** Staging
  - Frontend: `https://dms-tradeledger-frontend-staging.onrender.com`
  - Backend API: `https://dms-tradeledger-backend-staging.onrender.com/api`
- **Cấu trúc Automation:**
  - Config: [playwright.batch-005.config.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright.batch-005.config.ts)
  - Bộ Test Cases: [batch-005-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/stocktake/batch-005-test-cases.md)
  - Báo cáo lỗi chi tiết: [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/bugs.md)
  - Raw JSON: [results.json](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/results.json)
- **An toàn dữ liệu Staging:** 100% không tạo mới hay chỉnh sửa dữ liệu thật trên Staging (API chỉ chạy GET read-only + Negative/Validation/RBAC/IDOR an toàn; E2E mock toàn bộ thao tác tạo/lưu/gửi/duyệt/từ chối/hủy bằng `page.route()`).

## 2. Tổng Hợp Kết Quả Thực Thi
| Phân nhóm | Số file spec | Tổng TC | PASS | FAIL | SKIP | Tỷ lệ PASS |
|---|---:|---:|---:|---:|---:|---:|
| **API (`b5-api`)** | 2 | 35 | 22 | 13* | 0 | 62.86% |
| **E2E (`b5-e2e`)** | 4 | 82 | 70 | 12 | 0 | 85.37% |
| **Tổng cộng** | **6** | **117** | **92** | **25*** | **0** | **78.63%** |

> **Xác nhận chất lượng kiểm thử:** `0 skipped`, `0 false positives` trên toàn bộ **82 E2E** (`70 PASS / 12 lỗi sản phẩm thật`). Trong 13 ca API FAIL có **12 lỗi sản phẩm thật** và `1` lỗi mạng tức thời Render TLS `ECONNRESET` ở `TC-ST-API-034` (đã PASS ở 2 lượt chạy trước và đã bổ sung `retryOnNetworkError`).

## 3. Phân Bổ Lỗi Theo Mức Độ Nghiêm Trọng
| Mức độ | Số nhóm lỗi | Danh sách mã lỗi |
|---|---:|---|
| **CRITICAL** | 1 | `BUG-B5-001` (IDOR `POST /inventory/counts` ghi đè `dto.distributorId`) |
| **HIGH** | 5 | `BUG-B5-002` (11 API crash HTTP 500), `BUG-B5-003` (Blind Count tính giả lệch `+50`), `BUG-B5-004` (Hardcode `distributorId=1`), `BUG-B5-005` (Export Excel lộ tồn hệ thống kiểm kê mù), `BUG-B5-006` (`reject`/`approve` thiếu state guard & `userId` body) |
| **MEDIUM** | 6 | `BUG-B5-007` (Ô tìm kiếm chết trên cả 2 trang list), `BUG-B5-008` (Thiếu & sai nhãn `CYCLE`), `BUG-B5-009` (`REJECTED` bị khóa read-only), `BUG-B5-010` (Sót nút debug `"Test nhanh"`), `BUG-B5-011` (Cho nhập số âm `-5`), `BUG-B5-012` (Lộ nút tạo phiếu với Thủ kho & `hasVariance` chưa lọc) |
| **LOW** | 1 | `BUG-B5-013` (Stale Modal State & thiếu phím `Esc` modal Upload) |
| **Tổng cộng** | **13** | |

## 4. Chi Tiết Kết Quả Theo Từng Spec File
1. [stocktake-read-export.api.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-005/stocktake/api/stocktake-read-export.api.spec.ts) (`18 TCs`): `13 PASS / 5 FAIL` (`TC-ST-API-008, 009, 010, 013, 015` — lỗi `BUG-B5-002` HTTP 500).
2. [stocktake-workflow.api.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-005/stocktake/api/stocktake-workflow.api.spec.ts) (`17 TCs`): `9 PASS / 8 FAIL` (`TC-ST-API-022` — `BUG-B5-001` IDOR Create; `TC-ST-API-021, 025, 027, 029, 031, 033` — `BUG-B5-002` HTTP 500; `TC-ST-API-034` — transient Render `ECONNRESET`, đã PASS trước đó & bổ sung retry).
3. [stocktake-list.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-005/stocktake/e2e/stocktake-list.e2e.spec.ts) (`25 TCs`): `21 PASS / 4 FAIL` (`TC-ST-E2E-004` `BUG-B5-007`, `005/007` `BUG-B5-008`, `019` `BUG-B5-013`).
4. [stocktake-detail.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-005/stocktake/e2e/stocktake-detail.e2e.spec.ts) (`25 TCs`): `20 PASS / 5 FAIL` (`TC-ST-E2E-025` `BUG-B5-010`, `027` `BUG-B5-011`, `033` `BUG-B5-013`, `043` `BUG-B5-009`, `048` `BUG-B5-004`).
5. [warehouse-stocktake.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-005/stocktake/e2e/warehouse-stocktake.e2e.spec.ts) (`20 TCs`): `18 PASS / 2 FAIL` (`TC-ST-E2E-051` `BUG-B5-007`, `063` `BUG-B5-003`).
6. [stocktake-rbac-isolation.e2e.spec.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-005/stocktake/e2e/stocktake-rbac-isolation.e2e.spec.ts) (`12 TCs`): `11 PASS / 1 FAIL` (`TC-ST-E2E-072` `BUG-B5-012`).

## 5. Điểm Đạt Yêu Cầu Tốt
- `JwtAuthGuard` và `RolesGuard` (`@RequirePermissions`) hoạt động chuẩn xác trên nhóm đọc/xuất (`401` khi chưa đăng nhập, `403` với `SALES`/`DRIVER`, `403` khi `ACCOUNTANT`/`WAREHOUSE_KEEPER` gọi `approve`/`reject`).
- Cách ly đa NPP cho các API đọc (`GET /counts`, `GET /counts/:id`, `GET /warehouse-skus`, `GET /export`) và sửa/hủy (`PUT /items`, `PATCH /cancel`) hoạt động tốt (`kt_kf1292` không đọc hay sửa được phiếu NPP 1).
- Luồng kiểm đếm, nhập lý do mẫu preset, upload CSV lý do hàng loạt, điền khớp tồn hệ thống, lưu nháp chống double-click, duyệt/từ chối của Admin và in biên bản vận hành ổn định.

## 6. Ảnh Chụp Bằng Chứng (Screenshots)
- [b5-e2e-counts-list-default.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/screenshots/b5-e2e-counts-list-default.png)
- [b5-e2e-detail-draft-debug-btn-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/screenshots/b5-e2e-detail-draft-debug-btn-bug.png)
- [b5-e2e-npp2-counts-hardcoded-wh-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/screenshots/b5-e2e-npp2-counts-hardcoded-wh-bug.png)
- [b5-e2e-thukho-counts-create-btn-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/screenshots/b5-e2e-thukho-counts-create-btn-bug.png)
- [b5-e2e-wh-blind-count-variance-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/screenshots/b5-e2e-wh-blind-count-variance-bug.png)
- [b5-e2e-wh-blind-count.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/screenshots/b5-e2e-wh-blind-count.png)
- [b5-e2e-wh-stocktake-list.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/screenshots/b5-e2e-wh-stocktake-list.png)

## 7. Khuyến Nghị Ưu Tiên Khắc Phục
1. **Khẩn cấp (P0):** Vá `BUG-B5-001` (IDOR `POST /inventory/counts`), `BUG-B5-003` (Blind Count tính lệch giả chặn gửi duyệt Thủ kho) và `BUG-B5-004` (Hardcode `distributorId=1`).
2. **Ưu tiên cao (P1):** Vá `BUG-B5-002` (validation Pipe chống 500), `BUG-B5-005` (mask Excel Kiểm kê mù), `BUG-B5-006` (state guard `approve`/`reject`).
3. **Ưu tiên trung bình (P2):** Khắc phục ô tìm kiếm (`BUG-B5-007`), hình thức `CYCLE` (`BUG-B5-008`), mở sửa `REJECTED` (`BUG-B5-009`), xóa nút debug `"Test nhanh"` (`BUG-B5-010`), chặn số âm (`BUG-B5-011`) và ẩn nút tạo với Thủ kho (`BUG-B5-012`).

