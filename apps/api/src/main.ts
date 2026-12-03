import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: true,
    credentials: true,
  });

  const port = Number(process.env.API_PORT || 4000);
  await app.listen(port, '0.0.0.0');
  Logger.log(`ViraleVideoApp API running on http://0.0.0.0:${port}/api`, 'Bootstrap');
}

bootstrap();
