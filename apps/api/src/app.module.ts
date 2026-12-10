import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';
import { QueueModule } from './queue/queue.module';
import { CredentialsModule } from './credentials/credentials.module';
import { SettingsModule } from './settings/settings.module';
import { ResearchModule } from './research/research.module';
import { ProjectsModule } from './projects/projects.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    PrismaModule,
    StorageModule,
    QueueModule,
    CredentialsModule,
    SettingsModule,
    ResearchModule,
    ProjectsModule,
  ],
  controllers: [HealthController, AuthController],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
