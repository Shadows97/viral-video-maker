import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import {
  decryptSecret,
  DEFAULT_ROUTING_CONFIG,
  PipelineRoutingConfig,
  PipelineRoutingConfigSchema,
  projectEventsChannel,
  ProjectEventPayload,
  ProviderUsage,
} from '@virale/shared';

export const prisma = new PrismaClient();

export const redisConnection = {
  host: process.env.REDIS_HOST || 'redis',
  port: Number(process.env.REDIS_PORT || 6379),
};

const eventPub = new Redis(redisConnection);

export async function publishEvent(event: Omit<ProjectEventPayload, 'timestamp'>): Promise<void> {
  const payload: ProjectEventPayload = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  await eventPub.publish(projectEventsChannel(event.projectId), JSON.stringify(payload));
}

export async function getDecryptedProviderKey(providerName: string): Promise<string | undefined> {
  const normalized = providerName.trim().toLowerCase();
  const cred = await prisma.providerCredential.findUnique({
    where: { providerName: normalized },
  });
  if (!cred || !cred.isActive) return undefined;
  const masterKey = process.env.ENCRYPTION_MASTER_KEY;
  if (!masterKey) throw new Error('ENCRYPTION_MASTER_KEY manquant dans le worker.');
  return decryptSecret(
    {
      ciphertext: cred.encryptedApiKey,
      iv: cred.iv,
      authTag: cred.authTag,
    },
    masterKey,
  );
}

export async function resolveProjectRouting(projectId: string): Promise<{
  routing: PipelineRoutingConfig;
  appSetting: Awaited<ReturnType<typeof prisma.appSetting.findUnique>>;
}> {
  const [project, appSetting] = await Promise.all([
    prisma.project.findUniqueOrThrow({ where: { id: projectId } }),
    prisma.appSetting.findUnique({ where: { id: 'default' } }),
  ]);

  const baseRouting = appSetting?.defaultRoutingConfig
    ? PipelineRoutingConfigSchema.parse(appSetting.defaultRoutingConfig)
    : DEFAULT_ROUTING_CONFIG;

  const override = project.routingOverride
    ? PipelineRoutingConfigSchema.parse({
        ...baseRouting,
        ...(project.routingOverride as Record<string, unknown>),
      })
    : baseRouting;

  return { routing: override, appSetting };
}

export async function recordJobLog(params: {
  projectId: string;
  sceneId?: string;
  stage: string;
  usage: ProviderUsage;
  status?: 'SUCCESS' | 'FAILED' | 'FALLBACK';
  errorMessage?: string;
}): Promise<void> {
  await prisma.jobLog.create({
    data: {
      projectId: params.projectId,
      sceneId: params.sceneId ?? null,
      stage: params.stage,
      providerUsed: params.usage.provider,
      modelUsed: params.usage.model,
      tokensOrUnits: {
        inputTokens: params.usage.inputTokens,
        outputTokens: params.usage.outputTokens,
        imagesCount: params.usage.imagesCount,
        videoSeconds: params.usage.videoSeconds,
        audioCharacters: params.usage.audioCharacters,
      },
      costUsd: params.usage.costUsd,
      durationMs: params.usage.durationMs,
      status: params.status || 'SUCCESS',
      errorMessage: params.errorMessage ?? null,
    },
  });

  if (params.usage.costUsd > 0) {
    await prisma.project.update({
      where: { id: params.projectId },
      data: {
        estimatedCostUsd: {
          increment: params.usage.costUsd,
        },
      },
    });
  }
}

export async function closeWorkerConnections(): Promise<void> {
  await eventPub.quit();
  await prisma.$disconnect();
}
