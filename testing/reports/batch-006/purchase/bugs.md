# BATCH-006 — Báo Cáo Lỗi Module 6: Mua Hàng (PO) & Nhập Kho (Inbound Receiving)

- **Môi trường:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` & `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Phạm vi kiểm thử:** 16 API endpoints (`PurchaseController`) + 6 màn hình giao diện (`/purchase/purchase-orders`, `/create`, `/:id/edit`, `/:id`, `/:id/receive`, `/purchase/receiving`, `/purchase/receiving/:tripId`) + 2 Modals (`CancelCloseModal`, `PrintPurchaseOrderModal`)
- **Tổng số nhóm lỗi xác minh:** **15 nhóm lỗi** (`2 CRITICAL`, `4 HIGH`, `6 MEDIUM`, `3 LOW`) — đối chiếu trực tiếp giữa mã nguồn & kết quả thực thi 152 Test Cases trên Staging.

---

## BUG-B6-001 — [CRITICAL] Thiếu phân quyền RBAC (`@Roles` / `@RequirePermissions`) trên 14/16 endpoint `PurchaseController`
1. **Mã lỗi:** `BUG-B6-001`
2. **Mức độ nghiêm trọng:** CRITICAL (Broken Access Control / RBAC)
3. **Test Case liên quan:** `TC-PO-API-004`, `TC-PO-API-011`, `TC-PO-API-013`, `TC-PO-API-015`, `TC-PO-API-018`, `TC-PO-API-021`, `TC-PO-API-026`, `TC-PO-API-028`, `TC-PO-API-034`, `TC-PO-API-036`, `TC-PO-API-038`, `TC-PO-API-040`, `TC-PO-API-044`, `TC-PO-API-046` (14 TCs FAIL)
4. **Vị trí mã nguồn:** [purchase.controller.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase.controller.ts#L18-L146)
5. **Mô tả lỗi:** Chỉ có 2 endpoint `approve` & `reject` gắn `@Roles('ADMIN')`. Toàn bộ **14 endpoint còn lại** không gắn `@Roles` hay `@RequirePermissions`. Do `RolesGuard` mặc định cho qua khi không khai báo decorator, mọi tài khoản `SALES` (`NVBH001`) và `DRIVER` (`NVGH001`) đều gọi được trực tiếp API đọc PO, xuất Excel PO, xem chênh lệch, tạo/sửa/gửi/hủy/đóng PO và nhập kho chuyến xe; `WAREHOUSE_KEEPER` gọi được cả API tạo/sửa/gửi/hủy/đóng PO.
6. **Các bước tái hiện:** Đăng nhập `NVBH001` (`SALES`) hoặc `NVGH001` (`DRIVER`), gọi `GET /api/purchase-orders`, `GET /api/purchase-orders/export`, `GET /api/purchase/receiving/trips`, hoặc `POST /api/purchase-orders`.
7. **Kết quả thực tế:** Các endpoint `GET` trả `200 OK` (trả toàn bộ dữ liệu/file Excel); các endpoint `POST`/`PATCH` đi thẳng vào service (`400`/`404`) thay vì chặn `403 Forbidden`.
8. **Kết quả mong đợi:** Trả `403 Forbidden` cho mọi vai trò không có quyền tương ứng (`purchase_orders:view`, `purchase_orders:create`, `purchase_orders:receive`).
9. **Bằng chứng:** 14 API TCs FAIL trực tiếp trên Staging (`Expected: 403, Received: 200/400/404`).
10. **Đề xuất khắc phục:** Gắn `@RequirePermissions('purchase_orders:view' | 'purchase_orders:create' | 'purchase_orders:receive')` cho toàn bộ 14 endpoint trong `PurchaseController`.

---

## BUG-B6-002 — [CRITICAL] Lỗ hổng IDOR xuyên Nhà Phân Phối (Cross-Tenant Data Leak & Mutation) trên 14/16 endpoint `PurchaseController`
1. **Mã lỗi:** `BUG-B6-002`
2. **Mức độ nghiêm trọng:** CRITICAL (Multi-Tenant Isolation / IDOR)
3. **Test Case liên quan:** `TC-PO-API-005`, `TC-PO-API-012`, `TC-PO-API-019`, `TC-PO-API-025`, `TC-PO-API-027`, `TC-PO-API-035`, `TC-PO-API-041`, `TC-PO-API-045`, `TC-PO-API-048`
4. **Vị trí mã nguồn:** [purchase.controller.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase.controller.ts#L25-L146)
5. **Mô tả lỗi:** Controller không hề đọc `@CurrentUser().distributorId` trên 14 endpoint mà tin tuyệt đối `@Query('distributorId')` (mặc định `'ALL'` trên `GET /purchase-orders`, mặc định `1` trên mọi endpoint khác!) và `@Body().distributorId`.
6. **Các bước tái hiện:**
   - Đăng nhập `kt_kf1292` (NPP 2, `distributorId=2`).
   - Gọi `GET /api/purchase-orders` (không cần truyền gì -> mặc định `ALL`) hoặc `GET /api/purchase-orders/3?distributorId=1`, `GET /api/purchase-orders/export?distributorId=1`, `POST /api/purchase-orders` với `distributorId: 1`.
7. **Kết quả thực tế:** NPP 2 đọc được toàn bộ danh sách PO, chi tiết PO id=3, tải file Excel PO của NPP 1 (`200 OK`) và vượt qua bước kiểm tra NPP khi tạo/sửa PO NPP 1!
8. **Kết quả mong đợi:** Với user không phải `ADMIN`, luôn ép `distributorId = user.distributorId` và từ chối `403`/`404` khi truy cập chứng từ NPP khác.
9. **Bằng chứng:** `TC-PO-API-005`, `012`, `019`, `025` FAIL trực tiếp trên Staging (xác nhận trả `200` dữ liệu NPP 1 cho `kt_kf1292`).
10. **Đề xuất khắc phục:** Inject `@CurrentUser() user` ở mọi method trong `PurchaseController`, áp dụng `resolveDistributorId(user, requestedDistId)` thống nhất toàn hệ thống.

---

## BUG-B6-003 — [HIGH] Crash HTTP 500 `BigInt("ALL")` trên `GET /api/purchase-orders/replenishment-suggestions` khi HQ Admin ở chế độ `ALL`
1. **Mã lỗi:** `BUG-B6-003`
2. **Mức độ nghiêm trọng:** HIGH (Core Feature Broken for HQ Admin)
3. **Test Case liên quan:** `TC-PO-API-016`, `TC-PO-E2E-048`
4. **Vị trí mã nguồn:** [purchase-order.repository.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase-order.repository.ts#L222)
5. **Mô tả lỗi:** `const distId = BigInt(distributorId || 1);` — khi `ADMIN` đang chọn phạm vi `"Tất cả NPP (ALL)"` và mở trang `/purchase/purchase-orders/create`, frontend gửi `?distributorId=ALL` làm `BigInt("ALL")` ném `SyntaxError` -> HTTP `500`.
6. **Các bước tái hiện:** Đăng nhập `ADMIN` (`admin@example.com`), mở `/purchase/purchase-orders/create`.
7. **Kết quả thực tế:** API `/api/purchase-orders/replenishment-suggestions?distributorId=ALL&warehouseId=1` trả `HTTP 500`, trang lập PO không nạp được tồn kho gợi ý.
8. **Kết quả mong đợi:** Nếu `distributorId === 'ALL'`, suy ra `distributorId` từ `warehouseId` (hoặc yêu cầu chọn kho/NPP cụ thể trả `400`, không crash `500`).
9. **Bằng chứng:** [b6-e2e-admin-all-replenishment-500-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-admin-all-replenishment-500-bug.png)
10. **Đề xuất khắc phục:** Parse `distributorId` an toàn, chỉ lọc `distributorId` khi là số hợp lệ (`!/^\d+$/` -> dùng `warehouseId` hoặc trả `400`).

---

## BUG-B6-004 — [HIGH] Toàn bộ API Mua hàng & Nhập kho bị Crash HTTP 500 khi nhận tham số sai kiểu `BigInt` / Enum / Date / Pagination
1. **Mã lỗi:** `BUG-B6-004`
2. **Mức độ nghiêm trọng:** HIGH (Stability / Input Validation)
3. **Test Case liên quan:** `TC-PO-API-008`, `TC-PO-API-009`, `TC-PO-API-011`, `TC-PO-API-014`, `TC-PO-API-016`, `TC-PO-API-020`, `TC-PO-API-024`, `TC-PO-API-027`, `TC-PO-API-029`, `TC-PO-API-031`, `TC-PO-API-033`, `TC-PO-API-035`, `TC-PO-API-036`, `TC-PO-API-038`, `TC-PO-API-043`, `TC-PO-API-044`, `TC-PO-API-047` (17 TCs ghi nhận 500)
4. **Vị trí mã nguồn:** [purchase.controller.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase.controller.ts), [purchase-order.repository.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase-order.repository.ts), [purchase-receiving.repository.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase-receiving.repository.ts)
5. **Mô tả lỗi:** Toàn bộ DTO trong `backend/src/modules/purchase/dto/` không có `class-validator`, controller dùng `@Body() body: any` & `@Query() query: any`, không có `ParseBigIntPipe`. Gửi `id=abc`, `warehouseId=abc`, `supplierId=abc`, `status=INVALID_ENUM`, `dateFrom=invalid-date`, `page=0&limit=-5` đều làm Prisma/BigInt ném `500 Internal Server Error`.
6. **Kết quả mong đợi:** Trả `400 Bad Request` sạch sẽ, không crash `500`.
7. **Đề xuất khắc phục:** Bổ sung `class-validator` cho DTOs, validate `BigInt` / `Date` / Enum & clamp `page >= 1`, `limit` trong `[1, 100]`.

---

## BUG-B6-005 — [HIGH] Nhập số lượng thực nhận âm (`-5`) trên `PurchaseOrderReceivePage` & Backend bị âm thầm bỏ qua thay vì báo lỗi
1. **Mã lỗi:** `BUG-B6-005`
2. **Mức độ nghiêm trọng:** HIGH (Data Integrity / Validation)
3. **Test Case liên quan:** `TC-PO-E2E-077` & kiểm tra mã nguồn [purchase-receiving.helper.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase-receiving.helper.ts#L61)
4. **Vị trí mã nguồn:** [PurchaseOrderReceivePage.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderReceive/PurchaseOrderReceivePage.jsx#L176), [purchase-receiving.helper.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase-receiving.helper.ts#L61)
5. **Mô tả lỗi:**
   - Frontend: nút `"Xác nhận Nhập kho & Lưu lô"` trên topbar gọi trực tiếp `onClick={handleSubmit}` (bỏ qua HTML5 `min="0"` của `<form>`), và `validItems = itemsData.filter(i => Number(i.quantityReceiveNow) > 0)` âm thầm lọc bỏ dòng có giá trị âm `-5` rồi gửi POST thành công cho dòng còn lại!
   - Backend: `if (!receiveQty || receiveQty <= 0) continue;` cũng âm thầm bỏ qua số âm trong payload hỗn hợp thay vì trả `400`.
6. **Bằng chứng:** `TC-PO-E2E-077` FAIL (`Expected POST calls: 0, Received: 1`).
7. **Đề xuất khắc phục:** Chặn ngay `Number(qty) < 0` ở cả Frontend và Backend (`BadRequestException`).

---

## BUG-B6-006 — [HIGH] Lộ nút `"Lập Đơn đặt hàng mua"` (và các nút sửa/gửi/hủy PO) trên UI cho vai trò `WAREHOUSE_KEEPER`
1. **Mã lỗi:** `BUG-B6-006`
2. **Mức độ nghiêm trọng:** HIGH (UI RBAC Inconsistency)
3. **Test Case liên quan:** `TC-PO-E2E-096`
4. **Vị trí mã nguồn:** [PurchaseOrderList.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderList/PurchaseOrderList.jsx#L239-L246)
5. **Mô tả lỗi:** `WAREHOUSE_KEEPER` không có quyền `purchase_orders:create` (route `/purchase/purchase-orders/create` bị `ProtectedRoute` chặn), nhưng trên `/purchase/purchase-orders` vẫn hiển thị nút `"Lập Đơn đặt hàng mua"`, nút Sửa, Gửi duyệt, Hủy đơn, Đóng đơn thiếu.
6. **Bằng chứng:** [b6-e2e-thukho-po-create-btn-leak-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-thukho-po-create-btn-leak-bug.png)
7. **Đề xuất khắc phục:** Kiểm tra `hasPermission('purchase_orders:create')` để ẩn các nút tạo/sửa/gửi/hủy/đóng PO với Thủ kho.

---

## BUG-B6-007 — [MEDIUM] Cột `"Hạn dùng *"` trên `PurchaseTripReceivePage` đánh dấu bắt buộc nhưng không chặn khi bỏ trống `expDate`
1. **Mã lỗi:** `BUG-B6-007`
2. **Mức độ nghiêm trọng:** MEDIUM (FEFO / Validation Mismatch)
3. **Test Case liên quan:** `TC-PO-E2E-090`
4. **Vị trí mã nguồn:** [PurchaseTripReceivePage.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseReceiving/PurchaseTripReceivePage.jsx#L177-L188)
5. **Mô tả lỗi:** Tiêu đề bảng ghi `Hạn dùng *`, nhưng `handleSubmit` chỉ kiểm tra `if (r.mfgDate && r.expDate && ...)`. Khi người dùng xóa trống ô Hạn dùng, form vẫn gửi `expDate: null` lên backend — có thể tạo lô hàng không có HSD ảnh hưởng tới thuật toán xuất kho FEFO! Ngoài ra, cả 2 trang nhận hàng chưa chặn client-side khi `mfgDate > today` hoặc `expDate <= today`.
6. **Bằng chứng:** `TC-PO-E2E-090` FAIL (`Expected POST calls: 0, Received: 1`).
7. **Đề xuất khắc phục:** Bổ sung kiểm tra `!r.expDate` và kiểm tra biên ngày hiện tại trên client.

---

## BUG-B6-008 — [MEDIUM] KPI Cards trên `/purchase/receiving` tính từ trang đang lọc -> tụt sai về `0` khi bấm lọc
1. **Mã lỗi:** `BUG-B6-008`
2. **Mức độ nghiêm trọng:** MEDIUM (Incorrect KPI Metrics)
3. **Test Case liên quan:** `TC-PO-E2E-085`
4. **Vị trí mã nguồn:** [PurchaseReceivingList.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseReceiving/PurchaseReceivingList.jsx#L42-L43)
5. **Mô tả lỗi:** `dueCount` và `completedCount` tính bằng `trips.filter(...)` trên dữ liệu trả về của bộ lọc hiện tại (chỉ 1 trang), thay vì lấy `summary` toàn cục từ API. Khi bấm KPI `"Đã hoàn tất nhập kho"`, KPI `"Đã đến ngày nhận (D+3)"` tụt sai từ `1` xuống `0`.
6. **Bằng chứng:** [b6-e2e-receiving-kpi-filtered-drop-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-receiving-kpi-filtered-drop-bug.png)
7. **Đề xuất khắc phục:** Trả về `summary: { totalTrips, dueCount, completedCount }` từ `GET /api/purchase/receiving/trips` tương tự `GET /api/purchase-orders`.

---

## BUG-B6-009 — [MEDIUM] Hardcode tên Nhà Phân Phối trong `PrintPurchaseOrderModal.jsx`
1. **Mã lỗi:** `BUG-B6-009`
2. **Mức độ nghiêm trọng:** MEDIUM (Wrong Printed Legal Document)
3. **Test Case liên quan:** `TC-PO-E2E-020`
4. **Vị trí mã nguồn:** [PrintPurchaseOrderModal.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderList/PrintPurchaseOrderModal.jsx#L118-L144)
5. **Mô tả lỗi:** Chứng từ in PO hardcode cứng `"Đơn vị: Nhà Phân Phối Trọng Điểm Miền Nam"` và `"Nhà phân phối: DMS-NPP TradeLedger"`, bất kể đơn PO thuộc NPP nào (`poData.distributor?.name`).
6. **Bằng chứng:** [b6-e2e-print-modal-hardcoded-npp-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-print-modal-hardcoded-npp-bug.png)
7. **Đề xuất khắc phục:** Hiển thị động `poData.distributor?.name` và `poData.distributor?.code`.

---

## BUG-B6-010 — [MEDIUM] Hiển thị raw English enum (`DRAFT`, `PENDING_APPROVAL`, `REJECTED`) trên UI & file Xuất Excel PO
1. **Mã lỗi:** `BUG-B6-010`
2. **Mức độ nghiêm trọng:** MEDIUM (Localization / Data Export)
3. **Test Case liên quan:** `TC-PO-E2E-043`, `TC-PO-E2E-079`, kiểm tra nguồn [purchase-order.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/purchase/purchase-order.service.ts#L1397-L1412)
4. **Mô tả lỗi:**
   - `PurchaseOrderFormPage.jsx:277` hiển thị raw `"REJECTED"` khi chỉnh sửa PO bị từ chối.
   - `PurchaseOrderReceivePage.jsx:19` thiếu `STATUS_META` cho `DRAFT`, `PENDING_APPROVAL`, `REJECTED` nên banner khóa hiển thị raw `"DRAFT"`.
   - `exportPurchaseOrdersExcel` (`purchase-order.service.ts:1397`) thiếu case `PENDING_APPROVAL` và `REJECTED`, đồng thời gắn sai nhãn `WAITING_RECEIVE` thành `"Đã gửi NCC"`.
5. **Bằng chứng:** `TC-PO-E2E-043`, `TC-PO-E2E-079` FAIL trên Staging; [b6-e2e-po-receive-raw-draft-enum-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-po-receive-raw-draft-enum-bug.png).
6. **Đề xuất khắc phục:** Đồng bộ đủ 7 nhãn trạng thái tiếng Việt dùng chung ở Backend Excel và toàn bộ trang PO Frontend.

---

## BUG-B6-011 — [MEDIUM] Nội dung hướng dẫn D+3 lỗi thời (vẫn ghi quy trình 1 cấp `"Lưu & Gửi NCC"`)
1. **Mã lỗi:** `BUG-B6-011`
2. **Mức độ nghiêm trọng:** MEDIUM (Documentation / UX Confusion)
3. **Test Case liên quan:** `TC-PO-E2E-046`
4. **Vị trí mã nguồn:** [PurchaseOrderFormPage.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderForm/PurchaseOrderFormPage.jsx#L832), [PurchaseOrderDetail.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderDetail/PurchaseOrderDetail.jsx#L788)
5. **Mô tả lỗi:** Vẫn ghi `"Khi bấm Lưu & Gửi NCC, hệ thống sẽ lập ngay một chuyến xe INBOUND"`, trái ngược với nghiệp vụ duyệt 2 cấp mới (chỉ tạo chuyến xe sau khi Admin duyệt `PENDING_APPROVAL -> WAITING_RECEIVE`).
6. **Đề xuất khắc phục:** Cập nhật văn bản đúng quy trình duyệt 2 cấp.

---

## BUG-B6-012 — [MEDIUM] `DmsSectionPanel` bỏ qua props `badge` & `subtitle` từ 2 trang Nhận hàng
1. **Mã lỗi:** `BUG-B6-012`
2. **Mức độ nghiêm trọng:** MEDIUM (Missing Status Badge on UI)
3. **Vị trí mã nguồn:** [DmsSectionPanel.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/components/DmsUi/DmsSectionPanel.jsx#L7-L14), [PurchaseOrderReceivePage.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderReceive/PurchaseOrderReceivePage.jsx#L291-L299), [PurchaseTripReceivePage.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseReceiving/PurchaseTripReceivePage.jsx#L282-L292)
4. **Mô tả lỗi:** Cả 2 trang `PurchaseOrderReceivePage` và `PurchaseTripReceivePage` truyền `subtitle` và `badge={<span className="po-receive-status-badge">...</span>}` vào `DmsSectionPanel`, nhưng component `DmsSectionPanel` không destructure hay render 2 props này -> huy hiệu trạng thái chuyến/đơn hoàn toàn không hiển thị trên đầu trang nhận hàng!
5. **Đề xuất khắc phục:** Hỗ trợ render `badge` (hoặc đặt vào prop `actions`) và `subtitle` trong `DmsSectionPanel.jsx`.

---

## BUG-B6-013 — [LOW] `CancelCloseModal` & `PrintPurchaseOrderModal` không hỗ trợ nhấn phím `Escape` để đóng
1. **Mã lỗi:** `BUG-B6-013`
2. **Mức độ nghiêm trọng:** LOW (Keyboard Accessibility)
3. **Test Case liên quan:** `TC-PO-E2E-017`
4. **Vị trí mã nguồn:** [CancelCloseModal.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderList/CancelCloseModal.jsx), [PrintPurchaseOrderModal.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderList/PrintPurchaseOrderModal.jsx)
5. **Đề xuất khắc phục:** Bổ sung `useEffect` lắng nghe `keydown` với `e.key === 'Escape'` gọi `onClose()`.

---

## BUG-B6-014 — [LOW] Khung Bình luận trên `PurchaseOrderDetail.jsx` hardcode tác giả `"Administrator"` & mất dữ liệu khi F5
1. **Mã lỗi:** `BUG-B6-014`
2. **Mức độ nghiêm trọng:** LOW (UI Bug / Unpersisted Feature)
3. **Test Case liên quan:** `TC-PO-E2E-067`
4. **Vị trí mã nguồn:** [PurchaseOrderDetail.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderDetail/PurchaseOrderDetail.jsx#L141)
5. **Mô tả lỗi:** Khi `ACCOUNTANT` (`KETOAN001`) gửi bình luận, hệ thống hiển thị tên tác giả là `"Administrator"` và chỉ lưu trong local React state (reload trang sẽ biến mất hoàn toàn).
6. **Bằng chứng:** [b6-e2e-detail-comment-hardcoded-admin-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-006/purchase/screenshots/b6-e2e-detail-comment-hardcoded-admin-bug.png)
7. **Đề xuất khắc phục:** Lấy tên người dùng từ phiên đăng nhập thực tế và nối API lưu bình luận (hoặc ẩn khung bình luận nếu chưa hỗ trợ backend).

---

## BUG-B6-015 — [LOW] Trộn ngôn ngữ Anh/Việt trên trang Chi tiết PO (`PurchaseOrderDetail.jsx`)
1. **Mã lỗi:** `BUG-B6-015`
2. **Mức độ nghiêm trọng:** LOW (UI Localization)
3. **Test Case liên quan:** `TC-PO-E2E-068`
4. **Vị trí mã nguồn:** [PurchaseOrderDetail.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Purchase/PurchaseOrderDetail/PurchaseOrderDetail.jsx#L671-L763)
5. **Mô tả lỗi:** Còn nhiều chuỗi tiếng Anh chưa Việt hóa như `"Printing Settings & Additional Info"`, `"Comments"`, `"Type a reply / comment"`, `"created this document"`, `"Liên kết (Connections)"`.
6. **Đề xuất khắc phục:** Việt hóa thống nhất toàn bộ nhãn giao diện.

