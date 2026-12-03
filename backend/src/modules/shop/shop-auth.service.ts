import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { CustomerAccountType, CustomerApprovalStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { serializeCustomerAccount } from './shop.serializers';

export interface RegisterCustomerPayload {
  phone: string;
  password: string;
  fullName: string;
  email?: string;
  accountType?: 'CONSUMER' | 'STORE';
  storeName?: string;
  storeCategory?: string;
  idCardNumber?: string;
  taxCode?: string;
  contactPhone?: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  latitude: number | string;
  longitude: number | string;
  storePhotoUrl?: string;
  preferredDistributorId?: string | number | null;
  registrationNotes?: string;
}

const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ID_CARD_REGEX = /^(\d{9}|\d{12})$/;
const TAX_CODE_REGEX = /^\d{10}(-\d{3})?$/;

export interface CheckRegistrationStepPayload {
  step?: number;
  accountType?: 'CONSUMER' | 'STORE';
  phone?: string;
  email?: string;
  idCardNumber?: string;
  taxCode?: string;
  contactPhone?: string;
  excludeCustomerId?: string | number;
}

@Injectable()
export class ShopAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly notificationService: NotificationService,
  ) {}

  private signCustomerToken(account: { id: bigint; phone: string; accountType: string }) {
    return this.jwtService.sign(
      {
        sub: account.id.toString(),
        phone: account.phone,
        accountType: account.accountType,
        scope: 'SHOP_CUSTOMER',
      },
      {
        secret: this.configService.getOrThrow<string>('JWT_SECRET'),
        expiresIn: '7d',
      },
    );
  }

  private validateAddressAndCoords(payload: Partial<RegisterCustomerPayload>) {
    const province = payload.province?.trim() || '';
    const district = payload.district?.trim() || '';
    const ward = payload.ward?.trim() || '';
    const streetAddress = payload.streetAddress?.trim() || '';

    if (!province || !district || !ward || !streetAddress) {
      throw new BadRequestException(
        'Vui lòng nhập đầy đủ địa chỉ giao hàng (Tỉnh/Thành, Quận/Huyện, Phường/Xã và Số nhà/Tên đường)',
      );
    }

    const lat = Number(payload.latitude);
    const lng = Number(payload.longitude);
    if (
      payload.latitude === undefined ||
      payload.latitude === null ||
      payload.latitude === '' ||
      payload.longitude === undefined ||
      payload.longitude === null ||
      payload.longitude === '' ||
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      throw new BadRequestException(
        'Vui lòng ghim tọa độ GPS vị trí nhận hàng trên bản đồ để Admin xác nhận giao nhận',
      );
    }

    const fullAddress = [streetAddress, ward, district, province].filter(Boolean).join(', ');
    return { province, district, ward, streetAddress, fullAddress, lat, lng };
  }

  private normalizePhone(raw?: string): string {
    const cleaned = (raw || '').trim().replace(/\s+/g, '');
    if (cleaned.startsWith('+84')) {
      return `0${cleaned.slice(3)}`;
    }
    return cleaned;
  }

  async checkAvailability(payload: CheckRegistrationStepPayload) {
    const fieldErrors: Record<string, string> = {};
    const excludeId = payload.excludeCustomerId ? BigInt(payload.excludeCustomerId) : undefined;

    const phone = this.normalizePhone(payload.phone);
    if (payload.phone !== undefined && payload.phone.trim() !== '') {
      if (!VN_PHONE_REGEX.test(phone)) {
        fieldErrors.phone =
          'Số điện thoại không đúng định dạng Việt Nam (10 chữ số, đầu 03/05/07/08/09)';
      } else {
        const dupPhone = await this.prisma.customerAccount.findFirst({
          where: {
            phone,
            ...(excludeId ? { id: { not: excludeId } } : {}),
          },
          select: { id: true },
        });
        if (dupPhone) {
          fieldErrors.phone =
            'Số điện thoại này đã được đăng ký tài khoản. Vui lòng dùng số khác hoặc đăng nhập.';
        }
      }
    }

    const email = (payload.email || '').trim().toLowerCase();
    if (payload.email !== undefined && email !== '') {
      if (!EMAIL_REGEX.test(email)) {
        fieldErrors.email = 'Địa chỉ email không đúng định dạng (VD: ten@example.com)';
      } else {
        const dupEmail = await this.prisma.customerAccount.findFirst({
          where: {
            email,
            ...(excludeId ? { id: { not: excludeId } } : {}),
          },
          select: { id: true },
        });
        if (dupEmail) {
          fieldErrors.email = 'Email này đã được sử dụng bởi một tài khoản khác trong hệ thống.';
        }
      }
    }

    const idCardNumber = (payload.idCardNumber || '').trim();
    if (payload.idCardNumber !== undefined && idCardNumber !== '') {
      if (!ID_CARD_REGEX.test(idCardNumber)) {
        fieldErrors.idCardNumber = 'Số CCCD/CMND phải gồm đúng 9 hoặc 12 chữ số';
      } else {
        const dupId = await this.prisma.customerAccount.findFirst({
          where: {
            idCardNumber,
            ...(excludeId ? { id: { not: excludeId } } : {}),
          },
          select: { id: true },
        });
        if (dupId) {
          fieldErrors.idCardNumber =
            'Số CCCD/CMND này đã được đăng ký cho một hồ sơ khác trên hệ thống.';
        }
      }
    }

    const taxCode = (payload.taxCode || '').trim();
    if (payload.taxCode !== undefined && taxCode !== '') {
      if (!TAX_CODE_REGEX.test(taxCode)) {
        fieldErrors.taxCode = 'Mã số thuế không đúng định dạng (10 số hoặc 10 số-3 số, VD: 0312345678)';
      } else {
        const dupTax = await this.prisma.customerAccount.findFirst({
          where: {
            taxCode,
            ...(excludeId ? { id: { not: excludeId } } : {}),
          },
          select: { id: true },
        });
        if (dupTax) {
          fieldErrors.taxCode = 'Mã số thuế này đã được đăng ký bởi cửa hàng khác trong hệ thống.';
        }
      }
    }

    const contactPhone = this.normalizePhone(payload.contactPhone);
    if (payload.contactPhone !== undefined && payload.contactPhone.trim() !== '') {
      if (!VN_PHONE_REGEX.test(contactPhone)) {
        fieldErrors.contactPhone = 'SĐT liên hệ phụ không đúng định dạng Việt Nam (10 chữ số)';
      }
    }

    return {
      valid: Object.keys(fieldErrors).length === 0,
      fieldErrors,
    };
  }

  async register(payload: RegisterCustomerPayload) {
    const phone = this.normalizePhone(payload.phone);
    const fullName = (payload.fullName || '').trim();
    const email = (payload.email || '').trim().toLowerCase();
    const password = payload.password || '';
    const accountType: CustomerAccountType =
      payload.accountType === 'STORE' ? CustomerAccountType.STORE : CustomerAccountType.CONSUMER;

    const idCardNumber = payload.idCardNumber?.trim() || '';
    const storeName = payload.storeName?.trim() || '';
    const storeCategory = payload.storeCategory?.trim() || '';
    const taxCode = payload.taxCode?.trim() || '';
    const contactPhone = payload.contactPhone ? this.normalizePhone(payload.contactPhone) : '';

    const fieldErrors: Record<string, string> = {};

    // Bước 1: Tài khoản
    if (!phone || !VN_PHONE_REGEX.test(phone)) {
      fieldErrors.phone =
        'Số điện thoại không đúng định dạng Việt Nam (10 chữ số, bắt đầu bằng 03/05/07/08/09)';
    }
    if (!password || password.length < 6) {
      fieldErrors.password = 'Mật khẩu phải có ít nhất 6 ký tự';
    }
    if (email && !EMAIL_REGEX.test(email)) {
      fieldErrors.email = 'Địa chỉ email không đúng định dạng';
    }

    // Bước 2: Định danh & kinh doanh
    if (!fullName || fullName.length < 2) {
      fieldErrors.fullName = 'Vui lòng nhập đầy đủ Họ và tên (tối thiểu 2 ký tự)';
    }
    if (accountType === CustomerAccountType.STORE) {
      if (!storeName || storeName.length < 2) {
        fieldErrors.storeName = 'Cửa hàng / Điểm bán bắt buộc nhập tên bảng hiệu (tối thiểu 2 ký tự)';
      }
      if (!storeCategory) {
        fieldErrors.storeCategory = 'Vui lòng chọn loại hình điểm bán';
      }
      if (!idCardNumber) {
        fieldErrors.idCardNumber = 'Cửa hàng / Điểm bán bắt buộc nhập số CCCD/CMND chủ hộ kinh doanh';
      }
    }
    if (idCardNumber && !ID_CARD_REGEX.test(idCardNumber)) {
      fieldErrors.idCardNumber = 'Số CCCD/CMND phải gồm đúng 9 hoặc 12 chữ số';
    }
    if (taxCode && !TAX_CODE_REGEX.test(taxCode)) {
      fieldErrors.taxCode = 'Mã số thuế phải gồm 10 số hoặc định dạng 10 số-3 số';
    }
    if (contactPhone && !VN_PHONE_REGEX.test(contactPhone)) {
      fieldErrors.contactPhone = 'SĐT liên hệ phụ không đúng định dạng Việt Nam';
    }

    // Kiểm tra trùng dữ liệu trong hệ thống
    const dupCheck = await this.checkAvailability({
      phone,
      email: email || undefined,
      idCardNumber: idCardNumber || undefined,
      taxCode: taxCode || undefined,
      contactPhone: contactPhone || undefined,
    });
    Object.assign(fieldErrors, dupCheck.fieldErrors);

    // Bước 3: Địa chỉ & tọa độ GPS
    const province = payload.province?.trim() || '';
    const district = payload.district?.trim() || '';
    const ward = payload.ward?.trim() || '';
    const streetAddress = payload.streetAddress?.trim() || '';
    if (!province) fieldErrors.province = 'Vui lòng chọn Tỉnh / Thành phố';
    if (!district) fieldErrors.district = 'Vui lòng chọn Quận / Huyện';
    if (!ward) fieldErrors.ward = 'Vui lòng chọn hoặc nhập Phường / Xã';
    if (!streetAddress || streetAddress.length < 3) {
      fieldErrors.streetAddress = 'Vui lòng nhập đầy đủ Số nhà, tên đường (tối thiểu 3 ký tự)';
    }

    const lat = Number(payload.latitude);
    const lng = Number(payload.longitude);
    if (
      payload.latitude === undefined ||
      payload.latitude === null ||
      payload.latitude === '' ||
      payload.longitude === undefined ||
      payload.longitude === null ||
      payload.longitude === '' ||
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      fieldErrors.coordinates = 'Vui lòng ghim tọa độ GPS vị trí nhận hàng trên bản đồ';
    }

    if (Object.keys(fieldErrors).length > 0) {
      const step1Keys = ['phone', 'email', 'password'];
      const step2Keys = ['fullName', 'idCardNumber', 'storeName', 'storeCategory', 'taxCode', 'contactPhone'];
      const errorStep = step1Keys.some((k) => fieldErrors[k])
        ? 1
        : step2Keys.some((k) => fieldErrors[k])
          ? 2
          : 3;
      const firstMsg = Object.values(fieldErrors)[0];
      throw new BadRequestException({
        message: firstMsg,
        fieldErrors,
        errorStep,
      });
    }

    const addr = {
      province,
      district,
      ward,
      streetAddress,
      fullAddress: [streetAddress, ward, district, province].filter(Boolean).join(', '),
      lat,
      lng,
    };

    let preferredDistributorId: bigint | null = null;
    if (payload.preferredDistributorId) {
      const dist = await this.prisma.distributor.findUnique({
        where: { id: BigInt(payload.preferredDistributorId) },
      });
      if (dist && dist.status) {
        preferredDistributorId = dist.id;
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const created = await this.prisma.customerAccount.create({
      data: {
        phone,
        passwordHash,
        fullName,
        email: email || null,
        accountType,
        storeName: accountType === CustomerAccountType.STORE ? storeName : null,
        storeCategory: accountType === CustomerAccountType.STORE ? storeCategory : null,
        idCardNumber: idCardNumber || null,
        taxCode: taxCode || null,
        contactPhone: contactPhone || null,
        province: addr.province,
        district: addr.district,
        ward: addr.ward,
        streetAddress: addr.streetAddress,
        address: addr.fullAddress,
        latitude: addr.lat,
        longitude: addr.lng,
        storePhotoUrl: payload.storePhotoUrl?.trim() || null,
        preferredDistributorId,
        registrationNotes: payload.registrationNotes?.trim() || null,
        approvalStatus: CustomerApprovalStatus.PENDING_APPROVAL,
        addressVerified: false,
        coordinatesVerified: false,
        retailerId: null,
        status: true,
      },
      include: {
        preferredDistributor: {
          select: { id: true, code: true, name: true, region: true },
        },
        retailer: { include: { distributor: true } },
      },
    });

    try {
      const displayLabel =
        accountType === CustomerAccountType.STORE
          ? `Cửa hàng "${storeName}" (${fullName})`
          : `Khách hàng cá nhân ${fullName}`;
      await this.notificationService.notifyRoleUsers(null, ['ADMIN'], {
        type: 'CUSTOMER_REGISTERED' as any,
        title: 'Hồ sơ đăng ký Web Shop mới chờ duyệt',
        body: `${displayLabel} — SĐT ${phone}, địa chỉ: ${addr.fullAddress}. Cần kiểm duyệt thông tin, địa chỉ và tọa độ GPS.`,
        referenceId: created.id,
        refType: 'CUSTOMER_REGISTRATION',
        navigateTo: `/admin/customer-approvals?id=${created.id.toString()}`,
      });
    } catch {
      // Không chặn đăng ký nếu thông báo lỗi
    }

    const token = this.signCustomerToken(created);
    return {
      token,
      customer: serializeCustomerAccount(created),
    };
  }

  async login(phoneInput: string, password: string) {
    const phone = (phoneInput || '').trim().replace(/\s+/g, '');
    if (!phone || !password) {
      throw new BadRequestException('Vui lòng nhập đầy đủ số điện thoại và mật khẩu');
    }

    const account = await this.prisma.customerAccount.findUnique({
      where: { phone },
      include: {
        retailer: {
          include: {
            distributor: {
              select: {
                id: true,
                code: true,
                name: true,
                phone: true,
                address: true,
                region: true,
              },
            },
          },
        },
        preferredDistributor: {
          select: { id: true, code: true, name: true, region: true },
        },
        approvedBy: { select: { fullName: true } },
      },
    });

    if (!account) {
      throw new UnauthorizedException('Số điện thoại hoặc mật khẩu không chính xác');
    }

    if (!account.status || account.approvalStatus === CustomerApprovalStatus.SUSPENDED) {
      throw new UnauthorizedException('Tài khoản đang tạm khóa. Vui lòng liên hệ quản trị viên');
    }

    const valid = await bcrypt.compare(password, account.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Số điện thoại hoặc mật khẩu không chính xác');
    }

    const token = this.signCustomerToken(account);
    return {
      token,
      customer: serializeCustomerAccount(account),
    };
  }

  async getProfile(customerId: bigint) {
    const account = await this.prisma.customerAccount.findUnique({
      where: { id: customerId },
      include: {
        retailer: {
          include: {
            distributor: {
              select: {
                id: true,
                code: true,
                name: true,
                phone: true,
                address: true,
                region: true,
              },
            },
          },
        },
        preferredDistributor: {
          select: { id: true, code: true, name: true, region: true },
        },
        approvedBy: { select: { fullName: true } },
      },
    });
    if (!account) {
      throw new NotFoundException('Không tìm thấy tài khoản khách hàng');
    }
    return serializeCustomerAccount(account);
  }

  async resubmitProfile(customerId: bigint, payload: Partial<RegisterCustomerPayload>) {
    const existing = await this.prisma.customerAccount.findUnique({
      where: { id: customerId },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy tài khoản');
    }
    if (existing.approvalStatus === CustomerApprovalStatus.APPROVED) {
      throw new BadRequestException('Tài khoản đã được duyệt. Vui lòng liên hệ Admin nếu cần thay đổi địa chỉ/tọa độ');
    }

    const addr = this.validateAddressAndCoords({
      province: payload.province ?? existing.province ?? '',
      district: payload.district ?? existing.district ?? '',
      ward: payload.ward ?? existing.ward ?? '',
      streetAddress: payload.streetAddress ?? existing.streetAddress ?? '',
      latitude: payload.latitude ?? (existing.latitude ? Number(existing.latitude) : undefined),
      longitude: payload.longitude ?? (existing.longitude ? Number(existing.longitude) : undefined),
    });

    const fullName = (payload.fullName ?? existing.fullName).trim();
    const storeName =
      existing.accountType === CustomerAccountType.STORE
        ? (payload.storeName ?? existing.storeName ?? '').trim()
        : null;
    const storeCategory =
      existing.accountType === CustomerAccountType.STORE
        ? (payload.storeCategory ?? existing.storeCategory ?? '').trim()
        : null;

    if (existing.accountType === CustomerAccountType.STORE && !storeName) {
      throw new BadRequestException('Cửa hàng / Điểm bán bắt buộc nhập tên cửa hàng');
    }

    const updated = await this.prisma.customerAccount.update({
      where: { id: customerId },
      data: {
        fullName,
        email: payload.email !== undefined ? payload.email.trim() || null : existing.email,
        storeName,
        storeCategory,
        idCardNumber:
          payload.idCardNumber !== undefined
            ? payload.idCardNumber.trim() || null
            : existing.idCardNumber,
        taxCode: payload.taxCode !== undefined ? payload.taxCode.trim() || null : existing.taxCode,
        contactPhone:
          payload.contactPhone !== undefined
            ? payload.contactPhone.trim() || null
            : existing.contactPhone,
        province: addr.province,
        district: addr.district,
        ward: addr.ward,
        streetAddress: addr.streetAddress,
        address: addr.fullAddress,
        latitude: addr.lat,
        longitude: addr.lng,
        storePhotoUrl:
          payload.storePhotoUrl !== undefined
            ? payload.storePhotoUrl.trim() || null
            : existing.storePhotoUrl,
        preferredDistributorId: payload.preferredDistributorId
          ? BigInt(payload.preferredDistributorId)
          : existing.preferredDistributorId,
        registrationNotes:
          payload.registrationNotes !== undefined
            ? payload.registrationNotes.trim() || null
            : existing.registrationNotes,
        approvalStatus: CustomerApprovalStatus.PENDING_APPROVAL,
        addressVerified: false,
        coordinatesVerified: false,
        rejectionReason: null,
      },
      include: {
        preferredDistributor: { select: { id: true, code: true, name: true, region: true } },
        retailer: { include: { distributor: true } },
      },
    });

    try {
      await this.notificationService.notifyRoleUsers(null, ['ADMIN'], {
        type: 'CUSTOMER_REGISTERED' as any,
        title: 'Khách hàng gửi bổ sung hồ sơ duyệt lại',
        body: `${updated.storeName || updated.fullName} (${updated.phone}) vừa cập nhật thông tin/tọa độ và gửi duyệt lại.`,
        referenceId: updated.id,
        refType: 'CUSTOMER_REGISTRATION',
        navigateTo: `/admin/customer-approvals?id=${updated.id.toString()}`,
      });
    } catch {
      // ignore
    }

    return serializeCustomerAccount(updated);
  }
}
