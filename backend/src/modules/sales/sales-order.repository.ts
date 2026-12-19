import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import prisma from '../../prisma/prisma.client';

const VALID_SALES_ORDER_STATUSES = new Set([
  'PENDING',
  'SUBMITTED',
  'ALLOCATED',
  'SHIPPED',
  'DELIVERED',
  'DELIVERY_FAILED',
  'INVOICED',
  'PAID',
  'CANCELLED',
]);

export interface SalesOrderFilterParams {
  page?: number | string;
  limit?: number | string;
  startDate?: string | Date;
  endDate?: string | Date;
  dateType?: 'created' | 'expected' | string;
  warehouseId?: string | number | bigint;
  status?: string | string[];
  orderCode?: string;
  vnbhCode?: string;
  vnbhName?: string;
  retailer?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc' | string;
}

@Injectable()
export class SalesOrderRepository {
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

  /**
   * Tìm danh sách đơn bán hàng theo Nhà Phân Phối và bộ lọc đa tiêu chí
   */
  async findSalesOrdersByDistributor(distributorId: string | number | bigint, filters: SalesOrderFilterParams = {}) {
    const {
      page = 1,
      limit = 10,
      startDate,
      endDate,
      dateType = 'created',
      warehouseId,
      status,
      orderCode,
      vnbhCode,
      vnbhName,
      retailer,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = filters || {};

    const rawPage = Number.parseInt(String(page), 10);
    const rawLimit = Number.parseInt(String(limit), 10);
    const safePage = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const take = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 5000) : 10;
    const skip = (safePage - 1) * take;

    const where: any = {};
    if (!this.isAllDistributor(distributorId)) {
      where.distributorId = this.parsePositiveBigInt(distributorId, 'distributorId');
    }

    if (warehouseId !== undefined && warehouseId !== null && String(warehouseId).trim() !== '') {
      where.warehouseId = this.parsePositiveBigInt(warehouseId, 'warehouseId');
    }

    if (status) {
      let statusList: string[] = [];
      if (Array.isArray(status)) {
        statusList = status.map((s) => String(s).trim().toUpperCase()).filter(Boolean);
      } else if (typeof status === 'string') {
        statusList = status
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
      }
      statusList = statusList.filter((s) => s !== 'ALL');
      if (statusList.length > 0) {
        const invalid = statusList.filter((s) => !VALID_SALES_ORDER_STATUSES.has(s));
        if (invalid.length > 0) {
          throw new BadRequestException({ error: 'Trạng thái đơn hàng không hợp lệ' });
        }
        if (statusList.length === 1) {
          where.status = statusList[0];
        } else {
          where.status = { in: statusList };
        }
      }
    }

    if (orderCode && orderCode.trim()) {
      where.orderCode = {
        contains: orderCode.trim(),
      };
    }

    if (vnbhCode && vnbhCode.trim()) {
      where.createdBy = {
        ...where.createdBy,
        username: { contains: vnbhCode.trim() },
      };
    }

    if (vnbhName && vnbhName.trim()) {
      where.createdBy = {
        ...where.createdBy,
        fullName: { contains: vnbhName.trim() },
      };
    }

    if (retailer && retailer.trim()) {
      const term = retailer.trim();
      where.retailer = {
        OR: [{ code: { contains: term } }, { name: { contains: term } }],
      };
    }

    const parsedStartDate = this.parseOptionalDate(startDate, 'startDate');
    const parsedEndDate = this.parseOptionalDate(endDate, 'endDate');
    if (parsedStartDate || parsedEndDate) {
      const dateCondition: any = {};
      if (dateType === 'expected') {
        if (parsedStartDate) {
          const start = new Date(parsedStartDate);
          start.setDate(start.getDate() - 1);
          start.setHours(0, 0, 0, 0);
          dateCondition.gte = start;
        }
        if (parsedEndDate) {
          const end = new Date(parsedEndDate);
          end.setDate(end.getDate() - 1);
          end.setHours(23, 59, 59, 999);
          dateCondition.lte = end;
        }
      } else {
        if (parsedStartDate) {
          const start = new Date(parsedStartDate);
          start.setHours(0, 0, 0, 0);
          dateCondition.gte = start;
        }
        if (parsedEndDate) {
          const end = new Date(parsedEndDate);
          end.setHours(23, 59, 59, 999);
          dateCondition.lte = end;
        }
      }
      where.createdAt = dateCondition;
    }

    const orderBy: any = {};
    if (sortBy === 'orderCode' || sortBy === 'status' || sortBy === 'createdAt') {
      orderBy[sortBy] = String(sortOrder).toLowerCase() === 'asc' ? 'asc' : 'desc';
    } else {
      orderBy.createdAt = 'desc';
    }

    const [orders, total] = await Promise.all([
      this.prisma.salesOrder.findMany({
        where,
        skip,
        take,
        orderBy,
        include: {
          retailer: true,
          warehouse: true,
          deliveryTrip: {
            include: { driver: true },
          },
          createdBy: true,
          items: {
            include: {
              product: true,
              allocations: {
                include: { stockLot: true },
              },
            },
          },
          invoice: true,
          statusHistory: {
            include: { changedBy: true },
            orderBy: { changedAt: 'desc' },
            take: 1,
          },
        },
      }),
      this.prisma.salesOrder.count({ where }),
    ]);

    return { orders, total };
  }

  /**
   * Lấy chi tiết đơn hàng bán theo ID và NPP
   */
  async findSalesOrderById(id: string | number | bigint, distributorId?: string | number | bigint) {
    const where: any = { id: this.parsePositiveBigInt(id, 'id') };
    if (!this.isAllDistributor(distributorId)) {
      where.distributorId = this.parsePositiveBigInt(distributorId, 'distributorId');
    }

    return this.prisma.salesOrder.findFirst({
      where,
      include: {
        retailer: true,
        warehouse: true,
        deliveryTrip: {
          include: { driver: true },
        },
        createdBy: true,
        items: {
          include: {
            product: true,
            appliedPromotion: true,
            allocations: {
              include: { stockLot: true },
            },
          },
        },
        statusHistory: {
          include: { changedBy: true },
          orderBy: { changedAt: 'asc' },
        },
        invoice: true,
      },
    });
  }

  /**
   * Tìm các lô hàng còn HSD và khả dụng của sản phẩm theo FEFO
   */
  async findAvailableLotsByProduct(productId: string | number | bigint, warehouseId: string | number | bigint) {
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const lots = await this.prisma.stockLot.findMany({
      where: {
        productId: BigInt(productId),
        warehouseId: BigInt(warehouseId),
        status: 'GOOD',
        OR: [{ expiryDate: null }, { expiryDate: { gte: now } }],
      },
      include: {
        stockBalance: true,
      },
      orderBy: [
        { expiryDate: 'asc' },
        { id: 'asc' },
      ],
    });

    return lots.map((lot: any) => {
      const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
      const reserved = Number(lot.stockBalance?.quantityReserved || 0);
      const available = Math.max(0, onHand - reserved);

      return {
        lotId: lot.id,
        lotNumber: lot.lotNumber,
        expiryDate: lot.expiryDate,
        manufactureDate: lot.manufactureDate,
        quantityOnHand: onHand,
        quantityReserved: reserved,
        quantityAvailable: available,
      };
    });
  }

  /**
   * Tính tổng tồn khả dụng của sản phẩm trong kho
   */
  async getTotalAvailableStock(productId: string | number | bigint, warehouseId: string | number | bigint) {
    const lots = await this.findAvailableLotsByProduct(productId, warehouseId);
    return lots.reduce((sum, l) => sum + l.quantityAvailable, 0);
  }

  /**
   * Tìm các chuyến xe khả dụng để gán đơn hàng
   */
  async findAvailableDeliveryTrips(distributorId: string | number | bigint, warehouseId?: string | number | bigint) {
    const where: any = {
      tripType: 'OUTBOUND',
      status: { in: ['WAITING_CONFIRM', 'WAITING_SHIP', 'SHIPPING'] },
    };
    if (!this.isAllDistributor(distributorId)) {
      where.distributorId = this.parsePositiveBigInt(distributorId, 'distributorId');
    }
    if (warehouseId !== undefined && warehouseId !== null && String(warehouseId).trim() !== '') {
      where.warehouseId = this.parsePositiveBigInt(warehouseId, 'warehouseId');
    }

    return this.prisma.deliveryTrip.findMany({
      where,
      include: {
        driver: {
          select: { id: true, fullName: true, phone: true },
        },
        warehouse: {
          select: { id: true, name: true },
        },
        salesOrders: {
          select: { id: true, orderCode: true, status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Lấy metadata danh sách khách hàng, kho xuất và sản phẩm kèm giá
   */
  async findSalesOrderMetaOptions(distributorId: string | number | bigint) {
    const distWhere: any = !this.isAllDistributor(distributorId)
      ? { distributorId: this.parsePositiveBigInt(distributorId, 'distributorId') }
      : {};

    const [retailers, warehouses, products] = await Promise.all([
      this.prisma.retailer.findMany({
        where: { ...distWhere, status: true },
        select: { id: true, code: true, name: true, phone: true, address: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.warehouse.findMany({
        where: { ...distWhere, status: true },
        select: { id: true, code: true, name: true, type: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.product.findMany({
        where: { status: true },
        select: { id: true, sku: true, name: true, unit: true, basePrice: true, stdSku: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    return { retailers, warehouses, products };
  }

  /**
   * Thống kê tổng quan đơn bán hàng theo trạng thái & doanh thu
   */
  async getSalesSummaryAnalytics(
    distributorId: string | number | bigint,
    { startDate, endDate }: { startDate?: string | Date; endDate?: string | Date } = {},
  ) {
    const distWhere: any = !this.isAllDistributor(distributorId)
      ? { distributorId: this.parsePositiveBigInt(distributorId, 'distributorId') }
      : {};
    const where: any = { ...distWhere };
    const parsedStartDate = this.parseOptionalDate(startDate, 'startDate');
    const parsedEndDate = this.parseOptionalDate(endDate, 'endDate');
    if (parsedStartDate || parsedEndDate) {
      const createdAt: any = {};
      if (parsedStartDate) createdAt.gte = parsedStartDate;
      if (parsedEndDate) createdAt.lte = parsedEndDate;
      where.createdAt = createdAt;
    }

    const [statusCounts, totalRevenueAgg] = await Promise.all([
      this.prisma.salesOrder.groupBy({
        by: ['status'],
        where,
        _count: { id: true },
      }),
      this.prisma.invoice.aggregate({
        where: {
          ...distWhere,
          status: { in: ['PAID', 'PARTIALLY_PAID'] },
        },
        _sum: {
          totalAmount: true,
          paidAmount: true,
        },
      }),
    ]);

    return { statusCounts, totalRevenueAgg };
  }
}

// Standalone functions for backward compatibility
export const findSalesOrdersByDistributor = async (distributorId: string | number | bigint, filters: SalesOrderFilterParams = {}) => {
  const repo = new SalesOrderRepository(prisma as any);
  return repo.findSalesOrdersByDistributor(distributorId, filters);
};

export const findSalesOrderById = async (id: string | number | bigint, distributorId?: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  return repo.findSalesOrderById(id, distributorId);
};

export const findAvailableLotsByProduct = async (productId: string | number | bigint, warehouseId: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  return repo.findAvailableLotsByProduct(productId, warehouseId);
};

export const getTotalAvailableStock = async (productId: string | number | bigint, warehouseId: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  return repo.getTotalAvailableStock(productId, warehouseId);
};

export const findAvailableDeliveryTrips = async (distributorId: string | number | bigint, warehouseId?: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  return repo.findAvailableDeliveryTrips(distributorId, warehouseId);
};

export const findSalesOrderMetaOptions = async (distributorId: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  return repo.findSalesOrderMetaOptions(distributorId);
};

export const getSalesSummaryAnalytics = async (distributorId: string | number | bigint, params: any) => {
  const repo = new SalesOrderRepository(prisma as any);
  return repo.getSalesSummaryAnalytics(distributorId, params);
};
