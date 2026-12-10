# BATCH-012 — Thiết Kế Test Cases Module 13: Web Bán Hàng B2B & Thanh Toán Trực Tuyến (`Shop Storefront, Customer Auth, Checkout, VietQR/COD Payment & Media`)

## Bước 1: Phân Tích Mã Nguồn & Giao Diện Staging (White-Box + Black-Box Audit)

### 1.1. Phạm vi Module (`BATCH-012`)
- **Backend API (`backend/src/modules/shop/`, `media/`):**
  - `ShopController` (`@Public() @Controller('shop')` — 14 endpoints):
    - Auth/Profile: `POST /shop/auth/check-availability`, `POST /shop/auth/register`, `POST /shop/auth/login`, `@UseGuards(CustomerJwtGuard) GET /shop/auth/me`, `PATCH /shop/auth/resubmit`.
    - Catalog & Cart: `GET /shop/distributors`, `GET /shop/banners`, `GET /shop/promotions`, `GET /shop/categories`, `GET /shop/products`, `GET /shop/products/:id`, `POST /shop/cart/evaluate`.
    - Orders: `@UseGuards(CustomerJwtGuard) POST /shop/orders`, `GET /shop/my-orders`, `@Public() GET /shop/orders/:orderCode`.
  - `MediaController` (`@Controller('media')` — 5 endpoints): `@Public() GET /media/cloudinary-config`, `@Public() POST /media/registration-signature`, `@Public() POST /media/registration-upload`, `@Roles('ADMIN','ACCOUNTANT') POST /media/admin-signature`, `@Roles('ADMIN','ACCOUNTANT') POST /media/admin-upload`.
- **Frontend Storefront Routes (`frontend/src/App.jsx`):**
  - `/shop` (`ShopHome`): Hero carousel, danh mục, khuyến mãi, lọc NPP/danh mục/giá/còn hàng/sắp xếp, chế độ Lưới & Đặt nhanh B2B (Matrix), giỏ hàng, modal Tra cứu nhanh đơn hàng (`ShopShell`).
  - `/shop/product/:id` (`ShopProductDetail`): Chi tiết sản phẩm, đổi ảnh Thùng/Lẻ, tồn kho FEFO, tăng/giảm SL, Thêm vào giỏ / Đặt mua ngay, sản phẩm liên quan.
  - `/shop/auth` (`ShopAuth`): Tab Đăng nhập & Đăng ký 3 bước (Tài khoản -> Hồ sơ điểm bán B2B/B2C -> Địa chỉ & GPS), kiểm tra trùng lặp real-time, upload ảnh cửa hàng.
  - `/shop/checkout` (`ShopCheckout`): Giỏ hàng, cổng kiểm tra đăng nhập/phê duyệt, khuyến mãi tự động & quà tặng, chọn VietQR / COD, đặt hàng.
  - `/shop/payment/:orderCode` (`ShopPayment`): Trạng thái COD, VietQR countdown & nút Copy STK/Số tiền/Nội dung, tái tạo QR khi hết hạn, nút giả lập Sandbox, trạng thái đã thanh toán.
  - `/shop/account` (`ShopAccount`): Màn hình Guest, banner `PENDING_APPROVAL` / `REJECTED` / `APPROVED`, form bổ sung & gửi duyệt lại (`resubmit`), lịch sử đơn hàng.

### 1.2. Các Lỗ Hổng & Bất Đồng Bộ Phát Hiện Từ White-Box Audit
1. **HIGH — `@Public() GET /shop/orders/:orderCode` rò rỉ thông tin đơn hàng & PII không cần xác thực:** Bất kỳ ai biết/đoán được mã đơn (vd: `SO-...` hoặc `R-YYYYMMDD-XXXXX`) đều đọc được tổng tiền, địa chỉ, thông tin người nhận mà không yêu cầu đối chiếu SĐT hay Customer JWT.
2. **HIGH — `@Public() POST /media/registration-signature` & `POST /media/registration-upload` thiếu rate-limit / CAPTCHA:** Bất kỳ client ẩn danh nào đều có thể sinh chữ ký Cloudinary liên tục hoặc spam upload dữ liệu.
3. **HIGH — Crash HTTP `500` do `BigInt(param)` không validate:** `GET /shop/promotions?distributorId=abc`, `GET /shop/products?categoryId=abc`, `GET /shop/products/abc`, `POST /shop/cart/evaluate` với `productId="abc"` đều gây `SyntaxError: Cannot convert abc to a BigInt` -> HTTP `500`.
4. **MEDIUM — `POST /shop/auth/check-availability` công khai không rate-limit (User Enumeration):** Cho phép quét tự động số điện thoại / email / CCCD / MST đã đăng ký trên hệ thống.
5. **MEDIUM — `ShopPayment.jsx:311` hiển thị bảng `"Chế độ Sandbox / Test Webhook"` công khai cho khách hàng cuối** khi backend để mặc định `PAYMENT_SANDBOX_MODE !== 'false'` (liên kết với CRITICAL bug thanh toán Sandbox).
6. **LOW — Thiếu phím `Esc` đóng Modal Tra cứu đơn hàng (`ShopShell`) và Popover lọc giá (`ShopHome`).**

---

## Bước 2: Danh Sách Test Cases Chi Tiết (`76 TCs`: `28 API` + `48 E2E`)

### Phần A: Kiểm Thử API (`28 TCs` — 100% An Toàn Dữ Liệu Staging, Không Ghi DB)
- **`shop-catalog-media.api.spec.ts` (`28 TCs`: `TC-SHOP-API-001`..`028`):**
  - Public Catalog (`001`–`008`): `GET /shop/distributors`, `/shop/banners`, `/shop/categories`, `/shop/promotions`, `/shop/products` (mặc định, filter `inStockOnly`, `sortBy`, `minPrice/maxPrice`, `accountType=STORE` giảm 12%), `GET /shop/products/:id` hợp lệ & `999999999` (`404`).
  - BVA BigInt & Cart Eval (`009`–`013`): `GET /shop/promotions?distributorId=abc`, `GET /shop/products?categoryId=abc&distributorId=abc`, `GET /shop/products/abc`, `POST /shop/cart/evaluate` (hợp lệ, items rỗng, `productId="abc"`).
  - Customer Auth & Protected Routes (`014`–`020`): `GET /shop/auth/me`, `PATCH /shop/auth/resubmit`, `POST /shop/orders`, `GET /shop/my-orders` từ chối `401` khi không có Customer JWT hoặc dùng ERP JWT giả mạo; `POST /shop/auth/login` sai SĐT/MK trả `401`/`400`; `POST /shop/auth/register` thiếu trường bắt buộc trả `400`; `POST /shop/auth/check-availability` với SĐT mới trả `valid: true`.
  - Order Lookup Security (`021`–`022`): `GET /shop/orders/KHONG-TON-TAI-999` trả `404`; kiểm tra chính sách bảo mật PII trên endpoint tra cứu đơn hàng công khai.
  - Media & Cloudinary RBAC (`023`–`028`): `GET /media/cloudinary-config` (`200` không lộ `apiSecret`), `POST /media/registration-upload` thiếu `imageData` (`400`), `POST /media/admin-signature` & `POST /media/admin-upload` từ chối `401` chưa đăng nhập và từ chối `403` với `SALES`/`WAREHOUSE_KEEPER`/`DRIVER`, cho phép `ADMIN`/`ACCOUNTANT` kiểm tra validation (`400` khi thiếu `imageData`).

### Phần B: Kiểm Thử E2E (`48 TCs` — 6 Lớp Checklist + Decision Tables + Mock 100% Ghi)
- **`shop-storefront-auth.e2e.spec.ts` (`26 TCs`: `TC-SHOP-E2E-001`..`026`):**
  - `/shop` (`001`–`012`): Default State (Header, Search, Danh mục, Khuyến mãi, Lưới SP), chọn Danh mục & active chip, sắp xếp Phổ biến/Mới nhất/Giá thấp->cao, Popover lọc giá (Preset + Custom min>max báo lỗi toast + Custom hợp lệ), toggle Chỉ hiện còn hàng, xóa lọc toàn bộ, tìm kiếm & chống XSS, đổi chế độ Lưới <-> Đặt nhanh B2B (Matrix) & nhập SL thêm vào giỏ, nút Xem thêm sản phẩm (Load More), modal Tra cứu nhanh đơn hàng (tìm thấy / không tìm thấy / kiểm tra Esc BUG).
  - `/shop/product/:id` (`013`–`017`): Hiển thị chi tiết SP & quy cách FEFO, chuyển thumbnail Thùng/Lẻ, tăng/giảm SL & biên min=1 cập nhật Tạm tính, Thêm vào giỏ tăng badge giỏ hàng, sản phẩm hết hàng khóa nút Thêm/Mua ngay, ID không tồn tại hiện trang lỗi sạch.
  - `/shop/auth` (`018`–`026`): Default State tab Đăng nhập (nút khóa khi trống, nút mắt ẩn/hiện MK, submit sai MK hiện banner lỗi, submit đúng MK mock lưu session & chuyển `/shop`), chuyển tab Đăng ký -> Decision Table Bước 1 (SĐT sai, Email sai, MK < 6, xác nhận MK lệch -> báo lỗi inline, không sang bước 2), Bước 1 trùng SĐT server (`check-availability` trả lỗi), Bước 1 hợp lệ sang Bước 2 -> Decision Table Bước 2 (STORE bắt buộc Tên cửa hàng & CCCD 9/12 số; MST sai định dạng -> báo lỗi inline; chuyển CONSUMER không bắt buộc Tên cửa hàng), Bước 2 hợp lệ sang Bước 3 (thiếu số nhà/GPS báo lỗi; đầy đủ thông tin mock `POST /shop/auth/register` -> chuyển `/shop/account`).
- **`shop-checkout-payment-account.e2e.spec.ts` (`22 TCs`: `TC-SHOP-E2E-027`..`048`):**
  - `/shop/checkout` (`027`–`035`): Giỏ hàng trống hiện empty card; Guest có SP trong giỏ thấy banner yêu cầu đăng nhập; tài khoản `PENDING_APPROVAL` thấy banner chưa duyệt & chặn đặt hàng; tài khoản `APPROVED` (STORE) thấy chiết khấu sỉ -12% & quà tặng khuyến mãi từ `/shop/cart/evaluate`; tăng/giảm/xóa SP trong giỏ cập nhật tổng tiền; validate trống địa chỉ giao hàng; chọn `VIETQR` vs `COD`, submit đặt đơn (mock `POST /shop/orders` + Double-Click Guard) xóa giỏ & điều hướng `/shop/payment/:orderCode`; chống XSS trong ghi chú giao hàng.
  - `/shop/payment/:orderCode` (`036`–`041`): Trạng thái VietQR đang chờ thanh toán (ảnh QR, countdown, nút Copy STK/Số tiền/Nội dung); trạng thái VietQR hết hạn hiện nút `Tạo lại mã QR` (mock `POST /regenerate-vietqr`); trạng thái Sandbox button hiển thị (kiểm tra cảnh báo bảo mật) & bấm giả lập chuyển sang màn hình `Thanh toán VietQR thành công!`; trạng thái COD hiển thị `Đặt hàng COD thành công!`; mã đơn không tồn tại hiện lỗi sạch.
  - `/shop/account` (`042`–`048`): Guest hiện thẻ mời đăng nhập/đăng ký; trạng thái `PENDING_APPROVAL` hiện banner chờ duyệt & nút Bổ sung hồ sơ; trạng thái `REJECTED` hiện lý do từ chối, mở form chỉnh sửa & gửi duyệt lại (mock `PATCH /shop/auth/resubmit`); trạng thái `APPROVED` hiện mã điểm bán, NPP phụ trách & bảng lịch sử đơn hàng (nút Thanh toán VietQR dẫn sang `/shop/payment/...`); đăng xuất từ Header xóa `shop_access_token`; F5 & Responsive 1280px không vỡ layout.

---

## Bước 3 & Bước 4: Tự Đánh Giá Độ Bao Phủ (2 Vòng Rà Soát)
- **Vòng 1 & 2:** Phủ 100% 19/19 endpoints (`ShopController` + `MediaController`) và đủ 6 màn hình Storefront (`/shop`, `/shop/product/:id`, `/shop/auth`, `/shop/checkout`, `/shop/payment/:orderCode`, `/shop/account`); 100% an toàn dữ liệu Staging (không tạo tài khoản thật, không đặt đơn thật, không upload Cloudinary thật).
- **Trạng thái sẵn sàng:** **ĐẠT** → Chuyển sang **Bước 5: Tạo Automation với Playwright**.

