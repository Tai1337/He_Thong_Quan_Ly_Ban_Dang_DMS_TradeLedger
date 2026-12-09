# BATCH-004 — Bộ Test Case Kiểm Thử Chi Tiết: Module 7 — Kho WMS (Warehouse Management System)

- **Ngày lập:** 2026-12-09
- **Phạm vi:** Module 7 — Toàn bộ phân hệ Kho WMS (9 màn hình Frontend + 26 Endpoint Backend thuộc `WmsController` & `InventoryController`, tách riêng khỏi Module 8 Kiểm kê Stocktake cho BATCH-005)
- **Môi trường kiểm thử:**
  - Frontend Staging: `https://dms-tradeledger-frontend-staging.onrender.com`
  - Backend API Staging: `https://dms-tradeledger-backend-staging.onrender.com/api`
- **Nguyên tắc an toàn dữ liệu Staging:** 100% Read-only + Negative/Validation (400/401/403/404/IDOR không làm đổi DB) ở lớp API; toàn bộ thao tác ghi/duyệt/từ chối/xếp pallet/xóa khu/tạo PO trên E2E dùng `page.route()` mock phản hồi chuẩn để kiểm thử sâu UI/Validation/Decision Table/Confirm/Double-Click mà tuyệt đối không làm sai lệch tồn kho Staging.
- **Phạm vi loại trừ (đã có Unit Test CI/CD):** Không lặp lại các unit test hàm thuần trong [`inventory.service.spec.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory.service.spec.ts) (tách chẵn/lẻ cơ bản RPT-083, format object giao dịch). Tập trung vào HTTP contract, Guard/RBAC, Multi-NPP IDOR, `BigInt`/Prisma Enum/Null/Date BVA, Xuất Excel nhị phân và toàn bộ 6 lớp kiểm thử Website (Anh Tester) trên 9 màn hình E2E.

---

## Bước 1: Phân Tích Mã Nguồn & Đối Chiếu Giao Diện Staging

### 1.1. Bản đồ Mã nguồn & Endpoints (26 APIs + 9 Màn hình)

| Nhóm chức năng | Backend Controller / Service | Frontend Page / Route | Dữ liệu thực tế Staging (Probe read-only) |
|---|---|---|---|
| **1. Kho vật lý & 4 Kho logic** | `WmsController` (`GET/POST /inventory/warehouses`, `PATCH /inventory/warehouses/:id`, `GET /inventory/logical-overview`) + `WarehouseLayoutService` | `/inventory/warehouses` ([WarehouseManagement.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/WarehouseManagement/WarehouseManagement.jsx)) | ADMIN thấy 3 kho (`KHO-TEST` NPP1, `G-10KF1292` NPP2, `KHO-NPP-DN-01` NPP3); `KETOAN001` thấy 1 kho (tồn 600); `logical-overview`: 6 lô `available`, 0 `promoPosm`, 0 `quarantine`, 2 dòng `allocated` |
| **2. Sơ đồ Kho 2D v2** | `WmsController` (`GET /warehouses/:id/floor-map`, `GET /floor-map/pick-list`, `POST /init-standard-zones`, `POST /zones`, `PATCH/DELETE /zones/:zoneId`, `PATCH /pallet-slots/:slotId`, `POST /floor-map/place-lot`, `POST /floor-map/unplace-lot`, `POST /floor-map/auto-putaway`) | `/inventory/floor-map` ([WarehouseFloorMap.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/WarehouseFloorMap/WarehouseFloorMap.jsx)) | Cả 3 kho Staging hiện có `zonesCount: 0, slots: 0`, `unplacedLotsCount: 6` (47 thùng chờ xếp Dock) |
| **3. Hạn sử dụng FEFO** | `WmsController` (`GET /inventory/expiry/monitor`, `POST /inventory/expiry/scan`) + `StockExpiryService` | `/inventory/expiry` ([ExpiryManagement.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/ExpiryManagement/ExpiryManagement.jsx)) | 6 lô `SAFE` (tổng 600 ĐV, 217.500.000 đ), 0 lô hết hạn/cận date/lỗi |
| **4. Điều chỉnh & Tách lô** | `WmsController` (`GET/POST /inventory/adjustments`, `POST /:id/approve`, `POST /:id/reject`) + `InventoryAdjustmentService` | `/inventory/adjustments` ([InventoryAdjustmentList.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/InventoryAdjustment/InventoryAdjustmentList.jsx)) | 0 phiếu trên Staging |
| **5. Điều chuyển kho / Pallet** | `WmsController` (`GET/POST /inventory/transfers`, `POST /:id/approve`, `POST /:id/reject`) + `StockTransferService` | `/inventory/transfers` ([StockTransferList.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/StockTransfer/StockTransferList.jsx)) | 0 phiếu trên Staging |
| **6. Đổi trả điểm bán** | `WmsController` (`GET/POST /inventory/sales-returns`, `POST /:id/approve`, `POST /:id/reject`) + `SalesReturnService` | `/inventory/sales-returns` ([SalesReturnList.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/SalesReturn/SalesReturnList.jsx)) | 0 phiếu trên Staging |
| **7. Đề xuất đặt hàng PO** | `WmsController` (`GET /inventory/replenishment`, `POST /replenishment/rules`, `POST /replenishment/create-po`) + `ReplenishmentService` | `/inventory/replenishment` ([AutoReplenishment.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/AutoReplenishment/AutoReplenishment.jsx)) | `totalProductsChecked: 0` (NGHI NGỜ BUG NGHIỆM TRỌNG!) |
| **8. Nhật ký Giao dịch Kho** | `InventoryController` (`GET /inventory/transactions`, `GET /inventory/transactions/export`) + `InventoryService`/`InventoryRepository` | `/inventory/transactions` ([InventoryTransactions.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/InventoryTransactions/InventoryTransactions.jsx)) | 0 giao dịch trên Staging; Excel export trả về 7.278 bytes hợp lệ |
| **9. Báo cáo Tồn kho RPT-083** | `InventoryController` (`GET /inventory/rpt083`, `GET /inventory/rpt083/export`) + `InventoryService`/`InventoryRepository` | `/inventory/rpt083` ([RPT083.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/RPT083/RPT083.jsx)) | 6 lô (`SKU-NUOC-001`, ...); Excel export trả về 8.512 bytes hợp lệ |

### 1.2. Các điểm bất đồng bộ & Rủi ro nghiệp vụ trọng yếu phát hiện ở Bước 1

1. **[CRITICAL — IDOR xuyên NPP]:** `InventoryController` (`rpt083`, `rpt083/export`, `transactions`, `transactions/export`) lấy thẳng `query.distributorId || 1` mà KHÔNG kiểm tra `@CurrentUser()`. Đã xác minh trên Staging: `kt_kf1292` (NPP 2) gọi `GET /inventory/rpt083?distributorId=1` nhận về toàn bộ 6 lô tồn kho của NPP 1! Tương tự `WmsController` `GET /warehouses/:id/floor-map` và `/pick-list` KHÔNG kiểm tra quyền sở hữu NPP — `kt_kf1292` (NPP 2) đọc được nguyên sơ đồ kho `id=1` của NPP 1!
2. **[HIGH — Thiếu `@Roles` guard trên toàn bộ endpoint GET WMS/Inventory]:** Tài khoản `DRIVER` (`NVGH001`, permissions `[]`) gọi được toàn bộ các API GET của module Kho (`warehouses`, `logical-overview`, `floor-map`, `expiry/monitor`, `adjustments`, `transfers`, `sales-returns`, `replenishment`, `transactions`, `rpt083`).
3. **[HIGH — Bug nghiệp vụ Auto-Replenishment trả 0 sản phẩm]:** `ReplenishmentService.getReorderSuggestions()` truy vấn `where: { status: true, NOT: { productType: 'REJECTED' } }`. Vì cột `productType` là nullable (`String?`), MySQL loại sạch toàn bộ sản phẩm có `product_type IS NULL` -> `totalProductsChecked: 0` trên Staging! Ngoài ra `safetyStockDays = 0` trên UI (`min="0"`) bị backend ép thành `4` do dùng `Number(filters.safetyStockDays) || 4`!
4. **[HIGH — Hàng loạt lỗ hổng crash HTTP 500 thay vì 400/404]:** Thiếu kiểm tra trước khi gọi `BigInt(param)`, truyền Prisma Enum không hợp lệ (`type`, `status`, `adjustmentType`, `transferType`, `resolutionType`, `referenceType`), `Invalid Date` (`fromDate`/`toDate`), `page=0`/`limit=-5` (`skip < 0`), `latitude="abc"` (`NaN`), và `rejectSalesReturn(999999999)` gọi `prisma.salesReturn.update()` không check tồn tại gây lỗi `P2025` (500) thay vì 404 (đồng thời có thể reject cả phiếu đã `COMPLETED`!).
5. **[MEDIUM — Bất đồng bộ UI/Backend & UX trên 9 màn hình]:**
   - `InventoryAdjustmentList.jsx` subtitle ghi *"Tách 1 phần lô hỏng/hết hạn... (hoàn tất ngay)"* nhưng thực tế code & `<select>` yêu cầu *"Cần Admin duyệt"* (`WAITING_APPROVAL`).
   - `RPT083.jsx` hardcode `user?.distributorId || 1` và `[NPP-TEST] Nhà Phân Phối Test` cho HQ `ADMIN`, không lắng nghe sự kiện `dms:distributor-changed`.
   - `SalesReturnList.jsx` ẩn hoàn toàn dropdown `Tình trạng hàng thu hồi (DEFECTIVE/EXPIRED)` khi chọn phương án `EXCHANGE`, và thiếu validate số lượng > 0 ở client.
   - `InventoryTransactions.jsx` thiếu loại nghiệp vụ `SALES_RETURN` trong bộ lọc dropdown, `REFERENCE_LABELS`, `InventoryRepository` batch-resolve và Excel export `getRefTypeName`.
   - `SALES` có quyền `inventory:view` nhưng UI vẫn hiển thị nguyên các nút tạo/sửa/quét/tạo PO dù backend chặn 403.
   - Toàn bộ 7 modal trong module WMS đều thiếu sự kiện phím `Escape` để đóng, và 4 modal (`Add Zone`, `Adjustment`, `Transfer`, `Sales Return`) không reset state khi bấm Hủy/X gây giữ dữ liệu cũ (stale modal state).
   - `AutoReplenishment.jsx` tính số lượng badge nút `Tạo PO Nháp (N SKU)` theo `selectedIds.length` kể cả khi các SKU đó đã bị lọc ẩn bởi `skuSearch`.

---

## Bước 2: Danh Sách Test Case Chi Tiết (Tổng 200 Test Cases — 66 API + 134 E2E)

### Phần A — Kiểm thử API (`testing/automation/playwright/tests/batch-004/wms/api/` — 66 TCs)

#### A1. Kho vật lý, 4 Kho logic & Sơ đồ Kho 2D (`wms-warehouses-floormap.api.spec.ts` — 18 TCs)

| ID | Tên Test Case | Loại / Lớp | Ưu tiên | Điều kiện tiên quyết | Các bước & Dữ liệu kiểm thử | Kết quả mong đợi |
|---|---|---|---|---|---|---|
| TC-WMS-API-001 | Từ chối `GET /inventory/warehouses` khi chưa đăng nhập | Auth / Negative | P0 | Không gửi header `Authorization` | `GET /api/inventory/warehouses` | HTTP `401 Unauthorized` |
| TC-WMS-API-002 | ADMIN HQ lấy danh sách kho tất cả NPP kèm thống kê zone/pallet/tồn | Black-box / Happy | P0 | Token `ADMIN` | `GET /api/inventory/warehouses` | HTTP `200`, `data` là mảng ≥ 3 kho thuộc nhiều NPP, mỗi kho có `id`, `code`, `type`, `zonesCount`, `palletSlotsCount`, `totalOnHand`, `totalValue` |
| TC-WMS-API-003 | ACCOUNTANT NPP 1 chỉ thấy kho của NPP 1 (bỏ qua tham số `distributorId=2`) | Security / Isolation | P0 | Token `KETOAN001` (NPP 1) | `GET /api/inventory/warehouses?distributorId=2` | HTTP `200`, 100% kho trả về có `distributorId === "1"` |
| TC-WMS-API-004 | Lọc kho theo `type=SALES` và `status=true` / `status=false` | Black-box / Filter | P1 | Token `ADMIN` | Gọi lần lượt `?type=SALES&status=true` và `?status=false` | HTTP `200`, mọi bản ghi khớp đúng `type` và `status` |
| TC-WMS-API-005 | Truyền `type=INVALID_ENUM` vào `GET /inventory/warehouses` | White-box / Negative | P1 | Token `ADMIN` | `GET /api/inventory/warehouses?type=INVALID_ENUM` | HTTP `400 Bad Request` (không crash `500` Prisma Enum) |
| TC-WMS-API-006 | `DRIVER` (không có quyền kho) bị chặn khi gọi `GET /inventory/warehouses` | Security / RBAC | P0 | Token `NVGH001` (`DRIVER`) | `GET /api/inventory/warehouses` | HTTP `403 Forbidden` |
| TC-WMS-API-007 | `GET /inventory/logical-overview` trả đủ 4 phân khu logic | Black-box / Happy | P0 | Token `KETOAN001` | `GET /api/inventory/logical-overview` | HTTP `200`, có đủ 4 key `available`, `promoPosm`, `quarantine`, `allocated` với `totalQty`, `items` |
| TC-WMS-API-008 | `DRIVER` bị chặn khi gọi `GET /inventory/logical-overview` | Security / RBAC | P0 | Token `NVGH001` (`DRIVER`) | `GET /api/inventory/logical-overview` | HTTP `403 Forbidden` |
| TC-WMS-API-009 | `GET /inventory/warehouses/1/floor-map` trả đúng cấu trúc 2D & `unplacedLots` | Black-box / Happy | P0 | Token `KETOAN001` | `GET /api/inventory/warehouses/1/floor-map` | HTTP `200`, có `warehouse.id="1"`, `summary`, `zones`, `unplacedLots`, `pickSources` |
| TC-WMS-API-010 | **IDOR**: ACCOUNTANT NPP 2 đọc sơ đồ kho 2D của NPP 1 (`whId=1`) | Security / IDOR | P0 | Token `kt_kf1292` (NPP 2) | `GET /api/inventory/warehouses/1/floor-map` | HTTP `403 Forbidden` (không được rò rỉ dữ liệu kho NPP 1) |
| TC-WMS-API-011 | `GET /inventory/warehouses/:id/floor-map` với ID không tồn tại (`999999999`) và ID không phải số (`abc`) | BVA / White-box | P1 | Token `KETOAN001` | Gọi `/warehouses/999999999/floor-map` và `/warehouses/abc/floor-map` | `999999999` → HTTP `404`; `abc` → HTTP `400` (không crash `500` `BigInt`) |
| TC-WMS-API-012 | `GET /inventory/warehouses/1/floor-map/pick-list` hợp lệ & kiểm tra IDOR NPP 2 + `whId=abc` | Security / White-box | P0 | Token `KETOAN001`, `kt_kf1292` | Gọi với `KETOAN001` (200), `kt_kf1292` (expect 403), `whId=abc` (expect 400) | NPP1 → `200` (`walkSequence`, `slotPicks`); NPP2 → `403`; `abc` → `400` |
| TC-WMS-API-013 | `POST /inventory/warehouses` — `SALES` bị chặn 403 | Security / RBAC | P0 | Token `NVBH001` (`SALES`) | `POST /api/inventory/warehouses` với payload hợp lệ | HTTP `403 Forbidden` |
| TC-WMS-API-014 | `POST /inventory/warehouses` — Validate thiếu mã/tên & trùng mã `KHO-TEST` | White-box / Validation | P1 | Token `KETOAN001` | Gửi `{ code: "  ", name: "  " }` và `{ code: "KHO-TEST", name: "Trùng" }` | Đều trả HTTP `400 Bad Request` (không tạo bản ghi) |
| TC-WMS-API-015 | `POST /inventory/warehouses` — Phân loại `type=INVALID_ENUM` & tọa độ GPS `latitude="abc"` không hợp lệ | BVA / Negative | P1 | Token `KETOAN001` | Gửi `{ code: "QA-INVALID-TYPE-999", name: "Kho Bad Type", type: "INVALID_ENUM", latitude: "abc", longitude: "xyz" }` | HTTP `400 Bad Request` (không crash `500` Prisma và không tạo bản ghi DB) |
| TC-WMS-API-016 | `PATCH /inventory/warehouses/1` — Chặn ngưng hoạt động kho đang còn tồn > 0 & ID `abc`/`999999999` | White-box / Business | P0 | Token `KETOAN001` | `PATCH /warehouses/1` `{ status: false }`; `/warehouses/999999999`; `/warehouses/abc` | Kho còn tồn → `400`; `999999999` → `404`; `abc` → `400` (không `500`) |
| TC-WMS-API-017 | `POST /inventory/floor-map/place-lot` — `SALES` 403, trùng pallet nguồn=đích 400, thiếu `lotId` 400 | White-box / Security | P1 | Token `NVBH001` & `KETOAN001` | Gọi với `SALES`, gọi `{ lotId: 1, fromPalletSlotId: 10, toPalletSlotId: 10 }`, gọi `{}` | `SALES` → `403`; nguồn=đích → `400`; `{}` → `400` (không `500` `BigInt(undefined)`) |
| TC-WMS-API-018 | `DELETE /inventory/zones/:zoneId` — `ACCOUNTANT` bị chặn 403 (chỉ ADMIN & THUKHO) & `zoneId=999999999` 404 | Security / RBAC | P1 | Token `KETOAN001`, `THUKHO001` | `DELETE /api/inventory/zones/999999999` bởi `KETOAN001` và `THUKHO001` | `ACCOUNTANT` → `403`; `THUKHO001` → `404 Not Found` |

#### A2. Hạn sử dụng FEFO & Đề xuất đặt hàng Auto-Replenishment (`wms-expiry-replenishment.api.spec.ts` — 14 TCs)

| ID | Tên Test Case | Loại / Lớp | Ưu tiên | Điều kiện tiên quyết | Các bước & Dữ liệu kiểm thử | Kết quả mong đợi |
|---|---|---|---|---|---|---|
| TC-WMS-API-019 | Từ chối `GET /inventory/expiry/monitor` khi chưa đăng nhập | Auth / Negative | P0 | Không gửi token | `GET /api/inventory/expiry/monitor` | HTTP `401 Unauthorized` |
| TC-WMS-API-020 | `GET /inventory/expiry/monitor` trả đủ 5 tầng `summary` & sắp xếp FEFO (`expiryDate` tăng dần) | Black-box / Business | P0 | Token `KETOAN001` | `GET /api/inventory/expiry/monitor` | HTTP `200`, có `summary.{expired,critical30,warning60,safe,defective}`, `data` sắp tăng dần `expiryDateIso` |
| TC-WMS-API-021 | Lọc `alertLevel` (`SAFE`, `EXPIRED`, `CRITICAL_30`, `WARNING_60`, `DEFECTIVE`) & tìm kiếm có khoảng trắng thừa | Equivalence / Filter | P1 | Token `KETOAN001` | Gọi với từng `alertLevel` và `search="  SKU-NUOC  "` | HTTP `200`, mọi dòng trả về khớp đúng `alertLevel`/từ khóa đã trim |
| TC-WMS-API-022 | `GET /inventory/expiry/monitor` với `warehouseId=abc` và `status=INVALID_STATUS` | White-box / Negative | P1 | Token `KETOAN001` | Gọi `?warehouseId=abc` và `?status=INVALID_STATUS` | HTTP `400 Bad Request` (không crash `500`) |
| TC-WMS-API-023 | `DRIVER` bị chặn khi gọi `GET /inventory/expiry/monitor` | Security / RBAC | P0 | Token `NVGH001` | `GET /api/inventory/expiry/monitor` | HTTP `403 Forbidden` |
| TC-WMS-API-024 | `POST /inventory/expiry/scan` chặn `SALES` và `DRIVER` với 403 | Security / RBAC | P0 | Token `NVBH001`, `NVGH001` | `POST /api/inventory/expiry/scan` `{}` | HTTP `403 Forbidden` cho cả 2 vai trò |
| TC-WMS-API-025 | `GET /inventory/replenishment` phải kiểm tra được sản phẩm đang hoạt động (`totalProductsChecked > 0`) | White-box / Business | P0 | Token `KETOAN001` | `GET /api/inventory/replenishment?onlySuggested=false` | HTTP `200`, `summary.totalProductsChecked > 0` (phát hiện bug MySQL `NOT productType='REJECTED'` loại mất sản phẩm NULL!) |
| TC-WMS-API-026 | `GET /inventory/replenishment` giá trị biên `safetyStockDays=0` không bị âm thầm đổi thành 4 | BVA / White-box | P1 | Token `KETOAN001` | `GET /api/inventory/replenishment?onlySuggested=false&safetyStockDays=0&leadTimeDays=1` | HTTP `200`, các dòng dùng `safetyStockDays === 0` (không bị ép `|| 4`!) |
| TC-WMS-API-027 | `GET /inventory/replenishment` giá trị biên `reviewWindowDays` (`1` clamp về `7`, `999` clamp về `90`) | BVA / White-box | P2 | Token `KETOAN001` | Gọi `?reviewWindowDays=1` và `?reviewWindowDays=999` | HTTP `200`, `reviewWindowDays` lần lượt bằng `7` và `90` |
| TC-WMS-API-028 | `GET /inventory/replenishment` với `warehouseId=abc` | White-box / Negative | P1 | Token `KETOAN001` | `GET /api/inventory/replenishment?warehouseId=abc` | HTTP `400 Bad Request` (không crash `500`) |
| TC-WMS-API-029 | `DRIVER` bị chặn khi gọi `GET /inventory/replenishment` | Security / RBAC | P0 | Token `NVGH001` | `GET /api/inventory/replenishment` | HTTP `403 Forbidden` |
| TC-WMS-API-030 | `POST /inventory/replenishment/rules` — `SALES` bị chặn 403 & thiếu `warehouseId/productId` trả 400 | Security / Validation | P1 | Token `NVBH001`, `KETOAN001` | `SALES` gọi POST (403); `KETOAN001` gọi `{}` (400) | `403` cho SALES; `400` cho payload rỗng (không `500`) |
| TC-WMS-API-031 | `POST /inventory/replenishment/create-po` — `SALES` bị chặn 403 & `items: []` trả 400 | Security / Validation | P1 | Token `NVBH001`, `KETOAN001` | `SALES` gọi POST (403); `KETOAN001` gọi `{ warehouseId: 1, items: [] }` | `403` cho SALES; `400` khi `items` rỗng |
| TC-WMS-API-032 | `POST /inventory/replenishment/create-po` — thiếu `warehouseId` trả 400 (không crash `BigInt`) | White-box / Negative | P1 | Token `KETOAN001` | `POST /api/inventory/replenishment/create-po` `{ items: [{ productId: 1, quantity: 5 }] }` | HTTP `400 Bad Request` (không `500`) |

#### A3. Điều chỉnh kho, Điều chuyển kho & Đổi trả điểm bán (`wms-operations.api.spec.ts` — 18 TCs)

| ID | Tên Test Case | Loại / Lớp | Ưu tiên | Điều kiện tiên quyết | Các bước & Dữ liệu kiểm thử | Kết quả mong đợi |
|---|---|---|---|---|---|---|
| TC-WMS-API-033 | `GET /inventory/adjustments` hợp lệ (phân trang `page`/`limit`) & `DRIVER` bị chặn 403 | Black-box / RBAC | P0 | Token `KETOAN001`, `NVGH001` | `GET /api/inventory/adjustments?page=1&limit=10` | `KETOAN001` → `200` (`data`, `pagination`); `DRIVER` → `403` |
| TC-WMS-API-034 | `GET /inventory/adjustments` với `warehouseId=abc`, `adjustmentType=INVALID`, `status=INVALID` | White-box / Negative | P1 | Token `KETOAN001` | Gọi lần lượt 3 tham số lỗi | Đều trả HTTP `400` (không crash `500`) |
| TC-WMS-API-035 | `POST /inventory/adjustments` — `SALES` bị chặn 403 | Security / RBAC | P0 | Token `NVBH001` | `POST /api/inventory/adjustments` `{}` | HTTP `403 Forbidden` |
| TC-WMS-API-036 | `POST /inventory/adjustments` — Ma trận validate (thiếu `warehouseId`, loại sai, lý do trống/khoảng trắng, `items` rỗng, kho không tồn tại) | White-box / Validation | P0 | Token `KETOAN001` | Gọi tuần tự 5 payload không hợp lệ (không ghi DB) | Thiếu `warehouseId`/loại sai/lý do trống/`items=[]` → `400` (không `500`); kho `999999999` → `404` |
| TC-WMS-API-037 | `POST /inventory/adjustments/:id/approve` & `/reject` — chỉ `ADMIN` mới được duyệt (`ACCOUNTANT`/`WAREHOUSE_KEEPER` bị 403) | Security / RBAC | P0 | Token `KETOAN001`, `THUKHO001` | Gọi `/approve` và `/reject` với `id=999999999` | HTTP `403 Forbidden` |
| TC-WMS-API-038 | `POST /inventory/adjustments/:id/approve` & `/reject` bởi `ADMIN` với lý do rỗng (400), `id=999999999` (404), `id=abc` (400) | White-box / Negative | P1 | Token `ADMIN` | Gọi `/reject` `{ reason: "   " }`, `/approve` `999999999`, `/approve` `abc` | Lý do rỗng → `400`; `999999999` → `404`; `abc` → `400` (không `500`) |
| TC-WMS-API-039 | `GET /inventory/transfers` hợp lệ & `DRIVER` bị chặn 403 | Black-box / RBAC | P0 | Token `KETOAN001`, `NVGH001` | `GET /api/inventory/transfers` | `KETOAN001` → `200`; `DRIVER` → `403` |
| TC-WMS-API-040 | `GET /inventory/transfers` với `transferType=INVALID`, `status=INVALID` | White-box / Negative | P1 | Token `KETOAN001` | Gọi `?transferType=INVALID` và `?status=INVALID` | HTTP `400` (không crash `500`) |
| TC-WMS-API-041 | `POST /inventory/transfers` — `SALES` bị chặn 403 | Security / RBAC | P0 | Token `NVBH001` | `POST /api/inventory/transfers` `{}` | HTTP `403 Forbidden` |
| TC-WMS-API-042 | `POST /inventory/transfers` — Validate `items` rỗng, kho nguồn === kho đích (`INTERNAL_WAREHOUSE`), thiếu `fromWarehouseId`, kho không tồn tại | White-box / Validation | P0 | Token `KETOAN001` | Gọi 4 payload lỗi (không tạo phiếu) | Lỗi input → `400` (không `500`); kho `999999999` → `404` |
| TC-WMS-API-043 | `POST /inventory/transfers/:id/approve` & `/reject` — `ACCOUNTANT`/`THUKHO` bị 403 | Security / RBAC | P0 | Token `KETOAN001`, `THUKHO001` | Gọi `/approve` và `/reject` với `id=999999999` | HTTP `403 Forbidden` |
| TC-WMS-API-044 | `POST /inventory/transfers/:id/approve` & `/reject` bởi `ADMIN` với lý do rỗng (400), `id=999999999` (404), `id=abc` (400) | White-box / Negative | P1 | Token `ADMIN` | Gọi 3 trường hợp | `400` / `404` / `400` (không `500`) |
| TC-WMS-API-045 | `GET /inventory/sales-returns` hợp lệ & `DRIVER` bị chặn 403 | Black-box / RBAC | P0 | Token `KETOAN001`, `NVGH001` | `GET /api/inventory/sales-returns` | `KETOAN001` → `200` (`data` array); `DRIVER` → `403` |
| TC-WMS-API-046 | `GET /inventory/sales-returns` với `status=INVALID`, `resolutionType=INVALID` | White-box / Negative | P1 | Token `KETOAN001` | Gọi `?status=INVALID` và `?resolutionType=INVALID` | HTTP `400` (không crash `500`) |
| TC-WMS-API-047 | `POST /inventory/sales-returns` — `DRIVER` bị chặn 403; `SALES` được phép gọi nhưng bị chặn 400 nếu `items` rỗng | Security / RBAC | P0 | Token `NVGH001`, `NVBH001` | `DRIVER` gọi POST (403); `SALES` gọi `{ retailerId: 1, holdingWarehouseId: 1, items: [] }` (400) | `DRIVER` → `403`; `SALES` → `400` (xác nhận `SALES` qua được Guard) |
| TC-WMS-API-048 | `POST /inventory/sales-returns` — Validate `EXCHANGE` thiếu `salesWarehouseId` (400) & thiếu `retailerId` (400 không `500`) | White-box / Validation | P1 | Token `KETOAN001` | Gửi `resolutionType: 'EXCHANGE'` thiếu `salesWarehouseId` và gửi `{}` | Đều trả HTTP `400` (không crash `500` `BigInt`) |
| TC-WMS-API-049 | `POST /inventory/sales-returns/:id/approve` & `/reject` — `ACCOUNTANT`/`SALES` bị 403 | Security / RBAC | P0 | Token `KETOAN001`, `NVBH001` | Gọi `/approve` và `/reject` với `id=999999999` | HTTP `403 Forbidden` |
| TC-WMS-API-050 | `POST /inventory/sales-returns/:id/approve` & `/reject` bởi `ADMIN`: `id=999999999` phải trả 404 (phát hiện bug P2025 500 trên `/reject`!) & `id=abc` trả 400 | White-box / Negative | P0 | Token `ADMIN` | Gọi `/reject` `{ reason: "test" }` trên `999999999` và `/approve` trên `abc` | `999999999` → `404` (không crash `500` Prisma P2025!); `abc` → `400` |

#### A4. Nhật ký Giao dịch Kho & Báo cáo Tồn kho RPT-083 (`wms-transactions-rpt083.api.spec.ts` — 16 TCs)

| ID | Tên Test Case | Loại / Lớp | Ưu tiên | Điều kiện tiên quyết | Các bước & Dữ liệu kiểm thử | Kết quả mong đợi |
|---|---|---|---|---|---|---|
| TC-WMS-API-051 | Từ chối `GET /inventory/rpt083` và `/transactions` khi chưa đăng nhập | Auth / Negative | P0 | Không gửi token | Gọi cả 2 endpoint | HTTP `401 Unauthorized` |
| TC-WMS-API-052 | `GET /inventory/rpt083` trả đủ trường nghiệp vụ chẵn/lẻ/FEFO & phân trang chuẩn | Black-box / Happy | P0 | Token `KETOAN001` | `GET /api/inventory/rpt083?distributorId=1&page=1&limit=20` | HTTP `200`, `data` có `productCode`, `qtyBig`, `qtySmall`, `totalSmall`, `amount`, `expiryAlertLevel`, `pagination.total >= 1` |
| TC-WMS-API-053 | **CRITICAL IDOR**: ACCOUNTANT NPP 2 đọc tồn kho RPT-083 của NPP 1 (`?distributorId=1`) | Security / IDOR | P0 | Token `kt_kf1292` (NPP 2) | `GET /api/inventory/rpt083?distributorId=1` | Phải trả `403 Forbidden` hoặc chỉ trả dữ liệu của NPP 2 (KHÔNG được trả `KHO-TEST` / NPP 1!) |
| TC-WMS-API-054 | `DRIVER` bị chặn khi gọi `GET /inventory/rpt083` | Security / RBAC | P0 | Token `NVGH001` | `GET /api/inventory/rpt083?distributorId=1` | HTTP `403 Forbidden` |
| TC-WMS-API-055 | Bộ lọc RPT-083 (`status=GOOD`, `stockFilter=POSITIVE`, `stockFilter=ZERO`, `productType=FG`, `searchProduct`) | Equivalence / Filter | P1 | Token `KETOAN001` | Gọi từng tổ hợp lọc | HTTP `200`, dữ liệu thỏa mãn đúng từng tiêu chí (`POSITIVE` -> `totalSmall > 0`, `ZERO` -> `totalSmall === 0`) |
| TC-WMS-API-056 | RPT-083 với `warehouseId=abc`, `distributorId=abc`, `status=INVALID` | White-box / Negative | P1 | Token `KETOAN001` | Gọi từng tham số sai định dạng | HTTP `400 Bad Request` (không crash `500`) |
| TC-WMS-API-057 | RPT-083 với `dateType=EXP&fromDate=invalid-date` và phân trang biên `page=0`, `limit=-5` | BVA / White-box | P1 | Token `KETOAN001` | Gọi ngày không hợp lệ và `page=0&limit=-5` | HTTP `400` hoặc clamp an toàn `200` (tuyệt đối không crash `500` `skip < 0` / `Invalid Date`) |
| TC-WMS-API-058 | `GET /inventory/rpt083/export` tải được file `.xlsx` hợp lệ (`PK` header) | Black-box / Export | P0 | Token `KETOAN001` | `GET /api/inventory/rpt083/export?distributorId=1` | HTTP `200`, `Content-Type` chứa `spreadsheetml.sheet`, 2 byte đầu `0x50 0x4B` (`PK`), kích thước > 2KB |
| TC-WMS-API-059 | **CRITICAL IDOR**: ACCOUNTANT NPP 2 xuất Excel RPT-083 của NPP 1 (`?distributorId=1`) | Security / IDOR | P0 | Token `kt_kf1292` (NPP 2) | `GET /api/inventory/rpt083/export?distributorId=1` | HTTP `403 Forbidden` (không xuất được dữ liệu NPP 1) |
| TC-WMS-API-060 | `GET /inventory/transactions` trả đủ cấu trúc `data`, `summary`, `pagination` | Black-box / Happy | P0 | Token `KETOAN001` | `GET /api/inventory/transactions?distributorId=1&page=1&limit=25` | HTTP `200`, đủ `summary.{totalTransactions,totalInQty,totalOutQty}`, `pagination.totalPages >= 1` |
| TC-WMS-API-061 | **CRITICAL IDOR**: ACCOUNTANT NPP 2 đọc nhật ký giao dịch kho của NPP 1 (`?distributorId=1`) | Security / IDOR | P0 | Token `kt_kf1292` (NPP 2) | `GET /api/inventory/transactions?distributorId=1` | Phải trả `403 Forbidden` (không được phép truy vấn chéo NPP) |
| TC-WMS-API-062 | `DRIVER` bị chặn khi gọi `GET /inventory/transactions` | Security / RBAC | P0 | Token `NVGH001` | `GET /api/inventory/transactions?distributorId=1` | HTTP `403 Forbidden` |
| TC-WMS-API-063 | Bộ lọc `transactions` (`direction=IN/OUT`, `referenceType=SALES_RETURN`, `search`, `fromDate/toDate`) | Equivalence / Filter | P1 | Token `KETOAN001` | Gọi từng tham số lọc | HTTP `200`, lọc chuẩn không lỗi |
| TC-WMS-API-064 | `transactions` với `warehouseId=abc`, `productId=abc`, `referenceType=INVALID`, `fromDate=invalid-date`, `page=0` | BVA / White-box | P1 | Token `KETOAN001` | Gọi từng tham số lỗi | HTTP `400` hoặc clamp an toàn (tuyệt đối không `500`) |
| TC-WMS-API-065 | `GET /inventory/transactions/export` tải được file `.xlsx` hợp lệ (`PK` header) | Black-box / Export | P0 | Token `KETOAN001` | `GET /api/inventory/transactions/export?distributorId=1` | HTTP `200`, `Content-Type` chứa `spreadsheetml.sheet`, 2 byte đầu `PK`, kích thước > 2KB |
| TC-WMS-API-066 | **CRITICAL IDOR**: ACCOUNTANT NPP 2 xuất Excel giao dịch kho của NPP 1 (`?distributorId=1`) | Security / IDOR | P0 | Token `kt_kf1292` (NPP 2) | `GET /api/inventory/transactions/export?distributorId=1` | HTTP `403 Forbidden` |

---

### Phần B — Kiểm thử E2E (`testing/automation/playwright/tests/batch-004/wms/e2e/` — 134 TCs)

> Toàn bộ E2E bao phủ đủ **6 lớp kiểm thử Website (Anh Tester)**: (1) Trạng thái mặc định & UI Controls, (2) Decision Table tổ hợp form/lọc, (3) Biên/Null/Khoảng trắng/Ký tự đặc biệt/XSS, (4) Bàn phím (`Tab`/`Enter`/`Esc`/`Ctrl+C-V`), Click `<label>`, Double-Click/Loading Guard, Confirm Dialog (Hủy vs Đồng ý), F5/Back/Cookie, (5) Luồng tích hợp liên trang (Combined E2E), (6) Phân quyền RBAC, Cách ly đa NPP, Lỗi HTTP 500 & Responsive.

#### B1. Quản lý Kho Vật Lý & 4 Kho Logic — `/inventory/warehouses` (`wms-warehouses.e2e.spec.ts` — 18 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-WMS-E2E-001 | Trạng thái mặc định màn hình Quản lý Kho & 4 thẻ Kho Logic | Layer 1 — Default | P0 | Đăng nhập `KETOAN001`, mở `/inventory/warehouses` | Hiển thị đủ tiêu đề, 4 thẻ kho logic (`Kho Hàng Bán` active mặc định), bảng kho vật lý có `KHO-TEST`, nút `Sơ đồ Vị trí Pallet (2D)`, `Làm mới`, `Thêm Kho Mới` |
| TC-WMS-E2E-002 | Chuyển đổi lần lượt 4 thẻ Kho Logic (`Available` → `KM & POSM` → `Lỗi & Hết Hạn` → `Giữ Chỗ`) | Layer 2 — State | P0 | Click từng thẻ `.wm-logical-card` | Tiêu đề panel đổi tương ứng; tab `Giữ Chỗ` đổi cấu trúc cột sang bảng Đơn SO có link `/sales/sales-orders/:id`; tab rỗng hiện thông báo empty |
| TC-WMS-E2E-003 | Nút `Làm mới` gọi lại cả 2 API `/warehouses` & `/logical-overview` | Layer 1 — Control | P2 | Click `Làm mới` | Phát ra đúng 2 request GET và cập nhật lại UI không lỗi |
| TC-WMS-E2E-004 | Trạng thái mặc định Modal `Thêm Kho Mới` (`*` bắt buộc, default type `SALES`, checkbox checked, GPS map) | Layer 1 — Default | P0 | Click `Thêm Kho Mới` | Có dấu `*` ở `Mã kho *`, `Phân loại Kho Logic *`, `Tên kho *`; type=`SALES`; 2 checkbox đều `checked`; bản đồ `LocationPickerMap` render; ô `Mã kho` không disabled |
| TC-WMS-E2E-005 | Auto-uppercase khi gõ thường vào trường `Mã kho` | Layer 2 — Form | P1 | Nhập `kho-qa-01` vào `Mã kho` | Giá trị input tự động chuyển thành `KHO-QA-01` |
| TC-WMS-E2E-006 | Decision Table Tạo kho #1: Bỏ trống `Mã kho`, nhập `Tên kho` | Layer 2 — Decision | P1 | `code=""`, `name="Kho QA"`, submit | Trình duyệt/form chặn submit, không gọi POST |
| TC-WMS-E2E-007 | Decision Table Tạo kho #2: Nhập `Mã kho`, bỏ trống `Tên kho` | Layer 2 — Decision | P1 | `code="KHO-QA"`, `name=""`, submit | Chặn submit, không gọi POST |
| TC-WMS-E2E-008 | Decision Table Tạo kho #3: Nhập toàn khoảng trắng (`"   "`) vào `Mã kho` và `Tên kho` | Layer 3 — Whitespace | P1 | `code="   "`, `name="   "`, submit | Toast lỗi `"Vui lòng nhập đầy đủ Mã kho và Tên kho"`, không gọi POST |
| TC-WMS-E2E-009 | Decision Table Tạo kho #4: Submit hợp lệ (mock POST 201) + kiểm tra payload | Layer 2 — Happy (Mock) | P0 | Mock `POST /inventory/warehouses` 201; nhập đủ trường | Request gửi đúng `code` in hoa, `type`, `autoInitStandardZones`; hiện toast thành công & đóng modal |
| TC-WMS-E2E-010 | Decision Table Tạo kho #5: Backend trả 400 trùng mã kho -> hiển thị toast lỗi & giữ mở modal | Layer 2 — Error (Mock) | P1 | Mock `POST /inventory/warehouses` 400 | Hiển thị toast lỗi từ backend, modal vẫn mở để người dùng sửa |
| TC-WMS-E2E-011 | Chống XSS `<script>alert(1)</script>` & ký tự đặc biệt trong tên kho | Layer 3 — Security/XSS | P1 | Mock GET trả kho có tên `<img src=x onerror=alert(1)>` & nhập XSS vào form | Không có `dialog`/alert chạy; chuỗi render dạng text an toàn |
| TC-WMS-E2E-012 | Chống gửi trùng (Double-Click / Loading Guard) khi lưu kho | Layer 4 — Double-Click | P1 | Mock POST delay 600ms, bấm submit liên tiếp 2 lần | Nút đổi thành `Đang lưu...` và `disabled`; chỉ gửi đúng 1 request POST |
| TC-WMS-E2E-013 | Modal `Chỉnh sửa kho`: `Mã kho` bị disabled, bỏ tick `Đang hoạt động` trên kho còn tồn hiện cảnh báo `.wm-warn-box` | Layer 1–2 — Edit | P0 | Click `Sửa` trên `KHO-TEST` (tồn > 0), bỏ tick `Đang hoạt động` | Input `Mã kho` `disabled`; không hiện checkbox `autoInitStandardZones`; hiện hộp cảnh báo màu cam `.wm-warn-box` |
| TC-WMS-E2E-014 | Click `<label>` tương tác được với checkbox & thao tác Copy/Paste (`Ctrl+C`/`Ctrl+V`) vào `Tên kho` | Layer 4 — UX/Keyboard | P2 | Click text `Đang hoạt động`; nhập & `Ctrl+A`, `Ctrl+C`, dán vào `Nhóm hàng phụ trách` | Checkbox đổi trạng thái khi click label; giá trị dán khớp 100% |
| TC-WMS-E2E-015 | Đóng modal bằng nút `Hủy`, nút `X`, click overlay nền & phím `Esc` | Layer 4 — Keyboard/Esc | P1 | Lần lượt test 4 cách đóng modal | 3 cách click đều đóng; nhấn `Esc` phải đóng được modal (kiểm chứng bug thiếu `Esc`!) |
| TC-WMS-E2E-016 | Reset sạch dữ liệu modal khi nhập dở → bấm `Hủy` → mở lại `Thêm Kho Mới` | Layer 4 — Stale State | P2 | Nhập `KHO-TEMP` → Hủy → mở lại | Input `Mã kho` & `Tên kho` phải trống sạch |
| TC-WMS-E2E-017 | Nhấn `F5` (Reload) giữ nguyên trang `/inventory/warehouses` & hiển thị đúng dữ liệu | Layer 4 — Browser | P2 | `page.reload()` | Trang tải lại sạch sẽ, không mất phiên, hiển thị lại bảng kho |
| TC-WMS-E2E-018 | Xử lý lỗi mạng HTTP 500 khi tải `/inventory/warehouses` | Layer 6 — Error | P1 | Mock GET trả 500 | Hiển thị toast lỗi thân thiện, không crash màn hình trắng |

#### B2. Sơ đồ Mặt bằng Kho 2D — `/inventory/floor-map` (`wms-floor-map.e2e.spec.ts` — 24 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-WMS-E2E-019 | Trạng thái thực tế Staging (kho chưa có sơ đồ): hiện Empty CTA `Khởi tạo Mặt bằng Chuẩn` & danh sách 6 lô `Chờ xếp Pallet` | Layer 1 — Live Staging | P0 | Mở `/inventory/floor-map` không mock | Hiện hộp `.wfm-empty-box` với nút `Khởi tạo Mặt bằng Chuẩn (5 Khu • 58 Pallet)` và sidebar `Chờ xếp Pallet (6 lô)` |
| TC-WMS-E2E-020 | Click `Khởi tạo Mặt bằng Chuẩn` (mock POST 200) gọi API & có loading guard | Layer 2–4 — Mock | P1 | Mock `POST .../init-standard-zones` delay 400ms | Nút disable trong lúc gọi, hiển thị toast thành công |
| TC-WMS-E2E-021 | Trạng thái Sơ đồ 2D đầy đủ (mock 5 khu `A, B, KM, CL, XB`): KPI bar, Inbound/Outbound Dock, Lối đi xe nâng | Layer 1 — Default (Mock) | P0 | Mock `GET .../floor-map` đủ 5 khu, 18 pallet | Hiển thị đủ 5 KPI, 2 thanh Dock, lối đi xe nâng, màu border từng khu & nhãn Pure/Mixed |
| TC-WMS-E2E-022 | Chuyển chế độ `Bản đồ nhiệt FEFO` — hiển thị chú giải 4 màu & nhãn `Quá Xd`/`Còn Xd` | Layer 2 — Mode | P0 | Click `Bản đồ nhiệt FEFO` | Hiện `.wfm-legend` 4 mức màu; các ô pallet đổi class `fefo-expired`/`fefo-critical_30`/`fefo-warning_60`/`fefo-safe` |
| TC-WMS-E2E-023 | Chuyển chế độ `Bản đồ Soạn hàng (PICK_LIST)` — tải lộ trình `#1, #2` & cảnh báo dòng chưa xếp | Layer 2 — Mode | P0 | Mock `GET .../pick-list`; click `Bản đồ Soạn hàng` | Hiện sidebar `Lộ Trình Nhặt Hàng`, badge `#1` trên pallet, pallet không thuộc pick-list bị làm mờ (`.pick-dimmed`), hiện cảnh báo `.wfm-pick-warn` |
| TC-WMS-E2E-024 | Chọn nguồn soạn hàng `Theo Chuyến Xe (TRIP:)` & `Theo Đơn Hàng (ORDER:)` trong `PICK_LIST` | Layer 2 — Filter | P1 | Đổi dropdown `wfm-pick-selector` | Gọi lại API pick-list với đúng query `tripId` / `salesOrderId` |
| TC-WMS-E2E-025 | Đánh dấu đã nhặt hàng trên `Lộ Trình Nhặt Hàng` cập nhật tiến độ `1/2` & đổi nhãn `✓ ĐÃ NHẶT` | Layer 2 — Interactive | P1 | Click dòng `.wfm-pick-stop` #1 rồi click lại để bỏ chọn | Progress chuyển `0/2` → `1/2` → `0/2`, ô pallet đổi `✓ ĐÃ NHẶT` |
| TC-WMS-E2E-026 | Lọc phân khu bằng 5 nút pill (`Tất cả`, `Khu Hàng Bán`, `KM & POSM`, `Cách Ly`, `Cửa Xuất`) | Layer 2 — Filter | P1 | Click từng nút `.wfm-zfilter-pill` | Chỉ render các `.wfm-zone-card` có `zonePurpose` tương ứng |
| TC-WMS-E2E-027 | Tìm kiếm nhanh trên sơ đồ theo SKU, số lô, mã đơn SO, mã pallet & nút xóa `X` | Layer 2 — Search | P0 | Nhập SKU, số lô, mã SO, mã pallet vào `.wfm-search-wrap input` | Đúng ô pallet nhận class `.highlighted`; bấm `X` xóa từ khóa & bỏ highlight |
| TC-WMS-E2E-028 | Click ô Pallet đang chứa hàng → Inspector bên phải hiện đủ chi tiết lô, đơn SO giữ chỗ, nút thao tác | Layer 1–2 — Inspector | P0 | Click pallet `A-H1-P01` có hàng | Sidebar hiện tiêu đề `Pallet A-H1-P01`, thông tin lô, link đơn SO, nút `Khóa`, input sức chứa, `Chuyển / Tách`, `Rút về Dock` |
| TC-WMS-E2E-029 | Click ô Pallet trống → Inspector hiện hướng dẫn xếp hàng & sức chứa tối đa | Layer 1 — Inspector | P2 | Click pallet trống `A-H1-P02` | Hiện `"Khối pallet đang trống (60 thùng)"` |
| TC-WMS-E2E-030 | Cập nhật sức chứa `maxCartons` trên Inspector (mock PATCH) & kiểm tra biên `0` → clamp `1` | Layer 3 — BVA | P1 | Nhập `80` bấm `Lưu` (mock PATCH); nhập `0` bấm `Lưu` | Gửi `maxCartons: 80`; với `0` gửi `maxCartons: 1` (không gửi 0/âm) |
| TC-WMS-E2E-031 | Khóa / Mở khóa khối Pallet (mock PATCH) & Chuyển quy tắc Pure/Mixed Pallet của Khu (mock PATCH) | Layer 2 — Toggle | P1 | Click nút `Khóa` và pill `Pure Pallet` | Gọi đúng `PATCH /pallet-slots/:id` & `PATCH /zones/:id` với payload boolean đảo ngược + toast |
| TC-WMS-E2E-032 | Rút lô hàng về Dock (`Rút về Dock`): Confirm Dialog — nhánh `Hủy` vs nhánh `Rút khỏi pallet` | Layer 4 — Confirm | P0 | Click `Rút về Dock` → `Hủy` (không gọi API); click lại → `Rút khỏi pallet` (mock POST) | Hủy: 0 request; Đồng ý: gọi `POST /floor-map/unplace-lot` + toast thành công |
| TC-WMS-E2E-033 | Xóa Khu vực (`Trash2`): Confirm Dialog — nhánh `Hủy`, nhánh `Xóa khu vực` thành công & lỗi 400 khu còn hàng | Layer 4 — Confirm | P0 | Click nút xóa khu → `Hủy` (0 request); `Xóa` mock 200; `Xóa` mock 400 | Đúng hành vi từng nhánh, toast rõ ràng |
| TC-WMS-E2E-034 | Chế độ `Xếp vào` từ hàng chờ Dock: hiện banner `wfm-move-banner`, bấm `Hủy chọn` thoát chế độ | Layer 2 — Flow | P1 | Click `Xếp vào` trên 1 lô Dock → click `Hủy chọn` | Banner xuất hiện & các ô trống nhận class `.drop-ready`; bấm `Hủy chọn` đóng banner |
| TC-WMS-E2E-035 | Chặn xếp hàng vào Pallet đang bị khóa (`isLocked=true`) ngay ở client | Layer 2 — Guard | P0 | Chọn lô Dock → click ô pallet đang khóa | Hiện toast lỗi `"Khối pallet ... đang bị khóa"`, không mở Move Modal |
| TC-WMS-E2E-036 | Chặn di chuyển lô sang chính Pallet nguồn (`fromPalletSlotId === toPalletSlotId`) | Layer 2 — Guard | P1 | Chọn `Chuyển / Tách` từ `A-H1-P01` → click lại `A-H1-P01` | Toast lỗi `"Khối pallet đích trùng với khối pallet nguồn"` |
| TC-WMS-E2E-037 | Modal Xếp / Tách số lượng lên Pallet: tự tính gợi ý SL Chẵn/Lẻ, submit hợp lệ (mock POST) + Double-Click Guard | Layer 2–4 — Move Modal | P0 | Chọn lô Dock → click pallet trống → sửa SL → submit (mock POST delay 500ms) | Modal điền sẵn gợi ý vừa `freeCartons`; nút chuyển `Đang xử lý...` disabled; chỉ 1 request POST `place-lot` |
| TC-WMS-E2E-038 | Xử lý lỗi nghiệp vụ từ backend (Pure Pallet / sai ZonePurpose / vượt sức chứa) trong Move Modal | Layer 2 — Error (Mock) | P1 | Mock `POST /floor-map/place-lot` trả 400 Pure Pallet | Hiển thị toast lỗi chi tiết từ server, giữ mở modal |
| TC-WMS-E2E-039 | Nút `Xếp tự động` (toàn bộ Dock & 1 lô đơn lẻ) gọi đúng `POST .../auto-putaway` | Layer 2 — Auto | P1 | Click `Xếp tự động` (body `{}`) và nút icon `Wand2` (body `{ lotId }`) | Gọi đúng payload & hiện toast kết quả |
| TC-WMS-E2E-040 | Modal `Thêm Khu Vực`: đổi `Mục đích phân khu` tự động tick/bỏ tick `Mixed Pallet` + live preview số pallet | Layer 2 — Decision | P0 | Mở modal, đổi `zonePurpose` từ `AVAILABLE` → `QUARANTINE`, sửa `rowsCount=3`, `colsCount=4`, `code=c` | `code` tự viết hoa `C`; `allowMixedSku` tự chuyển `true`; preview hiển thị `12` khối (`C-H1-P01 → C-H3-P04`) |
| TC-WMS-E2E-041 | Modal `Thêm Khu Vực`: Validate trống/khoảng trắng, XSS trong tên khu, submit (mock POST) & phím `Esc` | Layer 3–4 — Validation | P1 | Gửi khoảng trắng (toast lỗi), gửi XSS (escaped), nhấn `Esc` | Validate chặn khoảng trắng; `Esc` phải đóng modal (kiểm chứng bug thiếu `Esc`!) |
| TC-WMS-E2E-042 | Modal `Thêm Khu Vực` Stale State (nhập dở → `Hủy` → mở lại) & `F5` giữ nguyên `?warehouseId=` trên URL | Layer 4 — State/Browser | P1 | Nhập mã `Z9` → Hủy → mở lại; test `page.reload()` | Kiểm chứng bug giữ state cũ `Z9` trên modal; sau F5 URL vẫn giữ `warehouseId` |

#### B3. Kiểm soát Hạn sử dụng FEFO — `/inventory/expiry` (`wms-expiry.e2e.spec.ts` — 14 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-WMS-E2E-043 | Trạng thái mặc định màn hình FEFO: 5 thẻ KPI, bộ lọc kho/search, lịch quét `00:05 hằng ngày` & bảng 6 lô Staging | Layer 1 — Default | P0 | Đăng nhập `KETOAN001`, mở `/inventory/expiry` | Hiển thị 5 thẻ KPI, 6 dòng lô từ Staging, nút `Tạo KM Đẩy Hàng`, nút `Quét Hết Hạn Ngay` |
| TC-WMS-E2E-044 | Click thẻ KPI lọc theo từng mức cảnh báo & click lần 2 để tắt lọc về `ALL` | Layer 2 — Toggle | P0 | Click `An toàn (> 60 ngày)` → click lại; click `Đã hết hạn` | Active class bật/tắt, API nhận đúng `alertLevel=SAFE`/`EXPIRED` rồi `ALL` |
| TC-WMS-E2E-045 | Mở URL deep-link `/inventory/expiry?alertLevel=EXPIRED` tự động active thẻ `Đã hết hạn` | Layer 2 — Deep-link | P1 | Truy cập `/inventory/expiry?alertLevel=EXPIRED` | Thẻ `.exp-kpi.red` có class `active`, API gửi `alertLevel=EXPIRED` |
| TC-WMS-E2E-046 | Hiển thị đúng 4 loại badge FEFO (`Quá hạn X ngày`, `Còn ≤30`, `Còn 31-60`, `An toàn`) với dữ liệu đa mức | Layer 1–2 — Display (Mock) | P0 | Mock `GET /expiry/monitor` đủ 5 loại lô (EXPIRED, CRITICAL_30, WARNING_60, SAFE, DEFECTIVE) | Màu sắc & nhãn badge khớp 100% từng mức, format tiền tệ `đ` chuẩn `vi-VN` |
| TC-WMS-E2E-047 | Lọc theo dropdown `Kho` | Layer 2 — Filter | P1 | Chọn kho `KHO-TEST` rồi chọn `-- Tất cả kho --` | Gửi đúng tham số `warehouseId` |
| TC-WMS-E2E-048 | Tìm kiếm theo SKU / Tên sản phẩm / Số lô (có khoảng trắng đầu cuối) & trạng thái không tìm thấy | Layer 3 — Search | P1 | Nhập `"  SKU-NUOC-001  "` rồi `"KHONG-TON-TAI-999"` | Tìm thấy đúng lô; khi không khớp hiện `"Không có lô hàng nào phù hợp điều kiện lọc."` |
| TC-WMS-E2E-049 | Ký tự đặc biệt & XSS `<script>alert(1)</script>` trong ô tìm kiếm FEFO | Layer 3 — XSS | P1 | Nhập `<script>alert(1)</script>` | Không lỗi JS/alert, trả trạng thái rỗng an toàn |
| TC-WMS-E2E-050 | Click `Quét Hết Hạn Ngay` — nhánh không có lô mới quá hạn (`transitionedLotsCount=0`) + Double-Click Guard | Layer 4 — Double-Click | P0 | Mock `POST /expiry/scan` delay 500ms, bấm 2 lần | Nút đổi `Đang quét...` và `disabled`; chỉ 1 POST; hiện toast `"Quét hoàn tất: không có lô GOOD mới bị quá hạn..."` |
| TC-WMS-E2E-051 | Click `Quét Hết Hạn Ngay` — nhánh phát hiện lô quá hạn (`transitionedLotsCount=2`) | Layer 2 — Happy (Mock) | P1 | Mock `POST /expiry/scan` trả `transitionedLotsCount: 2, createdAdjustmentCodes: ['ADJ-EXP-01']` | Hiện toast `"Đã chuyển 2 lô quá hạn sang EXPIRED (ADJ-EXP-01)"` & tự gọi lại `GET /expiry/monitor` |
| TC-WMS-E2E-052 | Click `Quét Hết Hạn Ngay` gặp lỗi backend 500 | Layer 6 — Error | P1 | Mock `POST /expiry/scan` trả 500 | Toast lỗi hiển thị, nút `Quét Hết Hạn Ngay` mở khóa lại |
| TC-WMS-E2E-053 | Nút `Tạo KM Đẩy Hàng` điều hướng đúng sang `/promotions` | Layer 1 — Link | P2 | Click `Tạo KM Đẩy Hàng` | URL chuyển sang `/promotions` |
| TC-WMS-E2E-054 | Luồng tích hợp (Combined E2E): Từ FEFO bấm `Điều chỉnh` trên 1 lô → mở sẵn Modal Điều chỉnh với kho & lô đã chọn | Layer 5 — Combined | P0 | Click nút `Điều chỉnh` dòng đầu tiên | Điều hướng sang `/inventory/adjustments?warehouseId=...&lotId=...`, modal tự mở sẵn |
| TC-WMS-E2E-055 | Luồng tích hợp (Combined E2E): Từ FEFO bấm `Chuyển kho` trên 1 lô → mở sẵn Modal Điều chuyển với kho & lô đã chọn | Layer 5 — Combined | P0 | Click nút `Chuyển kho` dòng đầu tiên | Điều hướng sang `/inventory/transfers?fromWarehouseId=...&lotId=...`, modal tự mở sẵn |
| TC-WMS-E2E-056 | `F5` reload & xử lý HTTP 500 khi tải màn hình FEFO | Layer 4 & 6 — Browser/Error | P1 | `page.reload()` & mock GET 500 | Reload ổn định; khi API 500 hiện toast lỗi không crash |

#### B4. Phiếu Điều Chỉnh Kho & Tách Trạng Thái Lô — `/inventory/adjustments` (`wms-adjustments.e2e.spec.ts` — 18 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-WMS-E2E-057 | Trạng thái mặc định màn hình Điều chỉnh & phát hiện bất đồng bộ nội dung subtitle vs quy tắc duyệt Admin | Layer 1 — Default/Copy | P1 | Đăng nhập `KETOAN001`, mở `/inventory/adjustments` | Hiển thị header, 2 dropdown lọc, bảng rỗng Staging; kiểm tra subtitle KHÔNG còn mâu thuẫn `"hoàn tất ngay"` trong khi select ghi `"Cần Admin duyệt"` |
| TC-WMS-E2E-058 | Lọc theo `Loại phiếu` (`STATUS_CHANGE`/`EXPORT`/`IMPORT`) và `Trạng thái` (`WAITING_APPROVAL`/`COMPLETED`/`REJECTED`) | Layer 2 — Filter | P1 | Đổi lần lượt 2 dropdown lọc | Gọi API `GET /inventory/adjustments` với đúng query `adjustmentType` & `status` |
| TC-WMS-E2E-059 | Hiển thị đầy đủ dữ liệu bảng (mock 3 loại phiếu + lý do từ chối) & ẩn cột `Phê duyệt` với `ACCOUNTANT` | Layer 1–6 — RBAC | P0 | Đăng nhập `KETOAN001`, mock GET trả 3 phiếu | Hiển thị badge loại phiếu, quy đổi `Chẵn + Lẻ`, mũi tên `GOOD → DEFECTIVE`, ghi chú `Từ chối: ...`, KHÔNG có cột `Phê duyệt` |
| TC-WMS-E2E-060 | Modal Lập phiếu: Đổi `Loại phiếu` ẩn/hiện trường `Trạng thái đích *` (`STATUS_CHANGE` hiện; `EXPORT`/`IMPORT` ẩn) | Layer 2 — Dynamic Form | P0 | Mở modal, đổi select qua `EXPORT`, `IMPORT`, về `STATUS_CHANGE` | Trường `Trạng thái đích *` chỉ hiển thị đúng khi chọn `STATUS_CHANGE` |
| TC-WMS-E2E-061 | `SearchableSelect` chọn Lô: gõ tìm theo SKU/số lô, chọn bằng bàn phím `ArrowDown`+`Enter`, xóa lựa chọn `X` | Layer 4 — Keyboard | P1 | Tương tác với `.ss-input` | Lọc đúng danh sách, `Enter` chọn đúng option, nút `X` xóa sạch |
| TC-WMS-E2E-062 | Xem trước quy đổi ĐVT động (`qtyBig * conversionRate + qtySmall`) khi nhập SL Chẵn & Lẻ | Layer 2 — Calculation | P0 | Chọn 1 lô (có `conversionRate`), nhập `qtyBig=2`, `qtySmall=5` | Dòng `.adj-uom-preview` hiển thị đúng `2 * rate + 5` đơn vị & khả dụng hiện tại |
| TC-WMS-E2E-063 | Decision Table Tạo phiếu #1: Chưa chọn Lô hàng → báo lỗi | Layer 2 — Decision | P1 | Không chọn lô, nhập lý do, bấm submit | Toast lỗi `"Vui lòng chọn Kho và Lô hàng cần điều chỉnh"`, không gọi POST |
| TC-WMS-E2E-064 | Decision Table Tạo phiếu #2: Đã chọn Lô nhưng `qtyBig=0` & `qtySmall=0` (hoặc bỏ trống) | Layer 2 — Decision | P1 | Chọn lô, `qtyBig=""`, `qtySmall=""`, nhập lý do, submit | Toast lỗi `"Vui lòng nhập số lượng (Chẵn hoặc Lẻ) lớn hơn 0"`, không gọi POST |
| TC-WMS-E2E-065 | Decision Table Tạo phiếu #3: Nhập số âm (`qtyBig=-2`) bị chặn bởi `min="0"` / validation | Layer 3 — BVA | P1 | Nhập `-2` vào SL Chẵn, submit | Không gửi được số âm lên backend |
| TC-WMS-E2E-066 | Decision Table Tạo phiếu #4: Đủ lô & SL nhưng `Lý do điều chỉnh` toàn khoảng trắng (`"   "`) | Layer 3 — Whitespace | P1 | Nhập `reason="   "`, submit | Toast lỗi `"Vui lòng nhập lý do điều chỉnh"`, không gọi POST |
| TC-WMS-E2E-067 | Decision Table Tạo phiếu #5: Submit hợp lệ `STATUS_CHANGE` (mock POST 201) + Double-Click Guard | Layer 2–4 — Happy/Guard | P0 | Mock POST delay 500ms, bấm submit 2 lần | Nút đổi `Đang gửi duyệt...` disabled; gửi đúng 1 POST payload (`qtyBig`, `qtySmall`, `toStatus`); đóng modal + toast |
| TC-WMS-E2E-068 | Decision Table Tạo phiếu #6: Backend trả 400 vượt tồn khả dụng → hiện toast lỗi & giữ modal | Layer 2 — Error (Mock) | P1 | Mock POST trả 400 | Toast báo lỗi vượt tồn, không đóng mất form |
| TC-WMS-E2E-069 | XSS `<script>alert(1)</script>` trong trường `Lý do điều chỉnh` & hiển thị bảng | Layer 3 — XSS | P1 | Nhập & mock trả reason chứa XSS | Chuỗi render dạng text an toàn, không thực thi JS |
| TC-WMS-E2E-070 | `ADMIN` phê duyệt phiếu: Confirm Dialog — nhánh `Hủy` (không gọi API) vs nhánh `Phê duyệt` (mock POST) | Layer 4 — Confirm | P0 | Đăng nhập `ADMIN`, mock 1 phiếu `WAITING_APPROVAL` | Hủy: 0 POST; Phê duyệt: gọi `POST /adjustments/:id/approve` + toast |
| TC-WMS-E2E-071 | `ADMIN` từ chối phiếu: `window.prompt` — nhánh Cancel / khoảng trắng (0 API) vs nhập lý do hợp lệ (mock POST) | Layer 4 — Prompt | P0 | Đăng nhập `ADMIN`, stub/handle `page.on('dialog')` | Cancel/trống: 0 POST; Lý do hợp lệ: gọi `POST /adjustments/:id/reject` với `{ reason }` |
| TC-WMS-E2E-072 | Đóng modal bằng phím `Esc` | Layer 4 — Keyboard/Esc | P1 | Mở modal → nhấn `Escape` | Modal phải đóng (kiểm chứng bug thiếu `Esc`!) |
| TC-WMS-E2E-073 | Stale Modal State: Nhập dở lý do & SL → bấm `Hủy` → mở lại `Lập Phiếu Điều Chỉnh` | Layer 4 — Stale State | P1 | Nhập `reason="Nháp"`, `qtyBig="3"` → Hủy → mở lại | Form phải được reset sạch (kiểm chứng bug giữ state cũ!) |
| TC-WMS-E2E-074 | `F5` reload & xử lý HTTP 500 khi tải danh sách điều chỉnh | Layer 4 & 6 — Error | P2 | `page.reload()` & mock GET 500 | Reload ổn định; 500 hiện toast lỗi không crash |

#### B5. Điều chuyển kho & Đổi trả điểm bán — `/inventory/transfers` & `/inventory/sales-returns` (`wms-transfers-returns.e2e.spec.ts` — 20 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-WMS-E2E-075 | `/inventory/transfers`: Trạng thái mặc định, bộ lọc `Loại điều chuyển` & ẩn cột duyệt với `ACCOUNTANT` | Layer 1–2 — Default | P0 | Đăng nhập `KETOAN001`, mở `/inventory/transfers` | Header, select 4 lựa chọn, gọi API khi đổi `filterType`, không hiện cột `Admin phê duyệt` |
| TC-WMS-E2E-076 | `/inventory/transfers`: Đổi `Loại điều chuyển` sang `INTERNAL_LOCATION` tự động disable `Kho đích` và ẩn ô `SL Chẵn/Lẻ` | Layer 2 — Dynamic Form | P0 | Mở modal, chuyển `transferType` → `INTERNAL_LOCATION` → `EXTERNAL_NPP` | `INTERNAL_LOCATION`: `Kho đích` disabled (= kho nguồn), ẩn SL Chẵn/Lẻ; chuyển lại: bật lại |
| TC-WMS-E2E-077 | `/inventory/transfers`: Decision Table validate — chưa chọn lô (lỗi) & `SL=0` cho `INTERNAL_WAREHOUSE` (lỗi) | Layer 2 — Decision | P1 | Submit khi thiếu lô; chọn lô nhưng để trống SL | Lần lượt hiện toast lỗi `"Vui lòng chọn kho nguồn và lô hàng"` & `"Vui lòng nhập số lượng điều chuyển > 0"` |
| TC-WMS-E2E-078 | `/inventory/transfers`: Tạo phiếu thành công (mock POST) + Double-Click Guard | Layer 2–4 — Happy/Guard | P0 | Mock POST delay 500ms, bấm submit 2 lần | Nút đổi `Đang xử lý...` disabled; chỉ gửi 1 POST đúng payload; toast + đóng modal |
| TC-WMS-E2E-079 | `/inventory/transfers`: `INTERNAL_LOCATION` cho phép submit không cần nhập SL Chẵn/Lẻ (mock POST) | Layer 2 — Branch | P1 | Chọn `INTERNAL_LOCATION`, chọn lô + pallet đích, submit | Gửi POST thành công mà không bị chặn bởi `computedTotalBase <= 0` |
| TC-WMS-E2E-080 | `/inventory/transfers`: `ADMIN` Duyệt (Confirm Dialog Cancel vs Confirm) & Từ chối (`prompt` Cancel vs nhập lý do) | Layer 4 — Confirm | P0 | Đăng nhập `ADMIN`, mock 1 phiếu `WAITING_APPROVAL` | Cancel không gọi API; Confirm gọi đúng `/approve` và `/reject` |
| TC-WMS-E2E-081 | `/inventory/transfers`: Phím `Esc` đóng modal & kiểm tra Stale Modal State sau khi bấm `Hủy` | Layer 4 — Esc/Stale | P1 | Nhập ghi chú → Hủy → mở lại; nhấn `Esc` | Kiểm chứng bug thiếu `Esc` & bug giữ state `notes`/`qtyBig` sau khi Hủy |
| TC-WMS-E2E-082 | `/inventory/transfers`: Chống XSS trong `Ghi chú điều chuyển` & lỗi backend 400/500 | Layer 3 & 6 — XSS/Error | P1 | Nhập `<img src=x onerror=alert(1)>` & mock 400 | Render text an toàn, toast lỗi rõ ràng |
| TC-WMS-E2E-083 | `/inventory/sales-returns`: Trạng thái mặc định, hiển thị bảng mock (`CREDIT_NOTE` vs `EXCHANGE`), ẩn cột duyệt với `ACCOUNTANT` | Layer 1 — Default | P0 | Đăng nhập `KETOAN001`, mở `/inventory/sales-returns` | Hiển thị đúng nhãn `Bù trừ công nợ (AR)` / `Đổi ngang hàng mới`, giá trị tiền `đ`, ẩn cột `Phê duyệt` |
| TC-WMS-E2E-084 | `/inventory/sales-returns`: Đổi `Phương án xử lý` sang `EXCHANGE` hiện `Kho bán xuất hàng đổi mới *` và kiểm tra có bị ẩn mất trường `Tình trạng hàng thu hồi` không | Layer 2 — Dynamic Form | P0 | Mở modal, chuyển `CREDIT_NOTE` → `EXCHANGE` | Hiện dropdown `Kho bán xuất hàng đổi mới *`; đồng thời kiểm chứng bug UI làm biến mất trường `Tình trạng hàng thu hồi (DEFECTIVE/EXPIRED)`! |
| TC-WMS-E2E-085 | `/inventory/sales-returns`: `SearchableSelect` chọn Đại lý và Sản phẩm theo mã/tên + xóa chọn | Layer 2 — Control | P1 | Gõ lọc Đại lý và Sản phẩm trên 2 `SearchableSelect` | Chọn đúng option, hiện đúng `code` + `label` |
| TC-WMS-E2E-086 | `/inventory/sales-returns`: Decision Table validate — xóa chọn Đại lý/Sản phẩm → toast lỗi | Layer 2 — Decision | P1 | Xóa lựa chọn Đại lý (click `X` trên SearchableSelect), submit | Toast lỗi `"Vui lòng chọn Đại lý, Sản phẩm và Kho cách ly tiếp nhận"`, không gọi POST |
| TC-WMS-E2E-087 | `/inventory/sales-returns`: Nhập `qtyBig=0` & `qtySmall=0` phải bị chặn validate ở client trước khi gọi API | Layer 3 — BVA | P1 | Nhập `qtyBig=0`, `qtySmall=0`, submit | Phải chặn ở client không gửi POST (kiểm chứng bug thiếu validate `qty > 0` ở `SalesReturnList.jsx`!) |
| TC-WMS-E2E-088 | `/inventory/sales-returns`: Tạo phiếu `CREDIT_NOTE` thành công (mock POST) + Double-Click Guard | Layer 2–4 — Happy/Guard | P0 | Mock POST delay 500ms, bấm submit 2 lần | Nút đổi `Đang gửi...` disabled; chỉ 1 POST (`salesWarehouseId` không gửi khi `CREDIT_NOTE`); toast + đóng modal |
| TC-WMS-E2E-089 | `/inventory/sales-returns`: Tạo phiếu `EXCHANGE` gửi kèm `salesWarehouseId` (mock POST) | Layer 2 — Branch | P1 | Chọn `EXCHANGE`, nhập lô/SL, submit | Payload POST có đủ `resolutionType: 'EXCHANGE'` và `salesWarehouseId` |
| TC-WMS-E2E-090 | `/inventory/sales-returns`: `ADMIN` duyệt phiếu `CREDIT_NOTE` & `EXCHANGE` hiển thị đúng thông điệp Confirm Dialog (Cancel vs Confirm) | Layer 4 — Confirm | P0 | Đăng nhập `ADMIN`, mock 2 phiếu `WAITING_APPROVAL` (`CREDIT_NOTE` & `EXCHANGE`) | Thông điệp confirm phân biệt rõ `"bù trừ giảm công nợ"` vs `"xuất đổi hàng mới FEFO"`; Cancel 0 API; Confirm gọi `/approve` |
| TC-WMS-E2E-091 | `/inventory/sales-returns`: `ADMIN` từ chối phiếu (`prompt` Cancel vs nhập lý do hợp lệ) | Layer 4 — Prompt | P1 | Đăng nhập `ADMIN` | Cancel 0 API; nhập lý do gọi `POST /sales-returns/:id/reject` |
| TC-WMS-E2E-092 | `/inventory/sales-returns`: Phím `Esc` đóng modal & Stale Modal State sau khi Hủy | Layer 4 — Esc/Stale | P1 | Nhập `reason="Hỏng"` → Hủy → mở lại; nhấn `Esc` | Kiểm chứng bug thiếu `Esc` & giữ state cũ sau khi Hủy |
| TC-WMS-E2E-093 | `/inventory/sales-returns`: Chống XSS trong `Số lô` / `Lý do thu hồi` & xử lý HTTP 500 | Layer 3 & 6 — XSS/Error | P1 | Nhập XSS & mock GET 500 | Không thực thi script, hiện toast lỗi 500 |
| TC-WMS-E2E-094 | `/inventory/transfers` & `/sales-returns`: `F5` Reload giữ nguyên trang & không lỗi console | Layer 4 — Browser | P2 | Reload cả 2 trang | Không lỗi `pageerror`, tải lại danh sách sạch sẽ |

#### B6. Đề xuất đặt hàng, Nhật ký Giao dịch Kho & Báo cáo RPT-083 (`wms-replenishment-transactions-rpt083.e2e.spec.ts` — 26 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-WMS-E2E-095 | `/inventory/replenishment`: Trạng thái thực tế Staging — kiểm tra có bị rỗng `0 SKU` do bug `productType IS NULL` không | Layer 1 — Live Staging | P0 | Đăng nhập `KETOAN001`, mở `/inventory/replenishment`, bỏ tick `Chỉ hiện mã cần đặt thêm` | Phải hiển thị > 0 SKU đang hoạt động của hệ thống (bắt sống bug `totalProductsChecked: 0`!) |
| TC-WMS-E2E-096 | `/inventory/replenishment`: Hiển thị bảng gợi ý đầy đủ (mock CRITICAL / WARNING / OK), tự động tick SKU cần đặt & disable checkbox SKU `Đủ hàng` | Layer 1–2 — Default (Mock) | P0 | Mock `GET /inventory/replenishment` 3 SKU (`CRITICAL`, `WARNING`, `OK`) | 4 KPI khớp số liệu; dòng `OK` (`suggestedOrderQty=0`) checkbox bị `disabled`; nút `Tạo PO Nháp (2 SKU)` bật |
| TC-WMS-E2E-097 | `/inventory/replenishment`: Chọn/bỏ chọn checkbox cập nhật số lượng trên nút `Tạo PO Nháp`; bỏ chọn hết thì nút bị `disabled` | Layer 2 — State | P0 | Bỏ tick cả 2 SKU → tick lại 1 SKU | Nút `Tạo PO Nháp (0 SKU)` chuyển `disabled`; tick lại 1 -> enabled `(1 SKU)` |
| TC-WMS-E2E-098 | `/inventory/replenishment`: Lọc `Tìm mã SKU` theo SKU/tên + kiểm tra đồng bộ số lượng nút `Tạo PO Nháp` khi lọc ẩn dòng đã chọn | Layer 2 — Filter/Edge | P1 | Nhập từ khóa chỉ khớp 1 trong 2 SKU đang chọn | Bảng chỉ hiện 1 dòng; kiểm chứng nút `Tạo PO Nháp` hiển thị đúng số SKU sẽ được tạo PO (bắt bug lệch `selectedIds.length` vs `picked.length`!) |
| TC-WMS-E2E-099 | `/inventory/replenishment`: Đổi tham số `Lead time`, `Tồn an toàn` (biên `0`), `Chỉ hiện mã cần đặt thêm` (click `<label>`) gọi lại API | Layer 2–4 — Params/Label | P1 | Đổi `leadTimeDays=5`, `safetyStockDays=0`, click text `Chỉ hiện mã cần đặt thêm` | Phát request GET với đúng `leadTimeDays=5`, `safetyStockDays=0`, `onlySuggested=false` |
| TC-WMS-E2E-100 | `/inventory/replenishment`: Luồng tích hợp (Combined E2E) bấm `Tạo PO Nháp` (mock POST delay 500ms) → Double-Click Guard & điều hướng `/purchase/purchase-orders` | Layer 4–5 — Combined | P0 | Mock POST `/replenishment/create-po` 201 | Nút đổi `Đang tạo PO...` disabled; chỉ 1 POST; hiện toast & điều hướng sang `/purchase/purchase-orders` |
| TC-WMS-E2E-101 | `/inventory/replenishment`: Chống XSS trong `Tìm mã SKU` & xử lý HTTP 500 | Layer 3 & 6 — XSS/Error | P1 | Nhập `<script>alert(1)</script>` & mock GET 500 | Không lỗi JS; 500 hiển thị toast lỗi |
| TC-WMS-E2E-102 | `/inventory/replenishment`: `F5` reload giữ ổn định | Layer 4 — Browser | P2 | `page.reload()` | Trang tải lại sạch sẽ |
| TC-WMS-E2E-103 | `/inventory/transactions`: Trạng thái mặc định (Summary Strip 4 chỉ số + `Biến động ròng` +/- , bộ lọc, bảng mock IN/OUT) | Layer 1 — Default | P0 | Đăng nhập `KETOAN001`, mock `GET /transactions` có cả IN & OUT | Hiển thị đúng `Tổng giao dịch`, `+Tổng nhập`, `-Tổng xuất`, `Biến động ròng`, bảng có màu xanh IN / đỏ OUT |
| TC-WMS-E2E-104 | `/inventory/transactions`: Tìm kiếm có debounce 350ms + nút xóa `X` | Layer 2 — Search | P1 | Nhập `"TXN-IN-01"` → đợi API → bấm `X` | Gọi API với `search=TXN-IN-01`, bấm `X` xóa từ khóa & tải lại toàn bộ |
| TC-WMS-E2E-105 | `/inventory/transactions`: Lọc theo `Kho`, `Chiều GD (IN/OUT)` và kiểm tra dropdown `Nghiệp vụ` có đủ `SALES_RETURN` không | Layer 2 — Filter/Audit | P1 | Kiểm tra các `<option>` của dropdown `referenceType` & chọn `IN`/`PURCHASE_ORDER` | Gọi đúng API; kiểm chứng bug thiếu option `SALES_RETURN` trong dropdown `Nghiệp vụ`! |
| TC-WMS-E2E-106 | `/inventory/transactions`: Chọn 5 chip thời gian (`Tất cả`, `Hôm nay`, `7 ngày qua`, `Tháng này`, `Tuỳ chọn` hiện 2 ô date) & nút `Đặt lại` | Layer 2 — Date Filter | P0 | Click lần lượt từng chip, chọn `CUSTOM` nhập `fromDate`/`toDate`, bấm `Đặt lại` | Chip active đúng, `CUSTOM` hiện 2 input `type="date"`; nút `Đặt lại` xuất hiện khi có filter và xóa sạch mọi filter khi bấm |
| TC-WMS-E2E-107 | `/inventory/transactions`: BVA `fromDate > toDate` trong chế độ `Tuỳ chọn` | Layer 3 — BVA | P2 | Nhập `fromDate=2026-12-31`, `toDate=2026-01-01` | Không crash UI, gọi API an toàn / hiển thị empty state |
| TC-WMS-E2E-108 | `/inventory/transactions`: Mở Modal Chi tiết giao dịch (click dòng & click icon `Eye`), đóng bằng `Đóng`/`X`/overlay & phím `Esc` | Layer 2–4 — Modal/Esc | P0 | Click dòng 1 → xác nhận 8 trường chi tiết → đóng; thử `Esc` | Modal hiện đúng mã GD, chứng từ, kho, SP, lô, HSD, SL; kiểm chứng bug thiếu `Esc`! |
| TC-WMS-E2E-109 | `/inventory/transactions`: Phân trang (`Mỗi trang` 10/25/50/100, nút `Trước`/`Sau` bị disable ở biên trang 1 & trang cuối) | Layer 2–3 — Pagination | P1 | Mock `total: 60, totalPages: 3` → bấm `Sau` → `Trước` → đổi `limit=50` | Trang 1: `Trước` disabled; Trang 3: `Sau` disabled; đổi `limit` reset về trang 1 |
| TC-WMS-E2E-110 | `/inventory/transactions`: Nút `Xuất Excel` gọi đúng endpoint `/api/inventory/transactions/export` kèm bộ lọc hiện tại | Layer 2 — Export | P0 | Chọn `direction=IN`, bấm `Xuất Excel` | Phát request GET `/inventory/transactions/export?...direction=IN` nhận HTTP 200 `.xlsx` |
| TC-WMS-E2E-111 | `/inventory/transactions`: Xử lý lỗi HTTP 500 hiện banner `.it-error-banner` & chống XSS trong ô tìm kiếm | Layer 3 & 6 — Error/XSS | P1 | Mock GET 500; nhập XSS vào search | Hiện `.it-error-banner` rõ ràng, không crash; XSS không thực thi |
| TC-WMS-E2E-112 | `/inventory/rpt083`: Trạng thái mặc định màn hình RPT-083 (`KETOAN001`), 18 cột, số liệu chẵn/lẻ/tiền tệ & nút `Thu gọn / Mở bộ lọc` | Layer 1 — Default | P0 | Đăng nhập `KETOAN001`, mở `/inventory/rpt083` | Hiện đúng `[NPP-TEST]`, bảng có 6 dòng Staging, bấm `Thu gọn bộ lọc` ẩn panel lọc, bấm `Mở bộ lọc` hiện lại |
| TC-WMS-E2E-113 | `/inventory/rpt083`: Công tắc `Hiện số lô` ẩn/hiện chính xác 4 cột (`Số lô`, `Vị trí Pallet`, `Ngày SX`, `Hạn sử dụng`) | Layer 2 — Toggle | P0 | Click `.rpt083-toggle-switch` 2 lần | Tắt: còn 14 cột (ẩn 4 cột lô); Bật: đủ 18 cột |
| TC-WMS-E2E-114 | `/inventory/rpt083`: Lọc theo `Kho`, `Trạng thái` (`GOOD`/`DEFECTIVE`/`EXPIRED`), `Tồn kho` (`POSITIVE`/`ZERO`), `Loại SP` (`FG`/`POSM`) + bấm `Tìm kiếm` | Layer 2 — Filter | P0 | Chọn filter & click `Tìm kiếm` | Gửi đúng query params & bảng cập nhật đúng kết quả |
| TC-WMS-E2E-115 | `/inventory/rpt083`: Lọc theo `Loại thời gian` (`MFG`/`EXP` + `fromDate`/`toDate`) & phím `Enter` trong 3 ô text (`locationName`, `lotNumber`, `searchProduct`) | Layer 2–4 — Keyboard | P1 | Nhập từ khóa vào `searchProduct` → nhấn `Enter` | Tự kích hoạt tìm kiếm mà không cần click nút `Tìm kiếm` |
| TC-WMS-E2E-116 | `/inventory/rpt083`: Nút `Xoá lọc` reset sạch toàn bộ 10 trường lọc về mặc định & tải lại bảng | Layer 2 — Reset | P1 | Điền nhiều filter → click `Xoá lọc` | Mọi select/input về `""` và gọi lại API không filter |
| TC-WMS-E2E-117 | `/inventory/rpt083`: Thao tác Copy/Paste (`Ctrl+C`/`Ctrl+V`) & chống XSS trong ô `Mã hoặc tên sản phẩm` | Layer 3–4 — UX/XSS | P1 | Gõ/paste vào `searchProduct`; gõ `<script>alert(1)</script>` + Enter | Paste chuẩn; XSS không chạy & hiện empty state an toàn |
| TC-WMS-E2E-118 | `/inventory/rpt083`: Phân trang 4 nút (`Trang đầu`, `Trang trước`, `Trang sau`, `Trang cuối`) & đổi `limit` 10/20/50/100 | Layer 2–3 — Pagination | P1 | Mock `total: 45, limit: 20` | Trang 1: Đầu/Trước disabled; Trang cuối (3): Sau/Cuối disabled; đổi `limit=10` reset về trang 1 |
| TC-WMS-E2E-119 | `/inventory/rpt083`: Nút `Xuất Excel` gọi đúng `/api/inventory/rpt083/export` kèm bộ lọc hiện tại | Layer 2 — Export | P0 | Chọn `status=GOOD`, bấm `Xuất Excel` | Phát request GET `/inventory/rpt083/export?...status=GOOD` trả 200 `.xlsx` |
| TC-WMS-E2E-120 | `/inventory/rpt083`: Xử lý lỗi HTTP 500 hiện `.rpt083-error-box` & `F5` Reload | Layer 4 & 6 — Error/F5 | P1 | Mock GET 500; test `page.reload()` | Hiện `.rpt083-error-box` không crash; reload giữ ổn định |

#### B7. Phân quyền RBAC, Cách ly Đa NPP, Trình duyệt & Responsive (`wms-rbac-isolation.e2e.spec.ts` — 14 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-WMS-E2E-121 | `DRIVER` (`NVGH001`) bị chặn truy cập trực tiếp `/inventory/warehouses`, `/inventory/floor-map`, `/inventory/expiry` | Layer 6 — RBAC | P0 | Đăng nhập `NVGH001`, truy cập trực tiếp 3 URL | Chuyển hướng/chặn quyền (ProtectedRoute), KHÔNG render nội dung kho |
| TC-WMS-E2E-122 | `DRIVER` (`NVGH001`) bị chặn truy cập trực tiếp `/inventory/adjustments`, `/inventory/transfers`, `/inventory/sales-returns` | Layer 6 — RBAC | P0 | Đăng nhập `NVGH001`, truy cập 3 URL | Chặn quyền, KHÔNG render bảng/nút tạo phiếu |
| TC-WMS-E2E-123 | `DRIVER` (`NVGH001`) bị chặn truy cập trực tiếp `/inventory/replenishment`, `/inventory/transactions`, `/inventory/rpt083` | Layer 6 — RBAC | P0 | Đăng nhập `NVGH001`, truy cập 3 URL | Chặn quyền, KHÔNG render báo cáo tồn kho/giao dịch |
| TC-WMS-E2E-124 | `SALES` (`NVBH001`) xem được `/inventory/warehouses` & `/inventory/expiry` — nhưng KHÔNG được thấy nút ghi (`Thêm Kho Mới`, `Quét Hết Hạn Ngay`) vốn bị backend chặn 403 | Layer 6 — RBAC UI | P1 | Đăng nhập `NVBH001` | Xem được dữ liệu read-only; kiểm chứng bug UI vẫn lộ nút ghi cho `SALES`! |
| TC-WMS-E2E-125 | `SALES` (`NVBH001`) xem được `/inventory/adjustments` & `/inventory/transfers` — nhưng KHÔNG được thấy nút `Lập Phiếu` vốn bị backend chặn 403 | Layer 6 — RBAC UI | P1 | Đăng nhập `NVBH001` | Xem được danh sách; kiểm chứng bug UI vẫn lộ nút lập phiếu dù backend trả 403! |
| TC-WMS-E2E-126 | `WAREHOUSE_KEEPER` (`THUKHO001`) truy cập được 9 màn hình WMS & KHÔNG thấy cột `Admin phê duyệt` | Layer 6 — RBAC | P0 | Đăng nhập `THUKHO001` | Truy cập thành công `/inventory/warehouses`, `/floor-map`, `/expiry`, `/adjustments`, `/transfers`, `/sales-returns`, `/rpt083`; không có nút Duyệt Admin |
| TC-WMS-E2E-127 | **Cách ly UI đa NPP**: `kt_kf1292` (NPP 2) mở `/inventory/warehouses` chỉ thấy kho `G-10KF1292`, KHÔNG thấy `KHO-TEST` (NPP 1) | Layer 6 — Multi-NPP | P0 | Đăng nhập `kt_kf1292` | Bảng chỉ có `G-10KF1292`, không chứa `KHO-TEST` |
| TC-WMS-E2E-128 | **Cách ly UI đa NPP**: `kt_kf1292` (NPP 2) mở `/inventory/rpt083` hiển thị đúng NPP 2 (`G-10KF1292`), KHÔNG hiện `[NPP-TEST]` | Layer 6 — Multi-NPP | P0 | Đăng nhập `kt_kf1292` | Select NPP hiển thị `G-10KF1292`, dữ liệu thuộc NPP 2 |
| TC-WMS-E2E-129 | **HQ ADMIN trên RPT-083**: `admin@example.com` (`distributorId: null`) mở `/inventory/rpt083` KHÔNG được hardcode `[NPP-TEST]` cứng không đổi được | Layer 6 — HQ Admin | P1 | Đăng nhập `admin@example.com`, mở `/inventory/rpt083` | Kiểm chứng bug `RPT083.jsx` hardcode `[NPP-TEST] Nhà Phân Phối Test` & không đổi theo global distributor switcher! |
| TC-WMS-E2E-130 | Luồng tích hợp (Combined E2E): Từ `/inventory/warehouses` click `Sơ đồ 2D` của `KHO-TEST` → điều hướng sang `/inventory/floor-map?warehouseId=1` đúng kho | Layer 5 — Combined | P0 | Đăng nhập `KETOAN001`, click `Sơ đồ 2D` dòng `KHO-TEST` | URL chứa `?warehouseId=1`, dropdown kho trên Floor Map chọn sẵn `[KHO-TEST]` |
| TC-WMS-E2E-131 | Nút `Back` / `Forward` trình duyệt qua chuỗi trang `/warehouses` → `/floor-map` → `/expiry` → `/rpt083` | Layer 4 — Browser | P1 | Điều hướng qua 4 trang rồi `goBack()` & `goForward()` | URL và tiêu đề mỗi trang khôi phục chính xác, không màn hình trắng |
| TC-WMS-E2E-132 | Xóa `localStorage` (`access_token`) trên `/inventory/warehouses` rồi reload → chuyển về `/login` | Layer 4 — Session | P0 | `localStorage.clear()` + `page.reload()` | Tự động chuyển hướng về `/login` |
| TC-WMS-E2E-133 | Kiểm tra không phát sinh lỗi JS runtime (`pageerror`) & broken link trên toàn bộ 9 màn hình WMS | Layer 1 — Quality | P0 | Duyệt tuần tự cả 9 route `/inventory/*` với `KETOAN001` | `pageErrors.length === 0`, mọi trang render đủ `<h2>` và không lỗi crash |
| TC-WMS-E2E-134 | Kiểm tra Responsive Tablet (`768×1024`) trên 3 màn hình dày đặc (`warehouses`, `floor-map`, `rpt083`) | Layer 1 — Responsive | P2 | Set viewport `768×1024`, kiểm tra `documentElement.scrollWidth` & khả năng thao tác | Không tràn vỡ viewport gốc quá ngưỡng, nút chính vẫn hiển thị và click được |

---

## Bước 3 & Bước 4: Đánh Giá Độ Chi Tiết & Độ Bao Phủ (2 Vòng Rà Soát Nghiêm Ngặt)

### Vòng rà soát 1 (Self-Review Pass 1)
- **Kiểm tra độ phủ chức năng & 6 lớp Anh Tester:**
  - Đã phủ cả 9 màn hình Frontend và 26 endpoint Backend (`WmsController` + `InventoryController`).
  - Đã tách rạch ròi `api/` (66 TCs) và `e2e/` (134 TCs), tổng **200 Test Cases nguyên tử & độc lập** (không nhồi nhiều điều kiện biên vào cùng 1 TC).
- **Lỗ hổng phát hiện ở Vòng 1:**
  1. Ở **B1 (`WarehouseManagement`)**: Chưa có TC kiểm tra riêng nhánh **Chỉnh sửa kho thành công (mock PATCH 200)** và nhánh **Chỉnh sửa kho bị backend chặn 400** (khi tắt `status` trên kho còn tồn)!
  2. Ở **B2 (`WarehouseFloorMap`)**: Chưa có TC kiểm tra riêng **chuyển đổi giữa các kho trong dropdown `.wfm-wh-select`** (phải cập nhật URL `?warehouseId=` & reset `selectedSlot`/`movingLot`/`pickData`)!
  3. Ở **B4 (`InventoryAdjustmentList`)**: Chưa có TC kiểm tra **đổi kho trong Modal** phải tự động reset `lotId` về rỗng và gọi lại `GET /expiry/monitor?warehouseId=...`!
  4. Ở **B5 (`StockTransferList`)**: Chưa có TC kiểm tra **đổi Kho nguồn trong Modal** phải reset `lotId`, và **đổi Kho đích** phải reset `toPalletSlotId` & gọi lại `GET /warehouses/:id/floor-map` để nạp danh sách pallet trống mới!
  5. Ở **B7 (Keyboard `Tab` navigation)**: Mới có `Enter`, `Esc`, `ArrowDown`, `Ctrl+C/V` — cần bổ sung TC kiểm tra thứ tự phím **`Tab` / `Shift+Tab`** di chuyển trong form modal `Thêm Kho Mới`!
- **Kết luận Vòng 1:** **CHƯA ĐẠT** (còn 5 điểm thiếu chi tiết hành vi động) → Quay lại Bước 2 bổ sung ngay **5 E2E Test Cases (`TC-WMS-E2E-135` .. `139`)**.

### Bổ sung sau Vòng rà soát 1 (+5 E2E TCs -> Tổng 139 E2E / 205 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-WMS-E2E-135 | `/inventory/warehouses`: Chỉnh sửa kho — submit hợp lệ (mock PATCH 200) & bị backend chặn tắt kho còn tồn (mock PATCH 400) | Layer 2 — Edit | P0 | Mở `Sửa` trên `KHO-TEST`; test PATCH 200 & PATCH 400 | 200: toast thành công + đóng modal; 400: toast lỗi + giữ mở modal |
| TC-WMS-E2E-136 | `/inventory/warehouses`: Điều hướng bàn phím `Tab` / `Shift+Tab` tuần tự trong Modal `Thêm Kho Mới` | Layer 4 — Keyboard/Tab | P2 | Mở modal, focus `Mã kho`, nhấn `Tab` liên tiếp & `Shift+Tab` | Focus di chuyển hợp lý theo thứ tự từ trái sang phải, trên xuống dưới qua các trường |
| TC-WMS-E2E-137 | `/inventory/floor-map`: Đổi kho trên `.wfm-wh-select` cập nhật URL `?warehouseId=`, xóa `selectedSlot` & gọi lại `GET /floor-map` | Layer 2 — State | P1 | Mock 2 kho, chọn kho 1 + click 1 pallet → đổi sang kho 2 | URL đổi sang `?warehouseId=2`, Inspector reset về `"Chọn 1 khối Pallet"`, gọi `GET /warehouses/2/floor-map` |
| TC-WMS-E2E-138 | `/inventory/adjustments`: Đổi `Kho hàng` trong Modal tự động xóa `lotId` cũ & nạp lại danh sách lô của kho mới | Layer 2 — Dynamic | P1 | Mock 2 kho, chọn lô ở kho 1 → đổi sang kho 2 | `SearchableSelect` reset trống và gọi `GET /expiry/monitor?warehouseId=2` |
| TC-WMS-E2E-139 | `/inventory/transfers`: Đổi `Kho nguồn` reset `lotId`; đổi `Kho đích` reset `toPalletSlotId` & tải lại pallet của kho đích | Layer 2 — Dynamic | P1 | Mock 2 kho, chọn lô & pallet → đổi `Kho nguồn` & `Kho đích` | Reset chính xác các trường phụ thuộc & gọi lại API `expiry/monitor` và `floor-map` |

### Vòng rà soát 2 (Self-Review Pass 2)
- **Kiểm tra độ bao phủ cuối cùng:**
  - **Tổng số lượng:** **205 Test Cases** (`66 API` + `139 E2E`), phủ 100% 9 trang WMS & 26 API endpoints.
  - **Không trùng lặp Unit Test CI/CD:** Đã loại bỏ các ca tính toán đơn vị thuần trong `inventory.service.spec.ts`.
  - **Đủ 6 lớp Anh Tester:** Default State (`*`, placeholder, default values, disabled) ✓ | Decision Table tổ hợp form & bộ lọc động ✓ | BVA, Null, Whitespace, Ký tự đặc biệt, XSS ✓ | Keyboard (`Tab`/`Shift+Tab`/`Enter`/`Esc`/`Ctrl+C-V`), Label click, Double-Click/Loading Guard, Confirm Dialog (Cancel vs Confirm), Stale Modal State, F5/Back/Session ✓ | Combined Multi-Step E2E (4 luồng liên trang thực tế) ✓ | Multi-Role RBAC (`ADMIN`/`ACCOUNTANT`/`WAREHOUSE_KEEPER`/`SALES`/`DRIVER`), Multi-NPP IDOR, HTTP 500 & Responsive ✓.
  - **An toàn 100% Staging:** 0 test case nào làm thay đổi tồn kho hay tạo phiếu thật trên DB Staging.
- **Kết luận Vòng 2:** **ĐẠT (READY FOR STEP 5 — PLAYWRIGHT AUTOMATION)**.

---

## Bước 5: Kết Quả Thực Thi Tự Động Hóa Playwright Trên Staging

- **Ngày thực thi:** 2026-12-09
- **Cấu hình:** [`testing/automation/playwright.batch-004.config.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright.batch-004.config.ts) (`workers: 1`, `channel: 'chrome'`, `video: 'off'`)
- **Tổng số ca đã thực thi:** **205 / 205 (`0 skipped`)**
  - **API (`b4-api` — 4 file spec):** `28 PASS / 38 FAIL` (`42.42%`)
  - **E2E (`b4-e2e` — 7 file spec):** `122 PASS / 17 FAIL` (`87.77%`)
  - **Tổng hợp xác minh cuối cùng:** **150 PASS / 55 FAIL / 0 SKIPPED (`73.17%`)** — 100% các ca FAIL đều là lỗi sản phẩm thật (tổng hợp thành **15 nhóm lỗi `BUG-B4-001` .. `BUG-B4-015`**).
- **Báo cáo chi tiết:**
  - Module Report: [`testing/reports/batch-004/wms/report.md`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/report.md)
  - Bug Report (15 nhóm lỗi): [`testing/reports/batch-004/wms/bugs.md`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/bugs.md)
  - Raw JSON: [`testing/reports/batch-004/wms/results.json`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/results.json)
  - Screenshots: [`testing/reports/batch-004/wms/screenshots/`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots)


