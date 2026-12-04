import { Body, Controller, Delete, Get, Param, Post, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { ReportService } from './report.service';
import { RequireAuth } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('reports')
export class ReportController {
  constructor(private readonly reportService: ReportService) {}

  private async sendExcelBuffer(res: Response, title: string, headers: any[], data: any[], fileName: string) {
    const buffer = await this.reportService.exportReportToExcel({ title, headers, data });
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    return res.send(buffer);
  }

  @Get('rpt005')
  async getRpt005(@Query() query: any, @Res() res: Response) {
    const distributorId = query.distributorId || 1;
    const isExport = query.export === 'excel';
    const result = await this.reportService.getRpt005Data(distributorId, query);

    if (isExport) {
      const headers = [
        { label: 'STT', key: '__stt', width: 6, align: 'center' },
        { label: 'Mã đơn hàng', key: 'orderCode', width: 18 },
        { label: 'Ngày đặt', key: 'orderDate', width: 14, align: 'center' },
        { label: 'Khách hàng', key: 'retailerName', width: 28 },
        { label: 'VNBH', key: 'vnbhName', width: 20 },
        { label: 'Mã SKU', key: 'sku', width: 16 },
        { label: 'Tên sản phẩm', key: 'productName', width: 32 },
        { label: 'ĐVT', key: 'unit', width: 10, align: 'center' },
        { label: 'Số lượng đặt', key: 'orderQty', width: 14, format: 'number' },
        { label: 'Tồn khả dụng', key: 'availableQty', width: 14, format: 'number' },
        { label: 'Số lượng thiếu', key: 'shortageQty', width: 14, format: 'number' },
        { label: 'Trạng thái', key: 'status', width: 14, align: 'center' },
      ];

      const stockLabel =
        result.stockFilter === 'enough'
          ? 'ĐƠN ĐỦ TỒN'
          : result.stockFilter === 'shortage'
            ? 'ĐƠN THIẾU TỒN'
            : 'TẤT CẢ ĐƠN';
      const modeLabel = result.mode === 'missing_only' ? 'CHỈ HÀNG THIẾU' : 'TẤT CẢ DÒNG';

      const buffer = await this.reportService.exportReportToExcel({
        title: `RPT005 - BÁO CÁO ĐƠN HÀNG THIẾU TỒN KHO (${stockLabel} • ${modeLabel})`,
        headers,
        data: result.data,
      });

      const fileName =
        result.mode === 'missing_only'
          ? 'RPT005_Don_Hang_Thieu_Ton.xlsx'
          : result.stockFilter === 'enough'
            ? 'RPT005_Don_Hang_Du_Ton.xlsx'
            : 'RPT005_Tat_Ca_Don_Hang.xlsx';

      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${fileName}"`,
      );
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      return res.send(buffer);
    }

    return res.status(200).json(result);
  }

  @Get('rpt057')
  async getRpt057(@Query() query: any, @Res() res: Response) {
    const distributorId = query.distributorId || 1;
    const isExport = query.export === 'excel';
    const result: any = await this.reportService.getRpt057Data(distributorId, query);

    if (isExport) {
      const dimension = query.dimension || 'product';
      let title: string;
      let headers: any[];

      if (dimension === 'retailer') {
        title = 'RPT057 - BÁO CÁO DOANH SỐ THEO ĐẠI LÝ / ĐIỂM BÁN';
        headers = [
          { label: 'STT', key: '__stt', width: 6, align: 'center' },
          { label: 'Mã Đại lý', key: 'retailerCode', width: 16 },
          { label: 'Tên Đại lý', key: 'retailerName', width: 28 },
          { label: 'Địa chỉ', key: 'address', width: 32 },
          { label: 'Số điện thoại', key: 'phone', width: 16 },
          { label: 'Số đơn hàng', key: 'orderCount', width: 14, format: 'number' },
          { label: 'Tổng sản lượng (Thùng)', key: 'totalQuantity', width: 22, format: 'number' },
          { label: 'Tổng doanh số (VNĐ)', key: 'totalAmount', width: 22, format: 'currency' },
          { label: 'Tỷ trọng (%)', key: 'revenueShare', width: 14, format: 'number' },
        ];
      } else if (dimension === 'vnbh') {
        title = 'RPT057 - BÁO CÁO DOANH SỐ THEO NHÂN VIÊN BÁN HÀNG';
        headers = [
          { label: 'STT', key: '__stt', width: 6, align: 'center' },
          { label: 'Mã VNBH', key: 'vnbhCode', width: 16 },
          { label: 'Họ tên VNBH', key: 'vnbhName', width: 26 },
          { label: 'Tổng số đơn', key: 'totalOrders', width: 14, format: 'number' },
          {
            label: 'Tổng sản lượng (Thùng)',
            key: 'totalQuantity',
            width: 22,
            format: 'number',
          },
          {
            label: 'Tổng doanh số (VNĐ)',
            key: 'totalAmount',
            width: 22,
            format: 'currency',
          },
          { label: 'Tỷ trọng (%)', key: 'revenueShare', width: 14, format: 'number' },
        ];
      } else {
        title = 'RPT057 - BÁO CÁO DOANH SỐ THEO MẶT HÀNG (SKU)';
        headers = [
          { label: 'STT', key: '__stt', width: 6, align: 'center' },
          { label: 'Mã SKU', key: 'sku', width: 16 },
          { label: 'Tên sản phẩm', key: 'productName', width: 32 },
          { label: 'ĐVT', key: 'unit', width: 10, align: 'center' },
          { label: 'Số đơn đặt', key: 'orderCount', width: 14, format: 'number' },
          { label: 'Sản lượng bán', key: 'totalQuantity', width: 18, format: 'number' },
          { label: 'Đơn giá BQ (VNĐ)', key: 'avgPrice', width: 18, format: 'currency' },
          { label: 'Tổng doanh số (VNĐ)', key: 'totalAmount', width: 22, format: 'currency' },
          { label: 'Tỷ trọng (%)', key: 'revenueShare', width: 14, format: 'number' },
        ];
      }

      const buffer = await this.reportService.exportReportToExcel({
        title,
        headers,
        data: result.data || [],
      });

      res.setHeader(
        'Content-Disposition',
        `attachment; filename="RPT057_Doanh_So_${dimension}.xlsx"`,
      );
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      return res.send(buffer);
    }

    return res.status(200).json(result);
  }

  @Get('rpt006')
  async getRpt006(@Query() query: any, @Res() res: Response) {
    const distributorId = query.distributorId || 1;
    const isExport = query.export === 'excel';
    const data = await this.reportService.getRpt006Data(distributorId, query);

    if (isExport) {
      const headers = [
        { label: 'STT', key: '__stt', width: 6, align: 'center' },
        { label: 'Mã chuyến xe', key: 'tripCode', width: 20 },
        { label: 'Tài xế / NVGH', key: 'driverName', width: 24 },
        { label: 'Số điện thoại', key: 'driverPhone', width: 16 },
        { label: 'Mã SKU', key: 'sku', width: 16 },
        { label: 'Tên sản phẩm', key: 'productName', width: 32 },
        { label: 'ĐVT', key: 'unit', width: 10, align: 'center' },
        {
          label: 'Số lượng xuất',
          key: 'totalQuantity',
          width: 16,
          format: 'number',
        },
        { label: 'Số đơn giao', key: 'orderCount', width: 14, format: 'number' },
      ];

      const buffer = await this.reportService.exportReportToExcel({
        title: 'RPT006 - BẢNG KÊ CHỌN HÀNG XUẤT THEO NVGH',
        headers,
        data,
      });

      res.setHeader(
        'Content-Disposition',
        'attachment; filename="RPT006_Bang_Ke_Chon_Hang_Xuat.xlsx"',
      );
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      return res.send(buffer);
    }

    return res.status(200).json({ data });
  }

  @Get('rpt061')
  async getRpt061(@Query() query: any, @Res() res: Response) {
    const distributorId = query.distributorId || 1;
    const isExport = query.export === 'excel';
    const data = await this.reportService.getRpt061Data(distributorId, query);

    if (isExport) {
      const headers = [
        { label: 'STT', key: '__stt', width: 6, align: 'center' },
        { label: 'Mã đơn hàng', key: 'orderCode', width: 18 },
        { label: 'Ngày đặt', key: 'orderDate', width: 14, align: 'center' },
        { label: 'Khách hàng', key: 'retailerName', width: 28 },
        { label: 'VNBH', key: 'vnbhName', width: 20 },
        { label: 'Mã SKU', key: 'sku', width: 16 },
        { label: 'Tên sản phẩm', key: 'productName', width: 32 },
        { label: 'ĐVT', key: 'unit', width: 10, align: 'center' },
        { label: 'Số lượng', key: 'quantity', width: 14, format: 'number' },
        { label: 'Đơn giá (VNĐ)', key: 'unitPrice', width: 16, format: 'currency' },
        {
          label: 'Thành tiền (VNĐ)',
          key: 'totalAmount',
          width: 18,
          format: 'currency',
        },
        { label: 'Lô hàng phân bổ', key: 'allocatedLots', width: 26 },
        { label: 'Trạng thái', key: 'status', width: 14, align: 'center' },
      ];

      const buffer = await this.reportService.exportReportToExcel({
        title: 'RPT061 - BÁO CÁO CHI TIẾT DÒNG HÀNG (LINE ITEM)',
        headers,
        data,
      });

      res.setHeader(
        'Content-Disposition',
        'attachment; filename="RPT061_Bao_Cao_Line_Item.xlsx"',
      );
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      return res.send(buffer);
    }

    return res.status(200).json({ data });
  }

  @Get('profit-and-loss')
  async getProfitLoss(@Query() query: any) {
    const distributorId = query.distributorId || 1;
    return this.reportService.getProfitLossStatement(distributorId, query);
  }

  @Get('profit-and-loss/export')
  async exportProfitLoss(@Query() query: any, @Res() res: Response) {
    const distributorId = query.distributorId || 1;
    const buffer = await this.reportService.exportProfitLossExcel(distributorId, query);

    res.setHeader('Content-Disposition', 'attachment; filename="Bao_Cao_KQKD_PnL.xlsx"');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    return res.send(buffer);
  }

  @Get('operations-gantt')
  async getOperationsGantt(@Query() query: any) {
    const distributorId = query.distributorId || 1;
    return this.reportService.getOperationsGanttData(distributorId, query);
  }

  @Get('ar-aging')
  @Roles('ADMIN', 'ACCOUNTANT')
  async getArAging(@Query() query: any, @Res() res: Response) {
    const distributorId = query.distributorId || 1;
    const result = await this.reportService.getArAgingReport(distributorId, query);
    if (query.export === 'excel') {
      return this.sendExcelBuffer(
        res,
        'RPT084 - BÁO CÁO CÔNG NỢ PHẢI THU & TUỔI NỢ ĐẠI LÝ',
        [
          { label: 'STT', key: '__stt', width: 6, align: 'center' },
          { label: 'Mã hóa đơn', key: 'invoiceCode', width: 18 },
          { label: 'Mã đơn bán', key: 'orderCode', width: 18 },
          { label: 'Đại lý / Cửa hàng', key: 'retailerName', width: 28 },
          { label: 'NPP', key: 'distributorName', width: 22 },
          { label: 'Ngày hóa đơn', key: 'invoiceDate', width: 13, align: 'center' },
          { label: 'Hạn thanh toán', key: 'dueDate', width: 13, align: 'center' },
          { label: 'Tổng hóa đơn (VNĐ)', key: 'totalAmount', width: 18, format: 'currency' },
          { label: 'Đã thu (VNĐ)', key: 'paidAmount', width: 16, format: 'currency' },
          { label: 'Còn phải thu (VNĐ)', key: 'remainingDebt', width: 18, format: 'currency' },
          { label: 'Số ngày quá hạn', key: 'daysOverdue', width: 14, format: 'number' },
          { label: 'Nhóm tuổi nợ', key: 'agingLabel', width: 24 },
        ],
        result.rows,
        'RPT084_Cong_No_Tuoi_No.xlsx',
      );
    }
    return res.status(200).json(result);
  }

  @Get('cash-flow')
  @Roles('ADMIN', 'ACCOUNTANT')
  async getCashFlow(@Query() query: any, @Res() res: Response) {
    const distributorId = query.distributorId || 1;
    const result = await this.reportService.getCashFlowReport(distributorId, query);
    if (query.export === 'excel') {
      return this.sendExcelBuffer(
        res,
        `BÁO CÁO DÒNG TIỀN & CHI PHÍ VẬN HÀNH - NĂM ${result.fiscalYear}`,
        [
          { label: 'STT', key: '__stt', width: 6, align: 'center' },
          { label: 'Kỳ tháng', key: 'period', width: 14, align: 'center' },
          { label: 'Thu từ khách hàng (VNĐ)', key: 'cashIn', width: 22, format: 'currency' },
          { label: 'Chi nhập hàng PO (VNĐ)', key: 'poOut', width: 22, format: 'currency' },
          { label: 'Chi phí vận hành (VNĐ)', key: 'expenseOut', width: 22, format: 'currency' },
          { label: 'Tổng chi (VNĐ)', key: 'totalOut', width: 20, format: 'currency' },
          { label: 'Dòng tiền thuần (VNĐ)', key: 'netCashFlow', width: 22, format: 'currency' },
          { label: 'Lũy kế dòng tiền (VNĐ)', key: 'cumulativeCashFlow', width: 22, format: 'currency' },
        ],
        result.monthlySeries,
        `Bao_Cao_Dong_Tien_${result.fiscalYear}.xlsx`,
      );
    }
    return res.status(200).json(result);
  }

  @Post('expenses')
  @RequireAuth()
  @Roles('ADMIN', 'ACCOUNTANT')
  async createExpense(@Body() body: any, @Query('distributorId') qDistId: any, @CurrentUser() user: any) {
    const distributorId = body?.distributorId || qDistId || user?.distributorId;
    return this.reportService.createOperatingExpense(distributorId, body, user);
  }

  @Delete('expenses/:id')
  @RequireAuth()
  @Roles('ADMIN', 'ACCOUNTANT')
  async deleteExpense(@Param('id') id: string, @Query('distributorId') distributorId?: any) {
    return this.reportService.deleteOperatingExpense(id, distributorId);
  }

  @Get('purchase-promo')
  @Roles('ADMIN', 'ACCOUNTANT')
  async getPurchasePromo(@Query() query: any, @Res() res: Response) {
    const distributorId = query.distributorId || 1;
    const result = await this.reportService.getPurchasePromoReport(distributorId, query);
    if (query.export === 'excel') {
      return this.sendExcelBuffer(
        res,
        'BÁO CÁO HIỆU QUẢ MUA HÀNG (PO) & BÙ TRỪ KHUYẾN MÃI',
        [
          { label: 'STT', key: '__stt', width: 6, align: 'center' },
          { label: 'Mã PO', key: 'poCode', width: 18 },
          { label: 'Ngày lập', key: 'createdAt', width: 13, align: 'center' },
          { label: 'Nhà phân phối', key: 'distributorName', width: 22 },
          { label: 'Nhà cung cấp', key: 'supplierName', width: 24 },
          { label: 'Trạng thái', key: 'status', width: 18 },
          { label: 'Tổng tiền gốc (VNĐ)', key: 'grossAmount', width: 18, format: 'currency' },
          { label: 'Trừ hàng KM (VNĐ)', key: 'promoGoodsDeducted', width: 18, format: 'currency' },
          { label: 'Trừ tiền KM (VNĐ)', key: 'promoCashDeducted', width: 18, format: 'currency' },
          { label: 'Thực trả NCC (VNĐ)', key: 'netPayableAmount', width: 18, format: 'currency' },
          { label: 'Hồ sơ thu hồi KM', key: 'claimCodes', width: 22 },
        ],
        result.rows,
        'Bao_Cao_PO_Bu_Tru_KM.xlsx',
      );
    }
    return res.status(200).json(result);
  }

  @Get('distributor-performance')
  @Roles('ADMIN')
  async getDistributorPerformance(@Query() query: any, @Res() res: Response) {
    const result = await this.reportService.getDistributorPerformanceReport(query);
    if (query.export === 'excel') {
      return this.sendExcelBuffer(
        res,
        `BÁO CÁO HIỆU SUẤT HỆ THỐNG ĐA NPP - NĂM ${result.fiscalYear}`,
        [
          { label: 'STT', key: '__stt', width: 6, align: 'center' },
          { label: 'Mã NPP', key: 'code', width: 14 },
          { label: 'Tên Nhà Phân Phối', key: 'name', width: 28 },
          { label: 'Khu vực', key: 'region', width: 16 },
          { label: 'Đơn SO (Đóng/Tổng)', key: 'closedOrders', width: 16, format: 'number' },
          { label: 'Doanh thu thuần (VNĐ)', key: 'netRevenue', width: 20, format: 'currency' },
          { label: 'Giá vốn COGS (VNĐ)', key: 'cogs', width: 18, format: 'currency' },
          { label: 'Chi phí vận hành (VNĐ)', key: 'operatingExpense', width: 18, format: 'currency' },
          { label: 'Lợi nhuận thuần (VNĐ)', key: 'netProfit', width: 20, format: 'currency' },
          { label: 'Biên LN (%)', key: 'profitMargin', width: 12, format: 'number' },
          { label: 'Công nợ phải thu (VNĐ)', key: 'receivableDebt', width: 18, format: 'currency' },
          { label: 'Giá trị đặt PO (VNĐ)', key: 'poSpend', width: 18, format: 'currency' },
        ],
        result.rows,
        `Bao_Cao_Hieu_Suat_NPP_${result.fiscalYear}.xlsx`,
      );
    }
    return res.status(200).json(result);
  }
}
