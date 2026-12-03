import { Module } from '@nestjs/common';
import { NotificationModule } from '../notification/notification.module';
import { CodPaymentAdapter } from './adapters/cod.adapter';
import { VietQrPaymentAdapter } from './adapters/vietqr.adapter';
import { PaymentService } from './payment.service';
import { PaymentController } from './payment.controller';

@Module({
  imports: [NotificationModule],
  controllers: [PaymentController],
  providers: [CodPaymentAdapter, VietQrPaymentAdapter, PaymentService],
  exports: [PaymentService],
})
export class PaymentModule {}
