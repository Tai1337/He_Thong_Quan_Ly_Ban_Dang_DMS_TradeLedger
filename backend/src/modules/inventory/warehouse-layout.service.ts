import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ZonePurpose } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  breakDownQuantity,
  computeExpiryMeta,
  getStartOfToday,
  resolveBaseQuantity,
} from './utils/uom.util';

@Injectable()
export class WarehouseLayoutService {
  constructor(private readonly prisma: PrismaService) {}

  private buildDistFilter(distributorId?: string | number | bigint) {
    if (!distributorId || String(distributorId).toUpperCase() === 'ALL') {
      return {};
    }
    return { distributorId: BigInt(distributorId) };
  }

  private toCartons(baseQty: number, conversionRate?: number | null): number {
    const conv = Math.max(1, Number(conversionRate) || 1);
    const safe = Math.max(0, Number(baseQty) || 0);
    if (safe <= 0) return 0;
    return conv > 1 ? Math.ceil(safe / conv) : Math.ceil(safe);
  }

  /**
   * Đồng bộ tóm tắt vị trí (palletSlotId, locationCode, locationName) trên bảng StockLot
   * từ bảng phân bổ đa pallet PalletSlotStock để RPT083 / SalesOrder / PickList hiển thị chính xác.
   */
  async syncLotLocationSummary(tx: any, lotId: bigint) {
    const entries = await tx.palletSlotStock.findMany({
      where: { lotId, quantity: { gt: 0 } },
      include: {
        palletSlot: {
          include: { zone: { select: { name: true, sortOrder: true } } },
        },
      },
      orderBy: [
        { palletSlot: { zone: { sortOrder: 'asc' } } },
        { palletSlot: { rowIndex: 'asc' } },
        { palletSlot: { colIndex: 'asc' } },
      ],
    });

    if (entries.length === 0) {
      await tx.stockLot.update({
        where: { id: lotId },
        data: {
          palletSlotId: null,
          locationCode: null,
          locationName: null,
        },
      });
      return;
    }

    const first = entries[0].palletSlot;
    const locationCode =
      entries.length > 1 ? `${first.code} (+${entries.length - 1})` : first.code;
    const locationName = `${first.zone.name} (${first.label || first.code})`;

    await tx.stockLot.update({
      where: { id: lotId },
      data: {
        palletSlotId: first.id,
        locationCode,
        locationName,
      },
    });
  }

  /**
   * Đảm bảo bất biến tồn kho vị trí: SUM(PalletSlotStock.quantity) <= StockBalance.quantityOnHand.
   * Tự động cắt giảm lượng dư từ các pallet sau cùng nếu lô đã bị xuất giao / điều chỉnh giảm.
   */
  private async reconcileWarehousePalletStocks(warehouseId: bigint) {
    const lotsWithPlaced = await this.prisma.stockLot.findMany({
      where: {
        warehouseId,
        palletSlotStocks: { some: {} },
      },
      include: {
        stockBalance: true,
        palletSlotStocks: {
          include: {
            palletSlot: {
              include: { zone: { select: { sortOrder: true } } },
            },
          },
          orderBy: [
            { palletSlot: { zone: { sortOrder: 'desc' } } },
            { palletSlot: { rowIndex: 'desc' } },
            { palletSlot: { colIndex: 'desc' } },
          ],
        },
      },
    });

    const dirtyLots: Array<{ lotId: bigint; onHand: number; entries: any[] }> = [];
    for (const lot of lotsWithPlaced) {
      const onHand = Math.max(0, Number(lot.stockBalance?.quantityOnHand || 0));
      const placedSum = lot.palletSlotStocks.reduce((s, p) => s + Number(p.quantity || 0), 0);
      if (placedSum > onHand + 0.001) {
        dirtyLots.push({ lotId: lot.id, onHand, entries: lot.palletSlotStocks });
      }
    }

    if (dirtyLots.length === 0) return;

    await this.prisma.$transaction(async (tx) => {
      for (const item of dirtyLots) {
        let excess =
          item.entries.reduce((s, p) => s + Number(p.quantity || 0), 0) - item.onHand;
        for (const entry of item.entries) {
          if (excess <= 0.001) break;
          const q = Number(entry.quantity || 0);
          if (q <= excess + 0.001) {
            await tx.palletSlotStock.delete({ where: { id: entry.id } });
            excess -= q;
          } else {
            await tx.palletSlotStock.update({
              where: { id: entry.id },
              data: { quantity: Math.round((q - excess) * 100) / 100 },
            });
            excess = 0;
          }
        }
        await this.syncLotLocationSummary(tx, item.lotId);
      }
    });
  }

  /**
   * Kiểm tra rào chắn nghiệp vụ ZonePurpose khi xếp 1 lô hàng vào khối pallet thuộc Zone đích.
   */
  private validateZonePlacementRule(
    lot: any,
    zone: { code: string; name: string; zonePurpose: ZonePurpose },
  ) {
    const today = getStartOfToday();
    const expMeta = computeExpiryMeta(lot.expiryDate);
    const isExpired =
      lot.status === 'EXPIRED' || (lot.expiryDate && new Date(lot.expiryDate) < today);
    const isDefective = lot.status === 'DEFECTIVE';
    const isNearExpiry = expMeta.daysUntilExpiry !== null && expMeta.daysUntilExpiry <= 30;
    const isPosm = lot.product?.productType === 'POSM';
    const reserved = Number(lot.stockBalance?.quantityReserved || 0);

    if (zone.zonePurpose === ZonePurpose.AVAILABLE) {
      if (isExpired || isDefective) {
        throw new BadRequestException(
          `Không thể xếp lô ${lot.lotNumber} (${lot.status}) vào Khu Hàng Bán "${zone.name}". Vui lòng xếp vào Khu Cách Ly (Quarantine).`,
        );
      }
      if (isPosm) {
        throw new BadRequestException(
          `Sản phẩm POSM (${lot.product?.sku}) không được xếp vào Khu Hàng Bán "${zone.name}". Vui lòng xếp vào Khu KM & POSM.`,
        );
      }
    } else if (zone.zonePurpose === ZonePurpose.PROMO_POSM) {
      if (isExpired || isDefective) {
        throw new BadRequestException(
          `Không thể xếp hàng hỏng/hết hạn (${lot.lotNumber}) vào Khu KM & POSM "${zone.name}". Vui lòng chuyển sang Khu Cách Ly.`,
        );
      }
    } else if (zone.zonePurpose === ZonePurpose.QUARANTINE) {
      if (!isExpired && !isDefective && !isNearExpiry) {
        throw new BadRequestException(
          `Khu Cách Ly "${zone.name}" chỉ tiếp nhận hàng Lỗi (DEFECTIVE), Hết hạn (EXPIRED) hoặc Cận date ≤ 30 ngày. Nếu hàng bị rách vỡ, hãy tách trạng thái lô sang DEFECTIVE trước.`,
        );
      }
    } else if (zone.zonePurpose === ZonePurpose.STAGING_ALLOCATED) {
      if (isExpired || isDefective) {
        throw new BadRequestException(
          `Không thể đưa hàng hỏng/hết hạn (${lot.lotNumber}) ra Khu Cửa Xuất "${zone.name}".`,
        );
      }
      if (reserved <= 0) {
        throw new BadRequestException(
          `Lô ${lot.lotNumber} chưa có đơn hàng giữ chỗ (Reserved = 0). Khu Cửa Xuất "${zone.name}" chỉ dùng tập kết hàng đã chốt đơn chờ bốc xe.`,
        );
      }
    }
  }

  /**
   * 1. Danh sách Kho Vật Lý kèm thống kê phân khu Zone Logic & KPI tồn
   */
  async getWarehouses(distributorId?: string | number | bigint, filters: any = {}) {
    const where: any = {
      ...this.buildDistFilter(distributorId),
    };
    if (filters.type && filters.type !== 'ALL') {
      where.type = filters.type;
    }
    if (filters.status === 'true' || filters.status === 'false') {
      where.status = filters.status === 'true';
    }

    const warehouses = await this.prisma.warehouse.findMany({
      where,
      include: {
        distributor: { select: { id: true, code: true, name: true } },
        zones: {
          select: { id: true, code: true, name: true, zonePurpose: true, allowMixedSku: true },
          orderBy: { sortOrder: 'asc' },
        },
        _count: { select: { palletSlots: true, stockLots: true } },
        stockLots: {
          include: {
            stockBalance: true,
            product: { select: { basePrice: true } },
          },
        },
      },
      orderBy: [{ distributorId: 'asc' }, { id: 'asc' }],
    });

    return warehouses.map((wh) => {
      let totalOnHand = 0;
      let totalReserved = 0;
      let goodQty = 0;
      let defectiveQty = 0;
      let expiredQty = 0;
      let totalValue = 0;
      let occupiedLots = 0;

      for (const lot of wh.stockLots) {
        const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
        const reserved = Number(lot.stockBalance?.quantityReserved || 0);
        if (onHand > 0) occupiedLots++;
        totalOnHand += onHand;
        totalReserved += reserved;
        totalValue += onHand * Number(lot.product?.basePrice || 0);
        if (lot.status === 'GOOD') goodQty += onHand;
        else if (lot.status === 'DEFECTIVE') defectiveQty += onHand;
        else if (lot.status === 'EXPIRED') expiredQty += onHand;
      }

      return {
        id: wh.id.toString(),
        distributorId: wh.distributorId.toString(),
        distributor: wh.distributor
          ? { id: wh.distributor.id.toString(), code: wh.distributor.code, name: wh.distributor.name }
          : null,
        code: wh.code,
        name: wh.name,
        type: wh.type,
        category: wh.category || '',
        status: wh.status,
        latitude: wh.latitude != null ? Number(wh.latitude) : null,
        longitude: wh.longitude != null ? Number(wh.longitude) : null,
        zonesCount: wh.zones.length,
        zones: wh.zones.map((z) => ({
          id: z.id.toString(),
          code: z.code,
          name: z.name,
          zonePurpose: z.zonePurpose,
          allowMixedSku: z.allowMixedSku,
        })),
        palletSlotsCount: wh._count.palletSlots,
        totalLotsCount: wh._count.stockLots,
        occupiedLots,
        totalOnHand,
        totalReserved,
        totalAvailable: Math.max(0, totalOnHand - totalReserved),
        goodQty,
        defectiveQty,
        expiredQty,
        totalValue: Math.round(totalValue),
      };
    });
  }

  /**
   * 2. Tạo Kho Vật Lý mới (mặc định là Kho Tổng SALES, có thể tự sinh sẵn 5 Khu Logic chuẩn)
   */
  async createWarehouse(body: any) {
    const distributorId = BigInt(body.distributorId || 1);
    const code = String(body.code || '').trim().toUpperCase();
    const name = String(body.name || '').trim();
    const type = body.type || 'SALES';

    if (!code || !name) {
      throw new BadRequestException('Mã kho và Tên kho là bắt buộc');
    }

    const existing = await this.prisma.warehouse.findUnique({
      where: { distributorId_code: { distributorId, code } },
    });
    if (existing) {
      throw new BadRequestException(`Mã kho "${code}" đã tồn tại trong Nhà phân phối này`);
    }

    const created = await this.prisma.warehouse.create({
      data: {
        distributorId,
        code,
        name,
        type,
        category: body.category ? String(body.category).trim() : null,
        latitude: body.latitude !== '' && body.latitude != null ? Number(body.latitude) : null,
        longitude: body.longitude !== '' && body.longitude != null ? Number(body.longitude) : null,
        status: body.status !== undefined ? Boolean(body.status) : true,
      },
    });

    if (body.autoInitStandardZones) {
      await this.initStandardZones(created.id.toString());
    }

    return {
      ...created,
      id: created.id.toString(),
      distributorId: created.distributorId.toString(),
    };
  }

  /**
   * 3. Cập nhật thông tin Kho (chặn tắt kho nếu còn tồn > 0)
   */
  async updateWarehouse(id: string, body: any) {
    const whId = BigInt(id);
    const existing = await this.prisma.warehouse.findUnique({ where: { id: whId } });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy kho hàng');
    }

    if (body.status === false) {
      const positiveLots = await this.prisma.stockBalance.count({
        where: {
          quantityOnHand: { gt: 0 },
          stockLot: { warehouseId: whId },
        },
      });
      if (positiveLots > 0) {
        throw new BadRequestException(
          `Không thể ngưng hoạt động kho "${existing.name}" vì đang còn ${positiveLots} lô có tồn kho > 0. Hãy điều chuyển hàng ra trước.`,
        );
      }
    }

    const updated = await this.prisma.warehouse.update({
      where: { id: whId },
      data: {
        ...(body.name !== undefined && { name: String(body.name).trim() }),
        ...(body.type !== undefined && { type: body.type }),
        ...(body.category !== undefined && { category: body.category || null }),
        ...(body.latitude !== undefined && {
          latitude: body.latitude !== '' && body.latitude !== null ? Number(body.latitude) : null,
        }),
        ...(body.longitude !== undefined && {
          longitude: body.longitude !== '' && body.longitude !== null ? Number(body.longitude) : null,
        }),
        ...(body.status !== undefined && { status: Boolean(body.status) }),
      },
    });

    return {
      ...updated,
      id: updated.id.toString(),
      distributorId: updated.distributorId.toString(),
    };
  }

  /**
   * 4. Tổng quan 4 Kho Logic (Đồng bộ hoàn toàn với mô hình 1 Kho Vật Lý phân khu Zone + PalletSlotStock):
   *    - AVAILABLE: Hàng đạt chuẩn GOOD trong Khu Hàng Bán (hoặc chưa xếp pallet ở kho SALES), trừ đi giữ chỗ / cách ly / KM
   *    - PROMO_POSM: Hàng nằm tại Khu KM & POSM (hoặc sản phẩm POSM)
   *    - QUARANTINE: Hàng lỗi DEFECTIVE / hết hạn EXPIRED / nằm tại Khu Cách Ly (Quarantine)
   *    - ALLOCATED: Toàn bộ hàng đang giữ chỗ theo Đơn SO kèm danh sách mã Pallet cần đi nhặt
   */
  async getLogicalStockOverview(distributorId?: string | number | bigint) {
    const distWhere = this.buildDistFilter(distributorId);
    const today = getStartOfToday();

    const [lots, activeAllocations] = await Promise.all([
      this.prisma.stockLot.findMany({
        where: {
          warehouse: distWhere,
          stockBalance: {
            OR: [{ quantityOnHand: { gt: 0 } }, { quantityReserved: { gt: 0 } }],
          },
        },
        include: {
          product: {
            select: {
              id: true,
              sku: true,
              name: true,
              unit: true,
              retailUnit: true,
              conversionRate: true,
              productType: true,
              basePrice: true,
            },
          },
          warehouse: { select: { id: true, code: true, name: true, type: true } },
          palletSlotStocks: {
            where: { quantity: { gt: 0 } },
            include: {
              palletSlot: {
                select: {
                  id: true,
                  code: true,
                  zone: { select: { code: true, name: true, zonePurpose: true } },
                },
              },
            },
          },
          stockBalance: true,
        },
        orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.salesOrderItemAllocation.findMany({
        where: {
          salesOrderItem: {
            salesOrder: {
              ...distWhere,
              status: { in: ['ALLOCATED', 'SHIPPED'] },
            },
          },
        },
        include: {
          stockLot: {
            include: {
              product: { select: { sku: true, name: true, unit: true, retailUnit: true, conversionRate: true } },
              warehouse: { select: { code: true, name: true } },
              palletSlotStocks: {
                where: { quantity: { gt: 0 } },
                include: { palletSlot: { select: { code: true } } },
              },
            },
          },
          salesOrderItem: {
            include: {
              salesOrder: {
                select: {
                  id: true,
                  orderCode: true,
                  status: true,
                  createdAt: true,
                  retailer: { select: { code: true, name: true } },
                  createdBy: { select: { fullName: true } },
                  deliveryTrip: { select: { tripCode: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const buckets = {
      available: { totalLots: 0, totalQty: 0, totalValue: 0, items: [] as any[] },
      promoPosm: { totalLots: 0, totalQty: 0, totalValue: 0, items: [] as any[] },
      quarantine: { totalLots: 0, totalQty: 0, totalValue: 0, items: [] as any[] },
      allocated: { totalAllocations: 0, totalQty: 0, totalValue: 0, items: [] as any[] },
    };

    for (const lot of lots) {
      const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
      const reserved = Number(lot.stockBalance?.quantityReserved || 0);
      const price = Number(lot.product?.basePrice || 0);
      const expMeta = computeExpiryMeta(lot.expiryDate);

      const palletCodes = lot.palletSlotStocks.map((ps) => ps.palletSlot.code);
      const zoneNames = Array.from(new Set(lot.palletSlotStocks.map((ps) => ps.palletSlot.zone.name)));

      const buildItem = (qty: number, availQty: number, filteredPallets?: string[]) => {
        const uom = breakDownQuantity(qty, lot.product?.conversionRate);
        const codes = filteredPallets && filteredPallets.length > 0 ? filteredPallets : palletCodes;
        return {
          lotId: lot.id.toString(),
          lotNumber: lot.lotNumber,
          status: lot.status,
          sku: lot.product.sku,
          productName: lot.product.name,
          productType: lot.product.productType || 'FG',
          unit: lot.product.unit,
          retailUnit: lot.product.retailUnit || 'Gói',
          conversionRate: lot.product.conversionRate || 1,
          warehouseId: lot.warehouse.id.toString(),
          warehouseCode: lot.warehouse.code,
          warehouseName: lot.warehouse.name,
          warehouseType: lot.warehouse.type,
          palletCode: codes.length > 0 ? codes.join(', ') : lot.locationCode || null,
          palletCodes: codes,
          zoneName: zoneNames.length > 0 ? zoneNames.join(', ') : lot.locationName || null,
          quantityOnHand: qty,
          quantityReserved: reserved,
          quantityAvailable: availQty,
          qtyBig: uom.qtyBig,
          qtySmall: uom.qtySmall,
          expDate: expMeta.expDateStr,
          daysUntilExpiry: expMeta.daysUntilExpiry,
          alertLevel: expMeta.alertLevel,
          estimatedValue: Math.round(qty * price),
        };
      };

      const isExpired = lot.expiryDate && new Date(lot.expiryDate) < today;
      const isLotQuarantine =
        lot.warehouse.type === 'HOLDING' ||
        lot.status === 'DEFECTIVE' ||
        lot.status === 'EXPIRED' ||
        isExpired;

      if (isLotQuarantine) {
        if (onHand > 0) {
          buckets.quarantine.totalLots++;
          buckets.quarantine.totalQty += onHand;
          buckets.quarantine.totalValue += Math.round(onHand * price);
          buckets.quarantine.items.push(buildItem(onHand, 0));
        }
        continue;
      }

      const isLotPromo =
        lot.warehouse.type === 'PROMO_POSM' || lot.product.productType === 'POSM';
      if (isLotPromo) {
        if (onHand > 0) {
          buckets.promoPosm.totalLots++;
          buckets.promoPosm.totalQty += onHand;
          buckets.promoPosm.totalValue += Math.round(onHand * price);
          buckets.promoPosm.items.push(buildItem(onHand, Math.max(0, onHand - reserved)));
        }
        continue;
      }

      // Trong mô hình 1 kho vật lý: phân tách phần hàng nằm ở Zone QUARANTINE / PROMO_POSM so với AVAILABLE
      let quarantinePlacedQty = 0;
      let promoPlacedQty = 0;
      const quarPallets: string[] = [];
      const promoPallets: string[] = [];
      const availPallets: string[] = [];

      for (const ps of lot.palletSlotStocks) {
        const q = Number(ps.quantity || 0);
        if (ps.palletSlot.zone.zonePurpose === ZonePurpose.QUARANTINE) {
          quarantinePlacedQty += q;
          quarPallets.push(ps.palletSlot.code);
        } else if (ps.palletSlot.zone.zonePurpose === ZonePurpose.PROMO_POSM) {
          promoPlacedQty += q;
          promoPallets.push(ps.palletSlot.code);
        } else {
          availPallets.push(ps.palletSlot.code);
        }
      }

      if (quarantinePlacedQty > 0) {
        buckets.quarantine.totalLots++;
        buckets.quarantine.totalQty += quarantinePlacedQty;
        buckets.quarantine.totalValue += Math.round(quarantinePlacedQty * price);
        buckets.quarantine.items.push(buildItem(quarantinePlacedQty, 0, quarPallets));
      }

      if (promoPlacedQty > 0) {
        buckets.promoPosm.totalLots++;
        buckets.promoPosm.totalQty += promoPlacedQty;
        buckets.promoPosm.totalValue += Math.round(promoPlacedQty * price);
        buckets.promoPosm.items.push(buildItem(promoPlacedQty, promoPlacedQty, promoPallets));
      }

      const sellableOnHand = Math.max(0, onHand - quarantinePlacedQty - promoPlacedQty);
      const sellableAvail = Math.max(0, sellableOnHand - reserved);
      if (lot.warehouse.type === 'SALES' && lot.status === 'GOOD' && sellableAvail > 0) {
        buckets.available.totalLots++;
        buckets.available.totalQty += sellableAvail;
        buckets.available.totalValue += Math.round(sellableAvail * price);
        buckets.available.items.push(buildItem(sellableOnHand, sellableAvail, availPallets));
      }
    }

    for (const alloc of activeAllocations) {
      const qty = Number(alloc.quantity || 0);
      const so = alloc.salesOrderItem.salesOrder;
      const uom = breakDownQuantity(qty, alloc.stockLot?.product?.conversionRate);
      const palletCodes = (alloc.stockLot?.palletSlotStocks || []).map((ps) => ps.palletSlot.code);
      buckets.allocated.totalAllocations++;
      buckets.allocated.totalQty += qty;
      buckets.allocated.items.push({
        allocationId: alloc.id.toString(),
        salesOrderId: so.id.toString(),
        orderCode: so.orderCode,
        orderStatus: so.status,
        retailerName: so.retailer?.name || '',
        retailerCode: so.retailer?.code || '',
        salesRepName: so.createdBy?.fullName || 'Web Shop',
        tripCode: so.deliveryTrip?.tripCode || null,
        sku: alloc.stockLot?.product?.sku || '',
        productName: alloc.stockLot?.product?.name || '',
        unit: alloc.stockLot?.product?.unit || 'THÙNG',
        retailUnit: alloc.stockLot?.product?.retailUnit || 'Gói',
        lotId: alloc.lotId.toString(),
        lotNumber: alloc.stockLot?.lotNumber || '',
        warehouseName: alloc.stockLot?.warehouse?.name || '',
        locationCode: palletCodes.length > 0 ? palletCodes.join(', ') : alloc.stockLot?.locationCode || '',
        quantity: qty,
        qtyBig: uom.qtyBig,
        qtySmall: uom.qtySmall,
        allocatedAt: alloc.createdAt,
      });
    }

    return buckets;
  }

  /**
   * 5. Sơ đồ Mặt bằng Kho 2D v2 (1 Kho Vật Lý -> Khu Logic -> Hàng -> Khối Pallet N-N -> PalletSlotStock)
   */
  async getWarehouseFloorMap(warehouseId: string) {
    const whId = BigInt(warehouseId);
    const warehouse = await this.prisma.warehouse.findUnique({
      where: { id: whId },
      include: {
        distributor: { select: { id: true, code: true, name: true } },
      },
    });
    if (!warehouse) {
      throw new NotFoundException('Không tìm thấy kho hàng');
    }

    // Tự động đồng bộ bảo toàn số lượng trên pallet <= quantityOnHand thực tế
    await this.reconcileWarehousePalletStocks(whId);

    const [zones, allPositiveLots, activeTrips, allocatedOrders] = await Promise.all([
      this.prisma.warehouseZone.findMany({
        where: { warehouseId: whId },
        include: {
          palletSlots: {
            include: {
              palletSlotStocks: {
                where: { quantity: { gt: 0 } },
                include: {
                  stockLot: {
                    include: {
                      product: {
                        select: {
                          id: true,
                          sku: true,
                          name: true,
                          unit: true,
                          retailUnit: true,
                          conversionRate: true,
                          productType: true,
                        },
                      },
                      stockBalance: true,
                      palletSlotStocks: {
                        where: { quantity: { gt: 0 } },
                        select: { palletSlotId: true },
                      },
                      orderItemAllocations: {
                        where: {
                          salesOrderItem: {
                            salesOrder: { status: { in: ['ALLOCATED', 'SHIPPED'] } },
                          },
                        },
                        include: {
                          salesOrderItem: {
                            include: {
                              salesOrder: {
                                select: {
                                  id: true,
                                  orderCode: true,
                                  status: true,
                                  deliveryTripId: true,
                                  retailer: { select: { name: true } },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
                orderBy: [{ stockLot: { expiryDate: 'asc' } }, { id: 'asc' }],
              },
            },
            orderBy: [{ rowIndex: 'asc' }, { colIndex: 'asc' }],
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.stockLot.findMany({
        where: {
          warehouseId: whId,
          stockBalance: { quantityOnHand: { gt: 0 } },
        },
        include: {
          product: {
            select: {
              id: true,
              sku: true,
              name: true,
              unit: true,
              retailUnit: true,
              conversionRate: true,
              productType: true,
            },
          },
          stockBalance: true,
          palletSlotStocks: {
            where: { quantity: { gt: 0 } },
            include: { palletSlot: { select: { code: true } } },
          },
        },
        orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.deliveryTrip.findMany({
        where: {
          warehouseId: whId,
          tripType: 'OUTBOUND',
          status: { in: ['WAITING_CONFIRM', 'WAITING_SHIP', 'SHIPPING'] },
        },
        select: {
          id: true,
          tripCode: true,
          status: true,
          expectedDeliveryDate: true,
          driver: { select: { fullName: true } },
          _count: { select: { salesOrders: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.salesOrder.findMany({
        where: {
          warehouseId: whId,
          status: 'ALLOCATED',
        },
        select: {
          id: true,
          orderCode: true,
          deliveryTripId: true,
          retailer: { select: { name: true } },
          _count: { select: { items: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);

    let totalSlots = 0;
    let occupiedSlots = 0;
    let lockedSlots = 0;
    let totalAlertSlots = 0;
    let sumFillPercent = 0;
    const zoneBreakdown: Record<string, { zones: number; slots: number; occupied: number; cartons: number }> = {
      AVAILABLE: { zones: 0, slots: 0, occupied: 0, cartons: 0 },
      PROMO_POSM: { zones: 0, slots: 0, occupied: 0, cartons: 0 },
      QUARANTINE: { zones: 0, slots: 0, occupied: 0, cartons: 0 },
      STAGING_ALLOCATED: { zones: 0, slots: 0, occupied: 0, cartons: 0 },
    };

    const formattedZones = zones.map((z) => {
      const zb = zoneBreakdown[z.zonePurpose] || zoneBreakdown.AVAILABLE;
      zb.zones++;

      const slots = z.palletSlots.map((slot) => {
        totalSlots++;
        zb.slots++;
        if (slot.isLocked) lockedSlots++;

        let totalCartons = 0;
        let totalBaseQty = 0;
        let totalReserved = 0;
        let hasExpired = false;
        let hasNearExpiry = false;
        let hasWarning60 = false;
        let hasDefective = false;
        let minDaysUntilExpiry: number | null = null;
        const distinctSkus = new Set<string>();

        const lots = slot.palletSlotStocks.map((entry) => {
          const lot = entry.stockLot;
          const placedQty = Number(entry.quantity || 0);
          const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
          const reserved = Number(lot.stockBalance?.quantityReserved || 0);
          const uomPlaced = breakDownQuantity(placedQty, lot.product?.conversionRate);
          const expMeta = computeExpiryMeta(lot.expiryDate);
          const placedCartons = this.toCartons(placedQty, lot.product?.conversionRate);

          totalCartons += placedCartons;
          totalBaseQty += placedQty;
          totalReserved += reserved;
          distinctSkus.add(lot.product.sku);

          if (expMeta.daysUntilExpiry !== null) {
            if (minDaysUntilExpiry === null || expMeta.daysUntilExpiry < minDaysUntilExpiry) {
              minDaysUntilExpiry = expMeta.daysUntilExpiry;
            }
          }

          if (lot.status === 'EXPIRED' || expMeta.alertLevel === 'EXPIRED') hasExpired = true;
          if (expMeta.alertLevel === 'CRITICAL_30') hasNearExpiry = true;
          if (expMeta.alertLevel === 'WARNING_60') hasWarning60 = true;
          if (lot.status === 'DEFECTIVE') hasDefective = true;

          return {
            palletStockId: entry.id.toString(),
            id: lot.id.toString(),
            lotNumber: lot.lotNumber,
            status: lot.status,
            productId: lot.product.id.toString(),
            sku: lot.product.sku,
            productName: lot.product.name,
            productType: lot.product.productType || 'FG',
            unit: lot.product.unit,
            retailUnit: lot.product.retailUnit || 'Gói',
            conversionRate: lot.product.conversionRate || 1,
            placedQty,
            placedCartons,
            qtyBig: uomPlaced.qtyBig,
            qtySmall: uomPlaced.qtySmall,
            quantityOnHand: onHand,
            quantityReserved: reserved,
            quantityAvailable: Math.max(0, onHand - reserved),
            otherPalletsCount: Math.max(0, (lot.palletSlotStocks?.length || 1) - 1),
            mfgDate: lot.manufactureDate ? lot.manufactureDate.toISOString().slice(0, 10) : null,
            expDate: expMeta.expDateStr,
            expiryDateIso: expMeta.expiryDateIso,
            daysUntilExpiry: expMeta.daysUntilExpiry,
            alertLevel: expMeta.alertLevel,
            allocations: (lot.orderItemAllocations || []).map((a) => ({
              orderId: a.salesOrderItem.salesOrder.id.toString(),
              orderCode: a.salesOrderItem.salesOrder.orderCode,
              orderStatus: a.salesOrderItem.salesOrder.status,
              retailerName: a.salesOrderItem.salesOrder.retailer?.name || '',
              quantity: Number(a.quantity),
            })),
          };
        });

        if (lots.length > 0) {
          occupiedSlots++;
          zb.occupied++;
          zb.cartons += totalCartons;
        }
        if (hasExpired || hasNearExpiry || hasDefective) totalAlertSlots++;

        const fillPercent =
          slot.maxCartons > 0 ? Math.min(100, Math.round((totalCartons / slot.maxCartons) * 100)) : 0;
        if (lots.length > 0) sumFillPercent += fillPercent;

        let fefoTier: 'EMPTY' | 'EXPIRED' | 'CRITICAL_30' | 'WARNING_60' | 'SAFE' = 'EMPTY';
        if (lots.length > 0) {
          if (hasExpired || hasDefective) fefoTier = 'EXPIRED';
          else if (hasNearExpiry) fefoTier = 'CRITICAL_30';
          else if (hasWarning60) fefoTier = 'WARNING_60';
          else fefoTier = 'SAFE';
        }

        return {
          id: slot.id.toString(),
          zoneId: z.id.toString(),
          zonePurpose: z.zonePurpose,
          allowMixedSku: z.allowMixedSku,
          code: slot.code,
          rowIndex: slot.rowIndex,
          colIndex: slot.colIndex,
          label: slot.label || `Hàng ${slot.rowIndex} • P${String(slot.colIndex).padStart(2, '0')}`,
          maxCartons: slot.maxCartons,
          currentCartons: totalCartons,
          freeCartons: Math.max(0, slot.maxCartons - totalCartons),
          totalBaseQty,
          fillPercent,
          isOverCapacity: totalCartons > slot.maxCartons,
          isLocked: slot.isLocked,
          isEmpty: lots.length === 0,
          isMixedSku: distinctSkus.size > 1,
          hasReserved: totalReserved > 0,
          hasExpired,
          hasNearExpiry,
          hasDefective,
          minDaysUntilExpiry,
          fefoTier,
          lotsCount: lots.length,
          primarySku: lots[0]?.sku || null,
          primaryProductName: lots[0]?.productName || null,
          primaryExpDate: lots[0]?.expDate || null,
          lots,
        };
      });

      return {
        id: z.id.toString(),
        code: z.code,
        name: z.name,
        zonePurpose: z.zonePurpose,
        allowMixedSku: z.allowMixedSku,
        color: z.color,
        rowsCount: z.rowsCount,
        colsCount: z.colsCount,
        sortOrder: z.sortOrder,
        slots,
      };
    });

    // Danh sách Chờ Xếp Pallet (Unplaced Queue): gồm cả lô chưa xếp chút nào VÀ phần dư chưa xếp hết của lô lớn
    let totalUnplacedCartons = 0;
    const formattedUnplaced: any[] = [];
    for (const lot of allPositiveLots) {
      const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
      const reserved = Number(lot.stockBalance?.quantityReserved || 0);
      const placedQty = lot.palletSlotStocks.reduce((s, p) => s + Number(p.quantity || 0), 0);
      const unplacedQty = Math.round(Math.max(0, onHand - placedQty) * 100) / 100;
      if (unplacedQty <= 0.001) continue;

      const uom = breakDownQuantity(unplacedQty, lot.product?.conversionRate);
      const expMeta = computeExpiryMeta(lot.expiryDate);
      const unplacedCartons = this.toCartons(unplacedQty, lot.product?.conversionRate);
      totalUnplacedCartons += unplacedCartons;

      const today = getStartOfToday();
      const isExpired =
        lot.status === 'EXPIRED' || (lot.expiryDate && new Date(lot.expiryDate) < today);
      let suggestedZonePurpose: ZonePurpose = ZonePurpose.AVAILABLE;
      if (isExpired || lot.status === 'DEFECTIVE') suggestedZonePurpose = ZonePurpose.QUARANTINE;
      else if (lot.product.productType === 'POSM') suggestedZonePurpose = ZonePurpose.PROMO_POSM;

      formattedUnplaced.push({
        id: lot.id.toString(),
        lotNumber: lot.lotNumber,
        status: lot.status,
        sku: lot.product.sku,
        productName: lot.product.name,
        productType: lot.product.productType || 'FG',
        unit: lot.product.unit,
        retailUnit: lot.product.retailUnit || 'Gói',
        conversionRate: lot.product.conversionRate || 1,
        quantityOnHand: onHand,
        placedQty,
        unplacedQty,
        unplacedCartons,
        quantityReserved: reserved,
        quantityAvailable: Math.max(0, onHand - reserved),
        qtyBig: uom.qtyBig,
        qtySmall: uom.qtySmall,
        expDate: expMeta.expDateStr,
        daysUntilExpiry: expMeta.daysUntilExpiry,
        alertLevel: expMeta.alertLevel,
        suggestedZonePurpose,
        existingPallets: lot.palletSlotStocks.map((ps) => ps.palletSlot.code),
      });
    }

    return {
      warehouse: {
        id: warehouse.id.toString(),
        code: warehouse.code,
        name: warehouse.name,
        type: warehouse.type,
        distributorId: warehouse.distributorId.toString(),
      },
      summary: {
        totalZones: formattedZones.length,
        totalSlots,
        occupiedSlots,
        emptySlots: Math.max(0, totalSlots - occupiedSlots - lockedSlots),
        lockedSlots,
        totalAlertSlots,
        unplacedLotsCount: formattedUnplaced.length,
        totalUnplacedCartons,
        avgOccupancyPercent: occupiedSlots > 0 ? Math.round(sumFillPercent / occupiedSlots) : 0,
        zoneBreakdown,
      },
      zones: formattedZones,
      unplacedLots: formattedUnplaced,
      pickSources: {
        trips: activeTrips.map((t) => ({
          id: t.id.toString(),
          tripCode: t.tripCode,
          status: t.status,
          plannedDate: t.expectedDeliveryDate,
          driverName: t.driver?.fullName || 'Chưa gán tài xế',
          ordersCount: t._count.salesOrders,
        })),
        orders: allocatedOrders.map((o) => ({
          id: o.id.toString(),
          orderCode: o.orderCode,
          deliveryTripId: o.deliveryTripId ? o.deliveryTripId.toString() : null,
          retailerName: o.retailer?.name || '',
          itemsCount: o._count.items,
        })),
      },
    };
  }

  /**
   * 6. Bản đồ Soạn Hàng (Pick-List Overlay) theo Chuyến Xe / Đơn Hàng / Tất cả Đơn Đang Giữ Chỗ
   *    Tự động ánh xạ từng phân bổ lô -> các khối Pallet thực tế theo thứ tự di chuyển Zone -> Hàng -> Pallet
   */
  async getPickListForFloorMap(
    warehouseId: string,
    query: { tripId?: string; salesOrderId?: string; mode?: string },
  ) {
    const whId = BigInt(warehouseId);
    const orderWhere: any = { warehouseId: whId };

    if (query.tripId) {
      orderWhere.deliveryTripId = BigInt(query.tripId);
      orderWhere.status = { in: ['ALLOCATED', 'SHIPPED'] };
    } else if (query.salesOrderId) {
      orderWhere.id = BigInt(query.salesOrderId);
    } else {
      orderWhere.status = 'ALLOCATED';
    }

    const allocations = await this.prisma.salesOrderItemAllocation.findMany({
      where: {
        salesOrderItem: { salesOrder: orderWhere },
      },
      include: {
        salesOrderItem: {
          include: {
            salesOrder: {
              select: {
                id: true,
                orderCode: true,
                status: true,
                retailer: { select: { name: true } },
              },
            },
          },
        },
        stockLot: {
          include: {
            product: {
              select: { sku: true, name: true, unit: true, retailUnit: true, conversionRate: true },
            },
            palletSlotStocks: {
              where: { quantity: { gt: 0 } },
              include: {
                palletSlot: {
                  include: { zone: { select: { code: true, name: true, sortOrder: true } } },
                },
              },
              orderBy: [
                { palletSlot: { zone: { sortOrder: 'asc' } } },
                { palletSlot: { rowIndex: 'asc' } },
                { palletSlot: { colIndex: 'asc' } },
              ],
            },
          },
        },
      },
      orderBy: [{ stockLot: { expiryDate: 'asc' } }, { id: 'asc' }],
    });

    // Theo dõi lượng còn khả dụng trên mỗi pallet khi phân bổ nhiều đơn cùng 1 lô
    const remainingOnPallet = new Map<string, number>();
    const slotPicksMap: Record<
      string,
      {
        slotId: string;
        palletCode: string;
        zoneCode: string;
        zoneName: string;
        zoneSort: number;
        rowIndex: number;
        colIndex: number;
        totalPickQty: number;
        totalPickCartons: number;
        lines: any[];
      }
    > = {};
    const unplacedPicks: any[] = [];

    for (const alloc of allocations) {
      const lot = alloc.stockLot;
      const so = alloc.salesOrderItem.salesOrder;
      const conv = Math.max(1, Number(lot.product.conversionRate) || 1);
      const expMeta = computeExpiryMeta(lot.expiryDate);
      let need = Number(alloc.quantity || 0);

      for (const ps of lot.palletSlotStocks) {
        if (need <= 0.001) break;
        const psKey = ps.id.toString();
        const availOnThisSlot = remainingOnPallet.has(psKey)
          ? remainingOnPallet.get(psKey)!
          : Number(ps.quantity || 0);
        if (availOnThisSlot <= 0.001) continue;

        const take = Math.min(need, availOnThisSlot);
        remainingOnPallet.set(psKey, availOnThisSlot - take);
        need -= take;

        const slot = ps.palletSlot;
        const sId = slot.id.toString();
        const takeCartons = this.toCartons(take, conv);
        const uom = breakDownQuantity(take, conv);

        if (!slotPicksMap[sId]) {
          slotPicksMap[sId] = {
            slotId: sId,
            palletCode: slot.code,
            zoneCode: slot.zone.code,
            zoneName: slot.zone.name,
            zoneSort: slot.zone.sortOrder,
            rowIndex: slot.rowIndex,
            colIndex: slot.colIndex,
            totalPickQty: 0,
            totalPickCartons: 0,
            lines: [],
          };
        }
        slotPicksMap[sId].totalPickQty = Math.round((slotPicksMap[sId].totalPickQty + take) * 100) / 100;
        slotPicksMap[sId].totalPickCartons += takeCartons;
        slotPicksMap[sId].lines.push({
          orderId: so.id.toString(),
          orderCode: so.orderCode,
          retailerName: so.retailer?.name || '',
          lotId: lot.id.toString(),
          lotNumber: lot.lotNumber,
          sku: lot.product.sku,
          productName: lot.product.name,
          unit: lot.product.unit,
          retailUnit: lot.product.retailUnit || 'Gói',
          expDate: expMeta.expDateStr,
          pickQty: take,
          pickQtyBig: uom.qtyBig,
          pickQtySmall: uom.qtySmall,
          pickCartons: takeCartons,
        });
      }

      if (need > 0.001) {
        const uom = breakDownQuantity(need, conv);
        unplacedPicks.push({
          orderId: so.id.toString(),
          orderCode: so.orderCode,
          lotId: lot.id.toString(),
          lotNumber: lot.lotNumber,
          sku: lot.product.sku,
          productName: lot.product.name,
          unit: lot.product.unit,
          retailUnit: lot.product.retailUnit || 'Gói',
          pickQty: need,
          pickQtyBig: uom.qtyBig,
          pickQtySmall: uom.qtySmall,
        });
      }
    }

    const walkSequence = Object.values(slotPicksMap)
      .sort((a, b) => a.zoneSort - b.zoneSort || a.rowIndex - b.rowIndex || a.colIndex - b.colIndex)
      .map((entry, idx) => ({
        step: idx + 1,
        ...entry,
      }));

    return {
      totalStops: walkSequence.length,
      totalPickCartons: walkSequence.reduce((s, w) => s + w.totalPickCartons, 0),
      slotPicks: slotPicksMap,
      walkSequence,
      unplacedPicks,
    };
  }

  /**
   * 7. Khởi tạo nhanh Mặt bằng Chuẩn 5 Khu Logic cho 1 Kho Vật Lý chưa có sơ đồ
   */
  async initStandardZones(warehouseId: string) {
    const whId = BigInt(warehouseId);
    const wh = await this.prisma.warehouse.findUnique({ where: { id: whId } });
    if (!wh) throw new NotFoundException('Không tìm thấy kho hàng');

    const existingZones = await this.prisma.warehouseZone.count({ where: { warehouseId: whId } });
    if (existingZones > 0) {
      throw new BadRequestException('Kho này đã có khu vực sơ đồ. Hãy dùng chức năng Thêm Khu Vực.');
    }

    const presets: Array<{
      code: string;
      name: string;
      zonePurpose: ZonePurpose;
      allowMixedSku: boolean;
      color: string;
      rowsCount: number;
      colsCount: number;
      maxCartons: number;
    }> = [
      {
        code: 'A',
        name: 'Khu A — Hàng Bán Nhanh (Nước giải khát & Cà phê)',
        zonePurpose: ZonePurpose.AVAILABLE,
        allowMixedSku: false,
        color: '#2563eb',
        rowsCount: 3,
        colsCount: 6,
        maxCartons: 60,
      },
      {
        code: 'B',
        name: 'Khu B — Hàng Bán (Thực phẩm khô & Gia vị)',
        zonePurpose: ZonePurpose.AVAILABLE,
        allowMixedSku: false,
        color: '#0284c7',
        rowsCount: 3,
        colsCount: 6,
        maxCartons: 60,
      },
      {
        code: 'KM',
        name: 'Khu KM — Hàng Khuyến Mãi & Vật Phẩm POSM',
        zonePurpose: ZonePurpose.PROMO_POSM,
        allowMixedSku: true,
        color: '#7c3aed',
        rowsCount: 2,
        colsCount: 4,
        maxCartons: 50,
      },
      {
        code: 'CL',
        name: 'Khu Cách Ly — Hàng Lỗi, Thu Hồi & Cận Date',
        zonePurpose: ZonePurpose.QUARANTINE,
        allowMixedSku: true,
        color: '#dc2626',
        rowsCount: 2,
        colsCount: 4,
        maxCartons: 40,
      },
      {
        code: 'XB',
        name: 'Khu Cửa Xuất — Soạn Hàng & Chờ Bốc Xe',
        zonePurpose: ZonePurpose.STAGING_ALLOCATED,
        allowMixedSku: true,
        color: '#d97706',
        rowsCount: 1,
        colsCount: 6,
        maxCartons: 50,
      },
    ];

    let totalSlots = 0;
    await this.prisma.$transaction(async (tx) => {
      for (let idx = 0; idx < presets.length; idx++) {
        const p = presets[idx];
        const zone = await tx.warehouseZone.create({
          data: {
            warehouseId: whId,
            code: p.code,
            name: p.name,
            zonePurpose: p.zonePurpose,
            allowMixedSku: p.allowMixedSku,
            color: p.color,
            rowsCount: p.rowsCount,
            colsCount: p.colsCount,
            sortOrder: idx + 1,
          },
        });
        const slotsData: any[] = [];
        for (let r = 1; r <= p.rowsCount; r++) {
          for (let c = 1; c <= p.colsCount; c++) {
            slotsData.push({
              warehouseId: whId,
              zoneId: zone.id,
              code: `${p.code}-H${r}-P${String(c).padStart(2, '0')}`,
              rowIndex: r,
              colIndex: c,
              label: `Hàng ${r} • Pallet ${String(c).padStart(2, '0')}`,
              maxCartons: p.maxCartons,
            });
          }
        }
        await tx.warehousePalletSlot.createMany({ data: slotsData });
        totalSlots += slotsData.length;
      }
    });

    return {
      message: `Đã khởi tạo mặt bằng chuẩn gồm 5 khu vực và ${totalSlots} khối pallet cho kho "${wh.name}"`,
      zonesCreated: presets.length,
      slotsCreated: totalSlots,
    };
  }

  /**
   * 8. Tạo Khu vực (Zone) mới và tự động sinh lưới Hàng × Khối Pallet
   */
  async createZone(warehouseId: string, body: any) {
    const whId = BigInt(warehouseId);
    const code = String(body.code || '').trim().toUpperCase();
    const name = String(body.name || '').trim();
    const rowsCount = Math.min(12, Math.max(1, Number(body.rowsCount) || 2));
    const colsCount = Math.min(12, Math.max(1, Number(body.colsCount) || 5));
    const maxCartons = Math.max(1, Number(body.maxCartons) || 60);
    const zonePurpose: ZonePurpose = body.zonePurpose || ZonePurpose.AVAILABLE;
    const allowMixedSku =
      body.allowMixedSku !== undefined
        ? Boolean(body.allowMixedSku)
        : zonePurpose !== ZonePurpose.AVAILABLE;
    const color = body.color || '#2563eb';

    if (!code || !name) {
      throw new BadRequestException('Mã khu vực và Tên khu vực là bắt buộc');
    }

    const exists = await this.prisma.warehouseZone.findUnique({
      where: { warehouseId_code: { warehouseId: whId, code } },
    });
    if (exists) {
      throw new BadRequestException(`Khu vực mã "${code}" đã tồn tại trong kho này`);
    }

    return this.prisma.$transaction(async (tx) => {
      const zoneCount = await tx.warehouseZone.count({ where: { warehouseId: whId } });
      const zone = await tx.warehouseZone.create({
        data: {
          warehouseId: whId,
          code,
          name,
          zonePurpose,
          allowMixedSku,
          color,
          rowsCount,
          colsCount,
          sortOrder: zoneCount + 1,
        },
      });

      const slotsData: any[] = [];
      for (let r = 1; r <= rowsCount; r++) {
        for (let c = 1; c <= colsCount; c++) {
          slotsData.push({
            warehouseId: whId,
            zoneId: zone.id,
            code: `${code}-H${r}-P${String(c).padStart(2, '0')}`,
            rowIndex: r,
            colIndex: c,
            label: `Hàng ${r} • Pallet ${String(c).padStart(2, '0')}`,
            maxCartons,
          });
        }
      }
      await tx.warehousePalletSlot.createMany({ data: slotsData });

      return {
        id: zone.id.toString(),
        code: zone.code,
        name: zone.name,
        allowMixedSku: zone.allowMixedSku,
        slotsCreated: slotsData.length,
      };
    });
  }

  /**
   * 9. Cập nhật cấu hình Khu vực (tên, chế độ Pure/Mixed Pallet, màu sắc)
   */
  async updateZone(zoneId: string, body: any) {
    const zId = BigInt(zoneId);
    const zone = await this.prisma.warehouseZone.findUnique({ where: { id: zId } });
    if (!zone) throw new NotFoundException('Không tìm thấy khu vực');

    const updated = await this.prisma.warehouseZone.update({
      where: { id: zId },
      data: {
        ...(body.name !== undefined && { name: String(body.name).trim() || zone.name }),
        ...(body.allowMixedSku !== undefined && { allowMixedSku: Boolean(body.allowMixedSku) }),
        ...(body.color !== undefined && { color: String(body.color) }),
      },
    });

    return {
      ...updated,
      id: updated.id.toString(),
      warehouseId: updated.warehouseId.toString(),
    };
  }

  /**
   * 10. Xóa Khu vực (chặn nếu còn hàng xếp trên pallet thuộc khu vực đó)
   */
  async deleteZone(zoneId: string) {
    const zId = BigInt(zoneId);
    const zone = await this.prisma.warehouseZone.findUnique({ where: { id: zId } });
    if (!zone) throw new NotFoundException('Không tìm thấy khu vực');

    const occupiedCount = await this.prisma.palletSlotStock.count({
      where: {
        palletSlot: { zoneId: zId },
        quantity: { gt: 0 },
      },
    });
    if (occupiedCount > 0) {
      throw new BadRequestException(
        `Không thể xóa khu vực "${zone.name}" vì đang có ${occupiedCount} vị trí pallet chứa hàng. Hãy di chuyển hàng sang khu khác trước.`,
      );
    }

    await this.prisma.warehouseZone.delete({ where: { id: zId } });
    return { message: `Đã xóa khu vực "${zone.name}"` };
  }

  /**
   * 11. Khóa / Mở khóa hoặc đổi sức chứa 1 Khối Pallet
   */
  async updatePalletSlot(slotId: string, body: any) {
    const sId = BigInt(slotId);
    const slot = await this.prisma.warehousePalletSlot.findUnique({ where: { id: sId } });
    if (!slot) throw new NotFoundException('Không tìm thấy vị trí pallet');

    const updated = await this.prisma.warehousePalletSlot.update({
      where: { id: sId },
      data: {
        ...(body.isLocked !== undefined && { isLocked: Boolean(body.isLocked) }),
        ...(body.maxCartons !== undefined && { maxCartons: Math.max(1, Number(body.maxCartons) || 60) }),
        ...(body.label !== undefined && { label: String(body.label || '').trim() || slot.label }),
      },
    });
    return {
      ...updated,
      id: updated.id.toString(),
      zoneId: updated.zoneId.toString(),
      warehouseId: updated.warehouseId.toString(),
    };
  }

  /**
   * 12. Xếp hàng vào Khối Pallet (Put-away) hoặc Di chuyển / Tách 1 phần Lô giữa 2 Khối Pallet
   *     Áp dụng đầy đủ: Rào chắn ZonePurpose, Pure Pallet (1 SKU x 1 Lô), Giới hạn sức chứa maxCartons & Bất biến tồn
   */
  async placeOrMoveLotToPallet(body: {
    lotId: string | number;
    toPalletSlotId: string | number;
    fromPalletSlotId?: string | number | null;
    quantity?: number | string | null;
    qtyBig?: number | string | null;
    qtySmall?: number | string | null;
    userId?: string | number | null;
    note?: string;
  }) {
    const lotId = BigInt(body.lotId);
    const toSlotId = BigInt(body.toPalletSlotId);
    const fromSlotId = body.fromPalletSlotId ? BigInt(body.fromPalletSlotId) : null;

    if (fromSlotId && fromSlotId === toSlotId) {
      throw new BadRequestException('Khối pallet đích trùng với khối pallet nguồn');
    }

    return this.prisma.$transaction(async (tx) => {
      const lot = await tx.stockLot.findUnique({
        where: { id: lotId },
        include: {
          product: true,
          warehouse: true,
          stockBalance: true,
          palletSlotStocks: { where: { quantity: { gt: 0 } } },
        },
      });
      if (!lot) throw new NotFoundException('Không tìm thấy lô hàng');

      const toSlot = await tx.warehousePalletSlot.findUnique({
        where: { id: toSlotId },
        include: {
          zone: true,
          palletSlotStocks: {
            where: { quantity: { gt: 0 } },
            include: { stockLot: { include: { product: true } } },
          },
        },
      });
      if (!toSlot) throw new NotFoundException('Không tìm thấy vị trí khối pallet đích');
      if (toSlot.isLocked) {
        throw new BadRequestException(`Khối pallet ${toSlot.code} đang bị khóa (bảo trì / kiểm kê)`);
      }
      if (toSlot.warehouseId !== lot.warehouseId) {
        throw new BadRequestException('Khối pallet đích không thuộc cùng kho vật lý với lô hàng');
      }

      // 1. Kiểm tra rào chắn nghiệp vụ theo Mục đích Khu (ZonePurpose)
      this.validateZonePlacementRule(lot, toSlot.zone);

      // 2. Kiểm tra chuẩn Pure Pallet (1 Pallet = 1 SKU x 1 Lô) nếu Khu không cho xếp lẫn
      if (!toSlot.zone.allowMixedSku) {
        const foreignItem = toSlot.palletSlotStocks.find((e) => e.lotId !== lot.id);
        if (foreignItem) {
          throw new BadRequestException(
            `Pallet ${toSlot.code} đang chứa lô ${foreignItem.stockLot.lotNumber} (${foreignItem.stockLot.product.sku}). Khu "${toSlot.zone.name}" áp dụng chuẩn Pure Pallet (1 Pallet = 1 SKU × 1 Lô) để chống lẫn HSD FEFO. Hãy chọn pallet trống hoặc cùng lô.`,
          );
        }
      }

      // 3. Tính số lượng nguồn khả dụng (từ pallet nguồn hoặc từ phần chưa xếp pallet)
      const conv = Math.max(1, Number(lot.product.conversionRate) || 1);
      const totalOnHand = Number(lot.stockBalance?.quantityOnHand || 0);
      let sourceAvail: number;
      let fromSlotCode = 'Khu chờ xếp (Dock)';

      if (fromSlotId) {
        const fromEntry = await tx.palletSlotStock.findUnique({
          where: { palletSlotId_lotId: { palletSlotId: fromSlotId, lotId: lot.id } },
          include: { palletSlot: true },
        });
        if (!fromEntry || Number(fromEntry.quantity) <= 0) {
          throw new BadRequestException('Khối pallet nguồn không còn số lượng của lô này');
        }
        sourceAvail = Number(fromEntry.quantity);
        fromSlotCode = fromEntry.palletSlot.code;
      } else {
        const placedSum = lot.palletSlotStocks.reduce((s, p) => s + Number(p.quantity || 0), 0);
        sourceAvail = Math.round(Math.max(0, totalOnHand - placedSum) * 100) / 100;
        if (sourceAvail <= 0) {
          throw new BadRequestException(
            `Toàn bộ tồn kho của lô ${lot.lotNumber} đã được xếp lên pallet. Hãy chọn di chuyển từ 1 pallet đang chứa lô này.`,
          );
        }
      }

      // 4. Tính sức chứa còn trống trên pallet đích
      const currentTargetCartons = toSlot.palletSlotStocks.reduce(
        (sum, e) => sum + this.toCartons(Number(e.quantity || 0), e.stockLot.product.conversionRate),
        0,
      );
      const freeCartons = Math.max(0, toSlot.maxCartons - currentTargetCartons);
      if (freeCartons <= 0) {
        throw new BadRequestException(
          `Khối pallet ${toSlot.code} đã đầy sức chứa (${currentTargetCartons}/${toSlot.maxCartons} thùng). Hãy chọn pallet khác hoặc chia lô sang nhiều pallet.`,
        );
      }
      const maxBaseCanAdd = freeCartons * conv;

      const requestedQty = resolveBaseQuantity({
        quantity: body.quantity,
        qtyBig: body.qtyBig,
        qtySmall: body.qtySmall,
        conversionRate: conv,
      });

      // Nếu không truyền số lượng -> tự động lấy tối đa có thể vừa sức chứa pallet đích
      const moveQty = requestedQty > 0 ? requestedQty : Math.min(sourceAvail, maxBaseCanAdd);

      if (moveQty <= 0) {
        throw new BadRequestException('Số lượng xếp/di chuyển phải lớn hơn 0');
      }
      if (moveQty > sourceAvail + 0.001) {
        throw new BadRequestException(
          `Số lượng yêu cầu (${moveQty}) vượt quá số lượng khả dụng tại nguồn (${sourceAvail}).`,
        );
      }

      const addCartons = this.toCartons(moveQty, conv);
      if (currentTargetCartons + addCartons > toSlot.maxCartons) {
        throw new BadRequestException(
          `Pallet ${toSlot.code} chỉ còn trống ${freeCartons} thùng (đang chứa ${currentTargetCartons}/${toSlot.maxCartons}). Không thể xếp thêm ${addCartons} thùng — hãy tách số lượng sang nhiều pallet hoặc dùng "Tự động xếp".`,
        );
      }

      // 5. Cập nhật PalletSlotStock nguồn (nếu chuyển giữa 2 pallet)
      if (fromSlotId) {
        const remainingAtSource = Math.round((sourceAvail - moveQty) * 100) / 100;
        if (remainingAtSource <= 0.001) {
          await tx.palletSlotStock.delete({
            where: { palletSlotId_lotId: { palletSlotId: fromSlotId, lotId: lot.id } },
          });
        } else {
          await tx.palletSlotStock.update({
            where: { palletSlotId_lotId: { palletSlotId: fromSlotId, lotId: lot.id } },
            data: { quantity: remainingAtSource },
          });
        }
      }

      // 6. Cộng dồn vào PalletSlotStock đích
      const existingAtTarget = toSlot.palletSlotStocks.find((e) => e.lotId === lot.id);
      const nextTargetQty = Math.round((Number(existingAtTarget?.quantity || 0) + moveQty) * 100) / 100;
      await tx.palletSlotStock.upsert({
        where: { palletSlotId_lotId: { palletSlotId: toSlot.id, lotId: lot.id } },
        update: { quantity: nextTargetQty },
        create: { palletSlotId: toSlot.id, lotId: lot.id, quantity: nextTargetQty },
      });

      // 7. Đồng bộ tóm tắt vị trí trên StockLot
      await this.syncLotLocationSummary(tx, lot.id);

      // 8. Ghi nhận phiếu audit INTERNAL_LOCATION
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const transferCode = `TRF-LOC-${dateStr}-${Math.floor(1000 + Math.random() * 9000)}`;
      const nextLocationName = `${toSlot.zone.name} (${toSlot.label || toSlot.code})`;
      const uomMoved = breakDownQuantity(moveQty, conv);

      await tx.stockTransfer.create({
        data: {
          transferCode,
          transferType: 'INTERNAL_LOCATION',
          fromDistributorId: lot.warehouse.distributorId,
          toDistributorId: lot.warehouse.distributorId,
          fromWarehouseId: lot.warehouseId,
          toWarehouseId: lot.warehouseId,
          status: 'COMPLETED',
          notes:
            body.note ||
            `Xếp/Chuyển ${uomMoved.qtyBig} ${lot.product.unit}${uomMoved.qtySmall > 0 ? ` + ${uomMoved.qtySmall} ${lot.product.retailUnit || 'Lẻ'}` : ''} lô ${lot.lotNumber} từ [${fromSlotCode}] sang [${toSlot.code}]`,
          createdById: body.userId ? BigInt(body.userId) : null,
          approvedById: body.userId ? BigInt(body.userId) : null,
          approvedAt: new Date(),
          items: {
            create: {
              productId: lot.productId,
              lotId: lot.id,
              toPalletSlotId: toSlot.id,
              toLocationCode: toSlot.code,
              toLocationName: nextLocationName,
              quantity: moveQty,
            },
          },
        },
      });

      return {
        message: `Đã xếp ${uomMoved.qtyBig} ${lot.product.unit}${uomMoved.qtySmall > 0 ? ` + ${uomMoved.qtySmall} ${lot.product.retailUnit || 'Lẻ'}` : ''} (lô ${lot.lotNumber}) vào pallet ${toSlot.code}`,
        lotId: lot.id.toString(),
        palletCode: toSlot.code,
        movedQty: moveQty,
        transferCode,
      };
    });
  }

  /**
   * 13. Rút hàng khỏi Khối Pallet trả về hàng chờ xếp (Dock)
   */
  async unplaceLotFromPallet(body: {
    lotId: string | number;
    palletSlotId: string | number;
    quantity?: number | string | null;
  }) {
    const lotId = BigInt(body.lotId);
    const slotId = BigInt(body.palletSlotId);

    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.palletSlotStock.findUnique({
        where: { palletSlotId_lotId: { palletSlotId: slotId, lotId } },
        include: { palletSlot: true, stockLot: true },
      });
      if (!entry) throw new NotFoundException('Không tìm thấy hàng của lô này trên pallet');

      const currentQty = Number(entry.quantity || 0);
      const removeQty =
        body.quantity !== undefined && body.quantity !== null && Number(body.quantity) > 0
          ? Math.min(currentQty, Number(body.quantity))
          : currentQty;

      const remain = Math.round((currentQty - removeQty) * 100) / 100;
      if (remain <= 0.001) {
        await tx.palletSlotStock.delete({ where: { id: entry.id } });
      } else {
        await tx.palletSlotStock.update({
          where: { id: entry.id },
          data: { quantity: remain },
        });
      }

      await this.syncLotLocationSummary(tx, lotId);
      return {
        message: `Đã rút lô ${entry.stockLot.lotNumber} khỏi pallet ${entry.palletSlot.code} về khu chờ xếp`,
      };
    });
  }

  /**
   * 14. Tự động xếp hàng thông minh (Auto Put-away):
   *     - Chọn đúng Khu Logic (EXPIRED/DEFECTIVE -> QUARANTINE, POSM -> PROMO_POSM, GOOD -> AVAILABLE)
   *     - Ưu tiên bổ sung vào pallet đang chứa cùng lô còn trống, sau đó tự chia nhỏ sang các pallet trống liên tiếp đúng maxCartons
   */
  async autoPutAway(warehouseId: string, body: { lotId?: string | number; userId?: string | number | null }) {
    const whId = BigInt(warehouseId);
    const today = getStartOfToday();

    return this.prisma.$transaction(async (tx) => {
      const lotsQuery: any = {
        warehouseId: whId,
        stockBalance: { quantityOnHand: { gt: 0 } },
      };
      if (body.lotId) {
        lotsQuery.id = BigInt(body.lotId);
      }

      const [lots, zones] = await Promise.all([
        tx.stockLot.findMany({
          where: lotsQuery,
          include: {
            product: true,
            stockBalance: true,
            palletSlotStocks: { where: { quantity: { gt: 0 } } },
          },
          orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
        }),
        tx.warehouseZone.findMany({
          where: { warehouseId: whId },
          include: {
            palletSlots: {
              where: { isLocked: false },
              include: {
                palletSlotStocks: {
                  where: { quantity: { gt: 0 } },
                  include: { stockLot: { include: { product: true } } },
                },
              },
              orderBy: [{ rowIndex: 'asc' }, { colIndex: 'asc' }],
            },
          },
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        }),
      ]);

      // Theo dõi sức chứa trực tiếp trong bộ nhớ suốt vòng lặp transaction
      const slotState = new Map<
        string,
        {
          slot: any;
          zone: any;
          usedCartons: number;
          lotIds: Set<string>;
        }
      >();
      for (const z of zones) {
        for (const s of z.palletSlots) {
          let used = 0;
          const lotIds = new Set<string>();
          for (const e of s.palletSlotStocks) {
            used += this.toCartons(Number(e.quantity || 0), e.stockLot.product.conversionRate);
            lotIds.add(e.lotId.toString());
          }
          slotState.set(s.id.toString(), { slot: s, zone: z, usedCartons: used, lotIds });
        }
      }

      const placements: Array<{ lotNumber: string; sku: string; palletCode: string; cartons: number }> = [];
      const touchedLotIds = new Set<bigint>();
      let totalCartonsPlaced = 0;

      for (const lot of lots) {
        const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
        const placedSum = lot.palletSlotStocks.reduce((s, p) => s + Number(p.quantity || 0), 0);
        let remainingBase = Math.round(Math.max(0, onHand - placedSum) * 100) / 100;
        if (remainingBase <= 0.001) continue;

        const conv = Math.max(1, Number(lot.product.conversionRate) || 1);
        const isExpired =
          lot.status === 'EXPIRED' || (lot.expiryDate && new Date(lot.expiryDate) < today);
        let targetPurpose: ZonePurpose = ZonePurpose.AVAILABLE;
        if (isExpired || lot.status === 'DEFECTIVE') targetPurpose = ZonePurpose.QUARANTINE;
        else if (lot.product.productType === 'POSM') targetPurpose = ZonePurpose.PROMO_POSM;

        const matchingStates = Array.from(slotState.values()).filter(
          (st) => st.zone.zonePurpose === targetPurpose && st.usedCartons < st.slot.maxCartons,
        );

        // Ưu tiên 1: pallet đang chứa cùng lô (top-up) -> Ưu tiên 2: pallet trống -> Ưu tiên 3: pallet mixed (nếu zone cho phép)
        matchingStates.sort((a, b) => {
          const aSame = a.lotIds.has(lot.id.toString()) ? 0 : 1;
          const bSame = b.lotIds.has(lot.id.toString()) ? 0 : 1;
          if (aSame !== bSame) return aSame - bSame;
          const aEmpty = a.lotIds.size === 0 ? 0 : 1;
          const bEmpty = b.lotIds.size === 0 ? 0 : 1;
          if (aEmpty !== bEmpty) return aEmpty - bEmpty;
          return (
            a.zone.sortOrder - b.zone.sortOrder ||
            a.slot.rowIndex - b.slot.rowIndex ||
            a.slot.colIndex - b.slot.colIndex
          );
        });

        for (const st of matchingStates) {
          if (remainingBase <= 0.001) break;
          // Kiểm tra Pure Pallet
          if (!st.zone.allowMixedSku && st.lotIds.size > 0 && !st.lotIds.has(lot.id.toString())) {
            continue;
          }
          const freeCartons = Math.max(0, st.slot.maxCartons - st.usedCartons);
          if (freeCartons <= 0) continue;

          const maxBaseForSlot = freeCartons * conv;
          const putBase = Math.min(remainingBase, maxBaseForSlot);
          const putCartons = this.toCartons(putBase, conv);

          const existing = await tx.palletSlotStock.findUnique({
            where: { palletSlotId_lotId: { palletSlotId: st.slot.id, lotId: lot.id } },
          });
          const nextQty = Math.round((Number(existing?.quantity || 0) + putBase) * 100) / 100;
          await tx.palletSlotStock.upsert({
            where: { palletSlotId_lotId: { palletSlotId: st.slot.id, lotId: lot.id } },
            update: { quantity: nextQty },
            create: { palletSlotId: st.slot.id, lotId: lot.id, quantity: nextQty },
          });

          st.usedCartons += putCartons;
          st.lotIds.add(lot.id.toString());
          remainingBase = Math.round((remainingBase - putBase) * 100) / 100;
          totalCartonsPlaced += putCartons;
          touchedLotIds.add(lot.id);
          placements.push({
            lotNumber: lot.lotNumber,
            sku: lot.product.sku,
            palletCode: st.slot.code,
            cartons: putCartons,
          });
        }
      }

      for (const id of touchedLotIds) {
        await this.syncLotLocationSummary(tx, id);
      }

      if (placements.length === 0) {
        throw new BadRequestException(
          'Không tìm thấy khối pallet trống phù hợp mục đích khu vực để xếp tự động. Hãy mở rộng thêm hàng/khu vực mới.',
        );
      }

      return {
        message: `Đã tự động xếp ${touchedLotIds.size} lô (${totalCartonsPlaced} thùng) vào ${placements.length} vị trí pallet`,
        placedLotsCount: touchedLotIds.size,
        palletsUsed: placements.length,
        totalCartonsPlaced,
        placements,
      };
    });
  }
}
