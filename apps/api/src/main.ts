import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { loadAuthConfig } from './auth/auth.config';

async function bootstrap() {
  const auth = loadAuthConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api');
  // Derrière Traefik, l'adresse du client est dans X-Forwarded-For (sert au frein anti-essais).
  if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.enableCors({
    origin: auth.allowedOrigins,
    credentials: true,
  });

  const port = Number(process.env.API_PORT || 4000);
  await app.listen(port, '0.0.0.0');
  Logger.log(`ViraleVideoApp API running on http://0.0.0.0:${port}/api`, 'Bootstrap');
}

bootstrap();
