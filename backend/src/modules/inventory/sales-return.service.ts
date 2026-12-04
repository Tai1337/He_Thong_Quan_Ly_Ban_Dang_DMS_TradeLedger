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
  SalesReturnResolution,
  StockStatus,
  TxnDirection,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { breakDownQuantity, getStartOfToday, resolveBaseQuantity } from './utils/uom.util';

@Injectable()
export class SalesReturnService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notificationService?: NotificationService,
  ) {}

  private generateCode(prefix: string): string {
    const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `${prefix}-${d}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  async listSalesReturns(distributorId?: string | number | bigint, filters: any = {}) {
    const where: any = {};
    if (distributorId && String(distributorId).toUpperCase() !== 'ALL') {
      where.distributorId = BigInt(distributorId);
    }
    if (filters.status && filters.status !== 'ALL') where.status = filters.status;
    if (filters.resolutionType && filters.resolutionType !== 'ALL') {
      where.resolutionType = filters.resolutionType;
    }

    const rows = await this.prisma.salesReturn.findMany({
      where,
      include: {
        retailer: { select: { id: true, code: true, name: true, phone: true } },
        salesOrder: { select: { id: true, orderCode: true } },
        holdingWarehouse: { select: { id: true, code: true, name: true } },
        salesWarehouse: { select: { id: true, code: true, name: true } },
        createdBy: { select: { fullName: true } },
        approvedBy: { select: { fullName: true } },
        items: {
          include: {
            product: { select: { sku: true, name: true, unit: true, retailUnit: true, conversionRate: true } },
            exchangeProduct: { select: { sku: true, name: true, unit: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return rows.map((sr) => ({
      id: sr.id.toString(),
      returnCode: sr.returnCode,
      resolutionType: sr.resolutionType,
      status: sr.status,
      totalReturnValue: Number(sr.totalReturnValue || 0),
      reason: sr.reason || '',
      rejectionReason: sr.rejectionReason || null,
      createdAt: sr.createdAt,
      approvedAt: sr.approvedAt,
      retailer: {
        id: sr.retailer.id.toString(),
        code: sr.retailer.code,
        name: sr.retailer.name,
        phone: sr.retailer.phone || '',
      },
      salesOrderCode: sr.salesOrder?.orderCode || null,
      holdingWarehouse: {
        id: sr.holdingWarehouse.id.toString(),
        code: sr.holdingWarehouse.code,
        name: sr.holdingWarehouse.name,
      },
      salesWarehouse: sr.salesWarehouse
        ? { id: sr.salesWarehouse.id.toString(), code: sr.salesWarehouse.code, name: sr.salesWarehouse.name }
        : null,
      createdBy: sr.createdBy?.fullName || 'Hệ thống',
      approvedBy: sr.approvedBy?.fullName || null,
      items: sr.items.map((it) => {
        const qty = Number(it.quantity || 0);
        const uom = breakDownQuantity(qty, it.product?.conversionRate);
        return {
          id: it.id.toString(),
          sku: it.product.sku,
          productName: it.product.name,
          unit: it.product.unit,
          retailUnit: it.product.retailUnit || 'Gói',
          lotNumber: it.lotNumber,
          expDate: it.expiryDate ? new Date(it.expiryDate).toLocaleDateString('en-GB') : '',
          condition: it.condition,
          quantity: qty,
          qtyBig: uom.qtyBig,
          qtySmall: uom.qtySmall,
          unitPrice: Number(it.unitPrice || 0),
          exchangeProductName: it.exchangeProduct?.name || null,
          exchangeQuantity: it.exchangeQuantity != null ? Number(it.exchangeQuantity) : null,
        };
      }),
    }));
  }

  async createSalesReturn(body: any, user?: any) {
    const distributorId = BigInt(body.distributorId || user?.distributorId || 1);
    const retailerId = BigInt(body.retailerId);
    const holdingWarehouseId = BigInt(body.holdingWarehouseId);
    const salesWarehouseId = body.salesWarehouseId ? BigInt(body.salesWarehouseId) : null;
    const resolutionType: SalesReturnResolution =
      body.resolutionType === 'EXCHANGE'
        ? SalesReturnResolution.EXCHANGE
        : SalesReturnResolution.CREDIT_NOTE;
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (rawItems.length === 0) {
      throw new BadRequestException('Vui lòng thêm ít nhất 1 sản phẩm đổi trả');
    }
    if (resolutionType === SalesReturnResolution.EXCHANGE && !salesWarehouseId) {
      throw new BadRequestException('Phương án Đổi ngang hàng mới bắt buộc chọn Kho hàng bán (SALES) xuất đổi');
    }

    const createdById = user?.id ? BigInt(user.id) : null;
    const returnCode = this.generateCode('SRT');

    const created = await this.prisma.$transaction(async (tx) => {
      let totalValue = 0;
      const itemData: any[] = [];

      for (const row of rawItems) {
        const prod = await tx.product.findUnique({ where: { id: BigInt(row.productId) } });
        if (!prod) throw new BadRequestException('Không tìm thấy sản phẩm đổi trả');

        const qty = resolveBaseQuantity({
          quantity: row.quantity,
          qtyBig: row.qtyBig,
          qtySmall: row.qtySmall,
          conversionRate: prod.conversionRate,
        });
        if (qty <= 0) throw new BadRequestException(`Số lượng thu hồi cho ${prod.sku} phải > 0`);

        const unitPrice = row.unitPrice != null ? Number(row.unitPrice) : Number(prod.basePrice || 0);
        totalValue += qty * unitPrice;

        itemData.push({
          productId: prod.id,
          lotNumber: String(row.lotNumber || `RET-${Date.now().toString().slice(-6)}`).trim(),
          expiryDate: row.expiryDate ? new Date(row.expiryDate) : null,
          quantity: qty,
          condition: row.condition === 'EXPIRED' ? StockStatus.EXPIRED : StockStatus.DEFECTIVE,
          unitPrice,
          exchangeProductId:
            resolutionType === SalesReturnResolution.EXCHANGE
              ? BigInt(row.exchangeProductId || prod.id)
              : null,
          exchangeQuantity:
            resolutionType === SalesReturnResolution.EXCHANGE
              ? Number(row.exchangeQuantity || qty)
              : null,
        });
      }

      return tx.salesReturn.create({
        data: {
          returnCode,
          distributorId,
          retailerId,
          salesOrderId: body.salesOrderId ? BigInt(body.salesOrderId) : null,
          holdingWarehouseId,
          salesWarehouseId,
          resolutionType,
          status: DocStatus.WAITING_APPROVAL,
          totalReturnValue: Math.round(totalValue),
          reason: body.reason ? String(body.reason).trim() : 'Thu hồi hàng lỗi / hết hạn tại điểm bán',
          createdById,
          items: { create: itemData },
        },
      });
    });

    if (this.notificationService) {
      await this.notificationService.notifyRoleUsers(distributorId, ['ADMIN'], {
        type: NotificationType.SALES_RETURN_CREATED,
        title: `Phiếu đổi trả điểm bán ${created.returnCode} chờ duyệt`,
        body: `Hình thức: ${resolutionType === 'EXCHANGE' ? 'Đổi ngang hàng mới' : 'Bù trừ công nợ'}. Giá trị: ${Number(created.totalReturnValue).toLocaleString('vi-VN')} đ.`,
        senderId: createdById,
        referenceId: created.id,
        refType: 'sales_return',
        navigateTo: '/inventory/sales-returns',
      });
    }

    return {
      id: created.id.toString(),
      returnCode: created.returnCode,
      status: created.status,
      message: `Đã tạo phiếu đổi trả ${created.returnCode} chờ duyệt`,
    };
  }

  /**
   * Duyệt phiếu Đổi trả điểm bán:
   * 1. Nhập lô hỏng/hết hạn vào kho cách ly HOLDING + ghi sổ cái IN (SALES_RETURN)
   * 2. Nếu CREDIT_NOTE: bù trừ giảm công nợ hóa đơn UNPAID/PARTIAL của đại lý (ghi nhận Payment bù trừ)
   * 3. Nếu EXCHANGE: xuất đổi hàng GOOD theo FEFO từ kho SALES + ghi sổ cái OUT (SALES_RETURN)
   */
  async approveSalesReturn(id: string, user?: any) {
    const srId = BigInt(id);
    const actorId = user?.id ? BigInt(user.id) : null;
    const today = getStartOfToday();

    const updated = await this.prisma.$transaction(async (tx) => {
      const sr = await tx.salesReturn.findUnique({
        where: { id: srId },
        include: {
          items: { include: { product: true } },
        },
      });
      if (!sr) throw new NotFoundException('Không tìm thấy phiếu đổi trả');
      if (sr.status !== DocStatus.WAITING_APPROVAL) {
        throw new BadRequestException('Phiếu không ở trạng thái chờ duyệt');
      }

      for (const item of sr.items) {
        const qty = Number(item.quantity || 0);

        // 1. Nhập kho cách ly HOLDING
        let holdingLot = await tx.stockLot.findUnique({
          where: {
            productId_warehouseId_lotNumber_status: {
              productId: item.productId,
              warehouseId: sr.holdingWarehouseId,
              lotNumber: item.lotNumber,
              status: item.condition,
            },
          },
          include: { stockBalance: true },
        });

        if (!holdingLot) {
          holdingLot = await tx.stockLot.create({
            data: {
              productId: item.productId,
              warehouseId: sr.holdingWarehouseId,
              lotNumber: item.lotNumber,
              expiryDate: item.expiryDate,
              status: item.condition,
              locationCode: 'QUARANTINE',
              locationName: 'Khu cách ly hàng thu hồi điểm bán',
            },
            include: { stockBalance: true },
          });
        }

        const prevOnHand = Number(holdingLot.stockBalance?.quantityOnHand || 0);
        await tx.stockBalance.upsert({
          where: { lotId: holdingLot.id },
          update: { quantityOnHand: prevOnHand + qty },
          create: { lotId: holdingLot.id, quantityOnHand: qty, quantityReserved: 0 },
        });

        await tx.inventoryTransaction.create({
          data: {
            transactionCode: this.generateCode('TXN-SRTI'),
            direction: TxnDirection.IN,
            lotId: holdingLot.id,
            warehouseId: sr.holdingWarehouseId,
            quantity: qty,
            unitPrice: Number(item.unitPrice || 0),
            referenceType: InventoryReferenceType.SALES_RETURN,
            referenceId: sr.id,
            createdById: actorId,
          },
        });

        // 2. Nếu EXCHANGE -> xuất hàng mới GOOD theo FEFO từ kho SALES
        if (sr.resolutionType === SalesReturnResolution.EXCHANGE && sr.salesWarehouseId) {
          const exProdId = item.exchangeProductId || item.productId;
          let remain = Number(item.exchangeQuantity || qty);
          const goodLots = await tx.stockLot.findMany({
            where: {
              productId: exProdId,
              warehouseId: sr.salesWarehouseId,
              status: StockStatus.GOOD,
              OR: [{ expiryDate: null }, { expiryDate: { gte: today } }],
            },
            include: { stockBalance: true },
            orderBy: [{ expiryDate: 'asc' }, { id: 'asc' }],
          });

          const totalAvail = goodLots.reduce((s, l) => {
            const avail = Math.max(
              0,
              Number(l.stockBalance?.quantityOnHand || 0) - Number(l.stockBalance?.quantityReserved || 0),
            );
            return s + avail;
          }, 0);

          if (totalAvail < remain) {
            throw new BadRequestException(
              `Kho bán không đủ hàng mới để đổi ngang cho ${item.product.sku} (Cần ${remain}, khả dụng ${totalAvail})`,
            );
          }

          for (const gLot of goodLots) {
            if (remain <= 0) break;
            const onHand = Number(gLot.stockBalance?.quantityOnHand || 0);
            const reserved = Number(gLot.stockBalance?.quantityReserved || 0);
            const avail = Math.max(0, onHand - reserved);
            if (avail <= 0) continue;

            const deduct = Math.min(avail, remain);
            await tx.stockBalance.update({
              where: { lotId: gLot.id },
              data: { quantityOnHand: Math.max(0, onHand - deduct) },
            });
            await tx.inventoryTransaction.create({
              data: {
                transactionCode: this.generateCode('TXN-SRTO'),
                direction: TxnDirection.OUT,
                lotId: gLot.id,
                warehouseId: sr.salesWarehouseId,
                quantity: deduct,
                unitPrice: Number(item.unitPrice || 0),
                referenceType: InventoryReferenceType.SALES_RETURN,
                referenceId: sr.id,
                createdById: actorId,
              },
            });
            remain -= deduct;
          }
        }
      }

      // 3. Nếu CREDIT_NOTE -> tự động bù trừ vào hóa đơn chưa thanh toán cũ nhất của đại lý
      if (sr.resolutionType === SalesReturnResolution.CREDIT_NOTE && Number(sr.totalReturnValue) > 0) {
        let creditLeft = Number(sr.totalReturnValue);
        const unpaidInvoices = await tx.invoice.findMany({
          where: {
            distributorId: sr.distributorId,
            status: { in: ['UNPAID', 'PARTIALLY_PAID'] },
            salesOrder: { retailerId: sr.retailerId },
          },
          orderBy: { invoiceDate: 'asc' },
        });

        for (const inv of unpaidInvoices) {
          if (creditLeft <= 0) break;
          const outstanding = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
          if (outstanding <= 0) continue;
          const applyCredit = Math.min(outstanding, creditLeft);
          const nextPaid = Number(inv.paidAmount) + applyCredit;

          await tx.payment.create({
            data: {
              invoiceId: inv.id,
              amount: applyCredit,
              paymentMethod: 'CASH',
              paymentDate: new Date(),
              note: `Bù trừ công nợ từ phiếu đổi trả ${sr.returnCode}`,
            },
          });

          await tx.invoice.update({
            where: { id: inv.id },
            data: {
              paidAmount: nextPaid,
              status: nextPaid >= Number(inv.totalAmount) ? 'PAID' : 'PARTIALLY_PAID',
            },
          });
          creditLeft -= applyCredit;
        }
      }

      return tx.salesReturn.update({
        where: { id: sr.id },
        data: {
          status: DocStatus.COMPLETED,
          approvedById: actorId,
          approvedAt: new Date(),
        },
      });
    });

    return {
      id: updated.id.toString(),
      returnCode: updated.returnCode,
      status: updated.status,
      message: `Đã duyệt phiếu đổi trả ${updated.returnCode}`,
    };
  }

  async rejectSalesReturn(id: string, reason: string, user?: any) {
    const trimmed = String(reason || '').trim();
    if (!trimmed) throw new BadRequestException('Vui lòng nhập lý do từ chối');
    const srId = BigInt(id);
    const updated = await this.prisma.salesReturn.update({
      where: { id: srId },
      data: {
        status: DocStatus.REJECTED,
        rejectionReason: trimmed,
        approvedById: user?.id ? BigInt(user.id) : null,
        approvedAt: new Date(),
      },
    });
    return { id: updated.id.toString(), status: updated.status, message: `Đã từ chối phiếu ${updated.returnCode}` };
  }
}
