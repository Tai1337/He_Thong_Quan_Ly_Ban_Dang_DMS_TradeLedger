# DMS-NPP TradeLedger — Hệ thống Quản lý Phân phối Bán hàng Đa Nhà Phân Phối

[![NestJS](https://img.shields.io/badge/Backend-NestJS%2011%20%2B%20TypeScript-E0234E?logo=nestjs&logoColor=white)](./backend)
[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite%208-61DAFB?logo=react&logoColor=black)](./frontend)
[![Prisma](https://img.shields.io/badge/Database-MySQL%208%20%2B%20Prisma%206%20(57%20Models)-2D3748?logo=prisma&logoColor=white)](./backend/prisma/schema.prisma)
[![OR-Tools](https://img.shields.io/badge/VRP%20Engine-Python%20FastAPI%20%2B%20OR--Tools%209.11-3776AB?logo=python&logoColor=white)](./vrp-engine)
[![Unit Tests](https://img.shields.io/badge/Jest%20Unit%20Tests-15%2F15%20Suites%20%7C%2093.71%25%20Lines-2EA44F?logo=jest&logoColor=white)](./backend/jest.config.mjs)
[![Static Analysis](https://img.shields.io/badge/Lint-ESLint%20%26%20Oxlint%200%20Errors-4B32C3)](#73-phân-tích-tĩnh-quét-secret--kỷ-luật-git-tc24)
[![CI/CD](https://img.shields.io/badge/CI%2FCD-GitHub%20Actions%207%20Stages-2088FF?logo=githubactions&logoColor=white)](./.github/workflows)

> **Đề tài Tiểu luận chuyên ngành / Đồ án:** *Xây dựng Hệ thống Quản lý Phân phối Bán hàng Đa Nhà Phân Phối (**DMS-NPP TradeLedger**) tích hợp Cổng đặt hàng trực tuyến và Tối ưu tuyến giao hàng CVRP*  
> **Đơn vị đào tạo:** Khoa Công nghệ Thông tin (Bộ môn Công nghệ Phần mềm) — Trường Đại học Công nghệ Kỹ thuật TP. Hồ Chí Minh

---

## Mục lục

1. [Thông tin Định danh & Liên kết Xác minh](#1-thông-tin-định-danh--liên-kết-xác-minh)
2. [Tóm tắt Đề tài & Bối cảnh Khảo sát Thực tế](#2-tóm-tắt-đề-tài--bối-cảnh-khảo-sát-thực-tế)
3. [Phạm vi Nghiệp vụ: 10 Chức năng Cốt lõi & 61 Use Cases](#3-phạm-vi-nghiệp-vụ-10-chức-năng-cốt-lõi--61-use-cases)
4. [Kiến trúc Hệ thống, Cơ sở dữ liệu & Quyết định Thiết kế](#4-kiến-trúc-hệ-thống-cơ-sở-dữ-liệu--quyết-định-thiết-kế)
5. [Cấu trúc Thư mục Monorepo](#5-cấu-trúc-thư-mục-monorepo)
6. [Hướng dẫn Cài đặt, Cấu hình & Khởi chạy Cục bộ](#6-hướng-dẫn-cài-đặt-cấu-hình--khởi-chạy-cục-bộ)
7. [Tổng hợp Dẫn chứng & Kết quả Đánh giá Chất lượng (KPI & TC2.1 – TC2.7)](#7-tổng-hợp-dẫn-chứng--kết-quả-đánh-giá-chất-lượng-kpi--tc21--tc27)
8. [Phân công Công việc & Đóng góp Thành viên](#8-phân-công-công-việc--đóng-góp-thành-viên)
9. [Tài liệu Kỹ thuật & Tài liệu Tham khảo (Chuẩn IEEE)](#9-tài-liệu-kỹ-thuật--tài-liệu-tham-khảo-chuẩn-ieee)

---

## 1. Thông tin Định danh & Liên kết Xác minh

| Hạng mục | Thông tin chính thức / Liên kết kiểm chứng |
| :--- | :--- |
| **Tên hệ thống** | **DMS-NPP TradeLedger** (`dms-tradeledger-monorepo`) |
| **Nhóm thực hiện** | **Nguyễn Phước Tài** (`23110306` — [@Tai1337](https://github.com/Tai1337)) & **Trình Văn Lưu** (`23110260` — [@Luuloneranger](https://github.com/Luuloneranger)) |
| **Kho mã nguồn (GitHub)** | https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger |
| **Báo cáo Tiểu luận (Google Docs)** | [Báo cáo Tiểu luận chuyên ngành — DMS-NPP TradeLedger](https://docs.google.com/document/d/1iI03UCHZa7Urz1gP5ooWR1g8ObtWjTJI2KKrMVBbceY/edit?tab=t.op92jyi99qot) |
| **Môi trường Staging — ERP & Thủ kho** | https://dms-tradeledger-frontend-staging.onrender.com/login *(không gian Thủ kho: `/warehouse`)* |
| **Môi trường Staging — Web Shop B2B/B2C** | https://dms-tradeledger-frontend-staging.onrender.com/shop |
| **Staging Backend API & Health Check** | https://dms-tradeledger-backend-staging.onrender.com/api · [`/api/health`](https://dms-tradeledger-backend-staging.onrender.com/api/health) |
| **Bảng điều khiển CI/CD (GitHub Actions)** | https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/actions |
| **Lịch sử Commit & Pull Requests** | [Commits](https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/commits) · [Pull Requests (`PR #1` – `#12`)](https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/pulls?q=is%3Apr) |

> **Lưu ý về gói Render Staging:** Môi trường Staging vận hành trên gói đám mây tối ưu chi phí nên có thể mất `25–45` giây khởi động nguội (*cold start*) ở lần truy cập đầu tiên sau `15` phút không hoạt động; sau khi ấm, `/api/health` phản hồi `< 150 ms`.

---

## 2. Tóm tắt Đề tài & Bối cảnh Khảo sát Thực tế

### Tóm tắt (Tiếng Việt)

Trong chuỗi cung ứng ngành hàng tiêu dùng nhanh (**FMCG**) tại Việt Nam, các Nhà Phân Phối (NPP) quy mô vừa và nhỏ thường đối mặt với tình trạng phân mảnh dữ liệu trên sổ sách/Zalo/Excel rời rạc, sai lệch tồn kho theo lô và hạn sử dụng, thất thoát khuyến mãi khi phát sinh giao hàng một phần và chi phí vận tải cao do xếp chuyến thủ công. **DMS-NPP TradeLedger** được xây dựng nhằm số hóa khép kín toàn bộ quy trình phân phối 3 tầng (**Công ty chủ quản HO → Mạng lưới Nhà Phân Phối đa tenant → Điểm bán lẻ B2B & Người tiêu dùng B2C**), kết hợp đồng bộ:

- **Bán hàng đa kênh (ERP & Web Shop `/shop`):** Đặt hàng B2C/B2B (giá sỉ 88% sau duyệt), đối soát thanh toán **COD** và **VietQR** tự động qua Webhook **SePay / PayOS** và Socket.IO thời gian thực.
- **Động cơ Khuyến mãi 4 hình thức & Thu hồi bù trừ:** Tự động tính chiết khấu/quà tặng (`PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT`), tự động tính lại khi giao hàng một phần, gom đơn `PAID` vào phiếu thu hồi (`PromotionClaim`) chống trùng ở tầng CSDL (`UNIQUE(sales_order_id)`) và cấn trừ FIFO vào Đơn mua hàng (**PO duyệt 2 cấp** + chuyến nhập hàng Inbound D+3).
- **Quản trị kho chuẩn WMS & Tối ưu lộ trình VRP:** Quản lý **4 kho logic**, sơ đồ vị trí **Pallet 2D**, phân bổ giữ chỗ tự động theo nguyên tắc **FEFO** trong giao dịch ACID (`SELECT ... FOR UPDATE`), kiểm kê 2 cấp (hỗ trợ kiểm kê mù), sổ cái tồn kho bất biến và Microservice độc lập **Python FastAPI + Google OR-Tools 9.11 + OSRM** chuyên giải bài toán **TSP / CVRP / VRPTW**.

### Abstract (English)

**DMS-NPP TradeLedger** is a multi-tenant web-based Distribution Management System tailored for Vietnam's FMCG distribution supply chain. Adopting a hybrid architecture—a **NestJS 11 + TypeScript** modular monolith (**16 feature modules, 20 controllers**), a **MySQL 8 + Prisma ORM 6** relational database (**57 models, 25 enums**), a **React 19 + Vite 8** SPA (**115 `.jsx` files, 9 custom hooks**), and an isolated **Python FastAPI + Google OR-Tools 9.11 + OSRM** routing microservice—the platform unifies omnichannel order management, real-time VietQR webhook reconciliation, a four-mode promotion engine with deduplicated PO claims, atomic FEFO warehouse management with a 2D pallet floor map, and automated CVRP delivery dispatching. The codebase is verified by **0 lint errors** (ESLint & Oxlint), **0 leaked secrets** (Gitleaks & `check-secrets.mjs`), **15/15 Jest unit test suites** (**93.71% line coverage**), **Playwright E2E & security regression suites (`37/37` PASS)**, a **7-stage GitHub Actions CI/CD pipeline**, and **two-round SUS usability testing (`81.50/100`)**.

### Cơ sở Thực tiễn từ Khảo sát Hiện trạng (`KS-01`, `N = 34`)

Kết quả khảo sát trực tuyến ẩn danh `20` câu hỏi thu về **`34` phiếu hợp lệ** từ 4 nhóm đối tượng trong hệ sinh thái phân phối – bán lẻ (Mục 1.2 & 5.4.1 của Báo cáo):

| Chỉ số khảo sát thực tế (`N = 34`) | Kết quả định lượng |
| :--- | :--- |
| Đơn vị vẫn vận hành thủ công / rời rạc (sổ sách, Zalo, Excel riêng lẻ) | **85,29%** *(47,06% sổ sách/Zalo + 38,24% Excel rời rạc)* |
| Hoạt động đặt hàng vẫn qua kênh thủ công (Zalo, điện thoại, ghi đơn giấy) | **94,12%** *(chỉ 5,88% có kênh trực tuyến)* |
| Đánh giá sai sót xảy ra thường xuyên (`≥ 4/5`) & ảnh hưởng trực tiếp doanh thu | **82,35%** (`4,00/5`) & **91,18%** (`4,15/5`) |
| Nhu cầu tối ưu tuyến giao hàng, giao từng phần & tự tính lại tiền COD | **100,0%** chọn Cần thiết/Rất cần thiết (**`4,85/5`**) |
| Nhu cầu tự động giữ chỗ tồn kho & xuất ưu tiên cận hạn (**FEFO**) | **100,0%** (**`4,74/5`**) |
| Nhu cầu Cổng đặt hàng trực tuyến tích hợp song song **COD & VietQR** | **100,0%** (**`4,71/5`**; 73,53% yêu cầu kết hợp COD + VietQR) |
| Mức độ sẵn sàng chuyển đổi sang hệ thống DMS gọn nhẹ (`≥ 4/5`) | **91,18%** (**`4,32/5`**) |

---

## 3. Phạm vi Nghiệp vụ: 10 Chức năng Cốt lõi & 61 Use Cases

### 3.1. Tác nhân Hệ thống & Ma trận Phân quyền (RBAC)

Hệ thống phục vụ **05 vai trò nội bộ ERP** (phân quyền động qua **`38` quyền chi tiết `(resource, action)`** trong [`backend/prisma/seed-roles-permissions.js`](./backend/prisma/seed-roles-permissions.js)) và **02 nhóm tài khoản Web Shop**:

| Vai trò / Tác nhân | Mã hệ thống | Không gian làm việc | Phạm vi dữ liệu & Trách nhiệm chính |
| :--- | :--- | :--- | :--- |
| **Công ty chủ quản / Admin** | `ADMIN` | ERP (`/`, `/admin/*`) | Toàn hệ thống (`distributorId = null` hoặc chuyển ngữ cảnh từng NPP): Quản trị NPP, Users, Ma trận RBAC, duyệt B2B/Banner/VietQR, ban hành KM & Công văn, duyệt PO 2 cấp, duyệt Claim KM, duyệt Kiểm kê/Điều chỉnh, giám sát `/api/monitoring/*`. |
| **Kế toán NPP** | `ACCOUNTANT` | ERP (`/`) | Cô lập trong `1` NPP (`distributorId`): Xử lý/duyệt giữ chỗ FEFO cho SO, lập/gửi PO, điều phối chuyến xe (thủ công & CVRP), chốt chuyến quyết toán COD, quản lý Hóa đơn/AR, lập phiếu Thu hồi KM, hạch toán OPEX & xuất báo cáo Excel. |
| **Nhân viên bán hàng** | `SALES` | ERP (`/`) | Cô lập trong `1` NPP: Lập SO kèm tính KM tự động, quản lý Tuyến bán hàng tuần (MCP), lập phiếu Đổi trả hàng điểm bán, theo dõi tiến độ giao hàng. |
| **Thủ kho** | `WAREHOUSE_KEEPER` | Cổng Thủ kho (`/warehouse/*`) | Cô lập trong `1` NPP: Tiếp nhận chuyến Inbound D+3 nhập kho theo lô NSX/HSD, quản lý 4 kho logic & sơ đồ Pallet 2D, xác nhận xuất kho Outbound, đếm kiểm kê thực tế (hỗ trợ Kiểm kê mù), lập phiếu điều chỉnh/điều chuyển. |
| **Tài xế giao hàng** | `DRIVER` | ERP (`/logistics/*`) | Cô lập trong `1` NPP: Nhận chuyến phân công, xem lộ trình tối ưu trên bản đồ Leaflet, xác nhận giao đủ / giao 1 phần / thất bại và bàn giao tiền thu hộ COD. |
| **Khách lẻ & Đại lý B2B** | `CONSUMER` / `STORE` | Web Shop (`/shop/*`) | Duyệt sản phẩm, nộp hồ sơ đại lý B2B (kèm GPS & ảnh cửa hàng để hưởng giá sỉ **88%** sau duyệt), đặt hàng áp KM, thanh toán COD/VietQR & tra cứu đơn. |

### 3.2. Đối chiếu 10 Nhóm Chức năng Cốt lõi Cam kết (`F-01` – `F-10`) & 61 Use Cases

| Mã | Chức năng cốt lõi cam kết | Use Cases (`61/61`) | Quy tắc nghiệp vụ cốt lõi & Minh chứng mã nguồn | Hoàn thiện |
| :---: | :--- | :---: | :--- | :---: |
| **F-01** | **Xác thực JWT kép, Refresh Rotation, Single-Device Login & RBAC** | `UC001`–`UC003`, `UC006` | Access Token `15m` + Refresh Token `7d` (`httpOnly` cookie, băm `HMAC-SHA256` + `timingSafeEqual` + `jti` UUID chống reuse); đăng nhập thiết bị mới phát `FORCE_LOGOUT` qua `EventsGateway`; `JwtAuthGuard` + `RolesGuard` + `ProtectedRoute`. | **100%** |
| **F-02** | **Quản trị Đa Nhà Phân Phối & Người dùng** | `UC004`–`UC005` | Cô lập tuyệt đối dữ liệu đa tenant theo `distributorId` qua `resolveScopedDistributorId()` (`DistributorController`, `AuthController`). | **100%** |
| **F-03** | **Cổng Web Shop (`/shop`), Duyệt B2B, COD/VietQR & Cloudinary** | `UC007`–`UC014` | Cổng đặt hàng B2C/B2B giá sỉ 88%; Adapter thanh toán (`CodAdapter`, `VietQrAdapter`) xác thực chữ ký hằng thời gian & số tài khoản ngân hàng NPP trên Webhook **SePay / PayOS** + đẩy `payment:confirmed` qua Socket.IO; lưu trữ ảnh CDN trên **Cloudinary** (`ShopModule`, `PaymentModule`, `MediaModule`). | **100%** |
| **F-04** | **Quản lý Đơn bán hàng (SO), Giữ chỗ FEFO, MCP & Gantt** | `UC015`–`UC021` | Vòng đời `PENDING → SUBMITTED → ALLOCATED → SHIPPED → DELIVERED → INVOICED → PAID`; khóa dòng `SELECT ... FOR UPDATE` giữ chỗ lô `GOOD` theo `expiryDate ASC` (`quantityAvailable = onHand - reserved`); lịch sử trạng thái, cảnh báo thiếu tồn `RPT005`, tuyến tuần MCP & biểu đồ Gantt (`SalesModule`, `SalesRouteModule`). | **100%** |
| **F-05** | **Quản lý Khuyến mãi 4 hình thức & Động cơ Chiết khấu** | `UC022`–`UC024` | Strategy cho 4 loại KM: `PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT`; gợi ý mua thêm (upsell), xả tồn cận date, ban hành & in Công văn KM (`PromotionModule`). | **100%** |
| **F-06** | **Thu hồi Khuyến mãi cuối tháng (`PromotionClaim`) & Cấn trừ PO** | `UC025`–`UC026` | Gom đơn `PAID` vào hồ sơ thu hồi; ràng buộc CSDL `UNIQUE(sales_order_id)` tại `promotion_claim_orders` chống thu hồi trùng tuyệt đối; duyệt 2 cấp & cấn trừ FIFO tiền mặt + hàng tặng vào PO (`PromotionClaimService`). | **100%** |
| **F-07** | **Đơn mua hàng (PO) duyệt 2 cấp & Nhập kho Inbound D+3** | `UC027`–`UC032` | Gợi ý bổ sung tồn kho; duyệt 2 cấp (`DRAFT → PENDING_APPROVAL → WAITING_RECEIVE → PARTIALLY_RECEIVED → COMPLETED`, từ chối bắt buộc có lý do); duyệt PO tự sinh chuyến nhập D+3 và nhập kho chi tiết số lô/NSX/HSD (`PurchaseModule`). | **100%** |
| **F-08** | **Điều phối Vận chuyển, Tối ưu tuyến VRP & Đối soát COD** | `UC044`–`UC052` | Chặn quá tải `> 110%` `maxWeightKg`; giải **TSP** (1 xe) & **Auto-Dispatch CVRP/VRPTW** (đa xe) bằng **Google OR-Tools + OSRM** (fallback `Haversine × 1.32`) trực quan trên bản đồ **Leaflet**; giao 1 phần tự giải phóng giữ chỗ, đánh giá lại KM, cập nhật Hóa đơn/COD & đồng bộ `RPT002`/`RPT004`/`RPT006` (`DeliveryModule`, `vrp-engine/`). | **100%** |
| **F-09** | **Kho bãi WMS 2D, 4 Kho Logic, Sổ cái & Kiểm kê 2 cấp** | `UC033`–`UC043` | 4 kho logic (`SALES`, `PROMO_POSM`, `HOLDING`, `DELIVERY`), sơ đồ mặt bằng kho 2D (`Zone`/`Pallet`), Cron `00:05` quét cận/hết hạn FEFO, điều chỉnh/tách lô hỏng, điều chuyển, đổi trả hàng điểm bán, kiểm kê duyệt 2 cấp (hỗ trợ kiểm kê mù), sổ cái `inventory_transactions` bất biến & báo cáo tồn lô `RPT083` (`InventoryModule`, `WmsController`, `/warehouse/*`). | **100%** |
| **F-10** | **Thông báo Real-time, Báo cáo Tài chính Excel & Giám sát Email** | `UC053`–`UC061` | Thông báo DB + Socket.IO; bộ báo cáo `P&L`, `Cash Flow & OPEX`, `RPT084` Tuổi nợ AR, Mua hàng & Bù trừ KM, Hiệu suất đa NPP, `RPT057`, `RPT061`, `RPT083` xuất `.xlsx` (ExcelJS); giám sát `/api/health`, Cron 5 phút & cảnh báo Email SMTP tự động (`NotificationModule`, `ReportModule`, `HealthModule`, `MonitoringModule`). | **100%** |

---

## 4. Kiến trúc Hệ thống, Cơ sở dữ liệu & Quyết định Thiết kế

### 4.1. Sơ đồ Kiến trúc Tổng thể (Hybrid Modular Monolith + VRP Microservice)

```mermaid
flowchart TB
    subgraph Client["Tầng Trình duyệt — React 19 + Vite 8 SPA (:5173)"]
        ERP["ERP Quản trị & Vận hành<br/>(ADMIN, ACCOUNTANT, SALES, DRIVER)"]
        WH["Không gian Thủ kho<br/>(/warehouse/*)"]
        SHOP["Cổng Đặt hàng Web Shop<br/>(/shop/* — B2C & B2B 88%)"]
    end

    subgraph Backend["Tầng Ứng dụng — NestJS 11 + TypeScript (:3001)"]
        GW["EventsGateway (Socket.IO v4.8)<br/>FORCE_LOGOUT · notification · payment:confirmed · order:created"]
        PIPE["Global Pipeline<br/>JwtAuthGuard → RolesGuard → HttpLoggingInterceptor → BigIntInterceptor → HttpExceptionFilter"]
        MODS["16 Feature Modules (20 Controllers)<br/>Auth · Catalog · Sales · Promotion · Purchase · Inventory/WMS<br/>Delivery · Invoice · SalesRoute · Report · Shop · Payment<br/>Media · Notification · Health · Monitoring"]
        CRON["ScheduleModule (Cron Jobs)<br/>Quét cận hạn FEFO (00:05) · HealthMonitor (5 phút)"]
        PRISMA["PrismaService Singleton (Prisma ORM v6.19)"]
    end

    subgraph VRP["VRP Optimization Engine — Python FastAPI (:8001)"]
        OR["Google OR-Tools v9.11<br/>GET /health · POST /solve/tsp · POST /solve/cvrp<br/>PATH_CHEAPEST_ARC + GUIDED_LOCAL_SEARCH"]
    end

    subgraph Infra["Cơ sở dữ liệu & Dịch vụ Tích hợp"]
        DB[("MySQL 8<br/>57 Models · 25 Enums")]
        OSRM["OSRM Table/Route API<br/>(Fallback Haversine × 1.32)"]
        PAY["VietQR / SePay / PayOS<br/>(Webhook HMAC/Token)"]
        CLOUD["Cloudinary CDN<br/>(Banner · SKU · Hồ sơ B2B)"]
        SMTP["SMTP Email Server<br/>(Nodemailer Alerting)"]
    end

    ERP & WH & SHOP -- "REST API (/api/*, JWT + Cookie)" --> PIPE
    ERP & WH & SHOP <-- "WebSocket (Socket.IO)" --> GW
    PIPE --> MODS
    MODS <--> PRISMA
    CRON --> PRISMA
    PRISMA <--> DB
    MODS -- "HTTP POST /solve/*" --> OR
    MODS -- "HTTP GET /table/v1/driving" --> OSRM
    MODS <-- "QR & Webhook" --> PAY
    MODS -- "Upload / Delete" --> CLOUD
    MODS -- "SMTP TLS" --> SMTP
```

### 4.2. Stack Công nghệ & Phiên bản Thực tế

| Tầng / Nhóm | Công nghệ & Phiên bản xác minh | Vai trò trong dự án |
| :--- | :--- | :--- |
| **Monorepo & Runtime** | `Node.js 22+`, `pnpm 12.23` (`pnpm-workspace.yaml`) | Quản lý thống nhất workspace `backend` và `frontend`, điều phối 3 dịch vụ bằng `scripts/dev-all.mjs` |
| **Backend Core** | **NestJS `^11.2.5`**, **TypeScript `5.9.3`**, Express `^5.2.1` | Kiến trúc phân lớp `Module → Controller → Service → Repository → PrismaService` (16 modules, 20 controllers) |
| **ORM & Database** | **Prisma `^6.19.3`**, **MySQL 8** (`InnoDB`) | 57 Models, 25 Enums, giao dịch ACID `$transaction`, khóa dòng FEFO (`FOR UPDATE`), đồng bộ tên schema không mất dữ liệu (`sync-schema-names.mjs`) |
| **Frontend SPA** | **React `^19.2.8`**, **Vite `^8.2.4`**, **React Router `^7.18.5`** | 115 tệp `.jsx` (77 màn hình/modal), 9 Custom Hooks, Vanilla CSS tách biệt theo từng màn hình (không dùng Tailwind) |
| **UI, Biểu đồ & Bản đồ** | `lucide-react ^1.42`, `recharts ^3.10`, `leaflet ^1.9.4` + `react-leaflet ^5.0` | Dashboard tài chính (P&L, Cash Flow, AR Aging), sơ đồ kho 2D và bản đồ lộ trình giao hàng CVRP/TSP |
| **Real-time & Alerts** | **Socket.IO `^4.8.3`**, `@nestjs/schedule ^12.0`, `@nestjs/terminus ^11.1`, `nodemailer ^11.1` | Đẩy thông báo, `FORCE_LOGOUT`, xác nhận thanh toán VietQR, Health Check `/api/health` và Email cảnh báo SMTP |
| **VRP Microservice** | **Python `3.12`**, **FastAPI `0.115.6`**, **Uvicorn `0.34.0`**, **Pydantic `2.10.6`**, **Google OR-Tools `9.11.4210`** | Giải bài toán tối ưu lộ trình đơn xe (`TSP`) và gom cụm đa xe theo tải trọng/khung giờ (`CVRP`/`VRPTW`) |
| **Export & Bảo mật** | `exceljs ^4.4`, `passport-jwt ^4.0`, `bcryptjs ^3.0`, `class-validator ^0.14`, `cookie-parser` | Xuất báo cáo Excel chuẩn mẫu (`backend/templates/template_rpt083.xlsx`), xác thực JWT kép & validate DTO |
| **Kiểm thử & DevSecOps** | **Jest `30.5.2`**, **Playwright `1.65.2`**, **ESLint `10.16`**, **Oxlint `1.82`**, **Gitleaks v2**, **Docker**, **GitHub Actions**, **Render** | Kiểm thử 4 tầng, phân tích tĩnh 0 lỗi, quét secret & CVE, CI/CD 7 chặng kèm Auto-Rollback |

### 4.3. Tổng hợp 16 NestJS Feature Modules (20 Controllers)

| # | Module (`backend/src/modules/`) | Controllers | Nghiệp vụ đảm nhận |
|---:|---|---|---|
| 1 | `auth` | `auth.controller.ts`, `distributor.controller.ts` | Đăng nhập, Refresh Rotation, Single-Device Logout, Users, RBAC (5 roles × 38 quyền), quản trị NPP |
| 2 | `catalog` | `catalog.controller.ts` | Danh mục sản phẩm, khách hàng, kho, nhà cung cấp, quy trình duyệt hàng mẫu `[S]` |
| 3 | `sales` | `sales.controller.ts` | Đơn bán hàng (SO), giữ chỗ tồn kho FEFO, hủy/đóng đơn, cảnh báo thiếu tồn `RPT005`, xuất Excel |
| 4 | `promotion` | `promotion.controller.ts` | 4 loại khuyến mãi, Engine tính chiết khấu/quà tặng, Công văn KM, Thu hồi KM (`PromotionClaim`) |
| 5 | `purchase` | `purchase.controller.ts` | Đơn mua hàng PO duyệt 2 cấp, gợi ý bổ sung tồn, cấn trừ Claim, nhập kho Inbound D+3 |
| 6 | `inventory` | `inventory.controller.ts`, `wms.controller.ts`, `inventory-count.controller.ts` | RPT083 tồn theo lô, 4 kho logic, sơ đồ Pallet 2D, Cron cảnh báo cận date, điều chỉnh/điều chuyển/đổi trả, kiểm kê 2 cấp |
| 7 | `delivery` | `delivery.controller.ts` | Chuyến xe Outbound, kiểm soát tải trọng ≤ 110%, Auto-Dispatch CVRP/TSP, giao 1 phần, quyết toán COD |
| 8 | `invoice` | `invoice.controller.ts` | Hóa đơn bán hàng (VAT), thanh toán & đối soát công nợ phải thu (AR) |
| 9 | `sales-route` | `sales-route.controller.ts` | Kế hoạch tuyến bán hàng theo tuần (MCP) của NVBH |
| 10 | `report` | `report.controller.ts` | Dashboard, Task Gantt, P&L, Cash Flow & OPEX, `RPT084` AR Aging, `RPT057`, `RPT061`, Hiệu suất đa NPP |
| 11 | `shop` | `shop.controller.ts`, `shop-admin.controller.ts` | Cổng đặt hàng trực tuyến B2C/B2B (`/shop`), duyệt hồ sơ đại lý `STORE`, quản trị Banner & VietQR |
| 12 | `payment` | `payment.controller.ts` | Adapter COD & VietQR, nhận & xác thực Webhook SePay / PayOS (kèm kiểm tra số tài khoản NPP) & Sandbox |
| 13 | `media` | `media.controller.ts` | Upload/xóa ảnh sản phẩm, banner và hồ sơ điểm bán lên Cloudinary CDN |
| 14 | `notification` | `notification.controller.ts` | Lưu trữ thông báo DB & phát thời gian thực qua `EventsGateway` |
| 15 | `health` | `health.controller.ts` | Health Check chuẩn `@nestjs/terminus` (`GET /api/health`) cho Docker & CI/CD |
| 16 | `monitoring` | `monitoring.controller.ts` | Cron kiểm tra sức khỏe 5 phút (`MySQL`, `RAM`, `VRP`) & cảnh báo Email SMTP tự động (cooldown 15 phút) |

### 4.4. Cơ sở dữ liệu Quan hệ (`57` Models & `25` Enums — `backend/prisma/schema.prisma`)

| Nhóm miền dữ liệu | Số bảng | Các bảng cốt lõi | Ràng buộc toàn vẹn trọng tâm |
| :--- | :---: | :--- | :--- |
| **1. Phân quyền, Đa NPP & Danh mục** | 12 | `roles`, `permissions`, `role_permissions`, `distributors`, `users`, `product_categories`, `products`, `product_sample_allocations`, `suppliers`, `retailers`, `customer_accounts`, `warehouses` | `UNIQUE(resource, action)`, `UNIQUE(distributor_id, code)`, `users.distributor_id` nullable chỉ cho `ADMIN` |
| **2. Kho bãi WMS, Pallet 2D & Kiểm kê** | 15 | `warehouse_zones`, `warehouse_pallet_slots`, `stock_lots`, `stock_balances`, `pallet_slot_stocks`, `inventory_transactions`, `inventory_adjustments(items)`, `stock_transfers(items)`, `inventory_counts(items)`, `sales_returns(items)`, `stock_reorder_rules` | `UNIQUE(product_id, warehouse_id, lot_number, status)`, `INDEX(warehouse_id, status, expiry_date)` cho FEFO, sổ cái bất biến |
| **3. Bán hàng (SO), Giao nhận & Tuyến MCP** | 7 | `sales_orders`, `sales_order_items`, `sales_order_item_allocations`, `sales_order_status_histories`, `delivery_trips`, `sales_routes`, `sales_route_stops` | `INDEX(distributor_id, status)`, `UNIQUE(sales_order_id, product_id, is_promotion)` |
| **4. Mua hàng (PO) & Trả hàng NCC** | 5 | `purchase_orders`, `purchase_order_items`, `purchase_order_status_histories`, `purchase_returns`, `purchase_return_items` | `UNIQUE(po_code)`, `UNIQUE(purchase_order_id, product_id)` |
| **5. Tài chính, Hóa đơn AR & VietQR** | 4 | `invoices`, `payments`, `payment_transactions`, `expenses` | `invoices.sales_order_id` `UNIQUE` (1–1), `payment_transactions.provider_txn_id` `UNIQUE` chống xử lý trùng Webhook |
| **6. Khuyến mãi 4 loại & Thu hồi Claim** | 12 | `promotions`, `promotion_percentage_*`, `promotion_combos*`, `promotion_buy_n_get_m*`, `promotion_invoice_discounts`, `promotion_claims`, `promotion_claim_items`, `promotion_claim_orders`, `promotion_claim_po_deductions` | `promotion_claim_orders.sales_order_id` `UNIQUE` chặn thu hồi trùng đơn ở tầng CSDL |
| **7. Thông báo & Banner Web Shop** | 2 | `notifications`, `shop_banners` | `INDEX(receiver_id, is_read)`, `INDEX(placement, is_active, sort_order)` |

### 4.5. Các Quyết định Thiết kế Kiến trúc Trọng tâm (ADRs)

- **ADR-01 (Modular Monolith trên NestJS 11):** Đảm bảo giao dịch ACID `$transaction` xuyên bảng (`SO ↔ Kho ↔ KM ↔ Hóa đơn`) ít độ trễ, vẫn tách bạch domain theo `Controller → Service → Repository → PrismaService`.
- **ADR-02 (Tách Microservice `vrp-engine` bằng Python FastAPI + OR-Tools):** Đưa bài toán tối ưu NP-Hard (CVRP/VRPTW) ra khỏi Node.js Event Loop và tận dụng trực tiếp bộ giải C++ Google OR-Tools (`PATH_CHEAPEST_ARC` + `GUIDED_LOCAL_SEARCH`).
- **ADR-03 (Băm Refresh Token bằng `HMAC-SHA256` + `timingSafeEqual` + `jti`):** Khắc phục triệt để giới hạn 72 bytes của `bcrypt` trên chuỗi JWT (phát hiện từ `BUG-AUTH-002`), hỗ trợ phát hiện tái sử dụng token (Reuse Detection) và chống timing attack.
- **ADR-04 (Tách `quantityOnHand` / `quantityReserved` + Khóa dòng `FOR UPDATE`):** Loại bỏ race condition bán vượt tồn (*oversell*) và bảo toàn sổ cái kho bất biến cho kiểm toán.
- **ADR-05 (Enterprise Ledger Vanilla CSS & Custom Hooks):** Tách sạch logic state/API vào `frontend/src/hooks/` & `services/api.js`; kiểm soát chính xác bố cục bảng kế toán (`tabular-nums`) và in ấn biểu mẫu A4 (`RPT002`, `RPT004`, `RPT006`, `PO`).

---

## 5. Cấu trúc Thư mục Monorepo

```text
He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/
├── package.json                        # Script gốc Monorepo (dev, dev:web, build, lint, db:*)
├── pnpm-workspace.yaml                 # Khai báo 2 workspace: backend, frontend
├── .gitignore / .dockerignore          # Chặn tuyệt đối .env, secrets, logs, build artifacts
├── scripts/
│   └── dev-all.mjs                     # Khởi chạy đồng thời Backend (:3001), Frontend (:5173), VRP (:8001)
├── backend/                            # Backend chính (NestJS 11 + TypeScript)
│   ├── Dockerfile                      # Multi-stage Docker build (Node 22 + pnpm) + HEALTHCHECK /api/health
│   ├── .env.example                    # Template biến môi trường Backend (giá trị placeholder)
│   ├── eslint.config.mjs               # ESLint v10 Flat Config (cấm CommonJS require)
│   ├── jest.config.mjs                 # Jest 30 + ts-jest (coverage threshold >= 70%)
│   ├── prisma/
│   │   ├── schema.prisma               # Lược đồ MySQL 8 chuẩn hóa (57 models, 25 enums)
│   │   ├── sync-schema-names.mjs       # Chuẩn hóa tên bảng/cột không mất dữ liệu trước prisma db push
│   │   ├── seed.js                     # Khởi tạo dữ liệu nền (Roles, NPP-TEST, KHO-TEST, Users)
│   │   ├── seed-roles-permissions.js   # Khởi tạo ma trận 5 Roles × 38 Permissions
│   │   └── seed-demo-rich.js           # Nạp dữ liệu demo đa NPP (3 NPP, tồn kho, SO/PO/KM/AR)
│   ├── scripts/                        # Script bổ sung danh mục, sản phẩm FMCG & ảnh cục bộ
│   ├── templates/
│   │   └── template_rpt083.xlsx        # Biểu mẫu Excel chuẩn xuất báo cáo tồn kho RPT083
│   └── src/                            # 16 Feature Modules, 20 Controllers, 15 file *.spec.ts
│       ├── main.ts                     # Bootstrap cổng 3001, prefix /api, CORS, cookieParser
│       ├── app.module.ts               # Đăng ký Global Guards, Interceptors & Exception Filter
│       ├── common/                     # Guards, Decorators, BigInt/HttpLogging Interceptors, ExcelGenerator
│       ├── config/reports/             # Cấu hình xuất báo cáo mẫu (rpt083.config.ts)
│       ├── events/                     # Socket.IO EventsGateway (Single-Device, Notification, VietQR)
│       ├── prisma/                     # PrismaModule & PrismaService Singleton
│       └── modules/                    # 16 modules nghiệp vụ (auth .. monitoring)
├── frontend/                           # Frontend SPA (React 19 + Vite 8 + Vanilla CSS)
│   ├── .env.example                    # Template biến môi trường Frontend
│   ├── .oxlintrc.json                  # Oxlint v1.82 (104 rules: react & oxc)
│   ├── public/                         # Logo, favicon & ảnh sản phẩm FMCG cục bộ
│   └── src/
│       ├── App.jsx                     # Định tuyến ERP / Thủ kho / Web Shop & RealtimeSocketBridge
│       ├── services/api.js             # Tầng gọi HTTP tập trung (/api/* + auto refresh token)
│       ├── hooks/                      # 9 Custom Hooks (useSalesOrders, usePurchaseOrders, useEscapeKey...)
│       ├── utils/                      # activeDistributor, authPermission, chartFormatters, printInventoryCount
│       ├── components/                 # DmsTopNav, ProtectedRoute, NotificationProvider, Map, Charts, DmsUi
│       └── pages/                      # 77 tệp màn hình/modal thuộc 15 nhóm nghiệp vụ + Web Shop
├── vrp-engine/                         # Microservice Tối ưu lộ trình (Python FastAPI + OR-Tools)
│   ├── Dockerfile                      # Container Python 3.12-slim (:8001)
│   ├── main.py                         # Endpoints: /health, /solve/tsp, /solve/cvrp
│   ├── requirements.txt                # fastapi, uvicorn, pydantic, ortools==9.11.4210
│   └── README.md
├── testing/                            # Hồ sơ & mã nguồn kiểm thử tự động (Playwright E2E & QA Reports)
│   ├── test-plan/test-plan.md          # Chiến lược kiểm thử 4 tầng
│   ├── test-cases/                     # 10 tệp đặc tả Test Case (59 Staging + 37 BATCH-001)
│   ├── automation/                     # Playwright TypeScript (12 spec files + 9 Page Objects)
│   └── reports/                        # qa-summary-report.md & batch-001 regression-report.md
├── docs/                               # Tài liệu kỹ thuật hệ thống (01..05 & docs/backend/*)
├── .agents/                            # Quy chuẩn Coding Convention (AGENTS.md), 7 Skills & check-secrets.mjs
└── .github/workflows/                  # Pipeline CI/CD 7 chặng: ci.yml, cd.yml, rollback.yml
```

---

## 6. Hướng dẫn Cài đặt, Cấu hình & Khởi chạy Cục bộ

### 6.1. Yêu cầu Môi trường

- **Node.js:** `v22.x` trở lên
- **pnpm:** `v12.x` (`corepack enable && corepack prepare pnpm@12.23.0 --activate`)
- **MySQL:** `v8.0+` (đang chạy trên cổng `3306` và tạo sẵn database rỗng, ví dụ `dms_npp`)
- **Python:** `v3.12+` *(tùy chọn — cần khi chạy tính năng tối ưu tuyến giao hàng `vrp-engine` cục bộ)*

### 6.2. Các bước Cài đặt Nhanh

```powershell
# 1. Clone kho mã nguồn
git clone https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger.git
cd He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger

# 2. Cài đặt phụ thuộc toàn Monorepo (Backend + Frontend)
pnpm install --frozen-lockfile

# 3. Tạo tệp biến môi trường từ tệp mẫu (tuyệt đối không commit .env lên Git)
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
# -> Mở backend\.env để điền DATABASE_URL, JWT_SECRET và các khóa tích hợp cần thiết

# 4. Đồng bộ lược đồ Prisma (57 models, 25 enums) lên MySQL & nạp dữ liệu mẫu
pnpm db:generate
pnpm db:push
node backend/prisma/seed-roles-permissions.js
pnpm db:seed
node backend/prisma/seed-demo-rich.js

# 5. (Tùy chọn) Cài đặt môi trường ảo Python cho VRP Engine (Google OR-Tools)
cd vrp-engine
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
cd ..

# 6. Khởi chạy đồng thời 3 dịch vụ (Backend :3001 + Frontend :5173 + VRP :8001)
pnpm dev
```

Sau khi khởi động thành công:
- **Frontend ERP & Web Shop:** `http://localhost:5173` (`/login` và `/shop`)
- **Backend REST API & Health:** `http://localhost:3001/api` · `http://localhost:3001/api/health`
- **VRP Engine API & Docs:** `http://localhost:8001/health` · `http://localhost:8001/docs`

### 6.3. Bảng Biến Môi trường Chính

| Dịch vụ | Tệp mẫu | Nhóm biến môi trường cần thiết |
| :--- | :--- | :--- |
| **Backend (`:3001`)** | [`backend/.env.example`](./backend/.env.example) | **Bắt buộc:** `DATABASE_URL`, `PORT`, `JWT_SECRET`, `FRONTEND_URL`.<br>**Tích hợp tùy chọn:** `VRP_ENGINE_URL`, `OSRM_BASE_URL`, `CLOUDINARY_*`, `VIETQR_*`, `PAYMENT_SANDBOX_MODE`, `SEPAY_WEBHOOK_TOKEN`, `PAYOS_*`, `SMTP_*` & `ALERT_*`. |
| **Frontend (`:5173`)** | [`frontend/.env.example`](./frontend/.env.example) | `VITE_API_URL`, `VITE_SOCKET_URL`, *(tùy chọn)* `VITE_CLOUDINARY_*`. |
| **VRP Engine (`:8001`)** | [`vrp-engine/requirements.txt`](./vrp-engine/requirements.txt) | Không yêu cầu secret; chạy trực tiếp qua `uvicorn main:app --app-dir vrp-engine --port 8001`. |

### 6.4. Tài khoản Mẫu (Môi trường Local sau khi chạy Seed)

> Để bảo đảm quy tắc bảo mật, tệp `README.md` công khai **không lưu mật khẩu thật** của môi trường Staging/Production. Khi chạy cục bộ, mật khẩu khởi tạo mặc định được định nghĩa trực tiếp trong [`backend/prisma/seed.js`](./backend/prisma/seed.js) và [`backend/prisma/seed-demo-rich.js`](./backend/prisma/seed-demo-rich.js).

| Vai trò (`role.code`) | Tên đăng nhập mẫu (Local Seed) | Phạm vi Nhà Phân Phối |
| :--- | :--- | :--- |
| `ADMIN` | `admin@example.com` | Toàn hệ thống (chuyển đổi ngữ cảnh mọi NPP) |
| `ACCOUNTANT` | `KETOAN001`, `kt_kf1292`, `kt_hoanglong` | Cô lập theo từng NPP (`NPP-TEST`, `G-10KF1292`, `NPP-DN-01`) |
| `WAREHOUSE_KEEPER` | `THUKHO001`, `thukho_hoanglong` | Cổng Thủ kho (`/warehouse/*`) theo từng NPP |
| `SALES` | `NVBH001`, `NVBH002`, `NVBH003`, `nvbh_kf1292`, `nvbh_hoanglong` | Cô lập theo từng NPP |
| `DRIVER` | `NVGH001`, `NVGH002` | Cô lập theo từng NPP |
| `CONSUMER` / `STORE` | Đăng ký trực tiếp tại `/shop/auth` | Khách lẻ hoặc Đại lý B2B (giá sỉ 88% sau khi Admin duyệt) |

### 6.5. Các Lệnh Kiểm tra Chất lượng & Đóng gói Docker

```powershell
# Chạy riêng từng dịch vụ
pnpm dev:backend
pnpm dev:frontend
pnpm dev:vrp

# Biên dịch & Kiểm tra tĩnh (Build + Lint)
pnpm --filter dms-npp-backend run build
pnpm --filter dms-npp-frontend run build
pnpm --filter dms-npp-backend run lint
pnpm --filter dms-npp-frontend run lint

# Kiểm thử đơn vị Backend kèm báo cáo độ phủ (Jest Coverage >= 70%)
pnpm --filter dms-npp-backend run test:cov

# Kiểm tra vệ sinh bí mật & lỗ hổng phụ thuộc (Security Hygiene)
node .agents/skills/safe-git-commit/scripts/check-secrets.mjs --all
pnpm audit --audit-level=critical

# Build Docker Image (từ thư mục gốc Monorepo)
docker build -f backend/Dockerfile -t dms-backend:local .
docker build -f vrp-engine/Dockerfile -t dms-vrp-engine:local ./vrp-engine
```

---

## 7. Tổng hợp Dẫn chứng & Kết quả Đánh giá Chất lượng (KPI & TC2.1 – TC2.7)

Toàn bộ số liệu dưới đây được đối chiếu trực tiếp giữa **mã nguồn thực tế**, **GitHub Actions CI/CD** và **Báo cáo Tiểu luận chuyên ngành** ([Google Docs](https://docs.google.com/document/d/1iI03UCHZa7Urz1gP5ooWR1g8ObtWjTJI2KKrMVBbceY/edit?tab=t.op92jyi99qot)).

### 7.1. Đối chiếu Bộ 5 KPI Nghiệp vụ Định lượng (`KPI-01` – `KPI-05`)

| Mã | KPI nghiệp vụ | Mục tiêu cam kết | Kết quả đạt được thực tế | Nguồn minh chứng |
| :---: | :--- | :--- | :--- | :--- |
| **KPI-01** | Độ chính xác tồn kho khả dụng & xuất đúng lô FEFO | `100%` giao dịch nguyên tử, `0` trường hợp bán vượt tồn (*oversell*) | **Đạt 100%** — Tách `quantityOnHand`/`quantityReserved`, khóa dòng `FOR UPDATE`, sổ cái `inventory_transactions` bất biến | `SalesOrderService`, `InventoryService`, Jest Unit Tests |
| **KPI-02** | Tự động tính 4 loại KM & chống thu hồi trùng Claim | `100%` tự động cho 4 loại KM, `0` đơn thu hồi trùng | **Đạt 100%** — Tự tính & đánh giá lại KM khi giao 1 phần; ràng buộc `UNIQUE(sales_order_id)` tại `promotion_claim_orders` | `PromotionService`, `PromotionClaimService`, `promotion.service.spec.ts` |
| **KPI-03** | Kiểm soát tải trọng & thời gian lập lộ trình giao hàng | `0` chuyến vượt `110%` tải trọng; giải tối ưu `≤ 3s` | **Đạt** — Chặn tải trọng cứng; giải TSP `≤ 2s`, CVRP `≤ 3s` bằng Google OR-Tools + OSRM (`timeout 4.5s`, fallback Haversine) | `vrp-engine/main.py`, `RouteOptimizerService`, `delivery.service.spec.ts` |
| **KPI-04** | Rút ngắn thời gian tổng hợp báo cáo tài chính & đối soát COD | Từ nhiều giờ/ngày xuống `< 5 phút`, xuất `.xlsx` trực tiếp | **Đạt** — 9 màn hình Dashboard & báo cáo (`P&L`, `Cash Flow`, `RPT084`, `RPT057`, `RPT061`, `RPT083`) xuất Excel tức thì | `ReportModule`, `backend/templates/template_rpt083.xlsx`, Playwright E2E |
| **KPI-05** | Cô lập dữ liệu đa NPP & bảo mật phiên đăng nhập | `0` bản ghi rò rỉ chéo NPP; `0` lỗ hổng bảo mật Critical | **Đạt 100%** — 6/6 kịch bản cô lập đa NPP đạt `0` rò rỉ; khắc phục `9/9` lỗi `BATCH-001` (`37/37` PASS) | [`regression-report.md`](./testing/reports/batch-001/authentication/regression-report.md), `auth.service.spec.ts` |

### 7.2. Ma trận Tổng hợp 7 Tiêu chí Đánh giá (`TC2.1` – `TC2.7`)

| Tiêu chí | Metric cam kết | Kết quả đo thực tế | Vị trí minh chứng trong Repository | Trạng thái |
| :---: | :--- | :--- | :--- | :---: |
| **TC2.1** | `100%` UC có tiêu chí chấp nhận; `≥ 4` loại sơ đồ; `≥ 5` NFR định lượng | **61/61 UC**; **5 loại sơ đồ** (10 Use Case, 4 Kiến trúc/Triển khai, 71 Sequence, 6 ERD 57 bảng, 45 UI); **8 NFR** định lượng (`ISO/IEC 25010:2023`) | Báo cáo Chương 3–4, [`backend/prisma/schema.prisma`](./backend/prisma/schema.prisma), [`docs/`](./docs) | **Đạt** |
| **TC2.2** | `100%` chức năng cốt lõi (`10/10` `F-01`–`F-10`); môi trường Staging công khai | **10/10** nhóm chức năng hoạt động trên Render Staging công khai; `/api/health` trả HTTP `200` | Staging Render (`frontend`/`backend`), [`testing/reports/qa-summary-report.md`](./testing/reports/qa-summary-report.md) | **Đạt** |
| **TC2.3** | Nhật ký kiểm soát AI (`AI Usage Log`) đối chiếu được commit | Áp dụng bộ luật [`.agents/AGENTS.md`](./.agents/AGENTS.md) + `7` Custom Skills + `10` phiên AI Usage Log đối chiếu từng mã commit | [`.agents/AGENTS.md`](./.agents/AGENTS.md), [`.agents/skills/`](./.agents/skills), Mục 7.7 bên dưới | **Đạt** |
| **TC2.4** | `0` lỗi lint/1000 LOC; `0` Blocker/Critical; `0` secret lộ; `≥ 90%` PR review | **`0` lỗi** ESLint & Oxlint; **`0` secret** (Gitleaks & `check-secrets.mjs`); **`0` CVE Critical**; **86+ commits**, **12 PRs** review chéo | [`backend/eslint.config.mjs`](./backend/eslint.config.mjs), [`frontend/.oxlintrc.json`](./frontend/.oxlintrc.json), [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) | **Đạt** |
| **TC2.5** | Độ phủ lõi `≥ 70%`; `100%` test pass CI; `≥ 4` tầng kiểm thử | **4 tầng kiểm thử**; Jest **`15/15` suites (`87/87` tests PASS)** *(chốt báo cáo 25/12: 13/13 suites, 78/78 tests)*, độ phủ **`93,71%` Lines / `92,58%` Stmts**; Playwright `59` E2E + `37/37` `BATCH-001` | [`backend/jest.config.mjs`](./backend/jest.config.mjs), `backend/src/**/*.spec.ts`, [`testing/`](./testing) | **Đạt** |
| **TC2.6** | `≥ 6` chặng CI/CD; deploy Staging `≤ 15 phút`; có Monitoring & cảnh báo | **7 chặng** CI/CD; **10 lần** deploy tự động (~`6,5 phút`); **90,20%** CI pass (**100%** CD); **Auto-Rollback** + **Email Alert SMTP** | [`.github/workflows/`](./.github/workflows), [`backend/src/modules/monitoring/`](./backend/src/modules/monitoring) | **Đạt** |
| **TC2.7** | Thực nghiệm người dùng (`≥ 10` người; `≥ 90%` tác vụ; `SUS ≥ 80`; `≥ 1` vòng cải tiến) | Khảo sát `N = 34`; SUS 2 vòng: Vòng 1 (`N = 6`: `96,67%`, SUS `73,33`) → Vòng 2 (`N = 5`: **`100%`**, **SUS `81,50`**, **`+9,00`** điểm ghép cặp) | Báo cáo Mục 5.4, Mục 7.6 bên dưới | **Đạt (SUS & tác vụ); hạn chế cỡ mẫu `N=6`** |

### 7.3. Phân tích Tĩnh, Quét Secret & Kỷ luật Git (`TC2.4`)

| Lớp kiểm soát | Công cụ & Tệp cấu hình | Kết quả kiểm chứng trực tiếp | Trạng thái |
| :--- | :--- | :--- | :---: |
| **Backend Static Analysis** | ESLint `v10.16.0` + `typescript-eslint` ([`backend/eslint.config.mjs`](./backend/eslint.config.mjs)) | **`0 errors, 0 warnings`** (cấm tuyệt đối CommonJS `require`) | **PASS** |
| **Frontend Static Analysis** | Oxlint `v1.82.0` ([`frontend/.oxlintrc.json`](./frontend/.oxlintrc.json)) | **`0 errors, 0 warnings`** trên `136` tệp với `104` luật (`react` & `oxc`) | **PASS** |
| **Quét Secret toàn lịch sử Git** | Gitleaks (`gitleaks/gitleaks-action@v2`, `fetch-depth: 0` trong `ci.yml`) | **`0` secret rò rỉ** trên toàn bộ lịch sử commit | **PASS** |
| **Quét Secret nội bộ (Pre-commit & All)** | [`check-secrets.mjs`](./.agents/skills/safe-git-commit/scripts/check-secrets.mjs) | `[safe-git-commit] PASS (all): No secrets or forbidden files detected.` | **PASS** |
| **Kiểm tra lỗ hổng thư viện (CVE)** | `pnpm audit --audit-level=critical` | **`0` lỗ hổng Critical** (exit code `0`) | **PASS** |
| **Giảm trùng lặp & Quy trình Git** | GitHub Flow, Conventional Commits, Pull Requests review chéo | **86+ commits** (`14/08`–`26/12/2026`), **`12` PRs** (`PR #1`–`#12`), Refactor giảm trùng lặp chuyên biệt tại **`PR #11`** | **PASS** |

### 7.4. Kiểm thử 4 Tầng, Độ phủ Mã nguồn & Quản lý Lỗi (`TC2.5`)

#### Chiến lược 4 tầng kiểm thử ([`testing/test-plan/test-plan.md`](./testing/test-plan/test-plan.md))

1. **Tầng 1 — Unit Testing (`Jest v30.5.2`):** Ngưỡng phủ bắt buộc `≥ 70%` statements & lines tại [`backend/jest.config.mjs`](./backend/jest.config.mjs).
2. **Tầng 2 — Integration / API Testing:** CI khởi tạo container **`mysql:8`** thực (`prisma db push`) kết hợp Playwright API kiểm thử JWT, Refresh Rotation, biên DTO và cô lập đa NPP.
3. **Tầng 3 — System / E2E Testing (`Playwright v1.65.2`):** `12` tệp `.spec.ts` + `9` Page Object Models trên Chromium headless (`1440×900`, chụp screenshot & trace khi lỗi).
4. **Tầng 4 — UAT & Regression Testing:** Đối chiếu `10/10` chức năng cam kết (`F-01`–`F-10`) và hồi quy các đợt `BATCH-001`, `B4`, `B9`–`B12`.

#### Độ phủ Mã nguồn Thực tế (`pnpm --filter dms-npp-backend run test:cov`)

- **Kết quả chạy kiểm chứng hiện hành:** **`15/15` Test Suites PASS — `87/87` Unit Tests PASS (100%, `0` failed, `0` skipped)** *(tại mốc chốt báo cáo `25/12/2026`: `13/13` suites / `78/78` tests; sau đó bổ sung thêm `payment.service.spec.ts` và `http-logging.interceptor.spec.ts`)*.

| Mô-đun mã nguồn cốt lõi (`backend/src/modules/...`) | % Statements | % Branches | % Functions | % Lines |
| :--- | ---: | ---: | ---: | ---: |
| `auth/auth.service.ts` | 92.43% | 74.01% | 100.00% | 93.18% |
| `delivery/delivery.service.ts` | 100.00% | 100.00% | 100.00% | 100.00% |
| `health/health.controller.ts` | 100.00% | 100.00% | 100.00% | 100.00% |
| `inventory/inventory-count.service.ts` | 96.77% | 79.01% | 95.23% | 97.27% |
| `inventory/inventory.service.ts` | 98.31% | 90.41% | 100.00% | 99.12% |
| `invoice/invoice.service.ts` | 98.79% | 80.28% | 93.33% | 98.73% |
| `promotion/promotion.service.ts` | 97.62% | 72.32% | 98.48% | 99.14% |
| `purchase/purchase-receiving.service.ts` | 88.46% | 58.82% | 78.57% | 87.14% |
| `purchase/purchase.service.ts` | 100.00% | 100.00% | 100.00% | 100.00% |
| `sales/sales-order.service.ts` | 85.38% | 64.95% | 80.64% | 86.95% |
| `sales/sales.service.ts` | 100.00% | 100.00% | 100.00% | 100.00% |
| **Tổng cộng (`All files` — ngưỡng cam kết `≥ 70%`)** | **92.58%** | **72.30%** | **92.05%** | **93.71%** |

*(Ngoài 10 suite phủ 11 tệp lõi trên — trong đó `purchase.service.spec.ts` phủ cả `purchase-receiving.service.ts`, bộ Jest còn chạy PASS 100% 5 suite chuyên biệt: `jwt.strategy.spec.ts`, `payment.service.spec.ts`, `alert.service.spec.ts`, `health-monitor.service.spec.ts` và `http-logging.interceptor.spec.ts`, tổng cộng 15/15 suites.)*

#### Kiểm thử E2E Staging, Hồi quy Bảo mật `BATCH-001` & Trạng thái Defect

- **Staging E2E (`59` Test Cases — [`qa-summary-report.md`](./testing/reports/qa-summary-report.md)):** Thực thi tự động `52` TC (`7` TC ghi dữ liệu thật đặt `Blocked` theo nguyên tắc an toàn Staging), đạt `47/52` PASS (`90,38%`) ở vòng 1, phát hiện `5` lỗi (`BUG-01`–`BUG-05`) và đã khắc phục toàn bộ.
- **Hồi quy bảo mật `BATCH-001` (`37` Test Cases — [`regression-report.md`](./testing/reports/batch-001/authentication/regression-report.md)):** Nâng tỷ lệ PASS từ `30/37` (`81,08%`) lên **`37/37` PASS (`100%`)**, xử lý dứt điểm **`9/9` lỗi** (`BUG-AUTH-001`–`009`, trong đó có `2` lỗi Critical: rò rỉ hash tại `/api/auth/me` và giới hạn 72 bytes của `bcrypt` trên JWT) và xác minh `6/6` kịch bản cô lập đa NPP đạt `0` bản ghi rò rỉ.
- **Tổng kết Defect:** **`0` Blocker / `0` Critical tồn đọng** — toàn bộ các đợt `BUG-AUTH-001..009` (`PR #5`), `BUG-01..05` (`PR #8`–`#9`), `BUG-B4-011..015` (`PR #10`) và `TDT-65..81` (`PR #12`) đã đóng (`Closed`).

### 7.5. Pipeline CI/CD 7 Chặng, Lịch sử Triển khai & Giám sát (`TC2.6`)

```mermaid
flowchart LR
    S1["1. Build<br/>Prisma + NestJS + Vite"] --> S2["2. Lint<br/>ESLint & Oxlint"]
    S1 --> S3["3. Test & Coverage<br/>MySQL 8 + Jest >=70%"]
    S1 --> S4["4. Security<br/>Gitleaks + Secret + Audit"]
    S2 & S3 & S4 --> S5["5. Docker Buildx<br/>Push GHCR sha-* & latest"]
    S5 --> S6["6. Deploy Staging<br/>Render Hook + /api/health"]
    S6 -- "Health FAIL" --> RB["Auto-Rollback<br/>sha-previous"]
    S6 -- "PASS + Manual Approval" --> S7["7. Deploy Production<br/>Render Hook + /api/health"]
    S7 -. "Khẩn cấp" .-> MRB["Manual Rollback<br/>rollback.yml"]
```

- **Tệp cấu hình:** [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) (4 chặng CI), [`.github/workflows/cd.yml`](./.github/workflows/cd.yml) (3 chặng CD + Auto-Rollback), [`.github/workflows/rollback.yml`](./.github/workflows/rollback.yml) (Manual Rollback có xác minh `docker manifest inspect`), [`backend/Dockerfile`](./backend/Dockerfile) và [`vrp-engine/Dockerfile`](./vrp-engine/Dockerfile).
- **Số liệu vận hành thực tế (GitHub Actions API, `25/12/2026`):** `53` lượt chạy (`46/51 = 90,20%` thành công; riêng CD đạt **`10/10 = 100%`**), **`10` lần triển khai tự động thành công**, thời gian trung bình từ commit lên Staging **`~6,5 phút`** (`3m26s` – `12m40s`, đạt ngưỡng `≤ 15 phút`).
  - Các lượt CD tiêu biểu: [CD #12 (`c14a34f`)](https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/actions/runs/50806087584) · [CD #11 (`78ff339`, `05m18s`)](https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/actions/runs/50805780551) · [CD #10 (`124778c`, `12m40s`)](https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/actions/runs/50572433040) · [CD #8 (`1952727`, `06m00s`)](https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/actions/runs/50353933474) · [CD #7 (`2a5dabf`, `07m37s`)](https://github.com/Tai1337/He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/actions/runs/49560922944).
- **Giám sát sau triển khai (`MonitoringModule`):** Endpoint `GET /api/health` (`@nestjs/terminus`), `HealthMonitorService` chạy Cron `*/5 * * * *` kiểm tra MySQL (`SELECT 1`), RAM Heap/RSS và `vrp-engine`; `AlertService` (`nodemailer`) gửi Email HTML phân cấp (`CRITICAL`, `WARNING`, `RECOVERY`, `INFO`) chống spam bằng cooldown `15` phút cho **5 nguồn sự kiện**: lỗi HTTP `>= 500`, sự cố hạ tầng, tái sử dụng Refresh Token trái phép, Webhook SePay/PayOS sai chữ ký/tài khoản, và Cron quét lô cận/hết hạn `00:05`.

### 7.6. Thực nghiệm Tính khả dụng Người dùng theo Thang đo SUS (`TC2.7`)

Triển khai thực nghiệm 2 vòng trên phiên bản vận hành thật với 5 nhiệm vụ cốt lõi (`NV1` Đăng nhập/Dashboard, `NV2` Lập đơn & FEFO, `NV3` Duyệt đơn & CVRP, `NV4` Thanh toán VietQR & Real-time, `NV5` Tra cứu công nợ & Báo cáo — Mục 5.4 của Báo cáo):

| Chỉ số đo lường (`TC2.7`) | Vòng 1 (`N = 6`, `26–27/12/2026`) | Vòng 2 (`N = 5` ghép cặp, `28–29/12/2026`) | Biến động / Đánh giá |
| :--- | :---: | :---: | :--- |
| **Tỷ lệ hoàn thành 5 nhiệm vụ** | `29/30` (`96,67%`) | **`25/25` (`100,00%`)** | **`+3,33%`** *(Đạt ngưỡng `≥ 90%`)* |
| **Điểm SUS trung bình (`TB ± SD`)** | `73,33 ± 8,01` *(trung vị `70,00`)* | **`81,50 ± 8,77`** *(trung vị `80,00`)* | **`+9,00` điểm ghép cặp** *(Đạt mục tiêu `≥ 80,00`)* |
| **Tỷ lệ đạt chuẩn ngành (`SUS ≥ 68`)** | `3/6` (`50,00%`) | **`5/5` (`100,00%`)** | `100%` người dùng ghép cặp tăng điểm |
| **Q6 — Thiếu nhất quán `(−)`** | `1,83 ± 0,75` | **`1,00 ± 0,00`** | Đạt mức tối ưu tuyệt đối (`1/5`) |
| **Q7 — Học nhanh `(+)` / Q10 — Cần học nhiều `(−)`** | `3,33` / `3,50` | **`4,00` / `2,40`** | Q7 tăng `+0,67`; Q10 giảm `-1,10` |
| **Giá trị TB 3 nhóm tính năng cốt lõi (`/5`)** | `4,06` *(VietQR: `3,67`)* | **`4,47`** *(VietQR: **`4,40`**)* | **`+0,41`** *(VietQR tăng mạnh nhất `+0,73`)* |

- **Cải tiến giữa 2 vòng:** Tối ưu truy vấn tải trang đơn hàng & báo cáo `RPT005`, điều chỉnh bố cục chi tiết SO (đưa khuyến mãi và vị trí xuống dưới bảng sản phẩm), đồng bộ hóa nút thao tác và ổn định luồng cập nhật trạng thái VietQR thời gian thực.
- **Ghi nhận hạn chế minh bạch:** Cỡ mẫu thực nghiệm SUS còn nhỏ (`N = 6` ở Vòng 1, `N = 5` ghép cặp ở Vòng 2, chủ yếu là sinh viên CNTT/Kỹ thuật; người dùng `U06` là nhân viên bán hàng/chủ tiệm tham gia Vòng 1 chưa kịp đo lại Vòng 2).

### 7.7. Kiểm soát Sử dụng LLM / Agentic AI (`TC2.3`)

- **Ràng buộc kiến trúc cố định:** Toàn bộ phiên hỗ trợ AI tuân thủ bắt buộc 8 quy tắc tại [`.agents/AGENTS.md`](./.agents/AGENTS.md) và `7` Custom Skills tại [`.agents/skills/`](./.agents/skills) (`dms-npp-project-context`, `dms-npp-business-rules`, `dms-npp-database-schema`, `dms-npp-api-patterns`, `dms-npp-ui-patterns`, `dms-npp-report-patterns`, `safe-git-commit`).
- **Quy trình kiểm duyệt 4 bước:** Không đưa secret/`.env` vào prompt → Đọc duyệt từng dòng `git diff` → Đối chiếu tài liệu chính thức (NestJS, Prisma, OR-Tools, React) → Xác minh độc lập qua `build`, `lint`, `jest --coverage` và `Playwright`.
- **Đối chiếu commit tiêu biểu:** `0f5f6cb` (`PR #4` lint/CVE), `3eb46dc` (`PR #5` HMAC-SHA256 & `BATCH-001`), `2a5dabf` (`PR #6` WMS 2D & VRP), `f65c793`/`91b1381` (`PR #7`/`#9` RBAC & đa NPP), `3c676d8` (`PR #10` WMS B4), `3babc89` (`PR #11` refactor giảm trùng lặp), `071c384` (sync schema names), `9a6c3e8` (`MonitoringModule`), `0d41903`–`0a2c735` (`PR #12` B9–B12), `73e6e91` (xác thực tài khoản ngân hàng Webhook VietQR).

---

## 8. Phân công Công việc & Đóng góp Thành viên

| STT | Thành viên (MSSV) | Nhiệm vụ chính đảm nhận | Minh chứng mã nguồn & Báo cáo | Tỷ lệ |
| :---: | :--- | :--- | :--- | :---: |
| 1 | **Nguyễn Phước Tài** (`23110306` — `@Tai1337`) | Kiến trúc Monorepo & Prisma/MySQL; phân hệ **Auth/JWT/Refresh Rotation/RBAC/Đa NPP**; **Kho bãi WMS 2D (Pallet, Kiểm kê 2 cấp, FEFO)**; **Microservice `vrp-engine` (Google OR-Tools + OSRM)**; **Web Shop (`/shop`), VietQR (SePay/PayOS), Cloudinary**; **MonitoringModule (Email SMTP)**; **Pipeline CI/CD 7 chặng** (GitHub Actions, Docker, GHCR, Render, Rollback), chuẩn hóa `.agents/` & xử lý lỗi `B4`, `B9`–`B12`. | `61+` commits; `PR #1`, `#3`, `#6`, `#7`, `#9`, `#10`, `#11`, `#12`; bộ Unit Test Jest; Chương 2, Chương 4 (`4.1`–`4.2`, `4.6`) & Chương 5. | **50%** |
| 2 | **Trình Văn Lưu** (`23110260` — `@Luuloneranger`) | Khảo sát nghiệp vụ FMCG (`34` phiếu), phân tích yêu cầu, đặc tả **61 Use Cases (`UC001`–`UC061`)**, lược đồ Use Case & **71 Sequence Diagrams**; thiết kế chi tiết CSDL **57 bảng / 25 enums**; phát triển Backend & Frontend phân hệ **Đơn bán hàng (SO), Tuyến MCP, Khuyến mãi 4 loại & Thu hồi Claim, Đơn mua hàng (PO 2 cấp & Nhập kho), Hóa đơn AR & Báo cáo tài chính** (`P&L`, `Cash Flow`, `RPT005/006/057/061/083/084`); siết RBAC & review chéo Pull Requests. | `40+` commits; các nhánh phân hệ bán hàng, tồn kho, khuyến mãi, quản lý; review & merge `PR #10`, `#11`; Chương 1, Chương 3 & Chương 4 (`4.3`–`4.5`). | **50%** |

---

## 9. Tài liệu Kỹ thuật & Tài liệu Tham khảo (Chuẩn IEEE)

### 9.1. Tài liệu Nội bộ trong Kho Mã nguồn

- **Báo cáo Tiểu luận chuyên ngành (bản chính thức):** [Google Docs — DMS-NPP TradeLedger](https://docs.google.com/document/d/1iI03UCHZa7Urz1gP5ooWR1g8ObtWjTJI2KKrMVBbceY/edit?tab=t.op92jyi99qot)
- **Tài liệu kỹ thuật hệ thống:** [`docs/README.md`](./docs/README.md) · [`01-kien-truc-va-cong-nghe.md`](./docs/01-kien-truc-va-cong-nghe.md) · [`02-luong-nghiep-vu-va-tuong-tac.md`](./docs/02-luong-nghiep-vu-va-tuong-tac.md) · [`03-chi-tiet-ham-backend.md`](./docs/03-chi-tiet-ham-backend.md) · [`04-chi-tiet-ham-frontend.md`](./docs/04-chi-tiet-ham-frontend.md) · [`05-co-so-du-lieu-prisma.md`](./docs/05-co-so-du-lieu-prisma.md)
- **Tài liệu & Báo cáo Kiểm thử:** [`testing/test-plan/test-plan.md`](./testing/test-plan/test-plan.md) · [`testing/reports/qa-summary-report.md`](./testing/reports/qa-summary-report.md) · [`testing/reports/batch-001/authentication/regression-report.md`](./testing/reports/batch-001/authentication/regression-report.md)
- **Tài liệu VRP Engine & Coding Convention:** [`vrp-engine/README.md`](./vrp-engine/README.md) · [`.agents/AGENTS.md`](./.agents/AGENTS.md)

### 9.2. Tài liệu Tham khảo Chính (Chuẩn IEEE)

1. Bộ Tài chính, *Thông tư 200/2014/TT-BTC hướng dẫn Chế độ kế toán Doanh nghiệp*, Hà Nội, 2014.
2. Ngân hàng Nhà nước Việt Nam & NAPAS, *Tiêu chuẩn cơ sở về đặc tả kỹ thuật mã QR hiển thị cho dịch vụ chuyển nhanh NAPAS 247 (VietQR)*, Hà Nội, 2021.
3. Khoa Công nghệ Thông tin — Trường Đại học Công nghệ Kỹ thuật TP. Hồ Chí Minh, *Quy định về bố cục, nội dung và hình thức trình bày báo cáo đồ án (Bộ môn Công nghệ Phần mềm)*, TP. Hồ Chí Minh, 2026.
4. A. Bangor, P. T. Kortum, and J. T. Miller, "An empirical evaluation of the System Usability Scale," *Int. J. Hum.–Comput. Interact.*, vol. 24, no. 6, pp. 574–594, 2008, doi: 10.1080/10447310802205776.
5. R. T. Fielding, *Architectural Styles and the Design of Network-based Software Architectures*, Ph.D. dissertation, Univ. California, Irvine, CA, USA, 2000.
6. ISO/IEC, *Systems and Software Engineering — Systems and Software Quality Requirements and Evaluation (SQuaRE) — Product Quality Model*, ISO/IEC 25010:2023, 2023.
7. M. Jones, J. Bradley, and N. Sakimura, *JSON Web Token (JWT)*, IETF RFC 7519, May 2015. https://datatracker.ietf.org/doc/html/rfc7519
8. R. S. Sandhu, E. J. Coyne, H. L. Feinstein, and C. E. Youman, "Role-based access control models," *IEEE Computer*, vol. 29, no. 2, pp. 38–47, Feb. 1996, doi: 10.1109/2.485845.
9. I. Sommerville, *Software Engineering*, 10th ed. Boston, MA, USA: Pearson, 2016.
10. P. Toth and D. Vigo, Eds., *Vehicle Routing: Problems, Methods, and Applications*, 2nd ed. Philadelphia, PA, USA: SIAM, 2014.
11. Google Developers, "Vehicle Routing Problem (CVRP / VRPTW) — Google OR-Tools Documentation." https://developers.google.com/optimization/routing/cvrp
12. NestJS Core Team, "NestJS Documentation (v11)." https://docs.nestjs.com/
13. Prisma Data, Inc., "Prisma ORM Documentation (v6)." https://www.prisma.io/docs
14. Meta Platforms, Inc., "React 19 Documentation." https://react.dev/
15. Microsoft Corporation, "Playwright End-to-End Testing Documentation." https://playwright.dev/docs/intro
16. Oracle Corporation, "MySQL 8.0 Reference Manual — The InnoDB Storage Engine." https://dev.mysql.com/doc/refman/8.0/en/
17. Project OSRM Contributors, "Open Source Routing Machine (OSRM) HTTP API Documentation." https://project-osrm.org/docs/v5.24.0/api/
18. Socket.IO Contributors, "Socket.IO v4 Documentation." https://socket.io/docs/v4/
19. J. Brooke, "SUS: A 'quick and dirty' usability scale," in *Usability Evaluation in Industry*, London, U.K.: Taylor & Francis, 1996, pp. 189–194.
