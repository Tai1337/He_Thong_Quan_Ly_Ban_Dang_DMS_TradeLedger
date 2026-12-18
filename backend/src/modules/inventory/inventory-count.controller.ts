import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { InventoryCountService } from './inventory-count.service';
import { CreateInventoryCountDto } from './dto/create-inventory-count.dto';
import { UpdateCountItemsDto } from './dto/update-count-items.dto';
import { QueryCountDto } from './dto/query-count.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('inventory/counts')
export class InventoryCountController {
  constructor(private readonly countService: InventoryCountService) {}

  private parsePositiveBigIntParam(raw: string | number | undefined, fieldName: string): string {
    const str = String(raw ?? '').trim();
    if (!/^\d+$/.test(str) || BigInt(str) <= 0n) {
      throw new BadRequestException(`${fieldName} không hợp lệ`);
    }
    return str;
  }

  private resolveDistributorId(user: any, fallback?: string | number, allowAll = false) {
    if (user?.roleCode !== 'ADMIN' && user?.distributorId) {
      return user.distributorId;
    }
    if (fallback !== undefined && fallback !== null && String(fallback).trim() !== '') {
      const normalized = String(fallback).trim();
      if (normalized.toUpperCase() === 'ALL') {
        return allowAll ? 'ALL' : 1;
      }
      return this.parsePositiveBigIntParam(normalized, 'distributorId');
    }
    return 1;
  }

  @Get()
  @RequirePermissions('inventory_counts:view')
  async getCounts(@Query() query: QueryCountDto, @CurrentUser() user: any) {
    const distributorId = this.resolveDistributorId(user, query.distributorId, true);
    return this.countService.getCounts(distributorId, query);
  }

  @Get('warehouse-skus')
  @RequirePermissions('inventory_counts:view')
  async getWarehouseSkus(
    @Query('warehouseId') warehouseId: string,
    @Query('distributorId') distributorIdQuery: string,
    @CurrentUser() user: any,
  ) {
    const distributorId = this.resolveDistributorId(user, distributorIdQuery);
    return this.countService.getWarehouseSkus(distributorId, warehouseId);
  }

  @Get(':id')
  @RequirePermissions('inventory_counts:view')
  async getCountById(
    @Param('id') id: string,
    @Query('distributorId') distributorIdQuery: string,
    @CurrentUser() user: any,
  ) {
    const distributorId = this.resolveDistributorId(user, distributorIdQuery, true);
    return this.countService.getCountById(id, distributorId, user);
  }

  @Post()
  @RequirePermissions('inventory_counts:create')
  async createCount(
    @Body() dto: CreateInventoryCountDto,
    @Query('distributorId') distributorIdQuery: string,
    @CurrentUser() user: any,
  ) {
    if (
      user?.roleCode !== 'ADMIN' &&
      user?.distributorId &&
      dto?.distributorId !== undefined &&
      dto?.distributorId !== null &&
      String(dto.distributorId).trim() !== '' &&
      String(dto.distributorId).trim() !== String(user.distributorId)
    ) {
      throw new ForbiddenException('Không có quyền tạo phiếu kiểm kê cho Nhà phân phối khác');
    }

    const distributorId = this.resolveDistributorId(
      user,
      dto?.distributorId ?? distributorIdQuery,
    );
    if (user?.id) {
      dto.createdById = user.id;
    }
    return this.countService.createCount(distributorId, dto);
  }

  @Put(':id/items')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER', 'ACCOUNTANT')
  async updateCountItems(
    @Param('id') id: string,
    @Body() dto: UpdateCountItemsDto,
    @Query('distributorId') distributorIdQuery: string,
    @CurrentUser() user: any,
  ) {
    const distributorId = this.resolveDistributorId(user, distributorIdQuery, true);
    return this.countService.updateCountItems(id, distributorId, dto);
  }

  @Patch(':id/submit')
  @RequirePermissions('inventory_counts:submit')
  async submitCount(
    @Param('id') id: string,
    @Query('distributorId') distributorIdQuery: string,
    @CurrentUser() user: any,
  ) {
    const distributorId = this.resolveDistributorId(user, distributorIdQuery, true);
    return this.countService.submitCount(id, distributorId, user?.id);
  }

  @Patch(':id/approve')
  @Roles('ADMIN')
  async approveCount(
    @Param('id') id: string,
    @Query('distributorId') distributorIdQuery: string,
    @CurrentUser() user: any,
  ) {
    const distributorId = this.resolveDistributorId(user, distributorIdQuery, true);
    const approvedById = user?.id;
    return this.countService.approveCount(id, distributorId, approvedById);
  }

  @Patch(':id/reject')
  @Roles('ADMIN')
  async rejectCount(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @Query('distributorId') distributorIdQuery: string,
    @CurrentUser() user: any,
  ) {
    const distributorId = this.resolveDistributorId(user, distributorIdQuery, true);
    return this.countService.rejectCount(id, distributorId, reason, user?.id);
  }

  @Patch(':id/cancel')
  @Roles('ADMIN', 'ACCOUNTANT')
  async cancelCount(
    @Param('id') id: string,
    @Query('distributorId') distributorIdQuery: string,
    @CurrentUser() user: any,
  ) {
    const distributorId = this.resolveDistributorId(user, distributorIdQuery, true);
    return this.countService.cancelCount(id, distributorId);
  }

  @Get(':id/export')
  @Roles('ADMIN', 'WAREHOUSE_KEEPER', 'ACCOUNTANT')
  async exportCountExcel(
    @Param('id') id: string,
    @Query('distributorId') distributorIdQuery: string,
    @CurrentUser() user: any,
    @Res() res: Response,
  ) {
    const validId = this.parsePositiveBigIntParam(id, 'id');
    const distributorId = this.resolveDistributorId(user, distributorIdQuery, true);
    const buffer = await this.countService.exportCountExcel(validId, distributorId, user);

    res.setHeader('Content-Disposition', `attachment; filename="BienBanKiemKe_${validId}.xlsx"`);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.send(buffer);
  }
}
