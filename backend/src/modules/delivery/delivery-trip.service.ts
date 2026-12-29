import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { PromotionService } from '../promotion/promotion.service';
import prisma from '../../prisma/prisma.client';
import { DeliveryTripRepository } from './delivery-trip.repository';
import { isAllDistributor, parsePositiveBigIntParam } from '../../common/utils/request-scope.util';

const DEFAULT_PRODUCT_WEIGHT = 10.0; // Mặc định 10kg/thùng nếu sản phẩm chưa nhập weightKg

const formatNumber = (num: any): number => Number(num || 0);

const getDefaultDPlus1Date = (baseDate: Date = new Date()): Date => {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + 1);
  return d;
};

// Helper sinh mã chuyến xe
const generateTripCode = (): string => {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TRIP-${dateStr}-${rand}`;
};

/**
 * Tính tổng trọng lượng (kg) của một đơn hàng dựa trên số lượng thùng và weightKg của sản phẩm
 */
export const calculateOrderWeight = (order: any): number => {
  if (!order || !order.items) return 0;
  return order.items.reduce((total: number, item: any) => {
    const qty = formatNumber(item.quantity);
    const weight = formatNumber(item.product?.weightKg) || DEFAULT_PRODUCT_WEIGHT;
    return total + qty * weight;
  }, 0);
};

export interface GetDeliveryTripsParams {
  distributorId?: string | number | bigint;
  status?: string;
  tripType?: string;
  warehouseId?: string | number | bigint;
  search?: string;
  page?: number | string;
  limit?: number | string;
}

export interface CreateDeliveryTripParams {
  distributorId?: string | number | bigint;
  warehouseId: string | number | bigint;
  driverId?: string | number | bigint;
  licensePlate?: string;
  maxWeightKg?: number | string;
  expectedDeliveryDate?: string | Date;
  notes?: string;
}

export interface DispatchOrdersParams {
  tripId: string | number | bigint;
  distributorId?: string | number | bigint;
  orderIds: (string | number | bigint)[];
  changedById?: string | number | bigint;
}

export interface RemoveOrderParams {
  tripId: string | number | bigint;
  orderId: string | number | bigint;
  distributorId?: string | number | bigint;
  changedById?: string | number | bigint;
  reason?: string;
}

export interface UpdateTripStatusParams {
  tripId: string | number | bigint;
  distributorId?: string | number | bigint;
  toStatus: string;
  changedById?: string | number | bigint;
  notes?: string;
}

export interface ConfirmStopDeliveryParams {
  tripId: string | number | bigint;
  orderId: string | number | bigint;
  distributorId?: string | number | bigint;
  deliveryResult: 'DELIVERED_FULL' | 'DELIVERED_PARTIAL' | 'DELIVERY_FAILED';
  itemsDelivery?: Array<{ itemId: string | number | bigint; deliveredQty: number; failedReason?: string }>;
  notes?: string;
  changedById?: string | number | bigint;
}

export interface CloseDeliveryTripParams {
  tripId: string | number | bigint;
  distributorId?: string | number | bigint;
  codHandedOver?: number;
  closeNotes?: string;
  closedById?: string | number | bigint;
}

/**
 * Tính toán đồng nhất doanh thu đơn, hàng rớt và tiền COD phải thu cho 1 SalesOrder
 * Dùng chung cho getDeliveryTripDetail, getTripReturnSummary và closeDeliveryTrip
 */
const computeOrderDeliveryFinancials = (order: any) => {
  const items = order?.items || [];
  let orderRawTotal = 0;
  let deliveredNetTotal = 0;
  let droppedGrossTotal = 0;
  let totalOrderedQty = 0;
  let totalDeliveredQty = 0;
  let totalFailedQty = 0;

  for (const it of items) {
    const orderedQty = formatNumber(it.quantity);
    const deliveredQty =
      it.deliveredQuantity !== null && it.deliveredQuantity !== undefined
        ? formatNumber(it.deliveredQuantity)
        : order?.status === 'DELIVERY_FAILED'
          ? 0
          : orderedQty;
    const failedQty =
      it.failedQuantity !== null && it.failedQuantity !== undefined
        ? formatNumber(it.failedQuantity)
        : Math.max(0, orderedQty - deliveredQty);
    const unitPrice = formatNumber(it.unitPrice);
    const discountAmount = formatNumber(it.discountAmount) || 0;

    totalOrderedQty += orderedQty;
    totalDeliveredQty += deliveredQty;
    totalFailedQty += failedQty;

    if (!it.isPromotion) {
      orderRawTotal += Math.max(0, orderedQty * unitPrice - discountAmount);
      deliveredNetTotal += Math.max(0, deliveredQty * unitPrice - discountAmount);
      droppedGrossTotal += failedQty * unitPrice;
    }
  }

  const invoiceTotal = order?.invoice ? formatNumber(order.invoice.totalAmount) : orderRawTotal;
  const invoicePaid = order?.invoice ? formatNumber(order.invoice.paidAmount) : 0;

  const isFailed = order?.status === 'DELIVERY_FAILED';
  const effectiveOrderTotal = isFailed
    ? 0
    : totalFailedQty > 0
      ? order?.invoice
        ? Math.max(0, invoiceTotal - droppedGrossTotal)
        : deliveredNetTotal
      : invoiceTotal;

  const codAmount = Math.max(0, effectiveOrderTotal - invoicePaid);
  const droppedValue = isFailed
    ? invoiceTotal
    : totalFailedQty > 0
      ? Math.max(0, invoiceTotal - effectiveOrderTotal)
      : 0;

  return {
    orderRawTotal,
    invoiceTotal,
    invoicePaid,
    effectiveOrderTotal,
    codAmount,
    droppedValue,
    droppedGrossTotal,
    totalOrderedQty,
    totalDeliveredQty,
    totalFailedQty,
  };
};

@Injectable()
export class DeliveryTripService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly deliveryTripRepo: DeliveryTripRepository,
    @Optional() private readonly notificationService?: NotificationService,
    @Optional() private readonly promotionService?: PromotionService,
  ) {}

  /**
   * 1. Lấy danh sách chuyến xe với thông số tải trọng và tỷ lệ lấp đầy
   */
  async getDeliveryTrips({
    distributorId = 1,
    status,
    tripType,
    warehouseId,
    search,
    page = 1,
    limit = 15,
  }: GetDeliveryTripsParams) {
    const {
      total,
      trips,
      page: currPage,
      limit: currLimit,
      summary,
    } = await this.deliveryTripRepo.findDeliveryTrips({
      distributorId,
      status,
      tripType,
      warehouseId,
      search,
      page,
      limit,
    });

    const sanitized = trips.map((trip: any) => {
      const maxWeight = formatNumber(trip.maxWeightKg) || 1500;

      let calculatedWeight = 0;
      let totalItems = 0;
      (trip.salesOrders || []).forEach((order: any) => {
        calculatedWeight += calculateOrderWeight(order);
        totalItems += (order.items || []).reduce((sum: number, it: any) => sum + formatNumber(it.quantity), 0);
      });

      const currentWeight = calculatedWeight > 0 ? calculatedWeight : formatNumber(trip.currentWeightKg);
      const loadPercentage = maxWeight > 0 ? Math.min(100, Math.round((currentWeight / maxWeight) * 100)) : 0;
      const isOverweight = currentWeight > maxWeight;

      return {
        id: trip.id.toString(),
        tripCode: trip.tripCode,
        tripType: trip.tripType,
        status: trip.status,
        licensePlate: trip.licensePlate || 'Chưa có biển số',
        maxWeightKg: maxWeight,
        currentWeightKg: Math.round(currentWeight * 10) / 10,
        loadPercentage,
        isOverweight,
        notes: trip.notes || '',
        expectedDeliveryDate: trip.expectedDeliveryDate ? trip.expectedDeliveryDate.toISOString().slice(0, 10) : null,
        departureTime: trip.departureTime ? trip.departureTime.toISOString() : null,
        completedTime: trip.completedTime ? trip.completedTime.toISOString() : null,
        createdAt: trip.createdAt,
        driver: trip.driver
          ? {
              id: trip.driver.id.toString(),
              fullName: trip.driver.fullName,
              phone: trip.driver.phone || '',
            }
          : null,
        warehouse: trip.warehouse
          ? {
              id: trip.warehouse.id.toString(),
              code: trip.warehouse.code,
              name: trip.warehouse.name,
            }
          : null,
        supplier: trip.supplier
          ? {
              id: trip.supplier.id.toString(),
              code: trip.supplier.code,
              name: trip.supplier.name,
            }
          : null,
        ordersCount: (trip.salesOrders || []).length + (trip.purchaseOrders || []).length,
        totalPackagesCount: totalItems,
      };
    });

    return {
      data: sanitized,
      total,
      page: currPage,
      limit: currLimit,
      totalPages: currLimit > 0 ? Math.max(1, Math.ceil(total / currLimit)) : 1,
      summary,
    };
  }

  /**
   * 2. Lấy chi tiết chuyến xe kèm danh sách đơn hàng và thông số lô hàng
   */
  async getDeliveryTripDetail(tripId: string | number | bigint, distributorId: string | number | bigint = 1) {
    const trip = await this.deliveryTripRepo.findDeliveryTripById(tripId, distributorId);
    if (!trip) return null;

    const maxWeight = formatNumber(trip.maxWeightKg) || 1500;
    let totalCalculatedWeight = 0;
    let totalPackages = 0;

    const sortedTripOrders = [...(trip.salesOrders || [])].sort((a: any, b: any) => {
      const seqA = a.deliveryStopSequence != null ? Number(a.deliveryStopSequence) : Number.MAX_SAFE_INTEGER;
      const seqB = b.deliveryStopSequence != null ? Number(b.deliveryStopSequence) : Number.MAX_SAFE_INTEGER;
      if (seqA !== seqB) return seqA - seqB;
      return Number(a.id) - Number(b.id);
    });

    const orders = sortedTripOrders.map((order: any) => {
      const orderWeight = calculateOrderWeight(order);
      totalCalculatedWeight += orderWeight;

      const items = (order.items || []).map((it: any) => {
        const itemQty = formatNumber(it.quantity);
        totalPackages += itemQty;
        const unitWeight = formatNumber(it.product?.weightKg) || DEFAULT_PRODUCT_WEIGHT;

        const lotAllocations = (it.allocations || []).map((alloc: any) => ({
          id: alloc.id.toString(),
          lotNumber: alloc.stockLot?.lotNumber || 'N/A',
          quantityAllocated: formatNumber(alloc.quantity),
          expiryDate: alloc.stockLot?.expiryDate ? alloc.stockLot.expiryDate.toISOString().slice(0, 10) : null,
          locationCode: alloc.stockLot?.locationCode || 'Mặc định',
        }));

        return {
          id: it.id.toString(),
          productId: it.productId.toString(),
          productName: it.product?.name || 'Sản phẩm',
          productSku: it.product?.sku || '',
          unit: it.product?.unit || 'THÙNG',
          quantity: itemQty,
          deliveredQuantity: it.deliveredQuantity !== null ? formatNumber(it.deliveredQuantity) : null,
          failedQuantity: it.failedQuantity !== null ? formatNumber(it.failedQuantity) : 0,
          unitPrice: formatNumber(it.unitPrice),
          discountAmount: formatNumber(it.discountAmount) || 0,
          isPromotion: Boolean(it.isPromotion),
          totalAmount: it.isPromotion ? 0 : Math.max(0, itemQty * formatNumber(it.unitPrice) - (formatNumber(it.discountAmount) || 0)),
          unitWeightKg: unitWeight,
          totalWeightKg: Math.round(itemQty * unitWeight * 10) / 10,
          allocations: lotAllocations,
        };
      });

      const financials = computeOrderDeliveryFinancials(order);
      const {
        invoiceTotal,
        invoicePaid,
        effectiveOrderTotal,
        codAmount,
        droppedValue,
        totalOrderedQty,
        totalDeliveredQty,
        totalFailedQty,
      } = financials;

      return {
        id: order.id.toString(),
        orderCode: order.orderCode,
        distributorId: order.distributorId.toString(),
        status: order.status,
        deliveryNotes: order.deliveryNotes || '',
        deliveryStopSequence: order.deliveryStopSequence ?? null,
        distanceFromPrevKm: order.distanceFromPrevKm != null ? formatNumber(order.distanceFromPrevKm) : null,
        estimatedArrivalAt: order.estimatedArrivalAt ? order.estimatedArrivalAt.toISOString() : null,
        orderWeightKg: Math.round(orderWeight * 10) / 10,
        totalOrderedQty,
        totalDeliveredQty,
        totalFailedQty,
        droppedValue: Math.round(droppedValue),
        totalAmount: invoiceTotal,
        effectiveAmount: Math.round(effectiveOrderTotal),
        paidAmount: invoicePaid,
        remainingAmount: codAmount,
        codAmount: Math.round(codAmount),
        invoiceStatus: order.invoice?.status || (codAmount === 0 ? 'PAID' : 'UNPAID'),
        invoiceCode: order.invoice?.invoiceCode || '',
        retailer: order.retailer
          ? {
              id: order.retailer.id.toString(),
              name: order.retailer.name,
              code: order.retailer.code,
              address: order.retailer.address || '',
              phone: order.retailer.phone || '',
            }
          : null,
        items,
      };
    });

    const currentWeight = Math.round(totalCalculatedWeight * 10) / 10;
    const loadPercentage = maxWeight > 0 ? Math.min(100, Math.round((currentWeight / maxWeight) * 100)) : 0;

    return {
      id: trip.id.toString(),
      tripCode: trip.tripCode,
      distributorId: trip.distributorId.toString(),
      tripType: trip.tripType,
      status: trip.status,
      licensePlate: trip.licensePlate || '',
      maxWeightKg: maxWeight,
      currentWeightKg: currentWeight,
      loadPercentage,
      isOverweight: currentWeight > maxWeight,
      notes: trip.notes || '',
      plannedDistanceKm: trip.plannedDistanceKm != null ? formatNumber(trip.plannedDistanceKm) : null,
      plannedDurationMin: trip.plannedDurationMin ?? null,
      routeOptimizedAt: trip.routeOptimizedAt ? trip.routeOptimizedAt.toISOString() : null,
      optimizationEngine: trip.optimizationEngine || null,
      expectedDeliveryDate: trip.expectedDeliveryDate ? trip.expectedDeliveryDate.toISOString().slice(0, 10) : null,
      departureTime: trip.departureTime ? trip.departureTime.toISOString() : null,
      completedTime: trip.completedTime ? trip.completedTime.toISOString() : null,
      closedTime: trip.closedTime ? trip.closedTime.toISOString() : null,
      totalCodCollected: formatNumber(trip.totalCodCollected),
      codHandedOver: formatNumber(trip.codHandedOver),
      closeNotes: trip.closeNotes || '',
      createdAt: trip.createdAt,
      driver: trip.driver
        ? {
            id: trip.driver.id.toString(),
            fullName: trip.driver.fullName,
            phone: trip.driver.phone || '',
          }
        : null,
      warehouse: trip.warehouse
        ? {
            id: trip.warehouse.id.toString(),
            code: trip.warehouse.code,
            name: trip.warehouse.name,
          }
        : null,
      orders,
      summary: {
        totalOrders: orders.length,
        totalPackages,
        currentWeightKg: currentWeight,
        maxWeightKg: maxWeight,
        loadPercentage,
        remainingCapacityKg: Math.max(0, Math.round((maxWeight - currentWeight) * 10) / 10),
      },
    };
  }

  /**
   * Lấy danh sách tài xế kèm trạng thái rảnh/bận, chuyến xe đang chạy và thông số xe/tải trọng
   */
  async getDriverAvailability(distributorId: any = 1, _queryDate?: string) {
    const allDist = isAllDistributor(distributorId);
    const distFilter = allDist
      ? {}
      : { distributorId: BigInt(parsePositiveBigIntParam(distributorId, 'distributorId')) };

    // 1. Tìm role DRIVER
    const driverRole = await this.prismaService.role.findUnique({
      where: { code: 'DRIVER' },
    });

    // 2. Tìm danh sách nhân viên: ưu tiên role DRIVER, nếu chưa có thì lấy tất cả user của NPP
    let drivers = await this.prismaService.user.findMany({
      where: {
        ...distFilter,
        status: true,
        ...(driverRole ? { roleId: driverRole.id } : {}),
      },
      select: {
        id: true,
        fullName: true,
        phone: true,
        username: true,
      },
      orderBy: { fullName: 'asc' },
    });

    if (!drivers || drivers.length === 0) {
      drivers = await this.prismaService.user.findMany({
        where: {
          ...distFilter,
          status: true,
        },
        select: {
          id: true,
          fullName: true,
          phone: true,
          username: true,
        },
        orderBy: { fullName: 'asc' },
      });
    }

    // 3. Lấy tất cả các chuyến xe chưa đóng hoặc đang chạy của NPP
    const activeTrips = await this.prismaService.deliveryTrip.findMany({
      where: {
        ...distFilter,
        status: {
          in: ['WAITING_CONFIRM', 'WAITING_SHIP', 'SHIPPING'] as any,
        },
        driverId: { not: null },
      },
      include: {
        salesOrders: {
          include: {
            items: {
              include: {
                product: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // 4. Lấy chuyến xe gần nhất của mỗi tài xế để biết phương tiện thường dùng
    const latestTrips = await this.prismaService.deliveryTrip.findMany({
      where: {
        ...distFilter,
        driverId: { in: drivers.map((d) => d.id) },
        licensePlate: { not: null },
      },
      orderBy: { createdAt: 'desc' },
    });

    const defaultVehicleMap = new Map<string, { licensePlate: string; maxWeightKg: number }>();
    latestTrips.forEach((t) => {
      if (t.driverId && !defaultVehicleMap.has(t.driverId.toString())) {
        defaultVehicleMap.set(t.driverId.toString(), {
          licensePlate: t.licensePlate || '',
          maxWeightKg: Number(t.maxWeightKg) || 1500,
        });
      }
    });

    // 5. Tính toán trạng thái cho từng tài xế
    const driverResults = drivers.map((driver) => {
      const driverIdStr = driver.id.toString();

      const driverActiveTrips = activeTrips.filter(
        (t) => t.driverId && t.driverId.toString() === driverIdStr,
      );

      const shippingTrip = driverActiveTrips.find((t) => t.status === 'SHIPPING');
      const waitingTrip = driverActiveTrips.find(
        (t) => t.status === 'WAITING_SHIP' || t.status === 'WAITING_CONFIRM',
      );

      let availabilityStatus: 'AVAILABLE' | 'WAITING_SHIP' | 'SHIPPING' = 'AVAILABLE';
      let activeTripInfo: any = null;

      if (shippingTrip) {
        availabilityStatus = 'SHIPPING'; // Đang giao trên đường
        let totalWeight = 0;
        (shippingTrip.salesOrders || []).forEach((order: any) => {
          totalWeight += calculateOrderWeight(order);
        });
        activeTripInfo = {
          id: shippingTrip.id.toString(),
          tripCode: shippingTrip.tripCode,
          status: shippingTrip.status,
          licensePlate: shippingTrip.licensePlate || '',
          currentWeightKg: Math.round(totalWeight * 10) / 10,
          maxWeightKg: Number(shippingTrip.maxWeightKg) || 1500,
          orderCount: shippingTrip.salesOrders?.length || 0,
          expectedDeliveryDate: shippingTrip.expectedDeliveryDate
            ? shippingTrip.expectedDeliveryDate.toISOString().slice(0, 10)
            : null,
        };
      } else if (waitingTrip) {
        availabilityStatus = 'WAITING_SHIP'; // Đã gán xe, chờ xuất bến
        let totalWeight = 0;
        (waitingTrip.salesOrders || []).forEach((order: any) => {
          totalWeight += calculateOrderWeight(order);
        });
        activeTripInfo = {
          id: waitingTrip.id.toString(),
          tripCode: waitingTrip.tripCode,
          status: waitingTrip.status,
          licensePlate: waitingTrip.licensePlate || '',
          currentWeightKg: Math.round(totalWeight * 10) / 10,
          maxWeightKg: Number(waitingTrip.maxWeightKg) || 1500,
          orderCount: waitingTrip.salesOrders?.length || 0,
          expectedDeliveryDate: waitingTrip.expectedDeliveryDate
            ? waitingTrip.expectedDeliveryDate.toISOString().slice(0, 10)
            : null,
        };
      }

      const vehicle = defaultVehicleMap.get(driverIdStr) || {
        licensePlate: '',
        maxWeightKg: 1500,
      };

      return {
        id: driverIdStr,
        fullName: driver.fullName,
        username: driver.username,
        phone: driver.phone || '',
        availabilityStatus, // 'AVAILABLE' | 'WAITING_SHIP' | 'SHIPPING'
        isAvailable: availabilityStatus === 'AVAILABLE',
        activeTrip: activeTripInfo,
        defaultVehicle: {
          licensePlate: activeTripInfo?.licensePlate || vehicle.licensePlate,
          maxWeightKg: activeTripInfo?.maxWeightKg || vehicle.maxWeightKg,
        },
      };
    });

    const statusOrder: Record<string, number> = {
      AVAILABLE: 1,
      WAITING_SHIP: 2,
      SHIPPING: 3,
    };

    driverResults.sort((a, b) => {
      const orderA = statusOrder[a.availabilityStatus] || 99;
      const orderB = statusOrder[b.availabilityStatus] || 99;
      if (orderA !== orderB) return orderA - orderB;
      return a.fullName.localeCompare(b.fullName, 'vi');
    });

    return driverResults;
  }

  /**
   * 3. Lấy danh sách các đơn hàng ALLOCATED sẵn sàng xếp lên xe
   */
  async getDispatchableOrders(distributorId: string | number | bigint = 1, warehouseId: string | number | bigint = null) {
    const orders = await this.deliveryTripRepo.findAllocatedOrdersForDispatch(distributorId, warehouseId);

    return orders.map((order: any) => {
      const orderWeight = calculateOrderWeight(order);
      const totalPackages = (order.items || []).reduce((acc: number, it: any) => acc + formatNumber(it.quantity), 0);

      const lotSummarySet = new Set();
      (order.items || []).forEach((it: any) => {
        (it.allocations || []).forEach((alloc: any) => {
          if (alloc.stockLot?.lotNumber) {
            lotSummarySet.add(alloc.stockLot.lotNumber);
          }
        });
      });

      const lat =
        order.shippingLatitude != null
          ? Number(order.shippingLatitude)
          : order.retailer?.latitude != null
          ? Number(order.retailer.latitude)
          : null;
      const lng =
        order.shippingLongitude != null
          ? Number(order.shippingLongitude)
          : order.retailer?.longitude != null
          ? Number(order.retailer.longitude)
          : null;

      return {
        id: order.id.toString(),
        orderCode: order.orderCode,
        distributorId: order.distributorId.toString(),
        status: order.status,
        warehouseId: order.warehouseId.toString(),
        warehouseName: order.warehouse?.name || '',
        lat,
        lng,
        hasCoords: lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng),
        retailer: {
          id: order.retailer?.id ? order.retailer.id.toString() : '',
          code: order.retailer?.code || '',
          name: order.retailer?.name || 'Khách lẻ',
          address: order.shippingAddress || order.retailer?.address || '',
          phone: order.retailer?.phone || '',
        },
        totalPackages,
        orderWeightKg: Math.round(orderWeight * 10) / 10,
        lotNumbers: Array.from(lotSummarySet),
        createdAt: order.createdAt,
      };
    });
  }

  /**
   * 4. Tạo chuyến xe OUTBOUND mới
   */
  async createDeliveryTrip({
    distributorId = 1,
    warehouseId,
    driverId,
    licensePlate,
    maxWeightKg = 1500,
    expectedDeliveryDate,
    notes,
  }: CreateDeliveryTripParams) {
    if (!warehouseId) {
      throw new BadRequestException('Vui lòng chọn kho xuất hàng');
    }

    if (
      maxWeightKg !== undefined &&
      maxWeightKg !== null &&
      String(maxWeightKg).trim() !== '' &&
      (!Number.isFinite(Number(maxWeightKg)) || Number(maxWeightKg) <= 0)
    ) {
      throw new BadRequestException('Trọng tải xe phải lớn hơn 0');
    }

    const tripCode = generateTripCode();
    const maxWeight = maxWeightKg !== undefined && maxWeightKg !== null && String(maxWeightKg).trim() !== '' ? Number(maxWeightKg) : 1500;

    const newTrip = await this.deliveryTripRepo.createDeliveryTripRecord({
      tripCode,
      tripType: 'OUTBOUND',
      distributorId: BigInt(parsePositiveBigIntParam(distributorId, 'distributorId')),
      warehouseId: BigInt(parsePositiveBigIntParam(warehouseId, 'warehouseId')),
      driverId: driverId ? BigInt(parsePositiveBigIntParam(driverId, 'driverId')) : null,
      licensePlate: licensePlate ? licensePlate.trim().toUpperCase() : null,
      maxWeightKg: maxWeight,
      currentWeightKg: 0,
      expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate) : getDefaultDPlus1Date(),
      status: 'WAITING_CONFIRM',
      notes: notes ? notes.trim() : null,
    });

    return {
      id: newTrip.id.toString(),
      tripCode: newTrip.tripCode,
      message: `Đã khởi tạo chuyến xe ${newTrip.tripCode} thành công`,
    };
  }

  /**
   * 5. Đưa các đơn hàng lên chuyến xe
   */
  async dispatchOrdersToTrip({ tripId, distributorId = 1, orderIds = [], changedById = null }: DispatchOrdersParams) {
    if (!orderIds || orderIds.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất 1 đơn hàng để xếp lên xe');
    }

    const allDist = isAllDistributor(distributorId);
    const parsedTripId = BigInt(parsePositiveBigIntParam(tripId, 'tripId'));
    const parsedOrderIds = orderIds.map((id) => BigInt(parsePositiveBigIntParam(id, 'orderId')));
    const distFilter = allDist
      ? {}
      : { distributorId: BigInt(parsePositiveBigIntParam(distributorId, 'distributorId')) };

    return this.prismaService.$transaction(async (tx: any) => {
      const trip = await tx.deliveryTrip.findFirst({
        where: {
          id: parsedTripId,
          ...distFilter,
        },
        include: {
          driver: true,
          salesOrders: {
            include: {
              items: {
                include: { product: true },
              },
            },
          },
        },
      });

      if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe vận chuyển');
      if (trip.status === 'SHIPPING') {
        throw new BadRequestException('Chuyến xe đang trên đường giao hàng (SHIPPING), không thể xếp thêm đơn');
      }
      if (trip.status === 'COMPLETED' || trip.status === 'CLOSED' || trip.status === 'CANCELLED') {
        throw new BadRequestException(`Chuyến xe đã ở trạng thái ${trip.status}, không thể xếp thêm đơn hàng`);
      }

      let existingWeight = 0;
      (trip.salesOrders || []).forEach((o: any) => {
        existingWeight += calculateOrderWeight(o);
      });

      const ordersToDispatch = await tx.salesOrder.findMany({
        where: {
          id: { in: parsedOrderIds },
          distributorId: trip.distributorId,
        },
        include: {
          retailer: true,
          items: {
            include: {
              product: true,
              allocations: {
                include: { stockLot: true },
              },
            },
          },
        },
      });

      if (ordersToDispatch.length !== parsedOrderIds.length) {
        throw new BadRequestException('Một số đơn hàng được chọn không hợp lệ hoặc không thuộc NPP này');
      }

      let addedWeight = 0;
      for (const order of ordersToDispatch) {
        if (order.warehouseId.toString() !== trip.warehouseId.toString()) {
          throw new BadRequestException(`Đơn hàng ${order.orderCode} thuộc kho khác với kho của chuyến xe`);
        }
        if (order.status !== 'ALLOCATED') {
          throw new BadRequestException(
            `Đơn hàng ${order.orderCode} không ở trạng thái "Chờ giao" (ALLOCATED). Trạng thái: ${order.status}`,
          );
        }
        if (order.deliveryTripId && order.deliveryTripId.toString() !== trip.id.toString()) {
          throw new BadRequestException(`Đơn hàng ${order.orderCode} đã được gán vào chuyến xe khác`);
        }

        addedWeight += calculateOrderWeight(order);
      }

      const totalWeightAfterAdd = existingWeight + addedWeight;
      const maxCapacity = formatNumber(trip.maxWeightKg) || 1500;

      if (totalWeightAfterAdd > maxCapacity * 1.1) {
        throw new BadRequestException(
          `Xếp đơn không thành công: Tổng trọng lượng (${Math.round(totalWeightAfterAdd)} kg) vượt quá tải trọng xe cho phép (${maxCapacity} kg). Vui lòng chọn xe tải trọng lớn hơn hoặc giảm bớt đơn hàng.`,
        );
      }

      for (const order of ordersToDispatch) {
        await tx.salesOrder.update({
          where: { id: order.id },
          data: {
            deliveryTripId: trip.id,
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            salesOrderId: order.id,
            fromStatus: 'ALLOCATED',
            toStatus: 'ALLOCATED',
            changedById: changedById ? BigInt(changedById) : null,
            notes: `Đã xếp lên xe tải [${trip.licensePlate || trip.tripCode}] - Trọng lượng đơn: ${Math.round(calculateOrderWeight(order))} kg.`,
          },
        });
      }

      await tx.deliveryTrip.update({
        where: { id: trip.id },
        data: {
          currentWeightKg: totalWeightAfterAdd,
        },
      });

      return {
        success: true,
        message: `Đã xếp ${ordersToDispatch.length} đơn hàng lên chuyến xe ${trip.tripCode}. Tổng tải trọng hiện tại: ${Math.round(totalWeightAfterAdd)} / ${maxCapacity} kg.`,
        currentWeightKg: Math.round(totalWeightAfterAdd),
        maxWeightKg: maxCapacity,
      };
    });
  }

  /**
   * 6. Gỡ đơn hàng khỏi chuyến xe
   */
  async removeOrderFromTrip({
    tripId,
    orderId,
    distributorId = 1,
    changedById = null,
    reason = 'Điều chuyển sang chuyến xe khác',
  }: RemoveOrderParams) {
    const allDist = isAllDistributor(distributorId);
    const parsedTripId = BigInt(parsePositiveBigIntParam(tripId, 'tripId'));
    const parsedOrderId = BigInt(parsePositiveBigIntParam(orderId, 'orderId'));
    const distFilter = allDist
      ? {}
      : { distributorId: BigInt(parsePositiveBigIntParam(distributorId, 'distributorId')) };

    return this.prismaService.$transaction(async (tx: any) => {
      const trip = await tx.deliveryTrip.findFirst({
        where: {
          id: parsedTripId,
          ...distFilter,
        },
      });

      if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe vận chuyển');
      if (trip.status === 'SHIPPING') {
        throw new BadRequestException('Chuyến xe đang trên đường giao hàng (SHIPPING), không thể gỡ đơn hàng ra khỏi xe!');
      }
      if (trip.status === 'COMPLETED' || trip.status === 'CLOSED') {
        throw new BadRequestException('Chuyến xe đã hoàn tất/đóng, không thể gỡ đơn hàng!');
      }

      const order = await tx.salesOrder.findFirst({
        where: {
          id: parsedOrderId,
          distributorId: trip.distributorId,
          deliveryTripId: parsedTripId,
        },
        include: {
          deliveryTrip: true,
          items: { include: { product: true } },
        },
      });

      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng trong chuyến xe này');
      if (order.status === 'DELIVERED' || order.status === 'COMPLETED' || order.status === 'DELIVERY_FAILED' || order.status === 'PAID' || order.status === 'CANCELLED') {
        throw new BadRequestException(`Đơn hàng đã hoàn tất (${order.status}), không thể gỡ khỏi chuyến xe`);
      }

      const orderWeight = calculateOrderWeight(order);

      await tx.salesOrder.update({
        where: { id: order.id },
        data: {
          deliveryTripId: null,
          status: 'ALLOCATED',
        },
      });

      const newWeight = Math.max(0, formatNumber(trip.currentWeightKg) - orderWeight);
      await tx.deliveryTrip.update({
        where: { id: trip.id },
        data: { currentWeightKg: newWeight },
      });

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: order.status,
          toStatus: 'ALLOCATED',
          changedById: changedById ? BigInt(changedById) : null,
          reason,
          notes: `Gỡ khỏi chuyến xe [${trip.tripCode}], giảm tải ${Math.round(orderWeight)} kg.`,
        },
      });

      return {
        success: true,
        message: `Đã gỡ đơn hàng ${order.orderCode} khỏi chuyến xe`,
        newWeightKg: Math.round(newWeight),
      };
    });
  }

  /**
   * Helper: Trừ tồn kho vật lý và ghi nhật ký xuất kho (TXN-OUT) cho một dòng hàng đã giao
   * Có fallback tìm/tạo lô tại kho đơn hàng nếu đơn mẫu chưa có bản ghi phân bổ lô (allocations).
   */
  private async deductStockAndRecordTxn(
    tx: any,
    {
      order,
      item,
      deliveredQty,
      changedById = null,
    }: { order: any; item: any; deliveredQty: number; changedById?: any },
  ) {
    const allocations = item.allocations || [];

    if (allocations.length > 0) {
      let remainingToDeduct = deliveredQty;
      for (const alloc of allocations) {
        const allocQty = formatNumber(alloc.quantity);
        const allocDelivered = Math.min(remainingToDeduct, allocQty);
        remainingToDeduct = Math.max(0, remainingToDeduct - allocDelivered);

        const balanceUpdate: any = {
          quantityReserved: { decrement: allocQty },
        };
        if (allocDelivered > 0) {
          balanceUpdate.quantityOnHand = { decrement: allocDelivered };
        }

        await tx.stockBalance.update({
          where: { lotId: alloc.lotId },
          data: balanceUpdate,
        });

        if (allocDelivered > 0) {
          await tx.inventoryTransaction.create({
            data: {
              transactionCode: `TXN-OUT-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
              direction: 'OUT',
              lotId: alloc.lotId,
              warehouseId: order.warehouseId,
              quantity: allocDelivered,
              unitPrice: item.unitPrice,
              referenceType: 'SALES_ORDER',
              referenceId: order.id,
              createdById: changedById ? BigInt(changedById) : null,
            },
          });
        }
      }
      return;
    }

    if (deliveredQty <= 0) return;

    // Fallback khi đơn không có allocations: tìm lô theo kho của đơn (ưu tiên GOOD, FEFO)
    let fallbackLot = await tx.stockLot.findFirst({
      where: {
        productId: item.productId,
        warehouseId: order.warehouseId,
      },
      include: { stockBalance: true },
      orderBy: [{ status: 'asc' }, { expiryDate: 'asc' }],
    });

    if (!fallbackLot) {
      fallbackLot = await tx.stockLot.create({
        data: {
          productId: item.productId,
          warehouseId: order.warehouseId,
          lotNumber: `LOT-OUT-${new Date().getFullYear()}`,
          status: 'GOOD',
          locationCode: 'DEFAULT',
          locationName: 'Kho xuất bán',
        },
      });
    }

    const existingBalance = await tx.stockBalance.findUnique({
      where: { lotId: fallbackLot.id },
    });

    if (existingBalance) {
      const currentOnHand = formatNumber(existingBalance.quantityOnHand);
      const nextOnHand = Math.max(0, currentOnHand - deliveredQty);
      await tx.stockBalance.update({
        where: { lotId: fallbackLot.id },
        data: { quantityOnHand: nextOnHand },
      });
    } else {
      await tx.stockBalance.create({
        data: {
          lotId: fallbackLot.id,
          quantityOnHand: 0,
          quantityReserved: 0,
        },
      });
    }

    await tx.inventoryTransaction.create({
      data: {
        transactionCode: `TXN-OUT-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
        direction: 'OUT',
        lotId: fallbackLot.id,
        warehouseId: order.warehouseId,
        quantity: deliveredQty,
        unitPrice: item.unitPrice,
        referenceType: 'SALES_ORDER',
        referenceId: order.id,
        createdById: changedById ? BigInt(changedById) : null,
      },
    });
  }

  /**
   * 7. Cập nhật trạng thái chuyến xe
   */
  async updateTripStatus({ tripId, distributorId = 1, toStatus, changedById = null, notes: _notes = '' }: UpdateTripStatusParams) {
    const allDist = isAllDistributor(distributorId);
    const parsedTripId = BigInt(parsePositiveBigIntParam(tripId, 'tripId'));
    const distFilter = allDist
      ? {}
      : { distributorId: BigInt(parsePositiveBigIntParam(distributorId, 'distributorId')) };

    const result = await this.prismaService.$transaction(async (tx: any) => {
      const trip = await tx.deliveryTrip.findFirst({
        where: {
          id: parsedTripId,
          ...distFilter,
        },
        include: {
          salesOrders: {
            include: {
              items: {
                include: { allocations: true },
              },
            },
          },
        },
      });

      if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe vận chuyển');

      const updateData: any = { status: toStatus };

      if (toStatus === 'WAITING_SHIP') {
        if (trip.salesOrders.length === 0) {
          throw new BadRequestException('Chuyến xe chưa có đơn hàng nào, vui lòng xếp đơn trước khi xác nhận xe');
        }
        if (!trip.expectedDeliveryDate) {
          updateData.expectedDeliveryDate = getDefaultDPlus1Date(new Date());
        }
      }

      if (toStatus === 'SHIPPING') {
        if (trip.salesOrders.length === 0) {
          throw new BadRequestException('Chuyến xe chưa có đơn hàng nào, không thể xuất bến');
        }
        updateData.departureTime = new Date();
        if (!trip.expectedDeliveryDate) {
          updateData.expectedDeliveryDate = getDefaultDPlus1Date(updateData.departureTime);
        }

        for (const order of trip.salesOrders) {
          if (order.status === 'ALLOCATED') {
            await tx.salesOrder.update({
              where: { id: order.id },
              data: { status: 'SHIPPED' },
            });

            await tx.orderStatusHistory.create({
              data: {
                salesOrderId: order.id,
                fromStatus: 'ALLOCATED',
                toStatus: 'SHIPPED',
                changedById: changedById ? BigInt(changedById) : null,
                notes: `Chuyến xe [${trip.tripCode}] đã xuất bến. Đang vận chuyển đến điểm giao.`,
              },
            });
          }
        }
      }

      if (toStatus === 'COMPLETED') {
        updateData.completedTime = new Date();

        const pendingShippedOrders = trip.salesOrders.filter((o: any) => o.status === 'SHIPPED');
        for (const order of pendingShippedOrders) {
          for (const item of order.items || []) {
            const itemQty = formatNumber(item.quantity);
            await tx.salesOrderItem.update({
              where: { id: item.id },
              data: {
                deliveredQuantity: itemQty,
                failedQuantity: 0,
              },
            });

            await this.deductStockAndRecordTxn(tx, {
              order,
              item,
              deliveredQty: itemQty,
              changedById,
            });
          }

          await tx.salesOrder.update({
            where: { id: order.id },
            data: { status: 'DELIVERED', deliveryNotes: 'Xác nhận hoàn tất theo chuyến xe' },
          });

          await tx.orderStatusHistory.create({
            data: {
              salesOrderId: order.id,
              fromStatus: 'SHIPPED',
              toStatus: 'DELIVERED',
              changedById: changedById ? BigInt(changedById) : null,
              notes: `Chuyến xe [${trip.tripCode}] hoàn tất. Đơn hàng tự động xác nhận đã giao đủ.`,
            },
          });
        }
      }

      if (toStatus === 'CANCELLED') {
        if (trip.status === 'SHIPPING') {
          throw new BadRequestException('Xe đang trên đường giao hàng (SHIPPING), không thể hủy chuyến trực tiếp');
        }
        for (const order of trip.salesOrders) {
          await tx.salesOrder.update({
            where: { id: order.id },
            data: { deliveryTripId: null, status: 'ALLOCATED' },
          });

          await tx.orderStatusHistory.create({
            data: {
              salesOrderId: order.id,
              fromStatus: order.status,
              toStatus: 'ALLOCATED',
              changedById: changedById ? BigInt(changedById) : null,
              reason: 'Hủy chuyến xe',
              notes: `Chuyến xe [${trip.tripCode}] bị hủy. Hoàn đơn về hàng đợi bốc xếp.`,
            },
          });
        }
        updateData.currentWeightKg = 0;
      }

      const updated = await tx.deliveryTrip.update({
        where: { id: trip.id },
        data: updateData,
      });

      return {
        success: true,
        message: `Đã chuyển trạng thái chuyến xe sang ${toStatus}`,
        tripStatus: updated.status,
        tripCode: trip.tripCode,
        tripDistributorId: trip.distributorId.toString(),
      };
    });

    if (this.notificationService) {
      const notifyDistId = result.tripDistributorId;
      if (toStatus === 'WAITING_SHIP') {
        await this.notificationService.notifyRoleUsers(notifyDistId, ['WAREHOUSE_KEEPER'], {
          type: NotificationType.STOCK_EXPORT_REQUESTED,
          title: 'Yêu cầu xuất kho mới',
          body: `Chuyến xe ${result.tripCode} đã sẵn sàng, vui lòng chuẩn bị hàng và xác nhận xuất kho.`,
          senderId: changedById,
          referenceId: tripId,
          refType: 'DELIVERY_TRIP',
          navigateTo: `/warehouse/delivery/${tripId}`,
        });
      } else if (toStatus === 'SHIPPING' || toStatus === 'COMPLETED') {
        await this.notificationService.notifyRoleUsers(notifyDistId, ['ADMIN'], {
          type: NotificationType.STOCK_EXPORT_COMPLETED,
          title: toStatus === 'SHIPPING' ? 'Kho đã xuất hàng lên xe' : 'Chuyến xe đã hoàn tất xuất/giao',
          body: `Chuyến xe ${result.tripCode} đã chuyển sang trạng thái ${toStatus}.`,
          senderId: changedById,
          referenceId: tripId,
          refType: 'DELIVERY_TRIP',
          navigateTo: `/logistics/delivery-trips/${tripId}`,
        });
      }
    }

    return {
      success: result.success,
      message: result.message,
      tripStatus: result.tripStatus,
      tripCode: result.tripCode,
    };
  }

  /**
   * 8. Lập Bảng kê bốc hàng & Số Lô
   */
  async getTripCargoManifest(tripId: string | number | bigint, distributorId: string | number | bigint = 1) {
    const trip = await this.deliveryTripRepo.findDeliveryTripById(tripId, distributorId);
    if (!trip) {
      throw new NotFoundException('Không tìm thấy chuyến xe vận chuyển');
    }

    const lotMap = new Map();
    const retailerStops: any[] = [];

    const sortedManifestOrders = [...(trip.salesOrders || [])].sort((a: any, b: any) => {
      const seqA = a.deliveryStopSequence != null ? Number(a.deliveryStopSequence) : Number.MAX_SAFE_INTEGER;
      const seqB = b.deliveryStopSequence != null ? Number(b.deliveryStopSequence) : Number.MAX_SAFE_INTEGER;
      if (seqA !== seqB) return seqA - seqB;
      return Number(a.id) - Number(b.id);
    });

    sortedManifestOrders.forEach((order: any, index: number) => {
      const itemsFormatted = (order.items || []).map((it: any) => ({
        id: it.id.toString(),
        productId: it.productId.toString(),
        productName: it.product?.name || 'Sản phẩm',
        productSku: it.product?.sku || '',
        unit: it.product?.unit || 'THÙNG',
        quantity: formatNumber(it.quantity),
        deliveredQuantity: it.deliveredQuantity !== null ? formatNumber(it.deliveredQuantity) : null,
        failedQuantity: it.failedQuantity !== null ? formatNumber(it.failedQuantity) : 0,
        unitPrice: formatNumber(it.unitPrice),
      }));

      const stopLat =
        order.shippingLatitude != null
          ? Number(order.shippingLatitude)
          : order.retailer?.latitude != null
          ? Number(order.retailer.latitude)
          : null;
      const stopLng =
        order.shippingLongitude != null
          ? Number(order.shippingLongitude)
          : order.retailer?.longitude != null
          ? Number(order.retailer.longitude)
          : null;

      retailerStops.push({
        stopNumber: order.deliveryStopSequence ?? index + 1,
        deliveryStopSequence: order.deliveryStopSequence ?? null,
        distanceFromPrevKm:
          order.distanceFromPrevKm != null ? formatNumber(order.distanceFromPrevKm) : null,
        estimatedArrivalAt: order.estimatedArrivalAt ? order.estimatedArrivalAt.toISOString() : null,
        orderId: order.id.toString(),
        orderCode: order.orderCode,
        status: order.status,
        deliveryNotes: order.deliveryNotes || '',
        retailerName: order.retailer?.name || 'Khách lẻ',
        retailerCode: order.retailer?.code || '',
        address: order.shippingAddress || order.retailer?.address || '',
        phone: order.retailer?.phone || '',
        // Tọa độ bản đồ
        lat: stopLat,
        lng: stopLng,
        totalAmount: order.totalAmount ? Number(order.totalAmount) : null,
        itemsCount: itemsFormatted.length,
        orderWeightKg: calculateOrderWeight(order),
        items: itemsFormatted,
      });

      (order.items || []).forEach((item: any) => {
        const p = item.product;
        (item.allocations || []).forEach((alloc: any) => {
          const lot = alloc.stockLot;
          const key = `${p.id}_${lot ? lot.lotNumber : 'DEFAULT'}`;

          if (!lotMap.has(key)) {
            lotMap.set(key, {
              productId: p.id.toString(),
              productSku: p.sku,
              productName: p.name,
              unit: p.unit || 'THÙNG',
              lotNumber: lot?.lotNumber || 'Lô mặc định',
              expiryDate: lot?.expiryDate ? lot.expiryDate.toISOString().slice(0, 10) : 'N/A',
              locationCode: lot?.locationCode || 'KHO-A',
              locationName: lot?.locationName || 'Dãy kệ 01',
              totalQuantity: 0,
              unitWeightKg: formatNumber(p.weightKg) || DEFAULT_PRODUCT_WEIGHT,
            });
          }

          const entry = lotMap.get(key);
          entry.totalQuantity += formatNumber(alloc.quantity);
        });
      });
    });

    const manifestItems = Array.from(lotMap.values()).map((item: any) => ({
      ...item,
      totalWeightKg: Math.round(item.totalQuantity * item.unitWeightKg * 10) / 10,
    }));

    const totalTripWeight = manifestItems.reduce((acc: number, it: any) => acc + it.totalWeightKg, 0);
    const totalPackages = manifestItems.reduce((acc: number, it: any) => acc + it.totalQuantity, 0);

    return {
      tripId: trip.id.toString(),
      tripCode: trip.tripCode,
      licensePlate: trip.licensePlate || '',
      driverName: trip.driver?.fullName || 'Chưa gán',
      driverPhone: trip.driver?.phone || '',
      warehouseName: trip.warehouse?.name || '',
      warehouseCoords: trip.warehouse?.latitude && trip.warehouse?.longitude ? {
        lat: Number(trip.warehouse.latitude),
        lng: Number(trip.warehouse.longitude),
      } : null,
      departureTime: trip.departureTime ? trip.departureTime.toISOString() : null,
      totalTripWeightKg: Math.round(totalTripWeight * 10) / 10,
      maxWeightKg: formatNumber(trip.maxWeightKg),
      totalPackages,
      plannedDistanceKm: trip.plannedDistanceKm != null ? formatNumber(trip.plannedDistanceKm) : null,
      plannedDurationMin: trip.plannedDurationMin ?? null,
      routeOptimizedAt: trip.routeOptimizedAt ? trip.routeOptimizedAt.toISOString() : null,
      optimizationEngine: trip.optimizationEngine || null,
      retailerStops,
      cargoByLot: manifestItems,
    };
  }

  /**
   * 9. Xác nhận kết quả giao hàng tại từng điểm
   */
  async confirmStopDelivery({
    tripId,
    orderId,
    distributorId = 1,
    deliveryResult,
    itemsDelivery = [],
    notes = '',
    changedById = null,
  }: ConfirmStopDeliveryParams) {
    if (!tripId || !orderId) {
      throw new BadRequestException('tripId và orderId là bắt buộc');
    }

    if (!['DELIVERED_FULL', 'DELIVERED_PARTIAL', 'DELIVERY_FAILED'].includes(deliveryResult)) {
      throw new BadRequestException(
        'Kết quả giao hàng không hợp lệ (phải là DELIVERED_FULL, DELIVERED_PARTIAL hoặc DELIVERY_FAILED)',
      );
    }

    const isAllDist = isAllDistributor(distributorId);
    const parsedTripId = BigInt(parsePositiveBigIntParam(tripId, 'tripId'));
    const parsedOrderId = BigInt(parsePositiveBigIntParam(orderId, 'orderId'));
    const distFilter = isAllDist
      ? {}
      : { distributorId: BigInt(parsePositiveBigIntParam(distributorId, 'distributorId')) };

    return this.prismaService.$transaction(async (tx: any) => {
      const trip = await tx.deliveryTrip.findFirst({
        where: {
          id: parsedTripId,
          ...distFilter,
        },
        include: {
          salesOrders: {
            select: { id: true, status: true },
          },
        },
      });

      if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe vận chuyển');
      if (trip.status !== 'SHIPPING') {
        throw new BadRequestException(
          `Chuyến xe đang ở trạng thái [${trip.status}], chỉ có thể xác nhận giao hàng khi xe đang ở trạng thái "Đang giao hàng" (SHIPPING)`,
        );
      }

      const order = await tx.salesOrder.findFirst({
        where: {
          id: parsedOrderId,
          distributorId: trip.distributorId,
          deliveryTripId: trip.id,
        },
        include: {
          retailer: true,
          invoice: true,
          items: {
            include: {
              product: true,
              allocations: {
                include: { stockLot: true },
              },
            },
          },
        },
      });

      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng trên chuyến xe này');
      if (order.status !== 'SHIPPED') {
        throw new BadRequestException(
          `Đơn hàng hiện ở trạng thái [${order.status}], không thể xác nhận giao. Chỉ đơn hàng đang "SHIPPED" mới được xác nhận.`,
        );
      }

      if (deliveryResult === 'DELIVERED_FULL') {
        for (const item of order.items) {
          const itemQty = formatNumber(item.quantity);

          await tx.salesOrderItem.update({
            where: { id: item.id },
            data: {
              deliveredQuantity: itemQty,
              failedQuantity: 0,
            },
          });

          await this.deductStockAndRecordTxn(tx, {
            order,
            item,
            deliveredQty: itemQty,
            changedById,
          });
        }

        await tx.salesOrder.update({
          where: { id: order.id },
          data: {
            status: 'DELIVERED',
            deliveryNotes: notes || 'Giao hàng thành công đủ 100%',
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            salesOrderId: order.id,
            fromStatus: 'SHIPPED',
            toStatus: 'DELIVERED',
            changedById: changedById ? BigInt(changedById) : null,
            notes: notes ? `Giao đủ 100%: ${notes}` : 'Đại lý đã nhận đủ hàng 100% thành công.',
          },
        });
      } else if (deliveryResult === 'DELIVERED_PARTIAL') {
        let totalDeliveredItemsCount = 0;
        let totalFailedItemsCount = 0;
        const promoAdjustmentNotes: string[] = [];

        const paidItems = (order.items || []).filter((it: any) => !it.isPromotion);
        const giftItems = (order.items || []).filter((it: any) => Boolean(it.isPromotion));

        const paidQtyResults = paidItems.map((item: any) => {
          const orderedQty = formatNumber(item.quantity);
          const inputItem = (itemsDelivery || []).find((it: any) => it.itemId.toString() === item.id.toString());
          let deliveredQty = inputItem !== undefined ? Math.max(0, formatNumber(inputItem.deliveredQty)) : orderedQty;
          if (deliveredQty > orderedQty) deliveredQty = orderedQty;
          const failedQty = Math.max(0, Math.round((orderedQty - deliveredQty) * 100) / 100);
          return { item, orderedQty, deliveredQty, failedQty };
        });

        const hadOriginalPromo = (order.items || []).some(
          (it: any) => it.isPromotion || it.appliedPromotionId != null || formatNumber(it.discountAmount) > 0,
        );

        const promoEngine = this.promotionService || new PromotionService(this.prismaService as any);
        let reevaluatedPromo: any = { itemDiscounts: [], freeItems: [], invoiceDiscount: null };
        const newDiscountByItemId = new Map<string, { discountAmount: number; appliedPromotionId: bigint | null }>();

        if (hadOriginalPromo) {
          const deliveredPaidForPromo = paidQtyResults.filter((r: any) => r.deliveredQty > 0);
          if (deliveredPaidForPromo.length > 0) {
            try {
              reevaluatedPromo = await promoEngine.evaluateOrderPromotions(order.distributorId, {
                items: deliveredPaidForPromo.map((r: any) => ({
                  productId: r.item.productId.toString(),
                  quantity: r.deliveredQty,
                  unitPrice: formatNumber(r.item.unitPrice),
                })),
                orderDate: order.createdAt,
              });

              const allocated = promoEngine.allocateDiscountsToOrderLines(
                reevaluatedPromo,
                deliveredPaidForPromo.map((r: any) => ({
                  key: r.item.id.toString(),
                  productId: r.item.productId.toString(),
                  quantity: r.deliveredQty,
                  unitPrice: formatNumber(r.item.unitPrice),
                })),
              );

              for (const row of allocated) {
                newDiscountByItemId.set(row.key, {
                  discountAmount: row.discountAmount,
                  appliedPromotionId: row.appliedPromotionId ? BigInt(row.appliedPromotionId) : null,
                });
              }
            } catch (promoErr) {
              console.error('Lỗi khi đánh giá lại khuyến mãi lúc giao một phần:', promoErr);
            }
          }

          const oldTotalDiscount = paidItems.reduce((s: number, it: any) => s + formatNumber(it.discountAmount), 0);
          const newTotalDiscount = Array.from(newDiscountByItemId.values()).reduce(
            (s, d) => s + Number(d.discountAmount || 0),
            0,
          );
          if (oldTotalDiscount > 0 && newTotalDiscount < oldTotalDiscount) {
            promoAdjustmentNotes.push(
              newTotalDiscount === 0
                ? `Bỏ chiết khấu KM (${Math.round(oldTotalDiscount).toLocaleString('vi-VN')} đ) do thực giao không còn đủ điều kiện`
                : `Điều chỉnh chiết khấu KM theo SL thực giao (${Math.round(oldTotalDiscount).toLocaleString('vi-VN')} đ → ${Math.round(newTotalDiscount).toLocaleString('vi-VN')} đ)`,
            );
          }
        }

        for (const { item, orderedQty, deliveredQty, failedQty } of paidQtyResults) {
          totalDeliveredItemsCount += deliveredQty;
          totalFailedItemsCount += failedQty;

          const updatePayload: any = {
            deliveredQuantity: deliveredQty,
            failedQuantity: failedQty,
          };

          if (hadOriginalPromo) {
            if (deliveredQty <= 0) {
              updatePayload.discountAmount = 0;
              updatePayload.appliedPromotionId = null;
            } else {
              const recalculated = newDiscountByItemId.get(item.id.toString());
              if (recalculated) {
                updatePayload.discountAmount = recalculated.discountAmount;
                updatePayload.appliedPromotionId = recalculated.appliedPromotionId;
              } else {
                updatePayload.discountAmount = 0;
                updatePayload.appliedPromotionId = null;
              }
            }
          } else if (formatNumber(item.discountAmount) > 0 && orderedQty > 0) {
            updatePayload.discountAmount = Math.round(formatNumber(item.discountAmount) * (deliveredQty / orderedQty));
          }

          await tx.salesOrderItem.update({
            where: { id: item.id },
            data: updatePayload,
          });

          await this.deductStockAndRecordTxn(tx, {
            order,
            item,
            deliveredQty,
            changedById,
          });
        }

        // Xử lý hàng quà tặng khuyến mãi (isPromotion = true): tự thu hồi nếu SL thực giao không còn đạt điều kiện
        const allowedFreeByProduct = new Map<string, number>();
        for (const gift of reevaluatedPromo?.freeItems || []) {
          const pid = String(gift.productId);
          allowedFreeByProduct.set(pid, (allowedFreeByProduct.get(pid) || 0) + Number(gift.quantity || 0));
        }

        for (const giftItem of giftItems) {
          const orderedGiftQty = formatNumber(giftItem.quantity);
          const pid = giftItem.productId.toString();
          const remainingAllowed = allowedFreeByProduct.get(pid) || 0;
          const inputItem = (itemsDelivery || []).find((it: any) => it.itemId.toString() === giftItem.id.toString());
          const requestedGiftQty =
            inputItem !== undefined ? Math.min(orderedGiftQty, Math.max(0, formatNumber(inputItem.deliveredQty))) : orderedGiftQty;

          const finalGiftDelivered = Math.min(requestedGiftQty, remainingAllowed);
          const finalGiftFailed = Math.max(0, Math.round((orderedGiftQty - finalGiftDelivered) * 100) / 100);
          allowedFreeByProduct.set(pid, Math.max(0, remainingAllowed - finalGiftDelivered));

          totalDeliveredItemsCount += finalGiftDelivered;
          totalFailedItemsCount += finalGiftFailed;

          if (finalGiftFailed > 0) {
            promoAdjustmentNotes.push(
              `Thu hồi ${finalGiftFailed} ${giftItem.product?.unit || 'SP'} quà tặng "${giftItem.product?.name || ''}" do không đạt ngưỡng KM`,
            );
          }

          await tx.salesOrderItem.update({
            where: { id: giftItem.id },
            data: {
              deliveredQuantity: finalGiftDelivered,
              failedQuantity: finalGiftFailed,
            },
          });

          await this.deductStockAndRecordTxn(tx, {
            order,
            item: giftItem,
            deliveredQty: finalGiftDelivered,
            changedById,
          });
        }

        const promoNoteSuffix = promoAdjustmentNotes.length > 0 ? ` [${promoAdjustmentNotes.join('; ')}]` : '';
        const noteContent = `Giao một phần (Thực giao: ${totalDeliveredItemsCount} thùng, rớt: ${totalFailedItemsCount} thùng). ${notes ? `Lý do: ${notes}` : ''}${promoNoteSuffix}`;

        await tx.salesOrder.update({
          where: { id: order.id },
          data: {
            status: 'DELIVERED',
            deliveryNotes: noteContent,
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            salesOrderId: order.id,
            fromStatus: 'SHIPPED',
            toStatus: 'DELIVERED',
            changedById: changedById ? BigInt(changedById) : null,
            reason: 'Giao một phần (đơn rớt mặt hàng)',
            notes: `${noteContent}. Số lượng rớt đã được hoàn về tồn khả dụng trong kho.`,
          },
        });
      } else if (deliveryResult === 'DELIVERY_FAILED') {
        for (const item of order.items) {
          const itemQty = formatNumber(item.quantity);

          await tx.salesOrderItem.update({
            where: { id: item.id },
            data: {
              deliveredQuantity: 0,
              failedQuantity: itemQty,
            },
          });

          for (const alloc of item.allocations || []) {
            const allocQty = formatNumber(alloc.quantity);

            await tx.stockBalance.update({
              where: { lotId: alloc.lotId },
              data: {
                quantityReserved: { decrement: allocQty },
              },
            });
          }
        }

        const failureNote = `Giao thất bại: ${notes || 'Đại lý từ chối nhận hoặc không liên lạc được'}`;

        await tx.salesOrder.update({
          where: { id: order.id },
          data: {
            status: 'DELIVERY_FAILED',
            deliveryNotes: failureNote,
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            salesOrderId: order.id,
            fromStatus: 'SHIPPED',
            toStatus: 'DELIVERY_FAILED',
            changedById: changedById ? BigInt(changedById) : null,
            reason: notes || 'Khách không nhận hàng',
            notes: `${failureNote}. Toàn bộ hàng hóa trên xe được mang trả về kho, đã giải phóng tồn kho giữ chỗ.`,
          },
        });
      }

      const allOrdersOnTrip = await tx.salesOrder.findMany({
        where: { deliveryTripId: trip.id },
        select: { id: true, status: true },
      });

      const pendingShippedCount = allOrdersOnTrip.filter((o: any) => o.status === 'SHIPPED').length;
      let tripCompleted = false;

      if (pendingShippedCount === 0) {
        await tx.deliveryTrip.update({
          where: { id: trip.id },
          data: {
            status: 'COMPLETED',
            completedTime: new Date(),
          },
        });
        tripCompleted = true;
      }

      return {
        success: true,
        message: `Đã xác nhận kết quả giao hàng cho đơn ${order.orderCode} (${deliveryResult})`,
        orderStatus: deliveryResult === 'DELIVERY_FAILED' ? 'DELIVERY_FAILED' : 'DELIVERED',
        tripCompleted,
        remainingPendingStops: pendingShippedCount,
      };
    });
  }

  /**
   * 10. Lấy bảng tổng hợp hàng rớt & quyết toán COD
   */
  async getTripReturnSummary(tripId: string | number | bigint, distributorId: string | number | bigint = 1) {
    const trip = await this.deliveryTripRepo.findDeliveryTripById(tripId, distributorId);
    if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe vận chuyển');

    let totalOrderValueOriginal = 0;
    let totalCodExpected = 0;
    let totalDroppedValue = 0;
    let totalReturnedGoodsValue = 0;
    let totalReturnedPackages = 0;

    const returnedItems: any[] = [];
    const skuSummaryMap = new Map();

    (trip.salesOrders || []).forEach((order: any) => {
      const financials = computeOrderDeliveryFinancials(order);
      totalOrderValueOriginal += financials.invoiceTotal;
      totalCodExpected += financials.codAmount;
      totalDroppedValue += financials.droppedValue;

      (order.items || []).forEach((item: any) => {
        const unitPrice = item.isPromotion ? 0 : formatNumber(item.unitPrice);
        const orderedQty = formatNumber(item.quantity);
        const deliveredQty =
          item.deliveredQuantity !== null && item.deliveredQuantity !== undefined
            ? formatNumber(item.deliveredQuantity)
            : order.status === 'DELIVERY_FAILED'
              ? 0
              : orderedQty;
        const failedQty =
          item.failedQuantity !== null && item.failedQuantity !== undefined
            ? formatNumber(item.failedQuantity)
            : Math.max(0, orderedQty - deliveredQty);

        const droppedLineTotal = failedQty * unitPrice;
        totalReturnedGoodsValue += droppedLineTotal;

        if (failedQty > 0 || order.status === 'DELIVERY_FAILED') {
          totalReturnedPackages += failedQty;

          const returnItemObj = {
            itemId: item.id.toString(),
            orderId: order.id.toString(),
            orderCode: order.orderCode,
            retailerName: order.retailer?.name || 'Khách lẻ',
            retailerPhone: order.retailer?.phone || '',
            productId: item.productId.toString(),
            productSku: item.product?.sku || '',
            productName: item.product?.name || 'Sản phẩm',
            unit: item.product?.unit || 'THÙNG',
            isPromotion: Boolean(item.isPromotion),
            orderedQty,
            deliveredQty,
            failedQty,
            unitPrice,
            droppedValue: droppedLineTotal,
            reason: order.deliveryNotes || 'Khách không nhận',
          };

          returnedItems.push(returnItemObj);

          const skuKey = item.productId.toString();
          if (!skuSummaryMap.has(skuKey)) {
            skuSummaryMap.set(skuKey, {
              productId: skuKey,
              productSku: item.product?.sku || '',
              productName: item.product?.name || 'Sản phẩm',
              unit: item.product?.unit || 'THÙNG',
              totalReturnedQty: 0,
              totalReturnedValue: 0,
            });
          }
          const skuEntry = skuSummaryMap.get(skuKey);
          skuEntry.totalReturnedQty += failedQty;
          skuEntry.totalReturnedValue += droppedLineTotal;
        }
      });
    });

    return {
      trip: {
        id: trip.id.toString(),
        tripCode: trip.tripCode,
        distributorId: trip.distributorId.toString(),
        licensePlate: trip.licensePlate || '',
        status: trip.status,
        driverName: trip.driver?.fullName || 'Chưa phân công',
        driverPhone: trip.driver?.phone || '',
        warehouseName: trip.warehouse?.name || '',
        departureTime: trip.departureTime ? trip.departureTime.toISOString() : null,
        completedTime: trip.completedTime ? trip.completedTime.toISOString() : null,
        closedTime: trip.closedTime ? trip.closedTime.toISOString() : null,
        totalCodCollected: formatNumber(trip.totalCodCollected),
        codHandedOver: formatNumber(trip.codHandedOver),
        closeNotes: trip.closeNotes || '',
      },
      returnedItems,
      returnedItemsSummaryBySku: Array.from(skuSummaryMap.values()),
      totalReturnedPackages: Math.round(totalReturnedPackages * 10) / 10,
      totalReturnedValue: Math.round(totalReturnedGoodsValue),
      codSummary: {
        totalOrderValueOriginal: Math.round(totalOrderValueOriginal),
        totalDroppedValue: Math.round(totalDroppedValue),
        totalCodExpected: Math.round(totalCodExpected),
        codHandedOver: formatNumber(trip.codHandedOver) || Math.round(totalCodExpected),
      },
    };
  }

  /**
   * 11. Bàn giao hàng rớt về kho & Quyết toán COD để Đóng chuyến xe
   */
  async closeDeliveryTrip({
    tripId,
    distributorId = 1,
    codHandedOver,
    closeNotes = '',
    closedById = null,
  }: CloseDeliveryTripParams) {
    if (
      codHandedOver !== undefined &&
      codHandedOver !== null &&
      (!Number.isFinite(Number(codHandedOver)) || Number(codHandedOver) < 0)
    ) {
      throw new BadRequestException('Số tiền COD thực nộp không được âm');
    }

    const isAllDist = isAllDistributor(distributorId);
    const parsedTripId = BigInt(parsePositiveBigIntParam(tripId, 'tripId'));
    const distFilter = isAllDist
      ? {}
      : { distributorId: BigInt(parsePositiveBigIntParam(distributorId, 'distributorId')) };

    return this.prismaService.$transaction(async (tx: any) => {
      const trip = await tx.deliveryTrip.findFirst({
        where: {
          id: parsedTripId,
          ...distFilter,
        },
        include: {
          salesOrders: {
            include: {
              invoice: true,
              items: true,
            },
          },
        },
      });

      if (!trip) throw new NotFoundException('Không tìm thấy chuyến xe vận chuyển');
      if (trip.status === 'CLOSED') {
        throw new BadRequestException('Chuyến xe này đã được đóng (CLOSED) trước đó!');
      }
      if (trip.status !== 'COMPLETED') {
        throw new BadRequestException(
          `Chuyến xe hiện ở trạng thái [${trip.status}]. Chỉ chuyến xe đã hoàn tất giao hàng (COMPLETED) mới được làm thủ tục hạ tải & đóng chuyến!`,
        );
      }

      let calculatedCod = 0;
      (trip.salesOrders || []).forEach((order: any) => {
        if (order.status === 'DELIVERED') {
          calculatedCod += computeOrderDeliveryFinancials(order).codAmount;
        }
      });
      calculatedCod = Math.round(calculatedCod);

      const finalHandedOver = codHandedOver !== undefined && codHandedOver !== null ? Number(codHandedOver) : calculatedCod;

      const updatedTrip = await tx.deliveryTrip.update({
        where: { id: trip.id },
        data: {
          status: 'CLOSED',
          closedTime: new Date(),
          closedById: closedById ? BigInt(closedById) : null,
          totalCodCollected: calculatedCod,
          codHandedOver: finalHandedOver,
          closeNotes: closeNotes
            ? closeNotes.trim()
            : 'Đã hoàn tất bàn giao hàng rớt nhập kho và quyết toán tiền COD đóng chuyến.',
        },
      });

      return {
        success: true,
        message: `Đã hoàn tất bàn giao và đóng chuyến xe ${trip.tripCode} (CLOSED)`,
        tripStatus: updatedTrip.status,
        closedTime: updatedTrip.closedTime,
        totalCodCollected: calculatedCod,
        codHandedOver: finalHandedOver,
      };
    });
  }
}

// Standalone functions for backward compatibility with existing callers
export const getDeliveryTripsService = async (params: GetDeliveryTripsParams) => {
  const repo = new DeliveryTripRepository(prisma as any);
  const service = new DeliveryTripService(prisma as any, repo);
  return service.getDeliveryTrips(params);
};

export const getDeliveryTripDetailService = async (tripId: string | number | bigint, distributorId: string | number | bigint = 1) => {
  const repo = new DeliveryTripRepository(prisma as any);
  const service = new DeliveryTripService(prisma as any, repo);
  return service.getDeliveryTripDetail(tripId, distributorId);
};

export const getDispatchableOrdersService = async (distributorId: string | number | bigint = 1, warehouseId: string | number | bigint = null) => {
  const repo = new DeliveryTripRepository(prisma as any);
  const service = new DeliveryTripService(prisma as any, repo);
  return service.getDispatchableOrders(distributorId, warehouseId);
};

export const createDeliveryTripService = async (params: CreateDeliveryTripParams) => {
  const repo = new DeliveryTripRepository(prisma as any);
  const service = new DeliveryTripService(prisma as any, repo);
  return service.createDeliveryTrip(params);
};

export const dispatchOrdersToTripService = async (params: DispatchOrdersParams) => {
  const repo = new DeliveryTripRepository(prisma as any);
  const service = new DeliveryTripService(prisma as any, repo);
  return service.dispatchOrdersToTrip(params);
};

export const removeOrderFromTripService = async (params: RemoveOrderParams) => {
  const repo = new DeliveryTripRepository(prisma as any);
  const service = new DeliveryTripService(prisma as any, repo);
  return service.removeOrderFromTrip(params);
};

export const updateTripStatusService = async (params: UpdateTripStatusParams) => {
  const repo = new DeliveryTripRepository(prisma as any);
  const service = new DeliveryTripService(prisma as any, repo);
  return service.updateTripStatus(params);
};

export const getTripCargoManifestService = async (tripId: string | number | bigint, distributorId: string | number | bigint = 1) => {
  const repo = new DeliveryTripRepository(prisma as any);
  const service = new DeliveryTripService(prisma as any, repo);
  return service.getTripCargoManifest(tripId, distributorId);
};

export const confirmStopDeliveryService = async (params: ConfirmStopDeliveryParams) => {
  const repo = new DeliveryTripRepository(prisma as any);
  const service = new DeliveryTripService(prisma as any, repo);
  return service.confirmStopDelivery(params);
};

export const getTripReturnSummaryService = async (tripId: string | number | bigint, distributorId: string | number | bigint = 1) => {
  const repo = new DeliveryTripRepository(prisma as any);
  const service = new DeliveryTripService(prisma as any, repo);
  return service.getTripReturnSummary(tripId, distributorId);
};

export const closeDeliveryTripService = async (params: CloseDeliveryTripParams) => {
  const repo = new DeliveryTripRepository(prisma as any);
  const service = new DeliveryTripService(prisma as any, repo);
  return service.closeDeliveryTrip(params);
};
