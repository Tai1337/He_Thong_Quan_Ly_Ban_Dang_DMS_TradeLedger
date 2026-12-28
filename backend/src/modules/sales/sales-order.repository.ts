import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import prisma from '../../prisma/prisma.client';
import {
  isAllDistributor,
  parseOptionalDate,
  parsePositiveBigInt,
} from '../../common/utils/request-scope.util';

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
  projection?: 'full' | 'list' | 'rpt005';
}

@Injectable()
export class SalesOrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  private isAllDistributor(distributorId: unknown): boolean {
    return isAllDistributor(distributorId);
  }

  private parsePositiveBigInt(raw: unknown, fieldName: string): bigint {
    return parsePositiveBigInt(raw, fieldName);
  }

  private parseOptionalDate(raw: unknown, fieldName: string): Date | undefined {
    return parseOptionalDate(raw, fieldName);
  }

  /**
   * Tìm danh sách đơn bán hàng theo Nhà Phân Phối và bộ lọc đa tiêu chí
   */
  async findSalesOrdersByDistributor(
    distributorId: string | number | bigint,
    filters: SalesOrderFilterParams = {},
  ): Promise<{ orders: any[]; total: number }> {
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

    const queryOptions: any = {
      where,
      skip,
      take,
      orderBy,
    };

    if (filters.projection === 'list') {
      queryOptions.select = {
        id: true,
        orderCode: true,
        retailerId: true,
        warehouseId: true,
        deliveryTripId: true,
        status: true,
        orderType: true,
        createdAt: true,
        retailer: {
          select: { code: true, name: true, address: true, phone: true },
        },
        warehouse: {
          select: { name: true },
        },
        deliveryTrip: {
          select: {
            tripCode: true,
            driver: { select: { fullName: true } },
          },
        },
        createdBy: {
          select: { username: true, fullName: true },
        },
        invoice: {
          select: { totalAmount: true },
        },
        items: {
          select: {
            productId: true,
            quantity: true,
            unitPrice: true,
            discountAmount: true,
            isPromotion: true,
            allocations: {
              select: { quantity: true },
            },
          },
        },
      };
    } else if (filters.projection === 'rpt005') {
      queryOptions.select = {
        id: true,
        orderCode: true,
        warehouseId: true,
        status: true,
        createdAt: true,
        retailer: {
          select: { code: true, name: true },
        },
        warehouse: {
          select: { name: true },
        },
        createdBy: {
          select: { username: true, fullName: true },
        },
        items: {
          select: {
            id: true,
            productId: true,
            quantity: true,
            unitPrice: true,
            product: {
              select: { sku: true, name: true, unit: true },
            },
            allocations: {
              select: { quantity: true },
            },
          },
        },
      };
    } else {
      queryOptions.include = {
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
      };
    }

    const [orders, total] = await Promise.all([
      this.prisma.salesOrder.findMany(queryOptions),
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
   * Truy vấn gộp tồn khả dụng cho nhiều cặp (warehouseId, productId) trong 1 lần gọi DB (diệt N+1)
   * Key trả về: `${warehouseId}_${productId}`
   */
  async getBulkAvailableStock(
    pairs: Array<{ productId: string | number | bigint; warehouseId: string | number | bigint }>,
  ): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    if (!pairs || pairs.length === 0) return result;

    const warehouseIdSet = new Set<string>();
    const productIdSet = new Set<string>();
    for (const pair of pairs) {
      if (pair.warehouseId === undefined || pair.warehouseId === null) continue;
      if (pair.productId === undefined || pair.productId === null) continue;
      const whKey = String(pair.warehouseId);
      const prodKey = String(pair.productId);
      warehouseIdSet.add(whKey);
      productIdSet.add(prodKey);
      result.set(`${whKey}_${prodKey}`, 0);
    }

    if (result.size === 0) return result;

    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const lots = await this.prisma.stockLot.findMany({
      where: {
        warehouseId: { in: Array.from(warehouseIdSet).map((id) => BigInt(id)) },
        productId: { in: Array.from(productIdSet).map((id) => BigInt(id)) },
        status: 'GOOD',
        OR: [{ expiryDate: null }, { expiryDate: { gte: now } }],
      },
      select: {
        warehouseId: true,
        productId: true,
        stockBalance: {
          select: {
            quantityOnHand: true,
            quantityReserved: true,
          },
        },
      },
    });

    for (const lot of lots) {
      const key = `${lot.warehouseId.toString()}_${lot.productId.toString()}`;
      if (!result.has(key)) continue;
      const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
      const reserved = Number(lot.stockBalance?.quantityReserved || 0);
      const available = Math.max(0, onHand - reserved);
      result.set(key, (result.get(key) || 0) + available);
    }

    return result;
  }

  /**
   * Tổng hợp số lượng & giá trị đơn chưa đóng (DELIVERED, INVOICED) bằng 1 câu SQL thay vì load toàn bộ items vào RAM
   */
  async getUnclosedOrdersSummary(
    distributorId?: string | number | bigint,
  ): Promise<{ count: number; amount: number }> {
    const distCondition = !this.isAllDistributor(distributorId)
      ? Prisma.sql`AND so.distributor_id = ${this.parsePositiveBigInt(distributorId, 'distributorId')}`
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<Array<{ cnt: bigint | number; total_amount: any }>>(
      Prisma.sql`
        SELECT
          COUNT(so.id) AS cnt,
          COALESCE(SUM(COALESCE(inv.total_amount, item_totals.items_sum, 0)), 0) AS total_amount
        FROM sales_orders so
        LEFT JOIN invoices inv ON inv.sales_order_id = so.id
        LEFT JOIN (
          SELECT sales_order_id, SUM(quantity * unit_price) AS items_sum
          FROM sales_order_items
          GROUP BY sales_order_id
        ) item_totals ON item_totals.sales_order_id = so.id
        WHERE so.status IN ('DELIVERED', 'INVOICED')
        ${distCondition}
      `,
    );

    const row = rows?.[0];
    return {
      count: Number(row?.cnt || 0),
      amount: Number(row?.total_amount || 0),
    };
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

export const getBulkAvailableStock = async (
  pairs: Array<{ productId: string | number | bigint; warehouseId: string | number | bigint }>,
) => {
  const repo = new SalesOrderRepository(prisma as any);
  return repo.getBulkAvailableStock(pairs);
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
