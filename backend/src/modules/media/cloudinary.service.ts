import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';

export interface CloudinaryUploadResult {
  url: string;
  secureUrl: string;
  publicId: string;
  width?: number;
  height?: number;
  format?: string;
}

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);

  constructor(private readonly configService: ConfigService) {}

  private getCredentials() {
    const cloudName = this.configService.get<string>('CLOUDINARY_CLOUD_NAME')?.trim() || '';
    const apiKey = this.configService.get<string>('CLOUDINARY_API_KEY')?.trim() || '';
    const apiSecret = this.configService.get<string>('CLOUDINARY_API_SECRET')?.trim() || '';
    const defaultFolder =
      this.configService.get<string>('CLOUDINARY_UPLOAD_FOLDER')?.trim() || 'dms-tradeledger';
    return { cloudName, apiKey, apiSecret, defaultFolder };
  }

  isConfigured(): boolean {
    const { cloudName, apiKey, apiSecret } = this.getCredentials();
    return Boolean(cloudName && apiKey && apiSecret);
  }

  getPublicConfig() {
    const { cloudName, defaultFolder } = this.getCredentials();
    return {
      configured: this.isConfigured(),
      cloudName: cloudName || null,
      defaultFolder,
    };
  }

  private signParams(params: Record<string, string | number>, apiSecret: string): string {
    const sorted = Object.keys(params)
      .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&');
    return createHash('sha1').update(`${sorted}${apiSecret}`).digest('hex');
  }

  generateUploadSignature(subFolder: string = 'general') {
    const { cloudName, apiKey, apiSecret, defaultFolder } = this.getCredentials();
    if (!cloudName || !apiKey || !apiSecret) {
      throw new BadRequestException(
        'Chưa cấu hình Cloudinary trên máy chủ (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)',
      );
    }

    const safeSub =
      subFolder.replace(/[^a-zA-Z0-9/_-]/g, '').replace(/^\/+|\/+$/g, '') || 'general';
    const folder = `${defaultFolder}/${safeSub}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = this.signParams({ folder, timestamp }, apiSecret);

    return {
      cloudName,
      apiKey,
      folder,
      timestamp,
      signature,
    };
  }

  async uploadImageDataUri(
    dataUri: string,
    subFolder: string = 'general',
  ): Promise<CloudinaryUploadResult> {
    if (!dataUri || typeof dataUri !== 'string') {
      throw new BadRequestException('Vui lòng cung cấp dữ liệu ảnh hợp lệ');
    }

    const trimmed = dataUri.trim();
    const isDataUri = /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(trimmed);
    const isHttpUrl = /^https?:\/\//i.test(trimmed);
    if (!isDataUri && !isHttpUrl) {
      throw new BadRequestException('Chỉ hỗ trợ định dạng ảnh hợp lệ (JPG, PNG, WEBP, AVIF, GIF) hoặc URL');
    }

    // Giới hạn kích thước base64 (~10MB raw)
    if (isDataUri && trimmed.length > 14_500_000) {
      throw new BadRequestException('Dung lượng ảnh vượt quá giới hạn 10MB');
    }

    const { cloudName, apiKey, apiSecret, defaultFolder } = this.getCredentials();
    if (!cloudName || !apiKey || !apiSecret) {
      throw new BadRequestException(
        'Chưa cấu hình Cloudinary trên máy chủ (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)',
      );
    }

    const safeSub = subFolder.replace(/[^a-zA-Z0-9/_-]/g, '').replace(/^\/+|\/+$/g, '') || 'general';
    const folder = `${defaultFolder}/${safeSub}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = this.signParams({ folder, timestamp }, apiSecret);

    const formData = new FormData();
    formData.append('file', trimmed);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('folder', folder);
    formData.append('signature', signature);

    const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;
    const response = await fetch(endpoint, {
      method: 'POST',
      body: formData,
    });

    const payload: any = await response.json().catch(() => ({}));
    if (!response.ok || !payload?.secure_url) {
      this.logger.error(`Cloudinary upload failed: ${JSON.stringify(payload)}`);
      throw new BadRequestException(
        payload?.error?.message || 'Tải ảnh lên Cloudinary thất bại. Vui lòng kiểm tra cấu hình.',
      );
    }

    return {
      url: payload.url,
      secureUrl: payload.secure_url,
      publicId: payload.public_id,
      width: payload.width,
      height: payload.height,
      format: payload.format,
    };
  }

  async deleteImage(publicId?: string | null): Promise<void> {
    if (!publicId || !this.isConfigured()) return;
    const { cloudName, apiKey, apiSecret } = this.getCredentials();
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = this.signParams({ public_id: publicId, timestamp }, apiSecret);

    const formData = new FormData();
    formData.append('public_id', publicId);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('signature', signature);

    try {
      await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, {
        method: 'POST',
        body: formData,
      });
    } catch (err: any) {
      this.logger.warn(`Cloudinary destroy failed for ${publicId}: ${err?.message}`);
    }
  }
}
