import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { WarehouseLayoutService } from './warehouse-layout.service';
import { StockExpiryService } from './stock-expiry.service';
import { InventoryAdjustmentService } from './inventory-adjustment.service';
import { StockTransferService } from './stock-transfer.service';
import { SalesReturnService } from './sales-return.service';
import { ReplenishmentService } from './replenishment.service';

@Controller('inventory')
export class WmsController {
  constructor(
    private readonly warehouseLayoutService: WarehouseLayoutService,
    private readonly stockExpiryService: StockExpiryService,
    private readonly adjustmentService: InventoryAdjustmentService,
    private readonly transferService: StockTransferService,
    private readonly salesReturnService: SalesReturnService,
    private readonly replenishmentService: ReplenishmentService,
  ) {}

  private resolveDistId(user: any, queryOrBodyDist?: any) {
    if (user?.roleCode === 'ADMIN') {
      return queryOrBodyDist || 'ALL';
    }
    return user?.distributorId || queryOrBodyDist || 1;
  }

  // ==================== 1. KHO BÃI & 4 KHO LOGIC ====================

  @Get('warehouses')
  async getWarehouses(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistId(user, query.distributorId);
    const data = await this.warehouseLayoutService.getWarehouses(distributorId, query);
    return { data };
  }

  @Post('warehouses')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async createWarehouse(@Body() body: any, @CurrentUser() user: any) {
    const distributorId = user?.roleCode === 'ADMIN' ? body.distributorId || 1 : user?.distributorId || 1;
    return this.warehouseLayoutService.createWarehouse({ ...body, distributorId });
  }

  @Patch('warehouses/:id')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async updateWarehouse(@Param('id') id: string, @Body() body: any) {
    return this.warehouseLayoutService.updateWarehouse(id, body);
  }

  @Get('logical-overview')
  async getLogicalStockOverview(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistId(user, query.distributorId);
    return this.warehouseLayoutService.getLogicalStockOverview(distributorId);
  }

  // ==================== 2. SƠ ĐỒ KHO 2D v2 (1 KHO VẬT LÝ -> ZONE LOGIC -> PALLET N-N) ====================

  @Get('warehouses/:id/floor-map')
  async getWarehouseFloorMap(@Param('id') warehouseId: string) {
    return this.warehouseLayoutService.getWarehouseFloorMap(warehouseId);
  }

  @Get('warehouses/:id/floor-map/pick-list')
  async getPickListForFloorMap(
    @Param('id') warehouseId: string,
    @Query('tripId') tripId?: string,
    @Query('salesOrderId') salesOrderId?: string,
    @Query('mode') mode?: string,
  ) {
    return this.warehouseLayoutService.getPickListForFloorMap(warehouseId, {
      tripId,
      salesOrderId,
      mode,
    });
  }

  @Post('warehouses/:id/init-standard-zones')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER', 'ACCOUNTANT')
  async initStandardZones(@Param('id') warehouseId: string) {
    return this.warehouseLayoutService.initStandardZones(warehouseId);
  }

  @Post('warehouses/:id/zones')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER', 'ACCOUNTANT')
  async createZone(@Param('id') warehouseId: string, @Body() body: any) {
    return this.warehouseLayoutService.createZone(warehouseId, body);
  }

  @Patch('zones/:zoneId')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER', 'ACCOUNTANT')
  async updateZone(@Param('zoneId') zoneId: string, @Body() body: any) {
    return this.warehouseLayoutService.updateZone(zoneId, body);
  }

  @Delete('zones/:zoneId')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER')
  async deleteZone(@Param('zoneId') zoneId: string) {
    return this.warehouseLayoutService.deleteZone(zoneId);
  }

  @Patch('pallet-slots/:slotId')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER')
  async updatePalletSlot(@Param('slotId') slotId: string, @Body() body: any) {
    return this.warehouseLayoutService.updatePalletSlot(slotId, body);
  }

  @Post('floor-map/place-lot')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER', 'ACCOUNTANT')
  async placeOrMoveLotToPallet(@Body() body: any, @CurrentUser() user: any) {
    return this.warehouseLayoutService.placeOrMoveLotToPallet({
      lotId: body.lotId,
      toPalletSlotId: body.toPalletSlotId,
      fromPalletSlotId: body.fromPalletSlotId || null,
      quantity: body.quantity,
      qtyBig: body.qtyBig,
      qtySmall: body.qtySmall,
      userId: user?.id || null,
      note: body.note,
    });
  }

  @Post('floor-map/unplace-lot')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER', 'ACCOUNTANT')
  async unplaceLotFromPallet(@Body() body: any) {
    return this.warehouseLayoutService.unplaceLotFromPallet({
      lotId: body.lotId,
      palletSlotId: body.palletSlotId,
      quantity: body.quantity,
    });
  }

  @Post('warehouses/:id/floor-map/auto-putaway')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER', 'ACCOUNTANT')
  async autoPutAway(
    @Param('id') warehouseId: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.warehouseLayoutService.autoPutAway(warehouseId, {
      lotId: body?.lotId,
      userId: user?.id || null,
    });
  }

  // ==================== 3. HẠN SỬ DỤNG & TỰ ĐỘNG HẾT HẠN (FEFO) ====================

  @Get('expiry/monitor')
  async getExpiryMonitor(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistId(user, query.distributorId);
    return this.stockExpiryService.getExpiryMonitor(distributorId, query);
  }

  @Post('expiry/scan')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER', 'ACCOUNTANT')
  async scanExpiredLots(@Body() body: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistId(user, body?.distributorId);
    return this.stockExpiryService.scanAndExpireLots({
      distributorId,
      triggeredByUserId: user?.id || null,
      source: 'MANUAL_UI',
    });
  }

  // ==================== 4. PHIẾU ĐIỀU CHỈNH & TÁCH TRẠNG THÁI LÔ ====================

  @Get('adjustments')
  async listAdjustments(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistId(user, query.distributorId);
    return this.adjustmentService.listAdjustments(distributorId, query);
  }

  @Post('adjustments')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER', 'ACCOUNTANT')
  async createAdjustment(@Body() body: any, @CurrentUser() user: any) {
    return this.adjustmentService.createAdjustment(body, user);
  }

  @Post('adjustments/:id/approve')
  @Roles('ADMIN')
  async approveAdjustment(@Param('id') id: string, @CurrentUser() user: any) {
    return this.adjustmentService.approveAdjustment(id, user);
  }

  @Post('adjustments/:id/reject')
  @Roles('ADMIN')
  async rejectAdjustment(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @CurrentUser() user: any,
  ) {
    return this.adjustmentService.rejectAdjustment(id, reason, user);
  }

  // ==================== 5. ĐIỀU CHUYỂN KHO / PALLET ====================

  @Get('transfers')
  async listTransfers(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistId(user, query.distributorId);
    return this.transferService.listTransfers(distributorId, query);
  }

  @Post('transfers')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER', 'ACCOUNTANT')
  async createTransfer(@Body() body: any, @CurrentUser() user: any) {
    return this.transferService.createTransfer(body, user);
  }

  @Post('transfers/:id/approve')
  @Roles('ADMIN')
  async approveTransfer(@Param('id') id: string, @CurrentUser() user: any) {
    return this.transferService.approveTransfer(id, user);
  }

  @Post('transfers/:id/reject')
  @Roles('ADMIN')
  async rejectTransfer(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @CurrentUser() user: any,
  ) {
    return this.transferService.rejectTransfer(id, reason, user);
  }

  // ==================== 6. ĐỔI TRẢ ĐIỂM BÁN ====================

  @Get('sales-returns')
  async listSalesReturns(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistId(user, query.distributorId);
    const data = await this.salesReturnService.listSalesReturns(distributorId, query);
    return { data };
  }

  @Post('sales-returns')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER', 'SALES')
  async createSalesReturn(@Body() body: any, @CurrentUser() user: any) {
    const distributorId = user?.roleCode === 'ADMIN' ? body.distributorId || 1 : user?.distributorId || 1;
    return this.salesReturnService.createSalesReturn({ ...body, distributorId }, user);
  }

  @Post('sales-returns/:id/approve')
  @Roles('ADMIN')
  async approveSalesReturn(@Param('id') id: string, @CurrentUser() user: any) {
    return this.salesReturnService.approveSalesReturn(id, user);
  }

  @Post('sales-returns/:id/reject')
  @Roles('ADMIN')
  async rejectSalesReturn(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @CurrentUser() user: any,
  ) {
    return this.salesReturnService.rejectSalesReturn(id, reason, user);
  }

  // ==================== 7. ĐỀ XUẤT ĐẶT HÀNG TỰ ĐỘNG (PO) ====================

  @Get('replenishment')
  async getReorderSuggestions(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistId(user, query.distributorId);
    return this.replenishmentService.getReorderSuggestions(distributorId, query);
  }

  @Post('replenishment/rules')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async upsertReorderRule(@Body() body: any, @CurrentUser() user: any) {
    return this.replenishmentService.upsertReorderRule(body, user);
  }

  @Post('replenishment/create-po')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async createDraftPoFromSuggestions(@Body() body: any, @CurrentUser() user: any) {
    const distributorId = user?.roleCode === 'ADMIN' ? body.distributorId || 1 : user?.distributorId || 1;
    return this.replenishmentService.createDraftPoFromSuggestions({ ...body, distributorId }, user);
  }
}
