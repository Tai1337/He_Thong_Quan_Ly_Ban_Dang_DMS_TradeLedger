# Bộ Test Case Mở Rộng — BATCH-001: Module 1 — Authentication, Session & RBAC

- **Dự án:** DMS-NPP TradeLedger
- **Phiên bản tài liệu:** `v2.0 (Expanded)` — Áp dụng chuẩn 6 lớp Kiểm thử Website (Anh Tester Checklist) + Bảng Quyết định (Decision Table) + Tách biệt thư mục `api/` và `e2e/`
- **Môi trường đối chiếu Staging:**
  - Frontend: `https://dms-tradeledger-frontend-staging.onrender.com`
  - Backend: `https://dms-tradeledger-backend-staging.onrender.com/api`
- **Cấu trúc phân tách Automation:**
  - `testing/automation/playwright/tests/batch-001/authentication/api/` (`13` API TCs)
  - `testing/automation/playwright/tests/batch-001/authentication/e2e/` (`62` E2E TCs — tách theo `auth-login`, `auth-change-password`, `auth-session-profile`, `auth-rbac`)
- **An toàn dữ liệu Staging:** Tuyệt đối không ghi đè mật khẩu thật của bất kỳ tài khoản Staging nào. Nhánh đổi mật khẩu thành công / khoảng trắng / trùng mật khẩu cũ được mock bằng `page.route()` tại `POST **/api/auth/change-password`.

---

## BƯỚC 1: PHÂN TÍCH MÃ NGUỒN & ĐỐI CHIẾU GIAO DIỆN STAGING (MỞ RỘNG THEO CHECKLIST WEB)

### 1.1. Phạm vi Unit Test hiện có trên CI/CD (Không lặp lại)
- `auth.service.spec.ts` & `jwt.strategy.spec.ts` đã kiểm thử logic đơn vị của `login`, `refreshTokens`, `logout`, `changePassword`, `validate`. Bộ mở rộng này tập trung hoàn toàn vào **tương tác UI/Form thực tế, Decision Table trên trình duyệt, Checklist Web (Default State, Keyboard/Focus, XSS, Double-Click, State Hygiene, Browser Actions), HTTP Contract & RBAC đa vai trò**.

### 1.2. Các điểm rủi ro & bất đồng bộ mới phát hiện khi soi mã nguồn theo chuẩn 6 lớp Web
1. **[`DmsTopNav.jsx` L891–920 — Modal Đổi mật khẩu] State cũ không được xóa khi đóng modal (`Hủy` / `X` / `Esc` / click nền):**
   - `setIsChangePassOpen(false)` không reset `oldPassword`, `newPassword`, `confirmPassword`, `passAlert`. Khi mở lại modal, dữ liệu mật khẩu cũ vừa nhập và thông báo lỗi cũ vẫn còn lưu nguyên!
2. **[`DmsTopNav.jsx` L891–920 — Accessibility & UX Modal Đổi mật khẩu]:**
   - 3 thẻ `<label>` không có `htmlFor`/`id` gắn với `<input>` (bấm vào nhãn không focus vào ô nhập).
   - Không có nút ẩn/hiện mật khẩu (icon con mắt), không có `minLength={6}` trên input.
3. **[`DmsTopNav.jsx` L421–435 — Business Validation Đổi mật khẩu]:**
   - Không kiểm tra mật khẩu mới chỉ gồm khoảng trắng (`"      "` dài 6 ký tự vượt qua `newPassword.length < 6`!).
   - Không chặn trường hợp mật khẩu mới trùng hệt mật khẩu hiện tại (`newPassword === oldPassword`).
4. **[`DmsTopNav.jsx` L847 — Modal Hồ sơ cá nhân (`ADMIN` HQ)]:**
   - Dòng `Nhà phân phối:` viết `{currentUser?.distributor?.name || 'INK.AD.NPP-TEST.01'}` → tài khoản `ADMIN` (HQ, `distributor: null`) bị hiển thị sai thành mã cứng `'INK.AD.NPP-TEST.01'` thay vì `'Công ty chủ quản (HQ)'`!
5. **[`DmsTopNav.jsx` L676–685 — Menu User Dropdown cho non-ADMIN]:**
   - Nút `"Phân quyền (Roles)"` (dẫn tới `/admin/roles-permissions`) hiển thị cho **mọi vai trò** (`ACCOUNTANT`, `SALES`, `DRIVER`, `WAREHOUSE_KEEPER`), không ẩn theo quyền `ADMIN` → người dùng bấm vào bị văng trang `403`.
6. **[`Login.jsx` L31 — Khoảng trắng trên Form Login]:**
   - Kiểm tra `if (username && password)` không `.trim()` trước khi gửi API; nếu người dùng nhập `"   "` cho cả 2 ô sẽ gửi request lên Backend thay vì chặn ngay ở client.
   - *(Lưu ý môi trường Staging: nhánh `test` `3eb46dc` đã sửa các lỗi `BUG-AUTH-001..009`, tuy nhiên nếu PR `test -> main` chưa được merge lên Staging thì các ca kiểm thử trên Staging vẫn sẽ bắt đúng trạng thái thực tế của Staging.)*

---

## BƯỚC 2: DANH SÁCH TEST CASE CHI TIẾT MỞ RỘNG (75 TEST CASES AUTOMATION + 1 CI UNIT)

### Phân bổ tổng quan
| Nhóm / File Spec | Thư mục | Số TC | Kỹ thuật áp dụng |
| --- | --- | :---: | --- |
| Auth Core API, Rotation, Boundary & Data Integrity | `api/auth-core.api.spec.ts` | **13** | Black-box, White-box, BVA, Security |
| Login UI: Default State, Decision Table, XSS, Keyboard, Double-Click, Remember, Forgot, Responsive | `e2e/auth-login.e2e.spec.ts` | **24** | 6 lớp Checklist Web + Decision Table (Data-Driven) |
| Đổi mật khẩu: Default State, Decision Table 3×3+ (12 ca), Keyboard & State Reset | `e2e/auth-change-password.e2e.spec.ts` | **18** | Decision Table đầy đủ + State Hygiene + Double-Click |
| Session, Profile Modal, Header Quick Search (`Ctrl+K`), Browser `F5`/`Back`/Cookie, Single-Device & Errors | `e2e/auth-session-profile.e2e.spec.ts` | **14** | Combined E2E + Browser Actions + Resilience |
| Ma trận Phân quyền RBAC (Anonymous + 5 vai trò + Cô lập đa NPP) | `e2e/auth-rbac.e2e.spec.ts` | **6** | Authorization Matrix |
| **Tổng Automation Playwright (`BATCH-001`)** | `api/` (13) + `e2e/` (62) | **75** | **100% nguyên tử, cô lập lỗi rõ ràng** |

---

### PHẦN A: KIỂM THỬ API (`api/auth-core.api.spec.ts`) — 13 Test Cases

| ID | Tên Test Case | Loại | Ưu tiên | Dữ liệu / Điều kiện | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-AUTH-B1-006` | Refresh Token Rotation & phát hiện tái sử dụng token cũ (`>72` bytes JWT) | Hộp trắng (Security) | P0 | Login `DRIVER`, đợi 1.2s, rotate 1 lần, gửi lại token cũ | Rotate trả `200` token mới khác token cũ; tái sử dụng token cũ trả `401` & thu hồi toàn bộ phiên |
| `TC-AUTH-B1-008` | Đăng nhập API thành công với khoảng trắng đầu/cuối ở `username` | Hộp đen (EP) | P1 | `username: "   NVBH001   "` | HTTP `200`, `user.username === 'NVBH001'` |
| `TC-AUTH-B1-009` | Đăng nhập API thành công bằng `email` thay cho `username` | Hộp đen (Alt flow) | P1 | `email: "an.nguyen@dms.vn"` | HTTP `200`, `roleCode === 'SALES'` |
| `TC-AUTH-B1-010` | Đồng nhất schema giữa `/api/login` và `/api/auth/login` | Hộp trắng (Contract) | P1 | Login `DRIVER` qua 2 alias | Cả 2 trả `200`, đủ `accessToken`, `refreshToken`, `expiresIn: 900` |
| `TC-AUTH-B1-017` | Refresh Token rỗng hoặc giả mạo bị từ chối `401` | Hộp đen (Negative) | P0 | `{}` và `invalid.jwt.token` | Cả 2 trả `401` |
| `TC-AUTH-B1-018` | Sau `POST /api/auth/logout`, refresh token cũ bị thu hồi (`401`) | Hộp đen (Session) | P0 | Login → Logout → Refresh token cũ | Logout `200`; Refresh trả `401` |
| `TC-AUTH-B1-019` | Biên Login API: body rỗng `{}` và chuỗi toàn khoảng trắng | Hộp đen (BVA/Null) | P1 | `{}` và `{ username: "   ", password: "   " }` | Trả `400`/`401`, không `500` |
| `TC-AUTH-B1-020` | Biên Login API: sai kiểu dữ liệu JSON (`number`/`boolean`/`object`/`array`) | Hộp trắng (Type) | P0 | `{ username: 12345, password: true }` | Trả `400`/`401`, không crash `500` |
| `TC-AUTH-B1-021` | Biên Login API: chuỗi siêu dài `500` ký tự & SQL Injection | Hộp trắng (Security) | P1 | `'a'.repeat(500)` & `' OR '1'='1' -- ` | Trả `400`/`401`, không crash `500` |
| `TC-AUTH-B1-022` | Biên Change Password API: payload rỗng `{}` và sai kiểu | Hộp trắng (BVA/Type) | P0 | `{}` và `{ oldPassword: 123, newPassword: null }` | Trả `400`/`401`, không crash `500` |
| `TC-AUTH-B1-031` | Bảo mật response `/api/auth/login` & `/api/auth/me` không rò rỉ hash | Hộp trắng (Security) | P0 | Kiểm tra keys response `login` & `me` | Không chứa `passwordHash`, `refreshTokenHash` |
| `TC-AUTH-B1-033` | Nhất quán trường `email` & hồ sơ giữa `/api/auth/login` và `/api/auth/me` | Hộp trắng (Integrity) | P1 | Tài khoản `SALES` (`an.nguyen@dms.vn`) | `me.email === login.user.email` |
| `TC-AUTH-API-038` | Cô lập dữ liệu đa NPP (IDOR): `KETOAN001` (NPP 1) truyền `?distributorId=2` trên `/sales-orders` | Phân quyền (IDOR) | P0 | JWT `KETOAN001` gọi `?distributorId=2` | 0 bản ghi của NPP 2 bị rò rỉ (hoặc `403`) |

---

### PHẦN B: KIỂM THỬ E2E MỞ RỘNG (`e2e/`) — 62 Test Cases

#### B.1. Trang Đăng nhập (`/login`) — `e2e/auth-login.e2e.spec.ts` (24 Test Cases)

| ID | Tên Test Case | Lớp Checklist / Kỹ thuật | Ưu tiên | Điều kiện & Dữ liệu | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-AUTH-E2E-001` | Hiển thị mặc định `/login`: tiêu đề, logo, 2 ô input, dấu `*` bắt buộc, placeholder, checkbox mặc định bỏ chọn, mật khẩu ẩn `password` | Lớp 1 (Default State) | P0 | Truy cập `/login` sạch | Đủ dấu `*`, placeholder đúng, `rememberMe` unchecked, `password` type=`password`, `username` đang focus |
| `TC-AUTH-E2E-002` | Accessibility `<label htmlFor>`: bấm vào nhãn `"Tên đăng nhập / Email"` và `"Mật khẩu"` focus đúng vào input | Lớp 1 (Label Binding) | P1 | Click vào `<label>` | Input tương ứng nhận focus (`getByLabel` khớp) |
| `TC-AUTH-E2E-003` | Toggle ẩn/hiện mật khẩu (icon con mắt) chuyển đổi qua lại `password` ↔ `text` | Lớp 1 (Password Control) | P1 | Nhập `"Secret123"`, click `.password-toggle` 2 lần | Lần 1 đổi thành `type="text"`, lần 2 quay lại `type="password"` |
| `TC-AUTH-E2E-004` | Decision Table Login [1/8]: Bỏ trống cả Username & Password | Lớp 2 (Decision Table) | P0 | `user=""`, `pass=""` | HTML5 chặn submit (`checkValidity()===false`), 0 request `/api/login` |
| `TC-AUTH-E2E-005` | Decision Table Login [2/8]: Nhập Username hợp lệ, bỏ trống Password | Lớp 2 (Decision Table) | P0 | `user="NVGH001"`, `pass=""` | HTML5 chặn tại ô Password, 0 request |
| `TC-AUTH-E2E-006` | Decision Table Login [3/8]: Bỏ trống Username, nhập Password | Lớp 2 (Decision Table) | P0 | `user=""`, `pass="123456"` | HTML5 chặn tại ô Username, 0 request |
| `TC-AUTH-E2E-007` | Decision Table Login [4/8]: Nhập toàn khoảng trắng ở Username & Password | Lớp 3 (Whitespace) | P1 | `user="     "`, `pass="     "` | Bị từ chối sạch (chặn ở client hoặc 401), vẫn ở `/login`, không 500 |
| `TC-AUTH-E2E-008` | Decision Table Login [5/8]: Tài khoản đúng nhưng sai mật khẩu | Lớp 2 (Decision Table) | P0 | `user="NVGH001"`, `pass="wrong_pass_999"` | HTTP 401, hiện `"Tài khoản hoặc mật khẩu không chính xác"`, không lưu token |
| `TC-AUTH-E2E-009` | Decision Table Login [6/8]: Tài khoản không tồn tại (chống User Enumeration) | Lớp 2 (Decision Table) | P0 | `user="ghost_999@dms.vn"`, `pass="wrong_999"` | HTTP 401, thông báo lỗi giống hệt ca sai mật khẩu |
| `TC-AUTH-E2E-010` | Decision Table Login [7/8]: Đăng nhập thành công bằng `username` + khoảng trắng đầu/cuối | Lớp 3 (Leading/Trailing Space) | P1 | `user="  NVGH001  "`, `pass=<đúng>` | HTTP 200, đăng nhập thành công, rời khỏi `/login` |
| `TC-AUTH-E2E-011` | Decision Table Login [8/8]: Đăng nhập thành công bằng `email` thay cho `username` | Lớp 2 (Decision Table) | P1 | `user="an.nguyen@dms.vn"`, `pass=<đúng>` | HTTP 200, vào trang chủ với vai trò `SALES` |
| `TC-AUTH-E2E-012` | Đăng nhập `ADMIN` hợp lệ & xác minh gọi đúng Backend Staging, lưu `access_token` | Lớp 5 (Core E2E) | P0 | Tài khoản `ADMIN` | HTTP 200, redirect `/`, `localStorage.current_user.roleCode === 'ADMIN'` |
| `TC-AUTH-E2E-013` | Đăng nhập `WAREHOUSE_KEEPER` tự động điều hướng sang `/warehouse` | Lớp 5 (Role Redirect) | P0 | Tài khoản `THUKHO001` | Redirect thẳng tới `/warehouse` |
| `TC-AUTH-E2E-014` | Textbox XSS & HTML Injection (`<script>alert(1)</script>`, `<html>abc</html>`) không thực thi mã độc | Lớp 3 (XSS / Special) | P0 | Nhập XSS payload vào Username & submit | 0 browser `dialog` (`alert`) xuất hiện, không vỡ DOM, trả lỗi 401 an toàn |
| `TC-AUTH-E2E-015` | Textbox Ký tự đặc biệt (`@~!#$%^&*()`) & Chuỗi siêu dài (`255` ký tự) không làm vỡ giao diện | Lớp 3 (BVA / Special) | P2 | Nhập 255 ký tự + ký tự đặc biệt | Layout card không tràn ngang, submit trả 401 an toàn |
| `TC-AUTH-E2E-016` | Thao tác bàn phím: Copy/Paste (`Ctrl+C`/`Ctrl+V`) vào ô Username hoạt động bình thường | Lớp 4 (Keyboard) | P2 | Nhập text, `Control+A` -> `Control+C` -> xóa -> `Control+V` | Giá trị dán khớp chính xác chuỗi ban đầu |
| `TC-AUTH-E2E-017` | Điều hướng bàn phím `Tab` và `Shift+Tab` di chuyển đúng thứ tự qua các control trên form Login | Lớp 4 (Keyboard Tab) | P2 | Focus `username`, nhấn `Tab` tuần tự, sau đó `Shift+Tab` | Thứ tự hợp lý: `username` → `password` → `remember` → `forgot` → `submit` (bỏ qua icon mắt `tabIndex=-1`) |
| `TC-AUTH-E2E-018` | Nhấn phím `Enter` tại ô mật khẩu tự động submit form đăng nhập | Lớp 4 (Keyboard Enter) | P1 | Nhập tài khoản hợp lệ, nhấn `Enter` | Gửi `POST /api/login` và đăng nhập thành công |
| `TC-AUTH-E2E-019` | Nút Đăng nhập chuyển Loading & `disabled` khi đang xử lý (chống Double-Click gửi trùng API) | Lớp 4 (Double-Click) | P1 | Mock `/api/login` chậm `600ms`, click submit liên tiếp 2 lần | Nút đổi thành `"Đang xác thực..."` và `disabled`; chỉ đúng **1 request** được gửi |
| `TC-AUTH-E2E-020` | Checkbox `"Ghi nhớ đăng nhập"`: click label để bật/tắt & tự điền lại username sau đăng xuất/F5 | Lớp 4 (Remember Me) | P1 | Tick `"Ghi nhớ đăng nhập"` -> login -> logout -> mở `/login` | Ô username tự điền sẵn tài khoản đã ghi nhớ; bỏ tick -> đăng nhập lại -> không còn lưu |
| `TC-AUTH-E2E-021` | Modal `"Quên mật khẩu?"`: mở hộp thoại hướng dẫn, đóng bằng nút `X`, nút `"Đã hiểu"` & phím `Esc` | Lớp 4 (Modal Controls) | P1 | Bấm `"Quên mật khẩu?"` | Mở modal hỗ trợ, đóng sạch bằng cả 3 cách (`X`, `"Đã hiểu"`, `Esc`) |
| `TC-AUTH-E2E-022` | Nút `F5` (Refresh) khi đang nhập dở trên `/login` không giữ lại mật khẩu trong DOM | Lớp 4 (Browser F5) | P2 | Nhập mật khẩu chưa submit → `page.reload()` | Ô mật khẩu trống rỗng sau F5 (đảm bảo bảo mật) |
| `TC-AUTH-E2E-023` | Responsive trang `/login` trên Desktop (`1440×900`) & Mobile (`390×844`) | Lớp 1 (Responsive) | P2 | 2 viewport `1440×900` và `390×844` | `scrollWidth <= innerWidth`, mọi nút & input hiển thị rõ |
| `TC-AUTH-E2E-024` | Kiểm tra hình ảnh Logo & Broken Links trên `/login` | Lớp 1 (Media/Links) | P2 | Kiểm tra `img.complete && naturalWidth > 0` | Logo hiển thị hợp lệ không gãy ảnh |

#### B.2. Modal Đổi mật khẩu (Decision Table 3×3+ & State Hygiene) — `e2e/auth-change-password.e2e.spec.ts` (18 Test Cases)

| ID | Tên Test Case | Lớp Checklist / Kỹ thuật | Ưu tiên | Tổ hợp (MK hiện tại / MK mới / Xác nhận) | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-AUTH-E2E-025` | Trạng thái mặc định Modal Đổi mật khẩu: tiêu đề, 3 dấu `*`, 3 ô `type="password"` trống, nút `Hủy` & `Cập nhật mật khẩu` | Lớp 1 (Default State) | P0 | Mở modal từ menu người dùng | Đủ 3 ô ẩn mật khẩu `type="password"`, trống mặc định, nhãn có `*` |
| `TC-AUTH-E2E-026` | Accessibility Modal Đổi mật khẩu: kiểm tra `<label htmlFor>` gắn với 3 ô input | Lớp 1 (Label Binding) | P2 | Click nhãn `"Mật khẩu hiện tại *"` | Ô input tương ứng được focus *(bắt bug thiếu `htmlFor`/`id`)* |
| `TC-AUTH-E2E-027` | Decision Table [1/12]: **Rỗng** MK hiện tại + MK mới hợp lệ + Xác nhận khớp | Lớp 2 (Decision Table) | P0 | `""` / `"NewPass123"` / `"NewPass123"` | HTML5 `required` chặn submit tại ô 1, **0 request API** |
| `TC-AUTH-E2E-028` | Decision Table [2/12]: MK hiện tại đúng + **Rỗng** MK mới + **Rỗng** Xác nhận | Lớp 2 (Decision Table) | P0 | `"123456"` / `""` / `""` | HTML5 `required` chặn submit tại ô 2, **0 request API** |
| `TC-AUTH-E2E-029` | Decision Table [3/12]: MK hiện tại đúng + MK mới hợp lệ + **Rỗng** Xác nhận | Lớp 2 (Decision Table) | P0 | `"123456"` / `"NewPass123"` / `""` | HTML5 `required` chặn submit tại ô 3, **0 request API** |
| `TC-AUTH-E2E-030` | Decision Table [4/12]: **Rỗng** MK hiện tại + MK mới hợp lệ + Xác nhận **sai** | Lớp 2 (Decision Table) | P1 | `""` / `"NewPass123"` / `"DiffPass123"` | HTML5 `required` chặn tại ô 1, **0 request API** |
| `TC-AUTH-E2E-031` | Decision Table [5/12]: MK hiện tại **sai** + MK mới hợp lệ + Xác nhận **không khớp** | Lớp 2 (Decision Table) | P0 | `"wrong_old"` / `"NewPass123"` / `"DiffPass123"` | Báo lỗi client `"Mật khẩu xác nhận không khớp"`, **0 request API** |
| `TC-AUTH-E2E-032` | Decision Table [6/12]: MK hiện tại **đúng** + MK mới hợp lệ + Xác nhận **không khớp** | Lớp 2 (Decision Table) | P0 | `"123456"` / `"NewPass123"` / `"DiffPass123"` | Báo lỗi client `"Mật khẩu xác nhận không khớp"`, **0 request API** |
| `TC-AUTH-E2E-033` | Decision Table [7/12]: MK hiện tại **sai** + MK mới **ngắn (`5` ký tự)** + Xác nhận khớp ngắn | Lớp 2 + Biên `<6` | P0 | `"wrong_old"` / `"12345"` / `"12345"` | Báo lỗi client `"Mật khẩu mới phải có ít nhất 6 ký tự"`, **0 request API** |
| `TC-AUTH-E2E-034` | Decision Table [8/12]: MK hiện tại **đúng** + MK mới **ngắn (`5` ký tự)** + Xác nhận khớp ngắn | Lớp 2 + Biên `<6` | P0 | `"123456"` / `"12345"` / `"12345"` | Báo lỗi client `"Mật khẩu mới phải có ít nhất 6 ký tự"`, **0 request API** |
| `TC-AUTH-E2E-035` | Decision Table [9/12]: MK hiện tại **đúng** + MK mới **ngắn (`5` ký tự)** + Xác nhận **khác** (`54321`) | Lớp 2 (Priority) | P1 | `"123456"` / `"12345"` / `"54321"` | Báo lỗi client rõ ràng (không khớp / độ dài), **0 request API** |
| `TC-AUTH-E2E-036` | Decision Table [10/12]: MK hiện tại **sai** + MK mới **đúng (`>=6`)** + Xác nhận **khớp** (API thật Staging) | Lớp 2 (Server Reject) | P0 | `"wrong_old_999"` / `"TempPass123"` / `"TempPass123"` | API trả `400`, hiện lỗi trong modal và **KHÔNG đăng xuất** người dùng về `/login` |
| `TC-AUTH-E2E-037` | Decision Table [11/12]: MK hiện tại đúng + MK mới **toàn khoảng trắng (`"      "`, 6 spaces)** + Xác nhận khớp | Lớp 3 (Whitespace) | P1 | `"123456"` / `"      "` / `"      "` (mock chặn ghi Staging) | Phải chặn ở client (không cho gửi mật khẩu toàn khoảng trắng) *(bắt bug thiếu `.trim()`!)* |
| `TC-AUTH-E2E-038` | Decision Table [12/12]: MK hiện tại đúng + MK mới **trùng hệt MK cũ** + Xác nhận khớp | Lớp 2 (Business Rule) | P1 | `"123456"` / `"123456"` / `"123456"` (mock chặn ghi Staging) | Phải cảnh báo mật khẩu mới không được trùng mật khẩu hiện tại *(bắt bug thiếu check trùng!)* |
| `TC-AUTH-E2E-039` | Đổi mật khẩu thành công (Mock `200` delay `500ms`): Loading/Disable chống Double-Click + Toast thành công + Xóa trống input | Lớp 4 + 5 (Happy & Double-Click) | P0 | `"123456"` / `"NewPass@2026"` / `"NewPass@2026"` | Nút chuyển `"Đang lưu..."` & `disabled`, chỉ gửi **1 request** với đúng payload, hiện `"Đổi mật khẩu thành công!"` |
| `TC-AUTH-E2E-040` | Lỗi HTTP 500 từ API Đổi mật khẩu (Mock `500`): hiển thị lỗi trong modal & mở khóa nút bấm lại | Lớp 6 (Error Handling) | P1 | Mock `500` trả `{ message: "..." }` | Hiện `.dms-pass-alert.error`, không đóng modal, nút bấm lại được |
| `TC-AUTH-E2E-041` | Điều hướng bàn phím `Tab` qua 3 ô input và đóng modal bằng `Esc` | Lớp 4 (Keyboard) | P2 | `Tab` tuần tự 3 ô → `Esc` | Focus dịch chuyển đúng thứ tự 3 ô, bấm `Esc` đóng modal |
| `TC-AUTH-E2E-042` | State Hygiene: Nhập dữ liệu lỗi rồi bấm `Hủy`/`X` đóng modal → mở lại modal phải **xóa sạch input & alert cũ** | Lớp 4 (State Hygiene) | P1 | Nhập mismatch gây alert → bấm `Hủy` → mở lại `"Đổi mật khẩu"` | 3 ô input phải trống và không còn alert lỗi cũ *(bắt bug không reset state khi đóng modal!)* |

#### B.3. Session, Hồ sơ, Header (`Ctrl+K`), Trình duyệt & Xử lý lỗi — `e2e/auth-session-profile.e2e.spec.ts` (14 Test Cases)

| ID | Tên Test Case | Lớp Checklist / Kỹ thuật | Ưu tiên | Điều kiện & Dữ liệu | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-AUTH-B1-003` | Đã đăng nhập truy cập lại `/login` tự redirect đúng trang chủ (`ADMIN` → `/`, `WAREHOUSE_KEEPER` → `/warehouse`) | Lớp 5 (Route Guard) | P0 | Đã login 2 vai trò | Không ở lại `/login` |
| `TC-AUTH-B1-004` | Bấm `F5` (Refresh) trang sau đăng nhập gọi `GET /api/auth/me` duy trì phiên | Lớp 4 (Browser F5) | P0 | Đang ở `/` → `reload()` | `/api/auth/me` trả `200`, vẫn đăng nhập |
| `TC-AUTH-B1-005` | Xem Hồ sơ cá nhân & Đăng xuất sạch (`POST /api/auth/logout`, xóa `localStorage`) | Lớp 5 (Logout) | P0 | Menu user → Hồ sơ → Đăng xuất | Logout `200`, về `/login`, `access_token` & `current_user` bằng `null` |
| `TC-AUTH-E2E-043` | Bấm nút **Back** của trình duyệt sau khi Đăng xuất không quay lại được màn hình nội bộ | Lớp 4 (Browser Back) | P0 | Login → Logout → `page.goBack()` | Vẫn bị giữ ở `/login`, không lộ dữ liệu |
| `TC-AUTH-E2E-044` | Xóa `localStorage` & `cookies` khi đang mở trang → F5 chuyển ngay về `/login` | Lớp 4 (Cookie/Session) | P0 | Clear storage + cookies → `reload()` | Redirect về `/login` |
| `TC-AUTH-B1-032` | Chống giả mạo `localStorage` (`fake ADMIN` + `fake JWT`) khi vào `/admin/users` | Lớp 6 (Security) | P0 | Ghi fake token/user → vào `/admin/users` | Redirect về `/login` và xóa sạch storage giả |
| `TC-AUTH-E2E-045` | Modal `"Hồ sơ cá nhân"` của tài khoản `ADMIN` (HQ): hiển thị đúng tên/email/vai trò và **không hiển thị cứng `'INK.AD.NPP-TEST.01'`** | Lớp 1 + Data Integrity | P1 | Login `ADMIN` → mở `"Hồ sơ cá nhân"` | Tên/Vai trò đúng; mục Nhà phân phối không hiển thị sai mã cứng `'INK.AD.NPP-TEST.01'` *(bắt bug L847 `DmsTopNav.jsx`!)* |
| `TC-AUTH-E2E-046` | Từ Modal `"Hồ sơ cá nhân"`, bấm nút `"Đổi mật khẩu"` chuyển mượt sang Modal Đổi mật khẩu | Lớp 5 (Combined UI) | P2 | Mở Hồ sơ → bấm `"Đổi mật khẩu"` | Modal Hồ sơ đóng, Modal Đổi mật khẩu mở |
| `TC-AUTH-E2E-047` | Phím tắt `Ctrl+K` (Quick Search): mở tìm kiếm nhanh, lọc từ khóa có/không kết quả & đóng bằng `Esc` | Lớp 4 (Keyboard Ctrl+K) | P2 | Nhấn `Control+k`, nhập `"Người dùng"`, nhập `"___none___"`, nhấn `Esc` | Hiện kết quả khớp, hiện empty state khi không khớp, `Esc` đóng modal |
| `TC-AUTH-E2E-048` | Menu Dropdown tài khoản của non-ADMIN (`DRIVER`) **không được hiển thị mục `"Phân quyền (Roles)"`** (dẫn tới trang cấm 403) | Lớp 6 (UI RBAC Hygiene) | P1 | Login `DRIVER` → mở menu avatar góc phải | Không hiển thị nút `"Phân quyền (Roles)"` *(bắt bug L676 `DmsTopNav.jsx`!)* |
| `TC-AUTH-B1-007` | Single-Device Login (`FORCE_LOGOUT` qua Socket.IO): phiên 2 đăng nhập đá phiên 1 về `/login` với cảnh báo đúng loại | Lớp 5 (Realtime E2E) | P0 | 2 context song song cùng `NVGH001` | Phiên 1 về `/login`, toast cảnh báo (không phải màu xanh `"Thành công"`), phiên 2 vẫn sống |
| `TC-AUTH-B1-034` | Error Handling: API `/api/login` trả `500` hiển thị lỗi & mở khóa nút submit | Lớp 6 (Error 500) | P1 | Mock `/api/login` trả `500` | Hiện thông báo lỗi, nút submit bật lại |
| `TC-AUTH-B1-035` | Error Handling: Mất kết nối mạng khi submit `/login` giữ nguyên username đã nhập | Lớp 6 (Offline) | P1 | `route.abort('failed')` | Hiện `.error-message`, giữ nguyên `NVGH001` |
| `TC-AUTH-B1-036` | Error Handling: Gặp `401` phiên hết hạn + `/auth/refresh` trả `401` tự đăng xuất về `/login` | Lớp 6 (Token Expiry) | P0 | Mock API & `/auth/refresh` trả `401` | Tự đá về `/login`, xóa sạch token |

#### B.4. Ma trận Phân quyền UI Đa vai trò (RBAC) — `e2e/auth-rbac.e2e.spec.ts` (6 Test Cases)

| ID | Tên Test Case | Lớp | Ưu tiên | Dữ liệu | Kết quả mong đợi |
| --- | --- | --- | :---: | --- | --- |
| `TC-AUTH-B1-025` | Chặn truy cập ẩn danh trên 6 route bảo vệ (`/`, `/sales/...`, `/purchase/...`, `/inventory/...`, `/admin/users`, `/warehouse`) và 3 API bảo vệ | Lớp 6 (RBAC) | P0 | Anonymous | 6/6 route về `/login`, 3/3 API trả `401` |
| `TC-AUTH-B1-026` | Ma trận RBAC vai trò `SALES` (`NVBH001`) trên UI & API Admin | Lớp 6 (RBAC) | P0 | `NVBH001` | Route được phép OK; 4 route cấm hiện `403`; API Admin `403` |
| `TC-AUTH-B1-027` | Ma trận RBAC vai trò `ACCOUNTANT` (`KETOAN001`) trên UI & API Admin | Lớp 6 (RBAC) | P0 | `KETOAN001` | 4 route nghiệp vụ OK; 3 route cấm hiện `403`; API Admin `403` |
| `TC-AUTH-B1-028` | Ma trận RBAC vai trò `WAREHOUSE_KEEPER` (`THUKHO001`) trên UI & API Admin | Lớp 6 (RBAC) | P0 | `THUKHO001` | 3 route kho OK; 3 route cấm hiện `403`; API Admin `403` |
| `TC-AUTH-B1-029` | Ma trận RBAC vai trò `DRIVER` (`NVGH001`) + kiểm chứng menu lối tắt giao hàng | Lớp 6 (RBAC) | P0 | `NVGH001` | Thấy lối tắt `"Chuyến xe & Điều phối giao"`, route giao hàng OK, 4 route cấm `403` |
| `TC-AUTH-B1-030` | Toàn quyền `ADMIN` trên 3 route quản trị + 3 API quản trị | Lớp 6 (RBAC) | P0 | `ADMIN` | 3/3 route & 3/3 API đều `200`/hiển thị đúng |

---

## BƯỚC 3 & BƯỚC 4: ĐÁNH GIÁ ĐỘ CHI TIẾT, ĐỘ BAO PHỦ & CỔNG QUYẾT ĐỊNH

| Tiêu chí đánh giá | Trạng thái | Ghi chú kiểm chứng |
| --- | :---: | --- |
| Tách nhỏ nguyên tử, không nhồi nhét nhiều điều kiện vào 1 TC | **Đạt** | Riêng Đổi mật khẩu đã tách đủ 18 ca (12 tổ hợp Decision Table + Default/A11y/Keyboard/State Reset/Error); Login tách đủ 24 ca. |
| Phủ đủ 6 lớp Kiểm thử Website (Anh Tester Checklist) | **Đạt** | Đầy đủ Default State, Label Binding, Decision Table, Whitespace, XSS/Special/255 chars, Copy/Paste, Tab/Shift+Tab/Enter/Esc, Double-Click/Loading, Remember Me, F5/Back/Clear Cookie, Modal State Hygiene, Responsive, Broken Image. |
| Không trùng lặp Unit Test CI & An toàn 100% cho Staging | **Đạt** | Không lặp unit test hàm thuần; nhánh đổi mật khẩu thành công / khoảng trắng / trùng MK cũ được mock bằng `page.route()`. |
| Phân tách thư mục `api/` và `e2e/` + Tối ưu tốc độ Data-Driven | **Đạt** | 13 API TCs trong `api/` + 62 E2E TCs trong `e2e/`; dùng `beforeAll` + vòng lặp data-driven để giữ tốc độ chạy gọn. |

- **Kết luận Bước 4:** **ĐẠT** → Chuyển sang **Bước 5** (Cập nhật `playwright.batch-001.config.ts`, tổ chức lại thư mục `api/` & `e2e/` và thực thi trọn bộ 75 TCs trên Staging).

---

## BƯỚC 5: KẾT QUẢ THỰC THI PLAYWRIGHT MỞ RỘNG TRÊN STAGING (2026-12-08)

- **Tổng kết:** **69 PASS / 6 FAIL / 0 SKIPPED** trên tổng **75 Test Cases** (**PASS Rate: 92.00%**).
  - Thư mục `api/` (`13` TCs): **13 / 13 PASS (`100.00%`)** — xác minh toàn bộ các bản vá đợt 1 trên Staging đã hoạt động chuẩn xác.
  - Thư mục `e2e/` (`62` TCs): **56 / 62 PASS (`90.32%`)** — **6/6 FAIL** đều là lỗi mới thực tế (`BUG-AUTH-010`..`015` trong `DmsTopNav.jsx`) phát hiện nhờ 6 lớp Checklist Web & Decision Table.
- **Chi tiết báo cáo:** [expanded-report.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/expanded-report.md) | [bugs-v2.md](file:///d:/WEB/Project-Ca-Nhan/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/testing/reports/batch-001/authentication/bugs-v2.md)
