import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { DeliveryService } from './delivery.service';
import { RouteOptimizerService } from './route-optimizer.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  parseOptionalDate,
  parsePositiveBigIntParam,
  resolveScopedDistributorId,
} from '../../common/utils/request-scope.util';

const VALID_TRIP_STATUSES = new Set([
  'WAITING_CONFIRM',
  'WAITING_SHIP',
  'SHIPPING',
  'COMPLETED',
  'CLOSED',
  'CANCELLED',
]);

const VALID_TRIP_TYPES = new Set(['ALL', 'OUTBOUND', 'INBOUND']);

const VALID_DELIVERY_RESULTS = new Set([
  'DELIVERED_FULL',
  'DELIVERED_PARTIAL',
  'DELIVERY_FAILED',
]);

@Controller(['delivery', 'delivery-trips'])
export class DeliveryController {
  constructor(
    private readonly deliveryService: DeliveryService,
    private readonly routeOptimizerService: RouteOptimizerService,
  ) {}

  private parseStatusFilter(raw?: string): string | undefined {
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return undefined;
    }
    const normalized = String(raw).trim().toUpperCase();
    if (normalized === 'ALL') return 'ALL';
    const parts = normalized
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return undefined;
    for (const part of parts) {
      if (!VALID_TRIP_STATUSES.has(part)) {
        throw new BadRequestException(`Trạng thái chuyến xe không hợp lệ: ${part}`);
      }
    }
    return parts.join(',');
  }

  private parsePositiveIntQuery(raw: unknown, fallback: number, fieldName: string, max?: number): number {
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return fallback;
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || !Number.isInteger(num)) {
      throw new BadRequestException(`${fieldName} phải là số nguyên`);
    }
    const clamped = Math.max(1, num);
    return max ? Math.min(max, clamped) : clamped;
  }

  private resolveActorUserId(user: any, fallback?: any): string | number | null {
    return user?.userId ?? user?.id ?? fallback ?? null;
  }

  @Get()
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER', 'DRIVER')
  async getDeliveryTrips(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = resolveScopedDistributorId(user, query?.distributorId, { allowAll: true });
    const status = this.parseStatusFilter(query?.status);
    const rawTripType = query?.tripType ? String(query.tripType).trim().toUpperCase() : undefined;
    if (rawTripType && !VALID_TRIP_TYPES.has(rawTripType)) {
      throw new BadRequestException(`Loại chuyến xe không hợp lệ: ${rawTripType}`);
    }
    const warehouseId = query?.warehouseId
      ? parsePositiveBigIntParam(query.warehouseId, 'warehouseId')
      : undefined;
    const page = this.parsePositiveIntQuery(query?.page, 1, 'page');
    const limit = this.parsePositiveIntQuery(query?.limit, 15, 'limit', 100);

    return this.deliveryService.getDeliveryTrips({
      distributorId,
      status,
      tripType: rawTripType,
      warehouseId,
      search: query?.search,
      page,
      limit,
    });
  }

  @Post()
  @Roles('ADMIN', 'ACCOUNTANT')
  async createDeliveryTrip(@Body() body: any, @CurrentUser() user: any) {
    const safeBody = body || {};
    const distributorId = resolveScopedDistributorId(user, safeBody.distributorId, { allowAll: false });
    const {
      warehouseId,
      driverId,
      licensePlate,
      maxWeightKg,
      expectedDeliveryDate,
      notes,
    } = safeBody;

    if (!warehouseId) {
      throw new BadRequestException('Kho xuất hàng là bắt buộc');
    }
    const parsedWarehouseId = parsePositiveBigIntParam(warehouseId, 'warehouseId');
    const parsedDriverId =
      driverId !== undefined && driverId !== null && String(driverId).trim() !== ''
        ? parsePositiveBigIntParam(driverId, 'driverId')
        : undefined;

    let parsedMaxWeightKg: number | undefined;
    if (maxWeightKg !== undefined && maxWeightKg !== null && String(maxWeightKg).trim() !== '') {
      const weightNum = Number(maxWeightKg);
      if (!Number.isFinite(weightNum) || weightNum <= 0) {
        throw new BadRequestException('Trọng tải xe phải là số lớn hơn 0');
      }
      parsedMaxWeightKg = weightNum;
    }

    const parsedDate = parseOptionalDate(expectedDeliveryDate, 'expectedDeliveryDate');

    return this.deliveryService.createDeliveryTrip({
      distributorId,
      warehouseId: parsedWarehouseId,
      driverId: parsedDriverId,
      licensePlate,
      maxWeightKg: parsedMaxWeightKg,
      expectedDeliveryDate: parsedDate,
      notes,
    });
  }

  @Get('dispatchable-orders')
  @Roles('ADMIN', 'ACCOUNTANT')
  async getDispatchableOrders(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = resolveScopedDistributorId(user, query?.distributorId, { allowAll: true });
    const warehouseId = query?.warehouseId
      ? parsePositiveBigIntParam(query.warehouseId, 'warehouseId')
      : undefined;
    const orders = await this.deliveryService.getDispatchableOrders(
      distributorId,
      warehouseId,
    );
    return { data: orders };
  }

  @Get('drivers/availability')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER', 'DRIVER')
  async getDriverAvailability(@Query() query: any, @CurrentUser() user: any) {
    const distributorId = resolveScopedDistributorId(user, query?.distributorId, { allowAll: true });
    if (query?.date) {
      parseOptionalDate(query.date, 'date');
    }
    const drivers = await this.deliveryService.getDriverAvailability(
      distributorId,
      query?.date,
    );
    return { data: drivers };
  }

  @Get('optimizer/health')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER', 'DRIVER')
  async getRouteOptimizerHealth() {
    return this.routeOptimizerService.getEngineHealth();
  }

  @Post('auto-dispatch/preview')
  @Roles('ADMIN', 'ACCOUNTANT')
  async previewAutoDispatchCvrp(@Body() body: any, @CurrentUser() user: any) {
    const safeBody = body || {};
    const distributorId = resolveScopedDistributorId(user, safeBody.distributorId, { allowAll: true });
    const {
      warehouseId,
      orderIds,
      vehicles,
      roundTrip = true,
      departureTime = '08:00',
      serviceTimeMin = 10,
      expectedDeliveryDate,
    } = safeBody;

    const parsedWarehouseId =
      warehouseId !== undefined && warehouseId !== null && String(warehouseId).trim() !== ''
        ? parsePositiveBigIntParam(warehouseId, 'warehouseId')
        : undefined;
    const parsedOrderIds = Array.isArray(orderIds)
      ? orderIds.map((id) => parsePositiveBigIntParam(id, 'orderId'))
      : undefined;
    if (expectedDeliveryDate) {
      parseOptionalDate(expectedDeliveryDate, 'expectedDeliveryDate');
    }

    return this.routeOptimizerService.previewAutoDispatchCvrp({
      distributorId,
      warehouseId: parsedWarehouseId,
      orderIds: parsedOrderIds,
      vehicles,
      roundTrip,
      departureTime,
      serviceTimeMin,
      expectedDeliveryDate,
    });
  }

  @Post('auto-dispatch/apply')
  @Roles('ADMIN', 'ACCOUNTANT')
  async applyAutoDispatchCvrp(@Body() body: any, @CurrentUser() user: any) {
    const safeBody = body || {};
    const distributorId = resolveScopedDistributorId(user, safeBody.distributorId, { allowAll: false });
    const {
      warehouseId,
      expectedDeliveryDate,
      engineLabel,
      changedById,
      routes,
    } = safeBody;

    if (!warehouseId) {
      throw new BadRequestException('Kho xuất hàng là bắt buộc khi áp dụng điều phối tự động');
    }
    const parsedWarehouseId = parsePositiveBigIntParam(warehouseId, 'warehouseId');
    if (expectedDeliveryDate) {
      parseOptionalDate(expectedDeliveryDate, 'expectedDeliveryDate');
    }
    const parsedRoutes = Array.isArray(routes)
      ? routes.map((r: any) => ({
          ...r,
          driverId:
            r?.driverId !== undefined && r?.driverId !== null && String(r.driverId).trim() !== ''
              ? parsePositiveBigIntParam(r.driverId, 'driverId')
              : null,
          stops: Array.isArray(r?.stops)
            ? r.stops.map((s: any) => ({
                ...s,
                orderId: parsePositiveBigIntParam(s?.orderId, 'orderId'),
              }))
            : [],
        }))
      : [];

    return this.routeOptimizerService.applyAutoDispatchCvrp({
      distributorId,
      warehouseId: parsedWarehouseId,
      expectedDeliveryDate,
      engineLabel,
      changedById: this.resolveActorUserId(user, changedById),
      routes: parsedRoutes,
    });
  }

  @Get('batch')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER', 'DRIVER')
  async getBatchDeliveryTrips(
    @Query('ids') idsStr: string,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const distributorId = resolveScopedDistributorId(user, qDistId, { allowAll: true });
    const ids = idsStr
      ? idsStr
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    if (ids.length === 0) {
      return { data: [] };
    }
    const parsedIds = ids.map((id) => parsePositiveBigIntParam(id, 'ids'));
    const trips = await Promise.all(
      parsedIds.map((id) =>
        this.deliveryService.getDeliveryTripDetail(id, distributorId).catch((err) => {
          if (err instanceof NotFoundException) return null;
          throw err;
        }),
      ),
    );
    return { data: trips.filter(Boolean) };
  }

  @Get(':id')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER', 'DRIVER')
  async getDeliveryTripDetail(
    @Param('id') id: string,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const distributorId = resolveScopedDistributorId(user, qDistId, { allowAll: true });
    const parsedId = parsePositiveBigIntParam(id, 'id');
    return this.deliveryService.getDeliveryTripDetail(parsedId, distributorId);
  }

  @Get(':id/manifest')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER', 'DRIVER')
  async getTripCargoManifest(
    @Param('id') id: string,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const distributorId = resolveScopedDistributorId(user, qDistId, { allowAll: true });
    const parsedId = parsePositiveBigIntParam(id, 'id');
    return this.deliveryService.getTripCargoManifest(parsedId, distributorId);
  }

  @Get(':id/map')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER', 'DRIVER')
  async getTripMapData(
    @Param('id') id: string,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const distributorId = resolveScopedDistributorId(user, qDistId, { allowAll: true });
    const parsedId = parsePositiveBigIntParam(id, 'id');
    const manifest = await this.deliveryService.getTripCargoManifest(parsedId, distributorId);
    if (!manifest) {
      throw new NotFoundException('Không tìm thấy chuyến xe vận chuyển');
    }

    // Trả về dữ liệu gọn cho bản đồ
    return {
      tripCode: manifest.tripCode,
      licensePlate: manifest.licensePlate,
      driverName: manifest.driverName,
      warehouseName: manifest.warehouseName,
      warehouseCoords: manifest.warehouseCoords || null,
      stops: manifest.retailerStops.map((stop: any) => ({
        stopNumber: stop.stopNumber,
        retailerName: stop.retailerName,
        retailerCode: stop.retailerCode,
        orderCode: stop.orderCode,
        status: stop.status,
        address: stop.address,
        phone: stop.phone,
        lat: stop.lat,
        lng: stop.lng,
        orderWeightKg: stop.orderWeightKg,
        totalAmount: stop.totalAmount,
        deliveryNotes: stop.deliveryNotes,
        deliveryStopSequence: stop.deliveryStopSequence ?? null,
        distanceFromPrevKm: stop.distanceFromPrevKm ?? null,
        estimatedArrivalAt: stop.estimatedArrivalAt ?? null,
      })),
      plannedDistanceKm: manifest.plannedDistanceKm ?? null,
      plannedDurationMin: manifest.plannedDurationMin ?? null,
      routeOptimizedAt: manifest.routeOptimizedAt ?? null,
      optimizationEngine: manifest.optimizationEngine ?? null,
    };
  }

  @Post(':id/optimize-route')
  @Roles('ADMIN', 'ACCOUNTANT')
  async optimizeTripRoute(
    @Param('id') tripId: string,
    @Body() body: any = {},
    @CurrentUser() user: any,
  ) {
    const safeBody = body || {};
    const distributorId = resolveScopedDistributorId(user, safeBody.distributorId, { allowAll: true });
    const parsedTripId = parsePositiveBigIntParam(tripId, 'id');
    const {
      apply = true,
      roundTrip = true,
      departureTime = '08:00',
      serviceTimeMin = 10,
    } = safeBody;

    return this.routeOptimizerService.optimizeTripRoute({
      tripId: parsedTripId,
      distributorId,
      apply,
      roundTrip,
      departureTime,
      serviceTimeMin,
    });
  }

  @Get(':id/return-summary')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER', 'DRIVER')
  async getTripReturnSummary(
    @Param('id') id: string,
    @Query('distributorId') qDistId: any,
    @CurrentUser() user: any,
  ) {
    const distributorId = resolveScopedDistributorId(user, qDistId, { allowAll: true });
    const parsedId = parsePositiveBigIntParam(id, 'id');
    return this.deliveryService.getTripReturnSummary(parsedId, distributorId);
  }

  @Post(':id/dispatch-orders')
  @Roles('ADMIN', 'ACCOUNTANT')
  async dispatchOrdersToTrip(
    @Param('id') tripId: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const safeBody = body || {};
    const distributorId = resolveScopedDistributorId(user, safeBody.distributorId, { allowAll: true });
    const parsedTripId = parsePositiveBigIntParam(tripId, 'id');
    const { orderIds, changedById } = safeBody;

    if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất 1 đơn hàng để xếp lên xe');
    }
    const parsedOrderIds = orderIds.map((oid) => parsePositiveBigIntParam(oid, 'orderId'));

    return this.deliveryService.dispatchOrdersToTrip({
      tripId: parsedTripId,
      distributorId,
      orderIds: parsedOrderIds,
      changedById: this.resolveActorUserId(user, changedById),
    });
  }

  @Post(':id/remove-order')
  @Roles('ADMIN', 'ACCOUNTANT')
  async removeOrderFromTrip(
    @Param('id') tripId: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const safeBody = body || {};
    const distributorId = resolveScopedDistributorId(user, safeBody.distributorId, { allowAll: true });
    const parsedTripId = parsePositiveBigIntParam(tripId, 'id');
    const { orderId, changedById } = safeBody;

    if (!orderId) {
      throw new BadRequestException('Mã đơn hàng là bắt buộc');
    }
    const parsedOrderId = parsePositiveBigIntParam(orderId, 'orderId');

    return this.deliveryService.removeOrderFromTrip({
      tripId: parsedTripId,
      distributorId,
      orderId: parsedOrderId,
      changedById: this.resolveActorUserId(user, changedById),
    });
  }

  @Post(':id/confirm-delivery')
  @Roles('ADMIN', 'ACCOUNTANT', 'DRIVER')
  async confirmStopDelivery(
    @Param('id') tripId: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const safeBody = body || {};
    const distributorId = resolveScopedDistributorId(user, safeBody.distributorId, { allowAll: true });
    const parsedTripId = parsePositiveBigIntParam(tripId, 'id');
    const {
      orderId,
      deliveryResult,
      status,
      itemsDelivery,
      returnedItems,
      notes,
      deliveryFailedReason,
      returnNotes,
      changedById,
    } = safeBody;

    if (!orderId) {
      throw new BadRequestException('Mã đơn hàng là bắt buộc');
    }
    const parsedOrderId = parsePositiveBigIntParam(orderId, 'orderId');
    const resolvedResult = String(deliveryResult || status || '').trim().toUpperCase();
    if (!VALID_DELIVERY_RESULTS.has(resolvedResult)) {
      throw new BadRequestException(
        'Kết quả giao hàng không hợp lệ (phải là DELIVERED_FULL, DELIVERED_PARTIAL hoặc DELIVERY_FAILED)',
      );
    }

    const rawItems = itemsDelivery || returnedItems || [];
    const parsedItems = Array.isArray(rawItems)
      ? rawItems.map((it: any) => {
          const itemId = parsePositiveBigIntParam(it?.itemId, 'itemId');
          const deliveredQty = it?.deliveredQty !== undefined ? Number(it.deliveredQty) : undefined;
          if (deliveredQty !== undefined && (!Number.isFinite(deliveredQty) || deliveredQty < 0)) {
            throw new BadRequestException('Số lượng thực giao không hợp lệ');
          }
          return { ...it, itemId, deliveredQty };
        })
      : [];

    return this.deliveryService.confirmStopDelivery({
      tripId: parsedTripId,
      distributorId,
      orderId: parsedOrderId,
      deliveryResult: resolvedResult as 'DELIVERED_FULL' | 'DELIVERED_PARTIAL' | 'DELIVERY_FAILED',
      itemsDelivery: parsedItems,
      notes: notes ?? deliveryFailedReason ?? returnNotes ?? '',
      changedById: this.resolveActorUserId(user, changedById),
    });
  }

  @Post(':id/close-trip')
  @Roles('ADMIN', 'ACCOUNTANT')
  async closeDeliveryTrip(
    @Param('id') tripId: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const safeBody = body || {};
    const distributorId = resolveScopedDistributorId(user, safeBody.distributorId, { allowAll: true });
    const parsedTripId = parsePositiveBigIntParam(tripId, 'id');
    const {
      codHandedOver,
      closeNotes,
      notes,
      closedById,
      changedById,
    } = safeBody;

    let parsedCod: number | undefined;
    if (codHandedOver !== undefined && codHandedOver !== null && String(codHandedOver).trim() !== '') {
      const codNum = Number(codHandedOver);
      if (!Number.isFinite(codNum) || codNum < 0) {
        throw new BadRequestException('Số tiền COD thực nộp không được âm');
      }
      parsedCod = codNum;
    }

    return this.deliveryService.closeDeliveryTrip({
      tripId: parsedTripId,
      distributorId,
      codHandedOver: parsedCod,
      closeNotes: closeNotes ?? notes ?? '',
      closedById: this.resolveActorUserId(user, closedById ?? changedById),
    });
  }

  @Patch(':id/status')
  @Roles('ADMIN', 'ACCOUNTANT', 'WAREHOUSE_KEEPER')
  async updateDeliveryTripStatus(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const safeBody = body || {};
    const distributorId = resolveScopedDistributorId(user, safeBody.distributorId, { allowAll: true });
    const parsedId = parsePositiveBigIntParam(id, 'id');
    const { status, toStatus, changedById, notes } = safeBody;
    const targetStatus = String(status || toStatus || '').trim().toUpperCase();

    if (!targetStatus) {
      throw new BadRequestException('Trạng thái chuyến xe là bắt buộc');
    }
    if (!VALID_TRIP_STATUSES.has(targetStatus)) {
      throw new BadRequestException(`Trạng thái chuyến xe không hợp lệ: ${targetStatus}`);
    }

    return this.deliveryService.updateTripStatus({
      tripId: parsedId,
      distributorId,
      toStatus: targetStatus,
      changedById: this.resolveActorUserId(user, changedById),
      notes,
    });
  }
}
