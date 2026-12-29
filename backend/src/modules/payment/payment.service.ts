import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  InvoiceStatus,
  OrderPaymentStatus,
  PaymentMethod,
  PaymentTransactionStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { EventsGateway } from '../../events/events.gateway';
import { NotificationService } from '../notification/notification.service';
import { AlertService } from '../monitoring/alert.service';
import { CodPaymentAdapter } from './adapters/cod.adapter';
import { VietQrPaymentAdapter } from './adapters/vietqr.adapter';
import { InitiatePaymentInput, PaymentGatewayStrategy } from './payment-gateway.interface';

@Injectable()
export class PaymentService {
  private readonly strategies: Record<'COD' | 'VIETQR', PaymentGatewayStrategy>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly eventsGateway: EventsGateway,
    private readonly notificationService: NotificationService,
    private readonly codAdapter: CodPaymentAdapter,
    private readonly vietQrAdapter: VietQrPaymentAdapter,
    @Optional() private readonly alertService?: AlertService,
  ) {
    this.strategies = {
      COD: this.codAdapter,
      VIETQR: this.vietQrAdapter,
    };
  }

  isSandboxEnabled(): boolean {
    const val = this.configService.get<string>('PAYMENT_SANDBOX_MODE');
    return val === undefined || val === '' || val.toLowerCase() !== 'false';
  }

  normalizeMethod(raw?: string): 'COD' | 'VIETQR' {
    const upper = String(raw || 'COD').trim().toUpperCase();
    if (upper === 'VIETQR' || upper === 'BANK_TRANSFER' || upper === 'QR') {
      return 'VIETQR';
    }
    if (upper === 'COD' || upper === 'CASH') {
      return 'COD';
    }
    throw new BadRequestException(
      'Phương thức thanh toán không hợp lệ. Hệ thống chỉ hỗ trợ COD hoặc Chuyển khoản VietQR.',
    );
  }

  async initiateForOrder(
    tx: any,
    methodInput: string,
    input: InitiatePaymentInput,
  ) {
    const methodKey = this.normalizeMethod(methodInput);
    const strategy = this.strategies[methodKey];
    const init = await strategy.initiate(input);

    const paymentTxn = await tx.paymentTransaction.create({
      data: {
        transactionCode: init.transactionCode,
        salesOrderId: input.orderId,
        distributorId: input.distributorId,
        provider: init.provider,
        paymentMethod: init.paymentMethod,
        amount: init.amount,
        status: PaymentTransactionStatus.PENDING,
        bankCode: init.bankCode ?? null,
        bankName: init.bankName ?? null,
        bankAccountNo: init.bankAccountNo ?? null,
        bankAccountName: init.bankAccountName ?? null,
        transferContent: init.transferContent ?? null,
        qrImageUrl: init.qrImageUrl ?? null,
        checkoutUrl: init.checkoutUrl ?? null,
        expiredAt: init.expiredAt ?? null,
      },
    });

    await tx.salesOrder.update({
      where: { id: input.orderId },
      data: {
        paymentMethod: init.paymentMethod,
        paymentStatus:
          methodKey === 'VIETQR'
            ? OrderPaymentStatus.PENDING_PAYMENT
            : OrderPaymentStatus.UNPAID,
      },
    });

    return paymentTxn;
  }

  async regenerateVietQrForOrder(orderCode: string, customerId?: bigint) {
    const order = await this.prisma.salesOrder.findUnique({
      where: { orderCode: orderCode.trim() },
      include: {
        distributor: true,
        items: true,
        customer: true,
        paymentTransactions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }
    if (customerId && order.customerId !== customerId) {
      throw new ForbiddenException('Bạn không có quyền truy cập đơn hàng này');
    }
    if (order.paymentStatus === OrderPaymentStatus.PAID) {
      return this.getPaymentInfoByOrderCode(order.orderCode);
    }

    const payableAmount = this.computeOrderPayable(order.items);

    await this.prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.updateMany({
        where: {
          salesOrderId: order.id,
          status: PaymentTransactionStatus.PENDING,
        },
        data: { status: PaymentTransactionStatus.CANCELLED },
      });

      await this.initiateForOrder(tx, 'VIETQR', {
        orderId: order.id,
        orderCode: order.orderCode,
        distributorId: order.distributorId,
        amount: payableAmount,
        distributorBank: {
          bankCode: order.distributor?.bankCode,
          bankName: order.distributor?.bankName,
          bankAccountNo: order.distributor?.bankAccountNo,
          bankAccountName: order.distributor?.bankAccountName,
        },
        customerName: order.customer?.fullName,
        customerPhone: order.customer?.phone,
      });
    });

    return this.getPaymentInfoByOrderCode(order.orderCode);
  }

  private computeOrderPayable(items: any[] = []): number {
    return Math.max(
      0,
      Math.round(
        items.reduce((sum, it) => {
          if (it.isPromotion) return sum;
          const gross = Number(it.quantity || 0) * Number(it.unitPrice || 0);
          const disc = Number(it.discountAmount || 0);
          return sum + Math.max(0, gross - disc);
        }, 0),
      ),
    );
  }

  async getPaymentInfoByOrderCode(orderCode: string) {
    const order = await this.prisma.salesOrder.findUnique({
      where: { orderCode: orderCode.trim() },
      include: {
        distributor: {
          select: {
            id: true,
            code: true,
            name: true,
            phone: true,
            bankCode: true,
            bankName: true,
            bankAccountNo: true,
            bankAccountName: true,
          },
        },
        customer: {
          select: {
            id: true,
            fullName: true,
            storeName: true,
            phone: true,
            accountType: true,
          },
        },
        items: {
          include: {
            product: {
              select: { id: true, sku: true, name: true, unit: true, imageUrl: true },
            },
          },
        },
        invoice: true,
        paymentTransactions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng với mã này');
    }

    const latestTxn = order.paymentTransactions[0] || null;
    const payableAmount = this.computeOrderPayable(order.items);
    const isExpired =
      latestTxn &&
      latestTxn.status === PaymentTransactionStatus.PENDING &&
      latestTxn.expiredAt &&
      new Date(latestTxn.expiredAt).getTime() < Date.now();

    return {
      order: {
        id: order.id.toString(),
        orderCode: order.orderCode,
        status: order.status,
        paymentMethod: order.paymentMethod || PaymentMethod.CASH,
        paymentStatus: order.paymentStatus,
        shippingAddress: order.shippingAddress,
        shippingLatitude: order.shippingLatitude ? Number(order.shippingLatitude) : null,
        shippingLongitude: order.shippingLongitude ? Number(order.shippingLongitude) : null,
        createdAt: order.createdAt,
        payableAmount,
        distributor: order.distributor,
        customer: order.customer,
        invoiceCode: order.invoice?.invoiceCode || null,
        items: order.items.map((it) => ({
          id: it.id.toString(),
          productId: it.productId.toString(),
          sku: it.product?.sku || '',
          productName: it.product?.name || '',
          unit: it.product?.unit || 'THÙNG',
          imageUrl: it.product?.imageUrl || null,
          quantity: Number(it.quantity),
          unitPrice: Number(it.unitPrice),
          discountAmount: Number(it.discountAmount || 0),
          isPromotion: Boolean(it.isPromotion),
        })),
      },
      transaction: latestTxn
        ? {
            id: latestTxn.id.toString(),
            transactionCode: latestTxn.transactionCode,
            provider: latestTxn.provider,
            paymentMethod: latestTxn.paymentMethod,
            amount: Number(latestTxn.amount),
            status: isExpired ? PaymentTransactionStatus.EXPIRED : latestTxn.status,
            bankCode: latestTxn.bankCode,
            bankName: latestTxn.bankName,
            bankAccountNo: latestTxn.bankAccountNo,
            bankAccountName: latestTxn.bankAccountName,
            transferContent: latestTxn.transferContent,
            qrImageUrl: latestTxn.qrImageUrl,
            checkoutUrl: latestTxn.checkoutUrl,
            providerTxnId: latestTxn.providerTxnId,
            expiredAt: latestTxn.expiredAt,
            paidAt: latestTxn.paidAt,
          }
        : null,
      sandboxEnabled: this.isSandboxEnabled(),
    };
  }

  private normalizeAccountNo(raw?: string | null): string {
    return String(raw || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  }

  async confirmPaymentSuccess(params: {
    orderCode?: string;
    transferContentText?: string;
    providerTxnId?: string;
    paidAmount?: number;
    receivedAccountNumbers?: string[];
    rawCallback?: any;
    confirmedByUserId?: bigint | null;
    source: 'SEPAY_WEBHOOK' | 'PAYOS_WEBHOOK' | 'SANDBOX' | 'ADMIN_MANUAL';
    note?: string;
  }) {
    if (params.providerTxnId) {
      const duplicate = await this.prisma.paymentTransaction.findUnique({
        where: { providerTxnId: params.providerTxnId },
        include: { salesOrder: true },
      });
      if (duplicate && duplicate.status === PaymentTransactionStatus.PAID) {
        return {
          alreadyProcessed: true,
          orderCode: duplicate.salesOrder.orderCode,
          transactionCode: duplicate.transactionCode,
        };
      }
    }

    let targetOrder: any = null;
    if (params.orderCode) {
      targetOrder = await this.prisma.salesOrder.findUnique({
        where: { orderCode: params.orderCode.trim() },
        include: {
          items: true,
          invoice: true,
          customer: true,
          paymentTransactions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });
    } else if (params.transferContentText) {
      const normalized = params.transferContentText.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const pendingTxns = await this.prisma.paymentTransaction.findMany({
        where: {
          status: PaymentTransactionStatus.PENDING,
          paymentMethod: PaymentMethod.VIETQR,
        },
        include: {
          salesOrder: {
            include: {
              items: true,
              invoice: true,
              customer: true,
              paymentTransactions: {
                orderBy: { createdAt: 'desc' },
                take: 1,
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      const matched = pendingTxns.find((t) => {
        const expectedContent = (t.transferContent || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const orderCompact = t.salesOrder.orderCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
        return (
          (expectedContent && normalized.includes(expectedContent)) ||
          (orderCompact && normalized.includes(orderCompact))
        );
      });
      targetOrder = matched?.salesOrder || null;
    }

    if (!targetOrder) {
      throw new NotFoundException('Không tìm thấy đơn hàng tương ứng với giao dịch thanh toán');
    }

    const latestTxn = targetOrder.paymentTransactions?.[0];
    if (
      targetOrder.paymentStatus === OrderPaymentStatus.PAID &&
      latestTxn?.status === PaymentTransactionStatus.PAID
    ) {
      return {
        alreadyProcessed: true,
        orderCode: targetOrder.orderCode,
        transactionCode: latestTxn.transactionCode,
      };
    }

    const expectedAccountNo = this.normalizeAccountNo(latestTxn?.bankAccountNo);
    const normalizedReceivedAccounts = (params.receivedAccountNumbers || [])
      .map((acc) => this.normalizeAccountNo(acc))
      .filter(Boolean);

    if (
      (params.source === 'SEPAY_WEBHOOK' || params.source === 'PAYOS_WEBHOOK') &&
      expectedAccountNo &&
      normalizedReceivedAccounts.length > 0 &&
      !normalizedReceivedAccounts.includes(expectedAccountNo)
    ) {
      void this.alertService?.sendAlert({
        severity: 'WARNING',
        category: 'PAYMENT_WEBHOOK',
        title: `Sai tài khoản thụ hưởng cho đơn ${targetOrder.orderCode}`,
        message: `Webhook ${params.source} báo tiền vào tài khoản [${normalizedReceivedAccounts.join(', ')}] nhưng đơn ${targetOrder.orderCode} yêu cầu chuyển vào tài khoản NPP [${latestTxn.bankAccountNo}]. Giao dịch đã bị chặn tự động để chống chốt nhầm giữa các NPP.`,
        dedupeKey: `webhook:account-mismatch:${targetOrder.orderCode}`,
        metadata: {
          source: params.source,
          orderCode: targetOrder.orderCode,
          distributorId:
            targetOrder.distributorId?.toString?.() ?? String(targetOrder.distributorId),
          expectedAccountNo: latestTxn.bankAccountNo,
          receivedAccountNumbers: normalizedReceivedAccounts,
          paidAmount: params.paidAmount,
        },
      });
      throw new BadRequestException(
        `Tài khoản thụ hưởng (${normalizedReceivedAccounts.join(' / ')}) không khớp với tài khoản nhận tiền của Nhà Phân Phối cho đơn ${targetOrder.orderCode} (${latestTxn.bankAccountNo})`,
      );
    }

    const expectedAmount = latestTxn
      ? Number(latestTxn.amount)
      : this.computeOrderPayable(targetOrder.items);
    const actualPaid =
      params.paidAmount !== undefined && params.paidAmount !== null
        ? Number(params.paidAmount)
        : expectedAmount;

    if (actualPaid < expectedAmount) {
      throw new BadRequestException(
        `Số tiền chuyển khoản (${actualPaid.toLocaleString('vi-VN')} đ) nhỏ hơn số tiền cần thanh toán (${expectedAmount.toLocaleString('vi-VN')} đ)`,
      );
    }

    const now = new Date();
    const providerTxnId =
      params.providerTxnId ||
      `${params.source}-${targetOrder.orderCode}-${Date.now()}`;

    const result = await this.prisma.$transaction(async (tx) => {
      let updatedTxn;
      if (latestTxn) {
        updatedTxn = await tx.paymentTransaction.update({
          where: { id: latestTxn.id },
          data: {
            status: PaymentTransactionStatus.PAID,
            providerTxnId,
            rawCallbackJson: params.rawCallback
              ? JSON.stringify(params.rawCallback).slice(0, 4000)
              : null,
            paidAt: now,
          },
        });
      } else {
        updatedTxn = await tx.paymentTransaction.create({
          data: {
            transactionCode: `VQR-${targetOrder.orderCode}-${Math.floor(100 + Math.random() * 900)}`,
            salesOrderId: targetOrder.id,
            distributorId: targetOrder.distributorId,
            provider: params.source,
            paymentMethod: PaymentMethod.VIETQR,
            amount: actualPaid,
            status: PaymentTransactionStatus.PAID,
            providerTxnId,
            rawCallbackJson: params.rawCallback
              ? JSON.stringify(params.rawCallback).slice(0, 4000)
              : null,
            paidAt: now,
          },
        });
      }

      // Tính toán tổng giá trị để đồng bộ Invoice + Payment (để DeliveryTrip thấy codAmount = 0 và CashFlow ghi nhận thu)
      const grossSubtotal = (targetOrder.items || []).reduce((sum: number, it: any) => {
        if (it.isPromotion) return sum;
        return sum + Number(it.quantity || 0) * Number(it.unitPrice || 0);
      }, 0);
      const totalDiscount = (targetOrder.items || []).reduce((sum: number, it: any) => {
        if (it.isPromotion) return sum;
        return sum + Number(it.discountAmount || 0);
      }, 0);
      const netTotal = Math.max(0, Math.round(grossSubtotal - totalDiscount));

      let invoice = targetOrder.invoice;
      if (!invoice) {
        const invCode = `INV-${targetOrder.orderCode.replace(/[^A-Z0-9]/gi, '').slice(-14)}-${Math.floor(10 + Math.random() * 89)}`;
        invoice = await tx.invoice.create({
          data: {
            invoiceCode: invCode,
            salesOrderId: targetOrder.id,
            distributorId: targetOrder.distributorId,
            invoiceDate: now,
            dueDate: now,
            subtotal: grossSubtotal,
            vatRate: 0,
            vatAmount: 0,
            invoiceDiscountAmount: totalDiscount,
            totalAmount: netTotal,
            paidAmount: Math.min(netTotal, actualPaid),
            status: actualPaid >= netTotal ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID,
          },
        });
      } else {
        const nextPaid = Number(invoice.paidAmount || 0) + actualPaid;
        invoice = await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            paidAmount: Math.min(Number(invoice.totalAmount), nextPaid),
            status:
              nextPaid >= Number(invoice.totalAmount)
                ? InvoiceStatus.PAID
                : InvoiceStatus.PARTIALLY_PAID,
          },
        });
      }

      await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          amount: actualPaid,
          paymentMethod: PaymentMethod.VIETQR,
          paymentDate: now,
          note:
            params.note ||
            `Thanh toán VietQR (${params.source}) — Mã GD: ${providerTxnId}`,
        },
      });

      await tx.salesOrder.update({
        where: { id: targetOrder.id },
        data: {
          paymentMethod: PaymentMethod.VIETQR,
          paymentStatus: OrderPaymentStatus.PAID,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          salesOrderId: targetOrder.id,
          fromStatus: targetOrder.status,
          toStatus: targetOrder.status,
          changedById: params.confirmedByUserId ?? null,
          notes: `Đã xác nhận thanh toán VietQR ${actualPaid.toLocaleString('vi-VN')} đ (${params.source}). Mã GD: ${providerTxnId}`,
        },
      });

      return { updatedTxn, invoice };
    });

    const eventPayload = {
      orderCode: targetOrder.orderCode,
      orderId: targetOrder.id.toString(),
      transactionCode: result.updatedTxn.transactionCode,
      amount: actualPaid,
      paidAt: now.toISOString(),
      source: params.source,
      invoiceCode: result.invoice.invoiceCode,
      paymentStatus: OrderPaymentStatus.PAID,
    };

    this.eventsGateway.emitOrderPaymentConfirmed(targetOrder.orderCode, eventPayload);

    try {
      await this.notificationService.notifyRoleUsers(
        targetOrder.distributorId,
        ['ADMIN', 'ACCOUNTANT'],
        {
          type: 'SHOP_ORDER_PAID' as any,
          title: `Đơn ${targetOrder.orderCode} đã thanh toán VietQR`,
          body: `Khách hàng ${targetOrder.customer?.storeName || targetOrder.customer?.fullName || ''} đã chuyển khoản ${actualPaid.toLocaleString('vi-VN')} đ (COD = 0 đ).`,
          referenceId: targetOrder.id,
          refType: 'SALES_ORDER',
          navigateTo: `/sales/sales-orders/${targetOrder.id.toString()}`,
        },
      );
    } catch {
      // Không để lỗi thông báo làm hỏng webhook thanh toán
    }

    return {
      alreadyProcessed: false,
      ...eventPayload,
    };
  }

  async handleSePayWebhook(authHeader: string | undefined, body: any) {
    const valid = this.vietQrAdapter.verifySePaySignature(authHeader);
    if (!valid) {
      void this.alertService?.sendAlert({
        severity: 'WARNING',
        category: 'PAYMENT_WEBHOOK',
        title: 'Webhook SePay bị từ chối do sai API Key / chữ ký',
        message:
          'Máy chủ nhận được yêu cầu Webhook SePay nhưng xác thực SEPAY_WEBHOOK_TOKEN thất bại. Cần kiểm tra cấu hình hoặc nguy cơ giả mạo giao dịch.',
        dedupeKey: 'webhook:invalid-signature:SEPAY',
        metadata: {
          provider: 'SEPAY',
          transferType: body?.transferType,
          transferAmount: body?.transferAmount ?? body?.amount,
        },
      });
      throw new UnauthorizedException('Chữ ký / API Key webhook SePay không hợp lệ');
    }
    if (body?.transferType && String(body.transferType).toLowerCase() !== 'in') {
      return { success: true, ignored: true, reason: 'Không phải giao dịch tiền vào' };
    }

    const content = String(body?.content || body?.description || '');
    const amount = Number(body?.transferAmount || body?.amount || 0);
    const receivedAccountNumbers = [body?.accountNumber, body?.subAccount]
      .map((v) => (v !== undefined && v !== null ? String(v).trim() : ''))
      .filter(Boolean);
    const providerTxnId = body?.id
      ? `SEPAY-${body.id}`
      : body?.referenceCode
        ? `SEPAY-${body.referenceCode}`
        : undefined;

    const result = await this.confirmPaymentSuccess({
      transferContentText: content,
      providerTxnId,
      paidAmount: amount,
      receivedAccountNumbers,
      rawCallback: body,
      source: 'SEPAY_WEBHOOK',
    });

    return { success: true, ...result };
  }

  async handlePayOsWebhook(body: any) {
    const valid = this.vietQrAdapter.verifyPayOsSignature(body);
    if (!valid) {
      void this.alertService?.sendAlert({
        severity: 'WARNING',
        category: 'PAYMENT_WEBHOOK',
        title: 'Webhook PayOS bị từ chối do sai chữ ký HMAC-SHA256',
        message:
          'Máy chủ nhận được yêu cầu Webhook PayOS nhưng xác thực chữ ký PAYOS_CHECKSUM_KEY thất bại. Cần kiểm tra cấu hình hoặc nguy cơ giả mạo giao dịch.',
        dedupeKey: 'webhook:invalid-signature:PAYOS',
        metadata: {
          provider: 'PAYOS',
          code: body?.code,
          amount: body?.data?.amount,
        },
      });
      throw new UnauthorizedException('Chữ ký HMAC-SHA256 webhook PayOS không hợp lệ');
    }
    const data = body?.data || {};
    const content = String(data.description || data.code || '');
    const amount = Number(data.amount || 0);
    const receivedAccountNumbers = [data?.accountNumber, data?.virtualAccountNumber]
      .map((v) => (v !== undefined && v !== null ? String(v).trim() : ''))
      .filter(Boolean);
    const providerTxnId = data.reference
      ? `PAYOS-${data.reference}`
      : data.paymentLinkId
        ? `PAYOS-${data.paymentLinkId}`
        : undefined;

    const result = await this.confirmPaymentSuccess({
      transferContentText: content,
      providerTxnId,
      paidAmount: amount,
      receivedAccountNumbers,
      rawCallback: body,
      source: 'PAYOS_WEBHOOK',
    });

    return { success: true, ...result };
  }

  async simulateSandboxPayment(orderCode: string) {
    if (!this.isSandboxEnabled()) {
      throw new ForbiddenException('Chế độ thanh toán Sandbox đang tắt trên máy chủ');
    }
    return this.confirmPaymentSuccess({
      orderCode,
      source: 'SANDBOX',
      note: 'Xác nhận giả lập Webhook VietQR (Chế độ Sandbox)',
    });
  }

  async confirmManualTransferByAdmin(orderCode: string, userId: bigint, note?: string) {
    return this.confirmPaymentSuccess({
      orderCode,
      confirmedByUserId: userId,
      source: 'ADMIN_MANUAL',
      note: note?.trim() || 'Kế toán / Admin xác nhận đã nhận chuyển khoản VietQR',
    });
  }
}
