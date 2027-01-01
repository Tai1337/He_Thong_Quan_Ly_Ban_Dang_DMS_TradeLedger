# Tài liệu Kỹ thuật Hệ thống DMS-NPP (TradeLedger)

Tài liệu này mô tả toàn diện kiến trúc, công nghệ, các mẫu thiết kế (Design Patterns), luồng hoạt động nghiệp vụ, cơ chế tương tác giữa Frontend – Backend – WebSocket – Database, cũng như logic chi tiết của từng module và hàm trong dự án **DMS-NPP (`dms-tradeledger-monorepo`)**.

---

## 1. Mục lục bộ tài liệu

| Tài liệu | Nội dung chính |
|---|---|
| [01-kien-truc-va-cong-nghe.md](./01-kien-truc-va-cong-nghe.md) | Stack công nghệ thực tế, cấu trúc monorepo, kiến trúc phân lớp NestJS, kiến trúc React SPA, các Design Patterns áp dụng & vị trí cụ thể trong code |
| [02-luong-nghiep-vu-va-tuong-tac.md](./02-luong-nghiep-vu-va-tuong-tac.md) | Sơ đồ và diễn giải chi tiết 8 luồng nghiệp vụ đầu–cuối (Auth/RBAC, Sales Order & Shop Portal, Purchase Order & Inbound D+3, Delivery Trip & OSRM, Inventory & Stocktake, Promotion 4 loại & Claim bù trừ PO, Hàng mẫu/Tuyến/Công nợ/Báo cáo, Notification Real-time) |
| [03-chi-tiet-ham-backend.md](./03-chi-tiet-ham-backend.md) | Đặc tả toàn bộ API endpoints (`/api/*`) và logic từng hàm Controller, Service, Repository, Helper, Guard, Interceptor, Filter, WebSocket Gateway của cả 11 NestJS modules |
| [04-chi-tiet-ham-frontend.md](./04-chi-tiet-ham-frontend.md) | Đặc tả tầng `services/api.js`, Custom Hooks (`hooks/*`), Utilities (`utils/*`), Shared Components (`Layout`, `DmsUi`, `shared`, `Map`, `Charts`), và luồng tương tác của từng Page/Modal |
| [05-co-so-du-lieu-prisma.md](./05-co-so-du-lieu-prisma.md) | Mô tả 49 bảng (models) và 20 enums trong `backend/prisma/schema.prisma`, cơ chế giữ chỗ tồn kho, sổ cái bất biến, đa hình khuyến mãi và mối liên hệ dữ liệu |

---

## 2. Tổng quan dự án

**DMS-NPP (Distributor Management System – TradeLedger)** là hệ thống quản lý phân phối đa Nhà Phân Phối (Multi-tenant theo `distributorId`), kết nối:

1. **Công ty chủ quản (HO / `ADMIN`)**: quản trị danh mục sản phẩm & hàng mẫu `[S]`, ban hành khuyến mãi & công văn, duyệt đơn mua hàng (PO), duyệt phiếu thu hồi khuyến mãi, duyệt kiểm kê kho, theo dõi hiệu suất đa NPP.
2. **Nhà Phân Phối (NPP – `ACCOUNTANT`, `SALES`, `WAREHOUSE_KEEPER`, `DRIVER`)**: quản lý bán hàng (SO), xuất/nhập/kiểm kê kho theo lô & hạn sử dụng (FEFO), lập PO nhập hàng từ NCC, điều phối chuyến giao hàng (Outbound + bản đồ OSRM + đối soát COD), thu hồi khuyến mãi, theo dõi công nợ & báo cáo tài chính (P&L, RPT084 AR Aging, Cash Flow).
3. **Cổng đặt hàng trực tuyến (`/shop`)**: kênh đặt hàng B2C (`CONSUMER`) và B2B (`STORE` - giá sỉ 88%) tự động áp dụng động cơ khuyến mãi và bắn thông báo đơn mới qua Socket.IO.

---

## 3. Bản đồ tổng thể hệ thống

```
dms-tradeledger-monorepo/
├── package.json                 # Monorepo scripts (pnpm --filter)
├── pnpm-workspace.yaml          # Khai báo 2 workspace: backend, frontend
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        # 57 models, 25 enums (MySQL)
│   │   ├── sync-schema-names.mjs # Đồng bộ tên bảng/cột an toàn trước prisma db push
│   │   ├── seed.js              # Dữ liệu mẫu cơ bản
│   │   ├── seed-roles-permissions.js # Ma trận 5 Roles × 38 Permissions
│   │   └── seed-demo-rich.js    # Dữ liệu demo đa NPP đầy đủ
│   ├── templates/               # File Excel mẫu (template_rpt083.xlsx)
│   └── src/                     # Backend chính (NestJS 11 + TypeScript)
│       ├── main.ts              # Bootstrap Express + cookieParser + CORS + prefix /api (port 3001)
│       ├── app.module.ts        # Root module + APP_GUARD / APP_INTERCEPTOR / APP_FILTER
│       ├── common/              # Decorators, Guards, BigIntInterceptor, HttpLoggingInterceptor, HttpExceptionFilter, ExcelGenerator
│       ├── config/reports/      # Cấu hình báo cáo (rpt083.config.ts)
│       ├── events/              # Socket.IO WebSocket Gateway (EventsGateway)
│       ├── prisma/              # PrismaModule, PrismaService, prisma.client.ts
│       └── modules/             # 16 feature modules nghiệp vụ (20 controllers)
│           ├── auth/            # Đăng nhập, JWT, Refresh Rotation, RBAC, Users, Distributors
│           ├── catalog/         # Danh mục Master Data & Hàng mẫu [S]
│           ├── delivery/        # Chuyến giao hàng Outbound, điều phối CVRP/TSP, giao hàng, COD
│           ├── health/          # Health Check (/api/health — @nestjs/terminus)
│           ├── inventory/       # RPT083 tồn kho theo lô, WMS 2D Pallet, Sổ giao dịch, Kiểm kê 2 cấp
│           ├── invoice/         # Hóa đơn & thu tiền công nợ (AR)
│           ├── media/           # Upload/quản lý ảnh Cloudinary
│           ├── monitoring/      # Cron giám sát 5 phút & cảnh báo Email SMTP (Nodemailer)
│           ├── notification/    # Thông báo DB + đẩy real-time qua EventsGateway
│           ├── payment/         # Adapter COD & VietQR (Webhook SePay/PayOS & Sandbox)
│           ├── promotion/       # 4 loại khuyến mãi, Evaluation Engine, Công văn, Claim bù trừ PO
│           ├── purchase/        # Đơn mua hàng (PO duyệt 2 cấp) & Nhập kho chuyến xe D+3 (Inbound)
│           ├── report/          # RPT005/006/057/061, P&L, Gantt, AR Aging, Cash Flow, Performance
│           ├── sales/           # Đơn bán hàng (SO), giữ chỗ FEFO, lịch sử trạng thái
│           ├── sales-route/     # Tuyến bán hàng tuần của NVBH (MCP)
│           └── shop/            # Cổng bán hàng trực tuyến B2C/B2B (/shop)
├── vrp-engine/                  # Microservice tối ưu tuyến (Python FastAPI + Google OR-Tools :8001)
└── frontend/
    └── src/
        ├── App.jsx              # BrowserRouter, Routes, RealtimeSocketBridge (Socket.IO)
        ├── services/api.js      # Toàn bộ HTTP fetch tới Backend (/api/*)
        ├── hooks/               # 9 Custom Hooks quản lý state & fetching theo domain
        ├── utils/               # activeDistributor, authPermission, chartFormatters, printInventoryCount
        ├── components/          # Layout (DmsTopNav), Common (NotificationProvider, ProtectedRoute), shared, ui, DmsUi, Map, Charts
        └── pages/               # 77 tệp màn hình/modal thuộc 15 nhóm nghiệp vụ + Web Shop Portal
```

---

## 4. Cách chạy dự án (từ `package.json`)

```bash
# Chạy đồng thời Backend (:3001), Frontend (:5173) và VRP Engine (:8001)
pnpm dev

# Chạy riêng từng phần
pnpm dev:backend     # NestJS backend tại http://localhost:3001/api
pnpm dev:frontend    # React SPA tại Vite dev server (mặc định http://localhost:5173)
pnpm dev:vrp         # Python FastAPI VRP Engine tại http://localhost:8001

# Database Prisma
pnpm db:generate     # Generate Prisma Client
pnpm db:push         # Đồng bộ schema.prisma lên MySQL
pnpm db:seed         # Chạy prisma/seed.js
```

> **Lưu ý cập nhật:** Các tài liệu chi tiết `01`–`05` trong thư mục `docs/` được biên soạn ở giai đoạn 49 models / 12 modules trước khi bổ sung thêm WMS 2D Pallet, Payment VietQR, Media Cloudinary, Health và Monitoring Email SMTP. Để xem số liệu tổng hợp và dẫn chứng mới nhất (57 models, 25 enums, 16 modules, 20 controllers, 15 Jest suites / 87 tests), vui lòng xem trực tiếp [`README.md`](../README.md) ở thư mục gốc.
