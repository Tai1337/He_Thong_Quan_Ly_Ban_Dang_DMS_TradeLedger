# Test Cases – Admin, Users, Distributors & RBAC (`/admin/*`)

## Thông tin khám phá chức năng
- **URL:** `/admin/users`, `/admin/roles-permissions`, `/admin/distributors`, `/admin/customer-approvals`
- **Thành phần giao diện đã quan sát:**
  - `Quản lý Người dùng`: Bảng `13` tài khoản thuộc 5 vai trò (`ADMIN`, `ACCOUNTANT`, `SALES`, `DRIVER`, `WAREHOUSE_KEEPER`), tìm kiếm, modal `Cấp tài khoản mới`.
  - `Ma trận Phân quyền (Roles)`: 5 vai trò, `38` quyền chi tiết theo nhóm phân hệ, nút `Chọn tất cả`, `Bỏ chọn tất cả`, `Lưu cấu hình quyền`.
  - `Quản lý NPP trực thuộc`: Bảng `3` NPP (`NPP-TEST`, `G-10KF1292`, `NPP-DN-01`), nút `Thêm Đại lý NPP mới`, `Vào NPP`, `Tài khoản`.
  - `Quản trị Web Bán Hàng`: 4 tabs (`Duyệt Đăng Ký (0)`, `Quảng Cáo & Chiến Dịch`, `Ảnh Danh Mục`, `SP & Bank`).

---

## Bảng Test Case

| Test Case ID | Module | Feature | Test Scenario | Test Type | Priority | Preconditions | Test Data | Test Steps | Expected Result | Actual Result | Status | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-ADM-001 | Admin & RBAC | Quản lý Người dùng | Hiển thị danh sách 13 người dùng và tìm kiếm theo username/tên | Positive | High | Đã đăng nhập quyền `ADMIN` | Từ khóa: `KETOAN001` | 1. Mở `/admin/users`<br>2. Nhập `KETOAN001` vào ô tìm kiếm và kiểm tra kết quả | Bảng lọc đúng dòng `Trần Minh Kế Toán (@KETOAN001)` | Hiển thị danh sách người dùng và lọc đúng `Trần Minh Kế Toán` (12.1s) | Pass | |
| TC-ADM-002 | Admin & RBAC | Cấp tài khoản – Validation | Submit modal `Cấp tài khoản mới` khi bỏ trống các trường bắt buộc | Validation / Negative | High | Đang ở `/admin/users` | Các trường: trống | 1. Click `Cấp tài khoản mới`<br>2. Để trống và bấm `Cấp tài khoản`<br>3. Bấm `Hủy` đóng modal | HTML5/Form validation chặn lưu khi thiếu Tên đăng nhập, Họ tên, Vai trò, NPP, Mật khẩu | Modal giữ nguyên và chặn cấp tài khoản khi thiếu trường bắt buộc (10.0s) | Pass | An toàn Staging |
| TC-ADM-003 | Admin & RBAC | Ma trận Phân quyền | Hiển thị đủ 5 vai trò và chuyển xem quyền từng vai trò (không lưu thay đổi) | Positive | High | Đã đăng nhập quyền `ADMIN` | 5 vai trò RBAC | 1. Mở `/admin/roles-permissions`<br>2. Click lần lượt vào `ADMIN`, `ACCOUNTANT`, `SALES`, `DRIVER`, `WAREHOUSE_KEEPER` | Hiển thị đúng số user và quyền hiện hành của từng vai trò (ví dụ ADMIN `23 / 38 quyền`) | Hiển thị đủ 5 vai trò và chuyển xem quyền bình thường (8.0s) | Pass | Không bấm `Lưu cấu hình quyền` |
| TC-ADM-004 | Admin & RBAC | Quản lý NPP | Hiển thị 3 NPP trực thuộc và kiểm tra validation modal `Thêm Đại lý NPP mới` | Positive / Validation | High | Đang ở `/admin/distributors` | 3 NPP hiện có | 1. Mở `/admin/distributors`, kiểm tra 3 dòng NPP<br>2. Mở `Thêm Đại lý NPP mới`, bấm Lưu khi trống rồi bấm `Hủy` | Hiển thị đủ 3 NPP; modal chặn submit khi thiếu `Mã NPP *` và `Tên Nhà Phân Phối *` | Hiển thị đủ 3 NPP và chặn lưu modal khi trống dữ liệu (6.2s) | Pass | |
| TC-ADM-005 | Admin & RBAC | Quản trị Web Shop | Chuyển đổi qua 4 tab trong `/admin/customer-approvals` | Positive | Medium | Đã đăng nhập quyền `ADMIN` | 4 tabs | 1. Mở `/admin/customer-approvals`<br>2. Click lần lượt `Quảng Cáo & Chiến Dịch`, `Ảnh Danh Mục`, `SP & Bank`, `Duyệt Đăng Ký` | Các tab tải đầy đủ nội dung (tab Quảng cáo hiển thị 4 ảnh), không lỗi API | Chuyển đổi qua các tab thành công không lỗi (5.6s) | Pass | |
| TC-ADM-006 | Authorization | Phân quyền vai trò `SALES` (VNBH) | Kiểm tra tài khoản `NVBH001` không truy cập được màn hình Admin & Ma trận quyền | Authorization | Critical | Cần tài khoản & mật khẩu vai trò `SALES` | User `NVBH001` (chưa có mật khẩu) | Đăng nhập bằng `NVBH001`, kiểm tra menu và thử truy cập `/admin/users`, `/admin/roles-permissions` | Hệ thống ẩn menu Admin và chặn truy cập route/API quản trị (`403 Forbidden`) | Chưa có mật khẩu tài khoản `SALES` trên Staging | Blocked | Yêu cầu người dùng cung cấp mật khẩu test cho role `SALES` |
| TC-ADM-007 | Authorization | Phân quyền vai trò `ACCOUNTANT`, `WAREHOUSE_KEEPER`, `DRIVER` | Kiểm tra giới hạn quyền theo vai trò và cô lập dữ liệu theo NPP (`NPP-TEST` vs `G-10KF1292`) | Authorization | Critical | Cần tài khoản & mật khẩu các role tương ứng | `KETOAN001`, `THUKHO001`, `NVGH001` (chưa có mật khẩu) | Đăng nhập từng role, xác minh chỉ thấy dữ liệu của NPP trực thuộc và đúng quyền trong ma trận | Không xem được dữ liệu NPP khác và không thực hiện được thao tác ngoài quyền | Chưa có mật khẩu các role non-admin trên Staging | Blocked | Yêu cầu người dùng cung cấp thông tin đăng nhập các role này |

