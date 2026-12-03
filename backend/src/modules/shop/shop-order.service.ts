import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CustomerApprovalStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsGateway } from '../../events/events.gateway';
import { PromotionService } from '../promotion/promotion.service';
import { PaymentService } from '../payment/payment.service';

export interface PlaceOrderPayload {
  items: Array<{ productId: string | number; quantity: number }>;
  shippingAddress?: string;
  shippingLatitude?: number | string;
  shippingLongitude?: number | string;
  notes?: string;
  paymentMethod?: 'COD' | 'VIETQR';
}

@Injectable()
export class ShopOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsGateway: EventsGateway,
    private readonly promotionService: PromotionService,
    private readonly paymentService: PaymentService,
  ) {}

  private resolveAuthoritativePrice(product: any, accountType: string): number {
    let basePrice = Number(product.basePrice || 0);
    if (basePrice <= 0) {
      const seedVal = Math.abs(Number(product.id) * 31);
      basePrice = (12 + (seedVal % 35)) * 10000;
    }
    return accountType === 'STORE' ? Math.round(basePrice * 0.88) : basePrice;
  }

  async placeOrder(customer: any, payload: PlaceOrderPayload) {
    if (!customer) {
      throw new ForbiddenException('Vui lòng đăng nhập tài khoản khách hàng để đặt hàng');
    }

    if (customer.approvalStatus !== CustomerApprovalStatus.APPROVED || !customer.retailerId) {
      throw new ForbiddenException(
        customer.approvalStatus === CustomerApprovalStatus.REJECTED
          ? 'Hồ sơ đăng ký của bạn đang bị từ chối. Vui lòng cập nhật thông tin và gửi Admin duyệt lại trước khi đặt hàng.'
          : 'Tài khoản của bạn đang chờ Admin duyệt xác nhận thông tin, địa chỉ và tọa độ GPS. Bạn có thể đặt hàng ngay sau khi được duyệt.',
      );
    }

    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      throw new BadRequestException('Giỏ hàng trống. Vui lòng chọn ít nhất 1 sản phẩm');
    }

    const paymentKey = this.paymentService.normalizeMethod(payload.paymentMethod || 'COD');

    const retailer = await this.prisma.retailer.findUnique({
      where: { id: BigInt(customer.retailerId) },
      include: { distributor: true },
    });

    if (!retailer || !retailer.distributor) {
      throw new BadRequestException('Tài khoản chưa được gắn Nhà Phân Phối hợp lệ. Vui lòng liên hệ Admin');
    }

    const distributor = retailer.distributor;
    let warehouse = await this.prisma.warehouse.findFirst({
      where: { distributorId: distributor.id, status: true, type: 'SALES' },
    });
    if (!warehouse) {
      warehouse = await this.prisma.warehouse.findFirst({
        where: { distributorId: distributor.id, status: true },
      });
    }
    if (!warehouse) {
      throw new BadRequestException(`Nhà phân phối ${distributor.name} chưa có kho hàng bán đang hoạt động`);
    }

    // Gộp trùng sản phẩm và định giá phía server
    const qtyByProduct = new Map<string, number>();
    for (const item of payload.items) {
      const pid = String(item.productId);
      const qty = Math.max(1, Math.floor(Number(item.quantity) || 0));
      if (!pid || qty <= 0) continue;
      qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + qty);
    }

    if (qtyByProduct.size === 0) {
      throw new BadRequestException('Danh sách sản phẩm đặt hàng không hợp lệ');
    }

    const products = await this.prisma.product.findMany({
      where: {
        id: { in: Array.from(qtyByProduct.keys()).map((id) => BigInt(id)) },
        status: true,
      },
    });
    const productMap = new Map(products.map((p) => [p.id.toString(), p]));

    const normalizedItems: Array<{ productId: string; quantity: number; unitPrice: number }> = [];
    for (const [pid, qty] of qtyByProduct.entries()) {
      const prod = productMap.get(pid);
      if (!prod) {
        throw new BadRequestException(`Sản phẩm mã #${pid} không tồn tại hoặc đã ngừng kinh doanh`);
      }
      if (customer.accountType === 'STORE' && prod.productType === 'SAMPLE') {
        throw new BadRequestException(`Sản phẩm mẫu "${prod.name}" không đặt trực tiếp theo đơn hàng thương mại`);
      }
      normalizedItems.push({
        productId: pid,
        quantity: qty,
        unitPrice: this.resolveAuthoritativePrice(prod, customer.accountType),
      });
    }

    const now = new Date();
    const yyyymmdd = now.toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(10000 + Math.random() * 90000);
    const orderCode = `R-${yyyymmdd}-${rand}`;

    let promoResult: any = {
      freeItems: [],
      itemDiscounts: [],
      totalItemDiscountAmount: 0,
      invoiceDiscount: null,
      appliedPromotions: [],
    };
    try {
      promoResult = await this.promotionService.evaluateOrderPromotions(distributor.id, {
        items: normalizedItems,
        orderDate: now,
      });
    } catch {
      // fallback nếu chưa có KM
    }

    const subtotal = normalizedItems.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
    const itemDiscountMap = new Map<string, any>(
      (promoResult.itemDiscounts || []).map((d: any) => [String(d.productId), d]),
    );
    const totalItemDiscounts = Number(promoResult.totalItemDiscountAmount || 0);
    const subtotalAfterItemDiscounts = Math.max(0, subtotal - totalItemDiscounts);
    const totalInvoiceDiscount = Number(promoResult.invoiceDiscount?.discountAmount || 0);
    const invoicePromoId = promoResult.invoiceDiscount?.promotionId || null;

    let distributedInvoiceSum = 0;
    const paidOrderItems = normalizedItems.map((it, idx) => {
      const lineTotal = it.quantity * it.unitPrice;
      const itemPromo = itemDiscountMap.get(it.productId);
      const specificItemDiscount = itemPromo
        ? Math.min(lineTotal, Number(itemPromo.discountAmount || 0))
        : 0;
      const remainingLineTotal = Math.max(0, lineTotal - specificItemDiscount);

      let invoiceShare = 0;
      if (totalInvoiceDiscount > 0 && subtotalAfterItemDiscounts > 0 && remainingLineTotal > 0) {
        if (idx === normalizedItems.length - 1) {
          invoiceShare = Math.min(
            remainingLineTotal,
            Math.max(0, totalInvoiceDiscount - distributedInvoiceSum),
          );
        } else {
          invoiceShare = Math.round(
            (remainingLineTotal / subtotalAfterItemDiscounts) * totalInvoiceDiscount,
          );
          distributedInvoiceSum += invoiceShare;
        }
      }

      const itemDiscount = specificItemDiscount + invoiceShare;
      const appliedPromoId = itemPromo?.promotionId || (invoiceShare > 0 ? invoicePromoId : null);

      return {
        product: { connect: { id: BigInt(it.productId) } },
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        isPromotion: false,
        ...(itemDiscount > 0 && appliedPromoId
          ? { appliedPromotion: { connect: { id: BigInt(appliedPromoId) } } }
          : {}),
        discountAmount: itemDiscount,
      };
    });

    const giftOrderItems = (promoResult.freeItems || []).map((gift: any) => ({
      product: { connect: { id: BigInt(gift.productId) } },
      quantity: Number(gift.quantity),
      unitPrice: 0,
      isPromotion: true,
      ...(gift.appliedPromotionId
        ? { appliedPromotion: { connect: { id: BigInt(gift.appliedPromotionId) } } }
        : {}),
      discountAmount: 0,
    }));

    const totalDiscount = paidOrderItems.reduce((s, it) => s + Number(it.discountAmount || 0), 0);
    const payableAmount = Math.max(0, Math.round(subtotal - totalDiscount));

    const shippingAddress =
      payload.shippingAddress?.trim() || retailer.address || customer.address || '';
    const shippingLat =
      payload.shippingLatitude !== undefined && payload.shippingLatitude !== ''
        ? Number(payload.shippingLatitude)
        : retailer.latitude !== null
          ? Number(retailer.latitude)
          : customer.latitude !== null
            ? Number(customer.latitude)
            : null;
    const shippingLng =
      payload.shippingLongitude !== undefined && payload.shippingLongitude !== ''
        ? Number(payload.shippingLongitude)
        : retailer.longitude !== null
          ? Number(retailer.longitude)
          : customer.longitude !== null
            ? Number(customer.longitude)
            : null;

    const promoNotes =
      promoResult.appliedPromotions?.length > 0
        ? `Khuyến mãi: ${promoResult.appliedPromotions.map((p: any) => p.name).join(', ')}`
        : null;

    const fullNotes = [
      `[Web Shop - ${customer.accountType === 'STORE' ? 'Điểm bán B2B' : 'Khách lẻ B2C'}]`,
      `Người đặt: ${customer.fullName} (${customer.phone})`,
      customer.storeName ? `Cửa hàng: ${customer.storeName}` : null,
      `Thanh toán: ${paymentKey === 'VIETQR' ? 'Chuyển khoản VietQR 24/7' : 'COD khi nhận hàng'}`,
      `Giao đến: ${shippingAddress}`,
      promoNotes,
      payload.notes?.trim() ? `Ghi chú: ${payload.notes.trim()}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    const { order, paymentTxn } = await this.prisma.$transaction(async (tx) => {
      const createdOrder = await tx.salesOrder.create({
        data: {
          orderCode,
          distributorId: distributor.id,
          warehouseId: warehouse.id,
          retailerId: retailer.id,
          customerId: customer.id,
          orderType: 'LATER',
          status: 'PENDING',
          shippingAddress,
          shippingLatitude: shippingLat,
          shippingLongitude: shippingLng,
          deliveryNotes: fullNotes,
          createdAt: now,
          items: {
            create: [...paidOrderItems, ...giftOrderItems],
          },
        },
        include: {
          items: { include: { product: true } },
          distributor: true,
          retailer: true,
          customer: true,
        },
      });

      const txn = await this.paymentService.initiateForOrder(tx, paymentKey, {
        orderId: createdOrder.id,
        orderCode: createdOrder.orderCode,
        distributorId: distributor.id,
        amount: payableAmount,
        distributorBank: {
          bankCode: distributor.bankCode,
          bankName: distributor.bankName,
          bankAccountNo: distributor.bankAccountNo,
          bankAccountName: distributor.bankAccountName,
        },
        customerName: customer.fullName,
        customerPhone: customer.phone,
      });

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: createdOrder.id,
          fromStatus: null,
          toStatus: 'PENDING',
          changedById: null,
          notes: `Đặt hàng trực tuyến (${paymentKey === 'VIETQR' ? 'VietQR' : 'COD'}). ${fullNotes}`,
        },
      });

      return { order: createdOrder, paymentTxn: txn };
    });

    this.eventsGateway.emitToAll('order:created', {
      id: order.id.toString(),
      orderCode: order.orderCode,
      distributorId: distributor.id.toString(),
      customerName: customer.fullName,
      storeName: customer.storeName,
      accountType: customer.accountType,
      phone: customer.phone,
      paymentMethod: paymentKey,
      totalAmount: payableAmount,
      itemCount: order.items.length,
      createdAt: order.createdAt,
      source: 'WEB_SHOP',
    });

    return {
      order: this.serializeOrder(order, paymentTxn),
      payment: {
        transactionCode: paymentTxn.transactionCode,
        provider: paymentTxn.provider,
        paymentMethod: paymentTxn.paymentMethod,
        status: paymentTxn.status,
        amount: Number(paymentTxn.amount),
        bankCode: paymentTxn.bankCode,
        bankName: paymentTxn.bankName,
        bankAccountNo: paymentTxn.bankAccountNo,
        bankAccountName: paymentTxn.bankAccountName,
        transferContent: paymentTxn.transferContent,
        qrImageUrl: paymentTxn.qrImageUrl,
        checkoutUrl: paymentTxn.checkoutUrl,
        expiredAt: paymentTxn.expiredAt,
      },
    };
  }

  async getMyOrders(customerId: bigint) {
    const orders = await this.prisma.salesOrder.findMany({
      where: { customerId },
      include: {
        items: { include: { product: true } },
        distributor: { select: { id: true, code: true, name: true, phone: true } },
        deliveryTrip: { select: { tripCode: true, status: true, licensePlate: true } },
        paymentTransactions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        statusHistory: {
          orderBy: { changedAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((o) => this.serializeOrder(o, o.paymentTransactions?.[0] || null));
  }

  async getOrderDetailByCode(orderCode: string) {
    if (!orderCode?.trim()) {
      throw new BadRequestException('Mã đơn hàng không hợp lệ');
    }
    const order = await this.prisma.salesOrder.findUnique({
      where: { orderCode: orderCode.trim() },
      include: {
        items: { include: { product: true } },
        distributor: { select: { id: true, code: true, name: true, phone: true } },
        customer: { select: { id: true, fullName: true, storeName: true, phone: true, accountType: true } },
        retailer: { select: { id: true, code: true, name: true, address: true } },
        deliveryTrip: { select: { tripCode: true, status: true, licensePlate: true } },
        paymentTransactions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        statusHistory: {
          orderBy: { changedAt: 'asc' },
        },
      },
    });
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng với mã này');
    }
    return this.serializeOrder(order, order.paymentTransactions?.[0] || null);
  }

  private serializeOrder(order: any, latestTxn: any) {
    const items = (order.items || []).map((it: any) => {
      const qty = Number(it.quantity || 0);
      const price = Number(it.unitPrice || 0);
      const disc = Number(it.discountAmount || 0);
      return {
        id: it.id.toString(),
        productId: it.productId.toString(),
        sku: it.product?.sku || '',
        productName: it.product?.name || 'Sản phẩm',
        unit: it.product?.unit || 'THÙNG',
        imageUrl: it.product?.imageUrl || null,
        quantity: qty,
        deliveredQuantity:
          it.deliveredQuantity !== null && it.deliveredQuantity !== undefined
            ? Number(it.deliveredQuantity)
            : null,
        unitPrice: price,
        discountAmount: disc,
        isPromotion: Boolean(it.isPromotion),
        lineTotal: Math.max(0, Math.round(qty * price - disc)),
      };
    });

    const subtotal = items.reduce(
      (s: number, it: any) => s + (it.isPromotion ? 0 : it.quantity * it.unitPrice),
      0,
    );
    const totalDiscount = items.reduce((s: number, it: any) => s + it.discountAmount, 0);
    const totalAmount = Math.max(0, Math.round(subtotal - totalDiscount));

    return {
      id: order.id.toString(),
      orderCode: order.orderCode,
      status: order.status,
      paymentMethod: order.paymentMethod || latestTxn?.paymentMethod || 'CASH',
      paymentStatus: order.paymentStatus || 'UNPAID',
      shippingAddress: order.shippingAddress || order.retailer?.address || null,
      shippingLatitude: order.shippingLatitude ? Number(order.shippingLatitude) : null,
      shippingLongitude: order.shippingLongitude ? Number(order.shippingLongitude) : null,
      createdAt: order.createdAt,
      distributor: order.distributor
        ? {
            id: order.distributor.id.toString(),
            code: order.distributor.code,
            name: order.distributor.name,
            phone: order.distributor.phone || null,
          }
        : null,
      customerName: order.customer?.fullName || null,
      storeName: order.customer?.storeName || null,
      customerPhone: order.customer?.phone || null,
      accountType: order.customer?.accountType || null,
      deliveryTrip: order.deliveryTrip || null,
      subtotal: Math.round(subtotal),
      totalDiscount: Math.round(totalDiscount),
      totalAmount,
      items,
      latestTransaction: latestTxn
        ? {
            transactionCode: latestTxn.transactionCode,
            provider: latestTxn.provider,
            status: latestTxn.status,
            amount: Number(latestTxn.amount),
            qrImageUrl: latestTxn.qrImageUrl,
            transferContent: latestTxn.transferContent,
            expiredAt: latestTxn.expiredAt,
            paidAt: latestTxn.paidAt,
          }
        : null,
      statusHistory: (order.statusHistory || []).map((h: any) => ({
        id: h.id.toString(),
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        changedAt: h.changedAt,
        reason: h.reason,
        notes: h.notes,
      })),
    };
  }
}
