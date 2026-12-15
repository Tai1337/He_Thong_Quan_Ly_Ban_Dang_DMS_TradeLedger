# Test Cases – Web Shop (`/shop`, `/shop/auth`)

## Thông tin khám phá chức năng
- **URL:** `/shop`, `/shop/auth`, `/shop/auth?tab=register`
- **Thành phần giao diện đã quan sát:**
  - Cổng đặt hàng trực tuyến B2B/B2C, lọc danh mục (`Nước giải khát`, `Sữa`, `Bánh kẹo`, `Gia vị`, `Hàng tiêu dùng`), lọc theo `Kho NPP` (`Tất cả`, `Nhà Phân Phối Test`, `G KF1292`, `Hoàng Long Đà Nẵng`), sắp xếp, `Chỉ hiện còn hàng`. Hiện hiển thị `0 SP` (`Không tìm thấy sản phẩm phù hợp`).
  - Trang `/shop/auth`: Form đăng nhập SĐT (`tel`) + Mật khẩu + link `Mở điểm bán B2B` / `Đăng ký cá nhân`.
  - Trang `/shop/auth?tab=register`: Wizard 3 bước (`1 Tài khoản` -> `2 Định danh` -> `3 Địa chỉ & GPS`), yêu cầu SĐT, mật khẩu tối thiểu 6 ký tự, xác nhận mật khẩu.

---

## Bảng Test Case

| Test Case ID | Module | Feature | Test Scenario | Test Type | Priority | Preconditions | Test Data | Test Steps | Expected Result | Actual Result | Status | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TC-SHOP-001 | Web Shop | Trang chủ Cửa hàng | Mở `/shop` và kiểm tra trạng thái Empty State hiện tại và bộ lọc Kho NPP | Positive | Medium | Truy cập công khai (không cần login ERP) | `Kho NPP: Nhà Phân Phối Test` | 1. Mở `/shop`<br>2. Đổi select Kho NPP sang `Nhà Phân Phối Test`<br>3. Kiểm tra hiển thị | Trang tải không lỗi API/JS; hiển thị rõ thông báo `Không tìm thấy sản phẩm phù hợp` khi kho Web Shop chưa có sản phẩm | Trang tải không lỗi API, hiển thị `Không tìm thấy sản phẩm phù hợp` (3.5s) | Pass | `NEEDS_CLARIFICATION`: Tại sao Staging Web Shop hiện `0 SP` |
| TC-SHOP-002 | Web Shop | Đăng nhập Web Shop | Kiểm tra validation form đăng nhập SĐT/Mật khẩu trên `/shop/auth` | Negative / Validation | Medium | Đang ở `/shop/auth` | SĐT: `""`, Pass: `""` | 1. Mở `/shop/auth`<br>2. Kiểm tra nút `ĐĂNG NHẬP` khi để trống<br>3. Thử nhập SĐT sai `0999999999` và mật khẩu `wrongpass` | Bỏ trống bị khóa nút `ĐĂNG NHẬP`; đăng nhập sai giữ nguyên trang | Nút `ĐĂNG NHẬP` disabled khi trống, enabled sau khi nhập và giữ nguyên `/shop/auth` khi sai (5.1s) | Pass | |
| TC-SHOP-003 | Web Shop | Đăng ký B2B (Bước 1) | Kiểm tra validation Bước 1 trên `/shop/auth?tab=register` khi mật khẩu < 6 ký tự hoặc không khớp | Boundary / Validation | Medium | Đang ở `/shop/auth?tab=register` | Pass: `12345`, Confirm: `12345` | 1. Mở `/shop/auth?tab=register`<br>2. Nhập SĐT thử nghiệm, nhập mật khẩu `12345` (5 ký tự) và bấm `TIẾP THEO` | Không cho sang Bước 2; giữ nguyên Bước 1 | Bị giữ lại ở Bước 1, không cho chuyển sang Bước 2 (3.8s) | Pass | An toàn Staging: không hoàn tất gửi hồ sơ |

