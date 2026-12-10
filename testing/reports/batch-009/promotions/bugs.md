# BATCH-009 — Danh Sách Lỗi Phát Hiện (Module 10: Khuyến Mãi & Bù Trừ Thu Hồi KM)

- **Môi trường:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` & `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Ngày kiểm thử:** 10/12/2026
- **Kết quả Playwright:** **88 TCs** (`34 API` + `54 E2E`) — **59 Passed / 29 Failed / 0 Skipped** (29/29 Failed là lỗi sản phẩm thật, 0 False Positive).

---

## Tổng hợp theo mức độ nghiêm trọng

| Mức độ | Số lượng lỗi gốc | Mã lỗi |
|---|---|---|
| **CRITICAL** | 2 | `BUG-B9-001`, `BUG-B9-002` |
| **HIGH** | 4 | `BUG-B9-003`, `BUG-B9-004`, `BUG-B9-005`, `BUG-B9-006` |
| **MEDIUM** | 5 | `BUG-B9-007`, `BUG-B9-008`, `BUG-B9-009`, `BUG-B9-010`, `BUG-B9-011` |
| **LOW** | 1 | `BUG-B9-012` |

---

## Chi tiết từng lỗi

### [CRITICAL] `BUG-B9-001` — Thiếu `@Roles()` / `@RequirePermissions()` trên 9/16 endpoint Khuyến mãi & toàn bộ luồng Thu hồi KM (`PromotionController`)
- **Test Cases chứng minh:** `TC-PRM-API-005`, `009`, `012`, `026`, `029`, `031`, `032`.
- **Vị trí mã nguồn:** `backend/src/modules/promotion/promotion.controller.ts`.
- **Hiện tượng:** Vai trò không được phép (`DRIVER`, `SALES`, `WAREHOUSE_KEEPER`) gọi trực tiếp `GET /promotions`, `GET /promotions/clearance-candidates`, `POST /promotions/evaluate`, `GET /promotions/claims/preview`, `GET /promotions/claims/available-balance`, `GET /promotions/claims`, `POST /promotions/claims` mà không bị chặn `403`.

### [CRITICAL] `BUG-B9-002` — Multi-NPP IDOR trên toàn bộ endpoint Xả kho & Thu hồi Bù trừ KM (`PromotionController`)
- **Test Cases chứng minh:** `TC-PRM-API-010`, `027`, `029`, `031`, `033`.
- **Hiện tượng:** Tài khoản NPP 2 (`kt_kf1292`, `distributorId = 2`) truyền `?distributorId=1` để xem lô tồn cận date/chỉ tiêu thu hồi, đọc quỹ bù trừ PO, xem danh sách hồ sơ và gửi lệnh tạo hồ sơ thu hồi cho NPP 1 mà không bị chặn `403`. Ngoài ra body vẫn cho truyền `user` spoofing thay vì đọc `@CurrentUser()`.

### [HIGH] `BUG-B9-003` — `PromotionCircularPrintModal.jsx` đọc sai tên trường quan hệ Prisma → Công văn A4 in sai `0%` / `0 đ` / `Mua 0 tặng 0`
- **Test Cases chứng minh:** `TC-PRM-E2E-007`, `008` ([ảnh chụp](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-009/promotions/screenshots/b9-e2e-circular-print-zero-percent-bug.png)).
- **Vị trí mã nguồn:** `frontend/src/pages/Promotions/PromotionCircularPrintModal.jsx`.
- **Hiện tượng:** Modal đọc `promo.percentageConfig`, `promo.comboConfig`, `promo.buyNGetMConfig` thay vì tên trường thực tế từ API là `percentageDiscount`, `combo`, `buyNGetM` → mọi công văn chính thức in ra `Giảm 0%`, `giá ưu đãi cố định 0 đ`, `Mua 0 tặng 0`.

### [HIGH] `BUG-B9-004` — Crash HTTP `500` do `BigInt("ALL")` trên `/promotions/clearance-candidates?distributorId=ALL`
- **Test Cases chứng minh:** `TC-PRM-API-008`.

### [HIGH] `BUG-B9-005` — Crash HTTP `500` do không validate `BigInt`/Enum trên 9 nhánh API (`id=abc`, `distributorId=abc`, `status=INVALID_ENUM`)
- **Test Cases chứng minh:** `TC-PRM-API-007`, `023`, `024`, `025`, `028`, `030`, `034`.

### [HIGH] `BUG-B9-006` — Lộ checkbox `"Cho phép lập ngoài ngày 01–10 (Demo)"` cho Kế toán NPP (non-Admin) tự vượt rào quy trình thu hồi KM
- **Test Cases chứng minh:** `TC-PRM-E2E-035` ([ảnh chụp](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-009/promotions/screenshots/b9-e2e-claim-override-demo-exposed-bug.png)).

### [MEDIUM] `BUG-B9-007` — Duyệt hồ sơ Thu hồi tiền KM (`PATCH /claims/:id/approve`) thực thi 1-click ngay lập tức, không có hộp thoại Confirm Dialog
- **Test Cases chứng minh:** `TC-PRM-E2E-044`.

### [MEDIUM] `BUG-B9-008` — RBAC UI Leak trên `PromotionList.jsx`: Vai trò `SALES` (bị chặn `/promotions/claims`) vẫn thấy nút `"Thu hồi KM (Ngày 1-10)"`
- **Test Cases chứng minh:** `TC-PRM-E2E-050` ([ảnh chụp](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-009/promotions/screenshots/b9-e2e-sales-claim-btn-leak-bug.png)).

### [MEDIUM] `BUG-B9-009` — Ô tìm kiếm trên `PromotionList.jsx` không hỗ trợ tìm theo Mã Công văn (`circularCode`)
- **Test Cases chứng minh:** `TC-PRM-E2E-005`.

### [MEDIUM] `BUG-B9-010` — HTML5 `step` mismatch chặn submit mặc định trên `CreatePromotionModal` (`min="0.1" step="0.5"` với giá trị mặc định `10%`) & `AutoGeneratePromotionModal` (`min="10000" step="50000"` với `500000`)
- **Vị trí mã nguồn:** `CreatePromotionModal.jsx:504-509`, `AutoGeneratePromotionModal.jsx:310-315`.
- **Hiện tượng:** Khi mở modal tạo KM mới với giá trị mặc định (`10%` hoặc `500.000 đ`) và bấm submit ngay, trình duyệt chặn form vì vi phạm bước nhảy HTML5 (`0.1 + 0.5k` hoặc `10000 + 50000k`).

### [MEDIUM] `BUG-B9-011` — Thiếu validate & xử lý `400` đồng nhất trên tham số `distributorId`/`status` tại endpoint Claims
- **Test Cases chứng minh:** `TC-PRM-API-025`, `030`.

### [LOW] `BUG-B9-012` — Thiếu sự kiện phím `Escape` đóng modal trên toàn bộ 5 modal Khuyến mãi & Thu hồi KM (`CreatePromotionModal`, `AutoGeneratePromotionModal`, `PromotionCircularPrintModal`, Modal Chi tiết Claim, Modal Từ chối Claim)
- **Test Cases chứng minh:** `TC-PRM-E2E-022`, `026`, `027`, `041`, `046`.
