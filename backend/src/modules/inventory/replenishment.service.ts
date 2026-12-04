import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { breakDownQuantity, getStartOfToday } from './utils/uom.util';

@Injectable()
export class ReplenishmentService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tự động tính đề xuất đặt hàng PO theo công thức chuẩn chuỗi cung ứng:
   *   SuggestedQty = max(0, ceil(AvgDailySales * (LeadTimeDays + SafetyStockDays)) - (AvailableStock + InTransitPOQty))
   *   (và đảm bảo không thấp hơn MinStockQty)
   */
  async getReorderSuggestions(distributorId?: string | number | bigint, filters: any = {}) {
    const distId = distributorId && String(distributorId).toUpperCase() !== 'ALL' ? BigInt(distributorId) : 1n;
    const defaultLeadTime = Math.max(1, Number(filters.leadTimeDays) || 3);
    const defaultSafetyDays = Math.max(1, Number(filters.safetyStockDays) || 4);
    const windowDays = Math.max(7, Math.min(90, Number(filters.reviewWindowDays) || 30));

    let warehouseId: bigint | null = filters.warehouseId ? BigInt(filters.warehouseId) : null;
    if (!warehouseId) {
      const salesWh = await this.prisma.warehouse.findFirst({
        where: { distributorId: distId, type: 'SALES', status: true },
        orderBy: { id: 'asc' },
      });
      warehouseId = salesWh?.id || null;
    }

    const sinceDate = new Date(Date.now() - windowDays * 86400000);
    const today = getStartOfToday();

    const [products, rules, lots, salesOutTxns, inTransitPoItems] = await Promise.all([
      this.prisma.product.findMany({
        where: { status: true, NOT: { productType: 'REJECTED' } },
        select: {
          id: true,
          sku: true,
          name: true,
          unit: true,
          retailUnit: true,
          conversionRate: true,
          basePrice: true,
          category: { select: { name: true } },
        },
        orderBy: { sku: 'asc' },
      }),
      warehouseId
        ? this.prisma.stockReorderRule.findMany({
            where: { distributorId: distId, warehouseId, isActive: true },
          })
        : [],
      this.prisma.stockLot.findMany({
        where: {
          ...(warehouseId ? { warehouseId } : { warehouse: { distributorId: distId, type: 'SALES' } }),
          status: 'GOOD',
          OR: [{ expiryDate: null }, { expiryDate: { gte: today } }],
        },
        include: { stockBalance: true },
      }),
      this.prisma.inventoryTransaction.findMany({
        where: {
          direction: 'OUT',
          referenceType: 'SALES_ORDER',
          createdAt: { gte: sinceDate },
          warehouse: { distributorId: distId },
        },
        include: { stockLot: { select: { productId: true } } },
      }),
      this.prisma.purchaseOrderItem.findMany({
        where: {
          purchaseOrder: {
            distributorId: distId,
            ...(warehouseId ? { warehouseId } : {}),
            status: { in: ['PENDING_APPROVAL', 'WAITING_RECEIVE', 'PARTIALLY_RECEIVED'] },
          },
        },
        select: { productId: true, quantity: true, quantityReceived: true },
      }),
    ]);

    const ruleMap = new Map<string, any>(
      (rules as any[]).map((r) => [r.productId.toString(), r] as [string, any]),
    );
    const availMap = new Map<string, number>();
    for (const lot of lots) {
      const pid = lot.productId.toString();
      const avail = Math.max(
        0,
        Number(lot.stockBalance?.quantityOnHand || 0) - Number(lot.stockBalance?.quantityReserved || 0),
      );
      availMap.set(pid, (availMap.get(pid) || 0) + avail);
    }

    const salesMap = new Map<string, number>();
    for (const txn of salesOutTxns) {
      const pid = txn.stockLot?.productId?.toString();
      if (!pid) continue;
      salesMap.set(pid, (salesMap.get(pid) || 0) + Number(txn.quantity || 0));
    }

    const inTransitMap = new Map<string, number>();
    for (const poItem of inTransitPoItems) {
      const pid = poItem.productId.toString();
      const pending = Math.max(0, Number(poItem.quantity || 0) - Number(poItem.quantityReceived || 0));
      inTransitMap.set(pid, (inTransitMap.get(pid) || 0) + pending);
    }

    const rows = products.map((p) => {
      const pid = p.id.toString();
      const rule = ruleMap.get(pid);
      const leadTimeDays = rule?.leadTimeDays ?? defaultLeadTime;
      const safetyStockDays = rule?.safetyStockDays ?? defaultSafetyDays;
      const minStockQty = rule ? Number(rule.minStockQty) : 10;

      const availableStock = Math.round((availMap.get(pid) || 0) * 100) / 100;
      const inTransitQty = Math.round((inTransitMap.get(pid) || 0) * 100) / 100;
      const soldLastWindow = Math.round((salesMap.get(pid) || 0) * 100) / 100;
      const avgDailySales = Math.round((soldLastWindow / windowDays) * 100) / 100;

      const targetByVelocity = Math.ceil(avgDailySales * (leadTimeDays + safetyStockDays));
      const targetStock = Math.max(minStockQty, targetByVelocity);
      const effectiveStock = availableStock + inTransitQty;
      const suggestedOrderQty = Math.max(0, Math.ceil(targetStock - effectiveStock));

      const daysOfCoverage =
        avgDailySales > 0 ? Math.round((effectiveStock / avgDailySales) * 10) / 10 : null;

      let urgency: 'CRITICAL' | 'WARNING' | 'OK' = 'OK';
      if (suggestedOrderQty > 0 && (availableStock <= 0 || (daysOfCoverage !== null && daysOfCoverage <= leadTimeDays))) {
        urgency = 'CRITICAL';
      } else if (suggestedOrderQty > 0) {
        urgency = 'WARNING';
      }

      const unitPrice = Number(p.basePrice || 0);
      const uom = breakDownQuantity(availableStock, p.conversionRate);

      return {
        productId: pid,
        sku: p.sku,
        productName: p.name,
        categoryName: p.category?.name || 'Khác',
        unit: p.unit,
        retailUnit: p.retailUnit || 'Gói',
        conversionRate: p.conversionRate || 1,
        unitPrice,
        availableStock,
        qtyBig: uom.qtyBig,
        qtySmall: uom.qtySmall,
        inTransitQty,
        soldLastWindow,
        avgDailySales,
        leadTimeDays,
        safetyStockDays,
        minStockQty,
        targetStock,
        daysOfCoverage,
        suggestedOrderQty,
        estimatedPoValue: Math.round(suggestedOrderQty * unitPrice),
        urgency,
      };
    });

    const needOrderOnly = filters.onlySuggested !== 'false';
    const filtered = rows
      .filter((r) => (needOrderOnly ? r.suggestedOrderQty > 0 : true))
      .sort((a, b) => {
        const rank = { CRITICAL: 0, WARNING: 1, OK: 2 };
        if (rank[a.urgency] !== rank[b.urgency]) return rank[a.urgency] - rank[b.urgency];
        return b.suggestedOrderQty - a.suggestedOrderQty;
      });

    return {
      warehouseId: warehouseId ? warehouseId.toString() : null,
      reviewWindowDays: windowDays,
      summary: {
        totalProductsChecked: rows.length,
        criticalCount: rows.filter((r) => r.urgency === 'CRITICAL').length,
        warningCount: rows.filter((r) => r.urgency === 'WARNING').length,
        totalSuggestedQty: rows.reduce((s, r) => s + r.suggestedOrderQty, 0),
        totalEstimatedPoValue: rows.reduce((s, r) => s + r.estimatedPoValue, 0),
      },
      data: filtered,
    };
  }

  async upsertReorderRule(body: any, user?: any) {
    const distributorId = BigInt(body.distributorId || user?.distributorId || 1);
    const warehouseId = BigInt(body.warehouseId);
    const productId = BigInt(body.productId);

    const rule = await this.prisma.stockReorderRule.upsert({
      where: {
        distributorId_warehouseId_productId: { distributorId, warehouseId, productId },
      },
      update: {
        leadTimeDays: Math.max(1, Number(body.leadTimeDays) || 3),
        safetyStockDays: Math.max(0, Number(body.safetyStockDays) || 4),
        minStockQty: Math.max(0, Number(body.minStockQty) || 10),
        maxStockQty: body.maxStockQty != null && body.maxStockQty !== '' ? Number(body.maxStockQty) : null,
        reviewWindowDays: Math.max(7, Number(body.reviewWindowDays) || 30),
        isActive: true,
      },
      create: {
        distributorId,
        warehouseId,
        productId,
        leadTimeDays: Math.max(1, Number(body.leadTimeDays) || 3),
        safetyStockDays: Math.max(0, Number(body.safetyStockDays) || 4),
        minStockQty: Math.max(0, Number(body.minStockQty) || 10),
        maxStockQty: body.maxStockQty != null && body.maxStockQty !== '' ? Number(body.maxStockQty) : null,
        reviewWindowDays: Math.max(7, Number(body.reviewWindowDays) || 30),
      },
    });
    return { id: rule.id.toString(), message: 'Đã cập nhật định mức đặt hàng tự động' };
  }

  /**
   * 1-click tạo PO nháp (DRAFT) trực tiếp từ danh sách đề xuất đặt hàng
   */
  async createDraftPoFromSuggestions(body: any, user?: any) {
    const distributorId = BigInt(body.distributorId || user?.distributorId || 1);
    const warehouseId = BigInt(body.warehouseId);
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất 1 sản phẩm để tạo Đơn đặt hàng PO');
    }

    const supplier =
      (body.supplierId
        ? await this.prisma.supplier.findUnique({ where: { id: BigInt(body.supplierId) } })
        : null) || (await this.prisma.supplier.findFirst({ where: { status: true }, orderBy: { id: 'asc' } }));

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const poCode = `PO-AUTO-${dateStr}-${Math.floor(1000 + Math.random() * 9000)}`;
    const expectedDate = new Date(Date.now() + 3 * 86400000);

    const po = await this.prisma.$transaction(async (tx) => {
      const poItemsData: any[] = [];
      for (const row of items) {
        const qty = Math.max(1, Math.ceil(Number(row.quantity) || 0));
        const prod = await tx.product.findUnique({ where: { id: BigInt(row.productId) } });
        if (!prod) continue;
        poItemsData.push({
          productId: prod.id,
          quantity: qty,
          unitPrice: Number(row.unitPrice ?? prod.basePrice ?? 0),
        });
      }

      if (poItemsData.length === 0) {
        throw new BadRequestException('Không có sản phẩm hợp lệ để tạo PO');
      }

      return tx.purchaseOrder.create({
        data: {
          poCode,
          distributorId,
          warehouseId,
          supplierId: supplier?.id || null,
          status: 'DRAFT',
          expectedDate,
          notes: body.notes || 'Đơn đặt mua hàng tạo tự động từ Đề xuất đặt hàng (Auto-Replenishment)',
          createdById: user?.id ? BigInt(user.id) : null,
          items: { create: poItemsData },
        },
      });
    });

    return {
      id: po.id.toString(),
      poCode: po.poCode,
      message: `Đã tạo Đơn đặt hàng nháp ${po.poCode} từ đề xuất đặt hàng tự động`,
    };
  }
}
