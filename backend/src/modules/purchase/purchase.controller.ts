import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { PurchaseService } from './purchase.service';
import { RequireAuth } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller()
export class PurchaseController {
  constructor(private readonly purchaseService: PurchaseService) {}

  private parsePositiveBigIntParam(raw: unknown, fieldName: string): string {
    const str = String(raw ?? '').trim();
    if (!/^\d+$/.test(str) || BigInt(str) <= 0n) {
      throw new BadRequestException({ error: `${fieldName} không hợp lệ` });
    }
    return str;
  }

  private resolveDistributorId(
    user: any,
    requested?: string | number | null,
    allowAll = false,
  ): string | number {
    const hasRequested =
      requested !== undefined && requested !== null && String(requested).trim() !== '';

    if (user?.roleCode !== 'ADMIN' && user?.distributorId) {
      if (hasRequested) {
        const reqStr = String(requested).trim();
        if (reqStr.toUpperCase() === 'ALL') {
          throw new ForbiddenException({
            error: 'Không có quyền truy cập dữ liệu Nhà phân phối khác',
          });
        }
        this.parsePositiveBigIntParam(reqStr, 'distributorId');
        if (reqStr !== String(user.distributorId)) {
          throw new ForbiddenException({
            error: 'Không có quyền truy cập dữ liệu Nhà phân phối khác',
          });
        }
      }
      return user.distributorId;
    }

    if (!hasRequested) {
      return allowAll ? 'ALL' : 1;
    }
    const reqStr = String(requested).trim();
    if (reqStr.toUpperCase() === 'ALL') {
      return 'ALL';
    }
    return this.parsePositiveBigIntParam(reqStr, 'distributorId');
  }

  // ==========================================
  // 1. PURCHASE ORDERS (PO)
  // ==========================================

  @Get(['purchase-orders', 'purchase/orders'])
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async getPurchaseOrders(@Query() query: any, @CurrentUser() user: any) {
    const { distributorId: requestedDistId, ...filters } = query || {};
    const distributorId = this.resolveDistributorId(user, requestedDistId, true);
    return this.purchaseService.getPurchaseOrders(distributorId, filters);
  }

  @Get(['purchase-orders/discrepancies', 'purchase/orders/discrepancies'])
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async getDiscrepancies(@Query() query: any, @CurrentUser() user: any) {
    const { distributorId: requestedDistId, ...filters } = query || {};
    const distributorId = this.resolveDistributorId(user, requestedDistId, true);
    return this.purchaseService.getDiscrepancies(distributorId, filters);
  }

  @Get(['purchase-orders/replenishment-suggestions', 'purchase/orders/replenishment-suggestions'])
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async getReplenishmentSuggestions(@Query() query: any, @CurrentUser() user: any) {
    const { distributorId: requestedDistId, warehouseId } = query || {};
    const distributorId = this.resolveDistributorId(user, requestedDistId, true);
    return this.purchaseService.getReplenishmentSuggestions(distributorId, warehouseId);
  }

  @Get(['purchase-orders/export', 'purchase/orders/export'])
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async exportExcel(@Query() query: any, @CurrentUser() user: any, @Res() res: Response) {
    const { distributorId: requestedDistId, ...filters } = query || {};
    const distributorId = this.resolveDistributorId(user, requestedDistId, true);
    const workbook: any = await this.purchaseService.exportExcel(distributorId, filters);

    const filename = `DanhSachPO_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    res.end();
  }

  @Get(['purchase-orders/:id', 'purchase/orders/:id'])
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async getPurchaseOrderById(
    @Param('id') id: string,
    @Query('distributorId') requestedDistId: any,
    @CurrentUser() user: any,
  ) {
    const validId = this.parsePositiveBigIntParam(id, 'id');
    const distributorId = this.resolveDistributorId(user, requestedDistId, true);
    return this.purchaseService.getPurchaseOrderById(validId, distributorId);
  }

  @Post(['purchase-orders', 'purchase/orders'])
  @Roles('ADMIN', 'ACCOUNTANT')
  async createPurchaseOrder(@Body() body: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistributorId(user, body?.distributorId, false);
    return this.purchaseService.createPurchaseOrder({
      ...body,
      distributorId,
      createdById: user?.id ?? body?.createdById,
    });
  }

  @Patch(['purchase-orders/:id', 'purchase/orders/:id'])
  @Roles('ADMIN', 'ACCOUNTANT')
  async updatePurchaseOrder(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const validId = this.parsePositiveBigIntParam(id, 'id');
    const distributorId = this.resolveDistributorId(user, body?.distributorId, true);
    return this.purchaseService.updatePurchaseOrder(validId, {
      ...body,
      distributorId: distributorId === 'ALL' ? undefined : distributorId,
      userId: user?.id ?? body?.userId,
    });
  }

  @Patch([
    'purchase-orders/:id/send',
    'purchase/orders/:id/send',
    'purchase-orders/:id/submit',
    'purchase/orders/:id/submit',
  ])
  @Roles('ADMIN', 'ACCOUNTANT')
  async sendPurchaseOrder(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const validId = this.parsePositiveBigIntParam(id, 'id');
    const distributorId = this.resolveDistributorId(user, body?.distributorId, true);
    return this.purchaseService.sendPurchaseOrder(validId, {
      ...body,
      distributorId: distributorId === 'ALL' ? undefined : distributorId,
      userId: user?.id ?? body?.userId,
    });
  }

  @Patch(['purchase-orders/:id/approve', 'purchase/orders/:id/approve'])
  @RequireAuth()
  @Roles('ADMIN')
  async approvePurchaseOrder(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const validId = this.parsePositiveBigIntParam(id, 'id');
    return this.purchaseService.approvePurchaseOrder(validId, {
      ...body,
      userId: user?.id ?? body?.userId,
    });
  }

  @Patch(['purchase-orders/:id/reject', 'purchase/orders/:id/reject'])
  @RequireAuth()
  @Roles('ADMIN')
  async rejectPurchaseOrder(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const validId = this.parsePositiveBigIntParam(id, 'id');
    return this.purchaseService.rejectPurchaseOrder(validId, {
      ...body,
      userId: user?.id ?? body?.userId,
    });
  }

  @Patch(['purchase-orders/:id/cancel', 'purchase/orders/:id/cancel'])
  @Roles('ADMIN', 'ACCOUNTANT')
  async cancelPurchaseOrder(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const validId = this.parsePositiveBigIntParam(id, 'id');
    const distributorId = this.resolveDistributorId(user, body?.distributorId, true);
    return this.purchaseService.cancelPurchaseOrder(validId, {
      ...body,
      distributorId: distributorId === 'ALL' ? undefined : distributorId,
      userId: user?.id ?? body?.userId,
    });
  }

  @Post(['purchase-orders/:id/receive', 'purchase/orders/:id/receive'])
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async receiveGoods(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const validId = this.parsePositiveBigIntParam(id, 'id');
    const distributorId = this.resolveDistributorId(user, body?.distributorId, true);
    return this.purchaseService.receiveGoods(validId, {
      ...body,
      distributorId: distributorId === 'ALL' ? undefined : distributorId,
      userId: user?.id ?? body?.userId,
    });
  }

  @Patch(['purchase-orders/:id/close-partial', 'purchase/orders/:id/close-partial'])
  @Roles('ADMIN', 'ACCOUNTANT')
  async closePartialPurchaseOrder(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const validId = this.parsePositiveBigIntParam(id, 'id');
    const distributorId = this.resolveDistributorId(user, body?.distributorId, true);
    return this.purchaseService.closePartialPurchaseOrder(validId, {
      ...body,
      distributorId: distributorId === 'ALL' ? undefined : distributorId,
      userId: user?.id ?? body?.userId,
    });
  }

  // ==========================================
  // 2. PURCHASE RECEIVING (NHẬP KHO CHUYẾN XE)
  // ==========================================

  @Get('purchase/receiving/trips')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async getInboundDeliveryTrips(@Query() query: any, @CurrentUser() user: any) {
    const { distributorId: requestedDistId, ...filters } = query || {};
    const distributorId = this.resolveDistributorId(user, requestedDistId, true);
    return this.purchaseService.getInboundDeliveryTrips(distributorId, filters);
  }

  @Get('purchase/receiving/trips/:tripId')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async getInboundTripDetail(
    @Param('tripId') tripId: string,
    @Query('distributorId') requestedDistId: any,
    @CurrentUser() user: any,
  ) {
    const validTripId = this.parsePositiveBigIntParam(tripId, 'tripId');
    const distributorId = this.resolveDistributorId(user, requestedDistId, true);
    return this.purchaseService.getInboundTripDetail(validTripId, distributorId);
  }

  @Post('purchase/receiving/trips/:tripId/receive')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async receiveTripGoods(
    @Param('tripId') tripId: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const validTripId = this.parsePositiveBigIntParam(tripId, 'tripId');
    const distributorId = this.resolveDistributorId(user, body?.distributorId, true);
    const { receivedItems, notes } = body || {};
    return this.purchaseService.receiveTripGoods({
      tripId: validTripId,
      distributorId,
      receivedItems,
      userId: user?.id ?? body?.userId,
      notes,
    });
  }
}
