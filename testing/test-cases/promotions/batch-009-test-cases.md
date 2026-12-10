# BATCH-009 — Thiết Kế Test Cases Module 10: Khuyến Mãi & Bù Trừ Thu Hồi KM (`Promotions & Promotion Claims`)

## Bước 1: Phân Tích Mã Nguồn & Giao Diện Staging (White-Box + Black-Box Audit)

### 1.1. Phạm vi Module (`BATCH-009`)
- **Backend API (`backend/src/modules/promotion/`):**
  - `PromotionController` (`@Controller('promotions')` — 16 endpoints):
    - `GET /promotions` (lọc `distributorId`, `status`, `search`, `promotionType`; tự chạy `checkAndExpirePromotions`).
    - `GET /promotions/:id`: chi tiết CTKM.
    - `POST /promotions` (`@Roles('ADMIN')`): tạo CTKM (`PERCENTAGE | COMBO | BUY_N_GET_M | INVOICE_DISCOUNT`), tùy chọn `sendCircular`.
    - `PATCH /promotions/:id` (`@Roles('ADMIN')`): sửa CTKM / bật tắt `status`.
    - `DELETE /promotions/:id` (`@Roles('ADMIN')`): xóa CTKM.
    - `POST /promotions/:id/send-circular` (`@Roles('ADMIN')`): phát hành công văn KM tới `ACCOUNTANT`/`SALES`.
    - `GET /promotions/clearance-candidates`: top 10 SKU tồn kho khả dụng cao để xả kho.
    - `POST /promotions/auto-generate` (`@Roles('ADMIN')`): sinh nhanh 4 loại (`CLEARANCE_STOCK | BULK_QUANTITY | INVOICE_TOTAL | BUY_N_GET_M`).
    - `POST /promotions/evaluate` & `POST /promotions/evaluate-cart`: tính chiết khấu SKU, Combo, FOC 0đ, Chiết khấu bậc thang & Upsell hints.
    - `GET /promotions/claims/preview`: tổng hợp đơn `PAID` tháng trước chưa thu hồi + kiểm tra khung ngày 01–10.
    - `GET /promotions/claims/available-balance`: số dư tiền & hàng KM đã duyệt sẵn sàng cấn trừ PO.
    - `GET /promotions/claims`: danh sách phiếu thu hồi KM (`distributorId`, `status`, `claimMonth`).
    - `POST /promotions/claims`: lập phiếu thu hồi KM (`PENDING_APPROVAL`).
    - `PATCH /promotions/claims/:id/approve` (`@Roles('ADMIN')`): duyệt phiếu thu hồi.
    - `PATCH /promotions/claims/:id/reject` (`@Roles('ADMIN')`): từ chối phiếu thu hồi (giải phóng đơn `PAID`).
- **Frontend Routes (`frontend/src/App.jsx`):**
  - `/promotions` (`PromotionList`, redirect `/catalog/promotions` -> `/promotions`; yêu cầu `['sales_orders:view', 'promotions:manage']`).
  - `/promotions/claims` (`PromotionClaimList`; `allowedRoles: ['ADMIN', 'ACCOUNTANT']`, `requiredPermission: ['promotions:claim', 'promotions:approve_claim', 'promotions:manage']`).
  - Modals: `CreatePromotionModal` (tạo/sửa 4 loại KM), `AutoGeneratePromotionModal` (sinh nhanh 4 mẫu), `PromotionCircularPrintModal` (in Công văn A4), Modal Chi tiết Hồ sơ Thu hồi & Modal Từ chối Hồ sơ.

### 1.2. Các Lỗ Hổng & Bất Đồng Bộ Phát Hiện Từ White-Box Audit
1. **CRITICAL — Thiếu `@Roles()` / `@RequirePermissions()` trên 9/16 endpoint `PromotionController`:** Toàn bộ các endpoint đọc/đánh giá/xả kho/thu hồi (`GET /promotions`, `GET /promotions/:id`, `GET /clearance-candidates`, `POST /evaluate`, `POST /evaluate-cart`, `GET /claims/preview`, `GET /claims/available-balance`, `GET /claims`, `POST /claims`) KHÔNG có decorator phân quyền → `DRIVER`, `WAREHOUSE_KEEPER`, `SALES` gọi trực tiếp được API thu hồi KM & xem dữ liệu công nợ KM.
2. **CRITICAL — Multi-NPP IDOR & User Spoofing trên toàn bộ Claims & Clearance APIs:**
   - `GET /claims/preview?distributorId=1`, `GET /claims/available-balance?distributorId=1`, `GET /claims?distributorId=1`, `POST /claims` (`body.distributorId: 1`, `body.user`), `GET /clearance-candidates?distributorId=1` bỏ qua `@CurrentUser().distributorId` → `kt_kf1292` (NPP 2) xem/lập được phiếu thu hồi cho NPP 1 và giả mạo `createdById` qua `body.user`!
3. **HIGH — `PromotionCircularPrintModal.jsx` đọc sai tên trường API → Công văn A4 luôn in `0%` / `0 đ` / `Mua 0 tặng 0`:**
   - Lines 21, 31, 41 đọc `promo.percentageConfig`, `promo.itemTargets`, `promo.comboConfig`, `promo.comboItems`, `promo.buyNGetMConfig`, `promo.buyNGetMItems`, trong khi Backend trả `promo.percentageDiscount` (`.products`), `promo.combo` (`.items`), `promo.buyNGetM` (`.items`)!
4. **HIGH — Crash HTTP `500` do `BigInt` / Enum không được validate:**
   - `GET /promotions/clearance-candidates?distributorId=ALL` → `BigInt("ALL")` crash `500` (`promotion.service.ts:249`).
   - `GET /promotions/abc`, `GET /promotions/claims?status=INVALID_ENUM`, `GET /promotions/claims/preview?distributorId=abc`, `PATCH /promotions/claims/abc/approve`, `PATCH /promotions/claims/abc/reject` → crash `500`.
5. **MEDIUM — Lộ nút `"Thu hồi KM (Ngày 1-10)"` cho vai trò `SALES` trên `PromotionList.jsx:165`:** `SALES` không thuộc `allowedRoles: ['ADMIN', 'ACCOUNTANT']` của `/promotions/claims`, nhưng vẫn thấy nút điều hướng dẫn tới trang bị chặn.
6. **MEDIUM — Lỗi nghiệp vụ & UX trên `PromotionClaimList` & `PromotionList`:**
   - `PromotionClaimList.jsx:307-314` hiển thị checkbox `"Cho phép lập ngoài ngày 01–10 (Demo)"` cho cả Kế toán NPP (`ACCOUNTANT`) và backend cho phép `allowOverride: true` mà không giới hạn quyền Admin → vô hiệu hóa quy tắc nghiệp vụ khung ngày 01–10.
   - `PromotionClaimList.jsx:162`: nút `"Duyệt"` thực thi ngay không có hộp thoại xác nhận (`confirm`).
   - `PromotionList.jsx:136-139`: ô tìm kiếm client-side chỉ tìm theo `name` & `description`, bỏ sót `circularCode` dù cột Mã Công văn hiển thị rõ trên bảng.
   - `CreatePromotionModal.jsx:620-635`: vẫn cho phép lưu Combo với `comboPrice >= originalComboValue` (chỉ cảnh báo chữ đỏ, không chặn).
7. **LOW — Thiếu phím `Esc` đóng modal** trên cả 5 modal (`CreatePromotionModal`, `AutoGeneratePromotionModal`, `PromotionCircularPrintModal`, Modal Chi tiết Claim, Modal Từ chối Claim).

---

## Bước 2: Danh Sách Test Cases Chi Tiết (`88 TCs`: `34 API` + `54 E2E`)

### Phần A: Kiểm Thử API (`34 TCs` — 100% An Toàn Dữ Liệu Staging, Không Ghi DB)
- `TC-PRM-API-001`..`002`: Chặn `401` khi chưa đăng nhập trên `/promotions`, `/promotions/claims`, `/claims/preview`, `/claims/available-balance`, `/clearance-candidates`.
- `TC-PRM-API-003`..`005`: `GET /promotions` hợp lệ (ADMIN/ACCOUNTANT/SALES), lọc `status`, `search`, `promotionType`, kiểm tra RBAC `DRIVER` bị chặn `403`.
- `TC-PRM-API-006`..`007`: `GET /promotions/:id` hợp lệ (`200`), `999999999` (`404`), `abc` (`400` không `500`).
- `TC-PRM-API-008`..`010`: `GET /promotions/clearance-candidates` hợp lệ (`200`), `distributorId=ALL` không crash `500` (`BigInt("ALL")`), RBAC `DRIVER`/`SALES` (`403`) & IDOR NPP 2 (`403`).
- `TC-PRM-API-011`..`012`: `POST /promotions/evaluate` & `POST /promotions/evaluate-cart` với `items=[]` (`200`), payload thiếu/âm, RBAC `DRIVER` (`403`).
- `TC-PRM-API-013`..`016`: RBAC `@Roles('ADMIN')` chặn `403` cho `ACCOUNTANT`/`WAREHOUSE_KEEPER`/`SALES`/`DRIVER` trên `POST /promotions`, `PATCH /promotions/:id`, `DELETE /promotions/:id`, `POST /promotions/:id/send-circular`, `POST /promotions/auto-generate`.
- `TC-PRM-API-017`..`021`: Validation & BVA cho ADMIN (payload lỗi an toàn không ghi DB): `POST /promotions` thiếu `name` (`400`), `endDate < startDate` (`400`), `PERCENTAGE` `discountPercent=0/101` hoặc `productIds=[]` (`400`), `COMBO` `<2` SP hoặc `comboPrice<=0` (`400`), `BUY_N_GET_M` `buyQuantity=0` (`400`), `INVOICE_DISCOUNT` thiếu cả `%` và `amount` (`400`).
- `TC-PRM-API-022`..`024`: `POST /promotions/auto-generate` với `autoType="INVALID"` (`400`), `PATCH/DELETE/send-circular` với `999999999` (`404`) và `abc` (`400` không `500`).
- `TC-PRM-API-025`..`027`: `GET /promotions/claims/preview` — hợp lệ (`200` có `windowInfo`, `eligibleOrders`), `distributorId=ALL` (`400`), `distributorId=abc` (`400` không `500`), RBAC `SALES`/`DRIVER` (`403`), CRITICAL IDOR NPP 2 (`403`).
- `TC-PRM-API-028`..`029`: `GET /promotions/claims/available-balance` — hợp lệ (`200`), `ALL` (`200` rỗng), `abc` (`400` không `500`), RBAC `DRIVER`/`SALES` (`403`), CRITICAL IDOR NPP 2 (`403`).
- `TC-PRM-API-030`..`031`: `GET /promotions/claims` — hợp lệ (`200`), `status=INVALID_ENUM` (`400` không `500`), RBAC `DRIVER`/`SALES` (`403`), CRITICAL IDOR NPP 2 (`403`).
- `TC-PRM-API-032`..`034`: `POST /promotions/claims` (RBAC `DRIVER`/`SALES` `403`, IDOR NPP 2 gửi `dist=1` + `claimMonth=2020-01` `403`, kỳ không có đơn PAID trả `400`), `PATCH /claims/:id/approve` & `reject` (`ACCOUNTANT`/`DRIVER` `403`, ADMIN với `999999999` `404`, `reject` thiếu reason `400`, `id=abc` `400` không `500`).

### Phần B: Kiểm Thử E2E (`54 TCs` — 6 Lớp Checklist + Decision Tables + Mock 100% Thao Tác Ghi)
- **`promotion-list-modals.e2e.spec.ts` (`32 TCs`: `TC-PRM-E2E-001`..`032`):**
  - Default State `/promotions` & redirect `/catalog/promotions`, 4 KPI cards, 5 tab cơ chế, dropdown trạng thái (4 trạng thái + ALL), ô tìm kiếm tên/mô tả & kiểm tra tìm kiếm `circularCode` (BUG), chống XSS, lỗi API 500, F5/responsive.
  - Thao tác dòng (Admin): Xem & In Công văn (`PromotionCircularPrintModal` — kiểm tra BUG in `0%` / `0 đ` / `Mua 0 tặng 0`!), Gửi Công văn (`POST /send-circular`), Chỉnh sửa CTKM (Edit mode khóa loại KM), Bật/Tắt trạng thái (`PATCH`, disable khi `EXPIRED`), Xóa CTKM (Confirm Cancel vs Confirm Delete).
  - `CreatePromotionModal` Decision Tables (tạo cả 4 cơ chế `PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT` PERCENT & FIXED, scope `ALL` vs `DISTRIBUTOR`, validate tên rỗng / `endDate < startDate` / thiếu NPP / thiếu SP / Combo trùng SP / `<2` SP, double-click guard, phím `Esc`).
  - `AutoGeneratePromotionModal` (chuyển 4 chế độ `CLEARANCE_STOCK`, `BULK_QUANTITY`, `INVOICE_TOTAL`, `BUY_N_GET_M`, 4 nút `+7/+14/+30/+90 ngày`, chọn SKU tồn cao, submit mock thành công, phím `Esc`).
- **`promotion-claims-rbac.e2e.spec.ts` (`22 TCs`: `TC-PRM-E2E-033`..`054`):**
  - Default State `/promotions/claims`: 3 KPI số dư & chờ duyệt, khung tổng hợp tháng (`input[type="month"]`), nút Làm mới & quay lại `/promotions`.
  - Trạng thái HQ Admin ở chế độ `Tất cả NPP` (chưa chọn 1 NPP cụ thể → hiện cảnh báo info).
  - Preview tháng trong khung ngày 01–10 (`isInWindow=true`) vs ngoài khung (`isInWindow=false`): cảnh báo đơn chưa đóng `unclosedPromoOrders`, bảng `eligibleOrders`, chip `freeItemsSummary`, nút Gửi bị disable khi `eligibleOrdersCount=0` hoặc ngoài khung chưa tick override; kiểm tra BUG cho `ACCOUNTANT` tick `"Cho phép lập ngoài ngày 01–10 (Demo)"`.
  - Submit lập hồ sơ thu hồi (mock POST) + Double-click guard + hiển thị lỗi API 400/500.
  - Bảng lịch sử hồ sơ thu hồi: lọc 5 trạng thái (`PENDING_APPROVAL`, `APPROVED`, `PARTIALLY_APPLIED`, `SETTLED`, `REJECTED`), hiển thị badge, lý do từ chối, tag `Ngoài ngày 1-10`.
  - Modal Chi tiết Hồ sơ Thu hồi: meta NPP/tháng/tiền, bảng hàng KM bù trừ PO, bảng lịch sử cấn trừ PO, bảng đơn PAID, phím `Esc` (BUG).
  - Admin Duyệt hồ sơ (`PATCH /approve`) — kiểm tra BUG thiếu Confirm Dialog trước khi duyệt; Admin Từ chối hồ sơ (Modal Từ chối: validate lý do rỗng/khoảng trắng, nhập lý do hợp lệ gọi `PATCH /reject`, hủy bỏ giữ nguyên, phím `Esc`).
  - Ma trận RBAC 5 vai trò trên `/promotions` & `/promotions/claims`:
    - `ADMIN`: full CRUD `/promotions` + duyệt/từ chối `/promotions/claims`.
    - `ACCOUNTANT`: chỉ xem & in công văn trên `/promotions` (ẩn nút Tạo/Tự động sinh/Sửa/Xóa/Gửi công văn); truy cập được `/promotions/claims` lập phiếu nhưng ẩn nút Duyệt/Từ chối.
    - `SALES`: truy cập được `/promotions` nhưng bị chặn `/promotions/claims`; kiểm tra BUG nút `"Thu hồi KM (Ngày 1-10)"` vẫn lộ cho `SALES`!
    - `WAREHOUSE_KEEPER` & `DRIVER`: bị chặn cả `/promotions` lẫn `/promotions/claims`.
    - Chưa đăng nhập redirect `/login`, Multi-NPP isolation (`kt_kf1292` NPP 2 gửi `distributorId=2`).

---

## Bước 3 & Bước 4: Tự Đánh Giá Độ Bao Phủ (2 Vòng Rà Soát)
- **Vòng 1:** Đã phủ 16/16 API endpoints `PromotionController` và toàn bộ 2 trang + 5 modal Frontend. Bổ sung thêm ca kiểm tra đặc thù: lỗi `PromotionCircularPrintModal` đọc sai tên trường (`0%` / `0 đ`), lỗ hổng `allowOverride` cho Accountant, và duyệt claim 1-click không có confirm.
- **Vòng 2:** 100% API an toàn không ghi DB Staging; 100% thao tác ghi E2E dùng `page.route()` mock; tách độc lập từng TC theo Decision Table.
- **Trạng thái sẵn sàng:** **ĐẠT** → Sẵn sàng tạo automation Playwright Bước 5.
