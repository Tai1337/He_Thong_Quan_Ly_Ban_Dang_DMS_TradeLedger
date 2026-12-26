import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AdjustmentType, DocStatus, NotificationType, StockStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { AlertService } from '../monitoring/alert.service';
import { breakDownQuantity, computeExpiryMeta, getStartOfToday } from './utils/uom.util';

@Injectable()
export class StockExpiryService implements OnModuleInit {
  private readonly logger = new Logger(StockExpiryService.name);
  private lastScanAt: Date | null = null;
  private lastScanSummary: any = null;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notificationService?: NotificationService,
    @Optional() private readonly alertService?: AlertService,
  ) {}

  async onModuleInit() {
    // Quét tự động nhẹ khi server khởi động (không chặn boot nếu DB chưa sẵn sàng)
    const timer = setTimeout(() => {
      this.scanAndExpireLots({ source: 'STARTUP' }).catch((err) => {
        this.logger.warn(`Startup expiry scan skipped: ${err?.message || err}`);
      });
    }, 3500);
    timer.unref?.();
  }

  /**
   * Lịch tự động chạy 00:05 hằng ngày chuyển lô GOOD quá hạn sang EXPIRED & cảnh báo cận date
   */
  @Cron('5 0 * * *')
  async scheduledDailyExpiryScan() {
    this.logger.log('Running scheduled 00:05 daily stock expiry scan...');
    try {
      const summary = await this.scanAndExpireLots({ source: 'CRON_00_05' });
      if (summary?.transitionedLotsCount > 0) {
        void this.alertService?.sendAlert({
          severity: 'WARNING',
          category: 'CRON_JOB',
          title: `Quét kho 00:05 phát hiện ${summary.transitionedLotsCount} lô hàng quá hạn`,
          message:
            'Tác vụ định kỳ 00:05 đã tự động chuyển các lô hàng quá hạn sử dụng sang trạng thái EXPIRED và lập phiếu điều chỉnh tồn kho.',
          dedupeKey: 'cron:stock-expiry-daily',
          metadata: {
            transitionedLotsCount: summary.transitionedLotsCount,
            totalExpiredUnits: summary.totalExpiredUnits,
            nearExpiry30Count: summary.nearExpiry30Count,
            adjustments: summary.createdAdjustmentCodes,
          },
        });
      }
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      this.logger.error(`Scheduled daily expiry scan failed: ${errMsg}`, err?.stack);
      void this.alertService?.sendAlert({
        severity: 'CRITICAL',
        category: 'CRON_JOB',
        title: 'Tác vụ quét hạn sử dụng hàng ngày (00:05) thất bại',
        message: errMsg,
        dedupeKey: 'cron:stock-expiry-failed',
        metadata: {
          job: 'scheduledDailyExpiryScan',
          stack: err?.stack ? String(err.stack).slice(0, 1500) : undefined,
        },
      });
    }
  }

  /**
   * Quét toàn bộ (hoặc theo 1 NPP) các lô GOOD có expiryDate < 00:00 hôm nay -> chuyển EXPIRED
   * Kèm tạo phiếu InventoryAdjustment (STATUS_CHANGE, COMPLETED) và bắn thông báo cho Thủ kho + Kinh doanh
   */
  async scanAndExpireLots(params: {
    distributorId?: string | number | bigint;
    triggeredByUserId?: string | number | null;
    source?: string;
  } = {}) {
    const today = getStartOfToday();
    const in30Days = new Date(today.getTime() + 30 * 86400000);
    const whereDist =
      params.distributorId && String(params.distributorId).toUpperCase() !== 'ALL'
        ? { distributorId: BigInt(params.distributorId) }
        : {};

    const expiredGoodLots = await this.prisma.stockLot.findMany({
      where: {
        status: StockStatus.GOOD,
        expiryDate: { lt: today },
        warehouse: whereDist,
      },
      include: {
        warehouse: { select: { id: true, distributorId: true, code: true, name: true } },
        product: { select: { sku: true, name: true } },
        stockBalance: true,
      },
    });

    // Nhóm theo kho để sinh 1 phiếu InventoryAdjustment audit gọn gàng mỗi kho
    const byWarehouse = new Map<string, typeof expiredGoodLots>();
    for (const lot of expiredGoodLots) {
      const key = lot.warehouseId.toString();
      if (!byWarehouse.has(key)) byWarehouse.set(key, []);
      byWarehouse.get(key)!.push(lot);
    }

    const createdAdjustments: string[] = [];
    let transitionedCount = 0;
    let totalExpiredUnits = 0;
    const dateTag = today.toISOString().slice(0, 10).replace(/-/g, '');

    for (const [, whLots] of byWarehouse.entries()) {
      const wh = whLots[0].warehouse;
      await this.prisma.$transaction(async (tx) => {
        const adjItems: any[] = [];
        for (const lot of whLots) {
          const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
          const reserved = Number(lot.stockBalance?.quantityReserved || 0);

          const existingExpired = await tx.stockLot.findUnique({
            where: {
              productId_warehouseId_lotNumber_status: {
                productId: lot.productId,
                warehouseId: lot.warehouseId,
                lotNumber: lot.lotNumber,
                status: StockStatus.EXPIRED,
              },
            },
            include: { stockBalance: true },
          });

          let auditLotId = lot.id;
          if (!existingExpired) {
            await tx.stockLot.update({
              where: { id: lot.id },
              data: { status: StockStatus.EXPIRED },
            });
            if (reserved > 0) {
              // Chỉ giải phóng reserved nếu không có đơn ALLOCATED/SHIPPED thực sự đang giữ
              const activeAllocs = await tx.salesOrderItemAllocation.count({
                where: {
                  lotId: lot.id,
                  salesOrderItem: {
                    salesOrder: { status: { in: ['ALLOCATED', 'SHIPPED'] } },
                  },
                },
              });
              if (activeAllocs === 0) {
                await tx.stockBalance.update({
                  where: { lotId: lot.id },
                  data: { quantityReserved: 0 },
                });
              }
            }
          } else {
            // Đã tồn tại lô EXPIRED trùng số lô -> gộp tồn sang lô EXPIRED đích
            auditLotId = existingExpired.id;
            const targetOnHand = Number(existingExpired.stockBalance?.quantityOnHand || 0);
            await tx.stockBalance.upsert({
              where: { lotId: existingExpired.id },
              update: { quantityOnHand: targetOnHand + onHand },
              create: { lotId: existingExpired.id, quantityOnHand: onHand, quantityReserved: 0 },
            });
            if (lot.stockBalance) {
              await tx.stockBalance.update({
                where: { lotId: lot.id },
                data: { quantityOnHand: 0, quantityReserved: 0 },
              });
            }
          }

          transitionedCount++;
          totalExpiredUnits += onHand;
          adjItems.push({
            lotId: auditLotId,
            quantity: onHand,
            fromStatus: StockStatus.GOOD,
            toStatus: StockStatus.EXPIRED,
          });
        }

        if (adjItems.length > 0) {
          const adjustmentCode = `ADJ-EXP-${dateTag}-${Math.floor(1000 + Math.random() * 9000)}`;
          await tx.inventoryAdjustment.create({
            data: {
              adjustmentCode,
              distributorId: wh.distributorId,
              warehouseId: wh.id,
              adjustmentType: AdjustmentType.STATUS_CHANGE,
              status: DocStatus.COMPLETED,
              reason: `Tự động chuyển trạng thái ${adjItems.length} lô quá hạn sử dụng (${params.source || 'MANUAL'})`,
              createdById: params.triggeredByUserId ? BigInt(params.triggeredByUserId) : null,
              approvedById: params.triggeredByUserId ? BigInt(params.triggeredByUserId) : null,
              approvedAt: new Date(),
              items: { create: adjItems },
            },
          });
          createdAdjustments.push(adjustmentCode);
        }
      });

      // Thông báo Thủ kho + Kế toán về các lô vừa chuyển sang hết hạn
      if (this.notificationService) {
        await this.notificationService.notifyRoleUsers(wh.distributorId, ['WAREHOUSE_KEEPER', 'ACCOUNTANT'], {
          type: NotificationType.STOCK_EXPIRED,
          title: `Phát hiện ${whLots.length} lô hàng hết hạn tại ${wh.name}`,
          body: `Hệ thống đã tự động chuyển ${whLots.length} lô quá hạn sang trạng thái EXPIRED. Vui lòng chuyển kho cách ly hoặc lập phiếu hủy / trả NCC.`,
          referenceId: wh.id,
          refType: 'STOCK_EXPIRY',
          navigateTo: '/inventory/expiry?alertLevel=EXPIRED',
        });
      }
    }

    // Quét cảnh báo cận date <= 30 ngày cho Thủ kho + Kinh doanh (SALES) để kịp chạy chương trình đẩy hàng
    const nearExpiryLots = await this.prisma.stockLot.findMany({
      where: {
        status: StockStatus.GOOD,
        expiryDate: { gte: today, lte: in30Days },
        warehouse: whereDist,
        stockBalance: { quantityOnHand: { gt: 0 } },
      },
      include: { warehouse: { select: { distributorId: true } } },
    });

    if (nearExpiryLots.length > 0 && this.notificationService && params.source !== 'STARTUP') {
      const distIds = Array.from(new Set(nearExpiryLots.map((l) => l.warehouse.distributorId.toString())));
      for (const distIdStr of distIds) {
        const distLotsCount = nearExpiryLots.filter(
          (l) => l.warehouse.distributorId.toString() === distIdStr,
        ).length;
        await this.notificationService.notifyRoleUsers(BigInt(distIdStr), ['WAREHOUSE_KEEPER', 'SALES'], {
          type: NotificationType.STOCK_NEAR_EXPIRY,
          title: `Cảnh báo ${distLotsCount} lô hàng cận date (≤ 30 ngày)`,
          body: `Có ${distLotsCount} lô hàng sắp hết hạn trong 30 ngày tới. Bộ phận Kinh doanh nên sớm chạy khuyến mãi đẩy hàng FEFO.`,
          refType: 'STOCK_NEAR_EXPIRY',
          navigateTo: '/inventory/expiry?alertLevel=CRITICAL_30',
        });
      }
    }

    this.lastScanAt = new Date();
    this.lastScanSummary = {
      scannedAt: this.lastScanAt.toISOString(),
      source: params.source || 'MANUAL',
      transitionedLotsCount: transitionedCount,
      totalExpiredUnits,
      nearExpiry30Count: nearExpiryLots.length,
      createdAdjustmentCodes: createdAdjustments,
    };

    return this.lastScanSummary;
  }

  /**
   * API Giám sát Hạn sử dụng FEFO theo 4 tầng cảnh báo + KPI
   */
  async getExpiryMonitor(distributorId?: string | number | bigint, filters: any = {}) {
    const where: any = {
      stockBalance: { quantityOnHand: { gt: 0 } },
    };
    if (distributorId && String(distributorId).toUpperCase() !== 'ALL') {
      where.warehouse = { distributorId: BigInt(distributorId) };
    }
    if (filters.warehouseId) {
      where.warehouseId = BigInt(filters.warehouseId);
    }
    if (filters.status && filters.status !== 'ALL') {
      where.status = filters.status;
    }
    if (filters.search && String(filters.search).trim()) {
      const q = String(filters.search).trim();
      where.OR = [
        { lotNumber: { contains: q } },
        { product: { sku: { contains: q } } },
        { product: { name: { contains: q } } },
      ];
    }

    const lots = await this.prisma.stockLot.findMany({
      where,
      include: {
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            unit: true,
            retailUnit: true,
            conversionRate: true,
            basePrice: true,
          },
        },
        warehouse: { select: { id: true, code: true, name: true, type: true } },
        palletSlot: { select: { id: true, code: true } },
        stockBalance: true,
      },
      orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
    });

    const summary = {
      expired: { lots: 0, qty: 0, value: 0 },
      critical30: { lots: 0, qty: 0, value: 0 },
      warning60: { lots: 0, qty: 0, value: 0 },
      safe: { lots: 0, qty: 0, value: 0 },
      defective: { lots: 0, qty: 0, value: 0 },
    };

    const rows = lots.map((lot) => {
      const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
      const reserved = Number(lot.stockBalance?.quantityReserved || 0);
      const avail = Math.max(0, onHand - reserved);
      const price = Number(lot.product.basePrice || 0);
      const value = Math.round(onHand * price);
      const uom = breakDownQuantity(onHand, lot.product.conversionRate);
      const expMeta = computeExpiryMeta(lot.expiryDate);

      if (lot.status === 'DEFECTIVE') {
        summary.defective.lots++;
        summary.defective.qty += onHand;
        summary.defective.value += value;
      }
      if (lot.status === 'EXPIRED' || expMeta.alertLevel === 'EXPIRED') {
        summary.expired.lots++;
        summary.expired.qty += onHand;
        summary.expired.value += value;
      } else if (expMeta.alertLevel === 'CRITICAL_30') {
        summary.critical30.lots++;
        summary.critical30.qty += onHand;
        summary.critical30.value += value;
      } else if (expMeta.alertLevel === 'WARNING_60') {
        summary.warning60.lots++;
        summary.warning60.qty += onHand;
        summary.warning60.value += value;
      } else {
        summary.safe.lots++;
        summary.safe.qty += onHand;
        summary.safe.value += value;
      }

      return {
        id: lot.id.toString(),
        lotNumber: lot.lotNumber,
        status: lot.status,
        productId: lot.product.id.toString(),
        sku: lot.product.sku,
        productName: lot.product.name,
        unit: lot.product.unit,
        retailUnit: lot.product.retailUnit || 'Gói',
        conversionRate: lot.product.conversionRate || 1,
        warehouseId: lot.warehouse.id.toString(),
        warehouseCode: lot.warehouse.code,
        warehouseName: lot.warehouse.name,
        warehouseType: lot.warehouse.type,
        palletCode: lot.palletSlot?.code || lot.locationCode || null,
        mfgDate: lot.manufactureDate ? lot.manufactureDate.toLocaleDateString('en-GB') : '',
        expDate: expMeta.expDateStr,
        expiryDateIso: expMeta.expiryDateIso,
        daysUntilExpiry: expMeta.daysUntilExpiry,
        alertLevel: lot.status === 'EXPIRED' ? 'EXPIRED' : expMeta.alertLevel,
        quantityOnHand: onHand,
        quantityReserved: reserved,
        quantityAvailable: avail,
        qtyBig: uom.qtyBig,
        qtySmall: uom.qtySmall,
        estimatedValue: value,
      };
    });

    const filteredRows =
      filters.alertLevel && filters.alertLevel !== 'ALL'
        ? rows.filter((r) =>
            filters.alertLevel === 'DEFECTIVE'
              ? r.status === 'DEFECTIVE'
              : r.alertLevel === filters.alertLevel,
          )
        : rows;

    return {
      lastScanAt: this.lastScanAt ? this.lastScanAt.toISOString() : null,
      lastScanSummary: this.lastScanSummary,
      summary,
      data: filteredRows,
    };
  }
}
