# BATCH-004 — Báo Cáo Lỗi (Bug Report): Module 7 — Kho WMS

- **Batch:** `BATCH-004` — Module 7: Kho WMS (Warehouse Management System — 9 màn hình Frontend + 26 Endpoint Backend)
- **Môi trường:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` & `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Ngày ghi nhận:** 2026-12-09
- **Tổng số nhóm lỗi phát hiện:** **15 nhóm lỗi** (`BUG-B4-001` .. `BUG-B4-015` — phân bổ: **2 Critical**, **4 High**, **6 Medium**, **3 Low**)
- **Ghi chú xử lý:** Theo thỏa thuận quy chuẩn bàn giao, chỉ ghi nhận lỗi chi tiết (chưa chỉnh sửa mã nguồn `backend/src` / `frontend/src` trong phạm vi batch kiểm thử).

---

## Bảng Tổng Hợp 15 Nhóm Lỗi

| Mã lỗi | Mức độ | Phân hệ | Tóm tắt lỗi | Test Case IDs liên quan |
|---|---|---|---|---|
| **BUG-B4-001** | **CRITICAL** | Backend API (`InventoryController`) | **IDOR xuyên NPP trên RPT-083 & Nhật ký Giao dịch Kho (kể cả Xuất Excel):** Lấy thẳng `query.distributorId \|\| 1` không kiểm tra `@CurrentUser()`, cho phép NPP 2 đọc & tải Excel toàn bộ tồn kho và giao dịch kho của NPP 1 | `TC-WMS-API-053`, `059`, `061`, `066` |
| **BUG-B4-002** | **CRITICAL** | Backend API (`WmsController` / `WarehouseLayoutService`) | **IDOR xuyên NPP trên Sơ đồ Kho 2D & Pick-List (và toàn bộ thao tác ghi theo `:id`):** `GET /warehouses/:id/floor-map` & `/pick-list` không kiểm tra kho thuộc NPP của người dùng — NPP 2 đọc trọn sơ đồ, tồn lô và đơn hàng của kho NPP 1 | `TC-WMS-API-010`, `012` |
| **BUG-B4-003** | **HIGH** | Backend API (`WmsController` & `InventoryController`) | **Thiếu `@Roles` guard trên toàn bộ 11 endpoint GET của module Kho WMS:** Tài khoản `DRIVER` (không có permission `inventory:view`) vẫn gọi được mọi API GET đọc kho, tồn kho, FEFO, điều chỉnh, điều chuyển, đổi trả, đề xuất PO, giao dịch & RPT-083 | `TC-WMS-API-006`, `008`, `023`, `029`, `033`, `039`, `045`, `054`, `062` |
| **BUG-B4-004** | **HIGH** | Backend (`ReplenishmentService`) | **Auto-Replenishment luôn trả về 0 sản phẩm trên Staging (`totalProductsChecked: 0`):** Truy vấn `NOT: { productType: 'REJECTED' }` trên cột nullable `product_type` khiến MySQL loại sạch toàn bộ sản phẩm có `product_type IS NULL`; đồng thời `safetyStockDays=0` bị ép về `4` do `Number(...) \|\| 4` | `TC-WMS-API-025`, `026`, `TC-WMS-E2E-095` |
| **BUG-B4-005** | **HIGH** | Backend (`InventoryController`, `WmsController`, các Service) | **Hàng loạt crash HTTP 500 thay vì 400 Bad Request** khi tham số ID không phải số (`BigInt("abc")`), thiếu ID bắt buộc (`BigInt(undefined)`), truyền Prisma Enum không hợp lệ, `Invalid Date` hoặc `page=0`/`limit=-5` (`skip < 0`) | `TC-WMS-API-005`, `011`, `012`, `015`, `016`, `017`, `022`, `028`, `030`, `032`, `034`, `036`, `038`, `040`, `042`, `044`, `046`, `048`, `050`, `056`, `057`, `064` |
| **BUG-B4-006** | **HIGH** | Backend (`SalesReturnService.rejectSalesReturn`) | **`rejectSalesReturn` thiếu kiểm tra tồn tại & trạng thái `WAITING_APPROVAL`:** Gọi thẳng `prisma.salesReturn.update()` gây crash Prisma `P2025` (HTTP 500) với ID không tồn tại và có nguy cơ cho phép từ chối lại cả phiếu đã `COMPLETED` | `TC-WMS-API-050` |
| **BUG-B4-007** | **MEDIUM** | Backend (`WarehouseLayoutService.createWarehouse`) | **`POST /inventory/warehouses` chấp nhận GPS không phải số (`latitude: "abc"`) và tạo thành công 201 Created** với tọa độ bị âm thầm lưu thành `NULL` thay vì trả lỗi `400 Bad Request` | `TC-WMS-API-015` (phát hiện thực tế trên Staging) |
| **BUG-B4-008** | **MEDIUM** | Frontend (`RPT083.jsx`) | **HQ `ADMIN` bị hardcode cứng `[NPP-TEST] Nhà Phân Phối Test` trên RPT-083:** `user?.distributorId \|\| 1` hiển thị trong `<select disabled>` cố định, không lắng nghe `dms:distributor-changed` để chọn NPP khác | `TC-WMS-E2E-129` |
| **BUG-B4-009** | **MEDIUM** | Frontend (`WarehouseManagement`, `Adjustment`, `Transfer`, `Expiry`, `FloorMap`, `Replenishment`) | **Lộ nút thao tác ghi cho vai trò `SALES` (chỉ có `inventory:view`):** UI vẫn hiện nút `Thêm Kho Mới`, `Sửa`, `Lập Phiếu Điều Chỉnh`, `Lập Phiếu Điều Chuyển`, `Quét Hết Hạn Ngay`, `Tạo PO Nháp` dù backend trả về `403 Forbidden` khi bấm | `TC-WMS-E2E-124`, `125` |
| **BUG-B4-010** | **MEDIUM** | Frontend (`SalesReturnList.jsx`) | **Chế độ Đổi ngang (`EXCHANGE`) làm biến mất trường `Tình trạng hàng thu hồi (DEFECTIVE/EXPIRED)`** và thiếu kiểm tra client khi `qtyBig=0 & qtySmall=0` (vẫn gửi POST lên server) | `TC-WMS-E2E-084`, `087` |
| **BUG-B4-011** | **MEDIUM** | Frontend & Backend (`InventoryTransactions.jsx` / `InventoryRepository` / `InventoryService`) | **Thiếu loại nghiệp vụ `SALES_RETURN` (Đổi trả điểm bán)** trong dropdown lọc Nghiệp vụ, bảng ánh xạ `REFERENCE_LABELS`, batch-resolve `referenceCode` và hàm xuất Excel `getRefTypeName` | `TC-WMS-E2E-105` |
| **BUG-B4-012** | **MEDIUM** | Frontend (`AutoReplenishment.jsx`) | **Lệch số lượng SKU trên nút `Tạo PO Nháp (N SKU)` khi tìm kiếm `skuSearch`:** Badge đếm theo `selectedIds.length` (bao gồm cả SKU đã bị ẩn bởi bộ lọc) trong khi `handleCreateDraftPo` chỉ lấy các dòng khớp bộ lọc `rows` | `TC-WMS-E2E-098` |
| **BUG-B4-013** | **LOW** | Frontend (`InventoryAdjustmentList.jsx`) | **Bất đồng bộ mô tả giao diện (Copy/Code mismatch):** Subtitle ghi *"Tách 1 phần lô hỏng/hết hạn giữ nguyên số lô gốc **(hoàn tất ngay)**"* trong khi cả dropdown và backend đều bắt buộc *"Cần Admin duyệt"* (`WAITING_APPROVAL`) | `TC-WMS-E2E-057` |
| **BUG-B4-014** | **LOW** | Frontend (6 trang có Modal trong Module WMS) | **Thiếu phím `Escape` để đóng modal trên toàn bộ 7 modal WMS** (`WarehouseManagement`, `WarehouseFloorMap` x2, `InventoryAdjustmentList`, `StockTransferList`, `SalesReturnList`, `InventoryTransactions`) | `TC-WMS-E2E-015`, `041`, `072`, `081`, `092`, `108` |
| **BUG-B4-015** | **LOW** | Frontend (4 trang có Modal nhập liệu WMS) | **Stale Modal State sau khi bấm `Hủy` / `X`:** 4 modal (`Thêm Khu Vực`, `Lập Phiếu Điều Chỉnh`, `Lập Phiếu Điều Chuyển`, `Lập Phiếu Thu Hồi / Đổi Trả`) không reset `form` state khi đóng, khiến lần mở lại vẫn giữ dữ liệu nháp cũ | `TC-WMS-E2E-042`, `073`, `081`, `092` |

---

## Chi Tiết Từng Nhóm Lỗi

### BUG-B4-001 — [CRITICAL] IDOR xuyên NPP trên RPT-083 & Nhật ký Giao dịch Kho (bao gồm Xuất Excel)
1. **Phân hệ / File nguồn:** [`inventory.controller.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory.controller.ts#L11-L57)
2. **Test Case phát hiện:** `TC-WMS-API-053`, `TC-WMS-API-059`, `TC-WMS-API-061`, `TC-WMS-API-066`
3. **Mô tả:** Cả 4 endpoint `GET /api/inventory/rpt083`, `GET /api/inventory/rpt083/export`, `GET /api/inventory/transactions`, `GET /api/inventory/transactions/export` đều dùng thẳng `const distributorId = query.distributorId || 1;` mà hoàn toàn không đọc `@CurrentUser()` để ép phạm vi NPP.
4. **Các bước tái hiện:**
   - Đăng nhập bằng tài khoản Kế toán NPP 2 (`kt_kf1292`, `distributorId = 2`).
   - Gọi `GET /api/inventory/rpt083?distributorId=1` hoặc `GET /api/inventory/rpt083/export?distributorId=1`.
5. **Kết quả thực tế:** HTTP `200 OK`, trả về toàn bộ 6 lô hàng và file Excel tồn kho thuộc `KHO-TEST` của NPP 1 (`NPP-TEST`). Tương tự cho `transactions` & `transactions/export`.
6. **Kết quả mong đợi:** HTTP `403 Forbidden` hoặc bắt buộc ghi đè `distributorId = user.distributorId` với mọi role khác `ADMIN`.
7. **Nguyên nhân gốc (Root Cause):** `InventoryController` không inject `@CurrentUser()` và không có hàm `resolveDistId(user, query.distributorId)` như `WmsController`.
8. **Tác động:** Rò rỉ toàn bộ dữ liệu tồn kho, giá trị tồn, số lô và lịch sử xuất nhập kho giữa các Nhà phân phối (vi phạm nghiêm trọng Quy tắc Data Isolation).
9. **Bằng chứng:** Kết quả trực tiếp trên Staging từ `wms-transactions-rpt083.api.spec.ts`.
10. **Đề xuất khắc phục:** Inject `@CurrentUser() user` vào cả 4 route trong `InventoryController`; nếu `user.roleCode !== 'ADMIN'` thì luôn ép `distributorId = user.distributorId` (hoặc throw `ForbiddenException` nếu `query.distributorId` khác `user.distributorId`).

---

### BUG-B4-002 — [CRITICAL] IDOR xuyên NPP trên Sơ đồ Kho 2D & Bản đồ Soạn hàng (Pick-List)
1. **Phân hệ / File nguồn:** [`wms.controller.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/wms.controller.ts#L54-L154), [`warehouse-layout.service.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/warehouse-layout.service.ts#L616-L1166)
2. **Test Case phát hiện:** `TC-WMS-API-010`, `TC-WMS-API-012`
3. **Mô tả:** `GET /api/inventory/warehouses/:id/floor-map` và `GET /api/inventory/warehouses/:id/floor-map/pick-list` (cũng như các route ghi `PATCH /warehouses/:id`, `POST /warehouses/:id/zones`, `PATCH/DELETE /zones/:zoneId`, `PATCH /pallet-slots/:slotId`, `POST /floor-map/place-lot`, `unplace-lot`, `auto-putaway`) không kiểm tra xem kho/zone/pallet có thuộc `user.distributorId` hay không.
4. **Các bước tái hiện:** Đăng nhập `kt_kf1292` (NPP 2), gọi `GET /api/inventory/warehouses/1/floor-map` và `/pick-list`.
5. **Kết quả thực tế:** HTTP `200 OK`, trả về `warehouse.distributorId = "1"`, danh sách lô chưa xếp và thông tin đơn hàng/chuyến xe của NPP 1.
6. **Kết quả mong đợi:** HTTP `403 Forbidden` khi tài khoản NPP khác truy cập kho không thuộc NPP của mình.
7. **Nguyên nhân gốc:** Thiếu kiểm tra quyền sở hữu `warehouse.distributorId === BigInt(user.distributorId)` trong `WmsController` / `WarehouseLayoutService`.
8. **Tác động:** Lộ sơ đồ kho, tồn lô, khách hàng và đơn hàng của NPP khác; tiềm ẩn nguy cơ thao tác ghi chéo kho giữa các NPP.
9. **Bằng chứng:** Log chạy thật `TC-WMS-API-010`, `TC-WMS-API-012`.
10. **Đề xuất khắc phục:** Truyền `user` xuống `WarehouseLayoutService` và thêm guard `assertWarehouseOwnership(warehouse, user)` trên toàn bộ endpoint nhận `warehouseId`/`zoneId`/`slotId`/`lotId`.

---

### BUG-B4-003 — [HIGH] Thiếu `@Roles` Guard trên toàn bộ 11 endpoint GET của Module Kho WMS
1. **Phân hệ / File nguồn:** [`wms.controller.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/wms.controller.ts), [`inventory.controller.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory.controller.ts)
2. **Test Case phát hiện:** `TC-WMS-API-006`, `008`, `023`, `029`, `033`, `039`, `045`, `054`, `062`
3. **Mô tả:** Toàn bộ các endpoint GET (`warehouses`, `logical-overview`, `floor-map`, `pick-list`, `expiry/monitor`, `adjustments`, `transfers`, `sales-returns`, `replenishment`, `rpt083`, `transactions` và 2 route `export`) không gắn `@Roles(...)` hay permission guard.
4. **Các bước tái hiện:** Đăng nhập tài khoản `NVGH001` (`DRIVER`, danh sách quyền kho rỗng `[]`), gọi trực tiếp bất kỳ API GET nào kể trên.
5. **Kết quả thực tế:** Toàn bộ trả về HTTP `200 OK` cùng dữ liệu tồn kho và giá trị hàng hóa.
6. **Kết quả mong đợi:** HTTP `403 Forbidden` (đồng bộ với Frontend `ProtectedRoute` yêu cầu `inventory:view`).
7. **Nguyên nhân gốc:** Chỉ gắn `@Roles(...)` cho các endpoint `POST/PATCH/DELETE` trong `WmsController`, bỏ quên tất cả các endpoint `GET` và toàn bộ `InventoryController`.
8. **Tác động:** Tài xế giao hàng (`DRIVER`) có thể truy vấn trực tiếp API xem toàn bộ tồn kho, giá vốn và sổ cái kho.
9. **Bằng chứng:** 9/9 test RBAC cho `DRIVER` thất bại với `Received: 200` thay vì `403`.
10. **Đề xuất khắc phục:** Gắn `@Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER', 'SALES')` (hoặc PermissionGuard kiểm tra `inventory:view`) ở cấp controller hoặc trên từng endpoint GET.

---

### BUG-B4-004 — [HIGH] Auto-Replenishment trả về 0 sản phẩm trên Staging (`NOT productType = 'REJECTED'` loại mất NULL) & lỗi biên `safetyStockDays = 0`
1. **Phân hệ / File nguồn:** [`replenishment.service.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/replenishment.service.ts#L16-L35)
2. **Test Case phát hiện:** `TC-WMS-API-025`, `TC-WMS-API-026`, `TC-WMS-E2E-095`
3. **Mô tả:**
   - Dòng 34: `this.prisma.product.findMany({ where: { status: true, NOT: { productType: 'REJECTED' } } })`. Vì `Product.productType` trong `schema.prisma` là `String?` (nullable), MySQL dịch thành `NOT (product_type = 'REJECTED')`, mệnh đề này trả về `NULL` (falsy) với mọi sản phẩm có `product_type IS NULL`, khiến toàn bộ sản phẩm đang hoạt động bị loại sạch (`totalProductsChecked: 0`).
   - Dòng 17: `const defaultSafetyDays = Math.max(1, Number(filters.safetyStockDays) || 4);` khiến khi người dùng nhập `0` ngày tồn an toàn (UI có `min="0"`), backend âm thầm đổi thành `4` ngày vì `0` là falsy.
4. **Các bước tái hiện:** Mở `/inventory/replenishment`, bỏ tick `Chỉ hiện mã cần đặt thêm` (hoặc gọi `GET /api/inventory/replenishment?onlySuggested=false`).
5. **Kết quả thực tế:** `totalProductsChecked: 0`, bảng luôn trống rỗng dù kho đang có sản phẩm hoạt động.
6. **Kết quả mong đợi:** Quét đầy đủ tất cả sản phẩm `status: true` có `productType IS NULL` hoặc `productType != 'REJECTED'`, và chấp nhận `safetyStockDays = 0`.
7. **Nguyên nhân gốc:** Hành vi three-valued logic của SQL với `NOT (col = val)` trên cột nullable + toán tử `||` với số `0`.
8. **Tác động:** Tính năng Đề xuất đặt hàng PO tự động hoàn toàn tê liệt trên Staging với toàn bộ danh mục sản phẩm chưa gán `productType`.
9. **Bằng chứng:** [b4-e2e-replenishment-staging-empty-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-replenishment-staging-empty-bug.png)
10. **Đề xuất khắc phục:** Sửa điều kiện thành `OR: [{ productType: null }, { productType: { not: 'REJECTED' } }]`, và dùng `filters.safetyStockDays !== undefined && filters.safetyStockDays !== '' ? Math.max(0, Number(filters.safetyStockDays)) : 4`.

---

### BUG-B4-005 — [HIGH] Hàng loạt Crash HTTP 500 do thiếu Validate `BigInt`, Prisma Enum, `Invalid Date` và Phân trang biên (`page=0`, `limit=-5`)
1. **Phân hệ / File nguồn:** [`inventory.repository.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory.repository.ts), [`warehouse-layout.service.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/warehouse-layout.service.ts), [`stock-expiry.service.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/stock-expiry.service.ts), [`inventory-adjustment.service.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory-adjustment.service.ts), [`stock-transfer.service.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/stock-transfer.service.ts), [`sales-return.service.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/sales-return.service.ts), [`replenishment.service.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/replenishment.service.ts)
2. **Test Case phát hiện:** `TC-WMS-API-005`, `011`, `012`, `015`, `016`, `017`, `022`, `028`, `030`, `032`, `034`, `036`, `038`, `040`, `042`, `044`, `046`, `048`, `050`, `056`, `057`, `064` (22 test cases)
3. **Mô tả:** Truyền chuỗi không phải số (`abc`) hoặc bỏ trống (`undefined`) vào tham số ID (`warehouseId`, `distributorId`, `productId`, `retailerId`, `lotId`, `:id`), truyền giá trị Enum sai (`INVALID_ENUM`), truyền `fromDate=invalid-date`, hoặc `page=0&limit=-5` trên `rpt083`/`transactions` đều gây uncaught exception trả về HTTP `500 Internal Server Error`.
4. **Kết quả thực tế:** HTTP `500` trên toàn bộ 22 tổ hợp kiểm thử negative/BVA.
5. **Kết quả mong đợi:** HTTP `400 Bad Request` với thông báo lỗi rõ ràng (và clamp `page >= 1`, `limit` trong `[1..100]`).
6. **Nguyên nhân gốc:** Các controller dùng `@Query() query: any`, `@Body() body: any` không có DTO validation (`class-validator` + `ValidationPipe`) và gọi thẳng `BigInt(...)` / `new Date(...)` không kiểm tra.
7. **Tác động:** Làm bẩn log lỗi 500 trên server production và gây lỗi không rõ nguyên nhân cho client.
8. **Đề xuất khắc phục:** Xây dựng helper `parseBigIntOrThrow(val, fieldName)` + DTO `class-validator` cho mọi endpoint WMS/Inventory, kiểm tra `!Number.isNaN(date.getTime())`, và chuẩn hóa `page = Math.max(1, Number(page) || 1)`.

---

### BUG-B4-006 — [HIGH] `SalesReturnService.rejectSalesReturn` thiếu kiểm tra tồn tại & trạng thái `WAITING_APPROVAL`
1. **Phân hệ / File nguồn:** [`sales-return.service.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/sales-return.service.ts#L399-L413)
2. **Test Case phát hiện:** `TC-WMS-API-050`
3. **Mô tả:** Khác với `rejectAdjustment` và `rejectTransfer`, hàm `rejectSalesReturn` gọi thẳng `this.prisma.salesReturn.update({ where: { id: srId }, ... })` mà KHÔNG gọi `findUnique` kiểm tra tồn tại và KHÔNG kiểm tra `existing.status === DocStatus.WAITING_APPROVAL`.
4. **Kết quả thực tế:** Gọi `POST /api/inventory/sales-returns/999999999/reject` trả HTTP `500` (Prisma `P2025`) thay vì `404`; đồng thời về mặt logic có thể ghi đè trạng thái `REJECTED` lên một phiếu đã `COMPLETED` (đã trừ/cộng kho & đã bù trừ công nợ!).
5. **Kết quả mong đợi:** Trả `404 Not Found` nếu không tồn tại và `400 Bad Request` nếu phiếu không ở trạng thái `WAITING_APPROVAL`.
6. **Đề xuất khắc phục:** Thêm bước `findUnique` + guard `if (!existing) throw new NotFoundException(...)` và `if (existing.status !== DocStatus.WAITING_APPROVAL) throw new BadRequestException(...)`.

---

### BUG-B4-007 — [MEDIUM] `POST /inventory/warehouses` chấp nhận tọa độ GPS không hợp lệ (`"abc"`) và tạo kho thành công 201
1. **Phân hệ / File nguồn:** [`warehouse-layout.service.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/warehouse-layout.service.ts#L305-L306)
2. **Test Case phát hiện:** `TC-WMS-API-015` (phát hiện thực tế trên Staging, đã vô hiệu hóa bản ghi `QA-BAD-GPS-999` ngay sau khi phát hiện)
3. **Mô tả:** `latitude: body.latitude !== '' && body.latitude != null ? Number(body.latitude) : null` chuyển `"abc"` thành `NaN`, Prisma bỏ qua/lưu thành `null` và trả về `201 Created` thay vì từ chối `400 Bad Request` (tương tự không kiểm tra biên hợp lệ `[-90, 90]` và `[-180, 180]`).
4. **Đề xuất khắc phục:** Kiểm tra `Number.isFinite(lat)` và biên tọa độ `lat >= -90 && lat <= 90`, `lng >= -180 && lng <= 180`, trả `BadRequestException` nếu sai.

---

### BUG-B4-008 — [MEDIUM] HQ `ADMIN` bị khóa cứng `[NPP-TEST] Nhà Phân Phối Test` trên trang RPT-083
1. **Phân hệ / File nguồn:** [`RPT083.jsx`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/RPT083/RPT083.jsx#L36-L40)
2. **Test Case phát hiện:** `TC-WMS-E2E-129`
3. **Mô tả:** Khi HQ `ADMIN` (`user.distributorId === null`) mở `/inventory/rpt083`, trang hardcode `distributorId = user?.distributorId || 1` và `distributorName = '[NPP-TEST] Nhà Phân Phối Test'` trong `<select disabled>`, đồng thời không lắng nghe sự kiện `dms:distributor-changed` từ bộ chuyển NPP toàn cục trên TopNav.
4. **Bằng chứng:** [b4-e2e-admin-rpt083-hardcoded-npp-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-admin-rpt083-hardcoded-npp-bug.png)
5. **Đề xuất khắc phục:** Đọc `getActiveDistributorId()` và lắng nghe `dms:distributor-changed` giống `InventoryTransactions.jsx`.

---

### BUG-B4-009 — [MEDIUM] UI vẫn hiển thị các nút thao tác ghi (Tạo/Sửa/Quét/Tạo PO) cho vai trò `SALES` dù Backend chặn 403
1. **Phân hệ / File nguồn:** [`WarehouseManagement.jsx`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/WarehouseManagement/WarehouseManagement.jsx#L154-L157), [`InventoryAdjustmentList.jsx`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/InventoryAdjustment/InventoryAdjustmentList.jsx#L198-L200), [`StockTransferList.jsx`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/StockTransfer/StockTransferList.jsx#L216-L218), [`ExpiryManagement.jsx`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/ExpiryManagement/ExpiryManagement.jsx#L93-L101), [`AutoReplenishment.jsx`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/AutoReplenishment/AutoReplenishment.jsx#L124-L132)
2. **Test Case phát hiện:** `TC-WMS-E2E-124`, `TC-WMS-E2E-125`
3. **Mô tả:** Vai trò `SALES` có quyền `inventory:view` để xem tồn kho, nhưng giao diện không ẩn các nút tạo/sửa/quét/tạo PO, khiến người dùng `SALES` mất công điền form rồi nhận lỗi `403 Forbidden`.
4. **Bằng chứng:** [b4-e2e-sales-warehouses-write-btns-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-004/wms/screenshots/b4-e2e-sales-warehouses-write-btns-bug.png)
5. **Đề xuất khắc phục:** Ẩn các nút ghi nếu `!['ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER'].includes(user?.roleCode)` (giữ lại quyền tạo phiếu Đổi trả điểm bán cho `SALES` theo đúng quy tắc backend).

---

### BUG-B4-010 — [MEDIUM] `SalesReturnList.jsx` ẩn trường `Tình trạng hàng thu hồi` khi chọn `EXCHANGE` & thiếu validate số lượng > 0 ở client
1. **Phân hệ / File nguồn:** [`SalesReturnList.jsx`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/SalesReturn/SalesReturnList.jsx#L89-L95) & [L305-L332](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/SalesReturn/SalesReturnList.jsx#L305-L332)
2. **Test Case phát hiện:** `TC-WMS-E2E-084`, `TC-WMS-E2E-087`
3. **Mô tả:**
   - Khi chuyển `Phương án xử lý` sang `EXCHANGE`, nhánh ternary `form.resolutionType === 'EXCHANGE' ? (<Kho bán...>) : (<Tình trạng hàng thu hồi...>)` ẩn hoàn toàn dropdown chọn `DEFECTIVE` / `EXPIRED`.
   - `handleSubmit` không kiểm tra `(Number(form.qtyBig) || 0) <= 0 && (Number(form.qtySmall) || 0) <= 0`, vẫn gửi POST lên server khi cả 2 ô bằng `0`.
4. **Đề xuất khắc phục:** Luôn hiển thị trường `Tình trạng hàng thu hồi` cho cả 2 phương án và bổ sung guard kiểm tra số lượng > 0 trước khi gọi `createSalesReturn`.

---

### BUG-B4-011 — [MEDIUM] Thiếu nghiệp vụ `SALES_RETURN` trong Nhật ký Giao dịch Kho (UI filter, nhãn & Excel export)
1. **Phân hệ / File nguồn:** [`InventoryTransactions.jsx`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/InventoryTransactions/InventoryTransactions.jsx#L21-L28), [`inventory.repository.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory.repository.ts#L210-L275), [`inventory.service.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory.service.ts#L289-L299)
2. **Test Case phát hiện:** `TC-WMS-E2E-105`
3. **Mô tả:** `SalesReturnService` ghi giao dịch sổ cái với `referenceType: 'SALES_RETURN'`, nhưng dropdown bộ lọc `Nghiệp vụ`, `REFERENCE_LABELS`, Excel `getRefTypeName` và hàm batch-resolve `referenceCode` trong `InventoryRepository` đều thiếu `SALES_RETURN` (chỉ hiển thị thô `SALES_RETURN` và `#id`).
4. **Đề xuất khắc phục:** Bổ sung `SALES_RETURN: 'Đổi trả điểm bán'` ở cả frontend, backend Excel export và batch-resolve `returnCode` từ bảng `salesReturn`.

---

### BUG-B4-012 — [MEDIUM] `AutoReplenishment.jsx` hiển thị sai số SKU trên nút `Tạo PO Nháp (N SKU)` khi đang lọc `skuSearch`
1. **Phân hệ / File nguồn:** [`AutoReplenishment.jsx`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/AutoReplenishment/AutoReplenishment.jsx#L86-L87) & [L127-L132](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/AutoReplenishment/AutoReplenishment.jsx#L127-L132)
2. **Test Case phát hiện:** `TC-WMS-E2E-098`
3. **Mô tả:** Nút hiển thị `Tạo PO Nháp (${selectedIds.length} SKU)` (đếm cả SKU bị lọc ẩn), trong khi khi click `handleCreateDraftPo` chỉ lấy `rows.filter((r) => selectedIds.includes(r.productId)...)`. Ví dụ đang chọn 2 SKU rồi tìm kiếm chỉ còn 1 dòng: nút vẫn ghi `Tạo PO Nháp (2 SKU)` nhưng thực tế chỉ gửi 1 SKU.
4. **Đề xuất khắc phục:** Dùng cùng danh sách `pickedRows` (hoặc `allRows.filter(r => selectedIds.includes(r.productId))`) cho cả nhãn nút lẫn payload gửi đi.

---

### BUG-B4-013 — [LOW] Bất đồng bộ nội dung mô tả subtitle trên trang Điều chỉnh Kho
1. **Phân hệ / File nguồn:** [`InventoryAdjustmentList.jsx`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/InventoryAdjustment/InventoryAdjustmentList.jsx#L190-L192)
2. **Test Case phát hiện:** `TC-WMS-E2E-057`
3. **Mô tả:** Subtitle viết *"Tách 1 phần lô hỏng/hết hạn giữ nguyên số lô gốc **(hoàn tất ngay)**..."*, mâu thuẫn với dropdown (*"Tách / Đổi trạng thái lô **(Cần Admin duyệt)**"*) và backend (`status: WAITING_APPROVAL`).
4. **Đề xuất khắc phục:** Cập nhật subtitle đồng nhất là tất cả phiếu điều chỉnh/tách trạng thái lô đều gửi Admin phê duyệt 2 cấp.

---

### BUG-B4-014 — [LOW] Toàn bộ 7 Modal trong Module Kho WMS thiếu hỗ trợ phím `Escape` để đóng
1. **Phân hệ / File nguồn:** `WarehouseManagement.jsx`, `WarehouseFloorMap.jsx` (2 modal), `InventoryAdjustmentList.jsx`, `StockTransferList.jsx`, `SalesReturnList.jsx`, `InventoryTransactions.jsx`
2. **Test Case phát hiện:** `TC-WMS-E2E-015`, `041`, `072`, `081`, `092`, `108`
3. **Mô tả:** Nhấn phím `Esc` khi modal đang mở không đóng modal (vi phạm chuẩn tiện dụng bàn phím Web).
4. **Đề xuất khắc phục:** Tạo hook dùng chung `useEscapeKey(isOpen, onClose)` hoặc dùng component Modal chuẩn hỗ trợ `Escape` & focus trap.

---

### BUG-B4-015 — [LOW] Stale Modal State (giữ lại dữ liệu nháp cũ) sau khi bấm `Hủy` / `X` trên 4 Modal nhập liệu WMS
1. **Phân hệ / File nguồn:** `WarehouseFloorMap.jsx` (`zoneModalOpen`), `InventoryAdjustmentList.jsx`, `StockTransferList.jsx`, `SalesReturnList.jsx`
2. **Test Case phát hiện:** `TC-WMS-E2E-042`, `073`, `081`, `092`
3. **Mô tả:** Khi người dùng nhập dở thông tin vào modal rồi bấm `Hủy`/`X`, lần mở lại modal tiếp theo vẫn giữ nguyên dữ liệu cũ (mã khu, lý do, ghi chú, số lượng) do chỉ gọi `setModalOpen(false)` mà không reset `form` state.
4. **Đề xuất khắc phục:** Reset state về giá trị mặc định trong hàm `closeModal` hoặc `openCreateModal` (giống cách `WarehouseManagement.jsx` đã làm tốt).
