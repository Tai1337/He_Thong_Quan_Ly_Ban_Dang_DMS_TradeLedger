# Test Plan – DMS-NPP TradeLedger (Staging)

## 1. Thông tin chung
- **Dự án:** DMS-NPP TradeLedger (Distributor Management System)
- **Môi trường kiểm thử (AUT):** `https://dms-tradeledger-frontend-staging.onrender.com`
- **API Backend quan sát được:** `https://dms-tradeledger-backend-staging.onrender.com/api`
- **Vai trò thực hiện:** Senior QA Automation Engineer – Playwright
- **Ngày lập:** 2026-12-05

---

## 2. Kết quả Giai đoạn 1 – Khám phá hệ thống thực tế (Discovery Summary)

Quá trình khám phá được thực hiện trực tiếp bằng trình duyệt thông qua Playwright (headless Chrome) trên tài khoản thử nghiệm hiển thị tại trang `/login` (`admin@example.com` / vai trò `Quản trị viên hệ thống` – `ADMIN`).

### 2.1. Bản đồ phân hệ thực tế đã khám phá

| Phân hệ / Menu | Chức năng đã quan sát | URL thực tế |
|---|---|---|
| **Xác thực & Tài khoản** | Đăng nhập ERP, Hồ sơ cá nhân (modal), Đổi mật khẩu (modal), Đăng xuất | `/login` |
| **Trang chủ** | Dashboard điều hành, KPI quy trình 4 bước, lối tắt nhanh, Tìm nhanh `Ctrl+K`, chọn NPP | `/` |
| **PH Bán hàng** | Danh sách Đơn bán hàng (SO), Tạo SO (`BH_BM1`), Chi tiết SO, RPT005 kiểm tra thiếu tồn | `/sales/sales-orders`, `/sales/sales-orders?create=true`, `/sales/sales-orders/:id` |
| **PH Đặt hàng** | Đơn đặt hàng mua (PO), Lập đơn mua mới, Chi tiết PO, Nhập kho mua hàng (D+3) | `/purchase/purchase-orders`, `/purchase/purchase-orders/create`, `/purchase/purchase-orders/:id`, `/purchase/receiving` |
| **PH Kho hàng** | Kho bãi & 4 Kho Logic, Sơ đồ 2D Pallet, Cảnh báo FEFO, Điều chỉnh & tách lô, Điều chuyển kho, Kiểm kê kho, Đổi trả hàng, Đề xuất đặt hàng tự động, Nhật ký giao dịch kho, RPT083 | `/inventory/warehouses`, `/inventory/floor-map`, `/inventory/expiry`, `/inventory/adjustments`, `/inventory/transfers`, `/inventory/counts`, `/inventory/sales-returns`, `/inventory/replenishment`, `/inventory/transactions`, `/inventory/rpt083` |
| **Điều phối giao (Logistics)** | Chuyến xe & Điều phối giao (CVRP), Chi tiết chuyến xe (bản đồ Leaflet, in RPT002/004/006) | `/logistics/delivery-trips`, `/logistics/delivery-trips/:id` |
| **Khuyến mãi** | Chương trình & Công văn KM (hiện `0` CTKM), Thu hồi Khuyến mãi (`3` hồ sơ) | `/promotions`, `/promotions/claims` |
| **Tuyến bán hàng** | Lập tuyến bán hàng (MCP - lịch tuần/theo NVBH), Biểu đồ tiến độ công việc (Gantt) | `/operations/calendar`, `/operations/gantt` |
| **Tài chính & Báo cáo** | P&L, Dòng tiền & Chi phí, RPT084 (Công nợ), Mua hàng PO & Bù trừ KM, Hiệu suất Đa NPP, RPT057, RPT061, RPT083 | `/reports/profit-and-loss`, `/reports/cash-flow`, `/reports/ar-aging`, `/reports/purchase-promo`, `/reports/distributor-performance`, `/reports/rpt057`, `/reports/rpt061` |
| **Hệ thống (Admin)** | Quản lý Người dùng (`13` users, `5` roles), Ma trận Phân quyền (`38` quyền), Quản lý NPP (`3` NPP), Duyệt Khách hàng Web Shop & Banner/SP & Bank | `/admin/users`, `/admin/roles-permissions`, `/admin/distributors`, `/admin/customer-approvals` |
| **Web Bán Hàng (Public/B2B)** | Cửa hàng trực tuyến (hiện `0 SP`), Đăng nhập B2B/B2C, Đăng ký 3 bước kèm GPS | `/shop`, `/shop/auth`, `/shop/auth?tab=register` |

### 2.2. Ghi chú phạm vi & chức năng không tồn tại độc lập
- **Module Sản phẩm độc lập (`/products`):** Truy cập trực tiếp `/products` tự động chuyển hướng về `/`. Không có màn hình CRUD Sản phẩm độc lập trên giao diện Staging; danh mục SKU chỉ được truy xuất gián tiếp qua **Kho bãi & 4 Kho Logic**, **Báo cáo RPT083**, **Tạo SO/PO**, và tab **SP & Bank** trong `/admin/customer-approvals`. Theo nguyên tắc không tạo Test Case giả cho module không tồn tại, không tạo file `product-test-cases.md` riêng biệt.

### 2.3. Các bất thường / lỗi phát hiện ngay trong Giai đoạn 1
1. **BUG-01 (High – Backend 500):** Trên `/purchase/purchase-orders/create`, khi Header đang chọn `"Toàn hệ thống (Tất cả NPP)"` (`distributorId=ALL`), API `GET /api/purchase-orders/replenishment-suggestions?distributorId=ALL&warehouseId=1` trả về HTTP `500` với thông báo `"Cannot convert ALL to a BigInt"`.
2. **BUG-02 (High – Application Crash/Error State):** Trên `/sales/sales-orders`, khi Header đang chọn `"Toàn hệ thống (Tất cả NPP)"` và nhấp mở chi tiết một đơn SO, màn hình chi tiết hiển thị lỗi `"Cannot convert ALL to a BigInt"` kèm nút `"Quay lại danh sách"`. Khi chuyển Header sang `"NPP-TEST — Nhà Phân Phối Test"`, trang chi tiết mở bình thường.
3. **BUG-03 (Medium – UI/UX Overflow):** Trên trang chi tiết SO (`/sales/sales-orders/17`) và modal Tạo SO (`BH_BM1`) ở độ phân giải `1440×900`, bảng `"Danh sách sản phẩm đặt hàng"` bị tràn ngang và cắt mất các cột bên phải (`Thành tiền`, `Chiết khấu`, `Lô FEFO & Tồn`, giá trị `"Phải thanh toán"`).
4. **BUG-04 (Low – UI/UX Dead Control):** Tại `/login`, liên kết `<span class="forgot-password">Quên mật khẩu?</span>` không phải button/link và khi click không mở modal, không chuyển trang, không phản hồi (`NEEDS_CLARIFICATION`: chưa có luồng quên mật khẩu cho ERP nội bộ hay chưa hoàn thiện).
5. **BUG-05 (Low – Accessibility):** Trên `/login`, 2 ô nhập liệu `Tên đăng nhập / Email *` và `Mật khẩu *` không gắn `id`/`for` với `<label>`, khiến `getByLabel()` không định vị được ô nhập liệu (phải dùng `getByPlaceholder()`).
6. **ENV-01 (Environment/Data):**
   - Backend Staging trên Render có **cold start** dài (trên 25–45 giây cho request đầu tiên sau thời gian nghỉ).
   - Trên `/logistics/delivery-trips/2`, hiển thị trạng thái `VRP Engine Offline`.
   - Trên `/shop`, hiển thị `0 SP` với mọi bộ lọc NPP.

---

## 3. Chiến lược & Nhóm kiểm thử

Mỗi module thực tế áp dụng đầy đủ các nhóm phù hợp:
- **Positive Testing:** Đăng nhập hợp lệ, điều hướng, lọc đa NPP, tìm kiếm, phân trang, mở chi tiết, kiểm tra dữ liệu hiển thị.
- **Negative Testing:** Sai mật khẩu, bỏ trống trường bắt buộc, giá trị sai định dạng, gửi form tạo SO/User/Kho/Trip/KM thiếu dữ liệu bắt buộc.
- **Boundary Value Analysis:** Số lượng `0`, `-1`, `1`, giá trị rất lớn trên form SO; tỷ lệ giảm giá `0%`, `1%`, `100%`, `101%` trên form Khuyến mãi; độ dài mật khẩu `< 6` vs `>= 6` ký tự.
- **Validation Testing:** Required HTML5 / inline alerts, kiểm tra ràng buộc ngày bắt đầu – ngày kết thúc, xác nhận mật khẩu mới không khớp.
- **Business Logic Testing:** Kiểm tra 4 kho logic, đối chiếu `distributorId=ALL` vs từng NPP, kiểm tra trạng thái đơn PO/SO/Trip/Claims (`NEEDS_CLARIFICATION` hoặc `Blocked` đối với các thao tác ghi/duyệt/xóa làm thay đổi dữ liệu Staging).
- **Authorization Testing:** Truy cập ẩn danh vào các route nội bộ (`/`, `/sales/sales-orders`, `/admin/users`) bị redirect về `/login`; kiểm tra các vai trò khác (`ACCOUNTANT`, `SALES`, `DRIVER`, `WAREHOUSE_KEEPER`, `B2B`) ở trạng thái `Blocked` do chưa được cung cấp mật khẩu trên môi trường Staging.

---

## 4. Nguyên tắc an toàn trên Staging
- **Không** tạo đơn hàng, tạo user, tạo kho, tạo phiếu điều chỉnh/kiểm kê hợp lệ làm phát sinh dữ liệu rác trên Staging.
- **Không** bấm `Duyệt`, `Từ chối`, `Hủy đơn`, `Phê duyệt`, `Lưu cấu hình quyền`, `Xóa` đối với chứng từ/tài khoản thật.
- **Không** hardcode thông tin đăng nhập trong test script; đọc từ biến môi trường (`DMS_BASE_URL`, `DMS_ADMIN_USER`, `DMS_ADMIN_PASS`) thông qua `.env` (gitignored) / `.env.example`.

---

## 5. Tiêu chí vào / ra (Entry & Exit Criteria)
- **Entry Criteria:** Staging frontend & backend phản hồi HTTP 200; có ít nhất tài khoản `ADMIN` hợp lệ qua biến môi trường.
- **Exit Criteria:** Toàn bộ Automated Test đọc/validation không phá hủy dữ liệu chạy hoàn tất; mọi lỗi/tắc nghẽn được chụp ảnh, trace và tổng hợp trung thực trong `testing/reports/qa-summary-report.md`.

