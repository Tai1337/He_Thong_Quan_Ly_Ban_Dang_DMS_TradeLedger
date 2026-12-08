# BUG REPORT MỞ RỘNG (v2.0) — BATCH-001: AUTHENTICATION, SESSION & RBAC

- **Đợt kiểm thử:** `BATCH-001 (Expanded v2.0)`
- **Môi trường phát hiện:** Staging (`https://dms-tradeledger-frontend-staging.onrender.com` / `https://dms-tradeledger-backend-staging.onrender.com/api`)
- **Ngày ghi nhận:** 2026-12-08
- **Ghi chú:** Toàn bộ 9 lỗi đợt 1 ([bugs.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/bugs.md)) đã được xác minh **PASS** trên Staging. Dưới đây là **6 lỗi mới** (`BUG-AUTH-010`..`015`) phát hiện nhờ mở rộng bộ kiểm thử theo 6 lớp Checklist Web & Decision Table.

---

## BUG-AUTH-010

- **Mã lỗi:** `BUG-AUTH-010` | **Test Case ID:** `TC-AUTH-E2E-026` | **Mức độ:** **Low** | **Loại:** Accessibility
- **1. Tên lỗi:** 3 thẻ `<label>` trong Modal Đổi mật khẩu thiếu thuộc tính `htmlFor`/`id`.
- **2. Mô tả chi tiết:** Người dùng click vào nhãn `"Mật khẩu hiện tại *"`, `"Mật khẩu mới *"`, `"Xác nhận mật khẩu mới *"` không tự focus vào ô nhập liệu tương ứng; trình đọc màn hình không liên kết được nhãn với input.
- **3. Điều kiện:** Đã đăng nhập bất kỳ vai trò nào và mở Modal `"ĐỔI MẬT KHẨU CÁ NHÂN"`.
- **4. Tái hiện:** Mở menu avatar → bấm `"Đổi mật khẩu"` → click vào chữ nhãn `"Mật khẩu hiện tại *"`.
- **5. Mong đợi:** Cả 3 `<label>` gắn `htmlFor` khớp `id` của 3 `<input>`.
- **6. Thực tế:** `0/3` label có `htmlFor`.
- **7. Nguyên nhân:** [DmsTopNav.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/components/Layout/DmsTopNav.jsx#L891-L920) chưa thêm `htmlFor`/`id`.
- **8. Hướng sửa:** Gắn `htmlFor="cp-old"`, `htmlFor="cp-new"`, `htmlFor="cp-confirm"` khớp `id` trên 3 `<input>`.
- **9. Bằng chứng:** [BUG-TC-AUTH-E2E-026-changepass-label-binding.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-026-changepass-label-binding.png)
- **10. Tái hiện:** 100%.

---

## BUG-AUTH-011

- **Mã lỗi:** `BUG-AUTH-011` | **Test Case ID:** `TC-AUTH-E2E-037` | **Mức độ:** **Medium** | **Loại:** Validation / Security
- **1. Tên lỗi:** Modal Đổi mật khẩu chấp nhận mật khẩu mới chỉ gồm khoảng trắng (`"      "` — 6 dấu cách) vượt qua kiểm tra client.
- **2. Mô tả chi tiết:** Hàm `handleChangePasswordSubmit` chỉ kiểm tra `newPassword.length < 6` mà không kiểm tra `newPassword.trim().length < 6`, khiến chuỗi 6 khoảng trắng lọt qua và gửi request lên `POST /api/auth/change-password`.
- **3. Điều kiện:** Đang mở Modal Đổi mật khẩu.
- **4. Tái hiện:** Nhập MK hiện tại hợp lệ, nhập 6 dấu cách cho MK mới và Xác nhận → bấm `"Cập nhật mật khẩu"`.
- **5. Mong đợi:** Bị chặn ngay tại client với thông báo mật khẩu mới không hợp lệ / không được chỉ chứa khoảng trắng; 0 request API.
- **6. Thực tế:** Client cho phép gửi request `POST /api/auth/change-password` với mật khẩu toàn khoảng trắng.
- **7. Nguyên nhân:** [DmsTopNav.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/components/Layout/DmsTopNav.jsx#L427-L430) thiếu kiểm tra `.trim()`.
- **8. Hướng sửa:** Kiểm tra `!newPassword.trim() || newPassword.trim().length < 6` ở cả Frontend (`DmsTopNav.jsx`) và Backend (`AuthService.changePassword`).
- **9. Bằng chứng:** [BUG-TC-AUTH-E2E-037-whitespace-newpass.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-037-whitespace-newpass.png)
- **10. Tái hiện:** 100%.

---

## BUG-AUTH-012

- **Mã lỗi:** `BUG-AUTH-012` | **Test Case ID:** `TC-AUTH-E2E-038` | **Mức độ:** **Medium** | **Loại:** Business Validation
- **1. Tên lỗi:** Modal Đổi mật khẩu không chặn mật khẩu mới trùng hệt mật khẩu hiện tại.
- **2. Mô tả chi tiết:** Khi người dùng nhập `newPassword === oldPassword` (cả 3 ô giống nhau), client không cảnh báo mà gửi thẳng lên API.
- **3. Điều kiện:** Đang mở Modal Đổi mật khẩu.
- **4. Tái hiện:** Nhập cùng một chuỗi `>= 6` ký tự vào cả 3 ô và bấm `"Cập nhật mật khẩu"`.
- **5. Mong đợi:** Báo lỗi `"Mật khẩu mới phải khác mật khẩu hiện tại"` ngay ở client, 0 request API.
- **6. Thực tế:** Cho phép gửi request lên API.
- **7. Nguyên nhân:** [DmsTopNav.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/components/Layout/DmsTopNav.jsx#L421-L435) thiếu guard `if (newPassword === oldPassword)`.
- **8. Hướng sửa:** Bổ sung kiểm tra `newPassword === oldPassword` ở cả Frontend và Backend.
- **9. Bằng chứng:** [BUG-TC-AUTH-E2E-038-same-old-new-pass.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-038-same-old-new-pass.png)
- **10. Tái hiện:** 100%.

---

## BUG-AUTH-013

- **Mã lỗi:** `BUG-AUTH-013` | **Test Case ID:** `TC-AUTH-E2E-042` | **Mức độ:** **Medium** | **Loại:** UX / State Hygiene
- **1. Tên lỗi:** Đóng Modal Đổi mật khẩu bằng `Hủy` / `X` / `Esc` rồi mở lại vẫn giữ nguyên mật khẩu cũ đã nhập và thông báo lỗi cũ.
- **2. Mô tả chi tiết:** Khi người dùng nhập dở mật khẩu hoặc gặp thông báo lỗi rồi bấm `Hủy` đóng modal, lần mở lại kế tiếp 3 ô mật khẩu và hộp cảnh báo lỗi cũ vẫn còn nguyên, gây khó chịu và rủi ro rò rỉ input trên máy dùng chung.
- **3. Điều kiện:** Đang mở Modal Đổi mật khẩu.
- **4. Tái hiện:** Nhập mật khẩu sai khớp → bấm Lưu để hiện lỗi → bấm `Hủy` → mở lại `"Đổi mật khẩu"`.
- **5. Mong đợi:** Cả 3 ô input trống rỗng và không còn thông báo lỗi cũ.
- **6. Thực tế:** Ô input vẫn chứa chuỗi cũ (`"stale_old"`) và `.dms-pass-alert.error` vẫn hiển thị.
- **7. Nguyên nhân:** [DmsTopNav.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/components/Layout/DmsTopNav.jsx#L875-L929) chỉ gọi `setIsChangePassOpen(false)` mà không reset state.
- **8. Hướng sửa:** Tạo hàm `closeChangePassModal()` reset `oldPassword`, `newPassword`, `confirmPassword`, `passAlert` và gọi ở mọi điểm đóng (`Hủy`, `X`, backdrop, `Esc`).
- **9. Bằng chứng:** [BUG-TC-AUTH-E2E-042-changepass-stale-state.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-042-changepass-stale-state.png)
- **10. Tái hiện:** 100%.

---

## BUG-AUTH-014

- **Mã lỗi:** `BUG-AUTH-014` | **Test Case ID:** `TC-AUTH-E2E-045` | **Mức độ:** **Medium** | **Loại:** UI / Data Integrity
- **1. Tên lỗi:** Modal `"Hồ sơ cá nhân"` của tài khoản `ADMIN` (HQ) hiển thị sai mã cứng `"INK.AD.NPP-TEST.01"` ở mục Nhà phân phối.
- **2. Mô tả chi tiết:** Tài khoản `ADMIN` trực thuộc Công ty chủ quản (HQ, `distributor = null`), nhưng khi mở Modal `"Hồ sơ cá nhân"` dòng `Nhà phân phối:` lại hiển thị chuỗi hardcode `"INK.AD.NPP-TEST.01"` gây hiểu nhầm nghiêm trọng về phạm vi dữ liệu.
- **3. Điều kiện:** Đăng nhập tài khoản `ADMIN`.
- **4. Tái hiện:** Click avatar góc phải → bấm `"Hồ sơ cá nhân"` → xem dòng `"Nhà phân phối:"`.
- **5. Mong đợi:** Hiển thị `"Công ty chủ quản (Toàn hệ thống)"` (hoặc `"Công ty chủ quản (HQ)"`).
- **6. Thực tế:** Hiển thị `"INK.AD.NPP-TEST.01"`.
- **7. Nguyên nhân:** [DmsTopNav.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/components/Layout/DmsTopNav.jsx#L847) viết cứng fallback `|| 'INK.AD.NPP-TEST.01'`.
- **8. Hướng sửa:** Đổi fallback thành `currentUser?.distributor?.name || (isAdmin ? 'Công ty chủ quản (Toàn hệ thống)' : 'Chưa gán NPP')`.
- **9. Bằng chứng:** [BUG-TC-AUTH-E2E-045-admin-profile-hardcoded-npp.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-045-admin-profile-hardcoded-npp.png)
- **10. Tái hiện:** 100%.

---

## BUG-AUTH-015

- **Mã lỗi:** `BUG-AUTH-015` | **Test Case ID:** `TC-AUTH-E2E-048` | **Mức độ:** **Low** | **Loại:** UI RBAC Hygiene
- **1. Tên lỗi:** Menu Dropdown tài khoản của các vai trò non-ADMIN (`DRIVER`, `SALES`, `ACCOUNTANT`, `WAREHOUSE_KEEPER`) vẫn hiển thị nút `"Phân quyền (Roles)"`.
- **2. Mô tả chi tiết:** Mục `"Phân quyền (Roles)"` điều hướng tới `/admin/roles-permissions` (chỉ dành cho `ADMIN`), nhưng lại hiển thị công khai trong menu avatar của cả tài xế `DRIVER`, khiến người dùng bấm vào bị văng màn hình `403`.
- **3. Điều kiện:** Đăng nhập vai trò non-ADMIN (ví dụ `NVGH001`).
- **4. Tái hiện:** Click avatar góc trên bên phải → quan sát danh sách menu.
- **5. Mong đợi:** Chỉ hiển thị mục `"Phân quyền (Roles)"` khi `isAdmin === true` (hoặc có quyền `users_roles:manage`).
- **6. Thực tế:** Nút `"Phân quyền (Roles)"` vẫn hiển thị với `DRIVER`.
- **7. Nguyên nhân:** [DmsTopNav.jsx](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/frontend/src/components/Layout/DmsTopNav.jsx#L676-L685) thiếu điều kiện `{isAdmin && (...)}`.
- **8. Hướng sửa:** Bọc nút `"Phân quyền (Roles)"` trong điều kiện `{isAdmin && (...)}`.
- **9. Bằng chứng:** [BUG-TC-AUTH-E2E-048-nonadmin-sees-roles-menu.png](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/screenshots/BUG-TC-AUTH-E2E-048-nonadmin-sees-roles-menu.png)
- **10. Tái hiện:** 100%.

