import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AdjustmentType,
  DocStatus,
  InventoryReferenceType,
  NotificationType,
  StockStatus,
  TxnDirection,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { breakDownQuantity, resolveBaseQuantity } from './utils/uom.util';

@Injectable()
export class InventoryAdjustmentService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notificationService?: NotificationService,
  ) {}

  private buildDistFilter(distributorId?: string | number | bigint) {
    if (!distributorId || String(distributorId).toUpperCase() === 'ALL') return {};
    return { distributorId: BigInt(distributorId) };
  }

  private generateCode(prefix: string): string {
    const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `${prefix}-${d}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  async listAdjustments(distributorId?: string | number | bigint, filters: any = {}) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 25));
    const where: any = { ...this.buildDistFilter(distributorId) };

    if (filters.warehouseId) where.warehouseId = BigInt(filters.warehouseId);
    if (filters.adjustmentType && filters.adjustmentType !== 'ALL') {
      where.adjustmentType = filters.adjustmentType;
    }
    if (filters.status && filters.status !== 'ALL') {
      where.status = filters.status;
    }
    if (filters.search && String(filters.search).trim()) {
      const q = String(filters.search).trim();
      where.OR = [
        { adjustmentCode: { contains: q } },
        { reason: { contains: q } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.inventoryAdjustment.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          warehouse: { select: { id: true, code: true, name: true, type: true } },
          distributor: { select: { id: true, code: true, name: true } },
          createdBy: { select: { id: true, fullName: true } },
          approvedBy: { select: { id: true, fullName: true } },
          items: {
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
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.inventoryAdjustment.count({ where }),
    ]);

    return {
      data: rows.map((adj) => ({
        id: adj.id.toString(),
        adjustmentCode: adj.adjustmentCode,
        adjustmentType: adj.adjustmentType,
        status: adj.status,
        reason: adj.reason || '',
        rejectionReason: adj.rejectionReason || null,
        createdAt: adj.createdAt,
        approvedAt: adj.approvedAt,
        distributor: adj.distributor
          ? { id: adj.distributor.id.toString(), code: adj.distributor.code, name: adj.distributor.name }
          : null,
        warehouse: {
          id: adj.warehouse.id.toString(),
          code: adj.warehouse.code,
          name: adj.warehouse.name,
          type: adj.warehouse.type,
        },
        createdBy: adj.createdBy?.fullName || 'Hệ thống',
        approvedBy: adj.approvedBy?.fullName || null,
        itemsCount: adj.items.length,
        totalQuantity: adj.items.reduce((s, it) => s + Number(it.quantity || 0), 0),
        items: adj.items.map((it) => {
          const qty = Number(it.quantity || 0);
          const uom = breakDownQuantity(qty, it.stockLot?.product?.conversionRate);
          return {
            id: it.id.toString(),
            lotId: it.lotId.toString(),
            lotNumber: it.stockLot?.lotNumber || '',
            expDate: it.stockLot?.expiryDate
              ? new Date(it.stockLot.expiryDate).toLocaleDateString('en-GB')
              : '',
            sku: it.stockLot?.product?.sku || '',
            productName: it.stockLot?.product?.name || '',
            unit: it.stockLot?.product?.unit || 'THÙNG',
            retailUnit: it.stockLot?.product?.retailUnit || 'Gói',
            conversionRate: it.stockLot?.product?.conversionRate || 1,
            quantity: qty,
            qtyBig: uom.qtyBig,
            qtySmall: uom.qtySmall,
            fromStatus: it.fromStatus,
            toStatus: it.toStatus,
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

  /**
   * Tạo phiếu Điều chỉnh kho:
   * - Cả 3 loại STATUS_CHANGE (tách/đổi trạng thái lô), EXPORT (xuất hủy/giảm tồn) & IMPORT (nhập bổ sung/tăng tồn)
   *   đều bắt buộc qua trạng thái WAITING_APPROVAL (chờ ADMIN phê duyệt 2 cấp) để kiểm soát nội bộ chặt chẽ.
   */
  async createAdjustment(body: any, user?: any) {
    const warehouseId = BigInt(body.warehouseId);
    const adjustmentType: AdjustmentType = body.adjustmentType;
    const reason = String(body.reason || '').trim();
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!['STATUS_CHANGE', 'EXPORT', 'IMPORT'].includes(adjustmentType)) {
      throw new BadRequestException('Loại phiếu điều chỉnh phải là STATUS_CHANGE, EXPORT hoặc IMPORT');
    }
    if (!reason) {
      throw new BadRequestException('Vui lòng nhập lý do điều chỉnh kho');
    }
    if (rawItems.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất 1 lô hàng cần điều chỉnh');
    }

    const warehouse = await this.prisma.warehouse.findUnique({ where: { id: warehouseId } });
    if (!warehouse) throw new NotFoundException('Không tìm thấy kho hàng');

    const createdById = user?.id ? BigInt(user.id) : body.createdById ? BigInt(body.createdById) : null;
    const adjustmentCode = this.generateCode(
      adjustmentType === 'STATUS_CHANGE' ? 'ADJ-STS' : adjustmentType === 'EXPORT' ? 'ADJ-OUT' : 'ADJ-IN',
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const normalizedItems: Array<{
        lot: any;
        quantity: number;
        fromStatus: StockStatus;
        toStatus: StockStatus;
      }> = [];

      for (const row of rawItems) {
        const lot = await tx.stockLot.findUnique({
          where: { id: BigInt(row.lotId) },
          include: {
            stockBalance: true,
            product: { select: { id: true, sku: true, name: true, conversionRate: true, basePrice: true } },
          },
        });
        if (!lot || lot.warehouseId !== warehouseId) {
          throw new BadRequestException('Lô hàng không tồn tại hoặc không thuộc kho đã chọn');
        }

        const qty = resolveBaseQuantity({
          quantity: row.quantity,
          qtyBig: row.qtyBig,
          qtySmall: row.qtySmall,
          conversionRate: lot.product.conversionRate,
        });
        if (qty <= 0) {
          throw new BadRequestException(`Số lượng điều chỉnh cho lô ${lot.lotNumber} phải > 0`);
        }

        const onHand = Number(lot.stockBalance?.quantityOnHand || 0);
        const reserved = Number(lot.stockBalance?.quantityReserved || 0);
        const avail = Math.max(0, onHand - reserved);

        if ((adjustmentType === 'STATUS_CHANGE' || adjustmentType === 'EXPORT') && qty > avail) {
          throw new BadRequestException(
            `Lô ${lot.lotNumber} (${lot.product.sku}) chỉ còn ${avail} khả dụng (tồn ${onHand}, đang giữ chỗ ${reserved}). Không thể xử lý ${qty}.`,
          );
        }

        const toStatus: StockStatus =
          adjustmentType === 'STATUS_CHANGE'
            ? (row.toStatus as StockStatus)
            : lot.status;

        if (adjustmentType === 'STATUS_CHANGE') {
          if (!['GOOD', 'DEFECTIVE', 'EXPIRED'].includes(toStatus)) {
            throw new BadRequestException('Trạng thái đích không hợp lệ (GOOD / DEFECTIVE / EXPIRED)');
          }
          if (toStatus === lot.status) {
            throw new BadRequestException(`Lô ${lot.lotNumber} đã đang ở trạng thái ${toStatus}`);
          }
        }

        normalizedItems.push({
          lot,
          quantity: qty,
          fromStatus: lot.status,
          toStatus,
        });
      }

      const adj = await tx.inventoryAdjustment.create({
        data: {
          adjustmentCode,
          distributorId: warehouse.distributorId,
          warehouseId,
          adjustmentType,
          status: DocStatus.WAITING_APPROVAL,
          reason,
          createdById,
          approvedById: null,
          approvedAt: null,
          items: {
            create: normalizedItems.map((ni) => ({
              lotId: ni.lot.id,
              quantity: ni.quantity,
              fromStatus: ni.fromStatus,
              toStatus: ni.toStatus,
            })),
          },
        },
      });

      return adj;
    });

    if (this.notificationService) {
      const typeLabel =
        adjustmentType === 'STATUS_CHANGE'
          ? 'Tách / Đổi trạng thái lô'
          : adjustmentType === 'EXPORT'
          ? 'Xuất hủy / Giảm tồn'
          : 'Nhập bổ sung / Tăng tồn';
      await this.notificationService.notifyRoleUsers(warehouse.distributorId, ['ADMIN'], {
        type: NotificationType.ADJUSTMENT_PENDING,
        title: `Phiếu điều chỉnh kho ${created.adjustmentCode} chờ duyệt`,
        body: `Loại ${typeLabel} tại ${warehouse.name}. Lý do: ${reason}`,
        senderId: createdById,
        referenceId: created.id,
        refType: 'inventory_adjustment',
        navigateTo: '/inventory/adjustments',
      });
    }

    return {
      id: created.id.toString(),
      adjustmentCode: created.adjustmentCode,
      status: created.status,
      message: `Đã gửi phiếu ${created.adjustmentCode} chờ Admin phê duyệt`,
    };
  }

  /**
   * ADMIN duyệt phiếu STATUS_CHANGE / EXPORT / IMPORT -> thực thi tách lô / cập nhật tồn kho & sổ cái
   */
  async approveAdjustment(id: string, user?: any) {
    const adjId = BigInt(id);
    const approvedById = user?.id ? BigInt(user.id) : null;

    const result = await this.prisma.$transaction(async (tx) => {
      const adj = await tx.inventoryAdjustment.findUnique({
        where: { id: adjId },
        include: {
          warehouse: true,
          items: {
            include: {
              stockLot: {
                include: {
                  stockBalance: true,
                  product: { select: { id: true, sku: true, name: true, basePrice: true } },
                },
              },
            },
          },
        },
      });
      if (!adj) throw new NotFoundException('Không tìm thấy phiếu điều chỉnh kho');
      if (adj.status !== DocStatus.WAITING_APPROVAL) {
        throw new BadRequestException(`Phiếu đang ở trạng thái ${adj.status}, không thể duyệt`);
      }

      for (const item of adj.items) {
        const qty = Number(item.quantity || 0);
        const onHand = Number(item.stockLot.stockBalance?.quantityOnHand || 0);
        const reserved = Number(item.stockLot.stockBalance?.quantityReserved || 0);
        const avail = Math.max(0, onHand - reserved);

        if (adj.adjustmentType === AdjustmentType.STATUS_CHANGE) {
          const toStatus = (item.toStatus || StockStatus.DEFECTIVE) as StockStatus;
          if (qty > avail) {
            throw new BadRequestException(
              `Lô ${item.stockLot.lotNumber} (${item.stockLot.product.sku}) không đủ tồn khả dụng để duyệt tách/đổi trạng thái (Cần ${qty}, khả dụng ${avail})`,
            );
          }

          const targetLot = await tx.stockLot.findUnique({
            where: {
              productId_warehouseId_lotNumber_status: {
                productId: item.stockLot.productId,
                warehouseId: item.stockLot.warehouseId,
                lotNumber: item.stockLot.lotNumber,
                status: toStatus,
              },
            },
            include: { stockBalance: true },
          });

          if (!targetLot && qty === onHand && reserved === 0) {
            // Đổi trạng thái nguyên cả lô trực tiếp; nếu chuyển sang DEFECTIVE/EXPIRED thì rút khỏi pallet hàng bán để thủ kho xếp vào Khu Cách Ly
            const needsRelocateToQuarantine = toStatus !== StockStatus.GOOD;
            if (needsRelocateToQuarantine) {
              await tx.palletSlotStock.deleteMany({ where: { lotId: item.lotId } });
            }
            await tx.stockLot.update({
              where: { id: item.lotId },
              data: {
                status: toStatus,
                ...(needsRelocateToQuarantine && {
                  palletSlotId: null,
                  locationCode: null,
                  locationName: null,
                }),
              },
            });
          } else {
            // Tách 1 phần lô sang trạng thái mới (hoặc gộp nếu đã có lô đích cùng số lô)
            await tx.stockBalance.update({
              where: { lotId: item.lotId },
              data: { quantityOnHand: Math.max(0, onHand - qty) },
            });

            if (targetLot) {
              const prevTargetOnHand = Number(targetLot.stockBalance?.quantityOnHand || 0);
              await tx.stockBalance.upsert({
                where: { lotId: targetLot.id },
                update: { quantityOnHand: prevTargetOnHand + qty },
                create: { lotId: targetLot.id, quantityOnHand: qty, quantityReserved: 0 },
              });
            } else {
              // Lô mới tách (DEFECTIVE/EXPIRED) để trống vị trí pallet để xuất hiện ngay trong danh sách chờ xếp vào Khu Cách Ly (CL)
              const newLot = await tx.stockLot.create({
                data: {
                  productId: item.stockLot.productId,
                  warehouseId: item.stockLot.warehouseId,
                  palletSlotId: null,
                  lotNumber: item.stockLot.lotNumber,
                  manufactureDate: item.stockLot.manufactureDate,
                  expiryDate: item.stockLot.expiryDate,
                  status: toStatus,
                  locationCode: null,
                  locationName: null,
                },
              });
              await tx.stockBalance.create({
                data: {
                  lotId: newLot.id,
                  quantityOnHand: qty,
                  quantityReserved: 0,
                },
              });
            }
          }
        } else if (adj.adjustmentType === AdjustmentType.EXPORT) {
          if (qty > avail) {
            throw new BadRequestException(
              `Lô ${item.stockLot.lotNumber} (${item.stockLot.product.sku}) không đủ tồn khả dụng để duyệt xuất hủy (Cần ${qty}, khả dụng ${avail})`,
            );
          }
          await tx.stockBalance.update({
            where: { lotId: item.lotId },
            data: { quantityOnHand: Math.max(0, onHand - qty) },
          });
          await tx.inventoryTransaction.create({
            data: {
              transactionCode: this.generateCode('TXN-ADJO'),
              direction: TxnDirection.OUT,
              lotId: item.lotId,
              warehouseId: adj.warehouseId,
              quantity: qty,
              unitPrice: Number(item.stockLot.product.basePrice || 0),
              referenceType: InventoryReferenceType.INVENTORY_ADJUSTMENT,
              referenceId: adj.id,
              createdById: approvedById,
            },
          });
        } else if (adj.adjustmentType === AdjustmentType.IMPORT) {
          await tx.stockBalance.upsert({
            where: { lotId: item.lotId },
            update: { quantityOnHand: onHand + qty },
            create: { lotId: item.lotId, quantityOnHand: qty, quantityReserved: 0 },
          });
          await tx.inventoryTransaction.create({
            data: {
              transactionCode: this.generateCode('TXN-ADJI'),
              direction: TxnDirection.IN,
              lotId: item.lotId,
              warehouseId: adj.warehouseId,
              quantity: qty,
              unitPrice: Number(item.stockLot.product.basePrice || 0),
              referenceType: InventoryReferenceType.INVENTORY_ADJUSTMENT,
              referenceId: adj.id,
              createdById: approvedById,
            },
          });
        }
      }

      return tx.inventoryAdjustment.update({
        where: { id: adj.id },
        data: {
          status: DocStatus.COMPLETED,
          approvedById,
          approvedAt: new Date(),
        },
      });
    });

    if (this.notificationService) {
      await this.notificationService.notifyRoleUsers(
        result.distributorId,
        ['WAREHOUSE_KEEPER', 'ACCOUNTANT'],
        {
          type: NotificationType.ADJUSTMENT_APPROVED,
          title: `Phiếu điều chỉnh ${result.adjustmentCode} đã được duyệt`,
          body: `Tồn kho và sổ cái giao dịch đã được cập nhật theo phiếu ${result.adjustmentCode}.`,
          senderId: approvedById,
          referenceId: result.id,
          refType: 'inventory_adjustment',
          navigateTo: '/inventory/adjustments',
        },
      );
    }

    return {
      id: result.id.toString(),
      adjustmentCode: result.adjustmentCode,
      status: result.status,
      message: `Đã phê duyệt phiếu điều chỉnh ${result.adjustmentCode}`,
    };
  }

  async rejectAdjustment(id: string, reason: string, user?: any) {
    const trimmed = String(reason || '').trim();
    if (!trimmed) {
      throw new BadRequestException('Vui lòng nhập lý do từ chối phiếu điều chỉnh');
    }
    const adjId = BigInt(id);
    const existing = await this.prisma.inventoryAdjustment.findUnique({ where: { id: adjId } });
    if (!existing) throw new NotFoundException('Không tìm thấy phiếu điều chỉnh');
    if (existing.status !== DocStatus.WAITING_APPROVAL) {
      throw new BadRequestException('Chỉ có thể từ chối phiếu đang chờ duyệt');
    }

    const updated = await this.prisma.inventoryAdjustment.update({
      where: { id: adjId },
      data: {
        status: DocStatus.REJECTED,
        rejectionReason: trimmed,
        approvedById: user?.id ? BigInt(user.id) : null,
        approvedAt: new Date(),
      },
    });

    if (this.notificationService) {
      await this.notificationService.notifyRoleUsers(
        updated.distributorId,
        ['WAREHOUSE_KEEPER', 'ACCOUNTANT'],
        {
          type: NotificationType.ADJUSTMENT_REJECTED,
          title: `Phiếu điều chỉnh ${updated.adjustmentCode} bị từ chối`,
          body: `Lý do: ${trimmed}`,
          senderId: user?.id || null,
          referenceId: updated.id,
          refType: 'inventory_adjustment',
          navigateTo: '/inventory/adjustments',
        },
      );
    }

    return {
      id: updated.id.toString(),
      status: updated.status,
      message: `Đã từ chối phiếu ${updated.adjustmentCode}`,
    };
  }
}
