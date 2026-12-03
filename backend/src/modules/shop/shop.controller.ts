import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { CustomerJwtGuard } from './guards/customer-jwt.guard';
import { CurrentCustomer } from './decorators/current-customer.decorator';
import { ShopAuthService } from './shop-auth.service';
import { ShopCatalogService } from './shop-catalog.service';
import { ShopOrderService } from './shop-order.service';

@Public()
@Controller('shop')
export class ShopController {
  constructor(
    private readonly shopAuthService: ShopAuthService,
    private readonly shopCatalogService: ShopCatalogService,
    private readonly shopOrderService: ShopOrderService,
  ) {}

  // ==================== AUTH & PROFILE ====================

  @Post('auth/check-availability')
  async checkAvailability(@Body() body: any) {
    const result = await this.shopAuthService.checkAvailability(body || {});
    return {
      success: true,
      ...result,
    };
  }

  @Post('auth/register')
  async register(@Body() body: any) {
    const result = await this.shopAuthService.register(body);
    return {
      success: true,
      message:
        'Đăng ký hồ sơ thành công! Tài khoản đang chờ Admin xác minh thông tin, địa chỉ và tọa độ GPS.',
      ...result,
    };
  }

  @Post('auth/login')
  async login(@Body() body: { phone: string; password: string }) {
    const result = await this.shopAuthService.login(body?.phone, body?.password);
    return {
      success: true,
      message: 'Đăng nhập thành công',
      ...result,
    };
  }

  @UseGuards(CustomerJwtGuard)
  @Get('auth/me')
  async getMe(@CurrentCustomer() customer: any) {
    const profile = await this.shopAuthService.getProfile(customer.id);
    return {
      success: true,
      customer: profile,
    };
  }

  @UseGuards(CustomerJwtGuard)
  @Patch('auth/resubmit')
  async resubmitProfile(@CurrentCustomer() customer: any, @Body() body: any) {
    const profile = await this.shopAuthService.resubmitProfile(customer.id, body);
    return {
      success: true,
      message: 'Đã cập nhật hồ sơ và gửi Admin kiểm duyệt lại',
      customer: profile,
    };
  }

  // ==================== STOREFRONT CATALOG ====================

  @Get('distributors')
  async getDistributors() {
    const data = await this.shopCatalogService.getPublicDistributors();
    return { success: true, data };
  }

  @Get('banners')
  async getBanners() {
    const data = await this.shopCatalogService.getStorefrontBanners();
    return { success: true, data };
  }

  @Get('promotions')
  async getPromotions(@Query('distributorId') distributorId?: string) {
    const data = await this.shopCatalogService.getActivePromotions(distributorId);
    return { success: true, data };
  }

  @Get('categories')
  async getCategories() {
    const data = await this.shopCatalogService.getCategories();
    return { success: true, data };
  }

  @Get('products')
  async getProducts(@Query() query: any) {
    const result = await this.shopCatalogService.getProducts({
      categoryId: query.categoryId,
      search: query.search,
      accountType: query.accountType,
      distributorId: query.distributorId,
      sortBy: query.sortBy || 'popular',
      inStockOnly: query.inStockOnly === 'true' || query.inStockOnly === '1',
      minPrice: query.minPrice ? Number(query.minPrice) : undefined,
      maxPrice: query.maxPrice ? Number(query.maxPrice) : undefined,
      page: query.page ? Number(query.page) : query.cursor ? Number(query.cursor) : 1,
      limit: query.limit ? Number(query.limit) : 20,
    });
    return {
      success: true,
      data: result.items,
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
      totalCount: result.totalCount,
      page: result.page,
      totalPages: result.totalPages,
    };
  }

  @Get('products/:id')
  async getProductDetail(
    @Param('id') id: string,
    @Query('accountType') accountType?: string,
    @Query('distributorId') distributorId?: string,
  ) {
    const data = await this.shopCatalogService.getProductDetail(id, accountType, distributorId);
    return { success: true, data };
  }

  @Post('cart/evaluate')
  async evaluateCart(
    @Body()
    body: {
      distributorId?: string;
      accountType?: string;
      items: Array<{ productId: string | number; quantity: number }>;
    },
  ) {
    const data = await this.shopCatalogService.evaluateCartPromotions(
      body?.distributorId,
      body?.accountType || 'CONSUMER',
      body?.items || [],
    );
    return { success: true, data };
  }

  // ==================== ORDERS ====================

  @UseGuards(CustomerJwtGuard)
  @Post('orders')
  async placeOrder(@CurrentCustomer() customer: any, @Body() body: any) {
    const result = await this.shopOrderService.placeOrder(customer, body);
    return {
      success: true,
      message: 'Đặt hàng thành công',
      ...result,
    };
  }

  @UseGuards(CustomerJwtGuard)
  @Get('my-orders')
  async getMyOrders(@CurrentCustomer() customer: any) {
    const data = await this.shopOrderService.getMyOrders(customer.id);
    return { success: true, data };
  }

  @Get('orders/:orderCode')
  async lookupOrder(@Param('orderCode') orderCode: string) {
    const data = await this.shopOrderService.getOrderDetailByCode(orderCode);
    return { success: true, data };
  }
}
