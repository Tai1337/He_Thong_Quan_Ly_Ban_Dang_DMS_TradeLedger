import { Module } from '@nestjs/common';
import { PromotionController } from './promotion.controller';
import { PromotionService } from './promotion.service';
import { PromotionClaimService } from './promotion-claim.service';

@Module({
  controllers: [PromotionController],
  providers: [PromotionService, PromotionClaimService],
  exports: [PromotionService, PromotionClaimService],
})
export class PromotionModule {}
