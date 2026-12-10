import { Public } from './auth/auth.guard';
import { Controller, Get } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      service: 'virale-api',
      timestamp: new Date().toISOString(),
    };
  }
}
