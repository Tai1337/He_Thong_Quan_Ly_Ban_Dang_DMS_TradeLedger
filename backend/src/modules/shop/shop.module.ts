import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { NotificationModule } from '../notification/notification.module';
import { PromotionModule } from '../promotion/promotion.module';
import { PaymentModule } from '../payment/payment.module';
import { MediaModule } from '../media/media.module';
import { CustomerJwtGuard } from './guards/customer-jwt.guard';
import { ShopAuthService } from './shop-auth.service';
import { ShopCatalogService } from './shop-catalog.service';
import { ShopOrderService } from './shop-order.service';
import { ShopAdminService } from './shop-admin.service';
import { ShopController } from './shop.controller';
import { ShopAdminController } from './shop-admin.controller';

@Module({
  imports: [
    JwtModule.register({}),
    NotificationModule,
    PromotionModule,
    PaymentModule,
    MediaModule,
  ],
  controllers: [ShopController, ShopAdminController],
  providers: [
    CustomerJwtGuard,
    ShopAuthService,
    ShopCatalogService,
    ShopOrderService,
    ShopAdminService,
  ],
  exports: [ShopAuthService, ShopCatalogService, ShopOrderService],
})
export class ShopModule {}
