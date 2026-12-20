import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const VALID_INVOICE_STATUSES = new Set([
  'UNPAID',
  'PARTIALLY_PAID',
  'PAID',
  'OVERDUE',
]);

const VALID_PAYMENT_METHODS = new Set([
  'CASH',
  'BANK_TRANSFER',
  'CHECK',
  'VIETQR',
]);

@Injectable()
export class InvoiceRepository {
  constructor(private readonly prisma: PrismaService) {}

  private isAllDistributor(distributorId: unknown): boolean {
    if (distributorId === undefined || distributorId === null) return true;
    const str = String(distributorId).trim();
    return str === '' || str.toUpperCase() === 'ALL';
  }

  private parsePositiveBigInt(raw: unknown, fieldName: string): bigint {
    const str = String(raw ?? '').trim();
    if (!/^\d+$/.test(str) || BigInt(str) <= 0n) {
      throw new BadRequestException({ error: `${fieldName} không hợp lệ` });
    }
    return BigInt(str);
  }

  private parseOptionalDate(raw: unknown, fieldName: string): Date | undefined {
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return undefined;
    }
    const d = new Date(raw as string | number | Date);
    if (Number.isNaN(d.getTime())) {
      throw new BadRequestException({ error: `${fieldName} không hợp lệ` });
    }
    return d;
  }

  async getInvoices(distributorId: string | number, filters: any = {}) {
    const {
      page = 1,
      limit = 25,
      status,
      retailerId,
      search,
      fromDate,
      toDate,
    } = filters || {};

    const rawPage = Number.parseInt(String(page), 10);
    const rawLimit = Number.parseInt(String(limit), 10);
    const safePage = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const safeLimit =
      Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100000) : 25;
    const skip = (safePage - 1) * safeLimit;

    const distWhere: any = !this.isAllDistributor(distributorId)
      ? { distributorId: this.parsePositiveBigInt(distributorId, 'distributorId') }
      : {};
    const where: any = { ...distWhere };

    if (status && String(status).trim() !== '' && String(status).toUpperCase() !== 'ALL') {
      const normalizedStatus = String(status).trim().toUpperCase();
      if (!VALID_INVOICE_STATUSES.has(normalizedStatus)) {
        throw new BadRequestException({ error: 'Trạng thái hóa đơn không hợp lệ' });
      }
      if (normalizedStatus === 'OVERDUE') {
        where.dueDate = { lt: new Date() };
        where.status = { not: 'PAID' };
      } else {
        where.status = normalizedStatus;
      }
    }

    if (retailerId !== undefined && retailerId !== null && String(retailerId).trim() !== '') {
      where.salesOrder = {
        retailerId: this.parsePositiveBigInt(retailerId, 'retailerId'),
      };
    }

    const parsedFromDate = this.parseOptionalDate(fromDate, 'fromDate');
    const parsedToDate = this.parseOptionalDate(toDate, 'toDate');
    if (parsedFromDate || parsedToDate) {
      const dateFilter: any = {};
      if (parsedFromDate) dateFilter.gte = parsedFromDate;
      if (parsedToDate) {
        const end = new Date(parsedToDate);
        end.setHours(23, 59, 59, 999);
        dateFilter.lte = end;
      }
      where.invoiceDate = dateFilter;
    }

    if (search && String(search).trim() !== '') {
      const s = String(search).trim();
      where.OR = [
        { invoiceCode: { contains: s } },
        { salesOrder: { orderCode: { contains: s } } },
        { salesOrder: { retailer: { name: { contains: s } } } },
      ];
    }

    const [invoices, total, totalAgg, overdueAgg] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        skip,
        take: safeLimit,
        include: {
          salesOrder: {
            include: {
              retailer: true,
            },
          },
          payments: {
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: {
          invoiceDate: 'desc',
        },
      }),
      this.prisma.invoice.count({ where }),
      this.prisma.invoice.aggregate({
        where: distWhere,
        _sum: {
          totalAmount: true,
          paidAmount: true,
        },
        _count: { id: true },
      }),
      this.prisma.invoice.aggregate({
        where: {
          ...distWhere,
          dueDate: { lt: new Date() },
          status: { not: 'PAID' },
        },
        _sum: {
          totalAmount: true,
          paidAmount: true,
        },
        _count: { id: true },
      }),
    ]);

    const totalInvoiceAmount = Number(totalAgg._sum.totalAmount || 0);
    const totalPaidAmount = Number(totalAgg._sum.paidAmount || 0);
    const totalRemainingDebt = Math.max(0, totalInvoiceAmount - totalPaidAmount);

    const overdueTotal = Number(overdueAgg._sum.totalAmount || 0);
    const overduePaid = Number(overdueAgg._sum.paidAmount || 0);
    const overdueDebt = Math.max(0, overdueTotal - overduePaid);

    return {
      invoices,
      total,
      summary: {
        totalInvoices: totalAgg._count.id || 0,
        totalInvoiceAmount,
        totalPaidAmount,
        totalRemainingDebt,
        overdueCount: overdueAgg._count.id || 0,
        overdueDebt,
      },
    };
  }

  async getInvoiceById(id: string | number, distributorId: string | number) {
    const parsedId = this.parsePositiveBigInt(id, 'id');
    const where: any = { id: parsedId };
    if (!this.isAllDistributor(distributorId)) {
      where.distributorId = this.parsePositiveBigInt(distributorId, 'distributorId');
    }

    return this.prisma.invoice.findFirst({
      where,
      include: {
        salesOrder: {
          include: {
            retailer: true,
            items: {
              include: {
                product: true,
              },
            },
          },
        },
        payments: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  async recordPayment(
    invoiceId: string | number,
    distributorId: string | number,
    paymentData: { amount: number; paymentMethod: any; note?: string; paymentDate?: string },
  ) {
    const parsedId = this.parsePositiveBigInt(invoiceId, 'id');
    const where: any = { id: parsedId };
    if (!this.isAllDistributor(distributorId)) {
      where.distributorId = this.parsePositiveBigInt(distributorId, 'distributorId');
    }

    const inv = await this.prisma.invoice.findFirst({ where });

    if (!inv) {
      throw new NotFoundException('Hoá đơn không tồn tại hoặc không thuộc quyền quản lý');
    }

    const payAmount = Number(paymentData?.amount);
    if (!Number.isFinite(payAmount) || payAmount <= 0) {
      throw new BadRequestException('Số tiền thanh toán phải lớn hơn 0');
    }

    let method = 'CASH';
    if (
      paymentData?.paymentMethod !== undefined &&
      paymentData?.paymentMethod !== null &&
      String(paymentData.paymentMethod).trim() !== ''
    ) {
      const normalizedMethod = String(paymentData.paymentMethod).trim().toUpperCase();
      if (!VALID_PAYMENT_METHODS.has(normalizedMethod)) {
        throw new BadRequestException('Phương thức thanh toán không hợp lệ');
      }
      method = normalizedMethod;
    }

    const paymentDate =
      this.parseOptionalDate(paymentData?.paymentDate, 'paymentDate') || new Date();

    const currentPaid = Number(inv.paidAmount);
    const totalAmount = Number(inv.totalAmount);
    const newPaidAmount = currentPaid + payAmount;

    const newStatus = newPaidAmount >= totalAmount ? 'PAID' : 'PARTIALLY_PAID';

    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          invoiceId: inv.id,
          amount: payAmount,
          paymentMethod: method as any,
          paymentDate,
          note: paymentData?.note || '',
        },
      });

      const updatedInvoice = await tx.invoice.update({
        where: { id: inv.id },
        data: {
          paidAmount: newPaidAmount,
          status: newStatus as any,
        },
        include: {
          payments: true,
          salesOrder: {
            include: { retailer: true },
          },
        },
      });

      return { payment, invoice: updatedInvoice };
    });
  }
}
