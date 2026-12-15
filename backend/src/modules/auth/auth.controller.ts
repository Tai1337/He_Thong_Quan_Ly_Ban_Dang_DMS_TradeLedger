import {
  Controller,
  Post,
  Get,
  Put,
  Patch,
  Param,
  Body,
  Query,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@Controller(['auth', ''])
export class AuthController {
  constructor(private readonly authService: AuthService) { }

  private getCookieOptions(maxAge: number) {
    const isProd = process.env.NODE_ENV === 'production';
    return {
      httpOnly: true,
      secure: isProd,
      sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
      maxAge,
      path: '/',
    };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ValidationPipe({ transform: false }))
  async login(
    @Body() loginDto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const identifier = loginDto.username ?? loginDto.email ?? '';
    const password = loginDto.password;

    const result = await this.authService.login(identifier, password);

    // Gắn Access Token vào httpOnly cookie nhằm chống tấn công XSS
    res.cookie('access_token', result.accessToken, this.getCookieOptions(15 * 60 * 1000));

    // Gắn Refresh Token vào httpOnly cookie
    res.cookie('refresh_token', result.refreshToken, this.getCookieOptions(7 * 24 * 60 * 60 * 1000));

    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ValidationPipe({ transform: false }))
  async refresh(
    @Body() body: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Ưu tiên đọc refresh token từ body hoặc từ httpOnly cookie
    const refreshToken =
      body?.refreshToken || req.cookies?.['refresh_token'];

    if (!refreshToken) {
      throw new UnauthorizedException('Không tìm thấy refresh token');
    }

    const tokens = await this.authService.refreshTokens(refreshToken);

    // Cập nhật lại cookie
    res.cookie('access_token', tokens.accessToken, this.getCookieOptions(15 * 60 * 1000));
    res.cookie('refresh_token', tokens.refreshToken, this.getCookieOptions(7 * 24 * 60 * 60 * 1000));

    return tokens;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (user?.id) {
      await this.authService.logout(user.id);
    }

    const isProd = process.env.NODE_ENV === 'production';
    const clearOpts = {
      path: '/',
      secure: isProd,
      sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
    };
    // Xóa httpOnly cookies
    res.clearCookie('access_token', clearOpts);
    res.clearCookie('refresh_token', clearOpts);

    return { message: 'Đăng xuất thành công' };
  }

  @Get('me')
  async getProfile(@CurrentUser() user: any) {
    return user;
  }

  /**
   * Lấy danh sách tất cả các vai trò
   */
  @Get('roles')
  @Roles('ADMIN')
  async getRoles() {
    return this.authService.getAllRoles();
  }

  /**
   * Lấy toàn bộ danh mục Permission
   */
  @Get('permissions')
  @Roles('ADMIN')
  async getPermissions() {
    return this.authService.getAllPermissions();
  }

  /**
   * Lấy danh sách ID quyền của một vai trò
   */
  @Get('roles/:id/permissions')
  @Roles('ADMIN')
  async getRolePermissions(@Param('id') roleId: string) {
    return this.authService.getRolePermissions(roleId);
  }

  /**
   * Cập nhật danh sách quyền cho vai trò (Yêu cầu ADMIN)
   */
  @Put('roles/:id/permissions')
  @Roles('ADMIN')
  async updateRolePermissions(
    @Param('id') roleId: string,
    @Body('permissionIds') permissionIds: string[],
  ) {
    return this.authService.updateRolePermissions(roleId, permissionIds);
  }

  /**
   * Quản lý người dùng: Lấy danh sách users (lọc theo NPP & vai trò)
   */
  @Get('users')
  @Roles('ADMIN')
  async getUsers(
    @Query('distributorId') distributorId?: string,
    @Query('roleCode') roleCode?: string,
    @Query('search') search?: string,
  ) {
    return this.authService.getAllUsers({ distributorId, roleCode, search });
  }

  /**
   * Quản lý người dùng: Tạo tài khoản mới
   */
  @Post('users')
  @Roles('ADMIN')
  async createUser(@Body() body: any) {
    return this.authService.createUser(body);
  }

  /**
   * Quản lý người dùng: Cập nhật thông tin, vai trò & NPP trực thuộc
   */
  @Put('users/:id')
  @Roles('ADMIN')
  async updateUser(@Param('id') userId: string, @Body() body: any) {
    return this.authService.updateUser(userId, body);
  }

  /**
   * Quản lý người dùng: Khóa / Kích hoạt
   */
  @Patch('users/:id/toggle-status')
  @Roles('ADMIN')
  async toggleUserStatus(@Param('id') userId: string) {
    return this.authService.toggleUserStatus(userId);
  }

  /**
   * Đổi mật khẩu cá nhân
   */
  @Post('change-password')
  @UsePipes(new ValidationPipe({ transform: false }))
  async changePassword(
    @CurrentUser() user: any,
    @Body() body: ChangePasswordDto,
  ) {
    if (!user?.id) throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    return this.authService.changePassword(user.id, body.oldPassword, body.newPassword);
  }
}


