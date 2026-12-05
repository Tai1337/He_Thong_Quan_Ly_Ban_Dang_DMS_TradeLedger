# Báo Cáo Tổng Hợp Kiểm Thử Staging – DMS-NPP TradeLedger

- **Môi trường kiểm thử:** `https://dms-tradeledger-frontend-staging.onrender.com`
- **Ngày thực thi:** 2026-12-05
- **Công cụ:** Playwright Test v1.65.2 (TypeScript, Chromium `chrome`, headless `1440×900`, `workers=1`, `retries=1`)
- **Báo cáo HTML Playwright:** [testing/reports/html/index.html](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/html/index.html)
- **Kết quả JSON thô:** [testing/reports/results.json](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/results.json)

---

## 1. Thống kê tổng quan

| Chỉ số | Số lượng | Tỷ lệ |
|---|---|---|
| **Tổng số Test Case thiết kế** | **59** | **100%** |
| Số Test Case đã thực thi tự động | 52 | 88.14% |
| **Passed** | **47** *(46 lần đầu + 1 flaky pass khi retry: `TC-SO-004`)* | **90.38%** *(trên 52 TC đã chạy)* / **79.66%** *(trên 59 TC)* |
| **Failed** | **5** | 9.62% *(trên 52 TC đã chạy)* |
| **Blocked** | **7** | 11.86% *(trên 59 TC)* |

### Phân bổ kết quả theo Module

| Module | Tổng TC | Passed | Failed | Blocked | File Test Case |
|---|---:|---:|---:|---:|---|
| Authentication & Account | 10 | 9 | 1 | 0 | [authentication-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/authentication-test-cases.md) |
| Sales Orders | 10 | 6 | 3 | 1 | [sales-order-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/sales-order-test-cases.md) |
| Inventory | 9 | 8 | 0 | 1 | [inventory-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/inventory-test-cases.md) |
| Delivery & Logistics | 5 | 4 | 0 | 1 | [delivery-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/delivery-test-cases.md) |
| Promotions & Claims | 5 | 4 | 0 | 1 | [promotion-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/promotion-test-cases.md) |
| Purchase Orders & Receiving | 6 | 4 | 1 | 1 | [purchase-order-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/other-modules/purchase-order-test-cases.md) |
| Admin & RBAC | 7 | 5 | 0 | 2 | [admin-rbac-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/other-modules/admin-rbac-test-cases.md) |
| Reports & Operations | 4 | 4 | 0 | 0 | [reports-operations-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/other-modules/reports-operations-test-cases.md) |
| Web Shop | 3 | 3 | 0 | 0 | [web-shop-test-cases.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/test-cases/other-modules/web-shop-test-cases.md) |
| **Tổng cộng** | **59** | **47** | **5** | **7** | |

---

## 2. Danh sách lỗi phát hiện (Defects Summary)

### 2.1. Các lỗi khiến Test Case FAIL (đã xác minh bằng Playwright)

| Bug ID | Test Case | Phân loại lỗi | Mức độ | Mô tả lỗi thực tế trên Staging | Bằng chứng (Screenshot) |
|---|---|---|---|---|---|
| **BUG-01** | `TC-PO-003` | Application Bug / Business Logic Bug | **Critical** | Khi Admin đang chọn `"Toàn hệ thống (Tất cả NPP)"` (`distributorId=ALL`) và truy cập `/purchase/purchase-orders/create`, API `GET /api/purchase-orders/replenishment-suggestions?distributorId=ALL&warehouseId=1` trả về HTTP **500** với body `{"error":"Cannot convert ALL to a BigInt","statusCode":500}`. | [test-failed-1.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/test-results/purchase-orders-Purchase-O-7c8b9-ông-được-gây-lỗi-500-BigInt-chromium-staging-retry1/test-failed-1.png) |
| **BUG-02** | `TC-SO-008` | Application Bug / Business Logic Bug | **Critical** | Khi Admin đang chọn `"Toàn hệ thống (Tất cả NPP)"` (`ALL`) trên Header và click mở chi tiết bất kỳ Đơn bán hàng (SO) nào tại `/sales/sales-orders`, màn hình chi tiết bị lỗi và hiển thị thông báo `"Cannot convert ALL to a BigInt"` kèm nút `"Quay lại danh sách"`. Chỉ hoạt động bình thường khi đổi Header sang 1 NPP cụ thể (`NPP-TEST`). | [test-failed-1.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/test-results/sales-orders-Sales-Orders--14b0e-n-Toàn-hệ-thống-Tất-cả-NPP--chromium-staging-retry1/test-failed-1.png) |
| **BUG-03** | `TC-SO-009` | UI/UX Bug | **Medium** | Trên trang Chi tiết Đơn bán hàng (`/sales/sales-orders/:id`), bảng `"Danh sách sản phẩm đặt hàng"` bị tràn ngang khỏi khung chứa (`scrollWidth > clientWidth`), cắt mất các cột bên phải (`Thành tiền`, `Chiết khấu`, `Lô FEFO & Tồn`) và cắt mất giá trị `"Phải thanh toán"` ở viewport `1440×900`. | [test-failed-1.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/test-results/sales-orders-Sales-Orders--91e28-ản-phẩm-không-bị-tràn-ngang-chromium-staging-retry1/test-failed-1.png) |
| **BUG-04** | `TC-SO-007` | UI/UX Bug | **Medium** | Trong modal `"Tạo Đơn Đặt Hàng Bán (Biểu mẫu BH_BM1)"`, cột `"Thành tiền"` của bảng sản phẩm bị tràn và cắt chữ thành `"Thành t"` ở viewport `1440×900`. | [test-failed-1.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/test-results/sales-orders-Sales-Orders--8d273--cắt-chữ-trong-modal-BH-BM1-chromium-staging-retry1/test-failed-1.png) |
| **BUG-05** | `TC-AUTH-007` | UI/UX Bug | **Low** | Tại `/login`, phần tử `"Quên mật khẩu?"` là thẻ `<span class="forgot-password">` không có liên kết hay sự kiện click; người dùng bấm vào không mở hộp thoại, không chuyển trang và không nhận hướng dẫn (`NEEDS_CLARIFICATION`). | [test-failed-1.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/test-results/authentication-Authenticat-5f6ab-hoại-hoặc-điều-hướng-hỗ-trợ-chromium-staging-retry1/test-failed-1.png) |

### 2.2. Các vấn đề khác quan sát được (Accessibility / Environment / Flakiness)
- **Accessibility (`/login`):** Các `<input>` trên `/login` không gắn thuộc tính `id`/`for` với `<label>`, khiến công cụ đọc màn hình và Playwright `getByLabel()` không nhận diện được (phải dùng `getByPlaceholder()`).
- **Environment Issue (Render Cold Start):** Lần gọi API đầu tiên sau thời gian nghỉ mất hơn 25–45 giây để backend thức dậy trên Render.
- **Environment Issue (VRP Engine Offline):** Trên `/logistics/delivery-trips/2`, hệ thống hiển thị chỉ báo `VRP Engine Offline`.
- **Environment / Data Issue (Web Shop `0 SP`):** Cửa hàng `/shop` hiển thị `0 SP` với mọi bộ lọc NPP trên Staging (dù kho ERP có 14 lô hàng bán).
- **Flakiness (`TC-SO-004`):** Đổi kích thước trang từ `10` sang `20` trên `/sales/sales-orders` bị fail lần đầu do bảng chưa render xong trước timeout; pass ở lần chạy lại (`retry #1`).

---

## 3. Module có độ phủ kiểm thử thấp & Chức năng chưa thể kiểm thử

### 3.1. Module có độ phủ kiểm thử thấp
1. **Authorization đa vai trò (Admin & RBAC – 28.6% Blocked):** Mới chỉ kiểm thử được vai trò `ADMIN` (`admin@example.com`) và truy cập ẩn danh. Các vai trò `ACCOUNTANT`, `SALES`, `DRIVER`, `WAREHOUSE_KEEPER` chưa có mật khẩu trên Staging nên chưa xác minh được tính năng cô lập dữ liệu theo NPP (`NPP-TEST` vs `G-10KF1292` vs `NPP-DN-01`) và phân quyền từng màn hình.
2. **Web Shop luồng đặt hàng E2E (B2B/B2C):** Do `/shop` hiện có `0 SP` và chưa có tài khoản điểm bán B2B test, chưa kiểm thử được luồng Thêm vào giỏ hàng -> Đặt hàng -> Thanh toán VietQR/COD -> Duyệt khách hàng B2B.
3. **Luồng ghi / phê duyệt / chốt chứng từ (CRUD hoàn chỉnh):** Do nguyên tắc an toàn dữ liệu Staging, các thao tác tạo dữ liệu thật, duyệt PO, xuất kho FEFO, chốt chuyến xe, cân kho và duyệt thu hồi khuyến mãi mới chỉ dừng ở kiểm tra giao diện, lọc, chi tiết và validation phía client.

### 3.2. Các Test Case chưa thể tự động hóa / bị Blocked (7 TCs)

| Test Case ID | Lý do chưa thể thực thi / tự động hóa |
|---|---|
| `TC-ADM-006`, `TC-ADM-007` | Thiếu thông tin mật khẩu cho các tài khoản non-admin (`NVBH001`, `KETOAN001`, `THUKHO001`, `NVGH001`) trên môi trường Staging. |
| `TC-SO-010`, `TC-INV-009`, `TC-DEL-005`, `TC-PRO-005`, `TC-PO-006` | Nguyên tắc an toàn Staging: không tự ý tạo giao dịch thật, phê duyệt chứng từ, trừ/cân đối tồn kho thật hay chốt chuyến xe COD thật trên dữ liệu Staging. |

### 3.3. Test Case khó tự động hóa ổn định hoàn toàn
- Các luồng **xuất file Excel** (`RPT057`, `RPT061`, `RPT083`, danh sách SO/PO/Kiểm kê) và **in PDF/phiếu in** (`In RPT002/004/006`, `In phiếu đơn`): mới kiểm tra sự hiện diện nút và gọi trang; chưa kiểm tra nội dung file `.xlsx` tải xuống hoặc `window.print()` dialog.
- **Tối ưu tuyến VRP / Bản đồ OSRM (`CVRP`):** Phụ thuộc dịch vụ `vrp-engine` ngoài (hiện đang `VRP Engine Offline` trên Staging).

---

## 4. Đề xuất cải thiện chất lượng phần mềm

1. **Xử lý triệt để tham số `distributorId=ALL` ở Backend & Frontend (Ưu tiên Cao):**
   - Trong `PurchaseOrder` replenishment suggestions và `SalesOrder` detail API/frontend: khi `distributorId === 'ALL'`, không ép `BigInt("ALL")`; hoặc truyền `distributorId` thực tế của chứng từ đang mở (với SO detail), hoặc yêu cầu chọn 1 NPP cụ thể trên UI kèm thông báo rõ ràng trước khi gọi API.
2. **Sửa lỗi tràn ngang (Horizontal Overflow) trên màn hình Sales Order (Ưu tiên Trung bình):**
   - Bổ sung `overflow-x: auto` hoặc co giãn cột hợp lý cho bảng sản phẩm trong trang Chi tiết SO (`/sales/sales-orders/:id`) và modal `Tạo Đơn Đặt Hàng Bán (BH_BM1)` ở màn hình desktop `1440×900`.
3. **Hoàn thiện UX & Accessibility trang `/login` (Ưu tiên Thấp):**
   - Gắn `htmlFor` và `id` cho các cặp `<label>` / `<input>` trên form đăng nhập.
   - Xác định rõ nghiệp vụ cho `"Quên mật khẩu?"` (mở modal hướng dẫn liên hệ Admin NPP hoặc luồng reset password) thay vì để thẻ `<span>` không có hành động.
4. **Cung cấp bộ dữ liệu & tài khoản QA riêng cho Staging:**
   - Tạo ít nhất 1 bộ tài khoản test riêng cho 4 vai trò (`SALES`, `ACCOUNTANT`, `DRIVER`, `WAREHOUSE_KEEPER`) và 1 tài khoản Điểm bán B2B kèm dữ liệu sản phẩm hiển thị trên `/shop` để chạy full E2E & RBAC Matrix tự động.

