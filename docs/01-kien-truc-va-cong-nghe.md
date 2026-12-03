# 01. Kiến trúc, Công nghệ và Design Patterns

## 1. Stack công nghệ thực tế

### 1.1 Monorepo & Package Management
- **Package Manager:** `pnpm` workspace (`pnpm-workspace.yaml` quản lý `backend` và `frontend`).
- **Root scripts (`package.json`):** dùng `pnpm --parallel --filter ...` để chạy đồng thời backend và frontend.

### 1.2 Backend (`backend/package.json`)
- **Framework:** **NestJS v11** (`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `@nestjs/config`, `@nestjs/jwt`, `@nestjs/passport`, `@nestjs/websockets`, `@nestjs/platform-socket.io`).
- **Ngôn ngữ:** **TypeScript 5.9** (`target: ES2022`, `module: commonjs`, compile ra `backend/dist/`).
- **HTTP Engine:** Express v5 (`@nestjs/platform-express`) + `cookie-parser` + `cors`.
- **Authentication:** `passport` + `passport-jwt` + `@nestjs/jwt` + `bcryptjs` (hash mật khẩu & hash Refresh Token với `saltRounds = 10`).
- **Validation:** `class-validator` + `class-transformer` trên các DTO.
- **ORM & Database:** **Prisma v6.19.3** kết nối **MySQL**.
- **Real-time:** **Socket.IO v4.8** qua NestJS `EventsGateway` (`@WebSocketGateway`).
- **Excel & Export:** `exceljs` v4.4 (đọc template & tạo buffer `.xlsx`), `xlsx` v0.18, `docx` v9.7, `date-fns` v4.4.

### 1.3 Frontend (`frontend/package.json`)
- **Framework:** **React 19.2** + **Vite 8.2** (`@vitejs/plugin-react`).
- **Ngôn ngữ:** **JavaScript (JSX)** thuần (không dùng TypeScript ở frontend).
- **Routing:** `react-router-dom` v7.18.
- **Styling:** **Vanilla CSS thuần** tách riêng file `.css` cho từng page/component (không dùng Tailwind CSS).
- **UI Icons:** `lucide-react` v1.42.
- **Biểu đồ:** `recharts` v3.10.
- **Bản đồ & Định tuyến giao hàng:** `leaflet` v1.9 + `react-leaflet` v5.0 (nền bản đồ OpenStreetMap + OSRM routing API).
- **Real-time:** `socket.io-client` v4.8.
- **Linter:** `oxlint`.

---

## 2. Kiến trúc tổng thể & luồng xử lý Request

### 2.1 Kiến trúc phân lớp phía Backend (`backend/src/`)

Mỗi request HTTP đi vào NestJS (`http://localhost:3001/api/...`) đi qua chuỗi pipeline toàn cục được khai báo trong `AppModule` (`backend/src/app.module.ts`):

```
[HTTP Request]
      │
      ▼
1. Middleware (main.ts): cookieParser() + CORS (credentials: true) + global prefix /api
      │
      ▼
2. APP_GUARD #1: JwtAuthGuard (common/guards/jwt-auth.guard.ts)
   ├─ Kiểm tra metadata @Public() -> cho qua nếu true
   └─ Ngược lại: chạy JwtStrategy (đọc cookie access_token hoặc Bearer header) -> gắn req.user
      │
      ▼
3. APP_GUARD #2: RolesGuard (common/guards/roles.guard.ts)
   ├─ Đọc @Roles(...) và @RequirePermissions(...)
   ├─ Nếu roleCode === 'ADMIN' -> luôn cho qua (bypass)
   └─ Kiểm tra roleCode nằm trong requiredRoles & đủ mọi permission trong requiredPermissions
      │
      ▼
4. Controller (*.controller.ts): nhận Params/Query/Body/CurrentUser, validate cơ bản, gọi Service
      │
      ▼
5. Service Layer (*.service.ts): xử lý nghiệp vụ, guard clauses, orchestration, $transaction, Notification
      │
      ▼
6. Repository Layer (*.repository.ts): đóng gói Prisma queries phức tạp & lọc theo distributorId
      │
      ▼
7. PrismaService -> MySQL Database
      │
      ▼ (trên đường trả response)
8a. Thành công -> APP_INTERCEPTOR: BigIntInterceptor (chuyển BigInt -> String, Decimal -> Number)
8b. Ngoại lệ  -> APP_FILTER: HttpExceptionFilter (chuẩn hóa JSON { error, message, statusCode, timestamp })
```

> **Lưu ý về phân quyền thực tế trong codebase:** Một số Controller nghiệp vụ (như `SalesController`, `DeliveryController`, `InvoiceController`, `SalesRouteController`, `InventoryController`, phần lớn `PurchaseController`, `ReportController`) hiện đặt `@Public()` ở cấp class để phục vụ gọi trực tiếp từ frontend chưa gắn token đồng bộ ở mọi hàm trong `api.js`, trong khi các thao tác nhạy cảm (`AuthController` quản trị user/role, `DistributorController`, `InventoryCountController`, `PurchaseController.approve/reject`, `CatalogController.approveCommercial/rejectSample`, `PromotionController` create/update/delete/circular/approveClaim/rejectClaim, `ReportController` create/delete expense, `NotificationController`) bắt buộc JWT (`@RequireAuth()` hoặc bỏ `@Public()`) và `@Roles(...)`.

### 2.2 Kiến trúc phía Frontend (`frontend/src/`)

```
[Page / Modal Component (*.jsx)]  ── Chỉ render UI, state giao diện, gọi handler
        │
        ├──► [Custom Hooks (src/hooks/use*.js)] ── Quản lý data state, loading, error, pagination, refetch
        │           │
        │           ▼
        └──► [API Service Layer (src/services/api.js)] ── Tập trung mọi lệnh fetch() sang Backend /api/*
                    │
                    ▼
             [Utilities (src/utils/*)]
             ├─ activeDistributor.js: quản lý NPP đang chọn (ADMIN đa NPP) + bắn event 'dms:distributor-changed'
             ├─ authPermission.js: kiểm tra quyền UI (hasPermission)
             ├─ chartFormatters.js: định dạng VNĐ, số rút gọn, đọc tiền bằng chữ
             └─ printInventoryCount.js: xuất cửa sổ in biên bản kiểm kê A4
```

**Cơ chế phản ứng khi ADMIN chuyển NPP:**
1. Trên `DmsTopNav`, ADMIN chọn một NPP khác (hoặc `ALL`) -> gọi `setAdminSelectedDistributorId(id)`.
2. Hàm này lưu vào `localStorage.getItem('admin_active_distributor_id')` và bắn `window.dispatchEvent(new CustomEvent('dms:distributor-changed'))`.
3. `Layout.jsx` lắng nghe sự kiện `dms:distributor-changed`, tăng state `distributorKey`, làm `<main key={`${user?.id}-${distributorKey}`}>` **remount toàn bộ page hiện tại**, khiến các hooks tự động fetch dữ liệu của NPP mới.

---

## 3. Các Design Patterns được áp dụng trong dự án

### 3.1 Layered Architecture + Facade Pattern (Backend)
- **Mục đích:** Tách biệt tầng HTTP (`Controller`), tầng điều phối/nghiệp vụ (`Service`), và tầng truy vấn (`Repository`), đồng thời giữ API bề mặt gọn cho module lớn.
- **Vị trí áp dụng:**
  - `SalesService` (`sales.service.ts`) làm Facade bọc `SalesOrderService` (`sales-order.service.ts`) + `SalesOrderRepository` (`sales-order.repository.ts`).
  - `PurchaseService` (`purchase.service.ts`) làm Facade hợp nhất `PurchaseOrderService` và `PurchaseReceivingService`.
  - `DeliveryService` (`delivery.service.ts`) làm Facade bọc `DeliveryTripService`.
  - `ReportService` (`report.service.ts`) làm Facade hợp nhất `ReportDataService` và `FinanceReportService`.
  - `ShopService` (`shop.service.ts`) làm Facade kết nối `ShopPortalService` với `EventsGateway`.

### 3.2 Repository Pattern & Dependency Inversion (DIP)
- **Mục đích:** Đóng gói các câu truy vấn Prisma phức tạp (`include`, `where`, phân trang, tính toán tổng hợp) tách khỏi logic nghiệp vụ, dễ test và bảo trì.
- **Vị trí áp dụng:**
  - `CatalogModule` triển khai DIP chuẩn với interface trừu tượng `ICatalogRepository` + injection token `CATALOG_REPOSITORY` (`catalog.repository.interface.ts`), `CatalogRepository` (`catalog.repository.ts`) implement interface và được bind trong `CatalogModule`.
  - Các repository chuyên biệt khác: `SalesOrderRepository`, `InventoryRepository`, `InventoryCountRepository`, `PurchaseOrderRepository`, `PurchaseReceivingRepository`, `DeliveryTripRepository`, `InvoiceRepository`.

### 3.3 Shared Transaction Helper Pattern (DRY)
- **Mục đích:** Tránh lặp lại logic nhập kho phức tạp khi cả luồng nhập theo từng PO đơn lẻ và luồng nhập gộp theo chuyến xe `INBOUND` đều phải thực hiện cùng quy trình cập nhật lô, tồn kho, sổ cái và trạng thái chuyến xe.
- **Vị trí áp dụng:** `backend/src/modules/purchase/purchase-receiving.helper.ts` chứa `normalizeAndValidateReceiveLines` và `executeReceiveLinesInTx`. Cả `PurchaseOrderService.receiveGoods` và `PurchaseReceivingService.receiveTripGoods` đều gọi chung helper này bên trong `$transaction`.

### 3.4 Strategy / Polymorphic Rule Evaluation Pattern
- **Mục đích:** Xử lý 4 loại hình khuyến mãi (`PERCENTAGE`, `COMBO`, `BUY_N_GET_M`, `INVOICE_DISCOUNT`) có cấu trúc bảng con riêng biệt nhưng cùng áp dụng lên 1 giỏ hàng/đơn hàng.
- **Vị trí áp dụng:**
  - Database: mô hình Table-per-Subtype (`promotions` liên kết 1-1 với 4 bảng con `promotion_percentage_discounts`, `promotion_combos`, `promotion_buy_n_get_m`, `promotion_invoice_discounts`).
  - Service: `PromotionService.evaluateOrderPromotions` xử lý tuần tự theo pipeline 4 chiến lược và chọn duy nhất 1 mức `INVOICE_DISCOUNT` có lợi nhất cho khách, đồng thời sinh `upsellHints` gợi ý mua thêm để đạt ngưỡng.
  - `PromotionService.autoGeneratePromotion` áp dụng biến thể Factory theo `autoType` (`BULK_QUANTITY`, `CLEARANCE_STOCK`, `INVOICE_TOTAL`, `BUY_N_GET_M`).

### 3.5 Template-Based & Data-Driven Excel Export Pattern
- **Mục đích:** Tách biệt định dạng mẫu Excel (viền, font, logo, header) ra khỏi mã nguồn xử lý dữ liệu.
- **Vị trí áp dụng:**
  - `backend/src/common/utils/excel-generator.ts` (`generateExcelBuffer`) + `backend/src/config/reports/rpt083.config.ts` (`rpt083Config`): đọc file `template_rpt083.xlsx`, thay thế placeholder `{{exportDate}}`, đổ 31 cột theo metadata config.
  - `ReportDataService.exportReportToExcel({ title, headers, data })` + `ReportController.sendExcelBuffer`: chuẩn hóa xuất Excel cho 8 báo cáo (RPT005, RPT057, RPT006, RPT061, AR Aging, Cash Flow, Purchase-Promo, Distributor Performance) chỉ bằng mảng khai báo cột `headers`.

### 3.6 Singleton Pattern (Prisma & Socket)
- **PrismaService** (`backend/src/prisma/prisma.service.ts`) được cung cấp qua `@Global() PrismaModule`, quản lý vòng đời `$connect`/`$disconnect`. Ngoài ra `prisma.client.ts` export singleton `prisma` để hỗ trợ các hàm wrapper standalone tương thích ngược.
- **EventsGateway** (`backend/src/events/events.gateway.ts`) cung cấp qua `@Global() EventsModule`, giữ `activeSockets` và `userSocketMap` duy nhất trong bộ nhớ tiến trình.

### 3.7 Guard Clause Pattern & ACID Transaction Pattern
- Hầu hết service method kiểm tra điều kiện tiên quyết ngay đầu hàm (`throw BadRequestException / NotFoundException / UnauthorizedException`) thay vì lồng `if/else` sâu.
- Mọi thao tác đụng nhiều bảng (`confirmOrder`, `confirmDelivery`, `approveAndReconcileCount`, `approvePurchaseOrder`, `executeReceiveLinesInTx`, `confirmStopDelivery`, `recordPayment`, `createClaim`, `createDistributor`) đều bọc trong `prisma.$transaction(...)` để đảm bảo tính nguyên tử (all-or-nothing).

### 3.8 Cross-Cutting AOP Pattern (NestJS Guards, Interceptor, Filter)
- `JwtAuthGuard` + `RolesGuard` kiểm soát xác thực và phân quyền tập trung qua metadata decorators (`@Public`, `@RequireAuth`, `@Roles`, `@RequirePermissions`).
- `BigIntInterceptor` giải quyết triệt để lỗi `TypeError: Do not know how to serialize a BigInt` và chuyển `Prisma.Decimal` sang `Number` cho toàn bộ API.
- `HttpExceptionFilter` chuẩn hóa định dạng lỗi JSON toàn hệ thống (và tự bỏ qua nếu stream file Excel đã gửi header).

### 3.9 Frontend Patterns: Custom Hooks, Context Provider, Compound Components & Observer
- **Custom Hook Pattern:** `useSalesOrders`, `usePurchaseOrders`, `usePurchaseOrderForm`, `useDeliveryTrips`, `useInboundDeliveryTrips`, `useInventoryRpt083`.
- **Context + Imperative Modal Pattern:** `NotificationProvider.jsx` cung cấp `notify.{success,error,warning,info}` và `confirm(...)` dạng Promise thay thế `window.confirm`/`window.alert`.
- **Event Bus / Observer trên `window`:** dùng `CustomEvent('dms:distributor-changed')`, `CustomEvent('dms:distributors-updated')`, `CustomEvent('dms:notification')` để đồng bộ giữa `RealtimeSocketBridge`, `DmsTopNav`, `Layout`, và các trang Admin mà không cần Redux/Zustand.
- **Shell & Shared Composition:** dùng cặp `DmsSectionPanel` / `DmsDocumentShell` cho màn hình chứng từ chi tiết và bộ `components/shared/` (`PageHeader`, `FilterToolbar`, `DataTable`, `Pagination`, `StatusBadge`, `ConfirmDialog`) + `components/ui/` cho các màn hình bảng dữ liệu.

---

## 4. Kiến trúc Legacy (`backend/server/`) vs Hiện tại (`backend/src/`)

Trong thư mục `backend/` còn tồn tại thư mục `backend/server/` (Express JS thuần, chạy bằng `npm run dev:legacy` trong `backend/package.json`):
- Đây là phiên bản backend đời đầu viết bằng Express JS + ESM (`server/index.js`, `server/controllers/`, `server/routes/`, `server/services/`, `server/repositories/`, `server/portal/`).
- Hệ thống hiện tại đã chuyển sang **`backend/src/` (NestJS + TypeScript)** với đầy đủ JWT + Refresh Token Rotation, Guards phân quyền, `BigIntInterceptor`, `NotificationModule`, `PromotionClaimService`, `FinanceReportService`...
- Nhiều file trong `backend/src/modules/` vẫn giữ các hàm **standalone wrapper** (dùng `prisma.client.ts`) ở cuối file service/repository để đảm bảo tương thích ngược trong quá trình chuyển đổi từ `server/` sang NestJS.
