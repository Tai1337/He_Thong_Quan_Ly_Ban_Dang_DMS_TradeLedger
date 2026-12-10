# BATCH-008 — Danh Sách Lỗi Phát Hiện (Module 9: Giao Nhận & Chuyến Xe)

- **Môi trường:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` & `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Ngày kiểm thử:** 10/12/2026
- **Kết quả Playwright:** **130 TCs** (`44 API` + `86 E2E`) — **79 Passed / 51 Failed / 0 Skipped** (51/51 Failed là lỗi sản phẩm thật, 0 False Positive).

---

## Tổng hợp theo mức độ nghiêm trọng

| Mức độ | Số lượng lỗi gốc | Mã lỗi |
|---|---|---|
| **CRITICAL** | 3 | `BUG-B8-001`, `BUG-B8-002`, `BUG-B8-003` |
| **HIGH** | 6 | `BUG-B8-004`, `BUG-B8-005`, `BUG-B8-006`, `BUG-B8-007`, `BUG-B8-008`, `BUG-B8-009` |
| **MEDIUM** | 6 | `BUG-B8-010`, `BUG-B8-011`, `BUG-B8-012`, `BUG-B8-013`, `BUG-B8-014`, `BUG-B8-015` |
| **LOW** | 1 | `BUG-B8-016` |

---

## Chi tiết từng lỗi

### [CRITICAL] `BUG-B8-001` — Thiếu hoàn toàn `@Roles()` / `@RequirePermissions()` trên toàn bộ 16 endpoint `DeliveryController`
- **Test Cases chứng minh:** `TC-DLV-API-005`, `009`, `012`, `013`, `018`, `024`, `027`, `030`, `033`, `036`, `038`, `040`, `041`.
- **Vị trí mã nguồn:** `backend/src/modules/delivery/delivery.controller.ts`.
- **Hiện tượng:** `SALES` (không có quyền `delivery_trips:view`), `DRIVER` và `WAREHOUSE_KEEPER` gọi được thẳng các endpoint tạo chuyến, gán/gỡ đơn, tối ưu OR-Tools, xuất bến, đóng chuyến COD, và chạy CVRP tự động mà không bị chặn `403 Forbidden`.

### [CRITICAL] `BUG-B8-002` — Multi-NPP IDOR trên toàn bộ đọc, manifest, bản đồ, tạo chuyến & CVRP của `DeliveryController`
- **Test Cases chứng minh:** `TC-DLV-API-006`, `009`, `012`, `015`, `018`, `022`, `026`, `029`, `032`, `034`, `039`, `044`.
- **Hiện tượng:** Người dùng NPP 2 (`kt_kf1292`, `distributorId = 2`) truyền `?distributorId=1` hoặc thao tác ID chuyến thuộc NPP 1 để đọc danh sách chuyến, manifest, bản đồ, bảng kê thu tiền và gửi lệnh đóng chuyến / chạy CVRP trên dữ liệu NPP 1 mà không bị chặn `403`.

### [CRITICAL] `BUG-B8-003` — `DeliveryTripList.jsx` & `CreateTripModal.jsx` hardcode `distributorId = 1` khi tải trạng thái tài xế
- **Test Cases chứng minh:** `TC-DLV-E2E-024`.
- **Vị trí mã nguồn:** `frontend/src/pages/Logistics/DeliveryTripList.jsx`, `frontend/src/pages/Logistics/CreateTripModal.jsx:54-55,153`.
- **Hiện tượng:** Kể cả khi `activeDistributorId = 2`, frontend vẫn gọi `GET /delivery-trips/drivers/availability?distributorId=1` và tạo chuyến với `distributorId: 1`.

### [HIGH] `BUG-B8-004` — Crash HTTP `500` do `BigInt("ALL")` trên `/delivery-trips/drivers/availability?distributorId=ALL`
- **Test Cases chứng minh:** `TC-DLV-API-011`.
- **Hiện tượng:** Khi `ADMIN` chọn phạm vi toàn hệ thống (`ALL`), backend gọi `BigInt("ALL")` gây HTTP `500`.

### [HIGH] `BUG-B8-005` — Crash HTTP `500` do ném `new Error(...)` thuần và không validate `BigInt`/query params
- **Test Cases chứng minh:** `TC-DLV-API-008`, `010`, `014`, `017`, `021`, `025`, `028`, `031`, `035`, `037`, `042`, `043`.
- **Hiện tượng:** Truyền `id=abc`, `warehouseId=abc`, `ids=abc`, hoặc một ID chuyến không tồn tại (`999999999`) trên `return-summary` / `status` / `confirm-delivery` / `close` gây crash HTTP `500` thay vì `400`/`404`. `GET /delivery-trips/:id/manifest` & `/map` với ID `999999999` trả `200` rỗng thay vì `404`.

### [HIGH] `BUG-B8-006` — `TripClosingModal` cho phép nhập tiền mặt COD nộp âm (`-50000 đ`) và vẫn mở hộp thoại xác nhận đóng chuyến
- **Test Cases chứng minh:** `TC-DLV-E2E-063` ([ảnh chụp](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-008/delivery/screenshots/b8-e2e-closing-negative-cod-bug.png)).
- **Khuyến nghị:** Validate `actualCashCollected >= 0` cả frontend lẫn DTO backend.

### [HIGH] `BUG-B8-007` — RBAC UI Leak trên `DeliveryTripList.jsx`: `DRIVER` và `WAREHOUSE_KEEPER` vẫn thấy nút `Khởi Tạo Chuyến Xe` & `Điều Phối Tự Động (CVRP)`
- **Test Cases chứng minh:** `TC-DLV-E2E-082`, `083` ([ảnh chụp](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-008/delivery/screenshots/b8-e2e-driver-create-trip-btn-leak-bug.png)).

### [HIGH] `BUG-B8-008` — KPI không nhất quán trên `DeliveryTripList` (click KPI Chờ xếp hàng chỉ lọc `WAITING_SHIP`, bỏ sót `WAITING_CONFIRM`)
- **Test Cases chứng minh:** `TC-DLV-E2E-006` ([ảnh chụp](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-008/delivery/screenshots/b8-e2e-kpi-waiting-ship-mismatch-bug.png)).

### [HIGH] `BUG-B8-009` — KPI trên `WarehouseDeliveryList` bị tụt về `0` khi đứng ở tab khác vì tính từ mảng trang hiện tại
- **Test Cases chứng minh:** `TC-DLV-E2E-074` ([ảnh chụp](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-008/delivery/screenshots/b8-e2e-warehouse-delivery-kpi-zero-bug.png)).

### [MEDIUM] `BUG-B8-010` — `AutoDispatchCvrpModal` làm lộ câu lệnh local Windows dev `.\vrp-engine\.venv\Scripts\uvicorn main:app --app-dir vrp-engine --port 8001` lên Staging
- **Test Cases chứng minh:** `TC-DLV-E2E-068` ([ảnh chụp](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-008/delivery/screenshots/b8-e2e-cvrp-leak-local-uvicorn-cmd-bug.png)).

### [MEDIUM] `BUG-B8-011..014` — Hiển thị raw English enum trên 4 màn hình/modal
- `BUG-B8-011` (`TC-DLV-E2E-036`): Cột Trạng Thái Đơn trên `DeliveryTripDetail` hiện `"SHIPPED"` ([ảnh chụp](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-008/delivery/screenshots/b8-e2e-detail-raw-enum-status-bug.png)).
- `BUG-B8-012` (`TC-DLV-E2E-051`): Footer `TripDispatchConsoleModal` hiện `"WAITING_CONFIRM"`.
- `BUG-B8-013` (`TC-DLV-E2E-077`): `WarehouseDeliveryDetail` hiện `"WAITING_SHIP"`.

### [MEDIUM] `BUG-B8-015` — `CreateTripModal` hiển thị thông báo chung `"Lỗi khi tạo chuyến xe mới"` do `api.js:1288` chỉ đọc `data.error`, bỏ qua `data.message` chuẩn của NestJS
- **Vị trí mã nguồn:** `frontend/src/services/api.js:1288`.

### [LOW] `BUG-B8-016` — Thiếu phím `Escape` để đóng trên các modal Giao nhận (`CreateTripModal`, `BatchPrintRPT002Modal`, `TripReportPrintModal`, `TripDispatchConsoleModal`)
- **Test Cases chứng minh:** `TC-DLV-E2E-009`, `022`, `041`, `070`.
