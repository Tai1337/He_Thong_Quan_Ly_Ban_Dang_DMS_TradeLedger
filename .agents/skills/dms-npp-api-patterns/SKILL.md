---
name: dms-npp-api-patterns
description: >
  Hướng dẫn các mẫu code (patterns) chuẩn để viết API mới cho hệ thống DMS-NPP trên NestJS + TypeScript.
  Kích hoạt khi người dùng muốn thêm API endpoint mới, viết controller/service/repository,
  thiết lập DTO validation, hoặc xử lý phân quyền và lỗi trong backend.
---

# DMS-NPP API Development Patterns (NestJS + TypeScript)

## Quy trình thêm API mới (Bắt buộc theo thứ tự)

```
1. DTO (nếu có body/query phức tạp): backend/src/modules/{module}/dto/*.dto.ts
2. Repository (nếu query Prisma phức tạp): backend/src/modules/{module}/{module}.repository.ts
3. Service (logic nghiệp vụ, $transaction, guard clause): backend/src/modules/{module}/{module}.service.ts
4. Controller (route, Auth/Role decorator, gọi Service): backend/src/modules/{module}/{module}.controller.ts
5. Module registration: backend/src/modules/{module}/{module}.module.ts (nếu thêm file mới)
6. Frontend API wrapper: frontend/src/services/api.js
```

> **Lưu ý:** KHÔNG thêm controller/route mới vào `backend/server/` (Express legacy).

---

## Global Request Pipeline (`backend/src/app.module.ts`)

1. `APP_GUARD`: `JwtAuthGuard` — mặc định yêu cầu JWT hợp lệ (`access_token` cookie hoặc `Authorization: Bearer ...`), trừ route có `@Public()`.
2. `APP_GUARD`: `RolesGuard` — kiểm tra `@Roles(...)` và `@RequirePermissions(...)`; tài khoản `ADMIN` tự động pass.
3. `APP_INTERCEPTOR`: `BigIntInterceptor` — tự động serialize mọi `BigInt` thành `string` và Prisma `Decimal` thành `number` trong JSON response.
4. `APP_FILTER`: `HttpExceptionFilter` — chuẩn hóa lỗi JSON `{ error, message, statusCode, timestamp }`.

---

## Mẫu Controller & Service & Repository chuẩn (NestJS)

### 1. Repository (`sales-order.repository.ts`)
```ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SalesOrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findManyByDistributor(distributorId: bigint, { page, limit, status }: { page: number; limit: number; status?: string }) {
    const where: any = { distributorId };
    if (status) where.status = status;

    const [data, total] = await Promise.all([
      this.prisma.salesOrder.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          retailer: true,
          items: { include: { product: true } },
        },
      }),
      this.prisma.salesOrder.count({ where }),
    ]);

    return { data, total, page, limit };
  }
}
```

### 2. Service (`sales-order.service.ts`) — Guard Clauses & Transaction
```ts
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SalesOrderRepository } from './sales-order.repository';

@Injectable()
export class SalesOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly salesOrderRepo: SalesOrderRepository,
  ) {}

  async getOrderDetail(id: bigint, distributorId?: bigint) {
    const order = await this.prisma.salesOrder.findFirst({
      where: { id, ...(distributorId ? { distributorId } : {}) },
      include: { retailer: true, warehouse: true, items: { include: { product: true } } },
    });
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }
    return order; // BigIntInterceptor tự convert BigInt/Decimal
  }

  async cancelOrder(id: bigint, reason: string, changedById?: bigint) {
    if (!reason?.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do hủy đơn');
    }

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.salesOrder.findUnique({ where: { id } });
      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
      // ... xử lý hoàn reserved & ghi orderStatusHistory
    });
  }
}
```

### 3. Controller (`sales.controller.ts`) — Phân quyền & DTO
```ts
import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SalesOrderService } from './sales-order.service';

@Controller('sales-orders')
export class SalesController {
  constructor(private readonly salesOrderService: SalesOrderService) {}

  @Get(':id')
  getOne(@Param('id') id: string, @CurrentUser() user: any) {
    const distId = user?.roleCode === 'ADMIN' ? undefined : BigInt(user.distributorId);
    return this.salesOrderService.getOrderDetail(BigInt(id), distId);
  }

  @Roles('ADMIN', 'ACCOUNTANT', 'SALES')
  @Patch(':id/cancel')
  cancel(@Param('id') id: string, @Body('reason') reason: string, @CurrentUser() user: any) {
    return this.salesOrderService.cancelOrder(BigInt(id), reason, user?.id ? BigInt(user.id) : undefined);
  }
}
```

---

## Frontend API Wrapper (`frontend/src/services/api.js`)

Mọi component chỉ import từ `src/services/api.js`, tuyệt đối không gọi `fetch()` trực tiếp:

```js
export async function getSalesOrders(params = {}) {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  ).toString();
  return request(`/sales-orders${query ? `?${query}` : ''}`);
}
```

## Quy tắc Response Format chuẩn

- **Danh sách có phân trang (LSP):** Luôn trả về `{ data, total, page, limit }` (hoặc kèm `pagination` nếu module đó đang quy định).
- **Lỗi HTTP:** Dùng NestJS built-in exceptions (`BadRequestException` 400, `UnauthorizedException` 401, `ForbiddenException` 403, `NotFoundException` 404) để `HttpExceptionFilter` format đồng nhất.
- **Data Isolation:** Mọi truy vấn đọc/ghi của user không phải `ADMIN` đều phải ràng buộc theo `distributorId`.
