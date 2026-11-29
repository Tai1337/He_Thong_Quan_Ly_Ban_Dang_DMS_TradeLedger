import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { DistributorService } from './distributor.service';
import { DistributorController } from './distributor.controller';
import { JwtStrategy } from './jwt.strategy';
import { EventsModule } from '../../events/events.module';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET') || 'YOUR_PASSWORD',
        signOptions: { expiresIn: '15m' },
      }),
    }),
    EventsModule,
  ],
  controllers: [AuthController, DistributorController],
  providers: [AuthService, DistributorService, JwtStrategy],
  exports: [AuthService, DistributorService, JwtModule, PassportModule],
})
export class AuthModule {}
