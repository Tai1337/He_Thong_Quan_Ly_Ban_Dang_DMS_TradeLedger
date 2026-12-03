import { BadRequestException, Body, Controller, Get, Post } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CloudinaryService } from './cloudinary.service';

@Controller('media')
export class MediaController {
  constructor(private readonly cloudinaryService: CloudinaryService) {}

  @Public()
  @Get('cloudinary-config')
  getConfig() {
    return {
      success: true,
      data: this.cloudinaryService.getPublicConfig(),
    };
  }

  @Public()
  @Post('registration-signature')
  getRegistrationSignature() {
    return {
      success: true,
      data: this.cloudinaryService.generateUploadSignature('registrations'),
    };
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Post('admin-signature')
  getAdminSignature(@Body() body: { folder?: string }) {
    const allowedFolders = new Set([
      'banners',
      'campaigns',
      'categories',
      'products',
      'registrations',
      'storefront',
    ]);
    const folder = allowedFolders.has(body?.folder || '') ? body.folder! : 'storefront';
    return {
      success: true,
      data: this.cloudinaryService.generateUploadSignature(folder),
    };
  }

  @Public()
  @Post('registration-upload')
  async uploadRegistrationPhoto(@Body() body: { imageData: string }) {
    if (!body?.imageData) {
      throw new BadRequestException('Vui lòng chọn ảnh cửa hàng để tải lên');
    }
    const result = await this.cloudinaryService.uploadImageDataUri(
      body.imageData,
      'registrations',
    );
    return {
      success: true,
      data: result,
    };
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Post('admin-upload')
  async uploadAdminAsset(@Body() body: { imageData: string; folder?: string }) {
    if (!body?.imageData) {
      throw new BadRequestException('Vui lòng chọn ảnh để tải lên');
    }
    const allowedFolders = new Set([
      'banners',
      'campaigns',
      'categories',
      'products',
      'registrations',
      'storefront',
    ]);
    const folder = allowedFolders.has(body.folder || '') ? body.folder! : 'storefront';
    const result = await this.cloudinaryService.uploadImageDataUri(body.imageData, folder);
    return {
      success: true,
      data: result,
    };
  }
}
