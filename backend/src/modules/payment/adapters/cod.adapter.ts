import { Injectable } from '@nestjs/common';
import { PaymentMethod } from '@prisma/client';
import {
  InitiatePaymentInput,
  PaymentGatewayStrategy,
  PaymentInitResult,
} from '../payment-gateway.interface';

@Injectable()
export class CodPaymentAdapter implements PaymentGatewayStrategy {
  readonly key = 'COD' as const;

  async initiate(input: InitiatePaymentInput): Promise<PaymentInitResult> {
    const cleanCode = input.orderCode.replace(/[^A-Z0-9]/gi, '').slice(-14);
    const suffix = Math.floor(100 + Math.random() * 900);
    return {
      transactionCode: `COD-${cleanCode}-${suffix}`,
      provider: 'COD',
      paymentMethod: PaymentMethod.CASH,
      amount: Math.max(0, Math.round(input.amount)),
      transferContent: null,
      qrImageUrl: null,
      checkoutUrl: null,
      expiredAt: null,
    };
  }
}
