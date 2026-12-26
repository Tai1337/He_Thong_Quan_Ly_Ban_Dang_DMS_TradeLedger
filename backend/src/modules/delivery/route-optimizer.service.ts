import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { calculateOrderWeight } from './delivery-trip.service';
import {
  isAllDistributor,
  parseOptionalDate,
  parsePositiveBigIntParam,
} from '../../common/utils/request-scope.util';

interface CoordPoint {
  lat: number;
  lng: number;
}

const DEFAULT_DEPARTURE_MINUTES = 8 * 60; // 08:00
const OSRM_TIMEOUT_MS = 4500;
const ENGINE_TIMEOUT_MS = 18000;
const MAX_OSRM_TABLE_POINTS = 90;

function parseTimeToMinutes(timeStr?: string): number {
  if (!timeStr || typeof timeStr !== 'string') return DEFAULT_DEPARTURE_MINUTES;
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return DEFAULT_DEPARTURE_MINUTES;
  const hh = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const mm = Math.min(59, Math.max(0, parseInt(match[2], 10)));
  return hh * 60 + mm;
}

function buildEtaDate(baseDate: Date, offsetMinutes: number): Date {
  const d = new Date(baseDate);
  d.setHours(0, 0, 0, 0);
  d.setMinutes(offsetMinutes);
  return d;
}

function formatOffsetHHMM(offsetMinutes: number): string {
  const total = ((Math.round(offsetMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function resolveOrderCoords(order: any): CoordPoint | null {
  const lat =
    order?.shippingLatitude != null
      ? Number(order.shippingLatitude)
      : order?.retailer?.latitude != null
      ? Number(order.retailer.latitude)
      : null;
  const lng =
    order?.shippingLongitude != null
      ? Number(order.shippingLongitude)
      : order?.retailer?.longitude != null
      ? Number(order.retailer.longitude)
      : null;

  if (lat === null || lng === null || Number.isNaN(lat) || Number.isNaN(lng)) {
    return null;
  }
  return { lat, lng };
}

function sortTripOrders<T extends { deliveryStopSequence?: number | null; id?: any }>(orders: T[]): T[] {
  return [...orders].sort((a, b) => {
    const seqA = a.deliveryStopSequence != null ? Number(a.deliveryStopSequence) : Number.MAX_SAFE_INTEGER;
    const seqB = b.deliveryStopSequence != null ? Number(b.deliveryStopSequence) : Number.MAX_SAFE_INTEGER;
    if (seqA !== seqB) return seqA - seqB;
    return Number(a.id || 0) - Number(b.id || 0);
  });
}

@Injectable()
export class RouteOptimizerService {
  private readonly logger = new Logger(RouteOptimizerService.name);
  private readonly engineUrl: string;
  private readonly osrmBaseUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    this.engineUrl = (
      this.configService.get<string>('VRP_ENGINE_URL') || 'http://localhost:8001'
    ).replace(/\/+$/, '');
    this.osrmBaseUrl = (
      this.configService.get<string>('OSRM_BASE_URL') || 'https://router.project-osrm.org'
    ).replace(/\/+$/, '');
  }

  /**
   * Kiểm tra sức khỏe của External VRP Engine (Python Google OR-Tools)
   */
  async getEngineHealth() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(`${this.engineUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!res.ok) {
        return {
          online: false,
          url: this.engineUrl,
          message: `VRP Engine phản hồi HTTP ${res.status}`,
        };
      }
      const data: any = await res.json();
      return {
        online: true,
        url: this.engineUrl,
        engine: data.engine || 'google-ortools',
        engineVersion: data.engineVersion || 'unknown',
        capabilities: data.capabilities || ['TSP', 'CVRP', 'VRPTW'],
      };
    } catch (err: any) {
      return {
        online: false,
        url: this.engineUrl,
        message:
          err?.name === 'AbortError'
            ? 'Kết nối tới VRP Engine bị quá thời gian (timeout)'
            : 'Chưa khởi động VRP Engine rời (chạy `uvicorn main:app --port 8001` trong thư mục vrp-engine/)',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Gọi OSRM Table API lấy ma trận khoảng cách đường bộ (m) & thời gian (giây).
   * Trả về null nếu vượt giới hạn hoặc OSRM public chậm → Engine tự fallback Haversine x1.32.
   */
  private async fetchOsrmMatrices(
    points: CoordPoint[],
  ): Promise<{ distanceMatrixM: number[][]; durationMatrixSec: number[][] } | null> {
    if (points.length < 2 || points.length > MAX_OSRM_TABLE_POINTS) {
      return null;
    }

    const coordsStr = points.map((p) => `${p.lng},${p.lat}`).join(';');
    const url = `${this.osrmBaseUrl}/table/v1/driving/${coordsStr}?annotations=distance,duration`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), OSRM_TIMEOUT_MS);

    try {
      const res = await fetch(url, { method: 'GET', signal: controller.signal });
      if (!res.ok) return null;
      const payload: any = await res.json();
      if (
        payload?.code !== 'Ok' ||
        !Array.isArray(payload.distances) ||
        !Array.isArray(payload.durations)
      ) {
        return null;
      }

      const hasNull = payload.distances.some(
        (row: any[]) => !Array.isArray(row) || row.some((v) => v === null || v === undefined),
      );
      if (hasNull) return null;

      return {
        distanceMatrixM: payload.distances,
        durationMatrixSec: payload.durations,
      };
    } catch {
      this.logger.warn('OSRM /table fallback to Haversine road factor inside VRP engine');
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async callExternalEngine<T = any>(path: string, body: any): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENGINE_TIMEOUT_MS);

    try {
      const res = await fetch(`${this.engineUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const payload: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        const detail = payload?.detail || payload?.message || `VRP Engine lỗi HTTP ${res.status}`;
        throw new BadRequestException(detail);
      }
      return payload as T;
    } catch (err: any) {
      if (err instanceof BadRequestException) throw err;
      throw new ServiceUnavailableException(
        `Không thể kết nối tới VRP Optimization Engine tại ${this.engineUrl}. Hãy đảm bảo microservice Google OR-Tools đang chạy.`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * 1. Tối ưu thứ tự giao hàng cho 1 chuyến xe (TSP qua Google OR-Tools)
   */
  async optimizeTripRoute(params: {
    tripId: string | number | bigint;
    distributorId?: string | number | bigint;
    apply?: boolean;
    roundTrip?: boolean;
    departureTime?: string;
    serviceTimeMin?: number;
  }) {
    const {
      tripId,
      distributorId,
      apply = true,
      roundTrip = true,
      departureTime = '08:00',
      serviceTimeMin = 10,
    } = params;

    const where: any = { id: BigInt(parsePositiveBigIntParam(tripId, 'tripId')) };
    if (!isAllDistributor(distributorId)) {
      where.distributorId = BigInt(parsePositiveBigIntParam(distributorId, 'distributorId'));
    }

    const trip = await this.prisma.deliveryTrip.findFirst({
      where,
      include: {
        warehouse: true,
        salesOrders: {
          include: {
            retailer: true,
            items: { include: { product: { select: { weightKg: true } } } },
          },
        },
      },
    });

    if (!trip) {
      throw new NotFoundException('Không tìm thấy chuyến xe để tối ưu lộ trình');
    }

    const sortedOrders = sortTripOrders(trip.salesOrders || []);
    if (sortedOrders.length === 0) {
      throw new BadRequestException('Chuyến xe chưa có đơn hàng nào để tối ưu lộ trình');
    }

    const ordersWithCoords: Array<{ order: any; coords: CoordPoint; weightKg: number }> = [];
    const ordersWithoutCoords: any[] = [];

    for (const order of sortedOrders) {
      const coords = resolveOrderCoords(order);
      if (coords) {
        ordersWithCoords.push({
          order,
          coords,
          weightKg: calculateOrderWeight(order),
        });
      } else {
        ordersWithoutCoords.push(order);
      }
    }

    if (ordersWithCoords.length === 0) {
      throw new BadRequestException(
        'Các đơn hàng trên chuyến này chưa có tọa độ GPS. Vui lòng cập nhật tọa độ cửa hàng trước khi tối ưu.',
      );
    }

    const depot: CoordPoint =
      trip.warehouse?.latitude != null && trip.warehouse?.longitude != null
        ? { lat: Number(trip.warehouse.latitude), lng: Number(trip.warehouse.longitude) }
        : {
            lat:
              ordersWithCoords.reduce((s, item) => s + item.coords.lat, 0) /
              ordersWithCoords.length,
            lng:
              ordersWithCoords.reduce((s, item) => s + item.coords.lng, 0) /
              ordersWithCoords.length,
          };

    const points: CoordPoint[] = [depot, ...ordersWithCoords.map((x) => x.coords)];
    const matrices = await this.fetchOsrmMatrices(points);
    const departureOffsetMin = parseTimeToMinutes(departureTime);
    const serviceMin = Math.max(0, Math.min(120, Number(serviceTimeMin) || 10));

    const solverResult = await this.callExternalEngine<any>('/solve/tsp', {
      depot,
      roundTrip: Boolean(roundTrip),
      departureOffsetMin,
      orders: ordersWithCoords.map(({ order, coords, weightKg }) => ({
        id: order.id.toString(),
        orderCode: order.orderCode,
        lat: coords.lat,
        lng: coords.lng,
        weightKg,
        serviceTimeMin: serviceMin,
      })),
      ...(matrices
        ? {
            distanceMatrixM: matrices.distanceMatrixM,
            durationMatrixSec: matrices.durationMatrixSec,
          }
        : {}),
    });

    const baseDate = trip.expectedDeliveryDate ? new Date(trip.expectedDeliveryDate) : new Date();
    const orderById = new Map<string, any>(
      sortedOrders.map((o) => [o.id.toString(), o]),
    );

    const enrichedStops = (solverResult.after?.stops || []).map((st: any) => {
      const ord = orderById.get(String(st.orderId));
      const etaDate = buildEtaDate(baseDate, Number(st.arrivalOffsetMin || departureOffsetMin));
      return {
        ...st,
        retailerName: ord?.retailer?.name || 'Khách lẻ',
        retailerCode: ord?.retailer?.code || '',
        address: ord?.shippingAddress || ord?.retailer?.address || '',
        etaLabel: formatOffsetHHMM(Number(st.arrivalOffsetMin || departureOffsetMin)),
        estimatedArrivalAt: etaDate.toISOString(),
      };
    });

    if (apply) {
      await this.prisma.$transaction(async (tx) => {
        for (const st of enrichedStops) {
          await tx.salesOrder.update({
            where: { id: BigInt(st.orderId) },
            data: {
              deliveryStopSequence: st.stopSequence,
              distanceFromPrevKm: st.distanceFromPrevKm,
              estimatedArrivalAt: new Date(st.estimatedArrivalAt),
            },
          });
        }

        // Orders missing GPS are appended cleanly after optimized stops
        let nextSeq = enrichedStops.length + 1;
        for (const missingOrd of ordersWithoutCoords) {
          await tx.salesOrder.update({
            where: { id: missingOrd.id },
            data: {
              deliveryStopSequence: nextSeq++,
              distanceFromPrevKm: null,
              estimatedArrivalAt: null,
            },
          });
        }

        await tx.deliveryTrip.update({
          where: { id: trip.id },
          data: {
            plannedDistanceKm: solverResult.after?.totalDistanceKm ?? null,
            plannedDurationMin: solverResult.after?.totalDurationMin ?? null,
            routeOptimizedAt: new Date(),
            optimizationEngine: `${solverResult.engine || 'google-ortools'} ${solverResult.engineVersion || ''}`.trim(),
          },
        });
      });
    }

    return {
      tripId: trip.id.toString(),
      tripCode: trip.tripCode,
      applied: Boolean(apply),
      engine: solverResult.engine,
      engineVersion: solverResult.engineVersion,
      algorithm: solverResult.algorithm,
      matrixSource: solverResult.matrixSource,
      solveTimeMs: solverResult.solveTimeMs,
      roundTrip: Boolean(roundTrip),
      departureTime: formatOffsetHHMM(departureOffsetMin),
      depot,
      before: solverResult.before,
      after: {
        ...solverResult.after,
        stops: enrichedStops,
      },
      savings: solverResult.savings,
      missingCoordOrderCodes: ordersWithoutCoords.map((o) => o.orderCode),
    };
  }

  /**
   * 2. Gợi ý điều phối tự động nhiều xe theo tải trọng (CVRP / VRPTW qua Google OR-Tools)
   */
  async previewAutoDispatchCvrp(params: {
    distributorId?: string | number | bigint;
    warehouseId?: string | number | bigint;
    orderIds?: Array<string | number>;
    vehicles: Array<{
      id?: string;
      label?: string;
      driverId?: string | number | null;
      driverName?: string;
      licensePlate?: string;
      maxWeightKg: number | string;
      maxDurationMin?: number;
    }>;
    roundTrip?: boolean;
    departureTime?: string;
    serviceTimeMin?: number;
    expectedDeliveryDate?: string;
  }) {
    const {
      distributorId = 1,
      warehouseId,
      orderIds,
      vehicles = [],
      roundTrip = true,
      departureTime = '08:00',
      serviceTimeMin = 10,
      expectedDeliveryDate,
    } = params;

    if (!Array.isArray(vehicles) || vehicles.length === 0) {
      throw new BadRequestException('Vui lòng cấu hình ít nhất 1 xe giao hàng để chạy CVRP');
    }

    const orderWhere: any = {
      status: 'ALLOCATED',
      deliveryTripId: null,
    };
    if (!isAllDistributor(distributorId)) {
      orderWhere.distributorId = BigInt(parsePositiveBigIntParam(distributorId, 'distributorId'));
    }
    if (warehouseId) {
      orderWhere.warehouseId = BigInt(parsePositiveBigIntParam(warehouseId, 'warehouseId'));
    }
    if (Array.isArray(orderIds) && orderIds.length > 0) {
      orderWhere.id = { in: orderIds.map((id) => BigInt(parsePositiveBigIntParam(id, 'orderId'))) };
    }

    const orders = await this.prisma.salesOrder.findMany({
      where: orderWhere,
      include: {
        retailer: true,
        warehouse: true,
        items: {
          include: {
            product: { select: { id: true, sku: true, name: true, weightKg: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    if (orders.length === 0) {
      throw new BadRequestException(
        'Không có đơn hàng ở trạng thái ALLOCATED chưa xếp xe để điều phối tự động.',
      );
    }

    const resolvedWarehouse =
      (warehouseId
        ? await this.prisma.warehouse.findUnique({
            where: { id: BigInt(parsePositiveBigIntParam(warehouseId, 'warehouseId')) },
          })
        : null) || orders[0].warehouse;

    const ordersWithCoords: Array<{ order: any; coords: CoordPoint; weightKg: number; amount: number }> = [];
    const missingCoordOrders: Array<{ orderId: string; orderCode: string; retailerName: string; weightKg: number }> = [];

    for (const order of orders) {
      const weightKg = Math.round(calculateOrderWeight(order) * 10) / 10;
      const amount = (order.items || []).reduce((s: number, it: any) => {
        if (it.isPromotion) return s;
        return s + Math.max(0, Number(it.quantity) * Number(it.unitPrice) - Number(it.discountAmount || 0));
      }, 0);
      const coords = resolveOrderCoords(order);
      if (coords) {
        ordersWithCoords.push({ order, coords, weightKg, amount: Math.round(amount) });
      } else {
        missingCoordOrders.push({
          orderId: order.id.toString(),
          orderCode: order.orderCode,
          retailerName: order.retailer?.name || 'Khách lẻ',
          weightKg,
        });
      }
    }

    if (ordersWithCoords.length === 0) {
      throw new BadRequestException(
        'Tất cả đơn hàng đã chọn đều chưa có tọa độ GPS cửa hàng để tính tuyến đường.',
      );
    }

    const depot: CoordPoint =
      resolvedWarehouse?.latitude != null && resolvedWarehouse?.longitude != null
        ? { lat: Number(resolvedWarehouse.latitude), lng: Number(resolvedWarehouse.longitude) }
        : {
            lat:
              ordersWithCoords.reduce((s, item) => s + item.coords.lat, 0) /
              ordersWithCoords.length,
            lng:
              ordersWithCoords.reduce((s, item) => s + item.coords.lng, 0) /
              ordersWithCoords.length,
          };

    const points: CoordPoint[] = [depot, ...ordersWithCoords.map((x) => x.coords)];
    const matrices = await this.fetchOsrmMatrices(points);
    const departureOffsetMin = parseTimeToMinutes(departureTime);
    const serviceMin = Math.max(0, Math.min(120, Number(serviceTimeMin) || 10));

    const normalizedVehicles = vehicles.map((v, idx) => ({
      id: String(v.id || `veh-${idx + 1}`),
      label: v.label || v.licensePlate || `Xe #${idx + 1}`,
      driverId: v.driverId ? String(v.driverId) : null,
      driverName: v.driverName || null,
      licensePlate: v.licensePlate || `51C-${10000 + idx * 111}`,
      maxWeightKg: Math.max(50, Number(v.maxWeightKg) || 1500),
      maxDurationMin: Math.max(60, Math.min(1440, Number(v.maxDurationMin) || 480)),
    }));

    const solverResult = await this.callExternalEngine<any>('/solve/cvrp', {
      depot,
      roundTrip: Boolean(roundTrip),
      departureOffsetMin,
      vehicles: normalizedVehicles,
      orders: ordersWithCoords.map(({ order, coords, weightKg }) => ({
        id: order.id.toString(),
        orderCode: order.orderCode,
        lat: coords.lat,
        lng: coords.lng,
        weightKg,
        serviceTimeMin: serviceMin,
      })),
      ...(matrices
        ? {
            distanceMatrixM: matrices.distanceMatrixM,
            durationMatrixSec: matrices.durationMatrixSec,
          }
        : {}),
    });

    const baseDate = expectedDeliveryDate ? new Date(expectedDeliveryDate) : new Date();
    const orderMetaMap = new Map<string, { order: any; weightKg: number; amount: number }>(
      ordersWithCoords.map((x) => [x.order.id.toString(), x]),
    );

    const enrichedRoutes = (solverResult.routes || []).map((route: any) => {
      let routeRevenue = 0;
      const stops = (route.stops || []).map((st: any) => {
        const meta = orderMetaMap.get(String(st.orderId));
        routeRevenue += meta?.amount || 0;
        const etaDate = buildEtaDate(baseDate, Number(st.arrivalOffsetMin || departureOffsetMin));
        return {
          ...st,
          retailerName: meta?.order?.retailer?.name || 'Khách lẻ',
          retailerCode: meta?.order?.retailer?.code || '',
          address: meta?.order?.shippingAddress || meta?.order?.retailer?.address || '',
          phone: meta?.order?.retailer?.phone || '',
          totalAmount: meta?.amount || 0,
          etaLabel: formatOffsetHHMM(Number(st.arrivalOffsetMin || departureOffsetMin)),
          estimatedArrivalAt: etaDate.toISOString(),
        };
      });

      return {
        ...route,
        totalAmount: routeRevenue,
        stops,
      };
    });

    return {
      engine: solverResult.engine,
      engineVersion: solverResult.engineVersion,
      algorithm: solverResult.algorithm,
      matrixSource: solverResult.matrixSource,
      solveTimeMs: solverResult.solveTimeMs,
      roundTrip: Boolean(roundTrip),
      departureTime: formatOffsetHHMM(departureOffsetMin),
      warehouse: resolvedWarehouse
        ? {
            id: resolvedWarehouse.id.toString(),
            code: resolvedWarehouse.code,
            name: resolvedWarehouse.name,
            coords: depot,
          }
        : null,
      depot,
      routes: enrichedRoutes,
      unassignedOrders: solverResult.unassignedOrders || [],
      missingCoordOrders,
      summary: solverResult.summary,
    };
  }

  /**
   * 3. Áp dụng phương án CVRP: tạo hàng loạt DeliveryTrip và gán các đơn theo đúng thứ tự tối ưu
   */
  async applyAutoDispatchCvrp(params: {
    distributorId?: string | number | bigint;
    warehouseId: string | number | bigint;
    expectedDeliveryDate?: string;
    engineLabel?: string;
    changedById?: string | number | null;
    routes: Array<{
      driverId?: string | number | null;
      licensePlate?: string;
      maxWeightKg: number;
      totalWeightKg?: number;
      totalDistanceKm?: number;
      totalDurationMin?: number;
      notes?: string;
      stops: Array<{
        orderId: string | number;
        stopSequence: number;
        distanceFromPrevKm?: number;
        estimatedArrivalAt?: string;
      }>;
    }>;
  }) {
    const {
      distributorId = 1,
      warehouseId,
      expectedDeliveryDate,
      engineLabel = 'google-ortools',
      changedById = null,
      routes = [],
    } = params;

    if (!warehouseId) {
      throw new BadRequestException('Kho xuất hàng là bắt buộc khi áp dụng điều phối tự động');
    }

    const validRoutes = routes.filter((r) => Array.isArray(r.stops) && r.stops.length > 0);
    if (validRoutes.length === 0) {
      throw new BadRequestException('Không có tuyến xe hợp lệ nào để tạo');
    }

    const allOrderIds = validRoutes.flatMap((r) =>
      r.stops.map((s) => BigInt(parsePositiveBigIntParam(s.orderId, 'orderId'))),
    );
    const distId = BigInt(parsePositiveBigIntParam(distributorId, 'distributorId'));
    const whId = BigInt(parsePositiveBigIntParam(warehouseId, 'warehouseId'));
    const deliveryDate = parseOptionalDate(expectedDeliveryDate, 'expectedDeliveryDate') || new Date();

    const dateStr = deliveryDate.toISOString().slice(0, 10).replace(/-/g, '');

    return this.prisma.$transaction(async (tx) => {
      const warehouse = await tx.warehouse.findFirst({
        where: { id: whId, distributorId: distId },
      });
      if (!warehouse) {
        throw new BadRequestException('Kho xuất hàng không tồn tại hoặc không thuộc NPP này');
      }

      // Re-verify orders are still ALLOCATED & unassigned within the same distributor
      const dbOrders = await tx.salesOrder.findMany({
        where: {
          id: { in: allOrderIds },
          distributorId: distId,
          status: 'ALLOCATED',
          deliveryTripId: null,
        },
        include: {
          items: { include: { product: { select: { weightKg: true } } } },
        },
      });

      if (dbOrders.length !== allOrderIds.length) {
        throw new BadRequestException(
          `Một số đơn hàng đã thay đổi trạng thái hoặc vừa được gán vào chuyến khác (${dbOrders.length}/${allOrderIds.length} hợp lệ). Vui lòng chạy tối ưu lại.`,
        );
      }

      const dbOrderMap = new Map(dbOrders.map((o) => [o.id.toString(), o]));
      const createdTrips: any[] = [];

      for (let i = 0; i < validRoutes.length; i++) {
        const route = validRoutes[i];
        const randomSuffix = Math.floor(1000 + Math.random() * 9000);
        const tripCode = `TRIP-${dateStr}-${randomSuffix}`;

        const calculatedWeight = route.stops.reduce((sum, st) => {
          const ord = dbOrderMap.get(String(st.orderId));
          return sum + (ord ? calculateOrderWeight(ord) : 0);
        }, 0);

        const maxWeight = Math.max(50, Number(route.maxWeightKg) || 1500);

        const trip = await tx.deliveryTrip.create({
          data: {
            tripCode,
            tripType: 'OUTBOUND',
            distributorId: distId,
            warehouseId: whId,
            driverId: route.driverId ? BigInt(parsePositiveBigIntParam(route.driverId, 'driverId')) : null,
            licensePlate: route.licensePlate || null,
            maxWeightKg: maxWeight,
            currentWeightKg: Math.round(calculatedWeight * 10) / 10,
            expectedDeliveryDate: deliveryDate,
            plannedDistanceKm: route.totalDistanceKm ?? null,
            plannedDurationMin: route.totalDurationMin ?? null,
            routeOptimizedAt: new Date(),
            optimizationEngine: engineLabel,
            notes:
              route.notes ||
              `Tự động điều phối bởi ${engineLabel} (${route.stops.length} điểm giao, ${route.totalDistanceKm || 0} km)`,
            status: 'WAITING_CONFIRM',
          },
        });

        for (const st of route.stops) {
          await tx.salesOrder.update({
            where: { id: BigInt(st.orderId) },
            data: {
              deliveryTripId: trip.id,
              deliveryStopSequence: st.stopSequence,
              distanceFromPrevKm: st.distanceFromPrevKm ?? null,
              estimatedArrivalAt: st.estimatedArrivalAt ? new Date(st.estimatedArrivalAt) : null,
            },
          });

          await tx.orderStatusHistory.create({
            data: {
              salesOrderId: BigInt(st.orderId),
              fromStatus: 'ALLOCATED',
              toStatus: 'ALLOCATED',
              changedById: changedById ? BigInt(changedById) : null,
              reason: `Điều phối tự động CVRP vào chuyến ${trip.tripCode} (Điểm giao #${st.stopSequence})`,
            },
          });
        }

        createdTrips.push({
          id: trip.id.toString(),
          tripCode: trip.tripCode,
          licensePlate: trip.licensePlate,
          ordersCount: route.stops.length,
          currentWeightKg: Math.round(calculatedWeight * 10) / 10,
          maxWeightKg: maxWeight,
          plannedDistanceKm: route.totalDistanceKm ?? null,
          plannedDurationMin: route.totalDurationMin ?? null,
        });
      }

      return {
        message: `Đã khởi tạo ${createdTrips.length} chuyến xe và điều phối ${allOrderIds.length} đơn hàng theo lộ trình tối ưu Google OR-Tools`,
        totalTripsCreated: createdTrips.length,
        totalOrdersDispatched: allOrderIds.length,
        createdTrips,
      };
    });
  }
}
