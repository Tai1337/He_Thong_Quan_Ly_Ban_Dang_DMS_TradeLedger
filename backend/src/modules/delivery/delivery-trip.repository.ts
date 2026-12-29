import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import prisma from '../../prisma/prisma.client';
import { isAllDistributor } from '../../common/utils/request-scope.util';

export interface FindDeliveryTripsParams {
  distributorId: string | number | bigint;
  status?: string;
  tripType?: string;
  warehouseId?: string | number | bigint;
  search?: string;
  page?: number | string;
  limit?: number | string;
}

/**
 * Repository xử lý các truy vấn liên quan đến Chuyến xe vận chuyển (DeliveryTrip)
 * Đảm bảo Data Isolation theo distributorId
 */
@Injectable()
export class DeliveryTripRepository {
  constructor(private prisma: PrismaService) {}

  async findDeliveryTrips({
    distributorId,
    status,
    tripType,
    warehouseId,
    search,
    page = 1,
    limit = 15,
  }: FindDeliveryTripsParams) {
    const baseWhere: any = {};
    if (!isAllDistributor(distributorId)) {
      baseWhere.distributorId = BigInt(distributorId);
    }

    if (tripType && tripType !== 'ALL') {
      baseWhere.tripType = tripType;
    }

    if (warehouseId) {
      baseWhere.warehouseId = BigInt(warehouseId);
    }

    if (search && search.trim()) {
      const term = search.trim();
      baseWhere.OR = [
        { tripCode: { contains: term } },
        { licensePlate: { contains: term } },
        { driver: { fullName: { contains: term } } },
        { notes: { contains: term } },
      ];
    }

    const where: any = { ...baseWhere };
    if (status && status !== 'ALL') {
      const statuses = String(status)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (statuses.length === 1) {
        where.status = statuses[0];
      } else if (statuses.length > 1) {
        where.status = { in: statuses };
      }
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 15));
    const skip = (safePage - 1) * safeLimit;
    const take = safeLimit;

    const [total, trips, groupedCounts] = await Promise.all([
      this.prisma.deliveryTrip.count({ where }),
      this.prisma.deliveryTrip.findMany({
        where,
        skip,
        take,
        include: {
          driver: {
            select: { id: true, fullName: true, phone: true },
          },
          warehouse: {
            select: { id: true, code: true, name: true },
          },
          supplier: {
            select: { id: true, code: true, name: true },
          },
          salesOrders: {
            select: {
              id: true,
              orderCode: true,
              status: true,
              retailer: { select: { id: true, code: true, name: true, address: true } },
              items: {
                select: {
                  id: true,
                  quantity: true,
                  product: {
                    select: { id: true, name: true, sku: true, unit: true, weightKg: true },
                  },
                },
              },
            },
          },
          purchaseOrders: {
            select: {
              id: true,
              poCode: true,
              status: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.deliveryTrip.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const statusCountMap = new Map<string, number>();
    let allStatusTotal = 0;
    for (const row of groupedCounts || []) {
      const cnt = Number(row._count?._all || 0);
      statusCountMap.set(String(row.status), cnt);
      allStatusTotal += cnt;
    }

    const waitingConfirm = statusCountMap.get('WAITING_CONFIRM') || 0;
    const waitingShip = statusCountMap.get('WAITING_SHIP') || 0;
    const shipping = statusCountMap.get('SHIPPING') || 0;
    const completed = statusCountMap.get('COMPLETED') || 0;
    const closed = statusCountMap.get('CLOSED') || 0;
    const cancelled = statusCountMap.get('CANCELLED') || 0;

    return {
      total,
      trips,
      page: safePage,
      limit: safeLimit,
      summary: {
        total: allStatusTotal,
        waitingConfirm,
        waitingShip,
        waitingQueue: waitingConfirm + waitingShip,
        shipping,
        completed,
        closed,
        cancelled,
      },
    };
  }

  async findDeliveryTripById(tripId: string | number | bigint, distributorId?: string | number | bigint) {
    const where: any = { id: BigInt(tripId) };
    if (distributorId && String(distributorId).toUpperCase() !== 'ALL') {
      where.distributorId = BigInt(distributorId);
    }

    return this.prisma.deliveryTrip.findFirst({
      where,
      include: {
        driver: {
          select: { id: true, fullName: true, phone: true, username: true },
        },
        warehouse: {
          select: { id: true, code: true, name: true, latitude: true, longitude: true },
        },
        supplier: {
          select: { id: true, code: true, name: true },
        },
        salesOrders: {
          include: {
            retailer: true,
            warehouse: true,
            invoice: true,
            items: {
              include: {
                product: true,
                allocations: {
                  include: {
                    stockLot: true,
                  },
                },
              },
            },
            statusHistory: {
              orderBy: { changedAt: 'desc' },
              take: 3,
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        purchaseOrders: {
          include: {
            items: {
              include: { product: true },
            },
          },
        },
      },
    });
  }

  async findAllocatedOrdersForDispatch(distributorId: string | number | bigint, warehouseId?: string | number | bigint) {
    const where: any = {
      status: 'ALLOCATED',
      deliveryTripId: null,
    };

    if (distributorId && String(distributorId).toUpperCase() !== 'ALL') {
      where.distributorId = BigInt(distributorId);
    }

    if (warehouseId) {
      where.warehouseId = BigInt(warehouseId);
    }

    return this.prisma.salesOrder.findMany({
      where,
      include: {
        retailer: {
          select: { id: true, code: true, name: true, address: true, phone: true, latitude: true, longitude: true },
        },
        warehouse: {
          select: { id: true, code: true, name: true, latitude: true, longitude: true },
        },
        items: {
          include: {
            product: {
              select: { id: true, sku: true, name: true, unit: true, weightKg: true },
            },
            allocations: {
              include: {
                stockLot: {
                  select: {
                    id: true,
                    lotNumber: true,
                    expiryDate: true,
                    manufactureDate: true,
                    locationCode: true,
                    locationName: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createDeliveryTripRecord(data: any, tx?: any) {
    const client = tx || this.prisma;
    return client.deliveryTrip.create({ data });
  }

  async updateDeliveryTripRecord(tripId: string | number | bigint, data: any, tx?: any) {
    const client = tx || this.prisma;
    return client.deliveryTrip.update({
      where: { id: BigInt(tripId) },
      data,
    });
  }
}

// Standalone functions delegating to default prisma singleton for backward compatibility
const defaultDeliveryTripRepo = new DeliveryTripRepository(prisma as any);

export const findDeliveryTrips = (params: FindDeliveryTripsParams) =>
  defaultDeliveryTripRepo.findDeliveryTrips(params);

export const findDeliveryTripById = (
  tripId: string | number | bigint,
  distributorId?: string | number | bigint,
) => defaultDeliveryTripRepo.findDeliveryTripById(tripId, distributorId);

export const findAllocatedOrdersForDispatch = (
  distributorId: string | number | bigint,
  warehouseId?: string | number | bigint,
) => defaultDeliveryTripRepo.findAllocatedOrdersForDispatch(distributorId, warehouseId);

export const createDeliveryTripRecord = (data: any, tx: any = prisma) =>
  defaultDeliveryTripRepo.createDeliveryTripRecord(data, tx);

export const updateDeliveryTripRecord = (
  tripId: string | number | bigint,
  data: any,
  tx: any = prisma,
) => defaultDeliveryTripRepo.updateDeliveryTripRecord(tripId, data, tx);
