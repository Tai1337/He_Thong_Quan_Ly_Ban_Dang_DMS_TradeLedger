import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { SalesService } from './sales.service';
import { ReportService } from '../report/report.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  parsePositiveBigIntParam,
  resolveScopedDistributorId,
} from '../../common/utils/request-scope.util';

@Controller(['sales', 'sales-orders'])
export class SalesController {
  constructor(
    private readonly salesService: SalesService,
    private readonly reportService: ReportService,
  ) {}

  private parsePositiveBigIntParam(raw: unknown, fieldName: string): string {
    return parsePositiveBigIntParam(raw, fieldName);
  }

  private resolveDistributorId(
    user: any,
    requested?: string | number | null,
    allowAll = false,
  ): string | number {
    return resolveScopedDistributorId(user, requested, { allowAll });
  }

  private resolveActorUserId(user: any, fallback?: any): string | number {
    return user?.id || fallback || 1;
  }

  private resolveOrderMutationCtx(id: string, body: any, qDistId: any, user: any) {
    const safeBody = body || {};
    return {
      safeBody,
      parsedId: this.parsePositiveBigIntParam(id, 'id'),
      distributorId: this.resolveDistributorId(user, qDistId ?? safeBody.distributorId, true),
      userId: this.resolveActorUserId(user, safeBody.changedById),
    };
  }

  @Get('export')
  @Roles('ADMIN', 'ACCOUNTANT')
  async exportSalesOrdersExcel(
    @Query() query: any,
    @Res() res: Response,
    @CurrentUser() user: any,
  ) {
    const distributorId = this.resolveDistributorId(user, query?.distributorId, true);
    const { orders } = await this.reportService.getSalesOrdersForExport(
      distributorId,
      query,
    );

    const rows = orders.map((o: any) => {
      let orderTotal = 0;
      if (o.invoice) {
        orderTotal = Number(o.invoice.totalAmount);
      } else if (o.items && o.items.length > 0) {
        orderTotal = o.items.reduce(
          (sum: number, item: any) =>
            sum + Number(item.quantity) * Number(item.unitPrice),
          0,
        );
      }

      const expectedDate = new Date(o.createdAt);
      expectedDate.setDate(expectedDate.getDate() + 1);

      return {
        orderCode: o.orderCode,
        createdAt: new Date(o.createdAt).toLocaleDateString('vi-VN'),
        expectedDate: expectedDate.toLocaleDateString('vi-VN'),
        retailerCode: o.retailer?.code || '',
        retailerName: o.retailer?.name || '',
        retailerAddress: o.retailer?.address || '',
        vnbhName: o.createdBy?.fullName || '',
        tripCode: o.deliveryTrip?.tripCode || 'Chưa gán',
        status: o.status,
        itemCount: o.items?.length || 0,
        totalAmount: orderTotal,
      };
    });

    const headers = [
      { label: 'STT', key: '__stt', width: 6, align: 'center' },
      { label: 'Mã đơn hàng', key: 'orderCode', width: 18 },
      { label: 'Ngày tạo', key: 'createdAt', width: 14, align: 'center' },
      { label: 'Ngày giao dự kiến', key: 'expectedDate', width: 16, align: 'center' },
      { label: 'Mã đại lý', key: 'retailerCode', width: 14 },
      { label: 'Tên đại lý', key: 'retailerName', width: 28 },
      { label: 'Địa chỉ giao hàng', key: 'retailerAddress', width: 34 },
      { label: 'NVBH', key: 'vnbhName', width: 20 },
      { label: 'Chuyến xe', key: 'tripCode', width: 16 },
      { label: 'Trạng thái', key: 'status', width: 14, align: 'center' },
      { label: 'Số mặt hàng', key: 'itemCount', width: 14, format: 'number' },
      { label: 'Tổng tiền (VNĐ)', key: 'totalAmount', width: 18, format: 'currency' },
    ];

    const buffer = await this.reportService.exportReportToExcel({
      title: 'DANH SÁCH ĐƠN HÀNG BÁN - DMS TRADE LEDGER',
      headers,
      data: rows,
    });

    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Danh_Sach_Don_Hang.xlsx"',
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.send(buffer);
  }

  @Get('meta/options')
  @Roles('ADMIN', 'ACCOUNTANT', 'SALES')
  async getSalesOrderMeta(
    @Query('distributorId') distributorId: any,
    @CurrentUser() user: any,
  ) {
    const resolvedDistId = this.resolveDistributorId(user, distributorId, true);
    return this.salesService.getSalesOrderMetadata(resolvedDistId);
  }

  @Get('meta/available-trips')
  @Roles('ADMIN', 'ACCOUNTANT', 'SALES')
  async getAvailableTrips(
    @Query('distributorId') distributorId: any,
    @Query('warehouseId') warehouseId: any,
    @CurrentUser() user: any,
  ) {
    const resolvedDistId = this.resolveDistributorId(user, distributorId, true);
    const parsedWarehouseId =
      warehouseId !== undefined && warehouseId !== null && String(warehouseId).trim() !== ''
        ? this.parsePositiveBigIntParam(warehouseId, 'warehouseId')
        : undefined;
    const trips = await this.salesService.getAvailableDeliveryTrips(
      resolvedDistId,
      parsedWarehouseId,
    );
    return { data: trips };
  }

  @Get('analytics/summary')
  @Roles('ADMIN', 'ACCOUNTANT', 'SALES')
  async getSalesAnalytics(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistributorId(user, query?.distributorId, true);
    return this.salesService.getSalesAnalytics(distributorId, query);
  }

  @Get()
  @Roles('ADMIN', 'ACCOUNTANT', 'SALES')
  async getSalesOrders(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistributorId(user, query?.distributorId, true);
    return this.salesService.getSalesOrdersWithKPIs(distributorId, query);
  }

  @Post()
  @Roles('ADMIN', 'ACCOUNTANT', 'SALES')
  async createSalesOrder(
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const safeBody = body || {};
    const distributorId = this.resolveDistributorId(
      user,
      qDistId ?? safeBody.distributorId,
      false,
    );
    const createdById = this.resolveActorUserId(user, safeBody.createdById);
    return this.salesService.createNewSalesOrder(safeBody, distributorId, createdById);
  }

  @Post('bulk-confirm')
  @Roles('ADMIN', 'ACCOUNTANT')
  async bulkConfirmOrders(
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const safeBody = body || {};
    const { orderIds, changedById } = safeBody;
    const distributorId = this.resolveDistributorId(
      user,
      qDistId ?? safeBody.distributorId,
      true,
    );
    const userId = this.resolveActorUserId(user, changedById);
    return this.salesService.bulkConfirmOrders(orderIds, distributorId, userId);
  }

  @Get(':id')
  @Roles('ADMIN', 'ACCOUNTANT', 'SALES')
  async getSalesOrderById(
    @Param('id') id: string,
    @Query('distributorId') distributorId: any,
    @CurrentUser() user: any,
  ) {
    const parsedId = this.parsePositiveBigIntParam(id, 'id');
    const resolvedDistId = this.resolveDistributorId(user, distributorId, true);
    return this.salesService.getOrderDetail(parsedId, resolvedDistId);
  }

  @Patch(':id/submit')
  @Roles('ADMIN', 'ACCOUNTANT', 'SALES')
  async submitOrder(
    @Param('id') id: string,
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const { parsedId, distributorId, userId } = this.resolveOrderMutationCtx(id, body, qDistId, user);
    return this.salesService.submitOrder(parsedId, distributorId, userId);
  }

  @Patch(':id/confirm')
  @Roles('ADMIN', 'ACCOUNTANT')
  async confirmOrder(
    @Param('id') id: string,
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const { parsedId, distributorId, userId } = this.resolveOrderMutationCtx(id, body, qDistId, user);
    return this.salesService.confirmOrder(parsedId, distributorId, userId);
  }

  @Patch(':id/cancel')
  @Roles('ADMIN', 'ACCOUNTANT')
  async cancelOrder(
    @Param('id') id: string,
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const { safeBody, parsedId, distributorId, userId } = this.resolveOrderMutationCtx(id, body, qDistId, user);
    return this.salesService.cancelOrder(parsedId, distributorId, userId, safeBody.reason);
  }

  @Patch(':id/assign-trip')
  @Roles('ADMIN', 'ACCOUNTANT')
  async assignTrip(
    @Param('id') id: string,
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const { safeBody, parsedId, distributorId, userId } = this.resolveOrderMutationCtx(id, body, qDistId, user);
    return this.salesService.assignDeliveryTrip(parsedId, distributorId, safeBody.tripId, userId);
  }

  @Patch(':id/unassign-trip')
  @Roles('ADMIN', 'ACCOUNTANT')
  async unassignTrip(
    @Param('id') id: string,
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const { safeBody, parsedId, distributorId, userId } = this.resolveOrderMutationCtx(id, body, qDistId, user);
    return this.salesService.unassignDeliveryTrip(parsedId, distributorId, userId, safeBody.reason);
  }

  @Patch(':id/confirm-delivery')
  @Roles('ADMIN', 'ACCOUNTANT', 'DRIVER')
  async confirmDelivery(
    @Param('id') id: string,
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const { safeBody, parsedId, distributorId, userId } = this.resolveOrderMutationCtx(id, body, qDistId, user);
    const { isSuccess = true, note } = safeBody;
    return this.salesService.confirmDelivery(parsedId, distributorId, userId, isSuccess, note);
  }

  @Patch(':id/close')
  @Roles('ADMIN', 'ACCOUNTANT')
  async closeOrder(
    @Param('id') id: string,
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const { parsedId, distributorId, userId } = this.resolveOrderMutationCtx(id, body, qDistId, user);
    return this.salesService.closeOrder(parsedId, distributorId, userId);
  }

  @Put(':id/sync-items')
  @Roles('ADMIN', 'ACCOUNTANT')
  async syncOrderItems(
    @Param('id') id: string,
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const { safeBody, parsedId, distributorId, userId } = this.resolveOrderMutationCtx(id, body, qDistId, user);
    return this.salesService.syncOrderItemsAndPromotions(parsedId, distributorId, userId, safeBody);
  }

  @Post(':id/items')
  @Roles('ADMIN', 'ACCOUNTANT')
  async addOrderItem(
    @Param('id') id: string,
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const { safeBody, parsedId, distributorId, userId } = this.resolveOrderMutationCtx(id, body, qDistId, user);
    return this.salesService.addOrderItem(parsedId, distributorId, userId, safeBody);
  }

  @Put(':id/items/:itemId')
  @Roles('ADMIN', 'ACCOUNTANT')
  async updateOrderItemQuantity(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const { safeBody, parsedId, distributorId, userId } = this.resolveOrderMutationCtx(id, body, qDistId, user);
    const parsedItemId = this.parsePositiveBigIntParam(itemId, 'itemId');
    const finalQty = safeBody.newQuantity !== undefined ? safeBody.newQuantity : safeBody.quantity;
    return this.salesService.updateOrderItemQuantity(
      parsedId,
      parsedItemId,
      finalQty,
      distributorId,
      userId,
      safeBody.reason,
    );
  }

  @Delete(':id/items/:itemId')
  @Roles('ADMIN', 'ACCOUNTANT')
  async removeOrderItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: any,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const { parsedId, distributorId, userId } = this.resolveOrderMutationCtx(id, body, qDistId, user);
    const parsedItemId = this.parsePositiveBigIntParam(itemId, 'itemId');
    return this.salesService.removeOrderItem(parsedId, parsedItemId, distributorId, userId);
  }
}
