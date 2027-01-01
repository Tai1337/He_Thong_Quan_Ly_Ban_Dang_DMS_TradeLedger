import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });

  app.use(json({ limit: '25mb' }));
  app.use(urlencoded({ extended: true, limit: '25mb' }));
  app.use(cookieParser());

  app.enableCors({
    origin: (origin, callback) => {
      // Cho phép mọi origin gửi kèm cookie / credentials
      callback(null, true);
    },
    credentials: true,
  });

  // Đặt global prefix /api để đồng bộ với tất cả router hiện có
  app.setGlobalPrefix('api');

  const PORT = process.env.PORT || 3001;
  await app.listen(PORT);
  logger.log(`NestJS Backend Server đang chạy tại http://localhost:${PORT}/api`);
}

bootstrap();
