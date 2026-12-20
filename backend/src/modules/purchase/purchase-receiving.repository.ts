import { BadRequestException, Injectable } from '@nestjs/common';
import { TripStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import prisma from '../../prisma/prisma.client';

const VALID_TRIP_STATUSES = new Set<string>(Object.values(TripStatus));

const parseBigIntId = (val: string | number | bigint, fieldName = 'id'): bigint => {
  if (typeof val === 'bigint') {
    if (val <= 0n) throw new BadRequestException({ error: `${fieldName} không hợp lệ` });
    return val;
  }
  const str = String(val ?? '').trim();
  if (!/^\d+$/.test(str) || BigInt(str) <= 0n) {
    throw new BadRequestException({ error: `${fieldName} không hợp lệ` });
  }
  return BigInt(str);
};

export interface InboundTripsFilters {
  status?: string;
  dateFilter?: 'TODAY_AND_PAST' | 'TODAY' | 'FUTURE' | string;
  search?: string;
  warehouseId?: string | number | bigint;
  page?: number | string;
  limit?: number | string;
}

/**
 * Repository xử lý các truy vấn CSDL cho Chuyến xe hàng về (INBOUND Delivery Trips)
 */
@Injectable()
export class PurchaseReceivingRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tìm danh sách chuyến xe INBOUND có lọc và phân trang
   */
  async findInboundDeliveryTrips(distributorId: string | number | bigint, filters: InboundTripsFilters = {}) {
    const isAll = !distributorId || String(distributorId).toUpperCase() === 'ALL';
    const { status, dateFilter, search, warehouseId, page = 1, limit = 20 } = filters;

    const baseScopeWhere: any = {
      tripType: 'INBOUND',
      ...(isAll ? {} : { distributorId: parseBigIntId(distributorId, 'distributorId') }),
    };

    const where: any = {
      ...baseScopeWhere,
    };

    if (warehouseId) {
      where.warehouseId = parseBigIntId(warehouseId, 'warehouseId');
    }

    if (status && status !== 'ALL') {
      if (!VALID_TRIP_STATUSES.has(status)) {
        throw new BadRequestException({ error: `Trạng thái chuyến xe không hợp lệ: ${status}` });
      }
      where.status = status;
    } else {
      where.status = { not: 'CANCELLED' };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const endOfToday = new Date(today);
    endOfToday.setHours(23, 59, 59, 999);

    if (dateFilter === 'TODAY_AND_PAST') {
      where.expectedDeliveryDate = { lte: endOfToday };
    } else if (dateFilter === 'TODAY') {
      where.expectedDeliveryDate = {
        gte: today,
        lte: endOfToday,
      };
    } else if (dateFilter === 'FUTURE') {
      where.expectedDeliveryDate = { gt: endOfToday };
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { tripCode: { contains: q } },
        { supplier: { name: { contains: q } } },
        { purchaseOrders: { some: { poCode: { contains: q } } } },
      ];
    }

    const rawPage = Number(page);
    const rawLimit = Number(limit);
    const safePage = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
    const safeLimit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : 20;
    const skip = (safePage - 1) * safeLimit;
    const take = safeLimit;

    const [total, trips, summaryTotal, summaryDue, summaryCompleted] = await Promise.all([
      this.prisma.deliveryTrip.count({ where }),
      this.prisma.deliveryTrip.findMany({
        where,
        skip,
        take,
        orderBy: { expectedDeliveryDate: 'asc' },
        include: {
          supplier: true,
          warehouse: true,
          driver: true,
          purchaseOrders: {
            include: {
              items: {
                include: {
                  product: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.deliveryTrip.count({
        where: { ...baseScopeWhere, status: { not: 'CANCELLED' } },
      }),
      this.prisma.deliveryTrip.count({
        where: {
          ...baseScopeWhere,
          status: { notIn: ['COMPLETED', 'CANCELLED'] },
          expectedDeliveryDate: { lte: endOfToday },
        },
      }),
      this.prisma.deliveryTrip.count({
        where: { ...baseScopeWhere, status: 'COMPLETED' },
      }),
    ]);

    return {
      total,
      trips,
      page: safePage,
      limit: take,
      summary: {
        totalTrips: summaryTotal,
        dueCount: summaryDue,
        completedCount: summaryCompleted,
      },
    };
  }

  /**
   * Lấy chi tiết 1 chuyến xe INBOUND theo ID
   */
  async findInboundTripById(tripId: string | number | bigint, distributorId: string | number | bigint) {
    const isAll = !distributorId || String(distributorId).toUpperCase() === 'ALL';
    return this.prisma.deliveryTrip.findFirst({
      where: {
        id: parseBigIntId(tripId, 'tripId'),
        ...(isAll ? {} : { distributorId: parseBigIntId(distributorId, 'distributorId') }),
        tripType: 'INBOUND',
      },
      include: {
        supplier: true,
        warehouse: true,
        driver: true,
        purchaseOrders: {
          include: {
            items: {
              include: {
                product: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * Lấy chuyến xe INBOUND kèm PO và PO items phục vụ transaction Nhập kho
   */
  async findInboundTripForReceiving(tripId: string | number | bigint, distributorId: string | number | bigint) {
    const isAll = !distributorId || String(distributorId).toUpperCase() === 'ALL';
    return this.prisma.deliveryTrip.findFirst({
      where: {
        id: parseBigIntId(tripId, 'tripId'),
        ...(isAll ? {} : { distributorId: parseBigIntId(distributorId, 'distributorId') }),
        tripType: 'INBOUND',
      },
      include: {
        purchaseOrders: {
          include: {
            items: {
              include: {
                product: true,
              },
            },
          },
        },
        warehouse: true,
      },
    });
  }
}

// Standalone functions for backward compatibility
export const findInboundDeliveryTrips = async (distributorId: string | number | bigint, filters: InboundTripsFilters = {}) => {
  const repo = new PurchaseReceivingRepository(prisma as any);
  return repo.findInboundDeliveryTrips(distributorId, filters);
};

export const findInboundTripById = async (tripId: string | number | bigint, distributorId: string | number | bigint) => {
  const repo = new PurchaseReceivingRepository(prisma as any);
  return repo.findInboundTripById(tripId, distributorId);
};

export const findInboundTripForReceiving = async (tripId: string | number | bigint, distributorId: string | number | bigint) => {
  const repo = new PurchaseReceivingRepository(prisma as any);
  return repo.findInboundTripForReceiving(tripId, distributorId);
};
