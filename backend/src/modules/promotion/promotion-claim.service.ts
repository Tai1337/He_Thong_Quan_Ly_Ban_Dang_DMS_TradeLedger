import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';

@Injectable()
export class PromotionClaimService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
  ) {}

  /**
   * Chuẩn hóa tháng YYYY-MM (mặc định là tháng trước của ngày hiện tại)
   */
  private resolveTargetMonth(claimMonth?: string): string {
    if (claimMonth && /^\d{4}-\d{2}$/.test(claimMonth)) {
      return claimMonth;
    }
    const now = new Date();
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
  }

  /**
   * Kiểm tra khung thời gian thu hồi hợp lệ: Ngày 01 -> 10 của tháng kế tiếp
   */
  evaluateClaimWindow(claimMonth: string, now: Date = new Date()) {
    const [y, m] = claimMonth.split('-').map(Number);
    const nextMonthStart = new Date(y, m, 1, 0, 0, 0, 0); // m là 1-based => new Date(y, m, 1) là mùng 1 tháng sau
    const nextMonthEnd = new Date(y, m, 10, 23, 59, 59, 999);

    const fmt = (d: Date) =>
      `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

    let windowStatus: 'OPEN' | 'NOT_YET' | 'EXPIRED' = 'OPEN';
    let message = `Đang trong kỳ thu hồi hợp lệ (${fmt(nextMonthStart)} – ${fmt(nextMonthEnd)})`;

    if (now < nextMonthStart) {
      windowStatus = 'NOT_YET';
      message = `Chưa đến kỳ thu hồi tháng ${String(m).padStart(2, '0')}/${y}. Thời gian thu hồi mở từ ${fmt(nextMonthStart)} đến ${fmt(nextMonthEnd)}.`;
    } else if (now > nextMonthEnd) {
      windowStatus = 'EXPIRED';
      message = `Đã qua khung ngày 01–10 chuẩn (${fmt(nextMonthStart)} – ${fmt(nextMonthEnd)}) cho tháng ${String(m).padStart(2, '0')}/${y}.`;
    }

    return {
      claimMonth,
      windowStart: nextMonthStart.toISOString().slice(0, 10),
      windowEnd: nextMonthEnd.toISOString().slice(0, 10),
      isInWindow: windowStatus === 'OPEN',
      windowStatus,
      message,
    };
  }

  private resolveEffectiveQty(item: any): number {
    if (item.deliveredQuantity !== null && item.deliveredQuantity !== undefined) {
      return Math.max(0, Number(item.deliveredQuantity) || 0);
    }
    return Math.max(0, (Number(item.quantity) || 0) - (Number(item.failedQuantity) || 0));
  }

  /**
   * Tổng hợp các đơn ĐÃ ĐÓNG (status === 'PAID') phát sinh khuyến mãi trong tháng
   * mà NPP đã ứng trước cho cửa hàng và chưa được thu hồi.
   */
  async previewMonthlyClaim(distributorId: string | number | bigint, claimMonthInput?: string) {
    if (!distributorId || String(distributorId).toUpperCase() === 'ALL') {
      throw new BadRequestException('Vui lòng chọn một Nhà phân phối cụ thể để tổng hợp thu hồi khuyến mãi');
    }

    const distId = BigInt(distributorId);
    const claimMonth = this.resolveTargetMonth(claimMonthInput);
    const [y, m] = claimMonth.split('-').map(Number);
    const monthStart = new Date(y, m - 1, 1, 0, 0, 0, 0);
    const monthEnd = new Date(y, m, 0, 23, 59, 59, 999);

    const [paidOrders, unclosedOrders] = await Promise.all([
      this.prisma.salesOrder.findMany({
        where: {
          distributorId: distId,
          status: 'PAID',
          createdAt: { gte: monthStart, lte: monthEnd },
          promotionClaimOrder: { is: null },
        },
        include: {
          retailer: { select: { id: true, code: true, name: true } },
          invoice: true,
          items: {
            include: {
              product: { select: { id: true, sku: true, name: true, unit: true, basePrice: true } },
              appliedPromotion: { select: { id: true, name: true, circularCode: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.salesOrder.findMany({
        where: {
          distributorId: distId,
          status: { notIn: ['PAID', 'CANCELLED', 'DELIVERY_FAILED'] },
          createdAt: { gte: monthStart, lte: monthEnd },
          OR: [
            { items: { some: { isPromotion: true } } },
            { items: { some: { discountAmount: { gt: 0 } } } },
            { invoice: { invoiceDiscountAmount: { gt: 0 } } },
          ],
        },
        select: { id: true, orderCode: true, status: true },
      }),
    ]);

    const eligibleOrders: any[] = [];
    const freeItemMap = new Map<
      string,
      { productId: string; sku: string; productName: string; unit: string; basePrice: number; freeQuantity: number }
    >();
    let totalCashAmount = 0;

    for (const so of paidOrders) {
      let orderItemDiscount = 0;
      const orderFreeItems: any[] = [];
      const promoNames = new Set<string>();

      for (const it of so.items || []) {
        const effQty = this.resolveEffectiveQty(it);
        if (effQty <= 0) continue;

        if (it.appliedPromotion?.name) {
          promoNames.add(it.appliedPromotion.name);
        }

        if (it.isPromotion) {
          const pId = it.productId.toString();
          const prev = freeItemMap.get(pId) || {
            productId: pId,
            sku: it.product?.sku || '',
            productName: it.product?.name || 'Sản phẩm KM',
            unit: it.product?.unit || 'THÙNG',
            basePrice: Number(it.product?.basePrice || 0),
            freeQuantity: 0,
          };
          prev.freeQuantity += effQty;
          freeItemMap.set(pId, prev);

          orderFreeItems.push({
            productId: pId,
            sku: it.product?.sku || '',
            productName: it.product?.name || '',
            unit: it.product?.unit || 'THÙNG',
            quantity: effQty,
          });
        } else {
          const rawDiscount = Number(it.discountAmount || 0);
          if (rawDiscount > 0) {
            const orderedQty = Math.max(1, Number(it.quantity || 1));
            const ratio = Math.min(1, effQty / orderedQty);
            orderItemDiscount += Math.round(rawDiscount * ratio);
          }
        }
      }

      const invoiceDiscount = Number(so.invoice?.invoiceDiscountAmount || 0);
      const orderCash = orderItemDiscount + invoiceDiscount;

      if (orderCash <= 0 && orderFreeItems.length === 0) {
        continue;
      }

      totalCashAmount += orderCash;
      eligibleOrders.push({
        salesOrderId: so.id.toString(),
        orderCode: so.orderCode,
        createdAt: so.createdAt,
        retailerName: so.retailer?.name || '',
        retailerCode: so.retailer?.code || '',
        cashAmount: Math.round(orderCash),
        freeItems: orderFreeItems,
        promotionNames: Array.from(promoNames),
      });
    }

    const freeItemsSummary = Array.from(freeItemMap.values());
    const estimatedGoodsValue = freeItemsSummary.reduce(
      (sum, f) => sum + f.freeQuantity * f.basePrice,
      0,
    );

    return {
      distributorId: distId.toString(),
      windowInfo: this.evaluateClaimWindow(claimMonth),
      eligibleOrdersCount: eligibleOrders.length,
      eligibleOrders,
      totalCashAmount: Math.round(totalCashAmount),
      freeItemsSummary,
      totalFreeQty: freeItemsSummary.reduce((s, f) => s + f.freeQuantity, 0),
      estimatedGoodsValue: Math.round(estimatedGoodsValue),
      unclosedPromoOrdersCount: unclosedOrders.length,
      unclosedPromoOrders: unclosedOrders.map((o) => ({
        id: o.id.toString(),
        orderCode: o.orderCode,
        status: o.status,
      })),
    };
  }

  /**
   * NPP gửi yêu cầu Thu hồi khuyến mãi (chỉ gom đơn PAID, mặc định kiểm tra ngày 01-10 tháng sau)
   */
  async createClaim(
    distributorId: string | number | bigint,
    body: { claimMonth?: string; notes?: string; allowOverride?: boolean },
    user?: any,
  ) {
    if (!distributorId || String(distributorId).toUpperCase() === 'ALL') {
      throw new BadRequestException('Vui lòng chọn Nhà phân phối để lập phiếu thu hồi');
    }

    const preview = await this.previewMonthlyClaim(distributorId, body.claimMonth);
    const roleCode = String(user?.roleCode || user?.role?.code || user?.role || '').toUpperCase();
    const canOverrideWindow = roleCode === 'ADMIN' || roleCode === 'ACCOUNTANT';
    const requestedOverride = Boolean(body.allowOverride);

    if (!preview.windowInfo.isInWindow) {
      if (requestedOverride && !canOverrideWindow) {
        throw new ForbiddenException(
          'Chỉ Quản trị viên (ADMIN) hoặc Kế toán NPP (ACCOUNTANT) mới được phép lập hồ sơ thu hồi khuyến mãi ngoài khung ngày 01–10.',
        );
      }
      if (!requestedOverride) {
        throw new BadRequestException(
          `${preview.windowInfo.message} Hệ thống chỉ mở thu hồi chuẩn từ ngày 01 đến 10 của tháng kế tiếp.`,
        );
      }
    }

    if (preview.eligibleOrdersCount === 0) {
      throw new BadRequestException(
        `Không có đơn hàng ở trạng thái "Đã đóng" (PAID) nào phát sinh tiền hoặc hàng khuyến mãi chưa thu hồi trong tháng ${preview.windowInfo.claimMonth}.`,
      );
    }

    const distId = BigInt(distributorId);
    const ymCompact = preview.windowInfo.claimMonth.replace('-', '');
    const claimCode = `THKM-${ymCompact}-${Math.floor(1000 + Math.random() * 9000)}`;

    const created = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.promotionClaim.create({
        data: {
          claimCode,
          distributorId: distId,
          claimMonth: preview.windowInfo.claimMonth,
          totalOrdersCount: preview.eligibleOrdersCount,
          totalCashAmount: preview.totalCashAmount,
          usedCashAmount: 0,
          status: 'PENDING_APPROVAL',
          isWindowOverride: !preview.windowInfo.isInWindow && Boolean(body.allowOverride),
          notes: body.notes?.trim() || null,
          createdById: user?.id ? BigInt(user.id) : null,
          items: {
            create: preview.freeItemsSummary.map((fi) => ({
              productId: BigInt(fi.productId),
              freeQuantity: fi.freeQuantity,
              usedQuantity: 0,
            })),
          },
          orders: {
            create: preview.eligibleOrders.map((o) => ({
              salesOrderId: BigInt(o.salesOrderId),
              cashAmount: o.cashAmount,
            })),
          },
        },
        include: {
          distributor: { select: { id: true, code: true, name: true } },
          items: { include: { product: { select: { id: true, sku: true, name: true, unit: true } } } },
        },
      });

      return claim;
    });

    // Thông báo tới Admin công ty chủ quản để phê duyệt
    try {
      await this.notificationService.notifyRoleUsers(null, ['ADMIN'], {
        type: 'PROMOTION_CLAIM_SUBMITTED' as any,
        title: `Yêu cầu thu hồi KM mới: ${created.claimCode}`,
        body: `${created.distributor?.name || 'NPP'} gửi thu hồi KM tháng ${created.claimMonth}: ${preview.totalCashAmount.toLocaleString('vi-VN')} đ & ${preview.totalFreeQty} ĐVT hàng KM (${preview.eligibleOrdersCount} đơn đã đóng).`,
        senderId: user?.id ? BigInt(user.id) : null,
        referenceId: created.id,
        refType: 'PROMOTION_CLAIM',
        navigateTo: '/promotions/claims',
      });
    } catch {
      // ignore notification failure
    }

    return this.serializeClaim(created);
  }

  private serializeClaim(c: any) {
    const totalCash = Number(c.totalCashAmount || 0);
    const usedCash = Number(c.usedCashAmount || 0);

    return {
      id: c.id.toString(),
      claimCode: c.claimCode,
      distributorId: c.distributorId.toString(),
      distributor: c.distributor
        ? {
            id: c.distributor.id.toString(),
            code: c.distributor.code,
            name: c.distributor.name,
          }
        : null,
      claimMonth: c.claimMonth,
      totalOrdersCount: c.totalOrdersCount,
      totalCashAmount: totalCash,
      usedCashAmount: usedCash,
      remainingCashAmount: Math.max(0, totalCash - usedCash),
      status: c.status,
      isWindowOverride: Boolean(c.isWindowOverride),
      notes: c.notes,
      rejectionReason: c.rejectionReason,
      approvedAt: c.approvedAt,
      createdAt: c.createdAt,
      createdBy: c.createdBy
        ? { id: c.createdBy.id.toString(), fullName: c.createdBy.fullName }
        : null,
      approvedBy: c.approvedBy
        ? { id: c.approvedBy.id.toString(), fullName: c.approvedBy.fullName }
        : null,
      items: (c.items || []).map((it: any) => ({
        id: it.id.toString(),
        productId: it.productId.toString(),
        sku: it.product?.sku || '',
        productName: it.product?.name || '',
        unit: it.product?.unit || 'THÙNG',
        freeQuantity: Number(it.freeQuantity || 0),
        usedQuantity: Number(it.usedQuantity || 0),
        remainingQuantity: Math.max(0, Number(it.freeQuantity || 0) - Number(it.usedQuantity || 0)),
      })),
      orders: (c.orders || []).map((o: any) => ({
        id: o.id.toString(),
        salesOrderId: o.salesOrderId.toString(),
        orderCode: o.salesOrder?.orderCode || '',
        cashAmount: Number(o.cashAmount || 0),
      })),
      deductions: (c.deductions || []).map((d: any) => ({
        id: d.id.toString(),
        purchaseOrderId: d.purchaseOrderId.toString(),
        poCode: d.purchaseOrder?.poCode || '',
        cashDeducted: Number(d.cashDeducted || 0),
        freeGoodsValueDeducted: Number(d.freeGoodsValueDeducted || 0),
        freeItems: d.freeItemsJson ? JSON.parse(d.freeItemsJson) : [],
        createdAt: d.createdAt,
      })),
    };
  }

  async getClaims(filters: { distributorId?: any; status?: string; claimMonth?: string } = {}) {
    const where: any = {};
    if (filters.distributorId && String(filters.distributorId).toUpperCase() !== 'ALL') {
      where.distributorId = BigInt(filters.distributorId);
    }
    if (filters.status && filters.status !== 'ALL') {
      where.status = filters.status;
    }
    if (filters.claimMonth) {
      where.claimMonth = filters.claimMonth;
    }

    const claims = await this.prisma.promotionClaim.findMany({
      where,
      include: {
        distributor: { select: { id: true, code: true, name: true } },
        createdBy: { select: { id: true, fullName: true } },
        approvedBy: { select: { id: true, fullName: true } },
        items: {
          include: {
            product: { select: { id: true, sku: true, name: true, unit: true } },
          },
        },
        orders: {
          include: {
            salesOrder: { select: { id: true, orderCode: true } },
          },
        },
        deductions: {
          include: {
            purchaseOrder: { select: { id: true, poCode: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return claims.map((c) => this.serializeClaim(c));
  }

  async approveClaim(claimId: string, adminUser?: any) {
    const claim = await this.prisma.promotionClaim.findUnique({
      where: { id: BigInt(claimId) },
      include: { distributor: true },
    });
    if (!claim) {
      throw new NotFoundException('Không tìm thấy phiếu thu hồi khuyến mãi');
    }
    if (claim.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException('Chỉ có thể duyệt phiếu thu hồi đang chờ phê duyệt');
    }

    const updated = await this.prisma.promotionClaim.update({
      where: { id: claim.id },
      data: {
        status: 'APPROVED',
        approvedById: adminUser?.id ? BigInt(adminUser.id) : null,
        approvedAt: new Date(),
      },
      include: {
        distributor: { select: { id: true, code: true, name: true } },
        items: { include: { product: { select: { id: true, sku: true, name: true, unit: true } } } },
      },
    });

    try {
      await this.notificationService.notifyRoleUsers(claim.distributorId, ['ACCOUNTANT'], {
        type: 'PROMOTION_CLAIM_APPROVED' as any,
        title: `Đã duyệt thu hồi KM: ${claim.claimCode}`,
        body: `Phiếu thu hồi KM tháng ${claim.claimMonth} (${Number(claim.totalCashAmount).toLocaleString('vi-VN')} đ) đã được duyệt. Hệ thống sẽ tự động trừ tiền & hàng vào đơn đặt hàng PO tiếp theo.`,
        senderId: adminUser?.id ? BigInt(adminUser.id) : null,
        referenceId: claim.id,
        refType: 'PROMOTION_CLAIM',
        navigateTo: '/purchase/purchase-orders',
      });
    } catch {
      // ignore
    }

    return this.serializeClaim(updated);
  }

  async rejectClaim(claimId: string, reason: string, adminUser?: any) {
    if (!reason || !reason.trim()) {
      throw new BadRequestException('Vui lòng nhập lý do từ chối phiếu thu hồi khuyến mãi');
    }
    const cleanReason = reason.trim();
    const claim = await this.prisma.promotionClaim.findUnique({
      where: { id: BigInt(claimId) },
    });
    if (!claim) {
      throw new NotFoundException('Không tìm thấy phiếu thu hồi khuyến mãi');
    }
    if (claim.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException('Chỉ có thể từ chối phiếu thu hồi đang chờ phê duyệt');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // Giải phóng các đơn PAID để NPP có thể tổng hợp lại nếu cần
      await tx.promotionClaimOrder.deleteMany({
        where: { claimId: claim.id },
      });

      return tx.promotionClaim.update({
        where: { id: claim.id },
        data: {
          status: 'REJECTED',
          rejectionReason: cleanReason,
          approvedById: adminUser?.id ? BigInt(adminUser.id) : null,
          approvedAt: new Date(),
        },
        include: {
          distributor: { select: { id: true, code: true, name: true } },
          items: { include: { product: { select: { id: true, sku: true, name: true, unit: true } } } },
        },
      });
    });

    try {
      await this.notificationService.notifyRoleUsers(claim.distributorId, ['ACCOUNTANT'], {
        type: 'PROMOTION_CLAIM_REJECTED' as any,
        title: `Từ chối thu hồi KM: ${claim.claimCode}`,
        body: `Phiếu thu hồi KM tháng ${claim.claimMonth} bị từ chối. Lý do: ${updated.rejectionReason}`,
        senderId: adminUser?.id ? BigInt(adminUser.id) : null,
        referenceId: claim.id,
        refType: 'PROMOTION_CLAIM',
        navigateTo: '/promotions/claims',
      });
    } catch {
      // ignore
    }

    return this.serializeClaim(updated);
  }

  /**
   * Lấy số dư tiền & hàng KM đã được Admin duyệt còn lại của NPP để tự động trừ vào đơn PO
   */
  async getAvailableRecoveryBalance(distributorId: string | number | bigint) {
    if (!distributorId || String(distributorId).toUpperCase() === 'ALL') {
      return { totalRemainingCash: 0, freeItemsBalance: [], claims: [] };
    }

    const claims = await this.prisma.promotionClaim.findMany({
      where: {
        distributorId: BigInt(distributorId),
        status: { in: ['APPROVED', 'PARTIALLY_APPLIED'] },
      },
      include: {
        items: {
          include: {
            product: { select: { id: true, sku: true, name: true, unit: true, basePrice: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    let totalRemainingCash = 0;
    const freeItemMap = new Map<
      string,
      { productId: string; sku: string; productName: string; unit: string; remainingQuantity: number }
    >();

    for (const c of claims) {
      const remCash = Math.max(0, Number(c.totalCashAmount) - Number(c.usedCashAmount));
      totalRemainingCash += remCash;

      for (const it of c.items || []) {
        const remQty = Math.max(0, Number(it.freeQuantity) - Number(it.usedQuantity));
        if (remQty <= 0) continue;

        const pId = it.productId.toString();
        const prev = freeItemMap.get(pId) || {
          productId: pId,
          sku: it.product?.sku || '',
          productName: it.product?.name || '',
          unit: it.product?.unit || 'THÙNG',
          remainingQuantity: 0,
        };
        prev.remainingQuantity += remQty;
        freeItemMap.set(pId, prev);
      }
    }

    return {
      totalRemainingCash: Math.round(totalRemainingCash),
      freeItemsBalance: Array.from(freeItemMap.values()),
      claimsCount: claims.length,
      claims: claims.map((c) => ({
        id: c.id.toString(),
        claimCode: c.claimCode,
        claimMonth: c.claimMonth,
        remainingCashAmount: Math.max(0, Number(c.totalCashAmount) - Number(c.usedCashAmount)),
      })),
    };
  }
}
