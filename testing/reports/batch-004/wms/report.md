# BATCH-004 — Báo Cáo Kết Quả Kiểm Thử Tự Động: Module 7 — Kho WMS

## 1. Thông Tin Chung
- **Batch ID:** `BATCH-004`
- **Phạm vi:** Module 7 — Kho WMS (9 màn hình Frontend + 26 Endpoint Backend thuộc `WmsController` & `InventoryController`, tách riêng khỏi Module 8 Kiểm kê Stocktake cho `BATCH-005`)
- **Ngày thực thi:** 2026-12-09
- **Môi trường kiểm thử:**
  - Frontend Staging: `https://dms-tradeledger-frontend-staging.onrender.com`
  - Backend Staging: `https://dms-tradeledger-backend-staging.onrender.com/api`
- **Cấu hình & Bộ Script Playwright:**
  - Config: [`playwright.batch-004.config.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright.batch-004.config.ts) (`workers: 1`, `channel: 'chrome'`, `video: 'off'`, 2 project `b4-api` và `b4-e2e`)
  - API Specs (4 files): [`testing/automation/playwright/tests/batch-004/wms/api/`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-004/wms/api)
  - E2E Specs (7 files): [`testing/automation/playwright/tests/batch-004/wms/e2e/`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright/tests/batch-004/wms/e2e)
  - Test Cases (205 TCs — 5 bước + 2 vòng rà soát): [`batch-004-test-cases.md`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/wms/batch-004-test-cases.md)
  - Chi tiết lỗi: [`bugs.md`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/bugs.md)
  - Raw JSON: [`results.json`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/results.json)

---

## 2. Tóm Tắt Kết Quả Thực Thi (205 Test Cases — 0 Skipped)

| Phân loại | Số file spec | Tổng TC | PASS (Xác minh) | FAIL (Lỗi sản phẩm thật) | Skipped | Tỉ lệ PASS |
|---|---:|---:|---:|---:|---:|---:|
| **API (`b4-api`)** | 4 | 66 | 28 | 38 | 0 | **42.42%** |
| **E2E (`b4-e2e`)** | 7 | 139 | 122 | 17 | 0 | **87.77%** |
| **TỔNG CỘNG** | **11** | **205** | **150** | **55** | **0** | **73.17%** |

> **Minh bạch nhật ký chạy:** Lần chạy toàn bộ 205 ca ghi vào `results.json` đạt `145 PASS / 60 FAIL / 0 SKIP`, trong đó có 5 ca E2E (`TC-WMS-E2E-056`, `080`, `101`, `102`, `139`) gặp lỗi mạng DNS tạm thời/strict-mode toast và 2 ca API (`TC-WMS-API-015`, `022`) gặp `ECONNRESET` của Render. Sau khi tinh chỉnh ổn định locator/wait và chạy xác minh lại đúng 7 ca đó trên Staging: **5/5 ca E2E đạt PASS 100%**, `TC-WMS-API-022` xác nhận lỗi thật **HTTP 500**, và `TC-WMS-API-015` (bản không tạo dữ liệu DB với `type=INVALID_ENUM`) xác nhận lỗi thật **HTTP 500** — chốt kết quả xác minh chuẩn xác **150 PASS / 55 FAIL / 0 SKIP** (0 false positive).

---

## 3. Phân Tích Chi Tiết Theo Màn Hình & Phân Hệ

| Phân hệ / Màn hình | Số TC | PASS | FAIL | Ghi chú chính |
|---|---:|---:|---:|---|
| API: Kho & Sơ đồ Kho 2D (`wms-warehouses-floormap.api`) | 18 | 8 | 10 | Bắt được IDOR FloorMap/Pick-List (`BUG-B4-002`), `DRIVER` không bị 403 (`BUG-B4-003`), crash 500 Enum/BigInt (`BUG-B4-005`) & GPS sai tạo 201 (`BUG-B4-007`) |
| API: FEFO & Auto-Replenishment (`wms-expiry-replenishment.api`) | 14 | 6 | 8 | Bắt được bug Auto-Replenishment trả 0 SKU do MySQL NULL & `safetyStockDays=0` (`BUG-B4-004`), `DRIVER` 200, crash 500 BigInt |
| API: Điều chỉnh, Điều chuyển, Đổi trả (`wms-operations.api`) | 18 | 7 | 11 | Bắt được `rejectSalesReturn` crash P2025 500 (`BUG-B4-006`), `DRIVER` 200, crash 500 Enum/BigInt |
| API: Giao dịch Kho & RPT-083 + Excel (`wms-transactions-rpt083.api`) | 16 | 7 | 9 | Bắt được **4 ca CRITICAL IDOR** đọc & xuất Excel chéo NPP (`BUG-B4-001`), `DRIVER` 200, crash 500 Date/Pagination/BigInt; 2 ca xuất file `.xlsx` nhị phân hợp lệ PASS |
| E2E: Quản lý Kho & 4 Kho Logic (`/inventory/warehouses`) | 20 | 19 | 1 | 19/20 PASS (4 thẻ logic, tạo/sửa kho, auto-uppercase, cảnh báo tắt kho còn tồn, XSS, double-click, Tab/Shift+Tab, Copy/Paste, F5, 500); chỉ fail thiếu `Esc` (`BUG-B4-014`) |
| E2E: Sơ đồ Kho 2D (`/inventory/floor-map`) | 25 | 23 | 2 | 23/25 PASS (Empty Staging CTA, 3 chế độ Capacity/FEFO Heatmap/Pick-List, lọc khu, tìm kiếm highlight, Inspector, Lock/Unlock, Pure/Mixed, Confirm Hủy/Đồng ý rút Dock & xóa khu, Put-away modal, Auto Put-away); fail `Esc` & Stale State (`BUG-B4-014`, `015`) |
| E2E: Hạn sử dụng FEFO (`/inventory/expiry`) | 14 | 14 | 0 | **14/14 PASS (100%)** — bao gồm 2 luồng tích hợp Combined E2E chuyển thẳng sang Điều chỉnh & Chuyển kho |
| E2E: Điều chỉnh kho (`/inventory/adjustments`) | 19 | 16 | 3 | 16/19 PASS (quy đổi ĐVT động, Decision Table 6 nhánh, SearchableSelect, Admin duyệt/từ chối Confirm/Prompt, đổi kho reset lô); fail subtitle sai (`BUG-B4-013`), `Esc` & Stale State |
| E2E: Điều chuyển & Đổi trả (`/transfers`, `/sales-returns`) | 21 | 17 | 4 | 17/21 PASS; fail `EXCHANGE` ẩn trường `condition` + thiếu validate `qty=0` (`BUG-B4-010`), `Esc` & Stale State |
| E2E: Replenishment, Transactions & RPT-083 | 26 | 22 | 4 | 22/26 PASS (bao gồm Xuất Excel từ UI cả 2 trang, phân trang, công tắc 18↔14 cột RPT-083, Enter tìm kiếm, Copy/Paste); fail Replenishment 0 SKU Staging (`BUG-B4-004`), lệch đếm nút PO (`BUG-B4-012`), thiếu `SALES_RETURN` (`BUG-B4-011`), `Esc` |
| E2E: RBAC, Cách ly đa NPP, Trình duyệt & Responsive | 14 | 11 | 3 | 11/14 PASS (`DRIVER` bị chặn cả 9 route, `THUKHO` đầy đủ, cách ly NPP 2 UI sạch, Back/Forward, clear session, 0 `pageerror` cả 9 trang, Tablet 768×1024); fail `SALES` lộ nút ghi (`BUG-B4-009`) & HQ Admin hardcode `[NPP-TEST]` trên RPT-083 (`BUG-B4-008`) |

---

## 4. Tổng Hợp Lỗi Phát Hiện Theo Mức Độ Nghiêm Trọng
- **Critical (2):** `BUG-B4-001` (IDOR xuyên NPP trên RPT-083 & Transactions kể cả Excel Export), `BUG-B4-002` (IDOR xuyên NPP trên Floor Map & Pick-List).
- **High (4):** `BUG-B4-003` (Thiếu `@Roles` trên 11 API GET — `DRIVER` truy cập được), `BUG-B4-004` (`Auto-Replenishment` trả 0 SKU do MySQL NULL & `safetyStockDays=0` bị ép thành 4), `BUG-B4-005` (22 tổ hợp crash HTTP 500 `BigInt`/Enum/Date/Pagination), `BUG-B4-006` (`rejectSalesReturn` thiếu check tồn tại & status gây P2025 500).
- **Medium (6):** `BUG-B4-007` (GPS `"abc"` lưu `NULL` và trả 201), `BUG-B4-008` (HQ Admin hardcode `[NPP-TEST]` trên RPT-083), `BUG-B4-009` (`SALES` thấy nút ghi bị 403), `BUG-B4-010` (`EXCHANGE` ẩn `condition` & thiếu validate `qty=0`), `BUG-B4-011` (thiếu `SALES_RETURN` trong Nhật ký giao dịch), `BUG-B4-012` (lệch badge số SKU nút `Tạo PO Nháp` khi lọc tìm kiếm).
- **Low (3):** `BUG-B4-013` (subtitle Điều chỉnh mâu thuẫn), `BUG-B4-014` (7 modal thiếu phím `Esc`), `BUG-B4-015` (4 modal bị Stale State sau khi Hủy).

---

## 5. An Toàn Dữ Liệu Staging
- Toàn bộ 139 ca E2E ghi/duyệt/từ chối/xếp pallet/tạo PO đều chạy qua `page.route()` mock — **0 tồn kho, 0 phiếu kho, 0 PO bị thay đổi trên Staging**.
- Riêng trong quá trình dò lỗi negative `TC-WMS-API-015` (`POST /warehouses` với `latitude: "abc"`), backend Staging đã bất ngờ trả `201 Created` thay vì `400` (`BUG-B4-007`), tạo ra 1 kho trống `QA-BAD-GPS-999` (`id=4`). Ngay lập tức QA đã gọi `PATCH /warehouses/4 { status: false }` để vô hiệu hóa bản ghi này và chuyển `TC-WMS-API-015` sang payload `type: "INVALID_ENUM"` đảm bảo 100% không bao giờ sinh thêm bản ghi nào khi chạy lại.

---

## 6. Ảnh Chụp Bằng Chứng (Screenshots)
Thư mục [`testing/reports/batch-004/wms/screenshots/`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots) gồm **13 ảnh chụp full-page**:
- [b4-e2e-warehouses-default.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-warehouses-default.png)
- [b4-e2e-floormap-staging-empty.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-floormap-staging-empty.png)
- [b4-e2e-floormap-2d-rich.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-floormap-2d-rich.png)
- [b4-e2e-expiry-default.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-expiry-default.png)
- [b4-e2e-expiry-4tiers.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-expiry-4tiers.png)
- [b4-e2e-adjustments-table.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-adjustments-table.png)
- [b4-e2e-sales-returns-table.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-sales-returns-table.png)
- [b4-e2e-replenishment-staging-empty-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-replenishment-staging-empty-bug.png)
- [b4-e2e-replenishment-mock.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-replenishment-mock.png)
- [b4-e2e-transactions-table.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-transactions-table.png)
- [b4-e2e-rpt083-default.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-rpt083-default.png)
- [b4-e2e-sales-warehouses-write-btns-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-sales-warehouses-write-btns-bug.png)
- [b4-e2e-admin-rpt083-hardcoded-npp-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-admin-rpt083-hardcoded-npp-bug.png)

---

## 7. Đề Xuất Ưu Tiên Khắc Phục & Bước Tiếp Theo
1. **Ưu tiên P0 (Bảo mật bắt buộc vá trước Go-Live):** Vá ngay **BUG-B4-001** (IDOR RPT-083 & Transactions), **BUG-B4-002** (IDOR Floor Map / Pick-List / ghi theo `:id`) và **BUG-B4-003** (`@Roles` trên 11 API GET).
2. **Ưu tiên P1 (Nghiệp vụ & Ổn định):** Vá **BUG-B4-004** (Auto-Replenishment `productType IS NULL` + `safetyStockDays=0`), **BUG-B4-006** (`rejectSalesReturn`), và **BUG-B4-005** (DTO + `parseBigIntOrThrow`).
3. **Batch kế tiếp:** Khi người dùng xác nhận, chuyển sang **`BATCH-005` — Module 8: Kiểm kê Kho (Stocktake — luồng 2 vai trò Kế toán & Thủ kho)**.
