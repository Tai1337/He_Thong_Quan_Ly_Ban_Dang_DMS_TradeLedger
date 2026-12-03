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
│   │   ├── schema.prisma        # 49 models, 20 enums (MySQL)
│   │   ├── seed.js              # Dữ liệu mẫu cơ bản
│   │   ├── seed-roles-permissions.js # Ma trận Role - Permission
│   │   └── seed-demo-rich.js    # Dữ liệu demo đầy đủ
│   ├── src/                     # Backend chính (NestJS 11 + TypeScript)
│   │   ├── main.ts              # Bootstrap Express + cookieParser + CORS + prefix /api (port 3001)
│   │   ├── app.module.ts        # Root module + APP_GUARD / APP_INTERCEPTOR / APP_FILTER
│   │   ├── common/              # Decorators, Guards, BigIntInterceptor, HttpExceptionFilter, ExcelGenerator
│   │   ├── config/reports/      # Cấu hình báo cáo (rpt083.config.ts)
│   │   ├── events/              # Socket.IO WebSocket Gateway (EventsGateway)
│   │   ├── prisma/              # PrismaModule, PrismaService, prisma.client.ts
│   │   ├── templates/           # File Excel mẫu (template_rpt083.xlsx)
│   │   └── modules/             # 11 feature modules nghiệp vụ
│   │       ├── auth/            # Đăng nhập, JWT, Refresh Rotation, RBAC, Users, Distributors
│   │       ├── catalog/         # Danh mục Master Data & Hàng mẫu [S]
│   │       ├── delivery/        # Chuyến giao hàng Outbound, điều phối, giao hàng, COD
│   │       ├── inventory/       # RPT083 tồn kho theo lô, sổ giao dịch, Kiểm kê (Stocktake)
│   │       ├── invoice/         # Hóa đơn & thu tiền công nợ (AR)
│   │       ├── notification/    # Thông báo DB + đẩy real-time qua EventsGateway
│   │       ├── promotion/       # 4 loại khuyến mãi, Evaluation Engine, Công văn, Claim bù trừ PO
│   │       ├── purchase/        # Đơn mua hàng (PO) & Nhập kho chuyến xe D+3 (Inbound)
│   │       ├── report/          # RPT005/006/057/061, P&L, Gantt, AR Aging, Cash Flow, Performance
│   │       ├── sales/           # Đơn bán hàng (SO), giữ chỗ FEFO, lịch sử trạng thái
│   │       ├── sales-route/     # Tuyến bán hàng tuần của NVBH (MCP)
│   │       └── shop/            # Cổng bán hàng trực tuyến (/shop)
│   └── server/                  # Backend legacy Express JS (chạy qua `dev:legacy`, giữ để tham khảo/tương thích)
└── frontend/
    └── src/
        ├── App.jsx              # BrowserRouter, Routes, RealtimeSocketBridge (Socket.IO)
        ├── services/api.js      # Toàn bộ HTTP fetch tới Backend (/api/*)
        ├── hooks/               # 6 Custom Hooks quản lý state & fetching theo domain
        ├── utils/               # activeDistributor, authPermission, chartFormatters, printInventoryCount
        ├── components/          # Layout (DmsTopNav), Common (NotificationProvider, ProtectedRoute), shared, ui, DmsUi, Map, Charts
        └── pages/               # 15 nhóm trang nghiệp vụ + Web Shop Portal
```

---

## 4. Cách chạy dự án (từ `package.json`)

```bash
# Chạy đồng thời Backend (NestJS watch) và Frontend (Vite)
pnpm dev

# Chạy riêng từng phần
pnpm dev:backend     # NestJS backend tại http://localhost:3001/api
pnpm dev:frontend    # React SPA tại Vite dev server (mặc định http://localhost:5173)

# Database Prisma
pnpm db:generate     # Generate Prisma Client
pnpm db:push         # Đồng bộ schema.prisma lên MySQL
pnpm db:seed         # Chạy prisma/seed.js
```

> **Lưu ý về tài liệu cũ:** Các file cũ ở thư mục gốc (`overview_database_schema.md`) hoặc trong `.agents/skills/` có đề cập tới Express `server/` hoặc số lượng 27/39 bảng — đó là giai đoạn trước khi codebase được nâng cấp lên **NestJS 11 + TypeScript** (`backend/src/`) và mở rộng lên **49 models / 20 enums** trong `backend/prisma/schema.prisma`. Bộ tài liệu trong `docs/` này được đối chiếu trực tiếp từ mã nguồn hiện tại.
