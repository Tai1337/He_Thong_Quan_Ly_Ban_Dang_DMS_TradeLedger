# BÁO CÁO KHẢO SÁT MÔI TRƯỜNG & KIẾN TRÚC HỆ THỐNG (ENVIRONMENT ANALYSIS)

- **Dự án:** DMS-NPP TradeLedger (`dms-tradeledger-monorepo`)
- **Ngày khảo sát:** 2026-12-06
- **Môi trường mục tiêu ưu tiên:** **Local-First** (Frontend Local + Backend Local + Database Local riêng cho Testing)
- **Trạng thái sẵn sàng môi trường Local:** **CHƯA SẴN SÀNG (BLOCKED — cần xác minh kết nối MySQL Local & thiết lập Database Test riêng biệt trước khi chạy kiểm thử nghiệp vụ)**

---

## 1. Kiến trúc hệ thống & Cấu trúc Repository

Dự án được tổ chức dưới dạng **pnpm monorepo** (`pnpm-workspace.yaml` quản lý 2 workspace chính `backend` và `frontend`), kèm theo microservice tối ưu tuyến đường Python (`vrp-engine`) và thư mục kiểm thử (`testing`).

```text
He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/
├── package.json                  # Scripts điều phối monorepo (dev, build, lint, db:*)
├── pnpm-workspace.yaml           # Workspaces: backend, frontend
├── backend/                      # Backend chính: NestJS 11 + TypeScript + Prisma 6 + MySQL
│   ├── prisma/                   # schema.prisma (57 models, 25 enums), seed*.js, dms_npp_demo.sql
│   ├── src/                      # 15 NestJS modules, 19 controllers, 10 file unit test (*.spec.ts)
│   ├── server/                   # Legacy Express JS (chỉ giữ tham khảo, không phát triển mới)
│   ├── jest.config.mjs           # Cấu hình Jest 30 + ts-jest
│   └── .env / .env.example
├── frontend/                     # Frontend: React 19 + Vite 8 + JavaScript (JSX) + Vanilla CSS
│   ├── src/                      # App.jsx, pages/, components/, hooks/, services/api.js
│   ├── vite.config.js
│   └── .env / .env.example
├── vrp-engine/                   # Microservice tối ưu tuyến giao hàng (Python FastAPI + OR-Tools, port 8001)
└── testing/                      # Không gian kiểm thử hiện có (Playwright, test-cases, test-plan, reports)
    ├── automation/               # @playwright/test v1.65.2 (hiện đang mặc định trỏ Staging)
    ├── test-cases/               # Bộ test case đã viết cho đợt test Staging trước đó
    ├── test-plan/                # Kế hoạch kiểm thử
    └── reports/                  # Báo cáo Staging cũ (2026-12-05)
```

---

## 2. Công nghệ và Phiên bản thực tế (Xác minh từ mã nguồn)

| Thành phần | Công nghệ / Phiên bản thực tế | Ghi chú |
|---|---|---|
| **Runtime / Package Manager** | Node.js `v24.15.0`, pnpm `12.4.1` | Workspace pnpm (`backend`, `frontend`) |
| **Frontend** | React `19.2.8`, Vite `8.2.2`, React Router `7.18.3` | JavaScript thuần (`.jsx`), Vanilla CSS (không dùng Tailwind) |
| **UI / Visualization / Realtime FE** | `lucide-react` `1.42`, `recharts` `3.10`, `leaflet` `1.9.4` + `react-leaflet` `5.0`, `socket.io-client` `4.8.3` | Linter: `oxlint` `1.82.0` |
| **Backend** | NestJS `11.2.5`, TypeScript `5.9.3`, Express `5.2.1` | Global prefix `/api`, Global `JwtAuthGuard`, `RolesGuard`, `BigIntInterceptor`, `HttpExceptionFilter` |
| **ORM & Database** | Prisma `6.19.3` (`@prisma/client`), MySQL | `schema.prisma`: **57 models**, **25 enums** |
| **Realtime & Schedule BE** | Socket.IO `4.8.3` (`EventsGateway`), `@nestjs/schedule` `12.0.4`, `@nestjs/terminus` `11.1.1` | Hỗ trợ Force Logout (Single-Device Login) & Notification realtime |
| **Auth & Validation** | `passport-jwt`, `bcryptjs`, `cookie-parser`, `class-validator`, `class-transformer` | Access Token + Refresh Token Rotation (`httpOnly` cookie + Bearer) |
| **Export & Media** | `exceljs`, `xlsx`, `docx`, Cloudinary (Media module) | Template Excel tại `backend/templates/` |
| **VRP Microservice (Tùy chọn)** | Python (`uvicorn` + OR-Tools tại `vrp-engine/`, port `8001`) | Dùng cho tối ưu tuyến CVRP ở phân hệ Delivery |

---

## 3. Cách khởi chạy môi trường Local

### Khởi chạy đồng thời (Root)
```powershell
pnpm dev
```
- **Backend Local:** `http://localhost:3001/api` (Socket.IO: `http://localhost:3001`)
- **Frontend Local:** `http://localhost:5173`

### Khởi chạy từng dịch vụ riêng lẻ
- **Backend (NestJS watch mode):**
  ```powershell
  pnpm dev:backend
  # hoặc: pnpm --filter dms-npp-backend start:dev
  ```
- **Frontend (Vite dev server):**
  ```powershell
  pnpm dev:frontend
  # hoặc: pnpm --filter dms-npp-frontend dev
  ```
- **VRP Engine (nếu kiểm thử tối ưu tuyến giao hàng CVRP):**
  ```powershell
  pnpm dev:vrp
  # Port mặc định: http://localhost:8001
  ```

### Lệnh Build, Lint & Unit Test
- **Build Backend:** `pnpm --filter dms-npp-backend build`
- **Build Frontend:** `pnpm --filter dms-npp-frontend build`
- **Lint Frontend:** `pnpm --filter dms-npp-frontend lint`
- **Lint Backend:** `pnpm --filter dms-npp-backend lint`
- **Unit Test Backend (Jest):** `pnpm --filter dms-npp-backend test` (hoặc `test:cov`)

### Trạng thái tiến trình tại thời điểm khảo sát
- Port `3001` (Backend): **Chưa chạy**
- Port `5173` (Frontend): **Chưa chạy**
- Port `8001` (VRP Engine): **Chưa chạy**
- Port `3306` (MySQL): **Đang chạy trên máy Local** (nhưng từ chối xác thực với credentials hiện có trong `backend/.env`)

---

## 4. Cấu hình biến môi trường cần thiết

> **Lưu ý bảo mật:** Báo cáo này tuyệt đối không lưu mật khẩu, `JWT_SECRET`, API key hay chuỗi xác thực thực tế.

### 4.1. Backend (`backend/.env` đối chiếu với `backend/.env.example`)
| Biến môi trường | Hiện trạng tại `backend/.env` | Mục đích / Ghi chú |
|---|---|---|
| `DATABASE_URL` | Đã khai báo (`mysql://***@localhost:3306/dms_npp`) | **Cần kiểm tra lại credentials và tách sang DB test riêng (vd: `dms_npp_test`)** |
| `PORT` | `3001` | Cổng Backend Local |
| `JWT_SECRET` | `[SET]` | Bắt buộc cho ký JWT (`ConfigService.getOrThrow`) |
| `FRONTEND_URL` | *Chưa khai báo trong `.env`* (mẫu: `http://localhost:5173`) | Cần bổ sung nếu có logic redirect/CORS theo biến này |
| `PAYMENT_SANDBOX_MODE` | *Chưa khai báo trong `.env`* (mẫu: `true`) | Hữu ích khi test thanh toán Web Shop Local |
| `VRP_ENGINE_URL` / `OSRM_BASE_URL` | *Chưa khai báo* (mẫu: `http://localhost:8001`) | Dùng cho phân hệ tối ưu tuyến giao hàng |
| `CLOUDINARY_*` | *Chưa khai báo* | Tùy chọn cho tính năng upload ảnh banner/sản phẩm/đăng ký B2B |
| `VIETQR_*` / `SEPAY_*` / `PAYOS_*` | *Chưa khai báo* | Tùy chọn cho đối soát thanh toán VietQR/Webhook |

### 4.2. Frontend (`frontend/.env` đối chiếu với `frontend/.env.example`)
| Biến môi trường | Giá trị hiện tại | Đánh giá |
|---|---|---|
| `VITE_API_URL` | `http://localhost:3001/api` | **Đúng chuẩn Local-First** |
| `VITE_SOCKET_URL` | `http://localhost:3001` | **Đúng chuẩn Local-First** |
| `VITE_CLOUDINARY_*` | *Chưa khai báo* | Tùy chọn (mặc định upload qua Backend nếu không cấu hình) |

### 4.3. Automation (`testing/automation/.env`)
- **Hiện trạng:** Chưa có file `testing/automation/.env`.
- File `testing/automation/.env.example` hiện đang trỏ tới Staging (`DMS_BASE_URL=https://dms-tradeledger-frontend-staging.onrender.com`).

---

## 5. Phân tích Database hiện tại & An toàn dữ liệu kiểm thử

### 5.1. Kết quả kiểm tra kết nối MySQL Local
1. Cả `.env` (root) và `backend/.env` đều đang trỏ tới:
   - **Host:** `localhost:3306`
   - **Database:** `dms_npp`
2. Khi chạy kiểm tra kết nối read-only bằng `@prisma/client` tới `localhost:3306`:
   - Máy chủ MySQL Local **có phản hồi** trên cổng `3306`.
   - Kết nối thất bại với lỗi:
     > `Authentication failed against database server, the provided database credentials for 'root' are not valid.`
3. Vì không kết nối được vào MySQL Local, chưa thể xác minh:
   - Danh sách database hiện có trên MySQL Local (`dms_npp`, `dms_npp_test`...).
   - Số lượng bản ghi và dữ liệu seed thực tế trong DB.
   - Tài khoản thực tế đang tồn tại trong bảng `users`.

### 5.2. Đánh giá rủi ro & Đề xuất tạo Database Test riêng biệt
- **Rủi ro:** Database `dms_npp` trong `backend/.env` là tên DB mặc định phát triển — nếu dùng trực tiếp cho Automation Test có ghi dữ liệu (tạo SO/PO, xuất kho, kiểm kê, điều chỉnh tồn kho) sẽ làm bẩn hoặc ảnh hưởng dữ liệu dev hiện có.
- **Đề xuất phương án an toàn (cần người dùng xác nhận/cung cấp trước khi thực hiện):**
  1. Người dùng kiểm tra/cập nhật mật khẩu tài khoản MySQL Local đang hoạt động (hoặc tạo một MySQL user riêng cho QA).
  2. Tạo một database riêng biệt hoàn toàn cho kiểm thử trên MySQL Local, ví dụ: **`dms_npp_test`**.
  3. Chạy khởi tạo schema và nạp dữ liệu mẫu **chỉ trên `dms_npp_test`** (tuyệt đối không chạy lên `dms_npp` hay DB Staging/Prod):
     - Đồng bộ schema bằng `prisma db push` (trỏ `DATABASE_URL` vào `dms_npp_test`).
     - Nạp dữ liệu mẫu bằng 3 script seed sẵn có tại `backend/prisma/`:
       1. `seed-roles-permissions.js` (5 Roles + 35+ Permissions chuẩn)
       2. `seed.js` (NPP-TEST, KHO-TEST, 5 đại lý, 3 tuyến bán hàng, tài khoản 5 vai trò)
       3. `seed-demo-rich.js` (3 NPP đa tenant: `NPP-TEST`, `G-10KF1292`, `NPP-DN-01`, tồn kho, đơn hàng, hóa đơn, khuyến mãi)

### 5.3. Danh sách Role & Tài khoản mẫu theo Script Seed (Tham chiếu mã nguồn)
> *(Không ghi mật khẩu trong tài liệu này. Cần xác nhận lại với DB Local thực tế sau khi kết nối thành công.)*

| Role Code thực tế | Mô tả | Username mẫu trong `seed.js` / `seed-demo-rich.js` | Phạm vi NPP |
|---|---|---|---|
| `ADMIN` | Quản trị viên hệ thống | `admin@example.com` | Toàn hệ thống |
| `ACCOUNTANT` | Kế toán viên NPP | `KETOAN001`, `kt_kf1292`, `kt_hoanglong` | Theo từng NPP |
| `WAREHOUSE_KEEPER` | Thủ kho | `THUKHO001`, `thukho_hoanglong` | Theo từng NPP |
| `SALES` | Đại diện kinh doanh (NVBH) | `NVBH001`, `NVBH002`, `NVBH003`, `nvbh_kf1292`, `nvbh_hoanglong` | Theo từng NPP |
| `DRIVER` | Nhân viên giao hàng (Tài xế) | `NVGH001`, `NVGH002` | Theo từng NPP |
| *Web Shop Customer* | Khách lẻ (`CONSUMER`) / Điểm bán (`STORE`) | Đăng ký trên `/shop/auth` (B2B chờ Admin duyệt) | Cổng `/shop` |

> **Lưu ý:** Role code thực tế trong mã nguồn là `ACCOUNTANT` (không phải `ACCOUNTING`) và `WAREHOUSE_KEEPER` (dấu gạch dưới `_`, không phải gạch ngang `-`).

---

## 6. Công cụ kiểm thử có sẵn

| Cấp độ kiểm thử | Công cụ hiện có | Trạng thái | Ghi chú |
|---|---|---|---|
| **Unit Testing (Backend)** | Jest `30.5.2`, `ts-jest`, `@nestjs/testing` | **Đã cài đặt sẵn** | Có sẵn **10 file `*.spec.ts`** (`auth`, `delivery`, `health`, `inventory`, `inventory-count`, `invoice`, `promotion`, `purchase`, `sales`, `sales-order`), coverage threshold 70%. Có thể chạy ngay không cần DB thật. |
| **Unit Testing (Frontend)** | *Chưa cài đặt* (chỉ có `oxlint` + `vite build`) | Chưa có | Không có Vitest/Jest trong `frontend/package.json` |
| **Integration / API Testing** | Playwright `APIRequestContext` hoặc `@nestjs/testing` | Có thể dùng Playwright | Cần Backend Local + DB Test chạy ổn định |
| **E2E / UI Automation** | `@playwright/test` `v1.65.2` (tại `testing/automation/`) | **Đã cài đặt sẵn** | Có sẵn 9 Page Objects & 9 spec files, **nhưng đang cấu hình mặc định cho Staging** |

---

## 7. Khảo sát danh sách Module & Chức năng thực tế

Đối chiếu trực tiếp từ 15 NestJS Modules (19 Controllers tại `backend/src/modules/`) và cấu trúc Routes/Menu tại `frontend/src/App.jsx` & `DmsTopNav.jsx`:

| # | Tên Module thực tế | Backend Controllers / Prefix | Frontend Routes chính | Ghi chú đối chiếu thực tế |
|---|---|---|---|---|
| 1 | **Authentication, Session & RBAC** | `auth` (`/api/auth`, `/api`), `health` (`/api/health`) | `/login`, Profile/Đổi mật khẩu trên TopNav, `ProtectedRoute` | Login, Refresh Rotation, Single-Device `FORCE_LOGOUT`, `/api/auth/me`, phân quyền route & API |
| 2 | **Quản trị Hệ thống & Đa NPP (Admin)** | `auth` (users/roles/permissions), `distributor` (`/api/distributors`), `shop-admin` (`/api/shop/admin`) | `/admin/users`, `/admin/roles-permissions`, `/admin/distributors`, `/admin/customer-approvals` | Quản lý NPP, tài khoản theo NPP, ma trận phân quyền, duyệt khách hàng Web Shop & Banner quảng cáo |
| 3 | **Dashboard & Điều hành Trang chủ** | `report`, `notification`, `sales`, `inventory` | `/`, `/warehouse` (Dashboard Thủ kho) | Trang chủ điều hành + Không gian làm việc riêng của `WAREHOUSE_KEEPER` |
| 4 | **Danh mục nền tảng (Master Data / Catalog)** | `catalog` (`/api/catalog`, `/api/master`) | *Không có màn hình CRUD độc lập trên ERP* | Backend hiện chỉ có API **read-only** (`products`, `retailers`, `warehouses`, `suppliers`, `sales-reps`, `delivery-trips`) phục vụ các module nghiệp vụ |
| 5 | **Đơn bán hàng (Sales Orders - SO) & Hóa đơn (AR)** | `sales` (`/api/sales`, `/api/sales-orders`), `invoice` (`/api/invoices`) | `/sales/sales-orders`, `/sales/sales-orders/:id`, Modal BH_BM1, Modal RPT005 | Lập đơn, giữ chỗ FEFO, duyệt/chốt/hủy/đóng đơn, hóa đơn & thanh toán công nợ |
| 6 | **Đơn đặt hàng mua (PO) & Nhập kho Inbound (D+3)** | `purchase` (`/api`) | `/purchase/purchase-orders`, `/create`, `/:id`, `/:id/edit`, `/:id/receive`, `/purchase/receiving`, `/purchase/receiving/:tripId` | Quy trình PO duyệt 2 cấp, gợi ý đặt hàng, nhập kho theo chuyến D+3, biên bản chênh lệch |
| 7 | **Quản lý Kho (WMS) & Tồn kho** | `inventory` (`/api/inventory`), `wms` (`/api/inventory`) | `/inventory/warehouses`, `/floor-map`, `/expiry`, `/adjustments`, `/transfers`, `/sales-returns`, `/replenishment`, `/transactions`, `/inventory/rpt083` | 4 kho logic, sơ đồ 2D Zone/Pallet, cảnh báo FEFO/date, điều chỉnh/tách lô, điều chuyển, đổi trả hàng điểm bán, đề xuất PO, RPT083 + xuất Excel |
| 8 | **Kiểm kê kho (Inventory Count / Stocktake)** | `inventory-count` (`/api/inventory/counts`) | `/inventory/counts`, `/inventory/counts/:id`, `/warehouse/stocktake`, `/warehouse/stocktake/:id` | Tạo đợt kiểm kê (định kỳ/cycle/mù), Thủ kho nhập đếm thực tế, gửi duyệt, Admin phê duyệt cân kho |
| 9 | **Giao hàng & Chuyến xe (Delivery & Logistics)** | `delivery` (`/api/delivery`, `/api/delivery-trips`) | `/logistics/delivery-trips`, `/logistics/delivery-trips/:id`, `/warehouse/delivery`, `/warehouse/delivery/:id` | Lập chuyến xe, tải trọng, xuất kho cho chuyến, giao 1 phần / rớt hàng, đối soát COD, tối ưu tuyến OSRM/VRP |
| 10 | **Khuyến mãi & Thu hồi Khuyến mãi** | `promotion` (`/api/promotions`) | `/promotions`, `/promotions/claims` | 4 loại KM (`PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT`), ban hành/in công văn, lập & duyệt phiếu thu hồi bù trừ PO |
| 11 | **Tuyến bán hàng & Vận hành (MCP / Gantt)** | `sales-route` (`/api/sales-routes`), `report` | `/operations/calendar`, `/operations/gantt` | Tuyến bán hàng tuần của NVBH (MCP) và biểu đồ tiến độ công việc |
| 12 | **Tài chính & Báo cáo (Reports & PnL)** | `report` (`/api/reports`), `invoice` | `/reports/profit-and-loss`, `/cash-flow`, `/ar-aging`, `/purchase-promo`, `/distributor-performance`, `/rpt057`, `/rpt061` | KQKD P&L, Dòng tiền, RPT084 Tuổi nợ AR, Mua hàng & Bù trừ KM, Hiệu suất đa NPP, RPT057, RPT061 + xuất Excel |
| 13 | **Thông báo Realtime (Notifications & Socket.IO)** | `notification` (`/api/notifications`), `EventsGateway` | Chuông thông báo trên `DmsTopNav`, `/warehouse/notifications` | Thông báo DB + đẩy realtime qua Socket.IO, đánh dấu đã đọc, `FORCE_LOGOUT` |
| 14 | **Web Shop (Cổng đặt hàng B2C/B2B) & Thanh toán** | `shop` (`/api/shop`), `payment` (`/api/payments`), `media` (`/api/media`) | `/shop`, `/shop/product/:id`, `/shop/auth`, `/shop/checkout`, `/shop/payment/:orderCode`, `/shop/account` | Xem sản phẩm, đăng ký/đăng nhập khách hàng, giỏ hàng, đặt hàng, thanh toán COD/VietQR (Sandbox), upload media |

---

## 8. Những vấn đề cần xử lý trước khi thực hiện kiểm thử (ENVIRONMENT ISSUES & RISKS)

| # | Mức độ | Vấn đề phát hiện | Ảnh hưởng | Hướng xử lý đề xuất |
|---|---|---|---|---|
| 1 | **CRITICAL (Blocker)** | **Lỗi xác thực MySQL Local:** `backend/.env` trỏ tới `localhost:3306/dms_npp` nhưng MySQL từ chối credentials (`Authentication failed for 'root'`). | Không thể khởi chạy Backend Local kết nối DB, không thể chạy API / Integration / E2E Testing trên Local. | Người dùng cung cấp/cập nhật credentials MySQL Local hợp lệ và cho phép thiết lập database test riêng `dms_npp_test`. |
| 2 | **CRITICAL (Data Safety)** | **Chưa có Database Test tách biệt:** Cấu hình hiện tại trỏ vào `dms_npp`. | Rủi ro ghi đè/làm bẩn dữ liệu phát triển nếu chạy test CRUD/E2E. | Tạo database `dms_npp_test` riêng biệt và seed dữ liệu test chuẩn (`seed-roles-permissions.js`, `seed.js`, `seed-demo-rich.js`) chỉ lên `dms_npp_test`. |
| 3 | **HIGH (Local-First Violation)** | **`testing/automation/playwright.config.ts` mặc định trỏ về Staging:** `baseURL` fallback sang `https://dms-tradeledger-frontend-staging.onrender.com`, project tên `chromium-staging`. | Chạy Playwright mà quên set env sẽ vô tình bắn request sang Staging. | Khi được phê duyệt bắt đầu test, cập nhật cấu hình Playwright sang **Local mặc định (`http://localhost:5173`)**, tách riêng project `chromium-local` (mặc định) và chỉ chạy Staging khi chỉ định tường minh. |
| 4 | **MEDIUM** | **Git `dubious ownership` trên Windows:** Lệnh `git` báo cảnh báo ownership của thư mục repo. | Không lấy được commit hash tự động trong script báo cáo nếu chưa cấu hình `safe.directory`. | Người dùng có thể cấu hình `git config --global --add safe.directory` nếu muốn tự động ghi commit hash. |
| 5 | **LOW / INFO** | **Báo cáo Staging cũ (2026-12-05) đã ghi nhận 5 lỗi tồn đọng:** `BUG-01` (`distributorId=ALL` gây HTTP 500 trên PO replenishment), `BUG-02` (`distributorId=ALL` gây lỗi BigInt trên SO detail), `BUG-03` & `BUG-04` (tràn ngang UI trên SO), `BUG-05` (nút Quên mật khẩu không có hành động). | Cần kiểm chứng lại các lỗi này trên môi trường Local trong các đợt test tương ứng (không tự sửa code khi chưa được yêu cầu). | Giữ nguyên báo cáo cũ trong `testing/reports/`, lưu các đợt mới theo cấu trúc `testing/reports/batch-001/...` để không ghi đè. |

---

## 9. Đề xuất thứ tự ưu tiên kiểm thử (Test Roadmap)

Áp dụng nguyên tắc kiểm thử **module nền tảng trước → luồng nghiệp vụ phụ thuộc sau**, mỗi đợt tối đa **1–2 module**:

1. **Đợt 1 (`BATCH-001`) — Nền tảng bảo mật & đa tenant:**
   - **Module 1:** Authentication, Session & RBAC (`/login`, JWT, Refresh Rotation, Single-Device `FORCE_LOGOUT`, `ProtectedRoute`, cô lập dữ liệu cơ bản)
   - **Module 2:** Quản trị Hệ thống & Phân quyền (Admin: Users, Roles-Permissions Matrix, Distributors)
2. **Đợt 2 (`BATCH-002`) — Luồng kho nền tảng & kiểm kê:**
   - **Module 7:** Quản lý Kho (WMS) & Tồn kho (`RPT083`, FEFO, Điều chỉnh, Điều chuyển)
   - **Module 8:** Kiểm kê kho (Stocktake luồng Admin ↔ Thủ kho)
3. **Đợt 3 (`BATCH-003`) — Chuỗi cung ứng đầu vào (Inbound):**
   - **Module 6:** Đơn đặt hàng mua (PO duyệt 2 cấp) & Nhập kho Inbound (D+3)
4. **Đợt 4 (`BATCH-004`) — Chuỗi bán hàng đầu ra (Outbound):**
   - **Module 5:** Đơn bán hàng (SO), Giữ chỗ FEFO & Hóa đơn (AR)
   - **Module 9:** Giao hàng, Chuyến xe & Đối soát COD
5. **Đợt 5 (`BATCH-005`) — Khuyến mãi & Tuyến bán hàng:**
   - **Module 10:** Khuyến mãi & Thu hồi Khuyến mãi bù trừ PO
   - **Module 11:** Tuyến bán hàng (MCP) & Vận hành (Gantt)
6. **Đợt 6 (`BATCH-006`) — Báo cáo, Realtime & Kênh Web Shop:**
   - **Module 12:** Tài chính & Báo cáo (`P&L`, `Cash Flow`, `RPT084`, `RPT057`, `RPT061`, `Distributor Performance`)
   - **Module 13:** Thông báo Realtime (Socket.IO & DB Notifications)
   - **Module 14:** Web Shop (B2C/B2B Checkout, VietQR Sandbox & Admin duyệt khách hàng)

---

## 10. Đề xuất bước tiếp theo & Xác nhận từ Người dùng

Trước khi khởi chạy kiểm thử **Đợt 1 (`BATCH-001`)**, cần người dùng xác nhận:
1. **Xử lý Database Test Local:** Xác nhận credentials MySQL Local hợp lệ và đồng ý tạo/sử dụng database riêng `dms_npp_test` (nạp dữ liệu từ 3 file seed) để đảm bảo an toàn tuyệt đối cho dữ liệu hiện có.
2. **Xác nhận phạm vi Đợt 1 (`BATCH-001`):**
   - Đề xuất kiểm thử **1–2 module đầu tiên**:
     1. **Authentication, Session & RBAC** (bao gồm Unit Test Jest + API Test + E2E Playwright Local đa vai trò `ADMIN`, `ACCOUNTANT`, `WAREHOUSE_KEEPER`, `SALES`, `DRIVER`).
     2. *(Tùy chọn gộp vào đợt 1 hoặc để đợt sau)* **Quản trị Hệ thống & Phân quyền (Admin: Users, Roles, Distributors)**.
3. **Cho phép điều chỉnh cấu hình Playwright sang Local-First:** Tách cấu hình Playwright mặc định trỏ `http://localhost:5173` (không fallback tự động sang Staging), đồng thời giữ nguyên toàn bộ kết quả cũ trong `testing/reports/`.

