# BATCH-012 — Danh Sách Lỗi Phát Hiện (Module 13: Web Bán Hàng B2B & Thanh Toán Trực Tuyến)

- **Môi trường:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` & `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Ngày kiểm thử:** 10/12/2026
- **Kết quả Playwright:** **76 TCs** (`28 API` + `48 E2E`) — **69 Passed / 7 Failed / 0 Skipped** (7/7 Failed là lỗi sản phẩm thật, 0 False Positive; kèm **1 lỗi trạng thái validation frontend** phát hiện qua tổ hợp chuyển đổi luồng ở `TC-SHOP-E2E-024 -> 025`).

---

## Tổng hợp theo mức độ nghiêm trọng

| Mức độ | Số lượng lỗi | Mã lỗi |
|---|---:|---|
| **HIGH (Security & Backend Validation)** | 3 | `BUG-B12-001`, `BUG-B12-002`, `BUG-B12-003` |
| **MEDIUM (Frontend State Validation)** | 1 | `BUG-B12-005` |
| **LOW (UX / Accessibility)** | 1 | `BUG-B12-004` |
| **SECURITY / DESIGN NOTES** | 2 | Thiếu rate-limit `check-availability`; Sandbox webhook panel |

---

## Chi tiết từng lỗi

### [HIGH / SECURITY] `BUG-B12-001` — Endpoint `@Public() GET /shop/orders/:orderCode` rò rỉ PII khách hàng không cần xác thực
- **Test Case chứng minh:** `TC-SHOP-API-022`.
- **Vị trí mã nguồn:** `backend/src/modules/shop/shop.controller.ts:178-182`, `backend/src/modules/shop/shop-order.service.ts`.
- **Hiện tượng:** Khách vãng lai chưa đăng nhập gọi `GET /api/shop/orders/SO-202611-3002` (chỉ đoán mã đơn hàng theo mẫu `SO-YYYYMM-xxxx`) nhận về HTTP `200 OK` kèm đầy đủ thông tin cá nhân nhạy cảm (PII) gồm họ tên người nhận, số điện thoại và địa chỉ giao hàng chi tiết, không yêu cầu Customer JWT hay đối chiếu 4 số cuối SĐT.
- **Khuyến nghị:** Che mờ PII (mask SĐT & địa chỉ chỉ giữ Quận/Tỉnh) đối với request ẩn danh, hoặc yêu cầu xác thực SĐT/Token chủ đơn trước khi trả chi tiết đơn hàng.

### [HIGH / SECURITY] `BUG-B12-002` — Endpoint `@Public() POST /media/registration-signature` và `registration-upload` cấp quyền upload Cloudinary không xác thực / không rate-limit / không CAPTCHA
- **Test Case chứng minh:** `TC-SHOP-API-028`.
- **Vị trí mã nguồn:** `backend/src/modules/media/media.controller.ts:19-26, 46-60`.
- **Hiện tượng:** Bất kỳ client ẩn danh nào gọi `POST /api/media/registration-signature` đều được cấp ngay chữ ký upload Cloudinary hợp lệ (`signature`, `apiKey`, `cloudName`, `timestamp`) mà không cần CAPTCHA, phiên tạm hay giới hạn tần suất (rate-limit); endpoint `POST /api/media/registration-upload` cũng không có rate-limit/auth, tiềm ẩn nguy cơ bị lạm dụng để upload rác làm đầy quota Cloudinary của hệ thống.
- **Khuyến nghị:** Áp dụng rate-limit chặt theo IP (`ThrottlerGuard`), token thử thách/CAPTCHA hoặc giới hạn kích thước/MIME và dọn ảnh mồ côi chưa gắn vào hồ sơ đăng ký.

### [HIGH / VALIDATION] `BUG-B12-003` — Crash HTTP `500` do `BigInt(param)` không bắt lỗi trên 4 endpoint công khai của Shop
- **Test Cases chứng minh:** `TC-SHOP-API-009`, `TC-SHOP-API-010`, `TC-SHOP-API-011`, `TC-SHOP-API-013`.
- **Vị trí mã nguồn:** `backend/src/modules/shop/shop-catalog.service.ts:109, 258, 272, 384, 390, 486, 504`.
- **Hiện tượng:** Khi truyền giá trị không phải số nguyên (như `"abc"`) vào tham số `distributorId`, `categoryId`, hoặc `productId` tại:
  1. `GET /api/shop/promotions?distributorId=abc` (`TC-SHOP-API-009`)
  2. `GET /api/shop/products?categoryId=abc&distributorId=abc` (`TC-SHOP-API-010`)
  3. `GET /api/shop/products/abc` (`TC-SHOP-API-011`)
  4. `POST /api/shop/cart/evaluate` với `distributorId="abc"` hoặc `productId="abc"` (`TC-SHOP-API-013`)
  Server ném `SyntaxError: Cannot convert abc to a BigInt` và trả về HTTP `500 Internal Server Error` thay vì `400 Bad Request`.
- **Khuyến nghị:** Validate toàn bộ ID query/param/body bằng helper `parsePositiveBigInt` hoặc DTO `class-validator` (`@IsNumberString()`) trước khi gọi `BigInt(...)`.

### [MEDIUM / FRONTEND STATE VALIDATION] `BUG-B12-005` — Chuyển loại tài khoản `STORE -> CONSUMER` không bỏ qua / reset validation của `taxCode` & `contactPhone` đang bị ẩn
- **Phát hiện qua luồng:** Chạy nối tiếp `TC-SHOP-E2E-024 -> TC-SHOP-E2E-025`.
- **Vị trí mã nguồn:** `frontend/src/pages/shop/ShopAuth.jsx:336-344` và `1052-1078`.
- **Hiện tượng:** Trong `ShopAuth.jsx`, hai ô nhập `taxCode` (Mã số thuế) và `contactPhone` (SĐT nhận hàng phụ) chỉ được render khi `form.accountType === 'STORE'` (`line 1052`), nhưng hàm `getStepClientErrors(2)` (`lines 336-344`) lại validate `form.taxCode` và `form.contactPhone` **bên ngoài** khối `if (form.accountType === 'STORE')`. Nếu người dùng chọn `STORE`, nhập MST hoặc SĐT phụ chưa hợp lệ, sau đó bấm `"Quay lại"` để đổi sang `"Khách cá nhân (CONSUMER)"`, các ô MST/SĐT phụ bị ẩn khỏi DOM nhưng state `form.taxCode` vẫn giữ giá trị cũ. Khi bấm `"TIẾP THEO"` ở Bước 2, form bị chặn với banner `"Vui lòng kiểm tra lại các trường báo đỏ ở bước hiện tại trước khi tiếp tục."` dù trên màn hình không có ô nào báo đỏ.
- **Khuyến nghị:** Đưa phần validate `taxCode` và `contactPhone` vào trong khối `if (form.accountType === 'STORE')` (hoặc reset các trường dành riêng cho `STORE` khi đổi sang `CONSUMER`).

### [LOW / UX] `BUG-B12-004` — Modal `"Tra cứu mã đơn"` trên `ShopShell` thiếu xử lý phím `Escape`
- **Test Case chứng minh:** `TC-SHOP-E2E-012`.
- **Vị trí mã nguồn:** `frontend/src/pages/shop/components/ShopShell.jsx:107-118`.
- **Hiện tượng:** Khi mở modal `"Tra cứu mã đơn"` từ thanh topbar, nhấn phím `Esc` không đóng modal; người dùng bắt buộc phải click nút `X`.
- **Khuyến nghị:** Bổ sung `window.addEventListener('keydown', ...)` đóng `lookupOpen` khi nhấn `Escape`.

---

## Lưu ý Bảo mật & Thiết kế (Security / Design Observations)

1. **User Enumeration trên `@Public() POST /api/shop/auth/check-availability`** (`backend/src/modules/shop/shop.controller.ts:29-36`): Endpoint trả chi tiết `fieldErrors` cho biết SĐT, Email, CCCD hoặc MST nào đã tồn tại trong CSDL nhưng chưa gắn rate-limit theo IP (`ThrottlerGuard`), dễ bị kẻ tấn công dò quét danh sách khách hàng/CCCD/MST.
2. **Hiển thị nút `"Giả lập chuyển khoản VietQR thành công"` trên `ShopPayment.jsx`** (`frontend/src/pages/shop/ShopPayment.jsx:311-333`): Giao diện thanh toán VietQR hiển thị khối `.sandbox-panel` dựa trên cờ `data?.sandboxEnabled` do backend trả về — cần đảm bảo biến môi trường tắt hoàn toàn chế độ Sandbox khi triển khai Production thật để tránh nhầm lẫn hoặc lạm dụng webhook giả lập.
