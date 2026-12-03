import { Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaymentService } from './payment.service';

@Controller('payments')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Public()
  @Get('orders/:orderCode')
  async getOrderPayment(@Param('orderCode') orderCode: string) {
    const data = await this.paymentService.getPaymentInfoByOrderCode(orderCode);
    return {
      success: true,
      data,
    };
  }

  @Public()
  @Post('orders/:orderCode/regenerate-vietqr')
  async regenerateVietQr(@Param('orderCode') orderCode: string) {
    const data = await this.paymentService.regenerateVietQrForOrder(orderCode);
    return {
      success: true,
      data,
    };
  }

  @Public()
  @Post('webhooks/sepay')
  async sePayWebhook(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: any,
  ) {
    return this.paymentService.handleSePayWebhook(authHeader, body);
  }

  @Public()
  @Post('webhooks/payos')
  async payOsWebhook(@Body() body: any) {
    return this.paymentService.handlePayOsWebhook(body);
  }

  @Public()
  @Post('sandbox/confirm/:orderCode')
  async sandboxConfirm(@Param('orderCode') orderCode: string) {
    const data = await this.paymentService.simulateSandboxPayment(orderCode);
    return {
      success: true,
      message: 'Đã giả lập webhook thanh toán VietQR thành công',
      data,
    };
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Post('admin/confirm/:orderCode')
  async adminConfirmManual(
    @Param('orderCode') orderCode: string,
    @Body() body: { note?: string },
    @CurrentUser() user: any,
  ) {
    const data = await this.paymentService.confirmManualTransferByAdmin(
      orderCode,
      BigInt(user.id),
      body?.note,
    );
    return {
      success: true,
      message: 'Đã xác nhận thanh toán chuyển khoản VietQR',
      data,
    };
  }
}
