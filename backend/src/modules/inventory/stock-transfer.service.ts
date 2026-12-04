import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  DocStatus,
  InventoryReferenceType,
  NotificationType,
  TransferType,
  TxnDirection,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { breakDownQuantity, resolveBaseQuantity } from './utils/uom.util';

@Injectable()
export class StockTransferService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notificationService?: NotificationService,
  ) {}

  private generateCode(prefix: string): string {
    const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `${prefix}-${d}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  async listTransfers(distributorId?: string | number | bigint, filters: any = {}) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 25));
    const where: any = {};

    if (distributorId && String(distributorId).toUpperCase() !== 'ALL') {
      const distBig = BigInt(distributorId);
      where.OR = [{ fromDistributorId: distBig }, { toDistributorId: distBig }];
    }
    if (filters.transferType && filters.transferType !== 'ALL') {
      where.transferType = filters.transferType;
    }
    if (filters.status && filters.status !== 'ALL') {
      where.status = filters.status;
    }

    const [rows, total] = await Promise.all([
      this.prisma.stockTransfer.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          fromWarehouse: { select: { id: true, code: true, name: true, type: true } },
          toWarehouse: { select: { id: true, code: true, name: true, type: true } },
          fromDistributor: { select: { id: true, code: true, name: true } },
          toDistributor: { select: { id: true, code: true, name: true } },
          createdBy: { select: { id: true, fullName: true } },
          approvedBy: { select: { id: true, fullName: true } },
          items: {
            include: {
              product: { select: { sku: true, name: true, unit: true, retailUnit: true, conversionRate: true } },
              stockLot: { select: { lotNumber: true, status: true, expiryDate: true, locationCode: true } },
              toPalletSlot: { select: { code: true, label: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.stockTransfer.count({ where }),
    ]);

    return {
      data: rows.map((tr) => ({
        id: tr.id.toString(),
        transferCode: tr.transferCode,
        transferType: tr.transferType,
        status: tr.status,
        notes: tr.notes || '',
        rejectionReason: tr.rejectionReason || null,
        createdAt: tr.createdAt,
        approvedAt: tr.approvedAt,
        fromDistributor: { id: tr.fromDistributor.id.toString(), name: tr.fromDistributor.name },
        toDistributor: { id: tr.toDistributor.id.toString(), name: tr.toDistributor.name },
        fromWarehouse: {
          id: tr.fromWarehouse.id.toString(),
          code: tr.fromWarehouse.code,
          name: tr.fromWarehouse.name,
          type: tr.fromWarehouse.type,
        },
        toWarehouse: {
          id: tr.toWarehouse.id.toString(),
          code: tr.toWarehouse.code,
          name: tr.toWarehouse.name,
          type: tr.toWarehouse.type,
        },
        createdBy: tr.createdBy?.fullName || 'Hệ thống',
        approvedBy: tr.approvedBy?.fullName || null,
        itemsCount: tr.items.length,
        totalQuantity: tr.items.reduce((s, it) => s + Number(it.quantity || 0), 0),
        items: tr.items.map((it) => {
          const qty = Number(it.quantity || 0);
          const uom = breakDownQuantity(qty, it.product?.conversionRate);
          return {
            id: it.id.toString(),
            sku: it.product.sku,
            productName: it.product.name,
            unit: it.product.unit,
            retailUnit: it.product.retailUnit || 'Gói',
            lotNumber: it.stockLot?.lotNumber || '',
            lotStatus: it.stockLot?.status || 'GOOD',
            toLocationCode: it.toPalletSlot?.code || it.toLocationCode || '',
            toLocationName: it.toLocationName || '',
            quantity: qty,
            qtyBig: uom.qtyBig,
            qtySmall: uom.qtySmall,
          };
        }),
      })),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  private async executeWarehouseTransferInTx(
    tx: any,
    transfer: any,
    items: Array<{
      lot: any;
      quantity: number;
      toPalletSlot: any;
      toLocationCode?: string | null;
      toLocationName?: string | null;
    }>,
    actorId: bigint | null,
  ) {
    for (const row of items) {
      const lot = row.lot;
      const qty = row.quantity;

      if (transfer.transferType === TransferType.INTERNAL_LOCATION) {
        if (row.toPalletSlot) {
          const bal = await tx.stockBalance.findUnique({ where: { lotId: lot.id } });
          const moveQty = Math.min(Number(bal?.quantityOnHand || 0), Math.max(0, Number(qty || 0)));
          if (moveQty > 0) {
            await tx.palletSlotStock.deleteMany({ where: { lotId: lot.id } });
            await tx.palletSlotStock.create({
              data: {
                palletSlotId: row.toPalletSlot.id,
                lotId: lot.id,
                quantity: moveQty,
              },
            });
          }
        }
        await tx.stockLot.update({
          where: { id: lot.id },
          data: {
            palletSlotId: row.toPalletSlot ? row.toPalletSlot.id : lot.palletSlotId,
            locationCode: row.toPalletSlot?.code || row.toLocationCode || lot.locationCode,
            locationName:
              row.toPalletSlot
                ? `${row.toPalletSlot.zone?.name || ''} (${row.toPalletSlot.label || row.toPalletSlot.code})`.trim()
                : row.toLocationName || lot.locationName,
          },
        });
        continue;
      }

      const bal = await tx.stockBalance.findUnique({ where: { lotId: lot.id } });
      const onHand = Number(bal?.quantityOnHand || 0);
      const reserved = Number(bal?.quantityReserved || 0);
      const avail = Math.max(0, onHand - reserved);

      if (qty > avail) {
        throw new BadRequestException(
          `Lô ${lot.lotNumber} (${lot.product.sku}) chỉ còn ${avail} khả dụng tại kho nguồn. Không thể chuyển ${qty}.`,
        );
      }

      // 1. Trừ tồn kho nguồn + ghi sổ cái OUT
      await tx.stockBalance.update({
        where: { lotId: lot.id },
        data: { quantityOnHand: Math.max(0, onHand - qty) },
      });

      await tx.inventoryTransaction.create({
        data: {
          transactionCode: this.generateCode('TXN-TRFO'),
          direction: TxnDirection.OUT,
          lotId: lot.id,
          warehouseId: transfer.fromWarehouseId,
          quantity: qty,
          unitPrice: Number(lot.product.basePrice || 0),
          referenceType: InventoryReferenceType.STOCK_TRANSFER,
          referenceId: transfer.id,
          createdById: actorId,
        },
      });

      // 2. Upsert lô tại kho đích + cộng tồn + ghi sổ cái IN
      const targetLocationCode = row.toPalletSlot?.code || row.toLocationCode || lot.locationCode;
      const targetLocationName = row.toPalletSlot
        ? `${row.toPalletSlot.zone?.name || ''} (${row.toPalletSlot.label || row.toPalletSlot.code})`.trim()
        : row.toLocationName || lot.locationName;

      let destLot = await tx.stockLot.findUnique({
        where: {
          productId_warehouseId_lotNumber_status: {
            productId: lot.productId,
            warehouseId: transfer.toWarehouseId,
            lotNumber: lot.lotNumber,
            status: lot.status,
          },
        },
        include: { stockBalance: true },
      });

      if (!destLot) {
        destLot = await tx.stockLot.create({
          data: {
            productId: lot.productId,
            warehouseId: transfer.toWarehouseId,
            palletSlotId: row.toPalletSlot ? row.toPalletSlot.id : null,
            lotNumber: lot.lotNumber,
            manufactureDate: lot.manufactureDate,
            expiryDate: lot.expiryDate,
            status: lot.status,
            locationCode: targetLocationCode,
            locationName: targetLocationName,
          },
          include: { stockBalance: true },
        });
      }

      const destOnHand = Number(destLot.stockBalance?.quantityOnHand || 0);
      await tx.stockBalance.upsert({
        where: { lotId: destLot.id },
        update: { quantityOnHand: destOnHand + qty },
        create: { lotId: destLot.id, quantityOnHand: qty, quantityReserved: 0 },
      });

      await tx.inventoryTransaction.create({
        data: {
          transactionCode: this.generateCode('TXN-TRFI'),
          direction: TxnDirection.IN,
          lotId: destLot.id,
          warehouseId: transfer.toWarehouseId,
          quantity: qty,
          unitPrice: Number(lot.product.basePrice || 0),
          referenceType: InventoryReferenceType.STOCK_TRANSFER,
          referenceId: transfer.id,
          createdById: actorId,
        },
      });
    }
  }

  /**
   * Tạo phiếu Điều chuyển Kho / Vị trí / Liên NPP
   * - Đổi vị trí Pallet trong cùng kho vật lý (INTERNAL_LOCATION): Hoàn tất NGAY kèm audit log
   * - Chuyển giữa 2 kho khác nhau (INTERNAL_WAREHOUSE) & Liên NPP (EXTERNAL_NPP): WAITING_APPROVAL (bắt buộc ADMIN duyệt)
   */
  async createTransfer(body: any, user?: any) {
    const transferType: TransferType = body.transferType || TransferType.INTERNAL_WAREHOUSE;
    const fromWarehouseId = BigInt(body.fromWarehouseId);
    const toWarehouseId =
      transferType === TransferType.INTERNAL_LOCATION
        ? fromWarehouseId
        : BigInt(body.toWarehouseId);
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (rawItems.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất 1 lô hàng để điều chuyển');
    }
    if (transferType !== TransferType.INTERNAL_LOCATION && fromWarehouseId === toWarehouseId) {
      throw new BadRequestException('Kho đích phải khác kho nguồn khi điều chuyển giữa các kho');
    }

    const [fromWh, toWh] = await Promise.all([
      this.prisma.warehouse.findUnique({ where: { id: fromWarehouseId } }),
      this.prisma.warehouse.findUnique({ where: { id: toWarehouseId } }),
    ]);
    if (!fromWh || !toWh) {
      throw new NotFoundException('Không tìm thấy kho nguồn hoặc kho đích');
    }

    const effectiveType: TransferType =
      fromWh.distributorId !== toWh.distributorId ? TransferType.EXTERNAL_NPP : transferType;
    const isImmediate = effectiveType === TransferType.INTERNAL_LOCATION;
    const actorId = user?.id ? BigInt(user.id) : body.createdById ? BigInt(body.createdById) : null;
    const transferCode = this.generateCode('TRF');

    const created = await this.prisma.$transaction(async (tx) => {
      const prepared: Array<{
        lot: any;
        quantity: number;
        toPalletSlot: any;
        toLocationCode?: string | null;
        toLocationName?: string | null;
      }> = [];

      for (const row of rawItems) {
        const lot = await tx.stockLot.findUnique({
          where: { id: BigInt(row.lotId) },
          include: {
            stockBalance: true,
            product: { select: { id: true, sku: true, name: true, conversionRate: true, basePrice: true } },
          },
        });
        if (!lot || lot.warehouseId !== fromWarehouseId) {
          throw new BadRequestException('Lô hàng không thuộc kho nguồn');
        }

        const qty =
          effectiveType === TransferType.INTERNAL_LOCATION
            ? Number(lot.stockBalance?.quantityOnHand || 0)
            : resolveBaseQuantity({
                quantity: row.quantity,
                qtyBig: row.qtyBig,
                qtySmall: row.qtySmall,
                conversionRate: lot.product.conversionRate,
              });

        if (effectiveType !== TransferType.INTERNAL_LOCATION && qty <= 0) {
          throw new BadRequestException(`Số lượng chuyển cho lô ${lot.lotNumber} phải > 0`);
        }

        let toPalletSlot = null;
        if (row.toPalletSlotId) {
          toPalletSlot = await tx.warehousePalletSlot.findUnique({
            where: { id: BigInt(row.toPalletSlotId) },
            include: { zone: true },
          });
          if (!toPalletSlot || toPalletSlot.warehouseId !== toWarehouseId) {
            throw new BadRequestException('Khối pallet đích không thuộc kho đích');
          }
          if (toPalletSlot.isLocked) {
            throw new BadRequestException(`Khối pallet ${toPalletSlot.code} đang bị khóa`);
          }
        }

        prepared.push({
          lot,
          quantity: qty,
          toPalletSlot,
          toLocationCode: row.toLocationCode || null,
          toLocationName: row.toLocationName || null,
        });
      }

      const transfer = await tx.stockTransfer.create({
        data: {
          transferCode,
          transferType: effectiveType,
          fromDistributorId: fromWh.distributorId,
          toDistributorId: toWh.distributorId,
          fromWarehouseId,
          toWarehouseId,
          status: isImmediate ? DocStatus.COMPLETED : DocStatus.WAITING_APPROVAL,
          notes: body.notes ? String(body.notes).trim() : null,
          createdById: actorId,
          approvedById: isImmediate ? actorId : null,
          approvedAt: isImmediate ? new Date() : null,
          items: {
            create: prepared.map((p) => ({
              productId: p.lot.productId,
              lotId: p.lot.id,
              toPalletSlotId: p.toPalletSlot ? p.toPalletSlot.id : null,
              toLocationCode: p.toPalletSlot?.code || p.toLocationCode || null,
              toLocationName: p.toLocationName || null,
              quantity: p.quantity,
            })),
          },
        },
      });

      if (isImmediate) {
        await this.executeWarehouseTransferInTx(tx, transfer, prepared, actorId);
      }

      return transfer;
    });

    if (!isImmediate && this.notificationService) {
      const label =
        effectiveType === TransferType.EXTERNAL_NPP
          ? 'điều chuyển liên NPP'
          : 'điều chuyển kho nội bộ';
      await this.notificationService.notifyRoleUsers(fromWh.distributorId, ['ADMIN'], {
        type: NotificationType.TRANSFER_PENDING,
        title: `Phiếu ${label} ${created.transferCode} chờ duyệt`,
        body: `Chuyển hàng từ ${fromWh.name} sang ${toWh.name}.`,
        senderId: actorId,
        referenceId: created.id,
        refType: 'stock_transfer',
        navigateTo: '/inventory/transfers',
      });
    }

    return {
      id: created.id.toString(),
      transferCode: created.transferCode,
      status: created.status,
      message: isImmediate
        ? `Đã hoàn tất điều chuyển kho ${created.transferCode}`
        : `Đã gửi phiếu điều chuyển liên NPP ${created.transferCode} chờ Admin duyệt`,
    };
  }

  async approveTransfer(id: string, user?: any) {
    const trId = BigInt(id);
    const actorId = user?.id ? BigInt(user.id) : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findUnique({
        where: { id: trId },
        include: {
          items: {
            include: {
              stockLot: {
                include: {
                  stockBalance: true,
                  product: { select: { id: true, sku: true, name: true, basePrice: true } },
                },
              },
              toPalletSlot: { include: { zone: true } },
            },
          },
        },
      });
      if (!transfer) throw new NotFoundException('Không tìm thấy phiếu điều chuyển');
      if (transfer.status !== DocStatus.WAITING_APPROVAL) {
        throw new BadRequestException('Chỉ duyệt được phiếu đang chờ duyệt');
      }

      const prepared = transfer.items.map((it) => {
        if (!it.stockLot) throw new BadRequestException('Dòng điều chuyển thiếu thông tin lô hàng');
        return {
          lot: it.stockLot,
          quantity: Number(it.quantity || 0),
          toPalletSlot: it.toPalletSlot || null,
          toLocationCode: it.toLocationCode,
          toLocationName: it.toLocationName,
        };
      });

      await this.executeWarehouseTransferInTx(tx, transfer, prepared, actorId);

      return tx.stockTransfer.update({
        where: { id: transfer.id },
        data: {
          status: DocStatus.COMPLETED,
          approvedById: actorId,
          approvedAt: new Date(),
        },
      });
    });

    return {
      id: updated.id.toString(),
      transferCode: updated.transferCode,
      status: updated.status,
      message: `Đã phê duyệt phiếu điều chuyển ${updated.transferCode}`,
    };
  }

  async rejectTransfer(id: string, reason: string, user?: any) {
    const trimmed = String(reason || '').trim();
    if (!trimmed) throw new BadRequestException('Vui lòng nhập lý do từ chối');
    const trId = BigInt(id);
    const existing = await this.prisma.stockTransfer.findUnique({ where: { id: trId } });
    if (!existing) throw new NotFoundException('Không tìm thấy phiếu điều chuyển');
    if (existing.status !== DocStatus.WAITING_APPROVAL) {
      throw new BadRequestException('Chỉ từ chối được phiếu đang chờ duyệt');
    }
    const updated = await this.prisma.stockTransfer.update({
      where: { id: trId },
      data: {
        status: DocStatus.REJECTED,
        rejectionReason: trimmed,
        approvedById: user?.id ? BigInt(user.id) : null,
        approvedAt: new Date(),
      },
    });
    return { id: updated.id.toString(), status: updated.status, message: `Đã từ chối phiếu ${updated.transferCode}` };
  }
}
