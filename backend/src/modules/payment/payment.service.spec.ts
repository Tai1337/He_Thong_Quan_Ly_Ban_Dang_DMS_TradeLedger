import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import {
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
import { PaymentService } from './payment.service';

describe('PaymentService (Multi-NPP Webhook Account Verification)', () => {
  let service: PaymentService;
  let prisma: any;
  let vietQrAdapter: {
    verifySePaySignature: jest.Mock;
    verifyPayOsSignature: jest.Mock;
    initiate: jest.Mock;
  };
  let eventsGateway: { emitOrderPaymentConfirmed: jest.Mock };
  let notificationService: { notifyRoleUsers: jest.Mock };
  let alertService: { sendAlert: jest.Mock };

  const buildPendingOrderTxn = (overrides: Partial<any> = {}) => {
    const txn = {
      id: 100n,
      transactionCode: 'VQR-R2026122600001-123',
      salesOrderId: 10n,
      distributorId: 1n,
      provider: 'VIETQR_SEPAY',
      paymentMethod: PaymentMethod.VIETQR,
      amount: 150000,
      status: PaymentTransactionStatus.PENDING,
      bankCode: 'MB',
      bankName: 'MB Bank',
      bankAccountNo: '0901111111',
      bankAccountName: 'NPP A',
      transferContent: 'TL R2026122600001',
      ...overrides,
    };

    const order = {
      id: 10n,
      orderCode: 'R-20261226-00001',
      distributorId: 1n,
      status: 'PENDING',
      paymentMethod: PaymentMethod.VIETQR,
      paymentStatus: OrderPaymentStatus.PENDING_PAYMENT,
      items: [{ id: 1n, quantity: 1, unitPrice: 150000, discountAmount: 0, isPromotion: false }],
      invoice: null,
      customer: { id: 5n, fullName: 'Cửa hàng A', storeName: 'Tạp hóa A' },
      paymentTransactions: [txn],
    };

    return { ...txn, salesOrder: order };
  };

  beforeEach(async () => {
    const txMock = {
      paymentTransaction: {
        update: jest.fn().mockResolvedValue({
          id: 100n,
          transactionCode: 'VQR-R2026122600001-123',
          status: PaymentTransactionStatus.PAID,
        }),
        create: jest.fn(),
      },
      invoice: {
        create: jest.fn().mockResolvedValue({
          id: 50n,
          invoiceCode: 'INV-R2026122600001-12',
          totalAmount: 150000,
          paidAmount: 150000,
        }),
        update: jest.fn(),
      },
      payment: { create: jest.fn().mockResolvedValue({ id: 70n }) },
      salesOrder: { update: jest.fn().mockResolvedValue({ id: 10n }) },
      orderStatusHistory: { create: jest.fn().mockResolvedValue({ id: 80n }) },
    };

    prisma = {
      paymentTransaction: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([buildPendingOrderTxn()]),
      },
      salesOrder: {
        findUnique: jest.fn(),
      },
      $transaction: jest.fn((cb: any) => cb(txMock)),
    };

    vietQrAdapter = {
      verifySePaySignature: jest.fn().mockReturnValue(true),
      verifyPayOsSignature: jest.fn().mockReturnValue(true),
      initiate: jest.fn(),
    };
    eventsGateway = { emitOrderPaymentConfirmed: jest.fn() };
    notificationService = { notifyRoleUsers: jest.fn().mockResolvedValue(undefined) };
    alertService = { sendAlert: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        { provide: EventsGateway, useValue: eventsGateway },
        { provide: NotificationService, useValue: notificationService },
        { provide: CodPaymentAdapter, useValue: { initiate: jest.fn() } },
        { provide: VietQrPaymentAdapter, useValue: vietQrAdapter },
        { provide: AlertService, useValue: alertService },
      ],
    }).compile();

    service = module.get<PaymentService>(PaymentService);
  });

  it('confirms SePay webhook when accountNumber matches NPP bankAccountNo', async () => {
    const res = await service.handleSePayWebhook('Apikey valid-token', {
      id: 9001,
      transferType: 'in',
      transferAmount: 150000,
      accountNumber: '0901-111-111',
      content: 'MBVCB TL R2026122600001',
    });

    expect(res).toMatchObject({
      success: true,
      alreadyProcessed: false,
    });
    expect(eventsGateway.emitOrderPaymentConfirmed).toHaveBeenCalledTimes(1);
    expect(notificationService.notifyRoleUsers).toHaveBeenCalledWith(
      1n,
      ['ADMIN', 'ACCOUNTANT'],
      expect.objectContaining({ refType: 'SALES_ORDER' }),
    );
  });

  it('confirms SePay webhook when virtual subAccount matches NPP bankAccountNo', async () => {
    prisma.paymentTransaction.findMany.mockResolvedValue([
      buildPendingOrderTxn({ bankAccountNo: 'VQR999888' }),
    ]);

    const res = await service.handleSePayWebhook('Apikey valid-token', {
      id: 9002,
      transferType: 'in',
      transferAmount: 150000,
      accountNumber: '0901111111',
      subAccount: 'VQR999888',
      content: 'TL R2026122600001',
    });

    expect(res.success).toBe(true);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects SePay webhook and sends alert when transferred to a different NPP bank account', async () => {
    await expect(
      service.handleSePayWebhook('Apikey valid-token', {
        id: 9003,
        transferType: 'in',
        transferAmount: 150000,
        accountNumber: '0902222222', // TK của NPP khác
        content: 'TL R2026122600001',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(eventsGateway.emitOrderPaymentConfirmed).not.toHaveBeenCalled();
    expect(alertService.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        category: 'PAYMENT_WEBHOOK',
        dedupeKey: 'webhook:account-mismatch:R-20261226-00001',
      }),
    );
  });

  it('rejects PayOS webhook when received accountNumber does not match NPP bankAccountNo', async () => {
    await expect(
      service.handlePayOsWebhook({
        code: '00',
        data: {
          amount: 150000,
          description: 'TL R2026122600001',
          accountNumber: '0903333333',
          reference: 'PAYOS-REF-1',
        },
        signature: 'valid',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(alertService.sendAlert).toHaveBeenCalledTimes(1);
  });

  it('rejects SePay webhook with invalid API key', async () => {
    vietQrAdapter.verifySePaySignature.mockReturnValue(false);
    await expect(
      service.handleSePayWebhook('Apikey wrong', {
        transferType: 'in',
        transferAmount: 150000,
        content: 'TL R2026122600001',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('ignores outgoing SePay transfers', async () => {
    const res = await service.handleSePayWebhook('Apikey valid-token', {
      transferType: 'out',
      transferAmount: 150000,
      content: 'TL R2026122600001',
    });

    expect(res).toEqual({
      success: true,
      ignored: true,
      reason: 'Không phải giao dịch tiền vào',
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
