---
name: dms-npp-report-patterns
description: >
  Hướng dẫn các Design Patterns (Data-Driven, Template-Based Excel Generation) để xây dựng báo cáo (RPT)
  và Xuất Excel trong backend NestJS + TypeScript của dự án DMS-NPP. Kích hoạt khi tạo báo cáo mới hoặc sửa tính năng xuất Excel.
---

# DMS-NPP Report & Excel Export Patterns (NestJS + TypeScript)

Dự án hỗ trợ 2 cơ chế xuất Excel chuẩn trên `exceljs` trong `backend/src/`:
1. **Template-Based Excel Generation** (`generateExcelBuffer`) cho các báo cáo theo biểu mẫu cố định (như `RPT083`).
2. **Dynamic Styled Report Export** (`ReportDataService.exportReportToExcel`) cho các báo cáo quản trị dạng bảng (`RPT005`, `RPT057`, `RPT061`, `RPT084`, `Cash Flow`, `Distributor Performance`, ...).

*(Không thêm báo cáo mới vào `backend/server/` legacy).*

---

## Cơ chế 1: Template-Based Excel Generation (Ví dụ `RPT083`)

### 1. File Mẫu (`.xlsx` Template)
- Đặt tại: `backend/templates/template_rpt[XXX].xlsx` hoặc `backend/src/templates/template_rpt[XXX].xlsx`.
- Dùng thẻ placeholder `{{tenBien}}` trên header mẫu để thay dữ liệu động.

### 2. File Config (`backend/src/config/reports/rpt[XXX].config.ts`)
```ts
export const rptXXXConfig = {
  templateFile: 'template_rptXXX.xlsx',
  dataStartRow: 5,
  columns: [
    { header: 'Mã nhà phân phối', key: 'distCode' },
    { header: 'Nhà phân phối', key: 'distName' },
    { header: 'Mã SP', key: 'sku' },
  ],
};
```

### 3. Hàm tiện ích dùng chung (`backend/src/common/utils/excel-generator.ts`)
- Import `generateExcelBuffer` từ `../../common/utils/excel-generator`.
- Service (`*.service.ts`) chỉ trả về mảng object thô đúng `key` đã khai báo trong config.
- Controller (`*.controller.ts`) gọi `generateExcelBuffer(data, rptXXXConfig, metaData)` và trả buffer với `Content-Disposition` + `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.

---

## Cơ chế 2: Báo cáo Quản trị & Tài chính (`ReportModule`)

- **Kiến trúc module (`backend/src/modules/report/`):**
  - `report.controller.ts`: tiếp nhận request `GET /api/reports/*` (hỗ trợ `?export=excel` để trả trực tiếp file `.xlsx`).
  - `report.service.ts`: điều phối / facade gọi `ReportDataService` (báo cáo vận hành `RPT005`, `RPT057`, `RPT061`, xuất SO/PO) và `FinanceReportService` (P&L, `RPT084` AR Aging, Cash Flow, Purchase & Promo, Distributor Performance).
- **Quy tắc tính toán số liệu báo cáo & chứng từ chuyến xe:**
  - Mọi báo cáo doanh thu (`RPT057`, `RPT061`) và chứng từ chuyến xe (`RPT004`, `RPT006`) phải tính trên **số lượng thực giao (`deliveredQuantity`)** khi đơn đã giao, phản ánh đúng **hàng rớt, chiết khấu/quà KM sau điều chỉnh, và COD thực thu**.
  - Các báo cáo tài chính/vận hành phải tôn trọng bộ lọc `distributorId` (`ADMIN` có thể chọn 1 NPP hoặc `ALL`).
