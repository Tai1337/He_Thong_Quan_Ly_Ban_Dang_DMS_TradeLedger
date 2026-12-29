import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import prisma from '../../prisma/prisma.client';
import {
  SalesOrderRepository,
  SalesOrderFilterParams,
} from './sales-order.repository';
import { PromotionService } from '../promotion/promotion.service';
import {
  isAllDistributor,
  parsePositiveBigInt,
} from '../../common/utils/request-scope.util';

export interface CreateSalesOrderDto {
  retailerId: string | number | bigint;
  warehouseId: string | number | bigint;
  orderType?: string;
  items: Array<{
    productId: string | number | bigint;
    quantity?: number;
    orderedQuantity?: number;
    unitPrice?: number;
    isPromotion?: boolean;
  }>;
  notes?: string;
  orderDate?: string | Date;
  expectedDeliveryDate?: string | Date;
}

export interface InvoiceDataDto {
  vatRate?: number;
  dueDate?: string | Date;
}

export interface PaymentDataDto {
  amount: number;
  paymentMethod?: string;
  paymentDate?: string | Date;
  note?: string;
}

@Injectable()
export class SalesOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly salesOrderRepo: SalesOrderRepository,
    @Optional() private readonly promotionService?: PromotionService,
  ) {}

  private isAllDistributor(distributorId: unknown): boolean {
    return isAllDistributor(distributorId);
  }

  private parsePositiveBigInt(raw: unknown, fieldName: string): bigint {
    return parsePositiveBigInt(raw, fieldName);
  }

  private buildDistributorWhere(distributorId?: unknown): { distributorId?: bigint } {
    if (this.isAllDistributor(distributorId)) return {};
    return { distributorId: this.parsePositiveBigInt(distributorId, 'distributorId') };
  }

  private async loadAvailableStockMap(
    pairs: Array<{ productId: string | number | bigint; warehouseId: string | number | bigint }>,
  ): Promise<Map<string, number>> {
    if (!pairs || pairs.length === 0) return new Map();

    const uniquePairsMap = new Map<string, { productId: string | number | bigint; warehouseId: string | number | bigint }>();
    for (const pair of pairs) {
      if (pair.warehouseId === undefined || pair.warehouseId === null) continue;
      if (pair.productId === undefined || pair.productId === null) continue;
      const key = `${pair.warehouseId}_${pair.productId}`;
      if (!uniquePairsMap.has(key)) {
        uniquePairsMap.set(key, pair);
      }
    }

    const uniquePairs = Array.from(uniquePairsMap.values());
    if (uniquePairs.length === 0) return new Map();

    if (typeof this.salesOrderRepo.getBulkAvailableStock === 'function') {
      return this.salesOrderRepo.getBulkAvailableStock(uniquePairs);
    }

    const stockMap = new Map<string, number>();
    await Promise.all(
      uniquePairs.map(async (pair) => {
        const avail = await this.salesOrderRepo.getTotalAvailableStock(
          pair.productId,
          pair.warehouseId,
        );
        stockMap.set(`${pair.warehouseId}_${pair.productId}`, avail);
      }),
    );
    return stockMap;
  }

  private async reserveFefoLotsForItem(
    tx: any,
    salesOrderItemId: bigint,
    validLots: Array<{ lot: any; available: number }>,
    requiredQty: number,
  ) {
    let remainingQty = requiredQty;
    for (const { lot, available } of validLots) {
      if (remainingQty <= 0) break;
      const allocateQty = Math.min(available, remainingQty);

      await tx.salesOrderItemAllocation.create({
        data: {
          salesOrderItemId,
          lotId: lot.id,
          quantity: allocateQty,
        },
      });

      await tx.stockBalance.update({
        where: { lotId: lot.id },
        data: {
          quantityReserved: {
            increment: allocateQty,
          },
        },
      });

      remainingQty -= allocateQty;
    }
  }

  private async findEditableOrderOrThrow(
    tx: any,
    parsedOrderId: bigint,
    distWhere: { distributorId?: bigint },
    actionVerb: string,
  ) {
    const order = await tx.salesOrder.findFirst({
      where: {
        id: parsedOrderId,
        ...distWhere,
      },
    });

    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');

    if (order.deliveryTripId) {
      throw new BadRequestException(
        'Đơn hàng đã được gán vào chuyến xe giao hàng, không thể chỉnh sửa!',
      );
    }

    if (order.status !== 'PENDING' && order.status !== 'SUBMITTED' && order.status !== 'ALLOCATED') {
      throw new BadRequestException(
        `Chỉ ${actionVerb} khi đơn hàng ở trạng thái "Chờ duyệt" hoặc "Chờ giao" (chưa gán chuyến xe)`,
      );
    }

    return order;
  }

  /**
   * Lấy danh sách đơn hàng kèm KPIs và kiểm tra tồn kho
   */
  async getSalesOrdersWithKPIs(distributorId: string | number | bigint, filters: SalesOrderFilterParams = {}) {
    const stockFilter = (filters as any).stockFilter || 'all';
    const hasStockFilter = stockFilter === 'enough' || stockFilter === 'shortage';
    const rawPage = Number.parseInt(String(filters.page ?? 1), 10);
    const rawLimit = Number.parseInt(String(filters.limit ?? 10), 10);
    const pageNum = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const limitNum =
      Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 1000) : 10;

    const queryFilters = hasStockFilter
      ? { ...filters, page: 1, limit: 1000, projection: 'list' as const }
      : { ...filters, page: pageNum, limit: limitNum, projection: 'list' as const };

    const fetchUnclosedSummary = async () => {
      if (typeof this.salesOrderRepo.getUnclosedOrdersSummary === 'function') {
        return this.salesOrderRepo.getUnclosedOrdersSummary(distributorId);
      }
      const unclosedWhere: any = {
        status: { in: ['DELIVERED', 'INVOICED'] },
        ...this.buildDistributorWhere(distributorId),
      };
      const unclosedOrdersList = await this.prisma.salesOrder.findMany({
        where: unclosedWhere,
        include: { items: true, invoice: true },
      });
      const amount = unclosedOrdersList.reduce((sum: number, o: any) => {
        if (o.invoice) return sum + Number(o.invoice.totalAmount);
        return (
          sum +
          (o.items || []).reduce(
            (s: number, it: any) => s + Number(it.quantity) * Number(it.unitPrice),
            0,
          )
        );
      }, 0);
      return { count: unclosedOrdersList.length, amount };
    };

    const [{ orders, total }, unclosedSummary] = await Promise.all([
      this.salesOrderRepo.findSalesOrdersByDistributor(distributorId, queryFilters),
      fetchUnclosedSummary(),
    ]);

    const stockPairs: Array<{ productId: any; warehouseId: any }> = [];
    for (const order of orders) {
      if (order.status !== 'PENDING' && order.status !== 'SUBMITTED') continue;
      for (const item of order.items || []) {
        if (Number(item.quantity) <= 0) continue;
        stockPairs.push({ productId: item.productId, warehouseId: order.warehouseId });
      }
    }

    const stockMap = await this.loadAvailableStockMap(stockPairs);

    let totalAmount = 0;
    let totalDiscount = 0;

    const formattedOrders = orders.map((order: any) => {
      const expectedDate = new Date(order.createdAt);
      expectedDate.setDate(expectedDate.getDate() + 1);

      let orderTotal = 0;
      let isShortage = false;

      if (order.invoice) {
        orderTotal = Number(order.invoice.totalAmount);
      } else if (order.items && order.items.length > 0) {
        orderTotal = order.items.reduce(
          (sum: number, item: any) => sum + Number(item.quantity) * Number(item.unitPrice),
          0,
        );
      }

      if (order.status === 'PENDING' || order.status === 'SUBMITTED') {
        const requiredByProduct: Record<string, number> = {};
        for (const item of order.items || []) {
          const qty = Number(item.quantity);
          if (qty <= 0) continue;
          const prodId = item.productId.toString();
          requiredByProduct[prodId] = (requiredByProduct[prodId] || 0) + qty;
        }
        for (const [prodId, reqQty] of Object.entries(requiredByProduct)) {
          const available = stockMap.get(`${order.warehouseId}_${prodId}`) ?? 0;
          if (reqQty > available) {
            isShortage = true;
          }
        }
      } else if (order.status === 'ALLOCATED') {
        for (const item of order.items || []) {
          const qty = Number(item.quantity);
          if (qty <= 0) continue;
          const allocatedQty = (item.allocations || []).reduce(
            (s: number, a: any) => s + Number(a.quantity),
            0,
          );
          if (allocatedQty < qty) {
            isShortage = true;
          }
        }
      }

      const orderDiscount = (order.items || []).reduce(
        (s: number, it: any) => s + (Number(it.discountAmount) || 0),
        0,
      );
      const hasPromotion = (order.items || []).some((it: any) => it.isPromotion);
      const freeGiftsCount = (order.items || [])
        .filter((it: any) => it.isPromotion)
        .reduce((s: number, it: any) => s + (Number(it.quantity) || 0), 0);
      const payableAmount = Math.max(0, orderTotal - orderDiscount);
      totalAmount += payableAmount;
      totalDiscount += orderDiscount;

      return {
        id: order.id.toString(),
        orderCode: order.orderCode,
        retailerId: order.retailerId.toString(),
        retailerCode: order.retailer?.code || '',
        retailerName: order.retailer?.name || '',
        address: order.retailer?.address || '',
        phone: order.retailer?.phone || '',
        warehouseId: order.warehouseId.toString(),
        warehouseName: order.warehouse?.name || '',
        vnbhCode: order.createdBy?.username || 'N/A',
        vnbhName: order.createdBy?.fullName || 'Chưa phân bổ',
        createdAt: order.createdAt.toISOString(),
        expectedDate: expectedDate.toISOString(),
        truckCode: order.deliveryTrip?.tripCode || 'Chưa điều phối',
        tripId: order.deliveryTripId ? order.deliveryTripId.toString() : null,
        driverName: order.deliveryTrip?.driver?.fullName || '',
        status: order.status,
        stockStatus: isShortage ? 'Thiếu tồn' : 'Đủ tồn',
        isShortage,
        totalAmount: payableAmount,
        rawTotalAmount: orderTotal,
        discount: orderDiscount,
        hasPromotion,
        freeGiftsCount,
        itemCount: order.items?.length || 0,
        orderType: order.orderType,
      };
    });

    const unclosedOrdersCount = unclosedSummary.count;
    const unclosedOrdersAmount = unclosedSummary.amount;

    let filteredData = formattedOrders;
    if (stockFilter === 'enough') {
      filteredData = formattedOrders.filter((o) => !o.isShortage);
    } else if (stockFilter === 'shortage') {
      filteredData = formattedOrders.filter((o) => o.isShortage);
    }

    const effectiveTotal = hasStockFilter ? filteredData.length : total;
    const pagedData = hasStockFilter
      ? filteredData.slice((pageNum - 1) * limitNum, pageNum * limitNum)
      : filteredData;

    return {
      data: pagedData,
      kpis: {
        totalOrders: total,
        totalAmount,
        totalDiscount,
        totalOrderValue: totalAmount - totalDiscount,
        totalTons: (totalAmount / 50000000).toFixed(4),
        totalCbm: (totalAmount / 30000000).toFixed(4),
        unclosedOrdersCount,
        unclosedOrdersAmount,
      },
      pagination: {
        total: effectiveTotal,
        page: pageNum,
        limit: limitNum,
      },
    };
  }

  /**
   * Lấy chi tiết đơn hàng theo ID
   */
  async getOrderDetail(id: string | number | bigint, distributorId?: string | number | bigint) {
    const order = await this.salesOrderRepo.findSalesOrderById(id, distributorId);
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập');
    }

    const expectedDate = new Date(order.createdAt);
    expectedDate.setDate(expectedDate.getDate() + 1);

    let totalAmount = 0;
    const totalReqByProd = new Map<string, number>();
    for (const item of order.items || []) {
      const pid = item.productId.toString();
      totalReqByProd.set(pid, (totalReqByProd.get(pid) || 0) + Number(item.quantity || 0));
    }

    const stockMap = await this.loadAvailableStockMap(
      (order.items || []).map((item: any) => ({
        productId: item.productId,
        warehouseId: order.warehouseId,
      })),
    );

    const items = (order.items || []).map((item: any) => {
      const qty = Number(item.quantity);
      const price = Number(item.unitPrice);
      const lineTotal = qty * price;
      totalAmount += lineTotal;

      const availableStock = stockMap.get(`${order.warehouseId}_${item.productId}`) ?? 0;
      const totalProdQty = totalReqByProd.get(item.productId.toString()) ?? qty;

      const allocations = (item.allocations || []).map((alloc: any) => ({
        id: alloc.id.toString(),
        lotId: alloc.lotId.toString(),
        lotNumber: alloc.stockLot?.lotNumber || 'N/A',
        expiryDate: alloc.stockLot?.expiryDate,
        manufactureDate: alloc.stockLot?.manufactureDate,
        quantity: Number(alloc.quantity),
      }));

      const isPromo = Boolean(item.isPromotion);
      const itemDiscount = Number(item.discountAmount) || 0;

      return {
        id: item.id.toString(),
        productId: item.productId.toString(),
        productSku: item.product?.sku || '',
        productName: item.product?.name || '',
        unit: item.product?.unit || 'THÙNG',
        quantity: qty,
        unitPrice: price,
        totalAmount: lineTotal,
        isPromotion: isPromo,
        appliedPromotionId: item.appliedPromotionId ? item.appliedPromotionId.toString() : null,
        promotionName: item.appliedPromotion?.name || null,
        discountAmount: itemDiscount,
        availableStock,
        isShortage: totalProdQty > availableStock || qty > availableStock,
        allocations,
      };
    });

    const totalDiscountAmount = items.reduce((sum, it) => sum + (Number(it.discountAmount) || 0), 0);
    const finalAmount = Math.max(0, totalAmount - totalDiscountAmount);
    const freeItemsCount = items.filter(it => it.isPromotion).reduce((sum, it) => sum + it.quantity, 0);

    const statusHistory = (order.statusHistory || []).map((h: any) => ({
      id: h.id.toString(),
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      changedBy: h.changedBy?.fullName || h.changedBy?.username || 'Hệ thống',
      changedAt: h.changedAt,
      reason: h.reason || '',
      notes: h.notes || '',
    }));

    return {
      id: order.id.toString(),
      orderCode: order.orderCode,
      distributorId: order.distributorId.toString(),
      warehouseId: order.warehouseId.toString(),
      warehouseName: order.warehouse?.name || '',
      retailerId: order.retailerId.toString(),
      retailerCode: order.retailer?.code || '',
      retailerName: order.retailer?.name || '',
      retailerPhone: order.retailer?.phone || '',
      retailerAddress: order.retailer?.address || '',
      retailerLatitude: order.retailer?.latitude ? Number(order.retailer.latitude) : null,
      retailerLongitude: order.retailer?.longitude ? Number(order.retailer.longitude) : null,

      vnbhCode: order.createdBy?.username || '',
      vnbhName: order.createdBy?.fullName || '',
      deliveryNotes: order.deliveryNotes || '',
      createdAt: order.createdAt,
      expectedDate,
      status: order.status,
      orderType: order.orderType,
      deliveryTrip: order.deliveryTrip
        ? {
            id: order.deliveryTrip.id.toString(),
            tripCode: order.deliveryTrip.tripCode,
            driverName: order.deliveryTrip.driver?.fullName || '',
            driverPhone: order.deliveryTrip.driver?.phone || '',
            status: order.deliveryTrip.status,
          }
        : null,
      totalAmount,
      totalDiscountAmount,
      finalAmount,
      freeItemsCount,
      items,
      statusHistory,
    };
  }

  /**
   * Xác nhận đơn hàng & Phân bổ tồn kho theo quy tắc FEFO
   */
  async confirmOrder(
    orderId: string | number | bigint,
    distributorId?: string | number | bigint,
    changedById?: string | number | bigint,
  ) {
    const parsedOrderId = this.parsePositiveBigInt(orderId, 'id');
    const distWhere = this.buildDistributorWhere(distributorId);

    return this.prisma.$transaction(async (tx: any) => {
      const order = await tx.salesOrder.findFirst({
        where: {
          id: parsedOrderId,
          ...distWhere,
        },
        include: {
          items: {
            include: { product: true },
          },
        },
      });

      if (!order) {
        throw new NotFoundException('Đơn hàng không tồn tại hoặc không thuộc quyền quản lý');
      }

      if (order.status !== 'PENDING' && order.status !== 'SUBMITTED') {
        throw new BadRequestException(
          `Đơn hàng đang ở trạng thái "${order.status}", chỉ có thể xác nhận đơn ở trạng thái "Chờ duyệt" (PENDING hoặc SUBMITTED)`,
        );
      }

      if (!order.items || order.items.length === 0) {
        throw new BadRequestException('Đơn hàng không có sản phẩm để xác nhận');
      }

      const now = new Date();
      now.setHours(0, 0, 0, 0);

      // Kiểm tra tổng tồn khả dụng theo từng productId (gộp cả hàng bán & quà tặng) trước khi phân bổ
      const totalRequiredByProduct = new Map<string, { product: any; requiredQty: number }>();
      for (const item of order.items) {
        const qty = Number(item.quantity);
        if (qty <= 0) continue;
        const pid = item.productId.toString();
        const prev = totalRequiredByProduct.get(pid);
        if (prev) {
          prev.requiredQty += qty;
        } else {
          totalRequiredByProduct.set(pid, { product: item.product, requiredQty: qty });
        }
      }

      if (totalRequiredByProduct.size === 0) {
        throw new BadRequestException(
          'Đơn hàng không có sản phẩm nào có số lượng > 0 để phân bổ lô. Vui lòng thêm sản phẩm hoặc huỷ đơn hàng này.',
        );
      }

      // Helper loại trừ phần tồn đang đặt tại Khu Cách Ly (QUARANTINE) và Khu KM/POSM (trừ hàng KM)
      const calcZoneSellableAvailable = (lot: any, allowPromoZone: boolean) => {
        const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
        const reserved = Number(lot.stockBalance?.quantityReserved || 0);
        let blockedQty = 0;
        for (const ps of lot.palletSlotStocks || []) {
          const purpose = ps.palletSlot?.zone?.zonePurpose;
          if (purpose === 'QUARANTINE' || (!allowPromoZone && purpose === 'PROMO_POSM')) {
            blockedQty += Number(ps.quantity || 0);
          }
        }
        return Math.max(0, onHand - reserved - blockedQty);
      };

      for (const [pid, req] of totalRequiredByProduct.entries()) {
        const lotsForCheck = await tx.stockLot.findMany({
          where: {
            productId: BigInt(pid),
            warehouseId: order.warehouseId,
            status: 'GOOD',
            OR: [{ expiryDate: null }, { expiryDate: { gte: now } }],
          },
          include: {
            stockBalance: true,
            palletSlotStocks: {
              where: { quantity: { gt: 0 } },
              include: { palletSlot: { select: { zone: { select: { zonePurpose: true } } } } },
            },
          },
        });
        const totalAvailForProd = lotsForCheck.reduce(
          (sum: number, lot: any) => sum + calcZoneSellableAvailable(lot, true),
          0,
        );
        if (totalAvailForProd < req.requiredQty) {
          throw new BadRequestException(
            `Không thể xác nhận đơn hàng: Sản phẩm "${req.product?.name || 'SP'}" (SKU: ${req.product?.sku || ''}) không đủ tồn kho khả dụng (Cần: ${req.requiredQty}, Tồn khả dụng: ${totalAvailForProd}, Thiếu: ${req.requiredQty - totalAvailForProd}).`,
          );
        }
      }

      let validItemsToAllocate = 0;

      for (const item of order.items) {
        const requiredQty = Number(item.quantity);
        if (requiredQty <= 0) continue;
        validItemsToAllocate++;

        const lots = await tx.stockLot.findMany({
          where: {
            productId: item.productId,
            warehouseId: order.warehouseId,
            status: 'GOOD',
            warehouse: { type: 'SALES' },
            OR: [{ expiryDate: null }, { expiryDate: { gte: now } }],
          },
          include: {
            stockBalance: true,
            palletSlotStocks: {
              where: { quantity: { gt: 0 } },
              include: { palletSlot: { select: { zone: { select: { zonePurpose: true } } } } },
            },
          },
          orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
        });

        // Pessimistic row-level lock (SELECT ... FOR UPDATE) chống 2 NVBH bán trùng tồn ảo cùng lúc
        if (lots.length > 0) {
          const lotIdsCsv = lots.map((l: any) => BigInt(l.id).toString()).join(',');
          const lockedBalances: Array<{
            lot_id: bigint;
            quantity_on_hand: any;
            quantity_reserved: any;
          }> = await tx.$queryRawUnsafe(
            `SELECT lot_id, quantity_on_hand, quantity_reserved FROM stock_balances WHERE lot_id IN (${lotIdsCsv}) FOR UPDATE`,
          );
          const lockedMap = new Map(
            lockedBalances.map((b) => [b.lot_id.toString(), b]),
          );
          for (const lot of lots) {
            const locked = lockedMap.get(lot.id.toString());
            if (locked && lot.stockBalance) {
              lot.stockBalance.quantityOnHand = locked.quantity_on_hand;
              lot.stockBalance.quantityReserved = locked.quantity_reserved;
            }
          }
        }

        let totalAvailable = 0;
        const validLots: any[] = [];
        for (const lot of lots) {
          const available = calcZoneSellableAvailable(lot, Boolean(item.isPromotion));
          if (available > 0) {
            validLots.push({ lot, available });
            totalAvailable += available;
          }
        }

        if (totalAvailable < requiredQty) {
          throw new BadRequestException(
            `Sản phẩm "${item.product.name}" (SKU: ${item.product.sku}) không đủ tồn kho khả dụng để xác nhận đơn. Yêu cầu: ${requiredQty}, Tồn khả dụng hiện tại: ${totalAvailable}. Vui lòng rà soát điều chỉnh qua RPT005 hoặc nhập thêm hàng!`,
          );
        }

        await this.reserveFefoLotsForItem(tx, item.id, validLots, requiredQty);
      }

      if (validItemsToAllocate === 0) {
        throw new BadRequestException(
          'Đơn hàng không có sản phẩm nào có số lượng > 0 để phân bổ lô. Vui lòng thêm sản phẩm hoặc huỷ đơn hàng này.',
        );
      }

      await tx.salesOrder.update({
        where: { id: order.id },
        data: { status: 'ALLOCATED' },
      });

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: order.status,
          toStatus: 'ALLOCATED',
          changedById: changedById ? BigInt(changedById) : null,
          notes: 'Xác nhận đơn và tự động phân bổ lô theo FEFO (giữ chỗ Reserved Stock)',
        },
      });

      return {
        success: true,
        message: 'Xác nhận đơn hàng và phân bổ lô thành công',
        orderId: order.id.toString(),
        status: 'ALLOCATED',
      };
    });
  }

  /**
   * Xác nhận hàng loạt nhiều đơn hàng
   */
  async bulkConfirmOrders(
    orderIds: (string | number | bigint)[],
    distributorId?: string | number | bigint,
    changedById?: string | number | bigint,
  ) {
    if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất một đơn hàng để xác nhận');
    }
    orderIds.forEach((id) => this.parsePositiveBigInt(id, 'orderId'));

    const results: { success: any[]; failed: any[] } = {
      success: [],
      failed: [],
    };

    for (const id of orderIds) {
      try {
        await this.confirmOrder(id, distributorId, changedById);
        results.success.push(id);
      } catch (err: any) {
        results.failed.push({
          id,
          error: err.message,
        });
      }
    }

    return {
      total: orderIds.length,
      successCount: results.success.length,
      failedCount: results.failed.length,
      results,
    };
  }

  /**
   * Huỷ đơn hàng bán & Hoàn trả tồn kho đã giữ chỗ (Reserved Stock)
   */
  async cancelOrder(
    orderId: string | number | bigint,
    distributorId?: string | number | bigint,
    changedById?: string | number | bigint,
    reason: string = '',
  ) {
    if (!reason || !reason.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do huỷ đơn hàng');
    }
    const parsedOrderId = this.parsePositiveBigInt(orderId, 'id');
    const distWhere = this.buildDistributorWhere(distributorId);

    return this.prisma.$transaction(async (tx: any) => {
      const order = await tx.salesOrder.findFirst({
        where: {
          id: parsedOrderId,
          ...distWhere,
        },
        include: {
          items: {
            include: {
              allocations: true,
            },
          },
        },
      });

      if (!order) {
        throw new NotFoundException('Đơn hàng không tồn tại hoặc không thuộc quyền quản lý');
      }

      if (order.status !== 'PENDING' && order.status !== 'ALLOCATED') {
        throw new BadRequestException(
          `Không thể huỷ đơn hàng đang ở trạng thái "${order.status}". Chỉ được huỷ khi chưa bàn giao xe (Đã gửi đơn hoặc Chờ giao)`,
        );
      }

      if (order.status === 'ALLOCATED') {
        for (const item of order.items) {
          for (const alloc of item.allocations || []) {
            await tx.stockBalance.update({
              where: { lotId: alloc.lotId },
              data: {
                quantityReserved: {
                  decrement: alloc.quantity,
                },
              },
            });
          }
          await tx.salesOrderItemAllocation.deleteMany({
            where: { salesOrderItemId: item.id },
          });
        }
      }

      await tx.salesOrder.update({
        where: { id: order.id },
        data: { status: 'CANCELLED' },
      });

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: order.status,
          toStatus: 'CANCELLED',
          changedById: changedById ? BigInt(changedById) : null,
          reason: reason.trim(),
          notes: `Huỷ đơn hàng: ${reason.trim()}`,
        },
      });

      return {
        success: true,
        message: 'Huỷ đơn hàng thành công và đã hoàn trả tồn kho giữ chỗ',
        orderId: order.id.toString(),
        status: 'CANCELLED',
      };
    });
  }

  /**
   * Gán chuyến xe giao hàng (ALLOCATED -> SHIPPED)
   */
  async assignDeliveryTrip(
    orderId: string | number | bigint,
    distributorId?: string | number | bigint,
    tripId?: string | number | bigint,
    changedById?: string | number | bigint,
  ) {
    if (!tripId) {
      throw new BadRequestException('Vui lòng chọn chuyến xe giao hàng');
    }
    const parsedOrderId = this.parsePositiveBigInt(orderId, 'id');
    const parsedTripId = this.parsePositiveBigInt(tripId, 'tripId');
    const distWhere = this.buildDistributorWhere(distributorId);

    return this.prisma.$transaction(async (tx: any) => {
      const order = await tx.salesOrder.findFirst({
        where: {
          id: parsedOrderId,
          ...distWhere,
        },
      });

      if (!order) {
        throw new NotFoundException('Không tìm thấy đơn hàng');
      }

      if (order.status !== 'ALLOCATED') {
        throw new BadRequestException(
          `Chỉ có thể gán chuyến xe cho đơn hàng ở trạng thái "Chờ giao" (ALLOCATED). Trạng thái hiện tại: ${order.status}`,
        );
      }

      const trip = await tx.deliveryTrip.findUnique({
        where: { id: parsedTripId },
        include: { driver: true },
      });

      if (!trip) {
        throw new NotFoundException('Chuyến xe không tồn tại');
      }
      if (
        trip.distributorId !== undefined &&
        order.distributorId !== undefined &&
        BigInt(trip.distributorId) !== BigInt(order.distributorId)
      ) {
        throw new BadRequestException('Chuyến xe không thuộc cùng Nhà phân phối với đơn hàng');
      }

      await tx.salesOrder.update({
        where: { id: order.id },
        data: {
          deliveryTripId: trip.id,
          status: 'SHIPPED',
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: 'ALLOCATED',
          toStatus: 'SHIPPED',
          changedById: changedById ? BigInt(changedById) : null,
          notes: `Gán vào chuyến xe [${trip.tripCode}] - Tài xế: ${trip.driver?.fullName || 'Chưa gán'}`,
        },
      });

      return {
        success: true,
        message: `Đã gán đơn hàng vào chuyến xe ${trip.tripCode} và chuyển sang Đang giao`,
        orderId: order.id.toString(),
        status: 'SHIPPED',
      };
    });
  }

  /**
   * Xác nhận giao hàng thành công (SHIPPED -> DELIVERED)
   */
  async confirmDelivery(
    orderId: string | number | bigint,
    distributorId?: string | number | bigint,
    changedById?: string | number | bigint,
    isSuccess: boolean = true,
    note: string = '',
  ) {
    const parsedOrderId = this.parsePositiveBigInt(orderId, 'id');
    const distWhere = this.buildDistributorWhere(distributorId);

    return this.prisma.$transaction(async (tx: any) => {
      const order = await tx.salesOrder.findFirst({
        where: {
          id: parsedOrderId,
          ...distWhere,
        },
        include: {
          items: {
            include: {
              allocations: true,
              product: true,
            },
          },
        },
      });

      if (!order) {
        throw new NotFoundException('Không tìm thấy đơn hàng');
      }

      if (order.status !== 'SHIPPED') {
        throw new BadRequestException(
          `Chỉ có thể xác nhận giao hàng cho đơn đang ở trạng thái "Đang giao" (SHIPPED). Trạng thái hiện tại: ${order.status}`,
        );
      }

      if (!isSuccess) {
        await tx.salesOrder.update({
          where: { id: order.id },
          data: {
            status: 'ALLOCATED',
            deliveryTripId: null,
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            salesOrderId: order.id,
            fromStatus: 'SHIPPED',
            toStatus: 'ALLOCATED',
            changedById: changedById ? BigInt(changedById) : null,
            notes: `Giao hàng thất bại: ${note || 'Khách hàng không nhận hàng'}`,
          },
        });

        return {
          success: true,
          message: 'Đã cập nhật giao hàng thất bại, hoàn về Chờ giao',
          status: 'ALLOCATED',
        };
      }

      for (const item of order.items) {
        const allocations = item.allocations || [];
        if (allocations.length > 0) {
          for (const alloc of allocations) {
            const qty = Number(alloc.quantity);

            await tx.stockBalance.update({
              where: { lotId: alloc.lotId },
              data: {
                quantityOnHand: { decrement: qty },
                quantityReserved: { decrement: qty },
              },
            });

            const txnCode = `TXN-OUT-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
            await tx.inventoryTransaction.create({
              data: {
                transactionCode: txnCode,
                direction: 'OUT',
                lotId: alloc.lotId,
                warehouseId: order.warehouseId,
                quantity: qty,
                unitPrice: item.unitPrice,
                referenceType: 'SALES_ORDER',
                referenceId: order.id,
                createdById: changedById ? BigInt(changedById) : null,
              },
            });
          }
        } else {
          const itemQty = Number(item.quantity) || 0;
          if (itemQty > 0) {
            let fallbackLot = await tx.stockLot.findFirst({
              where: { productId: item.productId, warehouseId: order.warehouseId },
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
              await tx.stockBalance.create({
                data: { lotId: fallbackLot.id, quantityOnHand: 0, quantityReserved: 0 },
              });
            } else {
              const bal = await tx.stockBalance.findUnique({ where: { lotId: fallbackLot.id } });
              if (bal) {
                await tx.stockBalance.update({
                  where: { lotId: fallbackLot.id },
                  data: { quantityOnHand: Math.max(0, Number(bal.quantityOnHand) - itemQty) },
                });
              }
            }
            await tx.inventoryTransaction.create({
              data: {
                transactionCode: `TXN-OUT-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
                direction: 'OUT',
                lotId: fallbackLot.id,
                warehouseId: order.warehouseId,
                quantity: itemQty,
                unitPrice: item.unitPrice,
                referenceType: 'SALES_ORDER',
                referenceId: order.id,
                createdById: changedById ? BigInt(changedById) : null,
              },
            });
          }
        }
      }

      await tx.salesOrder.update({
        where: { id: order.id },
        data: { status: 'DELIVERED' },
      });

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: 'SHIPPED',
          toStatus: 'DELIVERED',
          changedById: changedById ? BigInt(changedById) : null,
          notes: 'Xác nhận giao hàng thành công đến đại lý / điểm bán',
        },
      });

      return {
        success: true,
        message: 'Xác nhận giao hàng thành công và đã xuất kho vật lý',
        orderId: order.id.toString(),
        status: 'DELIVERED',
      };
    });
  }

  /**
   * Đóng đơn hàng sau khi đối soát (DELIVERED -> PAID)
   */
  async closeOrder(
    orderId: string | number | bigint,
    distributorId?: string | number | bigint,
    changedById?: string | number | bigint,
  ) {
    const parsedOrderId = this.parsePositiveBigInt(orderId, 'id');
    const distWhere = this.buildDistributorWhere(distributorId);

    const order = await this.prisma.salesOrder.findFirst({
      where: {
        id: parsedOrderId,
        ...distWhere,
      },
    });

    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }

    if (order.status !== 'DELIVERED') {
      throw new BadRequestException(
        `Chỉ có thể đóng đơn hàng khi đã ở trạng thái "Đã giao" (DELIVERED). Trạng thái hiện tại: ${order.status}`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.salesOrder.update({
        where: { id: order.id },
        data: { status: 'PAID' },
      }),
      this.prisma.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: 'DELIVERED',
          toStatus: 'PAID',
          changedById: changedById ? BigInt(changedById) : null,
          notes: 'Đối soát công nợ / thanh toán hoàn tất - Đóng đơn hàng',
        },
      }),
    ]);

    return {
      success: true,
      message: 'Đã đóng đơn hàng thành công',
      orderId: order.id.toString(),
      status: 'PAID',
    };
  }

  /**
   * Tái phân bổ lô hàng theo FEFO cho đơn hàng
   */
  private async reallocateLotsForOrder(tx: any, orderId: any) {
    const order = await tx.salesOrder.findUnique({
      where: { id: BigInt(orderId) },
      include: {
        items: {
          include: {
            product: true,
            allocations: true,
          },
        },
      },
    });

    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');

    for (const item of order.items) {
      for (const alloc of item.allocations || []) {
        await tx.stockBalance.update({
          where: { lotId: alloc.lotId },
          data: {
            quantityReserved: {
              decrement: alloc.quantity,
            },
          },
        });
      }
      await tx.salesOrderItemAllocation.deleteMany({
        where: { salesOrderItemId: item.id },
      });
    }

    const now = new Date();
    now.setHours(0, 0, 0, 0);

    for (const item of order.items) {
      const requiredQty = Number(item.quantity);
      if (requiredQty <= 0) continue;

      const lots = await tx.stockLot.findMany({
        where: {
          productId: item.productId,
          warehouseId: order.warehouseId,
          status: 'GOOD',
          OR: [{ expiryDate: null }, { expiryDate: { gte: now } }],
        },
        include: { stockBalance: true },
        orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
      });

      let totalAvailable = 0;
      const validLots: any[] = [];
      for (const lot of lots) {
        const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
        const reserved = Number(lot.stockBalance?.quantityReserved || 0);
        const available = Math.max(0, onHand - reserved);
        if (available > 0) {
          validLots.push({ lot, available });
          totalAvailable += available;
        }
      }

      if (totalAvailable < requiredQty) {
        throw new BadRequestException(
          `Sản phẩm "${item.product.name}" (SKU: ${item.product.sku}) không đủ tồn kho khả dụng để phân bổ. Yêu cầu: ${requiredQty}, Tồn khả dụng hiện tại: ${totalAvailable}`,
        );
      }

      await this.reserveFefoLotsForItem(tx, item.id, validLots, requiredQty);
    }
  }

  /**
   * Chỉnh sửa số lượng sản phẩm trên đơn hàng
   */
  async updateOrderItemQuantity(
    orderId: string | number | bigint,
    itemId: string | number | bigint,
    newQuantity: number | string,
    distributorId?: string | number | bigint,
    changedById?: string | number | bigint,
    reason: string = '',
  ) {
    const parsedOrderId = this.parsePositiveBigInt(orderId, 'id');
    const parsedItemId = this.parsePositiveBigInt(itemId, 'itemId');
    const distWhere = this.buildDistributorWhere(distributorId);
    const qty = Number(newQuantity);
    if (!Number.isFinite(qty) || qty < 0) {
      throw new BadRequestException('Số lượng sản phẩm không hợp lệ (phải từ 0 trở lên)');
    }

    return this.prisma.$transaction(async (tx: any) => {
      const order = await this.findEditableOrderOrThrow(
        tx,
        parsedOrderId,
        distWhere,
        'được chỉnh sửa số lượng',
      );

      const item = await tx.salesOrderItem.findUnique({
        where: { id: parsedItemId },
        include: { product: true },
      });

      if (!item) throw new NotFoundException('Không tìm thấy dòng sản phẩm trong đơn');

      const oldQty = Number(item.quantity);

      await tx.salesOrderItem.update({
        where: { id: item.id },
        data: { quantity: qty },
      });

      if (order.status === 'ALLOCATED') {
        await this.reallocateLotsForOrder(tx, order.id);
      }

      const noteText =
        qty === 0
          ? `Điều chỉnh số lượng SP [${item.product.name}] từ ${oldQty} về 0 (Cắt giảm do hết tồn kho). Lý do: ${reason || 'Hết hàng'}`
          : `Điều chỉnh số lượng SP [${item.product.name}] từ ${oldQty} thành ${qty}. Lý do: ${reason || 'Kế toán điều chỉnh số lượng'}`;

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: order.status,
          toStatus: order.status,
          changedById: changedById ? BigInt(changedById) : null,
          notes: noteText,
        },
      });

      return {
        success: true,
        message: qty === 0 ? 'Đã cắt giảm số lượng sản phẩm về 0 thành công' : 'Cập nhật số lượng sản phẩm thành công',
        oldQuantity: oldQty,
        newQuantity: qty,
      };
    });
  }

  /**
   * Tạo mới đơn đặt hàng bán
   */
  async createNewSalesOrder(
    orderData: CreateSalesOrderDto,
    distributorId: string | number | bigint,
    createdById?: string | number | bigint,
  ) {
    const { retailerId, warehouseId, orderType = 'LATER', items, notes, orderDate } = orderData || ({} as CreateSalesOrderDto);

    if (!retailerId) throw new BadRequestException('Vui lòng chọn khách hàng / đại lý');
    if (!warehouseId) throw new BadRequestException('Vui lòng chọn kho xuất hàng');
    if (!items || !Array.isArray(items) || items.length === 0) {
      throw new BadRequestException('Đơn hàng phải có ít nhất 1 sản phẩm');
    }

    const parsedDistributorId = this.parsePositiveBigInt(distributorId, 'distributorId');
    const parsedRetailerId = this.parsePositiveBigInt(retailerId, 'retailerId');
    const parsedWarehouseId = this.parsePositiveBigInt(warehouseId, 'warehouseId');

    const normalizedItems = items.map((it) => {
      const itAny = (it || {}) as any;
      if (!itAny.productId) {
        throw new BadRequestException('Thiếu mã sản phẩm (productId) trong đơn hàng');
      }
      const parsedProductId = this.parsePositiveBigInt(itAny.productId, 'productId');
      const rawQty = itAny.quantity ?? itAny.orderedQuantity;
      const qty = Number(rawQty);
      if (rawQty === undefined || rawQty === null || !Number.isFinite(qty) || qty <= 0) {
        throw new BadRequestException('Số lượng sản phẩm phải lớn hơn 0');
      }
      const isPromo = Boolean(itAny.isPromotion);
      const rawPrice = itAny.unitPrice;
      const price = rawPrice === undefined || rawPrice === null || rawPrice === '' ? 0 : Number(rawPrice);
      if (!Number.isFinite(price) || price < 0) {
        throw new BadRequestException('Đơn giá sản phẩm không hợp lệ');
      }
      const parsedPromoId =
        itAny.appliedPromotionId !== undefined &&
        itAny.appliedPromotionId !== null &&
        String(itAny.appliedPromotionId).trim() !== ''
          ? this.parsePositiveBigInt(itAny.appliedPromotionId, 'appliedPromotionId')
          : null;
      const discountAmount = Number(itAny.discountAmount ?? 0);
      if (!Number.isFinite(discountAmount) || discountAmount < 0) {
        throw new BadRequestException('Số tiền giảm giá không hợp lệ');
      }

      return {
        product: { connect: { id: parsedProductId } },
        quantity: qty,
        unitPrice: isPromo ? 0 : price,
        isPromotion: isPromo,
        ...(parsedPromoId
          ? { appliedPromotion: { connect: { id: parsedPromoId } } }
          : {}),
        discountAmount,
      };
    });

    const date = orderDate ? new Date(orderDate) : new Date();
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Ngày đặt hàng không hợp lệ');
    }
    const yyyymmdd = date.toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(10000 + Math.random() * 90000);
    const orderCode = `SO-${yyyymmdd}-${rand}`;

    return this.prisma.$transaction(async (tx: any) => {
      const order = await tx.salesOrder.create({
        data: {
          orderCode,
          distributorId: parsedDistributorId,
          warehouseId: parsedWarehouseId,
          retailerId: parsedRetailerId,
          orderType: orderType || 'LATER',
          status: 'PENDING',
          createdById: createdById ? BigInt(createdById) : null,
          createdAt: date,
          items: {
            create: normalizedItems,
          },
        },
        include: {
          retailer: true,
          items: { include: { product: true } },
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: null,
          toStatus: 'PENDING',
          changedById: createdById ? BigInt(createdById) : null,
          notes: `Tạo mới đơn đặt hàng bán (Biểu mẫu BH_BM1)${notes ? `. Ghi chú: ${notes}` : ''}`,
        },
      });

      return {
        success: true,
        message: 'Tạo đơn đặt hàng bán thành công',
        data: {
          id: order.id.toString(),
          orderCode: order.orderCode,
          status: order.status,
          totalAmount: order.items.reduce(
            (sum: number, it: any) => sum + Number(it.quantity) * Number(it.unitPrice),
            0,
          ),
        },
      };
    });
  }

  /**
   * Nộp đơn hàng để duyệt (PENDING -> SUBMITTED)
   */
  async submitOrder(
    orderId: string | number | bigint,
    distributorId?: string | number | bigint,
    changedById?: string | number | bigint,
  ) {
    const parsedOrderId = this.parsePositiveBigInt(orderId, 'id');
    const distWhere = this.buildDistributorWhere(distributorId);

    return this.prisma.$transaction(async (tx: any) => {
      const order = await tx.salesOrder.findFirst({
        where: {
          id: parsedOrderId,
          ...distWhere,
        },
      });

      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
      if (order.status !== 'PENDING') {
        throw new BadRequestException(
          `Chỉ có thể nộp duyệt đơn hàng ở trạng thái "Mới tạo" (PENDING). Trạng thái hiện tại: ${order.status}`,
        );
      }

      await tx.salesOrder.update({
        where: { id: order.id },
        data: { status: 'SUBMITTED' },
      });

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: 'PENDING',
          toStatus: 'SUBMITTED',
          changedById: changedById ? BigInt(changedById) : null,
          notes: 'Nhân viên bán hàng nộp đơn chờ thủ kho/kế toán xác nhận phân bổ',
        },
      });

      return {
        success: true,
        message: 'Nộp đơn hàng thành công, chuyển sang Chờ duyệt (SUBMITTED)',
        orderId: order.id.toString(),
        status: 'SUBMITTED',
      };
    });
  }

  /**
   * Hủy gán chuyến xe giao hàng (SHIPPED -> ALLOCATED)
   */
  async unassignDeliveryTrip(
    orderId: string | number | bigint,
    distributorId?: string | number | bigint,
    changedById?: string | number | bigint,
    reason: string = '',
  ) {
    const parsedOrderId = this.parsePositiveBigInt(orderId, 'id');
    const distWhere = this.buildDistributorWhere(distributorId);

    return this.prisma.$transaction(async (tx: any) => {
      const order = await tx.salesOrder.findFirst({
        where: {
          id: parsedOrderId,
          ...distWhere,
        },
        include: { deliveryTrip: true },
      });

      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
      if (order.status !== 'SHIPPED') {
        throw new BadRequestException(
          `Chỉ có thể huỷ gán chuyến xe cho đơn hàng đang ở trạng thái "Đang giao" (SHIPPED). Trạng thái hiện tại: ${order.status}`,
        );
      }

      const oldTripCode = order.deliveryTrip?.tripCode || '';

      await tx.salesOrder.update({
        where: { id: order.id },
        data: {
          deliveryTripId: null,
          status: 'ALLOCATED',
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: 'SHIPPED',
          toStatus: 'ALLOCATED',
          changedById: changedById ? BigInt(changedById) : null,
          reason: reason.trim() || 'Hủy gán chuyến xe',
          notes: `Hủy gán khỏi chuyến xe [${oldTripCode}], hoàn về Chờ giao (ALLOCATED)`,
        },
      });

      return {
        success: true,
        message: 'Đã gỡ đơn hàng khỏi chuyến xe và hoàn về Chờ giao',
        orderId: order.id.toString(),
        status: 'ALLOCATED',
      };
    });
  }

  /**
   * Thêm sản phẩm vào đơn hàng
   */
  async addOrderItem(
    orderId: string | number | bigint,
    distributorId?: string | number | bigint,
    changedById?: string | number | bigint,
    itemData: any = {},
  ) {
    const parsedOrderId = this.parsePositiveBigInt(orderId, 'id');
    const distWhere = this.buildDistributorWhere(distributorId);
    const { productId, quantity = 1, unitPrice = 0, isPromotion = false } = itemData || {};
    const qty = Number(quantity);
    const price = Number(unitPrice);

    if (!productId) throw new BadRequestException('Vui lòng chọn sản phẩm');
    const parsedProductId = this.parsePositiveBigInt(productId, 'productId');
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new BadRequestException('Số lượng sản phẩm phải lớn hơn 0');
    }

    return this.prisma.$transaction(async (tx: any) => {
      const order = await this.findEditableOrderOrThrow(
        tx,
        parsedOrderId,
        distWhere,
        'có thể thêm sản phẩm',
      );

      const product = await tx.product.findUnique({
        where: { id: parsedProductId },
      });
      if (!product) throw new NotFoundException('Sản phẩm không tồn tại');

      const existing = await tx.salesOrderItem.findUnique({
        where: {
          salesOrderId_productId_isPromotion: {
            salesOrderId: order.id,
            productId: product.id,
            isPromotion: Boolean(isPromotion),
          },
        },
      });

      let savedItem;
      if (existing) {
        savedItem = await tx.salesOrderItem.update({
          where: { id: existing.id },
          data: {
            quantity: { increment: qty },
          },
        });
      } else {
        savedItem = await tx.salesOrderItem.create({
          data: {
            salesOrderId: order.id,
            productId: product.id,
            quantity: qty,
            unitPrice: price > 0 ? price : Number(product.basePrice),
            isPromotion: Boolean(isPromotion),
          },
        });
      }

      if (order.status === 'ALLOCATED') {
        await this.reallocateLotsForOrder(tx, order.id);
      }

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: order.status,
          toStatus: order.status,
          changedById: changedById ? BigInt(changedById) : null,
          notes: `Thêm sản phẩm [${product.name}] - SL: ${qty}`,
        },
      });

      return {
        success: true,
        message: 'Thêm sản phẩm vào đơn hàng thành công',
        itemId: savedItem.id.toString(),
      };
    });
  }

  /**
   * Xoá sản phẩm khỏi đơn hàng
   */
  async removeOrderItem(
    orderId: string | number | bigint,
    itemId: string | number | bigint,
    distributorId?: string | number | bigint,
    changedById?: string | number | bigint,
  ) {
    const parsedOrderId = this.parsePositiveBigInt(orderId, 'id');
    const parsedItemId = this.parsePositiveBigInt(itemId, 'itemId');
    const distWhere = this.buildDistributorWhere(distributorId);

    return this.prisma.$transaction(async (tx: any) => {
      const order = await tx.salesOrder.findFirst({
        where: {
          id: parsedOrderId,
          ...distWhere,
        },
        include: { items: true },
      });

      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');

      if (order.deliveryTripId) {
        throw new BadRequestException('Đơn hàng đã được gán vào chuyến xe giao hàng, không thể chỉnh sửa!');
      }

      if (order.status !== 'PENDING' && order.status !== 'SUBMITTED' && order.status !== 'ALLOCATED') {
        throw new BadRequestException(
          'Chỉ có thể xoá sản phẩm khi đơn hàng ở trạng thái "Chờ duyệt" hoặc "Chờ giao" (chưa gán chuyến xe)',
        );
      }

      if (order.items.length <= 1) {
        throw new BadRequestException('Đơn hàng phải có ít nhất 1 sản phẩm. Không thể xoá hết');
      }

      const item = await tx.salesOrderItem.findUnique({
        where: { id: parsedItemId },
        include: { product: true },
      });

      if (!item || item.salesOrderId !== order.id) {
        throw new NotFoundException('Không tìm thấy dòng sản phẩm trong đơn');
      }

      if (order.status === 'ALLOCATED') {
        const allocs = await tx.salesOrderItemAllocation.findMany({
          where: { salesOrderItemId: item.id },
        });
        for (const alloc of allocs) {
          await tx.stockBalance.update({
            where: { lotId: alloc.lotId },
            data: {
              quantityReserved: {
                decrement: alloc.quantity,
              },
            },
          });
        }
        await tx.salesOrderItemAllocation.deleteMany({
          where: { salesOrderItemId: item.id },
        });
      }

      await tx.salesOrderItem.delete({
        where: { id: item.id },
      });

      if (order.status === 'ALLOCATED') {
        await this.reallocateLotsForOrder(tx, order.id);
      }

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: order.status,
          toStatus: order.status,
          changedById: changedById ? BigInt(changedById) : null,
          notes: `Xoá sản phẩm [${item.product?.name || 'N/A'}] khỏi đơn hàng`,
        },
      });

      return {
        success: true,
        message: 'Xoá sản phẩm khỏi đơn hàng thành công',
      };
    });
  }

  /**
   * Đồng bộ toàn bộ sản phẩm đặt hàng, đánh giá lại khuyến mãi & quà tặng,
   * tái phân bổ FEFO (nếu ALLOCATED) và ghi nhận chi tiết vào lịch sử đơn.
   */
  async syncOrderItemsAndPromotions(
    orderId: string | number | bigint,
    distributorId?: string | number | bigint,
    changedById?: string | number | bigint,
    payload: any = {},
  ) {
    const parsedOrderId = this.parsePositiveBigInt(orderId, 'id');
    const distWhere = this.buildDistributorWhere(distributorId);
    const rawItems = Array.isArray(payload?.items) ? payload.items : [];
    const groupedByPid = new Map<string, { productId: string; quantity: number; unitPrice: number }>();

    for (const raw of rawItems) {
      if (raw?.isPromotion) continue;
      const pid = raw?.productId ? String(raw.productId).trim() : '';
      const qty = Number(raw?.quantity || 0);
      if (!pid || !Number.isFinite(qty) || qty <= 0) continue;
      this.parsePositiveBigInt(pid, 'productId');

      const existing = groupedByPid.get(pid);
      if (existing) {
        existing.quantity += qty;
      } else {
        groupedByPid.set(pid, {
          productId: pid,
          quantity: qty,
          unitPrice: Number(raw?.unitPrice || 0),
        });
      }
    }

    if (groupedByPid.size === 0) {
      throw new BadRequestException('Đơn hàng phải có ít nhất 1 sản phẩm hợp lệ.');
    }

    const promoSvc = this.promotionService || new PromotionService(this.prisma as any);

    const productRecords = await this.prisma.product.findMany({
      where: { id: { in: [...groupedByPid.keys()].map((pid) => BigInt(pid)) } },
    });
    const productMap = new Map(productRecords.map((p: any) => [p.id.toString(), p]));

    const paidLines = [...groupedByPid.values()].map((entry) => {
      const prod: any = productMap.get(entry.productId);
      if (!prod) {
        throw new NotFoundException(`Không tìm thấy sản phẩm ID ${entry.productId}`);
      }
      const price = entry.unitPrice > 0 ? entry.unitPrice : Number(prod.basePrice || 0);
      return {
        key: entry.productId,
        productId: entry.productId,
        sku: prod.sku,
        name: prod.name,
        quantity: entry.quantity,
        unitPrice: price,
      };
    });

    return this.prisma.$transaction(async (tx: any) => {
      const order = await tx.salesOrder.findFirst({
        where: {
          id: parsedOrderId,
          ...distWhere,
        },
        include: {
          items: {
            include: {
              product: true,
              allocations: true,
            },
          },
        },
      });

      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
      if (order.deliveryTripId) {
        throw new BadRequestException('Đơn hàng đã được gán vào chuyến xe giao hàng, không thể chỉnh sửa!');
      }
      if (order.status !== 'PENDING' && order.status !== 'SUBMITTED' && order.status !== 'ALLOCATED') {
        throw new BadRequestException(
          'Chỉ có thể chỉnh sửa đơn hàng ở trạng thái "Chờ duyệt" hoặc "Chờ giao" (chưa gán chuyến xe)',
        );
      }

      // Đánh giá lại khuyến mãi theo danh sách sản phẩm sau chỉnh sửa
      const promoResult = await promoSvc.evaluateOrderPromotions(order.distributorId.toString(), {
        items: paidLines.map((l) => ({
          productId: l.productId,
          name: l.name,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
        })),
      });

      const allocatedDiscounts = promoSvc.allocateDiscountsToOrderLines(promoResult, paidLines);
      const discountMap = new Map(allocatedDiscounts.map((d: any) => [String(d.key), d]));

      // Gom hàng tặng FOC (0đ) theo productId để tránh trùng unique [salesOrderId, productId, isPromotion]
      const freeGiftMap = new Map<
        string,
        { productId: bigint; quantity: number; appliedPromotionId: bigint | null; name: string }
      >();
      for (const gift of promoResult?.freeItems || []) {
        const gPid = String(gift.productId);
        const gQty = Number(gift.quantity || 0);
        if (!gPid || gQty <= 0) continue;
        const prev = freeGiftMap.get(gPid);
        if (prev) {
          prev.quantity += gQty;
        } else {
          freeGiftMap.set(gPid, {
            productId: BigInt(gPid),
            quantity: gQty,
            appliedPromotionId: gift.appliedPromotionId ? BigInt(gift.appliedPromotionId) : null,
            name: gift.productName || gift.name || `SP #${gPid}`,
          });
        }
      }

      // Nếu đơn đang ALLOCATED, giải phóng giữ chỗ cũ trước khi thay đổi items
      if (order.status === 'ALLOCATED') {
        for (const item of order.items) {
          for (const alloc of item.allocations || []) {
            await tx.stockBalance.update({
              where: { lotId: alloc.lotId },
              data: {
                quantityReserved: { decrement: alloc.quantity },
              },
            });
          }
          await tx.salesOrderItemAllocation.deleteMany({
            where: { salesOrderItemId: item.id },
          });
        }
      }

      // Tính diff để ghi chú rõ vào lịch sử đơn
      const oldPaidItems = order.items.filter((it: any) => !it.isPromotion);
      const oldPaidByPid = new Map<string, any>(
        oldPaidItems.map((it: any) => [it.productId.toString(), it]),
      );
      const newPaidByPid = new Map(paidLines.map((l) => [l.productId, l]));

      const changeLogs: string[] = [];
      for (const line of paidLines) {
        const oldIt = oldPaidByPid.get(line.productId);
        if (!oldIt) {
          changeLogs.push(`Thêm [${line.sku}] ${line.name} (SL: ${line.quantity})`);
        } else if (Number(oldIt.quantity) !== line.quantity) {
          changeLogs.push(
            `Sửa SL [${line.sku}] ${line.name} (${Number(oldIt.quantity)} → ${line.quantity})`,
          );
        }
      }
      for (const oldIt of oldPaidItems) {
        if (!newPaidByPid.has(oldIt.productId.toString())) {
          changeLogs.push(
            `Xoá [${oldIt.product?.sku || ''}] ${oldIt.product?.name || 'SP'} (SL cũ: ${Number(oldIt.quantity)})`,
          );
        }
      }

      // Xoá toàn bộ dòng quà tặng cũ để tạo lại theo kết quả KM mới
      await tx.salesOrderItem.deleteMany({
        where: { salesOrderId: order.id, isPromotion: true },
      });

      // Xoá các dòng hàng bán không còn trong danh sách mới
      const removedPaidIds = oldPaidItems
        .filter((it: any) => !newPaidByPid.has(it.productId.toString()))
        .map((it: any) => it.id);
      if (removedPaidIds.length > 0) {
        await tx.salesOrderItem.deleteMany({
          where: { id: { in: removedPaidIds } },
        });
      }

      // Cập nhật hoặc tạo mới từng dòng hàng bán kèm discount mới
      for (const line of paidLines) {
        const discInfo: any = discountMap.get(line.productId) || {};
        const discAmt = Number(discInfo.discountAmount || 0);
        const appliedPromoId = discInfo.appliedPromotionId
          ? BigInt(discInfo.appliedPromotionId)
          : null;
        const oldIt = oldPaidByPid.get(line.productId);

        if (oldIt) {
          await tx.salesOrderItem.update({
            where: { id: oldIt.id },
            data: {
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              discountAmount: discAmt,
              appliedPromotionId: discAmt > 0 ? appliedPromoId : null,
            },
          });
        } else {
          await tx.salesOrderItem.create({
            data: {
              salesOrderId: order.id,
              productId: BigInt(line.productId),
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              isPromotion: false,
              discountAmount: discAmt,
              appliedPromotionId: discAmt > 0 ? appliedPromoId : null,
            },
          });
        }
      }

      // Tạo lại các dòng quà tặng 0đ từ kết quả KM mới
      for (const gift of freeGiftMap.values()) {
        await tx.salesOrderItem.create({
          data: {
            salesOrderId: order.id,
            productId: gift.productId,
            quantity: gift.quantity,
            unitPrice: 0,
            isPromotion: true,
            appliedPromotionId: gift.appliedPromotionId,
            discountAmount: 0,
          },
        });
      }

      // Nếu đơn đang ở trạng thái ALLOCATED, tái phân bổ FEFO cho cả hàng bán và quà tặng mới
      if (order.status === 'ALLOCATED') {
        await this.reallocateLotsForOrder(tx, order.id);
      }

      const promoNames = (promoResult?.appliedPromotions || []).map((p: any) => p.name).filter(Boolean);
      const promoSummary =
        promoNames.length > 0
          ? `Xác nhận KM: ${promoNames.join(', ')} (Giảm ${Number(promoResult?.totalDiscountAmount || 0).toLocaleString('vi-VN')} đ${freeGiftMap.size > 0 ? `, ${freeGiftMap.size} SP tặng` : ''})`
          : 'Không có CTKM áp dụng';

      const historyNotes =
        changeLogs.length > 0
          ? `Chỉnh sửa đơn hàng: ${changeLogs.join('; ')} | ${promoSummary}`
          : `Cập nhật khuyến mãi đơn hàng | ${promoSummary}`;

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: order.id,
          fromStatus: order.status,
          toStatus: order.status,
          changedById: changedById ? BigInt(changedById) : null,
          notes: historyNotes,
        },
      });

      return {
        success: true,
        message: 'Đã lưu thay đổi sản phẩm và cập nhật khuyến mãi thành công',
        appliedPromotions: promoResult?.appliedPromotions || [],
        totalDiscountAmount: Number(promoResult?.totalDiscountAmount || 0),
        finalAmount: Number(promoResult?.finalAmount || 0),
      };
    });
  }

  /**
   * Lấy danh sách chuyến xe khả dụng
   */
  async getAvailableDeliveryTrips(distributorId: string | number | bigint, warehouseId?: string | number | bigint) {
    const trips = await this.salesOrderRepo.findAvailableDeliveryTrips(distributorId, warehouseId);

    return trips.map((t: any) => ({
      id: t.id.toString(),
      tripCode: t.tripCode,
      driverName: t.driver?.fullName || 'Chưa gán tài xế',
      driverPhone: t.driver?.phone || '',
      warehouseName: t.warehouse?.name || '',
      status: t.status,
      orderCount: t.salesOrders?.length || 0,
    }));
  }

  /**
   * Lấy metadata phục vụ form tạo/sửa đơn hàng
   */
  async getSalesOrderMetadata(distributorId: string | number | bigint) {
    const { retailers, warehouses, products } = await this.salesOrderRepo.findSalesOrderMetaOptions(distributorId);

    const defaultWarehouseId = warehouses[0]?.id;
    const stockMap = defaultWarehouseId
      ? await this.loadAvailableStockMap(
          products.map((p: any) => ({ productId: p.id, warehouseId: defaultWarehouseId })),
        )
      : new Map<string, number>();

    const productsWithStock = products.map((p: any) => ({
      id: p.id.toString(),
      sku: p.sku,
      name: p.name,
      unit: p.unit,
      basePrice: Number(p.basePrice),
      availableStock: defaultWarehouseId
        ? (stockMap.get(`${defaultWarehouseId}_${p.id}`) ?? 0)
        : 0,
    }));

    return {
      retailers: retailers.map((r: any) => ({
        id: r.id.toString(),
        code: r.code,
        name: r.name,
        phone: r.phone || '',
        address: r.address || '',
      })),
      warehouses: warehouses.map((w: any) => ({
        id: w.id.toString(),
        code: w.code,
        name: w.name,
        type: w.type,
      })),
      products: productsWithStock,
    };
  }

  /**
   * Lấy báo cáo thống kê bán hàng
   */
  async getSalesAnalytics(distributorId: string | number | bigint, query: any = {}) {
    const { statusCounts, totalRevenueAgg } = await this.salesOrderRepo.getSalesSummaryAnalytics(distributorId, query);

    const statusMap: Record<string, number> = {};
    statusCounts.forEach((s: any) => {
      statusMap[s.status] = s._count.id;
    });

    return {
      statusCounts: statusMap,
      totalRevenue: Number(totalRevenueAgg._sum?.totalAmount || 0),
      totalPaid: Number(totalRevenueAgg._sum?.paidAmount || 0),
      totalDebt: Math.max(
        0,
        Number(totalRevenueAgg._sum?.totalAmount || 0) - Number(totalRevenueAgg._sum?.paidAmount || 0),
      ),
    };
  }
}

// Standalone functions for backward compatibility
export const getSalesOrdersWithKPIs = async (distributorId: string | number | bigint, filters: any = {}) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.getSalesOrdersWithKPIs(distributorId, filters);
};

export const getOrderDetail = async (id: string | number | bigint, distributorId?: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.getOrderDetail(id, distributorId);
};

export const confirmOrder = async (orderId: string | number | bigint, distributorId?: string | number | bigint, changedById?: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.confirmOrder(orderId, distributorId, changedById);
};

export const bulkConfirmOrders = async (orderIds: any[], distributorId?: string | number | bigint, changedById?: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.bulkConfirmOrders(orderIds, distributorId, changedById);
};

export const cancelOrder = async (orderId: string | number | bigint, distributorId?: string | number | bigint, changedById?: string | number | bigint, reason: string = '') => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.cancelOrder(orderId, distributorId, changedById, reason);
};

export const assignDeliveryTrip = async (orderId: string | number | bigint, distributorId?: string | number | bigint, tripId?: string | number | bigint, changedById?: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.assignDeliveryTrip(orderId, distributorId, tripId, changedById);
};

export const confirmDelivery = async (orderId: string | number | bigint, distributorId?: string | number | bigint, changedById?: string | number | bigint, isSuccess: boolean = true, note: string = '') => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.confirmDelivery(orderId, distributorId, changedById, isSuccess, note);
};

export const closeOrder = async (orderId: string | number | bigint, distributorId?: string | number | bigint, changedById?: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.closeOrder(orderId, distributorId, changedById);
};

export const updateOrderItemQuantity = async (orderId: string | number | bigint, itemId: string | number | bigint, newQuantity: any, distributorId?: string | number | bigint, changedById?: string | number | bigint, reason: string = '') => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.updateOrderItemQuantity(orderId, itemId, newQuantity, distributorId, changedById, reason);
};

export const createNewSalesOrder = async (orderData: any, distributorId: string | number | bigint, createdById?: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.createNewSalesOrder(orderData, distributorId, createdById);
};

export const submitOrder = async (orderId: string | number | bigint, distributorId?: string | number | bigint, changedById?: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.submitOrder(orderId, distributorId, changedById);
};

export const unassignDeliveryTrip = async (orderId: string | number | bigint, distributorId?: string | number | bigint, changedById?: string | number | bigint, reason: string = '') => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.unassignDeliveryTrip(orderId, distributorId, changedById, reason);
};

export const addOrderItem = async (orderId: string | number | bigint, distributorId?: string | number | bigint, changedById?: string | number | bigint, itemData: any = {}) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.addOrderItem(orderId, distributorId, changedById, itemData);
};

export const removeOrderItem = async (orderId: string | number | bigint, itemId: string | number | bigint, distributorId?: string | number | bigint, changedById?: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.removeOrderItem(orderId, itemId, distributorId, changedById);
};

export const getAvailableDeliveryTrips = async (distributorId: string | number | bigint, warehouseId?: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.getAvailableDeliveryTrips(distributorId, warehouseId);
};

export const getSalesOrderMetadata = async (distributorId: string | number | bigint) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.getSalesOrderMetadata(distributorId);
};

export const getSalesAnalytics = async (distributorId: string | number | bigint, query: any = {}) => {
  const repo = new SalesOrderRepository(prisma as any);
  const service = new SalesOrderService(prisma as any, repo);
  return service.getSalesAnalytics(distributorId, query);
};
