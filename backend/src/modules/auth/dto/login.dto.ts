import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class LoginDto {
  @IsString({ message: 'Tên đăng nhập phải là chuỗi hợp lệ' })
  @IsOptional()
  username?: string;

  @IsString({ message: 'Email phải là chuỗi hợp lệ' })
  @IsOptional()
  email?: string;

  @IsString({ message: 'Mật khẩu phải là chuỗi hợp lệ' })
  @IsNotEmpty({ message: 'Mật khẩu không được để trống' })
  password: string;
}
