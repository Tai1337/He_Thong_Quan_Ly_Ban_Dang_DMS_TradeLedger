import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { InvoiceService } from './invoice.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('invoices')
export class InvoiceController {
  constructor(private readonly invoiceService: InvoiceService) {}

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
      if (allowAll) return 'ALL';
      throw new BadRequestException({ error: 'distributorId không hợp lệ' });
    }
    return this.parsePositiveBigIntParam(reqStr, 'distributorId');
  }

  @Get()
  @Roles('ADMIN', 'ACCOUNTANT')
  async getInvoices(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = this.resolveDistributorId(user, query?.distributorId, true);
    return this.invoiceService.getInvoices(distributorId, query);
  }

  @Get('export')
  @Roles('ADMIN', 'ACCOUNTANT')
  async exportInvoices(
    @Query() query: any,
    @Res() res: Response,
    @CurrentUser() user: any,
  ) {
    const distributorId = this.resolveDistributorId(user, query?.distributorId, true);
    const buffer = await this.invoiceService.exportInvoicesExcel(distributorId, query);

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="So_Cong_No_Hoa_Don_${dateStr}.xlsx"`,
    );
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.send(buffer);
  }

  @Get(':id')
  @Roles('ADMIN', 'ACCOUNTANT')
  async getInvoiceById(
    @Param('id') id: string,
    @Query('distributorId') distributorIdQuery: string | undefined,
    @CurrentUser() user: any,
  ) {
    const parsedId = this.parsePositiveBigIntParam(id, 'id');
    const distributorId = this.resolveDistributorId(user, distributorIdQuery, true);
    return this.invoiceService.getInvoiceById(parsedId, distributorId);
  }

  @Post(':id/payments')
  @Roles('ADMIN', 'ACCOUNTANT')
  async recordPayment(
    @Param('id') id: string,
    @Body() body: any,
    @Query('distributorId') distributorIdQuery: string | undefined,
    @CurrentUser() user: any,
  ) {
    const safeBody = body || {};
    const parsedId = this.parsePositiveBigIntParam(id, 'id');
    const distributorId = this.resolveDistributorId(
      user,
      safeBody.distributorId ?? distributorIdQuery,
      true,
    );
    return this.invoiceService.recordPayment(parsedId, distributorId, safeBody);
  }
}
