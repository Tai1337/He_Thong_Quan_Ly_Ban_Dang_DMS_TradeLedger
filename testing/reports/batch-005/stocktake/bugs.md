# BATCH-005 — Báo Cáo Lỗi Module 8: Kiểm Kê Kho (Stocktake)

- **Môi trường:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` & `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Phạm vi kiểm thử:** 10 API endpoints (`InventoryCountController`) + 4 màn hình giao diện (`/inventory/counts`, `/inventory/counts/:id`, `/warehouse/stocktake`, `/warehouse/stocktake/:id`)
- **Tổng số nhóm lỗi xác minh:** **13 nhóm lỗi** (`1 CRITICAL`, `5 HIGH`, `6 MEDIUM`, `1 LOW`) — đối chiếu trực tiếp giữa mã nguồn & kết quả thực thi 117 Test Cases trên Staging.

---

## BUG-B5-001 — [CRITICAL] Lỗ hổng IDOR tạo phiếu kiểm kê xuyên NPP (`POST /api/inventory/counts`)
1. **Mã lỗi:** `BUG-B5-001`
2. **Mức độ nghiêm trọng:** CRITICAL (Security / Multi-Tenant Isolation)
3. **Test Case liên quan:** `TC-ST-API-022`
4. **Vị trí mã nguồn:** [inventory-count.controller.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory-count.controller.ts#L67)
5. **Mô tả lỗi:** Trong `createCount()`, controller lấy `const distributorId = dto.distributorId || this.resolveDistributorId(user, distributorIdQuery);` — ưu tiên `dto.distributorId` từ JSON body trước `user.distributorId`.
6. **Các bước tái hiện:**
   - Đăng nhập bằng tài khoản `ACCOUNTANT` thuộc NPP 2 (`kt_kf1292`, `distributorId=2`).
   - Gửi `POST /api/inventory/counts` với body `{ "distributorId": 1, "warehouseId": 1, "countType": "BY_SKU", "skuIds": [999999] }`.
7. **Kết quả thực tế:** Backend chấp nhận `distributorId=1` từ body và truy vấn thẳng vào kho số `1` của NPP 1 (chỉ trả `400` vì `skuIds=[999999]` rỗng, không chặn `403`). Nếu truyền `countType: "MONTHLY"`, NPP 2 tạo được phiếu kiểm kê thật trong kho NPP 1.
8. **Kết quả mong đợi:** Với user không phải `ADMIN`, luôn ép `distributorId = user.distributorId` (hoặc trả `403 Forbidden` khi body gửi khác NPP của user).
9. **Bằng chứng:** `TC-ST-API-022` FAIL trên Staging (`Expected: 403, Received: 400`).
10. **Đề xuất khắc phục:** Chỉ dùng `this.resolveDistributorId(user, dto.distributorId ?? distributorIdQuery)` và bỏ qua mọi giá trị body/query khi `user.roleCode !== 'ADMIN'`.

---

## BUG-B5-002 — [HIGH] Hàng loạt API Kiểm kê Kho bị Crash HTTP 500 khi nhận tham số sai kiểu `BigInt` / Enum / Date / Pagination
1. **Mã lỗi:** `BUG-B5-002`
2. **Mức độ nghiêm trọng:** HIGH (Stability / Error Handling)
3. **Test Case liên quan:** `TC-ST-API-008`, `TC-ST-API-009`, `TC-ST-API-010`, `TC-ST-API-013`, `TC-ST-API-015`, `TC-ST-API-021`, `TC-ST-API-025`, `TC-ST-API-027`, `TC-ST-API-029`, `TC-ST-API-031`, `TC-ST-API-033` (11 TCs FAIL)
4. **Vị trí mã nguồn:** [inventory-count.repository.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory-count.repository.ts), [inventory-count.controller.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory-count.controller.ts)
5. **Mô tả lỗi:** Controller và Repository chuyển đổi trực tiếp `BigInt(id)` / `BigInt(warehouseId)`, truyền thẳng `status` / `countType` vào Prisma enum, `new Date(fromDate)` và `(page - 1) * limit` mà không validate DTO/Pipe.
6. **Các bước tái hiện:** Gửi `id=abc`, `warehouseId=abc`, `status=INVALID`, `countType=INVALID`, `fromDate=invalid-date`, `page=0&limit=-5` trên 10 endpoints `/api/inventory/counts/*`.
7. **Kết quả thực tế:** Trả HTTP `500 Internal Server Error` trên toàn bộ 11 test cases kiểm thử biên/lỗi kiểu dữ liệu.
8. **Kết quả mong đợi:** Trả HTTP `400 Bad Request` với thông báo lỗi rõ ràng, không crash `500`.
9. **Bằng chứng:** 11 API TCs xác nhận trực tiếp HTTP `500` trên Staging.
10. **Đề xuất khắc phục:** Áp dụng `ParseBigIntPipe` / `class-validator` DTO và clamp `page >= 1`, `1 <= limit <= 100`.

---

## BUG-B5-003 — [HIGH] Kiểm kê mù (Blind Count) tính sai chênh lệch giả trên giao diện Thủ kho và chặn gửi duyệt
1. **Mã lỗi:** `BUG-B5-003`
2. **Mức độ nghiêm trọng:** HIGH (Core Business Logic)
3. **Test Case liên quan:** `TC-ST-E2E-063`
4. **Vị trí mã nguồn:** [WarehouseStocktakeDetail.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Warehouse/Stocktake/WarehouseStocktakeDetail.jsx#L131-L135)
5. **Mô tả lỗi:** Khi `blindMasked === true`, backend ẩn `systemQuantity: null`. Tuy nhiên frontend vẫn tính `variance = actualQty - parseQty(item.systemQuantity)` trong khi `parseQty(null)` trả về `0`.
6. **Các bước tái hiện:**
   - Mở phiếu kiểm kê mù ở trạng thái `DRAFT` bằng vai trò `WAREHOUSE_KEEPER` trên `/warehouse/stocktake/:id`.
   - Nhập số lượng thực tế bất kỳ `> 0` (ví dụ `50`).
7. **Kết quả thực tế:** UI tự tính giả `variance = +50` (`.wh-var-plus`), tô đỏ dòng hàng và chặn Thủ kho gửi duyệt vì đòi hỏi nhập lý do chênh lệch cho mọi dòng!
8. **Kết quả mong đợi:** Khi `blindMasked === true` hoặc `item.systemQuantity === null`, không tính `variance`, không tô màu lệch và không bắt nhập lý do chênh lệch.
9. **Bằng chứng:** [b5-e2e-wh-blind-count-variance-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/screenshots/b5-e2e-wh-blind-count-variance-bug.png)
10. **Đề xuất khắc phục:** Guard `const variance = isBlindMasked || item.systemQuantity == null ? null : actual - parseQty(item.systemQuantity);`.

---

## BUG-B5-004 — [HIGH] Hardcode `distributorId = 1` tại 10 lời gọi API trên `InventoryCountList.jsx` & `InventoryCountDetail.jsx`
1. **Mã lỗi:** `BUG-B5-004`
2. **Mức độ nghiêm trọng:** HIGH (Multi-NPP Broken)
3. **Test Case liên quan:** `TC-ST-E2E-048` (và kiểm tra white-box `InventoryCountList.jsx`)
4. **Vị trí mã nguồn:** [InventoryCountList.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/InventoryCount/InventoryCountList.jsx), [InventoryCountDetail.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/InventoryCount/InventoryCountDetail.jsx)
5. **Mô tả lỗi:** Hardcode tham số `1` trong `getWarehouses(1)`, `getWarehouseSkus(wh, 1)`, `createInventoryCount(payload, 1)`, `cancelInventoryCount(id, 1)`, `getInventoryCountById(id, 1)`, `updateInventoryCountItems(id, payload, 1)`, `submitInventoryCount(id, 1)`, `approveInventoryCount(id, { userId: 1 }, 1)`, `exportInventoryCountExcel(id, 1)`.
6. **Các bước tái hiện:** Đăng nhập bằng `kt_kf1292` (NPP 2, `distributorId=2`), mở `/inventory/counts/1`.
7. **Kết quả thực tế:** Request gửi đi vẫn chứa `?distributorId=1` thay vì `distributorId=2`; đồng thời HQ Admin không thể xem/thao tác phiếu của NPP khác NPP 1.
8. **Kết quả mong đợi:** Sử dụng `getActiveDistributorId()` cho mọi lời gọi API thay vì hardcode `1`.
9. **Bằng chứng:** `TC-ST-E2E-048` FAIL (`Received: "...?distributorId=1"`); [b5-e2e-npp2-counts-hardcoded-wh-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/screenshots/b5-e2e-npp2-counts-hardcoded-wh-bug.png)
10. **Đề xuất khắc phục:** Thay toàn bộ số `1` hardcoded bằng `getActiveDistributorId()` và lấy `userId` từ phiên đăng nhập thực tế (để backend lấy từ `@CurrentUser()`).

---

## BUG-B5-005 — [HIGH] Lỗ hổng lộ `systemQuantity` khi Xuất Excel phiếu Kiểm kê mù (`GET /api/inventory/counts/:id/export`)
1. **Mã lỗi:** `BUG-B5-005`
2. **Mức độ nghiêm trọng:** HIGH (Business Rule Bypass — White-box Verified)
3. **Test Case liên quan:** `TC-ST-API-014`, phân tích nguồn [inventory-count.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory-count.service.ts#L266)
4. **Mô tả lỗi:** `exportCountExcel` không kiểm tra `isBlindCount` & vai trò `WAREHOUSE_KEEPER` khi phiếu chưa `COMPLETED`, nên Thủ kho có thể gọi `/export` để xem toàn bộ cột `Tồn hệ thống (systemQuantity)` của phiếu kiểm kê mù.
5. **Kết quả mong đợi:** Chặn xuất Excel (hoặc ẩn cột `Tồn hệ thống` & `Chênh lệch`) đối với `WAREHOUSE_KEEPER` khi `isBlindCount === true && status !== 'COMPLETED'`.
6. **Đề xuất khắc phục:** Truyền `userRole` vào `exportCountExcel` và ẩn/mask cột tồn hệ thống tương tự `getCountDetail`.

---

## BUG-B5-006 — [HIGH] `rejectCount` & `approveAndReconcileCount` thiếu chặt chẽ Guard trạng thái và cho phép giả mạo `userId`
1. **Mã lỗi:** `BUG-B5-006`
2. **Mức độ nghiêm trọng:** HIGH (State Machine Integrity — White-box Verified)
3. **Vị trí mã nguồn:** [inventory-count.service.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory-count.service.ts#L160-L249)
4. **Mô tả lỗi:** `rejectCount` không kiểm tra `count.status === 'WAITING_APPROVAL'` (có thể từ chối phiếu `COMPLETED`/`CANCELLED`/`DRAFT`); `approveAndReconcileCount` cho phép duyệt cả phiếu `DRAFT` và đọc `userId` từ body thay vì ép `user.id` từ JWT.
5. **Đề xuất khắc phục:** Bắt buộc `if (count.status !== 'WAITING_APPROVAL') throw new BadRequestException(...)` ở cả `approve` và `reject`, luôn lấy `approverId` từ `@CurrentUser().id`.

---

## BUG-B5-007 — [MEDIUM] Ô tìm kiếm trên cả 2 trang danh sách (`/inventory/counts` & `/warehouse/stocktake`) không hoạt động
1. **Mã lỗi:** `BUG-B5-007`
2. **Mức độ nghiêm trọng:** MEDIUM (Broken Feature)
3. **Test Case liên quan:** `TC-ST-E2E-004`, `TC-ST-E2E-051`
4. **Vị trí mã nguồn:** [InventoryCountList.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/InventoryCount/InventoryCountList.jsx#L159-L168), [WarehouseStocktakeList.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Warehouse/Stocktake/WarehouseStocktakeList.jsx#L101-L111)
5. **Mô tả lỗi:** `filters.search` bị thiếu trong dependency array của `useCallback(fetchCounts)` trên cả 2 trang — khi người dùng gõ từ khóa vào ô tìm kiếm, hàm fetch không bao giờ được gọi lại. Ngoài ra, backend chỉ tìm theo `countCode`, không tìm theo tên SKU/người tạo như placeholder mô tả.
6. **Bằng chứng:** `TC-ST-E2E-004` và `TC-ST-E2E-051` FAIL trên Staging (0 request chứa `search=`).
7. **Đề xuất khắc phục:** Bổ sung `filters.search` (kèm debounce 300ms) vào dependency của `fetchCounts`.

---

## BUG-B5-008 — [MEDIUM] Hình thức kiểm kê `CYCLE` (Luân phiên theo Khu) thiếu trong bộ lọc và bị gắn sai nhãn `"Đột xuất SKU"`
1. **Mã lỗi:** `BUG-B5-008`
2. **Mức độ nghiêm trọng:** MEDIUM (Data Display / Filter Mismatch)
3. **Test Case liên quan:** `TC-ST-E2E-005`, `TC-ST-E2E-007`
4. **Vị trí mã nguồn:** `InventoryCountList.jsx`, `InventoryCountDetail.jsx`, `WarehouseStocktakeList.jsx`, `WarehouseStocktakeDetail.jsx`, `inventory-count.service.ts:288`
5. **Mô tả lỗi:** Modal Tạo cho phép chọn 3 hình thức (`MONTHLY`, `BY_SKU`, `CYCLE`), nhưng dropdown bộ lọc chỉ có `["", "MONTHLY", "BY_SKU"]` (thiếu `CYCLE`), và biểu thức ternary `countType === 'MONTHLY' ? 'Định kỳ tháng' : 'Đột xuất SKU'` hiển thị sai mọi phiếu `CYCLE` thành `"Đột xuất SKU"`.
6. **Bằng chứng:** `TC-ST-E2E-005` & `TC-ST-E2E-007` FAIL trên Staging.
7. **Đề xuất khắc phục:** Dùng object mapping đủ 3 giá trị (`MONTHLY`, `BY_SKU`, `CYCLE`) và thêm option `CYCLE` vào bộ lọc.

---

## BUG-B5-009 — [MEDIUM] Phiếu kiểm kê trạng thái `REJECTED` bị khóa Read-Only trên `InventoryCountDetail.jsx`
1. **Mã lỗi:** `BUG-B5-009`
2. **Mức độ nghiêm trọng:** MEDIUM (Workflow Blocked)
3. **Test Case liên quan:** `TC-ST-E2E-043`
4. **Vị trí mã nguồn:** [InventoryCountDetail.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/InventoryCount/InventoryCountDetail.jsx#L398)
5. **Mô tả lỗi:** Đặt `const isReadOnly = !isDraft;` khiến phiếu bị từ chối (`REJECTED`) không thể sửa số liệu hay gửi duyệt lại trên màn hình Kế toán, trái ngược với Backend (`status === 'DRAFT' || status === 'REJECTED'`) và màn hình Thủ kho.
6. **Bằng chứng:** `TC-ST-E2E-043` FAIL (`.input-actual-qty` không tồn tại).
7. **Đề xuất khắc phục:** Đổi thành `const isEditable = count.status === 'DRAFT' || count.status === 'REJECTED'; const isReadOnly = !isEditable;`.

---

## BUG-B5-010 — [MEDIUM] Còn sót nút debug `"Test nhanh"` trên giao diện Production `InventoryCountDetail.jsx`
1. **Mã lỗi:** `BUG-B5-010`
2. **Mức độ nghiêm trọng:** MEDIUM (Production Hygiene)
3. **Test Case liên quan:** `TC-ST-E2E-025`
4. **Vị trí mã nguồn:** [InventoryCountDetail.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/InventoryCount/InventoryCountDetail.jsx#L643)
5. **Mô tả lỗi:** Nút `"Test nhanh"` (điền giả dữ liệu chênh lệch) vẫn hiển thị công khai trên giao diện Production ở phiếu `DRAFT`.
6. **Bằng chứng:** [b5-e2e-detail-draft-debug-btn-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/screenshots/b5-e2e-detail-draft-debug-btn-bug.png)
7. **Đề xuất khắc phục:** Xóa hoàn toàn nút `"Test nhanh"` khỏi mã nguồn production.

---

## BUG-B5-011 — [MEDIUM] Cho phép nhập số lượng thực tế âm (`-5`) trên `InventoryCountDetail.jsx`
1. **Mã lỗi:** `BUG-B5-011`
2. **Mức độ nghiêm trọng:** MEDIUM (Input Validation)
3. **Test Case liên quan:** `TC-ST-E2E-027`
4. **Vị trí mã nguồn:** [InventoryCountDetail.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/pages/Inventory/InventoryCount/InventoryCountDetail.jsx)
5. **Mô tả lỗi:** `onChange` lưu thẳng `e.target.value` mà không chặn số âm (khác với `WarehouseStocktakeDetail.jsx` có kiểm tra `< 0`), và backend `updateCountItems` cũng không chặn `actualQuantity < 0`.
6. **Bằng chứng:** `TC-ST-E2E-027` FAIL (input nhận và giữ nguyên giá trị `"-5"`).
7. **Đề xuất khắc phục:** Chặn giá trị `< 0` ở cả UI và Backend (`BadRequestException`).

---

## BUG-B5-012 — [MEDIUM] Lộ nút `"Mở Phiếu Kiểm Kê Mới"` với `WAREHOUSE_KEEPER` & bộ lọc `hasVariance=true` chưa lọc ở Backend
1. **Mã lỗi:** `BUG-B5-012`
2. **Mức độ nghiêm trọng:** MEDIUM (UI RBAC Consistency / Filter)
3. **Test Case liên quan:** `TC-ST-E2E-072`, white-box `inventory-count.repository.ts`
4. **Mô tả lỗi:** `WAREHOUSE_KEEPER` không có quyền `inventory_counts:create` (`POST /inventory/counts` trả `403`), nhưng khi vào `/inventory/counts` vẫn nhìn thấy nút `"Mở Phiếu Kiểm Kê Mới"`. Đồng thời, tab `"Cần xử lý lệch"` gửi `hasVariance=true` nhưng `InventoryCountRepository.findCountsByDistributor` không đọc tham số `hasVariance`.
5. **Bằng chứng:** [b5-e2e-thukho-counts-create-btn-bug.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/screenshots/b5-e2e-thukho-counts-create-btn-bug.png)
6. **Đề xuất khắc phục:** Ẩn nút tạo theo quyền `inventory_counts:create`; bổ sung lọc `hasVariance` ở Backend repository.

---

## BUG-B5-013 — [LOW] Stale Modal State trên Modal Tạo Phiếu Mới & thiếu phím `Esc` đóng Modal Upload Lý Do
1. **Mã lỗi:** `BUG-B5-013`
2. **Mức độ nghiêm trọng:** LOW (UX / Keyboard Accessibility)
3. **Test Case liên quan:** `TC-ST-E2E-019`, `TC-ST-E2E-033`
4. **Mô tả lỗi:**
   - Khi nhập ghi chú vào Modal `"Mở Phiếu Kiểm Kê Mới"`, bấm `"Hủy"`, rồi mở lại modal -> nội dung ghi chú cũ vẫn còn lưu lại (Stale Modal State).
   - Modal `"Upload lý do chênh lệch"` (`.upload-reason-modal`) và Modal Từ chối trên `InventoryCountDetail.jsx` không hỗ trợ nhấn phím `Escape` để đóng.
5. **Bằng chứng:** `TC-ST-E2E-019` & `TC-ST-E2E-033` FAIL trên Staging.
6. **Đề xuất khắc phục:** Reset state form khi mở/đóng Modal Tạo; bổ sung listener `Escape` cho các custom modal trên `InventoryCountDetail.jsx`.

