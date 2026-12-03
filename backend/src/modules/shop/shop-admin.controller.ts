import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ShopAdminService } from './shop-admin.service';

@Roles('ADMIN')
@Controller('shop/admin')
export class ShopAdminController {
  constructor(private readonly shopAdminService: ShopAdminService) {}

  @Get('registrations')
  async listRegistrations(@Query() query: any) {
    const result = await this.shopAdminService.listRegistrations({
      status: query.status,
      accountType: query.accountType,
      search: query.search,
    });
    return { success: true, ...result };
  }

  @Get('registrations/:id')
  async getRegistrationDetail(@Param('id') id: string) {
    const data = await this.shopAdminService.getRegistrationDetail(id);
    return { success: true, data };
  }

  @Patch('registrations/:id/approve')
  async approveRegistration(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    const customer = await this.shopAdminService.approveRegistration(
      id,
      body,
      BigInt(user.id),
    );
    return {
      success: true,
      message: 'Đã phê duyệt hồ sơ khách hàng, xác nhận địa chỉ & tọa độ GPS thành công',
      customer,
    };
  }

  @Patch('registrations/:id/reject')
  async rejectRegistration(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @CurrentUser() user: any,
  ) {
    const customer = await this.shopAdminService.rejectRegistration(
      id,
      reason,
      BigInt(user.id),
    );
    return {
      success: true,
      message: 'Đã từ chối hồ sơ đăng ký và gửi phản hồi cho khách hàng',
      customer,
    };
  }

  // ==================== CLOUDINARY BANNERS & PRODUCT IMAGES ====================

  @Get('banners')
  async listBanners() {
    const data = await this.shopAdminService.listBanners();
    return { success: true, data };
  }

  @Post('banners')
  async createBanner(@Body() body: any) {
    const data = await this.shopAdminService.createBanner(body);
    return { success: true, data };
  }

  @Patch('banners/:id')
  async updateBanner(@Param('id') id: string, @Body() body: any) {
    const data = await this.shopAdminService.updateBanner(id, body);
    return { success: true, data };
  }

  @Delete('banners/:id')
  async deleteBanner(@Param('id') id: string) {
    return this.shopAdminService.deleteBanner(id);
  }

  @Get('products-media')
  async listProductsMedia(@Query('search') search?: string) {
    const data = await this.shopAdminService.listProductsMedia(search);
    return { success: true, data };
  }

  @Patch('products/:id/images')
  async updateProductImages(@Param('id') id: string, @Body() body: any) {
    const data = await this.shopAdminService.updateProductImages(id, body);
    return { success: true, data };
  }

  @Get('categories-media')
  async listCategoriesMedia() {
    const data = await this.shopAdminService.listCategoriesMedia();
    return { success: true, data };
  }

  @Patch('categories/:id/image')
  async updateCategoryImage(
    @Param('id') id: string,
    @Body('imageUrl') imageUrl: string | null,
  ) {
    const data = await this.shopAdminService.updateCategoryImage(id, imageUrl);
    return { success: true, data };
  }

  @Patch('distributors/:id/bank')
  async updateDistributorBank(@Param('id') id: string, @Body() body: any) {
    const data = await this.shopAdminService.updateDistributorBank(id, body);
    return { success: true, data };
  }
}
