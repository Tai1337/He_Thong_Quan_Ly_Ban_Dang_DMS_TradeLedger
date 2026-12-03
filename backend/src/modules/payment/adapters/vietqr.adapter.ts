import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentMethod } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'crypto';
import {
  InitiatePaymentInput,
  PaymentGatewayStrategy,
  PaymentInitResult,
} from '../payment-gateway.interface';

const BANK_NAME_MAP: Record<string, string> = {
  MB: 'MB Bank (TMCP Quân Đội)',
  VCB: 'Vietcombank',
  TCB: 'Techcombank',
  ACB: 'ACB (Á Châu)',
  BIDV: 'BIDV',
  ICB: 'VietinBank',
  VPB: 'VPBank',
  TPB: 'TPBank',
  STB: 'Sacombank',
  VIB: 'VIB',
  OCB: 'OCB',
  MSB: 'MSB',
};

@Injectable()
export class VietQrPaymentAdapter implements PaymentGatewayStrategy {
  readonly key = 'VIETQR' as const;
  private readonly logger = new Logger(VietQrPaymentAdapter.name);

  constructor(private readonly configService: ConfigService) {}

  private resolveBankInfo(distributorBank?: InitiatePaymentInput['distributorBank']) {
    const bankCode = (
      distributorBank?.bankCode ||
      this.configService.get<string>('VIETQR_BANK_CODE') ||
      'MB'
    )
      .trim()
      .toUpperCase();
    const bankName =
      distributorBank?.bankName?.trim() ||
      this.configService.get<string>('VIETQR_BANK_NAME')?.trim() ||
      BANK_NAME_MAP[bankCode] ||
      bankCode;
    const bankAccountNo = (
      distributorBank?.bankAccountNo ||
      this.configService.get<string>('VIETQR_ACCOUNT_NO') ||
      '090123456789'
    ).trim();
    const bankAccountName = (
      distributorBank?.bankAccountName ||
      this.configService.get<string>('VIETQR_ACCOUNT_NAME') ||
      'CONG TY PHAN PHOI DMS TRADELEDGER'
    )
      .trim()
      .toUpperCase();

    return { bankCode, bankName, bankAccountNo, bankAccountName };
  }

  private buildVietQrImageUrl(
    bankCode: string,
    accountNo: string,
    amount: number,
    transferContent: string,
    accountName: string,
  ): string {
    const params = new URLSearchParams({
      amount: String(Math.max(0, Math.round(amount))),
      addInfo: transferContent,
      accountName,
    });
    return `https://img.vietqr.io/image/${encodeURIComponent(bankCode)}-${encodeURIComponent(accountNo)}-compact2.png?${params.toString()}`;
  }

  private async tryCreatePayOsCheckout(
    orderCodeNumeric: number,
    amount: number,
    description: string,
    returnUrl: string,
    cancelUrl: string,
  ): Promise<{ checkoutUrl?: string; qrCode?: string } | null> {
    const clientId = this.configService.get<string>('PAYOS_CLIENT_ID')?.trim();
    const apiKey = this.configService.get<string>('PAYOS_API_KEY')?.trim();
    const checksumKey = this.configService.get<string>('PAYOS_CHECKSUM_KEY')?.trim();

    if (!clientId || !apiKey || !checksumKey) {
      return null;
    }

    try {
      const signData = `amount=${amount}&cancelUrl=${cancelUrl}&description=${description}&orderCode=${orderCodeNumeric}&returnUrl=${returnUrl}`;
      const signature = createHmac('sha256', checksumKey).update(signData).digest('hex');

      const response = await fetch('https://api-merchant.payos.vn/v2/payment-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': clientId,
          'x-api-key': apiKey,
        },
        body: JSON.stringify({
          orderCode: orderCodeNumeric,
          amount,
          description: description.slice(0, 25),
          returnUrl,
          cancelUrl,
          signature,
        }),
      });

      const data: any = await response.json().catch(() => null);
      if (response.ok && data?.code === '00' && data?.data) {
        return {
          checkoutUrl: data.data.checkoutUrl || undefined,
          qrCode: data.data.qrCode || undefined,
        };
      }
      this.logger.warn(`PayOS fallback to VietQR QuickLink: ${data?.desc || response.status}`);
      return null;
    } catch (err: any) {
      this.logger.warn(`PayOS request error, fallback to VietQR QuickLink: ${err?.message}`);
      return null;
    }
  }

  async initiate(input: InitiatePaymentInput): Promise<PaymentInitResult> {
    const roundedAmount = Math.max(0, Math.round(input.amount));
    const compactCode = input.orderCode.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const transferContent = `TL ${compactCode}`;
    const suffix = Math.floor(100 + Math.random() * 900);
    const transactionCode = `VQR-${compactCode}-${suffix}`;

    const bank = this.resolveBankInfo(input.distributorBank);
    const qrImageUrl = this.buildVietQrImageUrl(
      bank.bankCode,
      bank.bankAccountNo,
      roundedAmount,
      transferContent,
      bank.bankAccountName,
    );

    const expireMinutes = Number(this.configService.get<string>('VIETQR_EXPIRE_MINUTES') || 30);
    const expiredAt = new Date(Date.now() + expireMinutes * 60 * 1000);

    const frontendBase =
      this.configService.get<string>('FRONTEND_URL')?.trim() || 'http://localhost:5173';
    const numericOrderCode = Number(String(Date.now()).slice(-9));
    const payOsResult = await this.tryCreatePayOsCheckout(
      numericOrderCode,
      roundedAmount,
      transferContent,
      `${frontendBase}/shop/payment/${encodeURIComponent(input.orderCode)}?status=paid`,
      `${frontendBase}/shop/payment/${encodeURIComponent(input.orderCode)}?status=cancelled`,
    );

    const sePayToken = this.configService.get<string>('SEPAY_WEBHOOK_TOKEN')?.trim();
    const provider = payOsResult
      ? 'VIETQR_PAYOS'
      : sePayToken
        ? 'VIETQR_SEPAY'
        : 'VIETQR_DIRECT';

    return {
      transactionCode,
      provider,
      paymentMethod: PaymentMethod.VIETQR,
      amount: roundedAmount,
      bankCode: bank.bankCode,
      bankName: bank.bankName,
      bankAccountNo: bank.bankAccountNo,
      bankAccountName: bank.bankAccountName,
      transferContent,
      qrImageUrl,
      checkoutUrl: payOsResult?.checkoutUrl || null,
      expiredAt,
    };
  }

  verifySePaySignature(authHeader?: string): boolean {
    const expectedToken = this.configService.get<string>('SEPAY_WEBHOOK_TOKEN')?.trim();
    if (!expectedToken) {
      return false;
    }
    if (!authHeader) return false;
    const provided = authHeader
      .replace(/^Apikey\s+/i, '')
      .replace(/^Bearer\s+/i, '')
      .trim();

    const a = Buffer.from(provided);
    const b = Buffer.from(expectedToken);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  verifyPayOsSignature(payload: any): boolean {
    const checksumKey = this.configService.get<string>('PAYOS_CHECKSUM_KEY')?.trim();
    if (!checksumKey || !payload?.data || !payload?.signature) {
      return false;
    }
    const dataObj = payload.data;
    const sortedKeys = Object.keys(dataObj).sort();
    const queryStr = sortedKeys
      .map((k) => {
        const val = dataObj[k];
        if (val === null || val === undefined || val === 'null' || val === 'undefined') {
          return `${k}=`;
        }
        return `${k}=${typeof val === 'object' ? JSON.stringify(val) : String(val)}`;
      })
      .join('&');

    const expected = createHmac('sha256', checksumKey).update(queryStr).digest('hex');
    const a = Buffer.from(String(payload.signature));
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }
}
