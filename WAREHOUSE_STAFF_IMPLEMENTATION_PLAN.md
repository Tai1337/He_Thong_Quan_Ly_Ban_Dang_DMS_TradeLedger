# WAREHOUSE STAFF IMPLEMENTATION PLAN
> **Dự án:** DMS-NPP TradeLedger  
> **Mục tiêu:** Xây dựng giao diện Web riêng cho role `WAREHOUSE_STAFF` trong cùng project frontend/backend hiện tại  
> **Phân tích thực tế:** Dựa trên đọc source code, không giả định  
> **Ngày tạo:** 2026-11-28  

---

## PHẦN 1 — ĐÁNH GIÁ HIỆN TRẠNG (Thực tế từ source code)

### 1.1 Kiến trúc tổng thể

| Layer | Công nghệ | Vị trí |
|-------|-----------|--------|
| **Backend** | NestJS + TypeScript + Prisma ORM + MySQL | `backend/src/` |
| **Frontend** | React (JSX) + Vite + React Router v6 | `frontend/src/` |
| **Realtime** | Socket.IO (đã có `EventsGateway`) | `backend/src/events/` |
| **Auth** | JWT (cookie + Bearer), Passport | `backend/src/modules/auth/` |
| **RBAC** | `JwtAuthGuard` + `RolesGuard` + `@Roles()` decorator | `backend/src/common/guards/` |

### 1.2 Cấu trúc Frontend (thực tế)

```
frontend/src/
├── App.jsx                        # Router chính (BrowserRouter + Routes)
├── components/
│   ├── Layout/
│   │   ├── Layout.jsx             # Wrapper đơn giản: DmsTopNav + main
│   │   ├── DmsTopNav.jsx          # Navigation bar với TOP_NAV_GROUPS (permission-based)
│   │   └── DmsTopNav.css
│   ├── Common/
│   │   ├── NotificationProvider.jsx   # Toast + Confirm dialog (useContext)
│   │   └── ErrorBoundary.jsx
│   └── shared/
│       ├── DataTable.jsx
│       └── FilterToolbar.jsx
├── pages/
│   ├── Inventory/InventoryCount/
│   │   ├── InventoryCountList.jsx     # Danh sách phiếu kiểm kê (Admin)
│   │   └── InventoryCountDetail.jsx  # Chi tiết + nhập liệu kiểm kê (Admin)
│   ├── Logistics/
│   │   ├── DeliveryTripList.jsx
│   │   └── DeliveryTripDetail.jsx
│   └── ...
├── services/api.js                # Toàn bộ API calls (đã có inventory, delivery)
└── utils/authPermission.js        # hasPermission(), hasAnyPermissionInResource()
```

**Điểm quan trọng:** `DmsTopNav` đọc `TOP_NAV_GROUPS` và lọc theo `hasPermission()` → menu tự ẩn/hiện theo quyền. Không có layout riêng cho từng role.

### 1.3 Cấu trúc Backend (thực tế)

```
backend/src/
├── app.module.ts                  # Import: EventsModule, AuthModule, InventoryModule, ...
├── events/
│   ├── events.gateway.ts          # Socket.IO: register by username, forceLogout, emitToAll()
│   └── events.module.ts
├── common/
│   ├── guards/
│   │   ├── jwt-auth.guard.ts      # Kiểm tra JWT, bypass @Public()
│   │   └── roles.guard.ts         # @Roles(['ADMIN']), ADMIN bypass mọi permission check
│   └── decorators/
│       ├── roles.decorator.ts     # @Roles()
│       ├── permissions.decorator.ts # @RequirePermissions()
│       └── current-user.decorator.ts
├── modules/
│   ├── inventory/
│   │   ├── inventory-count.controller.ts  # @Public() — CHƯA có Auth guard!
│   │   ├── inventory-count.service.ts     # Logic: create, submit, approve, reject
│   │   ├── inventory-count.repository.ts  # Prisma: DB transaction khi approve
│   │   └── dto/
│   └── delivery/
│       └── delivery-trip.service.ts       # Chuyến xe, trạng thái trip
└── prisma/
    ├── prisma.service.ts          # @Injectable() PrismaService
    └── prisma.client.ts           # singleton prisma client
```

### 1.4 Trạng thái hiện tại theo module

#### ✅ Module Kiểm kê (InventoryCount) — ĐÃ CÓ

| Chức năng | Trạng thái | Ghi chú |
|-----------|-----------|---------|
| Tạo phiếu kiểm kê | ✅ Có | `POST /inventory/counts` |
| Xem danh sách | ✅ Có | `GET /inventory/counts` |
| Xem chi tiết | ✅ Có | `GET /inventory/counts/:id` |
| Nhập số lượng thực tế | ✅ Có | `PUT /inventory/counts/:id/items` |
| Gửi duyệt | ✅ Có | `PATCH /inventory/counts/:id/submit` → `WAITING_APPROVAL` |
| Duyệt (approve + cân kho) | ✅ Có | `PATCH /inventory/counts/:id/approve` → `COMPLETED` + DB transaction |
| Từ chối | ✅ Có | `PATCH /inventory/counts/:id/reject` → `REJECTED` |
| Xuất Excel | ✅ Có | `GET /inventory/counts/:id/export` |
| In phiếu Chrome | ⚠️ **Lỗi trắng** | Cần điều tra CSS print |
| **Phân quyền API** | ❌ **@Public()** | Toàn bộ endpoint kiểm kê bỏ qua Auth! |
| **Thông báo cho Staff** | ❌ Không có | Chưa gửi notification sau khi tạo phiếu |
| Giao phiếu cho Staff | ❌ Không có | Không có trường `assignedToId` trong `InventoryCount` |

#### ✅ Trạng thái DocStatus đang dùng

```
DRAFT → (submit) → WAITING_APPROVAL → (approve) → COMPLETED
                                     ↘ (reject) → REJECTED → (re-submit) → WAITING_APPROVAL
```
> **Quy tắc bảo tồn:** Không thêm `IN_PROGRESS`, không thay đổi `DocStatus` enum.

#### ✅ Socket.IO — ĐÃ CÓ nhưng hạn chế

| Tính năng | Trạng thái |
|-----------|-----------|
| `EventsGateway` với CORS `*` | ✅ Có |
| `register(identity)` — dùng **username** làm key | ✅ Có |
| `forceLogout()` — emit tới socket cụ thể | ✅ Có |
| `emitToAll()` — broadcast toàn bộ | ✅ Có |
| Emit tới **user cụ thể** (by userId) | ❌ **Chưa có** — cần thêm `emitToUser(userId, event, data)` |
| Persist notification vào DB | ❌ **Chưa có** |
| `Notification` model | ❌ **Chưa có** — cần tạo mới |

#### ✅ Authentication

- `JwtStrategy.validate()` trả về `{ id, username, roleCode, roleName, permissions[], distributorId }`
- `RolesGuard`: ADMIN bypass tất cả, các role khác bị kiểm tra `roleCode` + `permissions`
- Frontend: `localStorage.current_user` + socket `register(user.email)` ← dùng **email** (thực ra là username)

#### ❌ Những gì CHƯA CÓ

| Thành phần | Mô tả |
|-----------|-------|
| `Notification` model (DB) | Chưa có bảng lưu thông báo |
| `NotificationModule` (backend) | Chưa có service/controller |
| Giao diện Thủ kho | Không có route, layout, page nào cho `WAREHOUSE_STAFF` |
| Phân quyền API kiểm kê | Tất cả endpoint `@Public()` — bất kỳ ai cũng gọi được |
| Lý do từ chối (reject reason) | Lưu vào `notes` field, không có field riêng |
| `emitToUser()` trên Gateway | Chỉ có `emitToAll()` |

---

## PHẦN 2 — PHÂN TÍCH NGHIỆP VỤ

### 2.1 Luồng Kiểm kê hoàn chỉnh (tái sử dụng model hiện tại)

```
Admin tạo phiếu InventoryCount (status=DRAFT)
    ↓
[EVENT] STOCKTAKE_ASSIGNED → Thủ kho nhận notification qua Socket
    ↓
Thủ kho mở phiếu → xem danh sách InventoryCountItem
    ↓
Thủ kho nhập actualQuantity + reason (PUT /inventory/counts/:id/items)
    ↓
Thủ kho submit (PATCH /inventory/counts/:id/submit) → status=WAITING_APPROVAL
[EVENT] STOCKTAKE_SUBMITTED → Admin nhận notification
    ↓
Admin review → Approve hoặc Reject
    ↓ [APPROVE]                    ↓ [REJECT]
status=COMPLETED               status=REJECTED
DB Transaction:                [EVENT] STOCKTAKE_REJECTED → Thủ kho
- stockBalance.upsert           Thủ kho sửa và submit lại
- inventoryTransaction.create
- inventoryAdjustment.create
[EVENT] STOCKTAKE_APPROVED → Thủ kho
```

**Lưu ý quan trọng:**
- Không tạo bảng `stocktake_session` mới vì `InventoryCount` đã đủ
- Không thêm trạng thái `IN_PROGRESS` vào `DocStatus`
- Khi reject → staff sửa lại (PUT items) rồi submit lại (WAITING_APPROVAL)
- `approveAndReconcileCount()` đã có DB transaction đầy đủ ✅

### 2.2 Luồng Xuất kho (Delivery Trip)

```
Admin tạo DeliveryTrip → gán đơn hàng (ALLOCATED) → đổi trip status=WAITING_SHIP
[EVENT] STOCK_EXPORT_REQUESTED → Thủ kho nhận notification
    ↓
Thủ kho xem chi tiết chuyến xe, danh sách đơn hàng và sản phẩm
    ↓
Thủ kho chuẩn bị hàng thực tế → Xác nhận xuất (đã có trong DeliveryTripDetail)
[EVENT] STOCK_EXPORT_COMPLETED → Admin
```

---

## PHẦN 3 — CÁC THAY ĐỔI DATABASE CẦN THỰC HIỆN

### 3.1 Chỉ tạo 1 model mới: `Notification`

> **Nguyên tắc:** Không sửa bất kỳ field nào của các model hiện có.

```prisma
// Thêm vào schema.prisma

enum NotificationType {
  STOCKTAKE_ASSIGNED       // Admin tạo phiếu → Thủ kho
  STOCKTAKE_SUBMITTED      // Thủ kho gửi kết quả → Admin
  STOCKTAKE_APPROVED       // Admin duyệt → Thủ kho
  STOCKTAKE_REJECTED       // Admin từ chối → Thủ kho
  STOCK_EXPORT_REQUESTED   // Chuyến xe WAITING_SHIP → Thủ kho
  STOCK_EXPORT_COMPLETED   // Thủ kho xác nhận xuất → Admin
}

model Notification {
  id          BigInt           @id @default(autoincrement())
  type        NotificationType
  title       String           @db.VarChar(200)
  body        String           @db.Text
  receiverId  BigInt           @map("receiver_id")
  senderId    BigInt?          @map("sender_id")
  referenceId BigInt?          @map("reference_id")     // id của InventoryCount / DeliveryTrip
  refType     String?          @db.VarChar(50) @map("ref_type")  // "inventory_count" | "delivery_trip"
  navigateTo  String?          @db.VarChar(255) @map("navigate_to")  // URL frontend
  isRead      Boolean          @default(false) @map("is_read")
  readAt      DateTime?        @map("read_at")
  createdAt   DateTime         @default(now()) @map("created_at")

  receiver    User  @relation("NotificationReceiver", fields: [receiverId], references: [id])
  sender      User? @relation("NotificationSender", fields: [senderId], references: [id])

  @@index([receiverId, isRead])
  @@index([createdAt])
  @@map("notifications")
}
```

### 3.2 Thêm relation ngược vào `User`

```prisma
// Thêm vào model User (chỉ thêm 2 dòng relation, không sửa field):
model User {
  // ... fields hiện có giữ nguyên ...

  // Thêm vào:
  notificationsReceived  Notification[] @relation("NotificationReceiver")
  notificationsSent      Notification[] @relation("NotificationSender")
}
```

### 3.3 Lý do từ chối (Reject Reason)

Hiện tại `rejectCount()` lưu reason vào `InventoryCount.notes` (append `[Lý do: ...]`). **Giữ nguyên hành vi này**, không thêm field mới. Frontend của Staff sẽ parse từ `notes` hoặc hiển thị toàn bộ nội dung `notes`.

---

## PHẦN 4 — KẾ HOẠCH BACKEND

### PHASE 1: Bật Auth cho InventoryCount + Role Guard

**File cần sửa:** `backend/src/modules/inventory/inventory-count.controller.ts`

| Endpoint | Hiện tại | Cần sửa |
|----------|---------|---------|
| `GET /inventory/counts` | `@Public()` | Yêu cầu JWT, ADMIN hoặc WAREHOUSE_STAFF |
| `GET /inventory/counts/:id` | `@Public()` | Yêu cầu JWT, kiểm tra quyền xem |
| `POST /inventory/counts` | `@Public()` | Chỉ ADMIN |
| `PUT /inventory/counts/:id/items` | `@Public()` | ADMIN hoặc WAREHOUSE_STAFF |
| `PATCH /inventory/counts/:id/submit` | `@Public()` | Chỉ WAREHOUSE_STAFF |
| `PATCH /inventory/counts/:id/approve` | `@Public()` | Chỉ ADMIN |
| `PATCH /inventory/counts/:id/reject` | `@Public()` | Chỉ ADMIN |
| `GET /inventory/counts/:id/export` | `@Public()` | ADMIN hoặc WAREHOUSE_STAFF |

**Cách implement:**
```typescript
// Xóa @Public() ở class level
// Thêm @Roles(['ADMIN', 'WAREHOUSE_STAFF']) hoặc @Roles(['ADMIN']) từng endpoint
// Inject @CurrentUser() để lấy distributorId từ token (không lấy từ query param nữa)
```

> ⚠️ **Rủi ro:** Hiện tại `distributorId` lấy từ `query.distributorId || 1`. Khi bật Auth, cần dùng `user.distributorId` từ JWT. Phải test kỹ để không break chức năng Admin hiện tại.

### PHASE 2: Tạo NotificationModule (Backend)

**File cần tạo:**

```
backend/src/modules/notification/
├── notification.module.ts
├── notification.controller.ts
├── notification.service.ts
└── dto/
    └── query-notification.dto.ts
```

**API cần tạo:**

| Method | Path | Mô tả | Role |
|--------|------|-------|------|
| `GET` | `/notifications` | Lấy notifications của user đang login | ALL |
| `PATCH` | `/notifications/:id/read` | Đánh dấu đã đọc | ALL |
| `PATCH` | `/notifications/read-all` | Đánh dấu tất cả đã đọc | ALL |
| `GET` | `/notifications/unread-count` | Số notification chưa đọc | ALL |

**notification.service.ts:**
```typescript
@Injectable()
export class NotificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async createAndEmit(data: {
    type: NotificationType;
    title: string;
    body: string;
    receiverId: bigint;
    senderId?: bigint;
    referenceId?: bigint;
    refType?: string;
    navigateTo?: string;
  }) {
    // 1. Lưu DB
    const notification = await this.prisma.notification.create({ data });
    
    // 2. Emit realtime tới receiver
    this.eventsGateway.emitToUser(
      notification.receiverId.toString(),
      'notification',
      { ...notification, id: notification.id.toString() }
    );
    
    return notification;
  }
}
```

### PHASE 3: Thêm `emitToUser()` vào EventsGateway

**File cần sửa:** `backend/src/events/events.gateway.ts`

```typescript
// Thêm Map lưu userId → socketId (song song với activeSockets dùng username)
private userSocketMap: Map<string, string> = new Map(); // userId → socketId

@SubscribeMessage('register')
handleRegister(client: Socket, payload: { username: string; userId?: string }) {
  if (payload.username) {
    this.activeSockets.set(payload.username.trim().toLowerCase(), client.id);
  }
  if (payload.userId) {
    this.userSocketMap.set(payload.userId, client.id);
  }
}

emitToUser(userId: string, event: string, data: any) {
  const socketId = this.userSocketMap.get(userId);
  if (socketId && this.server) {
    this.server.to(socketId).emit(event, data);
  }
}
```

**File cần sửa:** `frontend/src/App.jsx` — cập nhật socket.emit('register') truyền thêm `userId`:
```javascript
socket.emit('register', { username: user.email, userId: user.id });
```

### PHASE 4: Trigger Notification từ InventoryCountService

**File cần sửa:** `backend/src/modules/inventory/inventory-count.service.ts`

Inject `NotificationService`, gọi sau mỗi action:

| Action | Trigger | Người nhận | navigateTo |
|--------|---------|------------|------------|
| `createCount()` | Phiếu được tạo | Tất cả WAREHOUSE_STAFF của distributor | `/warehouse/stocktake/:id` |
| `submitCount()` | Staff gửi duyệt | Tất cả ADMIN của distributor | `/inventory/counts/:id` |
| `approveCount()` | Admin duyệt | Staff (createdBy) | `/warehouse/stocktake/:id` |
| `rejectCount()` | Admin từ chối | Staff (createdBy) | `/warehouse/stocktake/:id` |

> **Cách tìm Thủ kho:** Query `prisma.user.findMany({ where: { distributorId, role: { code: 'WAREHOUSE_STAFF' } } })`

### PHASE 5: Trigger Notification từ DeliveryTripService

**File cần sửa:** `backend/src/modules/delivery/delivery-trip.service.ts`

Khi `updateTripStatus()` chuyển sang `WAITING_SHIP`:
```typescript
// Gửi notification tới WAREHOUSE_STAFF
await notificationService.createAndEmit({
  type: NotificationType.STOCK_EXPORT_REQUESTED,
  title: 'Yêu cầu xuất kho mới',
  body: `Chuyến xe ${trip.tripCode} cần chuẩn bị xuất hàng`,
  receiverId: warehouseStaffUser.id,
  referenceId: trip.id,
  refType: 'delivery_trip',
  navigateTo: `/warehouse/delivery/${trip.id}`,
});
```

---

## PHẦN 5 — KẾ HOẠCH FRONTEND

### 5.1 Chiến lược không tạo project mới

**Tái sử dụng:**
- Cùng `App.jsx` router, thêm routes mới prefix `/warehouse/`
- Cùng `Layout.jsx` và `DmsTopNav.jsx` — DmsTopNav sẽ hiển thị menu Thủ kho dựa trên role
- Cùng `NotificationProvider.jsx` toast system
- Cùng `src/services/api.js` — thêm các hàm mới
- Cùng `src/utils/authPermission.js` — đã có `hasPermission()`
- Cùng `src/components/shared/DataTable.jsx`, `FilterToolbar.jsx`

### 5.2 Routing cần thêm vào `App.jsx`

```jsx
// Thêm imports
import WarehouseDashboard from './pages/Warehouse/WarehouseDashboard';
import WarehouseStocktakeList from './pages/Warehouse/Stocktake/WarehouseStocktakeList';
import WarehouseStocktakeDetail from './pages/Warehouse/Stocktake/WarehouseStocktakeDetail';
import WarehouseDeliveryList from './pages/Warehouse/Delivery/WarehouseDeliveryList';
import WarehouseDeliveryDetail from './pages/Warehouse/Delivery/WarehouseDeliveryDetail';
import WarehouseNotifications from './pages/Warehouse/WarehouseNotifications';

// Thêm routes (sau route /shop):
<Route path="/warehouse" element={...Layout + WarehouseDashboard} />
<Route path="/warehouse/stocktake" element={...Layout + WarehouseStocktakeList} />
<Route path="/warehouse/stocktake/:id" element={...Layout + WarehouseStocktakeDetail} />
<Route path="/warehouse/delivery" element={...Layout + WarehouseDeliveryList} />
<Route path="/warehouse/delivery/:id" element={...Layout + WarehouseDeliveryDetail} />
<Route path="/warehouse/notifications" element={...Layout + WarehouseNotifications} />
```

**Thêm ProtectedRoute component** để redirect non-WAREHOUSE_STAFF ra ngoài:
```jsx
// src/components/Common/ProtectedRoute.jsx (mới)
const ProtectedRoute = ({ user, allowedRoles, children }) => {
  const roleCode = user?.roleCode;
  if (!user) return <Navigate to="/login" />;
  if (allowedRoles && !allowedRoles.includes(roleCode)) return <Navigate to="/" />;
  return children;
};
```

### 5.3 Menu DmsTopNav cho WAREHOUSE_STAFF

**File cần sửa:** `frontend/src/components/Layout/DmsTopNav.jsx`

Thêm group mới vào `TOP_NAV_GROUPS` (tự ẩn với user không phải WAREHOUSE_STAFF):

```javascript
{
  id: 'warehouse',
  label: '🏭 Thủ kho',
  requiredRole: 'WAREHOUSE_STAFF',  // Chỉ hiện với WAREHOUSE_STAFF
  items: [
    { label: 'Dashboard Thủ kho', path: '/warehouse', icon: Home },
    { label: 'Phiếu kiểm kê của tôi', path: '/warehouse/stocktake', icon: ClipboardCheck },
    { label: 'Yêu cầu xuất kho', path: '/warehouse/delivery', icon: Truck },
    { label: 'Thông báo', path: '/warehouse/notifications', icon: Bell },
  ],
},
```

Cập nhật `hasPermission()` trong `visibleGroups` filter để check `requiredRole`:
```javascript
.filter((group) => {
  if (group.requiredRole) {
    return (currentUser?.roleCode === group.requiredRole);
  }
  if (group.requiredPermission) {
    return hasPermission(currentUser, group.requiredPermission);
  }
  return true;
})
```

**Thêm Notification Bell thực (kết nối DB):**

Hiện tại `notifications` trong `DmsTopNav` là **hardcode**. Cần kết nối API thực:
```javascript
// Trong DmsTopNav: thêm state
const [dbNotifications, setDbNotifications] = useState([]);
const [unreadCount, setUnreadCount] = useState(0);

// useEffect fetch từ API /notifications?limit=5
// Socket.on('notification', ...) → update state
```

### 5.4 Danh sách các trang cần tạo mới

#### A. `WarehouseDashboard.jsx` + `.css`
**Path:** `frontend/src/pages/Warehouse/WarehouseDashboard.jsx`

Hiển thị:
- Số phiếu kiểm kê chờ thực hiện (status=DRAFT, assigned to me)
- Số phiếu chờ duyệt (status=WAITING_APPROVAL)  
- Số phiếu bị từ chối cần xử lý lại (status=REJECTED)
- Số chuyến xe chờ xuất kho (trip status=WAITING_SHIP)
- Danh sách thông báo gần nhất

API sử dụng:
- `GET /inventory/counts?limit=5` (filter theo role tự động ở backend)
- `GET /logistics/delivery-trips?status=WAITING_SHIP&limit=5`
- `GET /notifications?unread=true&limit=10`

#### B. `WarehouseStocktakeList.jsx` + `.css`
**Path:** `frontend/src/pages/Warehouse/Stocktake/WarehouseStocktakeList.jsx`

**Khác với** `InventoryCountList.jsx` (Admin):
- Chỉ hiển thị phiếu liên quan (backend filter theo role)
- Không có nút "Tạo phiếu kiểm kê"
- Badge trạng thái ưu tiên: REJECTED (đỏ) > DRAFT (xanh xám) > WAITING_APPROVAL (vàng)
- Filter: Trạng thái, Thời gian

**Có thể tái sử dụng:** `src/components/shared/DataTable.jsx`, `FilterToolbar.jsx`

#### C. `WarehouseStocktakeDetail.jsx` + `.css`
**Path:** `frontend/src/pages/Warehouse/Stocktake/WarehouseStocktakeDetail.jsx`

**Khác với** `InventoryCountDetail.jsx` (Admin):

| Tính năng | Admin (`InventoryCountDetail`) | Staff (`WarehouseStocktakeDetail`) |
|-----------|-------------------------------|-----------------------------------|
| Nhập actualQuantity | ✅ Có | ✅ Có |
| Nhập reason | ✅ Có | ✅ Có (bắt buộc khi lệch) |
| Nút "Gửi duyệt" | ✅ Có | ✅ Có |
| Nút "Phê duyệt" | ✅ Có | ❌ Ẩn |
| Nút "Từ chối" | ✅ Có | ❌ Ẩn |
| Tạo phiếu | ✅ Có | ❌ Ẩn |
| In phiếu | ✅ Có | ✅ Có |
| Hiển thị lý do từ chối | ❌ Chưa rõ ràng | ✅ **Alert nổi bật** |
| Chỉnh sửa sau REJECTED | Không apply | ✅ Cho phép submit lại |

> **Tái sử dụng tối đa:** Copy logic từ `InventoryCountDetail.jsx`, ẩn các control Admin-only dựa trên `user.roleCode !== 'ADMIN'`.

**Có thể render cùng component** `InventoryCountDetail.jsx` với prop `mode="staff"` hoặc tạo file mới. **Khuyến nghị: tạo file riêng** để tránh rối logic.

#### D. `WarehouseDeliveryList.jsx` + `.css`
**Path:** `frontend/src/pages/Warehouse/Delivery/WarehouseDeliveryList.jsx`

Hiển thị `DeliveryTrip` với `status = WAITING_SHIP | SHIPPING` → staff cần chuẩn bị.  
Tái sử dụng API `GET /logistics/delivery-trips?status=WAITING_SHIP`.

#### E. `WarehouseDeliveryDetail.jsx` + `.css`
**Path:** `frontend/src/pages/Warehouse/Delivery/WarehouseDeliveryDetail.jsx`

Tái sử dụng phần lớn từ `DeliveryTripDetail.jsx`.  
Thêm context rõ ràng cho thủ kho: danh sách sản phẩm cần xuất, kho, trọng lượng.

#### F. `WarehouseNotifications.jsx` + `.css`
**Path:** `frontend/src/pages/Warehouse/WarehouseNotifications.jsx`

Danh sách toàn bộ notification với pagination, filter unread, mark-all-read.

### 5.5 Services API cần thêm vào `api.js`

```javascript
// --- NOTIFICATION API ---
export const getNotifications = async (params = {}) => { ... }
export const getUnreadNotificationCount = async () => { ... }
export const markNotificationRead = async (id) => { ... }
export const markAllNotificationsRead = async () => { ... }

// --- WAREHOUSE STAFF API (wrapper trên endpoints hiện có) ---
// Không cần tạo endpoint mới, dùng lại inventory counts API
// Chỉ thêm helper functions với default params
export const getMyStocktakes = async (filters = {}) => 
  getInventoryCounts({ ...filters });
// (backend sẽ tự filter theo role của user đang login)
```

---

## PHẦN 6 — SỬA LỖI IN PHIẾU CHROME

### 6.1 Vấn đề hiện tại

Trong `InventoryCountDetail.jsx` có nút Printer. Màn hình in trắng thường do:
1. `window.print()` gọi trước khi render xong
2. CSS `display: none` hoặc `visibility: hidden` không được override bởi `@media print`
3. Các element có `overflow: hidden` hoặc `position: fixed/absolute` không render trong print
4. Hình ảnh chưa load xong

### 6.2 Giải pháp khuyến nghị

**Tạo component in riêng:**
```jsx
// frontend/src/pages/Inventory/InventoryCount/InventoryCountPrint.jsx
// Render toàn bộ nội dung phiếu kiểm kê trong 1 div đơn giản, không có layout DMS
// Dùng React.createPortal() để render ra ngoài DmsTopNav

const handlePrint = () => {
  // Tạo cửa sổ in mới thay vì dùng window.print()
  const printWindow = window.open('', '_blank');
  printWindow.document.write(generatePrintHTML(count));
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
  printWindow.close();
};
```

**Hoặc dùng CSS @media print:**
```css
/* InventoryCountDetail.css */
@media print {
  .dms-topnav-wrapper,
  .dms-utility-bar,
  .dms-module-menubar,
  .print-hidden {
    display: none !important;
  }
  
  .print-content {
    display: block !important;
    position: static !important;
    overflow: visible !important;
  }
  
  body {
    background: white !important;
  }
}
```

---

## PHẦN 7 — NOTIFICATION SYSTEM CHI TIẾT

### 7.1 Socket.IO Flow

```
[Backend Event] InventoryCountService.createCount()
        ↓
NotificationService.createAndEmit({
  type: STOCKTAKE_ASSIGNED,
  receiverId: warehouseStaffId,
  navigateTo: '/warehouse/stocktake/:id'
})
        ↓
prisma.notification.create()  →  DB lưu notification
EventsGateway.emitToUser(receiverId, 'notification', notificationData)
        ↓
[Frontend] App.jsx socket.on('notification', (data) => {
  // Cập nhật unread count trong state
  // Show toast thông báo
})
```

### 7.2 Fallback khi mất kết nối Socket

Frontend polling mỗi 30 giây khi tab active:
```javascript
// Trong DmsTopNav hoặc NotificationBell component
useEffect(() => {
  const interval = setInterval(() => {
    fetchUnreadCount(); // GET /notifications/unread-count
  }, 30000);
  return () => clearInterval(interval);
}, [user]);
```

### 7.3 Bảng sự kiện Notification

| Sự kiện | Trigger tại | Người nhận | navigateTo |
|--------|------------|------------|------------|
| `STOCKTAKE_ASSIGNED` | `createCount()` | Tất cả WAREHOUSE_STAFF của distributor | `/warehouse/stocktake/:id` |
| `STOCKTAKE_SUBMITTED` | `submitCount()` | Tất cả ADMIN của distributor | `/inventory/counts/:id` |
| `STOCKTAKE_APPROVED` | `approveCount()` | createdBy (staff) | `/warehouse/stocktake/:id` |
| `STOCKTAKE_REJECTED` | `rejectCount()` | createdBy (staff) | `/warehouse/stocktake/:id` |
| `STOCK_EXPORT_REQUESTED` | `updateTripStatus(WAITING_SHIP)` | Tất cả WAREHOUSE_STAFF | `/warehouse/delivery/:id` |
| `STOCK_EXPORT_COMPLETED` | `updateTripStatus(COMPLETED)` | Tất cả ADMIN | `/logistics/delivery-trips/:id` |

---

## PHẦN 8 — KẾ HOẠCH TRIỂN KHAI THEO GIAI ĐOẠN

### GIAI ĐOẠN 1 — Cơ sở hạ tầng (Ước tính: 1-2 ngày)

**Mục tiêu:** Chuẩn bị DB và Socket foundation

**Backend:**
1. Thêm `Notification` model vào `schema.prisma`
2. Thêm relation vào `User` model
3. Chạy `pnpm db:push` hoặc `prisma migrate dev`
4. Thêm `emitToUser(userId, event, data)` vào `EventsGateway`
5. Cập nhật `events.module.ts` export EventsGateway

**Frontend:**
1. Cập nhật `App.jsx` socket `register` truyền thêm `userId`
2. Tạo `ProtectedRoute` component

**Phụ thuộc:** Không  
**Kết quả:** Schema mới sẵn sàng, socket hỗ trợ emit theo userId  
**Acceptance Criteria:**
- `prisma migrate` thành công
- Backend có thể gọi `eventsGateway.emitToUser('123', 'test', {})` và client nhận được

---

### GIAI ĐOẠN 2 — Notification Module Backend (Ước tính: 1 ngày)

**Mục tiêu:** API và Service thông báo hoạt động

**Backend:**
1. Tạo `src/modules/notification/notification.module.ts`
2. Tạo `notification.service.ts` với `createAndEmit()`, `getForUser()`, `markRead()`
3. Tạo `notification.controller.ts` với các endpoints GET/PATCH
4. Đăng ký vào `app.module.ts`

**Test:** Gọi API `POST /notifications` nội bộ, kiểm tra DB có record, kiểm tra socket emit

**Phụ thuộc:** Giai đoạn 1  
**Kết quả:** `GET /notifications`, `PATCH /notifications/:id/read` hoạt động

---

### GIAI ĐOẠN 3 — Bật Auth cho InventoryCount + Trigger Notifications (Ước tính: 1-2 ngày)

**Mục tiêu:** API kiểm kê có Auth, tự động gửi thông báo

**Backend:**
1. Xóa `@Public()` ở `InventoryCountController`
2. Thêm `@Roles()` phù hợp từng endpoint
3. Inject `@CurrentUser()` → dùng `user.distributorId` thay `query.distributorId`
4. Inject `NotificationService` vào `InventoryCountService`
5. Gọi `notificationService.createAndEmit()` trong `createCount()`, `submitCount()`, `approveCount()`, `rejectCount()`

> ⚠️ **Điểm nguy hiểm:** Thay đổi cách lấy `distributorId` có thể break Admin. Phải test toàn bộ luồng Admin sau khi sửa.

**Phụ thuộc:** Giai đoạn 1, 2  
**Kết quả:** Tạo phiếu → Thủ kho nhận notification realtime

---

### GIAI ĐOẠN 4 — Frontend Thủ kho cơ bản (Ước tính: 2-3 ngày)

**Mục tiêu:** Thủ kho có Dashboard và danh sách phiếu

**Frontend:**
1. Tạo thư mục `src/pages/Warehouse/`
2. Tạo `WarehouseDashboard.jsx` + `.css`
3. Tạo `WarehouseStocktakeList.jsx` + `.css`
4. Thêm routes `/warehouse` và `/warehouse/stocktake` vào `App.jsx`
5. Thêm menu group "Thủ kho" vào `DmsTopNav.jsx`
6. Thêm `getNotifications()`, `getUnreadNotificationCount()` vào `api.js`
7. Kết nối Notification Bell thực với API

**Phụ thuộc:** Giai đoạn 1, 2  
**Kết quả:** Thủ kho login → thấy Dashboard với số liệu thực, nhận toast notification

---

### GIAI ĐOẠN 5 — Màn hình Chi tiết Phiếu Kiểm kê cho Staff (Ước tính: 2-3 ngày)

**Mục tiêu:** Staff nhập và gửi kết quả kiểm kê

**Frontend:**
1. Tạo `WarehouseStocktakeDetail.jsx` + `.css`
2. Thêm route `/warehouse/stocktake/:id`
3. Hiển thị form nhập `actualQuantity` và `reason`
4. Validation: bắt buộc nhập reason khi có chênh lệch
5. Nút "Gửi kết quả" gọi `submitInventoryCount()`
6. Hiển thị rõ ràng khi phiếu ở trạng thái `REJECTED` (lý do từ chối từ `notes`)

**Phụ thuộc:** Giai đoạn 3, 4  
**Kết quả:** Staff có thể nhập + gửi kết quả kiểm kê, bị chặn submit nếu thiếu reason

---

### GIAI ĐOẠN 6 — Màn hình Xuất kho cho Staff (Ước tính: 1-2 ngày)

**Mục tiêu:** Staff xem và xác nhận xuất kho

**Backend:**
1. Thêm trigger notification `STOCK_EXPORT_REQUESTED` khi `DeliveryTrip` chuyển sang `WAITING_SHIP`

**Frontend:**
1. Tạo `WarehouseDeliveryList.jsx` + `.css`
2. Tạo `WarehouseDeliveryDetail.jsx` + `.css`
3. Thêm routes `/warehouse/delivery` và `/warehouse/delivery/:id`

**Phụ thuộc:** Giai đoạn 3, 4  
**Kết quả:** Staff nhận notification khi có chuyến xe, xem và xác nhận xuất kho

---

### GIAI ĐOẠN 7 — Sửa lỗi In phiếu Chrome + Notification Page (Ước tính: 1 ngày)

**Mục tiêu:** In phiếu hoạt động, trang Notification đầy đủ

**Frontend:**
1. Điều tra + sửa CSS print trong `InventoryCountDetail.jsx`
2. Test print trên Chrome
3. Tạo `WarehouseNotifications.jsx` + `.css`
4. Thêm route `/warehouse/notifications`

---

### GIAI ĐOẠN 8 — Kiểm thử & Hoàn thiện (Ước tính: 1-2 ngày)

**Mục tiêu:** Hệ thống ổn định, không break chức năng Admin cũ

**Testing checklist** (xem Phần 9)

---

## PHẦN 9 — KẾ HOẠCH KIỂM THỬ

### 9.1 Kiểm thử phân quyền API

| Test | Input | Expected |
|------|-------|---------|
| Gọi `GET /inventory/counts` không có token | - | 401 Unauthorized |
| Gọi `POST /inventory/counts` với token WAREHOUSE_STAFF | token | 403 Forbidden |
| Gọi `PATCH /inventory/counts/:id/approve` với token WAREHOUSE_STAFF | token | 403 Forbidden |
| Gọi `PATCH /inventory/counts/:id/submit` với token ADMIN | token | ❓ Cần quyết định: cho phép hay không? |
| Gọi `GET /inventory/counts` với token ADMIN | token | 200 + danh sách |
| Gọi `GET /inventory/counts` với token WAREHOUSE_STAFF | token | 200 + danh sách (đã filter nếu cần) |

### 9.2 Kiểm thử luồng kiểm kê end-to-end

| Bước | Actor | Action | Expected |
|------|-------|--------|---------|
| 1 | Admin | Tạo phiếu kiểm kê | Phiếu status=DRAFT, Staff nhận notification |
| 2 | Staff | Mở phiếu | Thấy danh sách lots với systemQuantity |
| 3 | Staff | Nhập actualQty, không nhập reason khi lệch, nhấn Gửi | Lỗi validation |
| 4 | Staff | Nhập đủ actualQty + reason, nhấn Gửi | status=WAITING_APPROVAL, Admin nhận notification |
| 5 | Admin | Phê duyệt | status=COMPLETED, stockBalance cập nhật, Staff nhận notification |
| 6 | Admin | Từ chối (nhập lý do) | status=REJECTED, Staff nhận notification với lý do |
| 7 | Staff | Mở phiếu REJECTED | Thấy lý do từ chối rõ ràng |
| 8 | Staff | Chỉnh sửa và Gửi lại | status=WAITING_APPROVAL |

### 9.3 Kiểm thử Notification

| Test | Expected |
|------|---------|
| Staff online khi Admin tạo phiếu | Toast notification xuất hiện ngay, unread count +1 |
| Staff offline khi Admin tạo phiếu | Notification lưu DB, khi login lại thấy trong danh sách |
| Mark notification as read | isRead=true, unread count -1 |
| Mark all as read | Tất cả isRead=true, unread count=0 |

### 9.4 Kiểm thử không phá vỡ Admin

| Test | Expected |
|------|---------|
| Admin mở InventoryCountList | Vẫn hoạt động bình thường |
| Admin tạo phiếu kiểm kê | Vẫn tạo được |
| Admin duyệt phiếu | DB transaction vẫn chạy đúng |
| Admin xem DeliveryTrip | Vẫn hoạt động |
| Admin login/logout | Không bị ảnh hưởng |

### 9.5 Kiểm thử In phiếu Chrome

| Test | Expected |
|------|---------|
| Nhấn nút In | Mở print dialog với nội dung đầy đủ |
| Nội dung print | Không bị trắng, hiển thị đúng bảng kiểm kê |
| Navigation bar trong print | Bị ẩn (`display: none`) |

---

## PHẦN 10 — TỔNG KẾT

### 10.1 Những gì tái sử dụng được (không cần viết lại)

| Thành phần | Tái sử dụng |
|-----------|------------|
| `InventoryCount` model + tất cả fields | ✅ Giữ nguyên |
| `InventoryCountService` logic (create, submit, approve, reject) | ✅ Chỉ thêm notification trigger |
| `approveAndReconcileCount()` DB transaction | ✅ Giữ nguyên |
| `EventsGateway` socket infrastructure | ✅ Chỉ thêm `emitToUser()` |
| `JwtAuthGuard` + `RolesGuard` | ✅ Dùng ngay |
| `NotificationProvider` toast | ✅ Dùng ngay |
| `hasPermission()` utility | ✅ Dùng ngay |
| `DataTable`, `FilterToolbar` components | ✅ Dùng ngay |
| `DmsTopNav` layout | ✅ Chỉ thêm menu group |
| `api.js` inventory count functions | ✅ Dùng ngay cho Staff UI |

### 10.2 Những gì cần tạo mới

| Thành phần | Mô tả |
|-----------|-------|
| `Notification` Prisma model | 1 model mới trong schema.prisma |
| `NotificationModule` backend | controller + service + dto |
| `emitToUser()` trên EventsGateway | Method mới trong file hiện tại |
| Notification trigger trong InventoryCountService | Inject + call notification |
| `ProtectedRoute` component | Component nhỏ |
| `WarehouseDashboard.jsx` | Trang mới |
| `WarehouseStocktakeList.jsx` | Trang mới (tham khảo Admin version) |
| `WarehouseStocktakeDetail.jsx` | Trang mới (tham khảo Admin version) |
| `WarehouseDeliveryList.jsx` | Trang mới (tham khảo Admin version) |
| `WarehouseDeliveryDetail.jsx` | Trang mới (tham khảo Admin version) |
| `WarehouseNotifications.jsx` | Trang mới |
| Menu group Thủ kho trong DmsTopNav | 10 dòng code |

### 10.3 Rủi ro và biện pháp giảm thiểu

| Rủi ro | Mức độ | Biện pháp |
|--------|--------|-----------|
| Xóa `@Public()` break Admin UI | **CAO** | Test kỹ toàn bộ Admin flow trước và sau, có thể giữ `@Public()` ở GET endpoints, chỉ bảo vệ POST/PATCH/DELETE |
| `distributorId` hardcode `|| 1` ở nhiều chỗ | **TRUNG BÌNH** | Dùng user từ JWT token, test với nhiều distributor |
| Socket emit tới user không online | **THẤP** | Notification vẫn lưu DB, hiển thị khi user login lại |
| `emitToUser` mapping userId → socketId mất khi restart | **THẤP** | Map in-memory bị clear, nhưng notification vẫn trong DB |

### 10.4 Thứ tự triển khai tối ưu (MVP)

```
Phase 1 (DB + Socket) → Phase 2 (Notification API) → Phase 3 (Auth + Triggers)
     ↓
Phase 4 (Dashboard + List) → Phase 5 (Stocktake Detail)
     ↓
Phase 6 (Delivery) → Phase 7 (Print fix + Notification page) → Phase 8 (Test)
```

**MVP tối thiểu (có thể demo):** Phase 1 → 3 → 4 → 5

### 10.5 Các vấn đề cần xác nhận trước khi code

1. **WAREHOUSE_STAFF có xem phiếu của tất cả Staff hay chỉ của mình không?** (Backend filter logic)
2. **Khi reject, Admin có thể nhập lý do ở đâu?** Hiện tại UI chỉ có `window.prompt()`. Cần modal riêng?
3. **Notification cho Staff: Gửi đến TẤT CẢ WAREHOUSE_STAFF hay chỉ người được phân công?** Hiện tại `InventoryCount` không có `assignedToId`. Yêu cầu nói "chỉ có một thủ kho chính" nên gửi tất cả WAREHOUSE_STAFF.
4. **Sau khi Staff submit, có cho phép chỉnh sửa không?** Hiện tại backend chặn update khi `status = COMPLETED | APPROVED`. Với `WAITING_APPROVAL`, backend không chặn nhưng nghiệp vụ nên chặn.
5. **In phiếu: Admin in hay Staff in hay cả hai?** Kế hoạch: cả hai role đều có nút in.

---

*Tài liệu này được tạo sau khi đọc toàn bộ source code thực tế. Mọi path file, tên model, tên field, và trạng thái chức năng đều phản ánh đúng hiện trạng code tại thời điểm phân tích.*

