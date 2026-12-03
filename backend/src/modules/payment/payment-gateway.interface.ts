import { PaymentMethod } from '@prisma/client';

export interface InitiatePaymentInput {
  orderId: bigint;
  orderCode: string;
  distributorId: bigint;
  amount: number;
  distributorBank?: {
    bankCode?: string | null;
    bankName?: string | null;
    bankAccountNo?: string | null;
    bankAccountName?: string | null;
  };
  customerName?: string;
  customerPhone?: string;
}

export interface PaymentInitResult {
  transactionCode: string;
  provider: string;
  paymentMethod: PaymentMethod;
  amount: number;
  bankCode?: string | null;
  bankName?: string | null;
  bankAccountNo?: string | null;
  bankAccountName?: string | null;
  transferContent?: string | null;
  qrImageUrl?: string | null;
  checkoutUrl?: string | null;
  expiredAt?: Date | null;
}

export interface PaymentGatewayStrategy {
  readonly key: 'COD' | 'VIETQR';
  initiate(input: InitiatePaymentInput): Promise<PaymentInitResult>;
}
