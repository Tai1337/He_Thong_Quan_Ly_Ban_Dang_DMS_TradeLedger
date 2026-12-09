# BATCH-005 — Bộ Test Case Kiểm Thử Chi Tiết: Module 8 — Kiểm Kê Kho (Stocktake — 2 Vai Trò Kế Toán & Thủ Kho)

- **Ngày lập:** 2026-12-09
- **Phạm vi:** Module 8 — Kiểm kê Kho (`InventoryCountController` — 10 endpoints; 4 màn hình Frontend: `/inventory/counts`, `/inventory/counts/:id`, `/warehouse/stocktake`, `/warehouse/stocktake/:id`)
- **Môi trường:** Staging Frontend (`https://dms-tradeledger-frontend-staging.onrender.com`) & Backend (`https://dms-tradeledger-backend-staging.onrender.com/api`)
- **An toàn dữ liệu Staging 100%:** API chỉ gọi GET + Negative/Validation/RBAC/IDOR (không tạo/duyệt/hủy phiếu thật); toàn bộ luồng tạo, lưu nháp, nhập đếm, upload CSV lý do, gửi duyệt, phê duyệt cân kho, từ chối, hủy phiếu trên E2E dùng `page.route()` mock.
- **Loại trừ Unit Test CI/CD:** Không lặp lại các unit test đơn vị thuần trong [`inventory-count.service.spec.ts`](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/backend/src/modules/inventory/inventory-count.service.spec.ts).

---

## Bước 1: Tóm Tắt Phân Tích Mã Nguồn & Đối Chiếu Staging

- **Dữ liệu thực tế Staging:** Có 1 phiếu thật `KK-202611-9001` (`id=1`, `status=WAITING_APPROVAL`, `distributorId=1`, `isBlindCount=false`), `warehouse-skus?warehouseId=1` trả về 6 SKU; `SALES` và `DRIVER` bị chặn `403` bởi `@RequirePermissions('inventory_counts:view')`.
- **Rủi ro & bất đồng bộ chính phát hiện ở Bước 1:**
  1. **[CRITICAL — IDOR Create]:** `InventoryCountController.createCount` dùng `dto.distributorId || resolveDistributorId(...)` → NPP 2 có thể truyền `distributorId: 1` trong body để tạo phiếu chéo vào kho NPP 1 (khi kiểm thử an toàn bằng `countType: 'BY_SKU'` thiếu `skuIds` hoặc kho không có lô để xác minh mà không ghi DB).
  2. **[HIGH — Blind Count Bypass qua Excel]:** `exportCountExcel` không kiểm tra `isBlindCount` với vai trò `WAREHOUSE_KEEPER`.
  3. **[HIGH — Lỗi toán học Kiểm kê mù trên `WarehouseStocktakeDetail.jsx`]:** `parseQty(null)` trả về `0` khiến khi Thủ kho gõ số đếm thực tế bất kỳ > 0, UI tính `variance = +actualQty`, bôi đỏ chênh lệch và chặn nút gửi duyệt!
  4. **[HIGH — Hardcode `distributorId = 1` ở 10 chỗ gọi API trong `InventoryCountList.jsx` & `InventoryCountDetail.jsx`]:** Làm gãy hoàn toàn cách ly đa NPP và HQ Admin.
  5. **[HIGH — Crash HTTP 500 `BigInt`/Prisma Enum/`Invalid Date`/`page=0` & `rejectCount` thiếu check `WAITING_APPROVAL`].**
  6. **[MEDIUM — UX/Logic]:** Thanh tìm kiếm trên cả 2 trang danh sách không gọi API (`filters.search` thiếu trong `useCallback` deps); tab `Cần xử lý lệch` (`hasVariance=true`) bị backend bỏ qua; nút debug `"Test nhanh"` lộ trên UI; phiếu `REJECTED` bị read-only trên `InventoryCountDetail.jsx`; hình thức `CYCLE` thiếu trong bộ lọc & bị gán nhầm nhãn `"Đột xuất SKU"`; nhập số âm không bị chặn trên `InventoryCountDetail.jsx`; thiếu phím `Esc` trên 2 custom modal & Stale Modal State khi hủy tạo phiếu.

---

## Bước 2: Danh Sách Test Case Chi Tiết (115 Test Cases — 35 API + 80 E2E)

### Phần A — Kiểm thử API (`testing/automation/playwright/tests/batch-005/stocktake/api/` — 35 TCs)

#### A1. Danh sách, Chi tiết, SKU Kho & Xuất Excel (`stocktake-read-export.api.spec.ts` — 18 TCs)

| ID | Tên Test Case | Loại / Lớp | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-ST-API-001 | Từ chối `GET /inventory/counts` khi chưa đăng nhập (401) | Auth | P0 | Không gửi token | HTTP `401 Unauthorized` |
| TC-ST-API-002 | `ADMIN`, `ACCOUNTANT`, `WAREHOUSE_KEEPER` lấy danh sách phiếu kiểm kê hợp lệ kèm `summary` | Happy | P0 | Token 3 vai trò | HTTP `200`, `data` có `countCode`, `status`, `summary.{totalSkus,hasVariance}` |
| TC-ST-API-003 | `SALES` & `DRIVER` bị chặn `403` trên `GET /inventory/counts` và `/warehouse-skus` | RBAC | P0 | Token `NVBH001`, `NVGH001` | HTTP `403 Forbidden` |
| TC-ST-API-004 | Cách ly đa NPP: `ACCOUNTANT` NPP 2 (`kt_kf1292`) gọi `GET /inventory/counts?distributorId=1` không thấy phiếu NPP 1 | Isolation | P0 | Token `kt_kf1292` | HTTP `200`, mọi bản ghi có `distributorId === "2"`, KHÔNG có `KK-202611-9001` |
| TC-ST-API-005 | Cách ly đa NPP: `kt_kf1292` (NPP 2) gọi `GET /inventory/counts/1?distributorId=1` bị từ chối `404` | Isolation | P0 | Token `kt_kf1292` | HTTP `404 Not Found` |
| TC-ST-API-006 | Bộ lọc danh sách theo `status`, `countType`, `warehouseId`, `search`, `fromDate/toDate` | Filter | P1 | Token `KETOAN001` | HTTP `200`, bản ghi trả về khớp chính xác điều kiện lọc |
| TC-ST-API-007 | Bộ lọc `hasVariance=true` trên `GET /inventory/counts` chỉ trả về phiếu có chênh lệch | White-box | P1 | Token `KETOAN001`, `?hasVariance=true` | Nếu có bản ghi trả về thì 100% phải có `summary.hasVariance === true` |
| TC-ST-API-008 | `GET /inventory/counts` với `warehouseId=abc`, `status=INVALID`, `countType=INVALID` trả `400` (không `500`) | Negative | P1 | Token `KETOAN001` | Đều trả HTTP `400` (không crash `500`) |
| TC-ST-API-009 | `GET /inventory/counts` với `fromDate=invalid-date` & phân trang biên `page=0&limit=-5` không crash `500` | BVA | P1 | Token `KETOAN001` | `< 500` (400 hoặc clamp an toàn) |
| TC-ST-API-010 | `GET /inventory/counts/warehouse-skus` hợp lệ (`wh=1`), thiếu `warehouseId` (400), `warehouseId=abc` (400 không 500) | Validation | P1 | Token `KETOAN001` | `wh=1` → `200` (mảng SKU); thiếu → `400`; `abc` → `400` |
| TC-ST-API-011 | `GET /inventory/counts/warehouse-skus` cách ly đa NPP: NPP 2 truyền `warehouseId=1&distributorId=1` trả mảng rỗng `[]` | Isolation | P0 | Token `kt_kf1292` | HTTP `200`, mảng rỗng `[]` (không lộ SKU kho NPP 1) |
| TC-ST-API-012 | `GET /inventory/counts/1` hợp lệ trả đủ `warehouse`, `items`, `blindMasked` | Happy | P0 | Token `KETOAN001` | HTTP `200`, `countCode === 'KK-202611-9001'`, `Array.isArray(items)` |
| TC-ST-API-013 | `GET /inventory/counts/:id` với `id=999999999` (404) và `id=abc` (400 không 500) | BVA | P1 | Token `KETOAN001` | `999999999` → `404`; `abc` → `400` |
| TC-ST-API-014 | `GET /inventory/counts/1/export` tải được file `.xlsx` nhị phân hợp lệ (`PK` header) | Export | P0 | Token `KETOAN001` | HTTP `200`, `spreadsheetml.sheet`, bytes đầu `PK`, size > 2KB |
| TC-ST-API-015 | `GET /inventory/counts/:id/export` — `SALES`/`DRIVER` bị `403`, NPP 2 bị `404`, `id=abc` trả `400` | Security/BVA | P0 | Token `NVBH001`, `kt_kf1292`, `KETOAN001` | `403` / `404` / `400` |
| TC-ST-API-016 | `ADMIN` HQ lấy danh sách với `?distributorId=ALL` không bị lỗi `BigInt("ALL")` | White-box | P1 | Token `ADMIN` | HTTP `200` |
| TC-ST-API-017 | `ADMIN` HQ mở chi tiết phiếu `id=1` (thuộc NPP 1) & khi gửi `?distributorId=2` nhận `404` | Isolation | P1 | Token `ADMIN` | `dist=1` → `200`; `dist=2` → `404` |
| TC-ST-API-018 | Từ chối `GET /inventory/counts/1/export` khi chưa đăng nhập (401) | Auth | P1 | Không gửi token | HTTP `401` |

#### A2. Luồng Tạo, Nhập Đếm, Gửi Duyệt, Duyệt, Từ Chối & Hủy — Negative/RBAC/IDOR (`stocktake-workflow.api.spec.ts` — 17 TCs)

| ID | Tên Test Case | Loại / Lớp | Ưu tiên | Điều kiện / Dữ liệu | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-ST-API-019 | `POST /inventory/counts` — `WAREHOUSE_KEEPER`, `SALES`, `DRIVER` bị chặn `403` (chỉ `ADMIN`/`ACCOUNTANT` có `inventory_counts:create`) | RBAC | P0 | Token `THUKHO001`, `NVBH001`, `NVGH001` | Đều trả HTTP `403 Forbidden` |
| TC-ST-API-020 | `POST /inventory/counts` — Validate thiếu `warehouseId`, `BY_SKU` thiếu `skuIds`, kho không tồn tại `999999999` | Validation | P0 | Token `KETOAN001` | Đều trả `400` (không tạo phiếu) |
| TC-ST-API-021 | `POST /inventory/counts` — `warehouseId="abc"` phải trả `400` (không crash `500` `BigInt`) | Negative | P1 | Token `KETOAN001` | HTTP `400` |
| TC-ST-API-022 | **IDOR Create**: `kt_kf1292` (NPP 2) gửi `POST /inventory/counts` với `distributorId: 1, warehouseId: 1, countType: 'CYCLE', cycleZone: 'NO_EXIST_ZONE'` — kiểm tra server có ép `distributorId=2` thay vì cho `dto.distributorId=1` vượt qua không | Security/IDOR | P0 | Token `kt_kf1292`, body `{ distributorId: 1, warehouseId: 1, countType: 'BY_SKU', skuIds: [999999] }` | So sánh mã lỗi/phạm vi: server phải chặn hoặc từ chối `dto.distributorId !== user.distributorId` (`403`)! |
| TC-ST-API-023 | `PUT /inventory/counts/:id/items` — `SALES` & `DRIVER` bị `403` | RBAC | P0 | Token `NVBH001`, `NVGH001` | HTTP `403 Forbidden` |
| TC-ST-API-024 | `PUT /inventory/counts/1/items` trên phiếu đang `WAITING_APPROVAL` bị chặn `400` (không cho sửa sau khi đã gửi duyệt) | Business | P0 | Token `THUKHO001`, `items: []` | HTTP `400 Bad Request` |
| TC-ST-API-025 | `PUT /inventory/counts/:id/items` với `id=999999999` (404), `id=abc` (400), NPP 2 sửa phiếu NPP 1 (404) | Security/BVA | P1 | Token `KETOAN001`, `kt_kf1292` | `404` / `400` / `404` |
| TC-ST-API-026 | `PATCH /inventory/counts/:id/submit` — `SALES` & `DRIVER` bị `403` | RBAC | P0 | Token `NVBH001`, `NVGH001` | HTTP `403` |
| TC-ST-API-027 | `PATCH /inventory/counts/1/submit` trên phiếu đã `WAITING_APPROVAL` bị chặn `400`; `999999999` → `404`; `abc` → `400` | Business/BVA | P0 | Token `THUKHO001` | `400` / `404` / `400` |
| TC-ST-API-028 | `PATCH /inventory/counts/1/approve` — `ACCOUNTANT`, `WAREHOUSE_KEEPER`, `SALES`, `DRIVER` bị chặn `403` (chỉ `ADMIN`) | RBAC | P0 | Token 4 vai trò non-Admin | Đều trả `403 Forbidden` |
| TC-ST-API-029 | `PATCH /inventory/counts/:id/approve` (ADMIN) — `id=999999999` → `404`, `id=abc` → `400` | BVA | P1 | Token `ADMIN` | `404` / `400` |
| TC-ST-API-030 | `PATCH /inventory/counts/1/reject` — `ACCOUNTANT`, `WAREHOUSE_KEEPER`, `SALES` bị chặn `403` (chỉ `ADMIN`) | RBAC | P0 | Token 3 vai trò | Đều trả `403 Forbidden` |
| TC-ST-API-031 | `PATCH /inventory/counts/:id/reject` (ADMIN) — lý do trống/khoảng trắng → `400`, `id=999999999` → `404`, `id=abc` → `400` | Validation/BVA | P0 | Token `ADMIN` | `400` / `404` / `400` |
| TC-ST-API-032 | `PATCH /inventory/counts/1/cancel` — `WAREHOUSE_KEEPER`, `SALES`, `DRIVER` bị chặn `403` (chỉ `ADMIN`/`ACCOUNTANT`) | RBAC | P0 | Token 3 vai trò | Đều trả `403 Forbidden` |
| TC-ST-API-033 | `PATCH /inventory/counts/:id/cancel` (ACCOUNTANT) — `id=999999999` → `404`, `id=abc` → `400`, NPP 2 hủy phiếu NPP 1 → `404` | Security/BVA | P1 | Token `KETOAN001`, `kt_kf1292` | `404` / `400` / `404` |
| TC-ST-API-034 | `POST /inventory/counts` với `countType: 'CYCLE'` và `cycleZone: 'ZONE_NON_EXIST_QA'` trả `400` (không có lô phù hợp) | White-box | P1 | Token `KETOAN001` | HTTP `400 Bad Request` |
| TC-ST-API-035 | `PUT /inventory/counts/999999999/items` với payload thiếu `items` (`{}`) trả `400/404` (không crash `500`) | Negative | P2 | Token `THUKHO001` | `< 500` |

---

### Phần B — Kiểm thử E2E (`testing/automation/playwright/tests/batch-005/stocktake/e2e/` — 80 TCs)

#### B1. Danh sách Kiểm kê Kế toán/Admin — `/inventory/counts` (`stocktake-list.e2e.spec.ts` — 24 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Kết quả mong đợi |
|---|---|---|---|---|
| TC-ST-E2E-001 | Trạng thái mặc định `/inventory/counts`: Header, 4 KPI cards, 5 tabs, bộ lọc & hiển thị phiếu thật `KK-202611-9001` | Layer 1 — Default | P0 | Đủ 4 KPI, 5 tab, bảng có `KK-202611-9001`, nút `Mở Phiếu Kiểm Kê Mới`, `Xuất Excel` |
| TC-ST-E2E-002 | Chuyển 5 tab lọc (`Tất cả`, `Cần xử lý lệch`, `Chờ cân kho`, `Đã cân kho`, `Đã hủy`) gọi đúng tham số API | Layer 2 — Tabs | P0 | Gửi đúng `status` / `hasVariance=true` |
| TC-ST-E2E-003 | Tab `Cần xử lý lệch` chỉ hiển thị phiếu có chênh lệch (bắt bug backend bỏ qua `hasVariance`!) | Layer 2 — Bug Check | P1 | Không được hiển thị phiếu khớp 100% trong tab `Cần xử lý lệch` |
| TC-ST-E2E-004 | Gõ từ khóa vào ô tìm kiếm phải tự động kích hoạt lọc danh sách phiếu | Layer 2 — Bug Check | P0 | Gọi lại `GET /inventory/counts?search=...` (bắt bug `filters.search` thiếu trong `useCallback` deps!) |
| TC-ST-E2E-005 | Lọc theo dropdown `Kho hàng`, `Trạng thái`, `Hình thức` & kiểm tra có đủ `CYCLE` không | Layer 2 — Filter | P1 | Gửi đúng query; kiểm chứng dropdown thiếu `CYCLE`! |
| TC-ST-E2E-006 | Nút lọc `📅 Tháng này` bật/tắt `fromDate`/`toDate` & nút `Đặt lại` reset sạch mọi filter | Layer 2 — Filter | P1 | Nút đổi nhãn `Đang lọc tháng`, bấm `Đặt lại` xóa sạch mọi bộ lọc |
| TC-ST-E2E-007 | Hiển thị đúng nhãn 3 hình thức (`MONTHLY`, `BY_SKU`, `CYCLE`) & 5 trạng thái với dữ liệu mock | Layer 1 — Display | P1 | Kiểm chứng phiếu `CYCLE` phải hiển thị nhãn Luân phiên (bắt bug bị gán nhầm `Đột xuất SKU`!) |
| TC-ST-E2E-008 | Chọn checkbox từng dòng & chọn tất cả trên `DataTable` | Layer 1 — Control | P2 | Cập nhật trạng thái checked chính xác |
| TC-ST-E2E-009 | Nút `Xuất Excel` (CSV) trên danh sách tải được file khi có dữ liệu & cảnh báo khi rỗng | Layer 2 — Export | P2 | Kích hoạt tải CSV không lỗi; danh sách rỗng hiện thông báo |
| TC-ST-E2E-010 | Phân trang (`pageSize` 10/20/50/100, chuyển trang 1→2 với mock `total: 25`) | Layer 2 — Pagination | P1 | Gọi API đúng `page=2` & `limit=20` |
| TC-ST-E2E-011 | Mở Modal `Mở Phiếu Kiểm Kê Mới` — kiểm tra mặc định (`*`, `MONTHLY` selected, Blind Count unchecked, 3 thẻ hình thức) | Layer 1 — Default | P0 | Đủ 3 radio card (`MONTHLY`, `BY_SKU`, `CYCLE`), checkbox Kiểm kê mù unchecked |
| TC-ST-E2E-012 | Decision Table Tạo phiếu #1: Bỏ trống `Kho hàng` → báo lỗi inline `.create-modal-error` | Layer 2 — Decision | P0 | Không gửi POST, hiển thị lỗi `"Vui lòng chọn kho hàng cần kiểm kê!"` |
| TC-ST-E2E-013 | Decision Table Tạo phiếu #2: Chọn `BY_SKU` nhưng chưa chọn kho → hiện cảnh báo chọn kho trước | Layer 2 — Decision | P1 | Hiện `.sku-picker-warning` |
| TC-ST-E2E-014 | Decision Table Tạo phiếu #3: Chọn `BY_SKU` + kho → nạp bảng 6 SKU, lọc tìm SKU, `Chọn tất cả`/`Bỏ chọn tất cả` | Layer 2 — Control | P0 | Bảng SKU hiển thị đủ 6 dòng, search lọc chuẩn, nút Chọn tất cả cập nhật `Đã chọn: N SKU` |
| TC-ST-E2E-015 | Decision Table Tạo phiếu #4: Chọn `BY_SKU` + kho nhưng chọn `0 SKU` → báo lỗi inline | Layer 2 — Decision | P0 | Hiện `"Vui lòng chọn ít nhất 1 sản phẩm (SKU) để kiểm kê đột xuất!"`, không gọi POST |
| TC-ST-E2E-016 | Decision Table Tạo phiếu #5: Chọn `CYCLE` → hiện input `Mã Khu vực`, tự động viết hoa (`a1` → `A1`) | Layer 2 — Dynamic | P1 | Hiện input `cycleZone`, gõ thường tự chuyển in hoa |
| TC-ST-E2E-017 | Decision Table Tạo phiếu #6: Bật `Kiểm kê mù` (click `<label>`), submit `MONTHLY` (mock POST 201) + Double-Click Guard → chuyển sang `/inventory/counts/:id` | Layer 2–5 — Combined | P0 | Payload có `isBlindCount: true`; nút disabled lúc tạo; điều hướng sang `/inventory/counts/999` |
| TC-ST-E2E-018 | Decision Table Tạo phiếu #7: Submit `BY_SKU` gửi kèm `skuIds` (mock POST 201) & xử lý lỗi backend 400 | Layer 2 — Branch | P1 | Payload chứa đúng `skuIds`; khi 400 hiện `.create-modal-error` |
| TC-ST-E2E-019 | Stale Modal State: Nhập ghi chú + tick Blind Count → bấm `Hủy` → mở lại phải reset sạch | Layer 4 — Stale State | P1 | Kiểm chứng bug giữ state cũ sau khi bấm `Hủy`! |
| TC-ST-E2E-020 | Menu `⋮` → `Hủy phiếu kiểm kê`: ConfirmDialog nhánh `Hủy` (0 API) vs `Hủy phiếu` (mock PATCH 200) | Layer 4 — Confirm | P0 | Hủy: 0 PATCH; Xác nhận: gọi `PATCH /inventory/counts/:id/cancel` |
| TC-ST-E2E-021 | Menu `⋮` ẩn mục `Hủy phiếu kiểm kê` đối với phiếu đã `COMPLETED` hoặc `CANCELLED` | Layer 2 — State | P1 | Không hiển thị nút Hủy trên phiếu hoàn tất/đã hủy |
| TC-ST-E2E-022 | Chống XSS `<script>alert(1)</script>` trong `Ghi chú` & tìm kiếm | Layer 3 — XSS | P1 | Không chạy JS dialog, render text an toàn |
| TC-ST-E2E-023 | Phím `Esc` đóng Modal `Mở Phiếu Kiểm Kê Mới` (Radix Dialog) & `F5` reload giữ ổn định | Layer 4 — Keyboard/F5 | P1 | Nhấn `Esc` đóng được Dialog; `F5` tải lại sạch sẽ |
| TC-ST-E2E-024 | Lỗi HTTP 500 khi tải danh sách không crash màn hình trắng | Layer 6 — Error | P1 | Trang vẫn render khung ERP an toàn |

#### B2. Chi tiết Kiểm kê Kế toán / Admin — `/inventory/counts/:id` (`stocktake-detail.e2e.spec.ts` — 24 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Kết quả mong đợi |
|---|---|---|---|---|
| TC-ST-E2E-025 | Trạng thái `DRAFT` (mock): hiện 3 nút `Lưu số liệu`, `Gửi duyệt`, `Hủy phiếu`, nút `Upload lý do chênh lệch` & kiểm tra KHÔNG còn nút debug `"Test nhanh"` | Layer 1 — Bug Check | P0 | Bắt bug nút debug `"Test nhanh"` còn sót trên UI production! |
| TC-ST-E2E-026 | Nhập `Thực tế đếm` cập nhật realtime `Chênh lệch` (`+Thừa` xanh, `-Thiếu` đỏ, `0 Khớp`), thống kê header & ô lý do inline | Layer 2 — Calculation | P0 | Nhập khớp → `0 (Khớp)`; nhập thừa → `+5 (Thừa)` + hiện ô lý do; nhập thiếu → `-3 (Thiếu)` |
| TC-ST-E2E-027 | Nhập số âm (`-5`) vào ô `Thực tế đếm` phải bị chặn không nhận giá trị âm | Layer 3 — BVA | P1 | Kiểm chứng bug `InventoryCountDetail.jsx` cho nhập `-5` tính ra lệch âm! |
| TC-ST-E2E-028 | Chọn lý do mẫu từ dropdown inline (`PRESET_REASONS`) tự điền vào input lý do | Layer 2 — Control | P1 | Input nhận đúng chuỗi lý do mẫu |
| TC-ST-E2E-029 | Tự động điền khớp tồn hệ thống (Confirm Dialog: nhánh `Hủy` giữ nguyên vs `Điền tự động` điền toàn bộ dòng trống) | Layer 4 — Confirm | P1 | Hủy giữ trống; Đồng ý điền khớp 100% các dòng chưa đếm |
| TC-ST-E2E-030 | Lọc `Chỉ xem dòng chênh lệch` & tìm kiếm theo SKU / tên SP / số lô trong bảng | Layer 2 — Filter | P1 | Lọc chính xác dòng lệch và từ khóa |
| TC-ST-E2E-031 | Modal `Upload lý do chênh lệch` — Áp dụng lý do hàng loạt (chip mẫu & tự gõ) cập nhật toàn bộ dòng lệch | Layer 2 — Modal | P0 | Nút áp dụng bị disable khi rỗng; chọn chip áp dụng cho 100% dòng có chênh lệch |
| TC-ST-E2E-032 | Modal `Upload lý do chênh lệch` — Upload file `.csv` hợp lệ (`SKU,Lý do`) nạp chính xác lý do vào từng dòng | Layer 4 — Upload File | P0 | `setInputFiles` file `.csv` cập nhật đúng lý do theo SKU/Lot |
| TC-ST-E2E-033 | Modal `Upload lý do chênh lệch` & Modal `Từ chối duyệt` — nhấn phím `Esc` phải đóng được modal | Layer 4 — Keyboard/Esc | P1 | Kiểm chứng bug thiếu xử lý phím `Esc` trên 2 custom modal! |
| TC-ST-E2E-034 | Lưu tạm (`Lưu số liệu`, mock `PUT /items`) + Double-Click Guard | Layer 2–4 — Save/Guard | P0 | Gửi đúng payload `items` & `notes`; chỉ gửi 1 PUT khi bấm nhanh |
| TC-ST-E2E-035 | Decision Table Gửi duyệt #1: Còn dòng chưa đếm → chặn gửi & cảnh báo | Layer 2 — Decision | P0 | Không gọi PUT/PATCH submit |
| TC-ST-E2E-036 | Decision Table Gửi duyệt #2: Đã đếm đủ nhưng dòng lệch thiếu lý do (hoặc toàn khoảng trắng) → chặn gửi | Layer 2–3 — Decision | P0 | Không gọi submit |
| TC-ST-E2E-037 | Decision Table Gửi duyệt #3: Đủ số liệu & lý do → Confirm Dialog (`Hủy` 0 API vs `Gửi duyệt` gọi PUT + PATCH submit) | Layer 4 — Confirm | P0 | Hủy: 0 API; Gửi duyệt: gọi lần lượt `PUT /items` rồi `PATCH /submit` + toast |
| TC-ST-E2E-038 | Nút `Hủy phiếu` trên trang chi tiết — Confirm Dialog (`Hủy` vs `Hủy phiếu` mock PATCH cancel) | Layer 4 — Confirm | P1 | Đúng 2 nhánh Cancel/Confirm |
| TC-ST-E2E-039 | Trạng thái `WAITING_APPROVAL` trên Staging thật (`KK-202611-9001`): khóa chỉnh sửa toàn bộ input; `ACCOUNTANT` KHÔNG thấy thanh Phê duyệt Admin | Layer 1–6 — RBAC | P0 | Toàn bộ input bị khóa (readonly); không hiển thị `.approval-action-bar` |
| TC-ST-E2E-040 | Trạng thái `WAITING_APPROVAL` với `ADMIN`: hiện `.approval-action-bar` → `Phê Duyệt & Cân Kho Tự Động` (Confirm Hủy vs Đồng ý mock PATCH approve) | Layer 4 — Approve | P0 | Hủy: 0 API; Đồng ý: gọi `PATCH /approve` + toast sinh mã `ADJ-...` |
| TC-ST-E2E-041 | Trạng thái `WAITING_APPROVAL` với `ADMIN`: `Từ chối duyệt` — bỏ trống/khoảng trắng lý do báo cảnh báo; nhập lý do hợp lệ gọi `PATCH /reject` (mock) | Layer 2–3 — Reject | P0 | Khoảng trắng: toast warning, 0 API; hợp lệ: gọi `PATCH /reject` với lý do đã trim |
| TC-ST-E2E-042 | Trạng thái `COMPLETED` (mock): hiển thị nút `Xuất Biên Bản Excel`, khóa input, gọi đúng `/export` | Layer 2 — Export | P0 | Hiện `.btn-action-excel`, click gọi `/api/inventory/counts/:id/export` |
| TC-ST-E2E-043 | Trạng thái `REJECTED` (mock): hiện banner từ chối & PHẢI cho phép sửa lại số liệu / gửi duyệt lại | Layer 2 — Bug Check | P0 | Kiểm chứng bug `isReadOnly = !isDraft` khóa cứng phiếu `REJECTED` trên `InventoryCountDetail.jsx`! |
| TC-ST-E2E-044 | Nút `In Phiếu` mở cửa sổ in / gọi `printInventoryCount` không lỗi JS | Layer 1 — Control | P2 | Không phát sinh `pageerror` |
| TC-ST-E2E-045 | Lỗi 404 (ID không tồn tại `999999999`) hiển thị trạng thái lỗi & nút `Quay lại danh sách` | Layer 6 — Error | P1 | Hiện `.count-detail-error`, click quay về `/inventory/counts` |
| TC-ST-E2E-046 | Chống XSS trong `Ghi chú` và `Lý do giải trình` | Layer 3 — XSS | P1 | Không chạy JS dialog |
| TC-ST-E2E-047 | Nút `Danh sách kiểm kê` (Back) quay lại `/inventory/counts` & `F5` reload giữ đúng chi tiết phiếu | Layer 4 — Browser | P2 | Điều hướng & reload ổn định |
| TC-ST-E2E-048 | Kiểm tra hardcode `distributorId=1`: `ACCOUNTANT` NPP 2 (`kt_kf1292`) gọi `/inventory/counts/:id` phải gửi `distributorId=2` chứ không phải `1` | Layer 6 — Multi-NPP | P0 | Kiểm chứng bug hardcode `getInventoryCountById(id, 1)`! |

#### B3. Không gian Kiểm kê Thủ kho — `/warehouse/stocktake` & `/warehouse/stocktake/:id` (`warehouse-stocktake.e2e.spec.ts` — 20 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Kết quả mong đợi |
|---|---|---|---|---|
| TC-ST-E2E-049 | `/warehouse/stocktake`: Trạng thái mặc định Thủ kho (`THUKHO001`) — 4 KPI, 5 tabs, KHÔNG có nút tạo phiếu & hiện phiếu `KK-202611-9001` | Layer 1 — Default | P0 | Badge `Thủ kho`, 0 nút `Mở Phiếu Kiểm Kê Mới`, hiện `KK-202611-9001` |
| TC-ST-E2E-050 | `/warehouse/stocktake`: Chuyển 5 tab (`Tất cả`, `Bị từ chối`, `Chờ kiểm đếm`, `Chờ duyệt`, `Đã cân kho`) & deep-link `?status=REJECTED` | Layer 2 — Tabs | P0 | Active tab & query `status` khớp từng tab |
| TC-ST-E2E-051 | `/warehouse/stocktake`: Gõ từ khóa vào ô tìm kiếm phải tự động gọi API tìm kiếm | Layer 2 — Bug Check | P1 | Kiểm chứng bug `filters.search` thiếu trong `useCallback` deps! |
| TC-ST-E2E-052 | `/warehouse/stocktake`: Bộ lọc Kho, Trạng thái, Hình thức, `Tháng này`, `Đặt lại` & `Xuất Excel` CSV | Layer 2 — Filter | P1 | Gọi API đúng tham số, Đặt lại reset sạch |
| TC-ST-E2E-053 | `/warehouse/stocktake`: Nút thao tác đổi nhãn `"Thực hiện kiểm kê"` (`DRAFT`/`REJECTED`) vs `"Xem chi tiết"` (`WAITING`/`COMPLETED`) | Layer 1 — State | P1 | Nhãn nút khớp đúng trạng thái |
| TC-ST-E2E-054 | Luồng tích hợp (Combined E2E): Từ `/warehouse/stocktake` click vào `KK-202611-9001` → sang `/warehouse/stocktake/1` hiển thị banner khóa `Chờ Admin phê duyệt` | Layer 5 — Combined | P0 | Điều hướng chuẩn, hiện `.wh-waiting-alert`, toàn bộ input bị khóa |
| TC-ST-E2E-055 | `/warehouse/stocktake/:id` (`DRAFT` thường — mock): nhập SL thực tế cập nhật realtime tiến độ `X/Y dòng`, chênh lệch `+`/`-`/`0`, chặn số âm `-3` | Layer 2–3 — Input/BVA | P0 | Số âm `-3` bị chặn; số dương tính lệch chuẩn |
| TC-ST-E2E-056 | `/warehouse/stocktake/:id` (`DRAFT` thường): Chọn lý do mẫu preset & `Điền khớp tồn HT` (Confirm Hủy vs Điền tự động) | Layer 4 — Confirm | P1 | Hủy giữ nguyên; Đồng ý điền khớp các dòng trống |
| TC-ST-E2E-057 | `/warehouse/stocktake/:id` (`DRAFT` thường): Lọc `Chỉ hiện dòng có chênh lệch` (click `<label>`) & tìm kiếm theo SKU/lô | Layer 2–4 — Filter | P1 | Checkbox toggle khi click label, lọc đúng dòng |
| TC-ST-E2E-058 | `/warehouse/stocktake/:id` (`DRAFT` thường): `Lưu tạm` (mock PUT) + Double-Click Guard | Layer 4 — Guard | P0 | Nút disable lúc lưu, gửi đúng 1 PUT + toast |
| TC-ST-E2E-059 | `/warehouse/stocktake/:id` (`DRAFT` thường): Decision Table Gửi kết quả — chưa đếm hết (toast lỗi), lệch thiếu lý do (toast lỗi), đủ hợp lệ (Confirm Hủy vs Gửi kết quả gọi PUT + PATCH submit) | Layer 2–4 — Decision | P0 | Chặn đúng 2 nhánh lỗi; nhánh hợp lệ gửi PUT + PATCH submit |
| TC-ST-E2E-060 | `/warehouse/stocktake/:id` (`REJECTED` — mock): hiện banner đỏ `.wh-reject-alert` tách đúng `[Lý do: ...]`, mở khóa sửa lại & đổi nhãn nút thành `"Gửi lại kết quả"` | Layer 2 — Reject Flow | P0 | Trích xuất đúng lý do từ chối mới nhất, cho phép sửa & gửi lại |
| TC-ST-E2E-061 | `/warehouse/stocktake/:id` (`COMPLETED` — mock): hiện `.wh-completed-alert`, khóa input, hiện nút `Xuất Excel` | Layer 1–2 — Completed | P1 | Nút `Xuất Excel` hiển thị & input bị khóa |
| TC-ST-E2E-062 | **Kiểm kê mù (Blind Count — `blindMasked: true`)**: Ẩn cột `Tồn hệ thống` (`Ẩn (Kiểm mù)`), ẩn nút `Điền khớp tồn HT`, hiện badge `Chế độ Kiểm kê mù` | Layer 1 — Blind UI | P0 | Tồn sổ sách bị che hoàn toàn, không có nút `Điền khớp tồn HT` |
| TC-ST-E2E-063 | **Kiểm kê mù (Blind Count) — Lỗi tính chênh lệch**: Khi Thủ kho nhập SL thực tế `50` trên phiếu Kiểm kê mù, KHÔNG được tính giả `variance = +50` (từ `parseQty(null) === 0`) và KHÔNG được chặn gửi duyệt bắt nhập lý do lệch! | Layer 2 — Critical Bug | P0 | Bắt sống bug `WarehouseStocktakeDetail.jsx` line 131 biến `null` thành `0` làm hỏng toàn bộ tính năng Kiểm kê mù! |
| TC-ST-E2E-064 | `/warehouse/stocktake/:id`: Ghi chú của Thủ kho (textarea editable khi DRAFT/REJECTED, readonly `<p>` khi WAITING/COMPLETED) | Layer 1–2 — State | P2 | Chuyển đổi đúng theo trạng thái |
| TC-ST-E2E-065 | `/warehouse/stocktake/:id`: Chống XSS trong lý do & ghi chú | Layer 3 — XSS | P1 | Render text an toàn, 0 JS dialog |
| TC-ST-E2E-066 | `/warehouse/stocktake/:id`: Lỗi 404 hiển thị `.wh-detail-error` & nút `Quay lại` về `/warehouse/stocktake` | Layer 6 — Error | P1 | Điều hướng về `/warehouse/stocktake` |
| TC-ST-E2E-067 | `/warehouse/stocktake` & `/:id`: Xử lý lỗi HTTP 500 & `F5` reload giữ ổn định | Layer 4 & 6 — Error/F5 | P1 | Hiện thông báo lỗi thân thiện, reload sạch |
| TC-ST-E2E-068 | `/warehouse/stocktake`: Nút `Danh sách kiểm kê` (Back) & `In Phiếu` không lỗi runtime | Layer 1 — Control | P2 | `pageErrors.length === 0` |

#### B4. Phân quyền RBAC 5 Vai Trò, Cách ly Đa NPP, Trình duyệt & Responsive (`stocktake-rbac-isolation.e2e.spec.ts` — 12 TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Kết quả mong đợi |
|---|---|---|---|---|
| TC-ST-E2E-069 | `DRIVER` (`NVGH001`) bị chặn trên cả 4 route `/inventory/counts`, `/inventory/counts/1`, `/warehouse/stocktake`, `/warehouse/stocktake/1` | Layer 6 — RBAC | P0 | Không render được màn hình kiểm kê nào |
| TC-ST-E2E-070 | `SALES` (`NVBH001`) bị chặn trên cả 4 route kiểm kê (không có `inventory_counts:view`) | Layer 6 — RBAC | P0 | Không render được màn hình kiểm kê nào |
| TC-ST-E2E-071 | `ACCOUNTANT` (`KETOAN001`) bị chặn trên `/warehouse/stocktake` & `/warehouse/stocktake/1` (chỉ `WAREHOUSE_KEEPER` & `ADMIN`) | Layer 6 — RBAC | P0 | ProtectedRoute chặn truy cập không gian Thủ kho |
| TC-ST-E2E-072 | `WAREHOUSE_KEEPER` (`THUKHO001`) xem được `/inventory/counts` & `/warehouse/stocktake`, KHÔNG được lộ nút `Mở Phiếu Kiểm Kê Mới` (backend 403!) | Layer 6 — RBAC UI | P1 | Kiểm chứng `InventoryCountList.jsx` có ẩn nút tạo phiếu với Thủ kho hay vẫn lộ gây 403! |
| TC-ST-E2E-073 | `ADMIN` truy cập được cả 4 màn hình (cả góc nhìn Quản trị & Thủ kho) | Layer 6 — RBAC | P0 | Cả 4 route render đầy đủ |
| TC-ST-E2E-074 | **Cách ly đa NPP trên UI**: `kt_kf1292` (NPP 2) mở `/inventory/counts` KHÔNG thấy `KK-202611-9001` của NPP 1 & dropdown Kho chỉ liệt kê kho NPP 2 | Layer 6 — Multi-NPP | P0 | Không thấy phiếu NPP 1; kiểm chứng bug `getWarehouses(1)` làm lộ kho `KHO-TEST` của NPP 1! |
| TC-ST-E2E-075 | Luồng tích hợp liên trang (Combined E2E): Từ `/inventory/counts` click mã phiếu `KK-202611-9001` → sang `/inventory/counts/1` → bấm `Danh sách kiểm kê` quay lại | Layer 5 — Combined | P0 | Điều hướng 2 chiều mượt mà, hiển thị đủ thông tin `KK-202611-9001` |
| TC-ST-E2E-076 | Nút `Back` / `Forward` trình duyệt giữa `/inventory/counts` ↔ `/inventory/counts/1` | Layer 4 — Browser | P1 | URL và nội dung khôi phục đúng |
| TC-ST-E2E-077 | Xóa `localStorage` trên `/inventory/counts` rồi reload → chuyển về `/login` | Layer 4 — Session | P0 | Redirect về `/login` |
| TC-ST-E2E-078 | Không có lỗi JS runtime (`pageerror`) trên cả 4 route Kiểm kê | Layer 1 — Quality | P0 | `pageErrors.length === 0` |
| TC-ST-E2E-079 | Responsive Tablet (`768×1024`) trên `/inventory/counts` & `/warehouse/stocktake/1` | Layer 1 — Responsive | P2 | Nút chính & bảng hiển thị, cuộn ngang trong wrapper không vỡ trang |
| TC-ST-E2E-080 | Thao tác bàn phím `Tab` / `Copy-Paste` (`Ctrl+C`/`Ctrl+V`) trong ô nhập số liệu & ghi chú trên `/inventory/counts/:id` | Layer 4 — Keyboard | P2 | Dán đúng nội dung & di chuyển focus tuần tự |

---

## Bước 3 & Bước 4: Đánh Giá Độ Chi Tiết & Độ Bao Phủ (2 Vòng Rà Soát)

### Vòng rà soát 1
- **Điểm đạt:** Phủ toàn bộ 10 endpoints của `InventoryCountController` và cả 4 màn hình thuộc 2 vai trò Kế toán/Admin + Thủ kho; bao phủ đầy đủ Blind Count, Cycle Count, Upload CSV file, Confirm Dialog Cancel/Confirm, Double-Click, 5 vai trò RBAC, và Multi-NPP Isolation.
- **Lỗ hổng phát hiện ở Vòng 1:**
  1. Ở **B1 (`InventoryCountList`)**: Chưa có TC riêng kiểm tra **`handleToggleSku` bằng cách click trực tiếp vào dòng `<tr>` vs click vào checkbox** trong bảng chọn SKU (`BY_SKU` modal — `e.stopPropagation()` trên `<td>` checkbox rất dễ gây double-toggle nếu sai!).
  2. Ở **B2 (`InventoryCountDetail`)**: Chưa có TC kiểm tra **Upload file sai định dạng / file rỗng (`.txt` không có dấu phẩy)** trong Modal Upload lý do chênh lệch (theo checklist Anh Tester mục Upload File!).
- **Kết luận Vòng 1:** **CHƯA ĐẠT** → Bổ sung ngay **2 E2E TCs (`TC-ST-E2E-081` .. `082` → Tổng 82 E2E / 117 TCs)**.

### Bổ sung sau Vòng rà soát 1 (+2 E2E TCs)

| ID | Tên Test Case | Lớp / Loại | Ưu tiên | Kết quả mong đợi |
|---|---|---|---|---|
| TC-ST-E2E-081 | Modal `BY_SKU`: Click trực tiếp vào checkbox vs click vào hàng `<tr>` không bị double-toggle | Layer 1–2 — Control | P1 | Click checkbox 1 lần tăng `Đã chọn` thêm 1; click dòng `<tr>` 1 lần bật/tắt chuẩn |
| TC-ST-E2E-082 | Modal `Upload lý do chênh lệch`: Upload file `.txt` rỗng / sai cấu trúc (không chứa dòng khớp SKU) xử lý an toàn không crash | Layer 4 — Upload BVA | P1 | Thông báo `Cập nhật lý do cho 0 dòng chênh lệch`, không crash runtime |

### Vòng rà soát 2
- **Tổng số lượng:** **117 Test Cases** (`35 API` + `82 E2E`), phủ 100% 4 màn hình + 10 endpoints + 6 lớp Anh Tester + 0 trùng lặp Unit Test CI + 100% an toàn dữ liệu Staging.
- **Kết luận Vòng 2:** **ĐẠT (READY FOR STEP 5 — PLAYWRIGHT AUTOMATION)**.

---

## Bước 5: Kết Quả Tự Động Hóa Playwright Trên Staging

- **Tổng số script tự động hóa:** **117 Test Cases** (`35 API` + `82 E2E`) trong **6 file spec** dưới [playwright.batch-005.config.ts](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/automation/playwright.batch-005.config.ts).
- **Kết quả chạy Staging:** **92 PASS / 25 FAIL / 0 SKIP** (`78.63%`) — gồm **24 FAIL lỗi sản phẩm thật** (`12 API` + `12 E2E`, `0` false positives trên E2E) và `1` lỗi mạng tức thời Render TLS `ECONNRESET` (`TC-ST-API-034`, đã PASS ở 2 lượt chạy trước & đã bọc `retryOnNetworkError`).
- **Tổng hợp lỗi phát hiện:** **13 nhóm lỗi** (`1 CRITICAL`, `5 HIGH`, `6 MEDIUM`, `1 LOW`) chi tiết tại [bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/bugs.md) và [report.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-005/stocktake/report.md).

