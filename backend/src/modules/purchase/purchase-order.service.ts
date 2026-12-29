import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import prisma from '../../prisma/prisma.client';
import { NotificationService } from '../notification/notification.service';
import ExcelJS from 'exceljs';
import {
  PurchaseOrderRepository,
  PurchaseOrderFilters,
} from './purchase-order.repository';
import {
  CreatePurchaseOrderDto,
  PurchaseOrderItemInputDto,
  UpdatePurchaseOrderDto,
} from './dto/create-purchase-order.dto';
import {
  executeReceiveLinesInTx,
  normalizeAndValidateReceiveLines,
} from './purchase-receiving.helper';

// Helper format số tiền VNĐ
const formatNumber = (num: any): number => Number(num || 0);

const parsePositiveBigInt = (val: unknown, fieldName: string): bigint => {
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

const PO_EXPORT_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Bản nháp',
  PENDING_APPROVAL: 'Chờ Admin duyệt',
  WAITING_RECEIVE: 'Đã duyệt — Chờ nhận hàng',
  PARTIALLY_RECEIVED: 'Đã nhận một phần',
  COMPLETED: 'Hoàn tất',
  REJECTED: 'Không duyệt',
  CANCELLED: 'Đã huỷ',
};

const getDefaultDPlus3Date = (): Date => {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return d;
};

/**
 * Format PO entity sang JSON an toàn (BigInt -> String, Decimal -> Number)
 */
export const sanitizePurchaseOrder = (order: any) => {
  if (!order) return null;

  const totalOrderedQty = order.items?.reduce((sum: number, item: any) => sum + formatNumber(item.quantity), 0) || 0;
  const totalReceivedQty = order.items?.reduce((sum: number, item: any) => sum + formatNumber(item.quantityReceived), 0) || 0;
  const totalAmount =
    order.items?.reduce((sum: number, item: any) => {
      return sum + formatNumber(item.quantity) * formatNumber(item.unitPrice);
    }, 0) || 0;
  const totalReceivedAmount =
    order.items?.reduce((sum: number, item: any) => {
      return sum + formatNumber(item.quantityReceived) * formatNumber(item.unitPrice);
    }, 0) || 0;
  const totalWeightKg =
    order.items?.reduce((sum: number, item: any) => {
      return sum + formatNumber(item.quantity) * formatNumber(item.product?.weightKg || 10);
    }, 0) || 0;

  const receivedPercentage =
    totalOrderedQty > 0 ? Math.min(100, Math.round((totalReceivedQty / totalOrderedQty) * 100)) : 0;

  const promoCashDeducted = formatNumber(order.promoCashDeducted);
  const promoGoodsDeducted = formatNumber(order.promoGoodsDeducted);
  const totalPromoDeducted = promoCashDeducted + promoGoodsDeducted;
  const finalPayableAmount = Math.max(0, totalAmount - totalPromoDeducted);

  return {
    id: order.id.toString(),
    poCode: order.poCode,
    distributorId: order.distributorId.toString(),
    distributor: order.distributor
      ? {
          id: order.distributor.id.toString(),
          code: order.distributor.code,
          name: order.distributor.name,
        }
      : null,
    warehouseId: order.warehouseId.toString(),
    supplierId: order.supplierId ? order.supplierId.toString() : null,
    deliveryTripId: order.deliveryTripId ? order.deliveryTripId.toString() : null,
    status: order.status,
    expectedDate: order.expectedDate ? order.expectedDate.toISOString().slice(0, 10) : null,
    notes: order.notes,
    cancelReason: order.cancelReason,
    closeReason: order.closeReason,
    rejectionReason: order.rejectionReason || null,
    approvedById: order.approvedById ? order.approvedById.toString() : null,
    approvedAt: order.approvedAt || null,
    approvedBy: order.approvedBy
      ? {
          id: order.approvedBy.id.toString(),
          fullName: order.approvedBy.fullName,
          username: order.approvedBy.username,
        }
      : null,
    promoCashDeducted,
    promoGoodsDeducted,
    totalPromoDeducted,
    finalPayableAmount,
    promoDeductions: (order.promoDeductions || []).map((pd: any) => ({
      id: pd.id.toString(),
      claimId: pd.claimId.toString(),
      claimCode: pd.claim?.claimCode || '',
      claimMonth: pd.claim?.claimMonth || '',
      cashDeducted: formatNumber(pd.cashDeducted),
      freeGoodsValueDeducted: formatNumber(pd.freeGoodsValueDeducted),
      freeItems: pd.freeItemsJson ? JSON.parse(pd.freeItemsJson) : [],
      createdAt: pd.createdAt,
    })),
    createdById: order.createdById ? order.createdById.toString() : null,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    supplier: order.supplier
      ? {
          id: order.supplier.id.toString(),
          code: order.supplier.code,
          name: order.supplier.name,
          phone: order.supplier.phone,
          address: order.supplier.address,
        }
      : null,
    warehouse: order.warehouse
      ? {
          id: order.warehouse.id.toString(),
          code: order.warehouse.code,
          name: order.warehouse.name,
          type: order.warehouse.type,
        }
      : null,
    deliveryTrip: order.deliveryTrip
      ? {
          id: order.deliveryTrip.id.toString(),
          tripCode: order.deliveryTrip.tripCode,
          tripType: order.deliveryTrip.tripType,
          status: order.deliveryTrip.status,
          expectedDeliveryDate: order.deliveryTrip.expectedDeliveryDate
            ? order.deliveryTrip.expectedDeliveryDate.toISOString().slice(0, 10)
            : null,
          driver: order.deliveryTrip.driver
            ? {
                id: order.deliveryTrip.driver.id.toString(),
                fullName: order.deliveryTrip.driver.fullName,
              }
            : null,
        }
      : null,
    createdBy: order.createdBy
      ? {
          id: order.createdBy.id.toString(),
          fullName: order.createdBy.fullName,
          username: order.createdBy.username,
        }
      : null,
    items: (order.items || []).map((item: any) => {
      const qty = formatNumber(item.quantity);
      const received = formatNumber(item.quantityReceived);
      const price = formatNumber(item.unitPrice);
      const promoCompensatedQty = formatNumber(item.promoCompensatedQty);
      const chargeableQty = Math.max(0, qty - promoCompensatedQty);
      const lineTotal = qty * price;
      const netLineTotal = chargeableQty * price;
      const percent = qty > 0 ? Math.min(100, Math.round((received / qty) * 100)) : 0;

      return {
        id: item.id.toString(),
        purchaseOrderId: item.purchaseOrderId.toString(),
        productId: item.productId.toString(),
        quantity: qty,
        quantityReceived: received,
        quantityRemaining: Math.max(0, qty - received),
        promoCompensatedQty,
        chargeableQty,
        unitPrice: price,
        lineTotal,
        netLineTotal,
        receivedPercentage: percent,
        product: item.product
          ? {
              id: item.product.id.toString(),
              sku: item.product.sku,
              name: item.product.name,
              unit: item.product.unit,
              retailUnit: item.product.retailUnit,
              conversionRate: formatNumber(item.product.conversionRate || 1),
              weightKg: formatNumber(item.product.weightKg || 10),
              basePrice: formatNumber(item.product.basePrice),
            }
          : null,
      };
    }),
    statusHistory: (order.statusHistory || []).map((sh: any) => ({
      id: sh.id.toString(),
      purchaseOrderId: sh.purchaseOrderId.toString(),
      fromStatus: sh.fromStatus,
      toStatus: sh.toStatus,
      changedById: sh.changedById ? sh.changedById.toString() : null,
      changedAt: sh.changedAt,
      notes: sh.notes,
      changedBy: sh.changedBy
        ? {
            id: sh.changedBy.id.toString(),
            fullName: sh.changedBy.fullName,
            username: sh.changedBy.username,
          }
        : null,
    })),
    inboundTransactions: (order.inboundTransactions || []).map((txn: any) => ({
      id: txn.id.toString(),
      transactionCode: txn.transactionCode,
      direction: txn.direction,
      quantity: formatNumber(txn.quantity),
      unitPrice: formatNumber(txn.unitPrice),
      createdAt: txn.createdAt,
      warehouse: txn.warehouse
        ? {
            id: txn.warehouse.id.toString(),
            code: txn.warehouse.code,
            name: txn.warehouse.name,
          }
        : null,
      stockLot: txn.stockLot
        ? {
            id: txn.stockLot.id.toString(),
            productId: txn.stockLot.productId.toString(),
            lotNumber: txn.stockLot.lotNumber,
            manufactureDate: txn.stockLot.manufactureDate
              ? txn.stockLot.manufactureDate.toISOString().slice(0, 10)
              : null,
            expiryDate: txn.stockLot.expiryDate ? txn.stockLot.expiryDate.toISOString().slice(0, 10) : null,
            locationCode: txn.stockLot.locationCode || 'KHO-A1',
            status: txn.stockLot.status,
          }
        : null,
      createdBy: txn.createdBy
        ? {
            id: txn.createdBy.id.toString(),
            fullName: txn.createdBy.fullName,
            username: txn.createdBy.username,
          }
        : null,
    })),
    metrics: {
      totalOrderedQty,
      totalReceivedQty,
      totalRemainingQty: Math.max(0, totalOrderedQty - totalReceivedQty),
      totalAmount,
      promoCashDeducted,
      promoGoodsDeducted,
      totalPromoDeducted,
      finalPayableAmount,
      totalReceivedAmount,
      totalWeightKg: Math.round(totalWeightKg * 100) / 100,
      receivedPercentage,
    },
  };
};

@Injectable()
export class PurchaseOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly purchaseOrderRepo: PurchaseOrderRepository,
    @Optional() private readonly notificationService?: NotificationService,
  ) {}

  /**
   * Service lấy danh sách PO kèm KPI tổng quan
   */
  async getPurchaseOrders(distributorId?: string | number | bigint, filters: PurchaseOrderFilters = {}) {
    const { orders, total, page, limit } = await this.purchaseOrderRepo.findPurchaseOrders(distributorId, filters);

    const sanitizedOrders = orders.map(sanitizePurchaseOrder);

    const whereDist: any =
      distributorId && String(distributorId).toUpperCase() !== 'ALL'
        ? { distributorId: parsePositiveBigInt(distributorId, 'distributorId') }
        : {};
    const allOrdersSummary = await this.prisma.purchaseOrder.groupBy({
      by: ['status'],
      where: whereDist,
      _count: { id: true },
    });

    const countByStatus: Record<string, number> = {
      DRAFT: 0,
      PENDING_APPROVAL: 0,
      WAITING_RECEIVE: 0,
      PARTIALLY_RECEIVED: 0,
      COMPLETED: 0,
      REJECTED: 0,
      CANCELLED: 0,
    };

    allOrdersSummary.forEach((row: any) => {
      if (countByStatus[row.status] !== undefined) {
        countByStatus[row.status] = row._count.id;
      }
    });

    const totalAllOrders = Object.values(countByStatus).reduce((a, b) => a + b, 0);

    return {
      data: sanitizedOrders,
      total,
      page,
      limit,
      summary: {
        totalOrders: totalAllOrders,
        ...countByStatus,
      },
    };
  }

  /**
   * Service lấy chi tiết một PO
   */
  async getPurchaseOrderById(id: string | number | bigint, distributorId?: string | number | bigint) {
    const order = await this.purchaseOrderRepo.findPurchaseOrderById(id, distributorId);
    if (!order) return null;
    return sanitizePurchaseOrder(order);
  }

  /**
   * Hợp nhất các dòng trùng productId (tránh lỗi P2002) và kiểm tra số lượng/đơn giá
   */
  private mergeAndValidateItems(items: PurchaseOrderItemInputDto[]) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new BadRequestException({ error: 'Đơn đặt hàng phải có ít nhất 1 sản phẩm' });
    }

    const merged = new Map<string, { productId: bigint; quantity: number; unitPrice: number }>();

    for (const raw of items) {
      if (!raw.productId) {
        throw new BadRequestException({ error: 'Có dòng sản phẩm chưa chọn mã SKU' });
      }
      const qty = Number(raw.quantity ?? 0);
      const price = Number(raw.unitPrice ?? 0);

      if (!Number.isFinite(qty) || qty <= 0) {
        throw new BadRequestException({ error: 'Số lượng đặt mua phải lớn hơn 0' });
      }
      if (!Number.isFinite(price) || price < 0) {
        throw new BadRequestException({ error: 'Đơn giá nhập không được âm' });
      }

      const parsedProductId = parsePositiveBigInt(raw.productId, 'productId');
      const key = parsedProductId.toString();
      const existing = merged.get(key);
      if (existing) {
        existing.quantity += qty;
        if (price > 0) existing.unitPrice = price;
      } else {
        merged.set(key, {
          productId: parsedProductId,
          quantity: qty,
          unitPrice: price,
        });
      }
    }

    return Array.from(merged.values());
  }

  /**
   * Đảm bảo PO ở trạng thái WAITING_RECEIVE luôn có Chuyến xe INBOUND (D+3) đi kèm
   */
  private async ensureInboundDeliveryTripTx(tx: any, order: any) {
    if (order.deliveryTripId) {
      const existingTrip = await tx.deliveryTrip.findUnique({ where: { id: order.deliveryTripId } });
      if (existingTrip) return existingTrip;
    }

    const expectedDate = order.expectedDate ? new Date(order.expectedDate) : getDefaultDPlus3Date();
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randSuffix = Math.floor(1000 + Math.random() * 9000);
    const tripCode = `TRIP-IN-${dateStr}-${randSuffix}`;

    const totalWeightKg = (order.items || []).reduce((sum: number, item: any) => {
      return sum + formatNumber(item.quantity) * formatNumber(item.product?.weightKg || 10);
    }, 0);

    const trip = await tx.deliveryTrip.create({
      data: {
        tripCode,
        tripType: 'INBOUND',
        distributorId: order.distributorId,
        warehouseId: order.warehouseId,
        supplierId: order.supplierId || null,
        expectedDeliveryDate: expectedDate,
        currentWeightKg: Math.round(totalWeightKg * 100) / 100,
        status: 'SHIPPING',
        notes: `Chuyến nhập hàng NCC cho đơn ${order.poCode}`,
      },
    });

    await tx.purchaseOrder.update({
      where: { id: order.id },
      data: {
        deliveryTripId: trip.id,
        expectedDate: order.expectedDate || expectedDate,
      },
    });

    return trip;
  }

  /**
   * Lấy gợi ý nhập hàng theo tồn kho hiện tại của kho nhận hàng
   */
  async getReplenishmentSuggestions(distributorId: string | number | bigint = 1, warehouseId?: string | number | bigint) {
    return this.purchaseOrderRepo.findReplenishmentStockByWarehouse(distributorId, warehouseId);
  }

  /**
   * Tự động cấn trừ tiền & hàng thu hồi khuyến mãi (đã duyệt) vào đơn PO của NPP
   */
  private async applyPromotionRecoveryToPoTx(tx: any, order: any) {
    if (
      Number(order.promoCashDeducted || 0) > 0 ||
      Number(order.promoGoodsDeducted || 0) > 0
    ) {
      return { promoCashDeducted: 0, promoGoodsDeducted: 0, summaryNote: '' };
    }

    const activeClaims = await tx.promotionClaim.findMany({
      where: {
        distributorId: order.distributorId,
        status: { in: ['APPROVED', 'PARTIALLY_APPLIED'] },
      },
      include: {
        items: {
          include: {
            product: { select: { id: true, sku: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    if (!activeClaims || activeClaims.length === 0) {
      return { promoCashDeducted: 0, promoGoodsDeducted: 0, summaryNote: '' };
    }

    const claimStateMap = new Map<
      string,
      {
        claim: any;
        remainingCash: number;
        cashDeducted: number;
        goodsDeducted: number;
        freeItemsUsed: any[];
        itemRemMap: Map<string, { itemRecord: any; remainingQty: number; usedDelta: number }>;
      }
    >();

    for (const c of activeClaims) {
      const itemRemMap = new Map<string, { itemRecord: any; remainingQty: number; usedDelta: number }>();
      for (const it of c.items || []) {
        const rem = Math.max(0, Number(it.freeQuantity || 0) - Number(it.usedQuantity || 0));
        if (rem > 0) {
          itemRemMap.set(it.productId.toString(), {
            itemRecord: it,
            remainingQty: rem,
            usedDelta: 0,
          });
        }
      }
      claimStateMap.set(c.id.toString(), {
        claim: c,
        remainingCash: Math.max(0, Number(c.totalCashAmount || 0) - Number(c.usedCashAmount || 0)),
        cashDeducted: 0,
        goodsDeducted: 0,
        freeItemsUsed: [],
        itemRemMap,
      });
    }

    let totalGoodsDeducted = 0;
    let totalCashDeducted = 0;
    let grossPoTotal = 0;

    // Bước 1: Bù hàng khuyến mãi theo SKU vào các dòng PO
    for (const poItem of order.items || []) {
      const qty = formatNumber(poItem.quantity);
      const unitPrice = formatNumber(poItem.unitPrice);
      grossPoTotal += qty * unitPrice;

      let remainingLineQty = Math.max(0, qty - formatNumber(poItem.promoCompensatedQty));
      if (remainingLineQty <= 0) continue;

      const prodKey = poItem.productId.toString();
      let lineCompensatedDelta = 0;

      for (const state of claimStateMap.values()) {
        if (remainingLineQty <= 0) break;
        const entry = state.itemRemMap.get(prodKey);
        if (!entry || entry.remainingQty <= 0) continue;

        const take = Math.min(remainingLineQty, entry.remainingQty);
        entry.remainingQty -= take;
        entry.usedDelta += take;
        remainingLineQty -= take;
        lineCompensatedDelta += take;

        const goodsVal = take * unitPrice;
        state.goodsDeducted += goodsVal;
        totalGoodsDeducted += goodsVal;
        state.freeItemsUsed.push({
          productId: prodKey,
          sku: entry.itemRecord.product?.sku || poItem.product?.sku || '',
          productName: entry.itemRecord.product?.name || poItem.product?.name || '',
          qty: take,
          unitPrice,
          value: Math.round(goodsVal),
        });
      }

      if (lineCompensatedDelta > 0) {
        await tx.purchaseOrderItem.update({
          where: { id: poItem.id },
          data: {
            promoCompensatedQty: { increment: lineCompensatedDelta },
          },
        });
      }
    }

    // Bước 2: Khấu trừ tiền khuyến mãi vào phần tiền PO còn lại
    let remainingPayable = Math.max(0, grossPoTotal - totalGoodsDeducted);
    for (const state of claimStateMap.values()) {
      if (remainingPayable <= 0) break;
      if (state.remainingCash <= 0) continue;

      const takeCash = Math.min(remainingPayable, state.remainingCash);
      state.remainingCash -= takeCash;
      state.cashDeducted += takeCash;
      remainingPayable -= takeCash;
      totalCashDeducted += takeCash;
    }

    if (totalCashDeducted <= 0 && totalGoodsDeducted <= 0) {
      return { promoCashDeducted: 0, promoGoodsDeducted: 0, summaryNote: '' };
    }

    // Bước 3: Lưu vết vào các phiếu PromotionClaim và PurchaseOrder
    const appliedClaimCodes: string[] = [];
    for (const state of claimStateMap.values()) {
      if (state.cashDeducted <= 0 && state.goodsDeducted <= 0) continue;
      appliedClaimCodes.push(state.claim.claimCode);

      for (const entry of state.itemRemMap.values()) {
        if (entry.usedDelta > 0) {
          await tx.promotionClaimItem.update({
            where: { id: entry.itemRecord.id },
            data: { usedQuantity: { increment: entry.usedDelta } },
          });
        }
      }

      const anyRemainingItems = Array.from(state.itemRemMap.values()).some((e) => e.remainingQty > 0.001);
      const nextStatus =
        state.remainingCash <= 0.01 && !anyRemainingItems ? 'SETTLED' : 'PARTIALLY_APPLIED';

      await tx.promotionClaim.update({
        where: { id: state.claim.id },
        data: {
          ...(state.cashDeducted > 0 ? { usedCashAmount: { increment: state.cashDeducted } } : {}),
          status: nextStatus,
        },
      });

      await tx.promotionClaimPoDeduction.create({
        data: {
          claimId: state.claim.id,
          purchaseOrderId: order.id,
          cashDeducted: Math.round(state.cashDeducted),
          freeGoodsValueDeducted: Math.round(state.goodsDeducted),
          freeItemsJson:
            state.freeItemsUsed.length > 0 ? JSON.stringify(state.freeItemsUsed) : null,
        },
      });
    }

    await tx.purchaseOrder.update({
      where: { id: order.id },
      data: {
        promoCashDeducted: Math.round(totalCashDeducted),
        promoGoodsDeducted: Math.round(totalGoodsDeducted),
      },
    });

    const summaryNote = `Tự động trừ thu hồi KM (${appliedClaimCodes.join(', ')}): Tiền -${Math.round(totalCashDeducted).toLocaleString('vi-VN')} đ, Hàng bù KM -${Math.round(totalGoodsDeducted).toLocaleString('vi-VN')} đ`;

    return {
      promoCashDeducted: Math.round(totalCashDeducted),
      promoGoodsDeducted: Math.round(totalGoodsDeducted),
      summaryNote,
    };
  }

  /**
   * Hoàn trả số dư thu hồi KM khi hủy PO
   */
  private async revertPromotionRecoveryFromPoTx(tx: any, orderId: bigint) {
    const deductions = await tx.promotionClaimPoDeduction.findMany({
      where: { purchaseOrderId: orderId },
    });
    if (!deductions || deductions.length === 0) return;

    for (const d of deductions) {
      if (d.freeItemsJson) {
        const freeItems = JSON.parse(d.freeItemsJson);
        for (const fi of freeItems) {
          await tx.promotionClaimItem.updateMany({
            where: { claimId: d.claimId, productId: BigInt(fi.productId) },
            data: { usedQuantity: { decrement: Number(fi.qty || 0) } },
          });
        }
      }

      const claim = await tx.promotionClaim.findUnique({
        where: { id: d.claimId },
        include: { items: true },
      });
      if (claim) {
        const nextUsedCash = Math.max(0, Number(claim.usedCashAmount) - Number(d.cashDeducted || 0));
        const hasAnyUsedItem = (claim.items || []).some((it: any) => Number(it.usedQuantity) > 0.001);
        const nextStatus = nextUsedCash <= 0.01 && !hasAnyUsedItem ? 'APPROVED' : 'PARTIALLY_APPLIED';
        await tx.promotionClaim.update({
          where: { id: claim.id },
          data: { usedCashAmount: nextUsedCash, status: nextStatus },
        });
      }
    }

    await tx.promotionClaimPoDeduction.deleteMany({ where: { purchaseOrderId: orderId } });
    await tx.purchaseOrderItem.updateMany({
      where: { purchaseOrderId: orderId },
      data: { promoCompensatedQty: 0 },
    });
    await tx.purchaseOrder.update({
      where: { id: orderId },
      data: { promoCashDeducted: 0, promoGoodsDeducted: 0 },
    });
  }

  /**
   * Service tạo đơn mua PO mới (hỗ trợ Lưu nháp DRAFT hoặc Gửi NCC ngay trong 1 transaction)
   */
  async createPurchaseOrder({
    distributorId,
    warehouseId,
    supplierId,
    expectedDate,
    notes,
    items,
    createdById,
    submitImmediately = false,
  }: CreatePurchaseOrderDto) {
    if (!distributorId) throw new BadRequestException({ error: 'Thiếu thông tin Nhà phân phối (distributorId)' });
    if (!warehouseId) throw new BadRequestException({ error: 'Vui lòng chọn Kho nhận hàng' });

    if (submitImmediately && !supplierId) {
      throw new BadRequestException({ error: 'Vui lòng chọn Nhà cung cấp trước khi gửi đơn đặt hàng' });
    }

    const mergedItems = this.mergeAndValidateItems(items);
    const validDistributorId = parsePositiveBigInt(distributorId, 'distributorId');
    const validWarehouseId = parsePositiveBigInt(warehouseId, 'warehouseId');
    const validSupplierId =
      supplierId !== undefined && supplierId !== null && String(supplierId).trim() !== ''
        ? parsePositiveBigInt(supplierId, 'supplierId')
        : null;
    const validCreatedById = createdById ? parsePositiveBigInt(createdById, 'createdById') : null;

    let resolvedExpectedDate = getDefaultDPlus3Date();
    if (expectedDate !== undefined && expectedDate !== null && expectedDate !== '') {
      const parsedDate = new Date(expectedDate);
      if (Number.isNaN(parsedDate.getTime())) {
        throw new BadRequestException({ error: 'Ngày giao dự kiến không hợp lệ' });
      }
      resolvedExpectedDate = parsedDate;
    }

    const warehouse = await this.prisma.warehouse.findFirst({
      where: {
        id: validWarehouseId,
        distributorId: validDistributorId,
      },
    });
    if (!warehouse) throw new NotFoundException({ error: 'Kho nhận hàng không tồn tại hoặc không thuộc NPP này' });

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomSuffix = Math.floor(10000 + Math.random() * 90000);
    const poCode = `PO-${dateStr}-${randomSuffix}`;
    const initialStatus = submitImmediately ? 'PENDING_APPROVAL' : 'DRAFT';

    const createdSanitized = await this.prisma.$transaction(async (tx: any) => {
      const order = await tx.purchaseOrder.create({
        data: {
          poCode,
          distributorId: validDistributorId,
          warehouseId: validWarehouseId,
          supplierId: validSupplierId,
          status: initialStatus,
          expectedDate: resolvedExpectedDate,
          notes: notes || null,
          createdById: validCreatedById,
          items: {
            create: mergedItems.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              quantityReceived: 0,
              unitPrice: item.unitPrice,
            })),
          },
        },
        include: {
          distributor: { select: { id: true, code: true, name: true } },
          supplier: true,
          warehouse: true,
          items: { include: { product: true }, orderBy: { id: 'asc' } },
        },
      });

      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: order.id,
          fromStatus: null,
          toStatus: initialStatus,
          changedById: createdById ? BigInt(createdById) : null,
          notes: submitImmediately
            ? 'Khởi tạo và gửi đơn đặt hàng mua lên Admin (Công ty chủ quản) phê duyệt'
            : 'Khởi tạo đơn đặt hàng mua (Nháp)',
        },
      });

      return { raw: order, sanitized: sanitizePurchaseOrder(order) };
    });

    if (submitImmediately && this.notificationService) {
      try {
        await this.notificationService.notifyRoleUsers(null, ['ADMIN'], {
          type: 'PO_SUBMITTED' as any,
          title: `Đơn PO chờ duyệt: ${createdSanitized.raw.poCode}`,
          body: `${createdSanitized.raw.distributor?.name || 'NPP'} vừa gửi đơn đặt mua ${createdSanitized.raw.poCode} chờ Công ty chủ quản phê duyệt.`,
          senderId: createdById ? BigInt(createdById) : null,
          referenceId: createdSanitized.raw.id,
          refType: 'PURCHASE_ORDER',
          navigateTo: `/purchase/purchase-orders/${createdSanitized.raw.id}`,
        });
      } catch {
        // ignore notification error
      }
    }

    return createdSanitized.sanitized;
  }

  /**
   * Service cập nhật PO khi còn ở trạng thái DRAFT (có thể kèm submitImmediately)
   */
  async updatePurchaseOrder(
    id: string | number | bigint,
    {
      distributorId,
      warehouseId,
      supplierId,
      expectedDate,
      notes,
      items,
      userId,
      submitImmediately = false,
    }: UpdatePurchaseOrderDto,
  ) {
    const validId = parsePositiveBigInt(id, 'id');
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id: validId },
      include: { items: true },
    });

    if (!order) throw new NotFoundException({ error: 'Không tìm thấy đơn đặt hàng mua' });
    if (distributorId && order.distributorId.toString() !== distributorId.toString()) {
      throw new ForbiddenException({ error: 'Bạn không có quyền chỉnh sửa đơn hàng này' });
    }

    if (order.status !== 'DRAFT' && order.status !== 'REJECTED') {
      throw new BadRequestException({
        error: `Không thể chỉnh sửa đơn hàng ở trạng thái "${order.status}". Chỉ cho phép sửa khi đơn đang ở Nháp (DRAFT) hoặc Bị từ chối (REJECTED).`,
      });
    }

    const effectiveSupplierId = supplierId !== undefined ? supplierId : order.supplierId;
    if (submitImmediately && !effectiveSupplierId) {
      throw new BadRequestException({ error: 'Vui lòng chọn Nhà cung cấp trước khi gửi duyệt đơn đặt hàng' });
    }

    const mergedItems = items ? this.mergeAndValidateItems(items) : null;
    const prevStatus = order.status;
    const nextStatus = submitImmediately ? 'PENDING_APPROVAL' : 'DRAFT';

    const updatedResult = await this.prisma.$transaction(async (tx: any) => {
      if (mergedItems) {
        await tx.purchaseOrderItem.deleteMany({
          where: { purchaseOrderId: order.id },
        });

        await tx.purchaseOrderItem.createMany({
          data: mergedItems.map((item) => ({
            purchaseOrderId: order.id,
            productId: item.productId,
            quantity: item.quantity,
            quantityReceived: 0,
            unitPrice: item.unitPrice,
          })),
        });
      }

      const updateData: any = {
        status: nextStatus,
        rejectionReason: null,
        approvedById: null,
        approvedAt: null,
      };
      if (warehouseId) updateData.warehouseId = parsePositiveBigInt(warehouseId, 'warehouseId');
      if (supplierId !== undefined) {
        updateData.supplierId = supplierId ? parsePositiveBigInt(supplierId, 'supplierId') : null;
      }
      if (expectedDate !== undefined) {
        if (!expectedDate) {
          updateData.expectedDate = null;
        } else {
          const parsedExp = new Date(expectedDate);
          if (Number.isNaN(parsedExp.getTime())) {
            throw new BadRequestException({ error: 'Ngày giao dự kiến không hợp lệ' });
          }
          updateData.expectedDate = parsedExp;
        }
      }
      if (notes !== undefined) updateData.notes = notes;

      const updated = await tx.purchaseOrder.update({
        where: { id: order.id },
        data: updateData,
        include: {
          distributor: { select: { id: true, code: true, name: true } },
          supplier: true,
          warehouse: true,
          items: { include: { product: true }, orderBy: { id: 'asc' } },
          statusHistory: true,
        },
      });

      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: order.id,
          fromStatus: prevStatus,
          toStatus: nextStatus,
          changedById: userId ? BigInt(userId) : null,
          notes: submitImmediately
            ? 'Cập nhật và gửi đơn đặt hàng mua lên Admin (Công ty chủ quản) phê duyệt'
            : 'Chỉnh sửa nội dung đơn đặt hàng mua (Nháp)',
        },
      });

      return { raw: updated, sanitized: sanitizePurchaseOrder(updated) };
    });

    if (submitImmediately && this.notificationService) {
      try {
        await this.notificationService.notifyRoleUsers(null, ['ADMIN'], {
          type: 'PO_SUBMITTED' as any,
          title: `Đơn PO chờ duyệt: ${updatedResult.raw.poCode}`,
          body: `${updatedResult.raw.distributor?.name || 'NPP'} vừa gửi lại đơn đặt mua ${updatedResult.raw.poCode} chờ Admin duyệt.`,
          senderId: userId ? BigInt(userId) : null,
          referenceId: updatedResult.raw.id,
          refType: 'PURCHASE_ORDER',
          navigateTo: `/purchase/purchase-orders/${updatedResult.raw.id}`,
        });
      } catch {
        // ignore notification error
      }
    }

    return updatedResult.sanitized;
  }

  /**
   * NPP gửi đơn PO lên Công ty chủ quản (Admin) phê duyệt: DRAFT / REJECTED -> PENDING_APPROVAL
   */
  async sendPurchaseOrderToSupplier(
    id: string | number | bigint,
    {
      distributorId,
      userId,
      notes,
    }: { distributorId?: string | number | bigint; userId?: string | number | bigint; notes?: string },
  ) {
    const validId = parsePositiveBigInt(id, 'id');
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id: validId },
      include: {
        distributor: { select: { id: true, code: true, name: true } },
        items: { include: { product: true } },
      },
    });

    if (!order) throw new NotFoundException({ error: 'Không tìm thấy đơn đặt hàng mua' });
    if (distributorId && order.distributorId.toString() !== distributorId.toString()) {
      throw new ForbiddenException({ error: 'Bạn không có quyền thao tác trên đơn hàng này' });
    }

    if (order.status !== 'DRAFT' && order.status !== 'REJECTED') {
      throw new BadRequestException({
        error: `Đơn hàng đang ở trạng thái "${order.status}", không thể gửi duyệt.`,
      });
    }

    if (!order.supplierId) {
      throw new BadRequestException({ error: 'Đơn hàng chưa chọn Nhà cung cấp, không thể gửi duyệt' });
    }

    if (!order.items || order.items.length === 0) {
      throw new BadRequestException({ error: 'Đơn hàng chưa có sản phẩm nào, không thể gửi duyệt' });
    }

    const prevStatus = order.status;
    const submitted = await this.prisma.$transaction(async (tx: any) => {
      const updated = await tx.purchaseOrder.update({
        where: { id: order.id },
        data: {
          status: 'PENDING_APPROVAL',
          rejectionReason: null,
          approvedById: null,
          approvedAt: null,
        },
        include: {
          distributor: { select: { id: true, code: true, name: true } },
          supplier: true,
          warehouse: true,
          deliveryTrip: {
            include: { driver: { select: { id: true, fullName: true } } },
          },
          promoDeductions: {
            include: { claim: { select: { id: true, claimCode: true, claimMonth: true } } },
          },
          items: { include: { product: true }, orderBy: { id: 'asc' } },
        },
      });

      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: order.id,
          fromStatus: prevStatus,
          toStatus: 'PENDING_APPROVAL',
          changedById: userId ? BigInt(userId) : null,
          notes: notes || 'NPP gửi đơn đặt hàng mua lên Admin (Công ty chủ quản) chờ phê duyệt',
        },
      });

      return sanitizePurchaseOrder(updated);
    });

    if (this.notificationService) {
      try {
        await this.notificationService.notifyRoleUsers(null, ['ADMIN'], {
          type: 'PO_SUBMITTED' as any,
          title: `Đơn PO chờ duyệt: ${order.poCode}`,
          body: `${order.distributor?.name || 'NPP'} vừa gửi đơn đặt mua ${order.poCode} chờ Công ty chủ quản phê duyệt.`,
          senderId: userId ? BigInt(userId) : null,
          referenceId: order.id,
          refType: 'PURCHASE_ORDER',
          navigateTo: `/purchase/purchase-orders/${order.id}`,
        });
      } catch {
        // ignore notification error
      }
    }

    return submitted;
  }

  /**
   * Admin (Công ty chủ quản) phê duyệt đơn PO: PENDING_APPROVAL -> WAITING_RECEIVE
   * Khi duyệt mới tự động khấu trừ thu hồi KM và tạo chuyến xe nhập kho INBOUND (D+3).
   */
  async approvePurchaseOrder(
    id: string | number | bigint,
    {
      userId,
      notes,
    }: { distributorId?: string | number | bigint; userId?: string | number | bigint; notes?: string },
  ) {
    const validId = parsePositiveBigInt(id, 'id');
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id: validId },
      include: {
        distributor: { select: { id: true, code: true, name: true } },
        items: { include: { product: true } },
      },
    });

    if (!order) throw new NotFoundException({ error: 'Không tìm thấy đơn đặt hàng mua' });
    if (order.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException({
        error: `Chỉ có thể duyệt đơn PO đang ở trạng thái Chờ Admin duyệt (hiện tại: "${order.status}").`,
      });
    }

    if (!order.supplierId) {
      throw new BadRequestException({ error: 'Đơn hàng chưa chọn Nhà cung cấp, không thể phê duyệt' });
    }

    const approved = await this.prisma.$transaction(async (tx: any) => {
      await tx.purchaseOrder.update({
        where: { id: order.id },
        data: {
          status: 'WAITING_RECEIVE',
          rejectionReason: null,
          approvedById: userId ? BigInt(userId) : null,
          approvedAt: new Date(),
        },
      });

      const promoDeduct = await this.applyPromotionRecoveryToPoTx(tx, order);
      const trip = await this.ensureInboundDeliveryTripTx(tx, order);

      const updated = await tx.purchaseOrder.findUnique({
        where: { id: order.id },
        include: {
          distributor: { select: { id: true, code: true, name: true } },
          supplier: true,
          warehouse: true,
          approvedBy: { select: { id: true, fullName: true, username: true } },
          deliveryTrip: {
            include: { driver: { select: { id: true, fullName: true } } },
          },
          promoDeductions: {
            include: { claim: { select: { id: true, claimCode: true, claimMonth: true } } },
          },
          items: { include: { product: true }, orderBy: { id: 'asc' } },
        },
      });

      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: order.id,
          fromStatus: 'PENDING_APPROVAL',
          toStatus: 'WAITING_RECEIVE',
          changedById: userId ? BigInt(userId) : null,
          notes:
            (notes ||
              `Admin phê duyệt đặt hàng NCC, tự động lập chuyến nhập kho ${trip.tripCode}`) +
            (promoDeduct.summaryNote ? ` · ${promoDeduct.summaryNote}` : ''),
        },
      });

      return sanitizePurchaseOrder(updated);
    });

    if (this.notificationService) {
      try {
        await this.notificationService.notifyRoleUsers(order.distributorId, ['ACCOUNTANT', 'WAREHOUSE_KEEPER'], {
          type: 'PO_APPROVED' as any,
          title: `Đơn PO đã được Admin duyệt: ${order.poCode}`,
          body: `Đơn đặt hàng ${order.poCode} đã được Công ty chủ quản phê duyệt và phát hành chuyến nhập kho.`,
          senderId: userId ? BigInt(userId) : null,
          referenceId: order.id,
          refType: 'PURCHASE_ORDER',
          navigateTo: `/purchase/purchase-orders/${order.id}`,
        });
      } catch {
        // ignore notification error
      }
    }

    return approved;
  }

  /**
   * Admin (Công ty chủ quản) từ chối duyệt đơn PO: bắt buộc ghi rõ lý do
   */
  async rejectPurchaseOrder(
    id: string | number | bigint,
    {
      userId,
      reason,
    }: { distributorId?: string | number | bigint; userId?: string | number | bigint; reason: string },
  ) {
    const validId = parsePositiveBigInt(id, 'id');
    if (!reason || !reason.trim()) {
      throw new BadRequestException({ error: 'Vui lòng nhập lý do từ chối duyệt đơn PO' });
    }
    const cleanReason = reason.trim();

    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id: validId },
      include: {
        distributor: { select: { id: true, code: true, name: true } },
      },
    });

    if (!order) throw new NotFoundException({ error: 'Không tìm thấy đơn đặt hàng mua' });
    if (order.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException({
        error: `Chỉ có thể từ chối đơn PO đang ở trạng thái Chờ Admin duyệt (hiện tại: "${order.status}").`,
      });
    }

    const rejected = await this.prisma.$transaction(async (tx: any) => {
      const updated = await tx.purchaseOrder.update({
        where: { id: order.id },
        data: {
          status: 'REJECTED',
          rejectionReason: cleanReason,
          approvedById: userId ? BigInt(userId) : null,
          approvedAt: new Date(),
        },
        include: {
          distributor: { select: { id: true, code: true, name: true } },
          supplier: true,
          warehouse: true,
          approvedBy: { select: { id: true, fullName: true, username: true } },
          items: { include: { product: true }, orderBy: { id: 'asc' } },
        },
      });

      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: order.id,
          fromStatus: 'PENDING_APPROVAL',
          toStatus: 'REJECTED',
          changedById: userId ? BigInt(userId) : null,
          notes: `Admin không duyệt đơn PO. Lý do: ${cleanReason}`,
        },
      });

      return sanitizePurchaseOrder(updated);
    });

    if (this.notificationService) {
      try {
        await this.notificationService.notifyRoleUsers(order.distributorId, ['ACCOUNTANT'], {
          type: 'PO_REJECTED' as any,
          title: `Đơn PO không được duyệt: ${order.poCode}`,
          body: `Đơn đặt hàng ${order.poCode} bị từ chối duyệt. Lý do: ${cleanReason}`,
          senderId: userId ? BigInt(userId) : null,
          referenceId: order.id,
          refType: 'PURCHASE_ORDER',
          navigateTo: `/purchase/purchase-orders/${order.id}`,
        });
      } catch {
        // ignore notification error
      }
    }

    return rejected;
  }

  /**
   * Service huỷ PO (DRAFT, PENDING_APPROVAL, REJECTED hoặc WAITING_RECEIVE) và đồng bộ hủy chuyến xe INBOUND nếu rỗng
   */
  async cancelPurchaseOrder(
    id: string | number | bigint,
    {
      distributorId,
      userId,
      reason,
    }: { distributorId?: string | number | bigint; userId?: string | number | bigint; reason: string },
  ) {
    const validId = parsePositiveBigInt(id, 'id');
    if (!reason || !reason.trim()) {
      throw new BadRequestException({ error: 'Vui lòng nhập lý do huỷ đơn đặt hàng' });
    }

    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id: validId },
      include: { items: true },
    });

    if (!order) throw new NotFoundException({ error: 'Không tìm thấy đơn đặt hàng mua' });
    if (distributorId && order.distributorId.toString() !== distributorId.toString()) {
      throw new ForbiddenException({ error: 'Bạn không có quyền thao tác trên đơn hàng này' });
    }

    if (!['DRAFT', 'PENDING_APPROVAL', 'REJECTED', 'WAITING_RECEIVE'].includes(order.status)) {
      throw new BadRequestException({
        error: `Không thể huỷ đơn hàng ở trạng thái "${order.status}". Đơn đã nhận hàng không được phép huỷ.`,
      });
    }

    const hasReceived = order.items.some((i: any) => Number(i.quantityReceived) > 0);
    if (hasReceived) {
      throw new BadRequestException({
        error: 'Đơn hàng đã nhận một số sản phẩm nhập kho, không thể huỷ đơn.',
      });
    }

    return this.prisma.$transaction(async (tx: any) => {
      await this.revertPromotionRecoveryFromPoTx(tx, order.id);
      const updated = await tx.purchaseOrder.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          cancelReason: reason.trim(),
        },
        include: {
          supplier: true,
          warehouse: true,
          deliveryTrip: {
            include: { driver: { select: { id: true, fullName: true } } },
          },
          items: { include: { product: true }, orderBy: { id: 'asc' } },
        },
      });

      if (order.deliveryTripId) {
        const otherActivePos = await tx.purchaseOrder.count({
          where: {
            deliveryTripId: order.deliveryTripId,
            id: { not: order.id },
            status: { not: 'CANCELLED' },
          },
        });
        if (otherActivePos === 0) {
          await tx.deliveryTrip.update({
            where: { id: order.deliveryTripId },
            data: {
              status: 'CANCELLED',
              closeNotes: `Tự động hủy do hủy đơn ${order.poCode}: ${reason.trim()}`,
            },
          });
        }
      }

      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: order.id,
          fromStatus: order.status,
          toStatus: 'CANCELLED',
          changedById: userId ? BigInt(userId) : null,
          notes: `Huỷ đơn đặt hàng: ${reason.trim()}`,
        },
      });

      return sanitizePurchaseOrder(updated);
    });
  }

  /**
   * Service nhận hàng nhập kho từ PO (WAITING_RECEIVE hoặc PARTIALLY_RECEIVED)
   */
  async receiveGoods(
    id: string | number | bigint,
    {
      distributorId,
      userId,
      items,
      notes,
    }: {
      distributorId?: string | number | bigint;
      userId?: string | number | bigint;
      items: Array<{
        itemId?: string | number | bigint;
        poItemId?: string | number | bigint;
        quantityReceived?: number;
        quantityReceivedNow?: number;
        lotNumber?: string;
        manufactureDate?: string | Date;
        expiryDate?: string | Date;
        locationCode?: string;
      }>;
      notes?: string;
    },
  ) {
    const validId = parsePositiveBigInt(id, 'id');
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id: validId },
      include: { items: { include: { product: true } } },
    });

    if (!order) throw new NotFoundException({ error: 'Không tìm thấy đơn đặt hàng mua' });
    if (distributorId && order.distributorId.toString() !== distributorId.toString()) {
      throw new ForbiddenException({ error: 'Bạn không có quyền thao tác trên đơn hàng này' });
    }

    if (order.status !== 'WAITING_RECEIVE' && order.status !== 'PARTIALLY_RECEIVED') {
      throw new BadRequestException({
        error: `Đơn hàng ở trạng thái "${order.status}" không thể nhận hàng nhập kho.`,
      });
    }

    const poItemsMap = new Map<string, any>();
    for (const item of order.items) {
      poItemsMap.set(item.id.toString(), {
        ...item,
        purchaseOrderId: order.id,
      });
    }

    const normalizedLines = normalizeAndValidateReceiveLines(items, poItemsMap);

    return this.prisma.$transaction(async (tx: any) => {
      const txResult = await executeReceiveLinesInTx({
        tx,
        warehouseId: order.warehouseId,
        userId,
        lines: normalizedLines,
        poItemsMap,
        historyNotePrefix: 'Nhận hàng nhập kho',
        customNotes: notes,
      });

      const updatedOrder = txResult.updatedOrders[0];
      return sanitizePurchaseOrder(updatedOrder);
    });
  }

  /**
   * Service đóng PO dù thiếu hàng (PARTIALLY_RECEIVED -> COMPLETED) và đồng bộ Chuyến xe
   */
  async closePartialPurchaseOrder(
    id: string | number | bigint,
    {
      distributorId,
      userId,
      reason,
    }: { distributorId?: string | number | bigint; userId?: string | number | bigint; reason: string },
  ) {
    const validId = parsePositiveBigInt(id, 'id');
    if (!reason || !reason.trim()) {
      throw new BadRequestException({ error: 'Vui lòng nhập lý do đóng đơn hàng' });
    }

    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id: validId },
    });

    if (!order) throw new NotFoundException({ error: 'Không tìm thấy đơn đặt hàng mua' });
    if (distributorId && order.distributorId.toString() !== distributorId.toString()) {
      throw new ForbiddenException({ error: 'Bạn không có quyền thao tác trên đơn hàng này' });
    }

    if (order.status !== 'PARTIALLY_RECEIVED') {
      throw new BadRequestException({
        error: `Không thể đóng đơn ở trạng thái "${order.status}". Chỉ áp dụng cho đơn "Đã nhận một phần".`,
      });
    }

    return this.prisma.$transaction(async (tx: any) => {
      const updated = await tx.purchaseOrder.update({
        where: { id: order.id },
        data: {
          status: 'COMPLETED',
          closeReason: reason.trim(),
        },
        include: {
          supplier: true,
          warehouse: true,
          deliveryTrip: {
            include: { driver: { select: { id: true, fullName: true } } },
          },
          items: { include: { product: true }, orderBy: { id: 'asc' } },
        },
      });

      if (order.deliveryTripId) {
        const tripOrders = await tx.purchaseOrder.findMany({
          where: {
            deliveryTripId: order.deliveryTripId,
            status: { not: 'CANCELLED' },
          },
        });
        const allCompleted = tripOrders.length > 0 && tripOrders.every((p: any) => p.status === 'COMPLETED');
        if (allCompleted) {
          await tx.deliveryTrip.update({
            where: { id: order.deliveryTripId },
            data: { status: 'COMPLETED', completedTime: new Date() },
          });
        }
      }

      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: order.id,
          fromStatus: 'PARTIALLY_RECEIVED',
          toStatus: 'COMPLETED',
          changedById: userId ? BigInt(userId) : null,
          notes: `Đóng đơn dù thiếu hàng: ${reason.trim()}`,
        },
      });

      return sanitizePurchaseOrder(updated);
    });
  }

  /**
   * Service lấy danh sách chênh lệch nhận hàng
   */
  async getPurchaseOrderDiscrepancies(distributorId?: string | number | bigint, filters: PurchaseOrderFilters = {}) {
    const discrepancies = await this.purchaseOrderRepo.findPurchaseOrderDiscrepancies(distributorId, filters);
    return discrepancies.map(sanitizePurchaseOrder);
  }

  /**
   * Service xuất Excel danh sách PO với 2 Sheet (Tổng quan & Chi tiết mặt hàng)
   */
  async exportPurchaseOrdersExcel(distributorId?: string | number | bigint, filters: PurchaseOrderFilters = {}) {
    const orders = await this.purchaseOrderRepo.findAllPurchaseOrdersForExport(distributorId, filters);
    const sanitized = orders.map(sanitizePurchaseOrder);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'DMS-NPP System';
    workbook.created = new Date();

    const sheetSummary = workbook.addWorksheet('Danh sách PO');
    sheetSummary.columns = [
      { header: 'STT', key: 'stt', width: 8 },
      { header: 'Mã PO', key: 'poCode', width: 20 },
      { header: 'Ngày tạo', key: 'createdAt', width: 14 },
      { header: 'Ngày dự kiến', key: 'expectedDate', width: 14 },
      { header: 'Nhà cung cấp', key: 'supplierName', width: 35 },
      { header: 'Kho nhận hàng', key: 'warehouseName', width: 25 },
      { header: 'Tổng SL đặt', key: 'totalOrderedQty', width: 14 },
      { header: 'Tổng SL nhận', key: 'totalReceivedQty', width: 14 },
      { header: '% Đã nhận', key: 'percentReceived', width: 12 },
      { header: 'Tổng tiền đặt (VNĐ)', key: 'totalAmount', width: 22 },
      { header: 'Trạng thái', key: 'statusText', width: 18 },
      { header: 'Ghi chú / Lý do', key: 'notes', width: 30 },
    ];

    sheetSummary.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheetSummary.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E40AF' },
    };
    sheetSummary.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };

    const getStatusLabel = (st: string) => PO_EXPORT_STATUS_LABELS[st] || st;

    sanitized.forEach((po: any, index: number) => {
      sheetSummary.addRow({
        stt: index + 1,
        poCode: po.poCode,
        createdAt: new Date(po.createdAt).toLocaleDateString('vi-VN'),
        expectedDate: po.expectedDate ? new Date(po.expectedDate).toLocaleDateString('vi-VN') : '',
        supplierName: po.supplier?.name || 'Chưa chọn',
        warehouseName: po.warehouse?.name || '',
        totalOrderedQty: po.metrics.totalOrderedQty,
        totalReceivedQty: po.metrics.totalReceivedQty,
        percentReceived: `${po.metrics.receivedPercentage}%`,
        totalAmount: po.metrics.totalAmount,
        statusText: getStatusLabel(po.status),
        notes: po.rejectionReason || po.cancelReason || po.closeReason || po.notes || '',
      });
    });

    const sheetDetails = workbook.addWorksheet('Chi tiết mặt hàng PO');
    sheetDetails.columns = [
      { header: 'Mã PO', key: 'poCode', width: 20 },
      { header: 'Nhà cung cấp', key: 'supplierName', width: 30 },
      { header: 'Mã SKU', key: 'sku', width: 15 },
      { header: 'Tên sản phẩm', key: 'productName', width: 35 },
      { header: 'ĐVT', key: 'unit', width: 10 },
      { header: 'SL đặt mua', key: 'quantity', width: 14 },
      { header: 'SL thực nhận', key: 'quantityReceived', width: 14 },
      { header: 'Chênh lệch', key: 'discrepancy', width: 14 },
      { header: 'Đơn giá (VNĐ)', key: 'unitPrice', width: 16 },
      { header: 'Thành tiền (VNĐ)', key: 'lineTotal', width: 20 },
      { header: 'Trạng thái dòng', key: 'lineStatus', width: 18 },
    ];

    sheetDetails.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheetDetails.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0D9488' },
    };
    sheetDetails.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };

    sanitized.forEach((po: any) => {
      po.items.forEach((item: any) => {
        const diff = item.quantityReceived - item.quantity;
        let lineStatus = 'Chưa nhận';
        if (item.quantityReceived >= item.quantity) {
          lineStatus = diff > 0 ? 'Nhận thừa' : 'Đã nhận đủ';
        } else if (item.quantityReceived > 0) {
          lineStatus = 'Nhận thiếu';
        }

        sheetDetails.addRow({
          poCode: po.poCode,
          supplierName: po.supplier?.name || '',
          sku: item.product?.sku || '',
          productName: item.product?.name || '',
          unit: item.product?.unit || '',
          quantity: item.quantity,
          quantityReceived: item.quantityReceived,
          discrepancy: diff,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
          lineStatus,
        });
      });
    });

    return workbook;
  }
}

// Standalone functions for backward compatibility
export const getPurchaseOrdersService = async (distributorId?: string | number | bigint, filters: PurchaseOrderFilters = {}) => {
  const repo = new PurchaseOrderRepository(prisma as any);
  const service = new PurchaseOrderService(prisma as any, repo);
  return service.getPurchaseOrders(distributorId, filters);
};

export const getPurchaseOrderByIdService = async (id: string | number | bigint, distributorId?: string | number | bigint) => {
  const repo = new PurchaseOrderRepository(prisma as any);
  const service = new PurchaseOrderService(prisma as any, repo);
  return service.getPurchaseOrderById(id, distributorId);
};

export const createPurchaseOrderService = async (payload: CreatePurchaseOrderDto) => {
  const repo = new PurchaseOrderRepository(prisma as any);
  const service = new PurchaseOrderService(prisma as any, repo);
  return service.createPurchaseOrder(payload);
};

export const updatePurchaseOrderService = async (id: string | number | bigint, payload: UpdatePurchaseOrderDto) => {
  const repo = new PurchaseOrderRepository(prisma as any);
  const service = new PurchaseOrderService(prisma as any, repo);
  return service.updatePurchaseOrder(id, payload);
};

export const sendPurchaseOrderToSupplierService = async (
  id: string | number | bigint,
  payload: { distributorId?: string | number | bigint; userId?: string | number | bigint; notes?: string },
) => {
  const repo = new PurchaseOrderRepository(prisma as any);
  const service = new PurchaseOrderService(prisma as any, repo);
  return service.sendPurchaseOrderToSupplier(id, payload);
};

export const cancelPurchaseOrderService = async (
  id: string | number | bigint,
  payload: { distributorId?: string | number | bigint; userId?: string | number | bigint; reason: string },
) => {
  const repo = new PurchaseOrderRepository(prisma as any);
  const service = new PurchaseOrderService(prisma as any, repo);
  return service.cancelPurchaseOrder(id, payload);
};

export const receiveGoodsService = async (
  id: string | number | bigint,
  payload: {
    distributorId?: string | number | bigint;
    userId?: string | number | bigint;
    items: Array<{
      itemId: string | number | bigint;
      quantityReceived: number;
      lotNumber?: string;
      manufactureDate?: string | Date;
      expiryDate?: string | Date;
      locationCode?: string;
    }>;
    notes?: string;
  },
) => {
  const repo = new PurchaseOrderRepository(prisma as any);
  const service = new PurchaseOrderService(prisma as any, repo);
  return service.receiveGoods(id, payload);
};

export const closePartialPurchaseOrderService = async (
  id: string | number | bigint,
  payload: { distributorId?: string | number | bigint; userId?: string | number | bigint; reason: string },
) => {
  const repo = new PurchaseOrderRepository(prisma as any);
  const service = new PurchaseOrderService(prisma as any, repo);
  return service.closePartialPurchaseOrder(id, payload);
};

export const getPurchaseOrderDiscrepanciesService = async (distributorId?: string | number | bigint, filters: PurchaseOrderFilters = {}) => {
  const repo = new PurchaseOrderRepository(prisma as any);
  const service = new PurchaseOrderService(prisma as any, repo);
  return service.getPurchaseOrderDiscrepancies(distributorId, filters);
};

export const exportPurchaseOrdersExcelService = async (distributorId?: string | number | bigint, filters: PurchaseOrderFilters = {}) => {
  const repo = new PurchaseOrderRepository(prisma as any);
  const service = new PurchaseOrderService(prisma as any, repo);
  return service.exportPurchaseOrdersExcel(distributorId, filters);
};
