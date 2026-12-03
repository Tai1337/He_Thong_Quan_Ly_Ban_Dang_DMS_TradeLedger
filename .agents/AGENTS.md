---
name: dms-npp-agents-rules
description: >
  Quy tắc hành vi bắt buộc cho AI agent khi làm việc trong dự án DMS-NPP.
  Kích hoạt với mọi thao tác lập trình trong dự án này.
---

# DMS-NPP Agent Rules

## Quy tắc tuyệt đối (KHÔNG ĐƯỢC vi phạm)

1. **ESM Only:** Luôn dùng `import/export`. KHÔNG BAO GIỜ dùng `require()` hoặc `module.exports` trong mã nguồn ứng dụng (`backend/src`, `frontend/src`).
2. **PrismaService Singleton:** KHÔNG khởi tạo `new PrismaClient()` trong controller, service hay repository. Backend NestJS luôn inject `PrismaService` từ `backend/src/prisma/prisma.service.ts`.
3. **BigInt & Decimal Serialization:** Backend đã đăng ký toàn cục `BigIntInterceptor` (`backend/src/common/interceptors/bigint.interceptor.ts`) để tự động chuyển `BigInt -> String` và `Decimal -> Number`. Khi chuyển đổi thủ công hoặc build payload custom (WebSocket/Export), luôn `.toString()` cho `BigInt`.
4. **Data Isolation:** Mọi query đọc/ghi dữ liệu nghiệp vụ phải lọc theo `distributorId` (chỉ `ADMIN` mới được phép xem toàn hệ thống hoặc chọn NPP cụ thể).
5. **API qua services:** KHÔNG gọi `fetch()` trực tiếp trong React component. Mọi HTTP request phải đi qua `frontend/src/services/api.js`.
6. **CSS riêng & Không dùng Tailwind:** Mỗi page/component có file `.css` riêng (`TenTrang.css`). KHÔNG dùng class Tailwind, KHÔNG viết style inline dài hoặc dồn style component vào CSS global.
7. **Ngôn ngữ & Framework:** Frontend dùng React 19 (`.jsx`, JavaScript). Backend chính dùng NestJS 11 + TypeScript (`.ts`) trong `backend/src/` theo kiến trúc phân lớp (KHÔNG thêm tính năng mới vào legacy `backend/server/`).
8. **Bảo mật & Git Hygiene:** KHÔNG BAO GIỜ hardcode secret, `JWT_SECRET`, mật khẩu DB hay API key trong code, skill hoặc tài liệu; KHÔNG commit file `.env`. Biến môi trường backend phải đọc qua `ConfigService.getOrThrow(...)` (hoặc throw lỗi nếu thiếu). Trước mọi thao tác `git add`/`git commit`/`git push`, bắt buộc tuân theo skill `safe-git-commit` và chạy `node .agents/skills/safe-git-commit/scripts/check-secrets.mjs --staged`.

## Quy tắc lập trình

- **Tên file:** `kebab-case` cho NestJS backend (`sales-order.service.ts`), `camelCase` cho JS utils/hooks (`useSalesOrders.js`), `PascalCase` cho JSX component (`SalesOrderList.jsx`).
- **Tên hàm:** `camelCase` bắt đầu bằng động từ (`getOrders`, `createOrder`, `handleSubmit`).
- **Tên route API:** `kebab-case` dưới tiền tố `/api` (`GET /api/sales-orders`, `GET /api/delivery-trips`).
- **Error handling:** Dùng NestJS exceptions (`BadRequestException`, `NotFoundException`, `ForbiddenException`, `UnauthorizedException`) + `HttpExceptionFilter` toàn cục ở backend; hiển thị thông báo rõ ràng qua `useNotification()` / UI state ở frontend.
- **Console.log:** KHÔNG để lại `console.log` trong code production (chỉ dùng `console.error` hoặc NestJS `Logger` khi cần).
- **React Hooks & Fast Refresh:** Tách Context/hook ra file `.js` riêng (như `NotificationContext.js` tách khỏi `NotificationProvider.jsx`); tránh gọi `setState` đồng bộ trực tiếp trong body `useEffect`.

## Thứ tự ưu tiên khi giải quyết vấn đề

1. Đọc tài liệu trong `docs/` và các Skill files trong `.agents/skills/` trước khi code
2. Tuân theo kiến trúc phân lớp NestJS (`Module -> Controller -> Service -> Repository -> PrismaService`) & Frontend (`Page -> Hook -> services/api.js`)
3. Tái sử dụng service/repository/component đã có trước khi viết mới
4. Kiểm tra `pnpm --filter dms-npp-backend build`, `pnpm --filter dms-npp-frontend build` và `pnpm --filter dms-npp-frontend lint` sau khi sửa

---

## Nguyên tắc SOLID & Design Patterns

### 1. Repository Pattern (Backend NestJS)
Tách query Prisma phức tạp (lọc `distributorId`, `include`, phân trang) ra file `*.repository.ts`:

```ts
// backend/src/modules/sales/sales-order.repository.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SalesOrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByDistributor(distributorId: bigint, { page, limit, status }: { page: number; limit: number; status?: string }) {
    return this.prisma.salesOrder.findMany({
      where: { distributorId, ...(status && { status: status as any }) },
      skip: (page - 1) * limit,
      take: limit,
      include: { retailer: true, items: true },
    });
  }
}
```

### 2. Service Layer Pattern (Backend NestJS)
Controller chỉ validate DTO/param và gọi Service; Service xử lý `$transaction`, guard clauses, `EventsGateway` và `NotificationService`.

### 3. Custom Hook Pattern (Frontend)
Tách logic `useState`/`useEffect`/gọi `services/api.js` ra custom hook trong `frontend/src/hooks/` (ví dụ `useSalesOrders.js`, `usePurchaseOrders.js`, `useDeliveryTrips.js`) để component chỉ tập trung render UI.

### 4. Strategy Pattern & Guard Clause Pattern
- Dùng object mapping cho các nhánh xử lý (loại khuyến mãi `PERCENTAGE | COMBO | BUY_N_GET_M | INVOICE_DISCOUNT`, loại điều chỉnh kho `AdjustmentType`, cấu hình báo cáo Excel).
- Dùng guard clauses đầu hàm với `BadRequestException` / `NotFoundException` để giữ độ lồng sâu nông và dễ đọc.
