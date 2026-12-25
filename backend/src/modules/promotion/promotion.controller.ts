import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
} from '@nestjs/common';
import { PromotionService } from './promotion.service';
import { PromotionClaimService } from './promotion-claim.service';
import { RequireAuth } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('promotions')
export class PromotionController {
  constructor(
    private readonly promotionService: PromotionService,
    private readonly promotionClaimService: PromotionClaimService,
  ) {}

  @Get()
  async getPromotions(@Query() query: any) {
    const { distributorId = 'ALL', ...filters } = query;
    return this.promotionService.getPromotions(distributorId, filters);
  }

  // --- THU HỒI KHUYẾN MÃI (ĐẶT TRƯỚC :id ĐỂ TRÁNH TRÙNG ROUTE) ---

  @Get('claims/preview')
  async previewMonthlyClaim(
    @Query('distributorId') distributorId: any = 1,
    @Query('claimMonth') claimMonth?: string,
  ) {
    return this.promotionClaimService.previewMonthlyClaim(distributorId, claimMonth);
  }

  @Get('claims/available-balance')
  async getAvailableBalance(@Query('distributorId') distributorId: any = 1) {
    return this.promotionClaimService.getAvailableRecoveryBalance(distributorId);
  }

  @Get('claims')
  async getClaims(@Query() query: any) {
    return this.promotionClaimService.getClaims(query);
  }

  @Post('claims')
  @RequireAuth()
  @Roles('ADMIN', 'ACCOUNTANT')
  async createClaim(
    @Body() body: any,
    @Query('distributorId') qDistId?: any,
    @CurrentUser() user?: any,
  ) {
    const distributorId = body.distributorId || qDistId || user?.distributorId || 1;
    return this.promotionClaimService.createClaim(distributorId, body, user || body.user);
  }

  @Patch('claims/:id/approve')
  @RequireAuth()
  @Roles('ADMIN')
  async approveClaim(@Param('id') id: string, @Body() body: any, @CurrentUser() user: any) {
    return this.promotionClaimService.approveClaim(id, user || body?.user);
  }

  @Patch('claims/:id/reject')
  @RequireAuth()
  @Roles('ADMIN')
  async rejectClaim(@Param('id') id: string, @Body() body: any, @CurrentUser() user: any) {
    return this.promotionClaimService.rejectClaim(id, body?.reason, user || body?.user);
  }

  @Post('evaluate')
  async evaluateOrderPromotions(@Body() body: any, @Query('distributorId') qDistId?: any) {
    const distributorId = qDistId || body.distributorId || 1;
    return this.promotionService.evaluateOrderPromotions(distributorId, body);
  }

  @Get('clearance-candidates')
  async getClearanceCandidates(@Query('distributorId') qDistId?: any) {
    const distributorId = qDistId || 1;
    return this.promotionService.getClearanceCandidates(distributorId);
  }

  @Post('auto-generate')
  @RequireAuth()
  @Roles('ADMIN')
  async autoGeneratePromotion(
    @Body() body: any,
    @Query('distributorId') qDistId?: any,
  ) {
    const distributorId = qDistId || body.distributorId || 1;
    return this.promotionService.autoGeneratePromotion(distributorId, body);
  }

  @Post('evaluate-cart')
  async evaluateCartPromotions(
    @Body() body: any,
    @Query('distributorId') qDistId?: any,
  ) {
    const distributorId = qDistId || body.distributorId || 1;
    return this.promotionService.evaluateCartPromotions(distributorId, body);
  }

  @Post(':id/send-circular')
  @RequireAuth()
  @Roles('ADMIN')
  async sendCircular(@Param('id') id: string, @Body() body: any, @CurrentUser() user: any) {
    return this.promotionService.sendCircular(id, user?.id || body?.senderUserId);
  }

  @Get(':id')
  async getPromotionById(
    @Param('id') id: string,
    @Query('distributorId') distributorId: any = 'ALL',
  ) {
    return this.promotionService.getPromotionById(id, distributorId);
  }

  @Post()
  @RequireAuth()
  @Roles('ADMIN')
  async createPromotion(@Body() body: any, @Query('distributorId') qDistId?: any) {
    const distributorId = qDistId || body.distributorId || 'ALL';
    return this.promotionService.createPromotion(distributorId, body);
  }

  @Patch(':id')
  @RequireAuth()
  @Roles('ADMIN')
  async updatePromotion(
    @Param('id') id: string,
    @Body() body: any,
    @Query('distributorId') qDistId?: any,
  ) {
    const distributorId = qDistId || body.distributorId || 'ALL';
    return this.promotionService.updatePromotion(id, distributorId, body);
  }

  @Delete(':id')
  @RequireAuth()
  @Roles('ADMIN')
  async deletePromotion(
    @Param('id') id: string,
    @Query('distributorId') qDistId?: any,
  ) {
    const distributorId = qDistId || 'ALL';
    return this.promotionService.deletePromotion(id, distributorId);
  }
}
