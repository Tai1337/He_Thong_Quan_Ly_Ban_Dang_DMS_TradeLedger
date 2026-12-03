# Backend 00: Hạ tầng Dùng chung & Chu trình Xử lý Request (NestJS Core)

Tài liệu này phân tích chi tiết tầng lõi của Backend (`backend/src/`), nơi kiểm soát vòng đời mọi HTTP request, WebSocket connection, Prisma connection, serialization và xử lý lỗi toàn cục.

---

## 1. Khởi động Server (`backend/src/main.ts`)

### `bootstrap()`
- **Mục đích:** Khởi tạo ứng dụng NestJS dựa trên Express và cấu hình middleware toàn cục.
- **Các bước thực thi:**
  1. `NestFactory.create(AppModule)` tạo instance ứng dụng.
  2. `app.use(cookieParser())`: phân tích cookie trong header `Cookie` vào `req.cookies` (phục vụ đọc `access_token` và `refresh_token`).
  3. `app.enableCors({ origin: (origin, cb) => cb(null, true), credentials: true })`: cho phép mọi origin gửi kèm cookie/credentials.
  4. `app.setGlobalPrefix('api')`: gắn tiền tố `/api` cho toàn bộ Controller routes.
  5. `app.listen(process.env.PORT || 3001)`: khởi chạy HTTP + Socket.IO server tại cổng `3001`.

---

## 2. Root Module & Pipeline Toàn cục (`backend/src/app.module.ts`)

`AppModule` import `ConfigModule.forRoot({ isGlobal: true })`, `PrismaModule`, `EventsModule`, `NotificationModule` (cùng 11 feature modules) và đăng ký 4 provider toàn cục theo thứ tự pipeline của NestJS:

```
HTTP Request
  └─► 1. JwtAuthGuard (APP_GUARD)       ─ Xác thực token nếu không có @Public()
        └─► 2. RolesGuard (APP_GUARD)   ─ Kiểm tra @Roles / @RequirePermissions
              └─► 3. Controller Method
                    └─► 4a. BigIntInterceptor (APP_INTERCEPTOR) ─ Chuẩn hóa BigInt & Decimal
                    └─► 4b. HttpExceptionFilter (APP_FILTER)    ─ Chuẩn hóa JSON lỗi
```

---

## 3. Decorators (`backend/src/common/decorators/`)

| Decorator | File | Metadata Key | Cơ chế |
|---|---|---|---|
| `Public()` | `public.decorator.ts` | `isPublic = true` | Đánh dấu route/controller bỏ qua kiểm tra JWT của `JwtAuthGuard`. |
| `RequireAuth()` | `public.decorator.ts` | `isPublic = false` | Ghi đè lại ở cấp method khi Controller cha đang đặt `@Public()` (ví dụ: `PurchaseController.approvePurchaseOrder`, `PromotionController.createPromotion`). |
| `Roles(...roles)` | `roles.decorator.ts` | `roles` | Chỉ định danh sách `roleCode` được phép truy cập (ví dụ `'ADMIN'`, `'WAREHOUSE_KEEPER'`). |
| `RequirePermissions(...perms)` | `permissions.decorator.ts` | `permissions` | Chỉ định danh sách quyền chi tiết dạng `"resource:action"`. |
| `CurrentUser(data?)` | `current-user.decorator.ts` | *(ParamDecorator)* | Lấy `request.user` (hoặc `request.user[data]` nếu truyền key) do `JwtStrategy.validate` gắn vào. |

---

## 4. Guards (`backend/src/common/guards/`)

### 4.1 `JwtAuthGuard` (`jwt-auth.guard.ts`, kế thừa `AuthGuard('jwt')`)
- **`canActivate(context)`:**
  - Dùng `reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])` theo nguyên tắc **method ghi đè class**.
  - Nếu `isPublic === true` → trả `true` ngay (cho qua không cần JWT).
  - Ngược lại gọi `super.canActivate(context)` để kích hoạt `JwtStrategy`.
- **`handleRequest(err, user, info)`:**
  - Nếu có lỗi hoặc `!user` → ném `err || new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn (Access Token)')`.
  - Trả về `user` để gắn vào `req.user`.

### 4.2 `RolesGuard` (`roles.guard.ts`, implement `CanActivate`)
- **`canActivate(context)`:**
  1. Đọc `requiredRoles` (`ROLES_KEY`) và `requiredPermissions` (`PERMISSIONS_KEY`) qua `getAllAndOverride`.
  2. Nếu cả hai đều rỗng → trả `true`.
  3. Lấy `request.user`. Nếu thiếu `user` → trả `false` (`403 Forbidden`).
  4. Xác định `userRoleCode = user.roleCode || user.role?.code || user.roleName || user.role`.
  5. **Quy tắc ADMIN bypass:** Nếu `userRoleCode === 'ADMIN'` → trả `true` ngay (không cần kiểm tra tiếp roles/permissions).
  6. Nếu có `requiredRoles`: kiểm tra `requiredRoles.some(r => r === userRoleCode)`. Sai → `false`.
  7. Nếu có `requiredPermissions`: kiểm tra `requiredPermissions.every(p => (user.permissions || []).includes(p))`. Thiếu bất kỳ quyền nào → `false`.

---

## 5. Interceptor & Exception Filter (`backend/src/common/`)

### 5.1 `BigIntInterceptor` (`interceptors/bigint.interceptor.ts`)
- **`intercept(context, next)`:** Bọc `next.handle()` qua RxJS `map((data) => serializeBigInt(data))`.
- **`serializeBigInt(obj)` (hàm đệ quy):**
  - `null | undefined` → giữ nguyên.
  - `typeof obj === 'bigint'` → `obj.toString()` (tránh lỗi `JSON.stringify` crash với BigInt).
  - Object có method `.toNumber()` (Prisma `Decimal`) → `obj.toNumber()`.
  - Object đã bị serialize dạng Prisma Decimal (`'s' in obj && 'e' in obj && 'd' in obj && Array.isArray(obj.d)`) → chuyển sang `Number`.
  - `Date` hoặc `Buffer` (như stream Excel) → giữ nguyên.
  - `Array` → `obj.map(serializeBigInt)`.
  - Plain object → duyệt từng key và gọi đệ quy `serializeBigInt`.

### 5.2 `HttpExceptionFilter` (`filters/http-exception.filter.ts`)
- **`catch(exception, host)` (`@Catch()` bắt mọi ngoại lệ):**
  1. Nếu `response.headersSent === true` (xảy ra khi controller đã tự `res.send(buffer)` file Excel) → return sớm, không ghi đè response.
  2. Mặc định `status = 500`, `message = 'Lỗi server nội bộ'`.
  3. Nếu `exception instanceof HttpException`: lấy `status = exception.getStatus()` và trích `message` từ string hoặc `{ message, error }` (nếu là mảng lỗi của `class-validator`, nối bằng `', '`).
  4. Nếu là `Error` thường (nhiều Service ném `new Error(...)`): lấy `exception.message` (giữ `status = 500`).
  5. Trả JSON thống nhất: `{ error: message, message, statusCode: status, timestamp }`.

---

## 6. Database Singleton (`backend/src/prisma/`)

- **`PrismaService` (`prisma.service.ts`):** `@Injectable()` kế thừa `PrismaClient`, đọc `DATABASE_URL` từ `ConfigService` trong constructor, triển khai `onModuleInit()` (`$connect()`) và `onModuleDestroy()` (`$disconnect()`). Được export toàn cục qua `@Global() PrismaModule`.
- **`prisma.client.ts`:** Tạo instance `const prisma = new PrismaClient()` độc lập để các hàm standalone wrapper (tương thích ngược với legacy) sử dụng khi gọi không qua NestJS DI.

---

## 7. WebSocket Gateway (`backend/src/events/events.gateway.ts`)

`@Global() EventsModule` cung cấp `EventsGateway` (`@WebSocketGateway({ cors: { origin: '*' } })`) dùng chung cho `AuthModule`, `NotificationModule`, `ShopModule`.

- **Trạng thái bộ nhớ:**
  - `activeSockets: Map<string, string>`: ánh xạ `username.trim().toLowerCase()` → `socketId` (phục vụ Single-Device Login).
  - `userSocketMap: Map<string, string>`: ánh xạ `String(userId)` → `socketId` (phục vụ đẩy thông báo cá nhân).
- **`handleDisconnect(client)`:** Duyệt 2 Map, xóa mục có `socketId === client.id`.
- **`handleRegister(client, payload)` (`@SubscribeMessage('register')`):**
  - Nếu `payload` là string: lưu `activeSockets.set(payload.trim().toLowerCase(), client.id)`.
  - Nếu `payload` là object `{ username?, userId? }`: cập nhật cả `activeSockets` (theo `username`) và `userSocketMap` (theo `userId`).
- **`forceLogout(identity, reason)`:**
  - Tra `existingSocketId = activeSockets.get(identity.trim().toLowerCase())`.
  - Nếu tồn tại: emit cả 2 event `'forceLogout'` và `'FORCE_LOGOUT'` kèm `{ reason, username: identity }` tới `existingSocketId`, ngắt kết nối `clientSocket.disconnect(true)` và xóa khỏi `activeSockets`.
- **`emitToUser(userId, event, data)`:** Tra `userSocketMap.get(String(userId))` và `server.to(socketId).emit(event, data)`.
- **`emitToAll(event, data)`:** Broadcast `server.emit(event, data)`.

---

## 8. Excel Template Generator (`common/utils/excel-generator.ts` & `config/reports/rpt083.config.ts`)

### `generateExcelBuffer(data, config, metaData = {})`
1. Nhận `config = { templateFile, dataStartRow, columns }`.
2. Tìm file mẫu theo 3 đường dẫn ứng viên (`cwd/templates/`, `cwd/src/templates/`, `__dirname/../../templates/`).
3. Đọc workbook qua `ExcelJS`, lấy `worksheets[0]`.
4. Quét các dòng từ `1` tới `Math.max(dataStartRow, rowCount)`: nếu ô chứa chuỗi có dạng `{{key}}` thì thay bằng `metaData[key]`.
5. Từ dòng `dataStartRow`: duyệt mảng `data`, ghi `item[col.key]` vào từng cột `1..columns.length`, kẻ viền `thin` 4 cạnh và gọi `row.commit()`.
6. Trả về `await workbook.xlsx.writeBuffer()`.

*Ví dụ cấu hình:* `rpt083Config` (`config/reports/rpt083.config.ts`) trỏ tới `template_rpt083.xlsx`, `dataStartRow = 5`, khai báo 31 cột từ `distCode`, `distName`, `warehouseCode`... đến `updatedBy`, `updatedAt`.
