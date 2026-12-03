---
name: dms-npp-project-context
description: >
  Cung cấp toàn bộ ngữ cảnh dự án DMS-NPP TradeLedger (Distributor Management System - Nhà Phân Phối).
  Kích hoạt khi người dùng hỏi về dự án, muốn thêm tính năng, viết API, tạo component,
  hoặc làm bất cứ điều gì liên quan đến codebase DMS-NPP.
---

# DMS-NPP TradeLedger — Project Context Skill

## Tổng quan dự án

**Tên:** DMS-NPP TradeLedger (`dms-tradeledger-monorepo`)  
**Mục tiêu:** Hệ thống quản lý phân phối đa Nhà Phân Phối (`distributorId` multi-tenant), kết nối Công ty chủ quản (`ADMIN`), Nhà Phân Phối (`ACCOUNTANT`, `SALES`, `WAREHOUSE_KEEPER`, `DRIVER`) và Cổng đặt hàng trực tuyến (`/shop` cho `CONSUMER` và `STORE`).

## Stack công nghệ thực tế

### Monorepo & Package Manager
- **Workspace:** `pnpm` (`pnpm-workspace.yaml` quản lý `backend` và `frontend`).

### Backend (`backend/` — Chính thức)
- **Framework:** **NestJS v11** (`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `@nestjs/config`, `@nestjs/jwt`, `@nestjs/passport`)
- **Ngôn ngữ:** **TypeScript 5.9** (`backend/src/`)
- **ORM & DB:** **Prisma v6.19.3** với **MySQL** (`backend/prisma/schema.prisma` — **49 models**, **20 enums**)
- **Real-time:** **Socket.IO v4.8** (`EventsGateway` trong `backend/src/events/events.gateway.ts`)
- **Auth & Security:** `passport-jwt`, `bcryptjs`, Access Token + Refresh Token Rotation (`httpOnly` cookies + Bearer), Single-Device Login
- **Validation & Export:** `class-validator`, `class-transformer`, `exceljs`, `xlsx`, `docx`
- *Ghi chú:* Thư mục `backend/server/` là mã nguồn Express JS legacy giữ để tham khảo tương thích (`dev:legacy`), không phát triển tính năng mới tại đây.

### Frontend (`frontend/`)
- **Framework:** **React 19.2** + **Vite 8.2**
- **Ngôn ngữ:** **JavaScript (JSX)** thuần — **KHÔNG dùng TypeScript cho frontend**
- **Styling:** **Vanilla CSS thuần** tách riêng từng page/component — **KHÔNG dùng Tailwind CSS**
- **Thư viện chính:** `react-router-dom` v7, `lucide-react`, `recharts` v3, `leaflet` + `react-leaflet` v5 (bản đồ + OSRM routing), `socket.io-client` v4
- **Linter:** `oxlint` (`frontend/.oxlintrc.json`)

## Cấu trúc thư mục chuẩn

```
He_Thong_Quan_Ly_Ban_Dang_DMS_TradeLedger/
├── package.json                       # Monorepo scripts (pnpm dev, build, lint, db:*)
├── pnpm-workspace.yaml
├── docs/                              # Tài liệu kỹ thuật đối chiếu từ mã nguồn (01..05 & backend/*)
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma              # 49 models, 20 enums (MySQL)
│   │   ├── seed.js / seed-roles-permissions.js / seed-demo-rich.js
│   │   └── dms_npp_demo.sql
│   ├── .env.example                   # Template biến môi trường (KHÔNG commit .env)
│   ├── templates/                     # Excel templates (template_rpt083.xlsx)
│   └── src/
│       ├── main.ts                    # Bootstrap port 3001, global prefix /api, CORS, cookieParser
│       ├── app.module.ts              # Global Guards, BigIntInterceptor, HttpExceptionFilter
│       ├── common/                    # decorators, guards, interceptors, filters, utils/excel-generator.ts
│       ├── config/reports/            # Cấu hình báo cáo Excel (rpt083.config.ts)
│       ├── events/                    # Socket.IO EventsGateway (forceLogout, order:created, notifications)
│       ├── prisma/                    # PrismaModule, PrismaService
│       └── modules/                   # 12 NestJS modules:
│           ├── auth/                  # Auth, JWT, Refresh Rotation, RBAC, Users, Distributors
│           ├── catalog/               # Sản phẩm, Danh mục, Hàng mẫu [S]
│           ├── delivery/              # Chuyến xe Outbound, Tải trọng, Giao 1 phần/Rớt hàng, COD, OSRM
│           ├── inventory/             # RPT083 tồn kho theo lô, Sổ giao dịch, Kiểm kê (Stocktake)
│           ├── invoice/               # Hóa đơn & Thanh toán công nợ (AR)
│           ├── notification/          # Thông báo DB + real-time Socket.IO
│           ├── promotion/             # 4 loại KM, Engine tính KM, Công văn, Thu hồi & Bù trừ PO
│           ├── purchase/              # Đơn mua hàng (PO duyệt 2 cấp) & Nhập kho Inbound D+3
│           ├── report/                # RPT005/006/057/061, P&L, Gantt, RPT084 AR Aging, Cash Flow, Performance
│           ├── sales/                 # Đơn bán hàng (SO), Giữ chỗ FEFO, Lịch sử trạng thái
│           ├── sales-route/           # Tuyến bán hàng tuần của NVBH
│           └── shop/                  # Cổng bán hàng trực tuyến B2C/B2B (/shop)
└── frontend/
    ├── .env.example
    ├── .oxlintrc.json
    └── src/
        ├── App.jsx                    # Routes & RealtimeSocketBridge
        ├── services/api.js            # Toàn bộ HTTP fetch sang /api/*
        ├── hooks/                     # 6 Custom Hooks (useSalesOrders, usePurchaseOrders, ...)
        ├── utils/                     # activeDistributor.js, authPermission.js, chartFormatters.js, printInventoryCount.js
        ├── components/                # Layout (DmsTopNav), Common (NotificationProvider, NotificationContext, ProtectedRoute), shared, ui, DmsUi, Map, Charts
        └── pages/                     # 15 nhóm trang nghiệp vụ + Shop Portal
```

## Quy tắc cốt lõi khi phát triển

### Backend (`backend/src`)
1. Đọc biến môi trường qua `ConfigService.getOrThrow(...)`, không hardcode secret.
2. Mọi API đều nằm dưới global prefix `/api`. Mặc định toàn bộ endpoint được bảo vệ bởi `JwtAuthGuard` và `RolesGuard`; chỉ mở bằng `@Public()` khi thực sự cần public (hoặc dùng `@RequireAuth()`, `@Roles(...)`, `@RequirePermissions(...)`).
3. Không tự tạo `new PrismaClient()` — inject `PrismaService`.
4. `BigIntInterceptor` tự chuyển `BigInt -> String` và `Decimal -> Number` trong JSON response.

### Frontend (`frontend/src`)
1. Mọi lời gọi API phải nằm trong `frontend/src/services/api.js`.
2. Dùng Vanilla CSS riêng cho từng màn hình; giữ bộ 2 màu chủ đạo `#0066da` / nền sáng sạch.
3. Gọi thông báo toast/confirm qua `useNotification()` import từ `src/components/Common/NotificationContext.js`.

## Lệnh chạy dự án

```bash
# Chạy đồng thời Backend (http://localhost:3001/api) và Frontend (http://localhost:5173)
pnpm dev

# Chạy riêng từng workspace
pnpm dev:backend
pnpm dev:frontend

# Build & Lint kiểm tra chất lượng
pnpm --filter dms-npp-backend build
pnpm --filter dms-npp-frontend build
pnpm --filter dms-npp-frontend lint

# Prisma Database
pnpm db:generate
pnpm db:push
pnpm db:seed
```
