import { Queue, Worker } from 'bullmq';
import { QUEUE_NAMES } from '@virale/shared';
import { createDefaultRegistry } from './providers/register-providers';
import { PipelineProcessors } from './processors';
import { closeWorkerConnections, prisma, redisConnection } from './utils/db';
import { WorkerStorage } from './utils/storage';

async function bootstrap() {
  const registry = createDefaultRegistry();
  const storage = new WorkerStorage();
  const processors = new PipelineProcessors(registry, storage);

  const imageConcurrency = Number(process.env.IMAGE_CONCURRENCY || 3);
  const videoConcurrency = Number(process.env.VIDEO_CONCURRENCY || 2);
  const renderConcurrency = Number(process.env.RENDER_CONCURRENCY || 1);

  const workers: Worker[] = [
    new Worker(
      QUEUE_NAMES.SCRIPT,
      async (job) => {
        if (job.name === 'generate-decision-sheet') {
          await processors.handleGenerateDecisionSheet(job.data.projectId);
        } else {
          await processors.handleGenerateScript(job.data.projectId);
        }
      },
      { connection: redisConnection, concurrency: 2 },
    ),
    new Worker(
      QUEUE_NAMES.CHARACTERS,
      async (job) => {
        if (job.name === 'regenerate-character-portrait') {
          await processors.handleRegenerateCharacterPortrait(job.data.projectId, job.data.characterId);
        } else if (job.name === 'draft-character-sheet-prompt') {
          await processors.handleDraftCharacterSheetPrompt(
            job.data.projectId,
            job.data.mode,
            job.data.characterStyleId,
            job.data.scenicBackdrop,
          );
        } else if (job.name === 'generate-character-sheet') {
          await processors.handleGenerateCharacterSheet(job.data.projectId);
        } else {
          await processors.handleProposeCharacters(job.data.projectId);
        }
      },
      { connection: redisConnection, concurrency: 2 },
    ),
    new Worker(
      QUEUE_NAMES.IMAGES,
      async (job) => {
        if (job.name === 'generate-project-images-ordered') {
          await processors.handleGenerateProjectImagesOrdered(job.data.projectId, job.data.sceneIds || []);
        } else {
          await processors.handleGenerateSceneImage(job.data.projectId, job.data.sceneId);
        }
      },
      { connection: redisConnection, concurrency: imageConcurrency },
    ),
    new Worker(
      QUEUE_NAMES.AUDIO,
      async (job) => {
        if (job.name === 'preview-character-voice') {
          await processors.handlePreviewCharacterVoice(
            job.data.projectId,
            job.data.characterId,
            job.data.sampleText,
          );
        } else {
          await processors.handleSynthesizeProjectAudio(job.data.projectId);
        }
      },
      { connection: redisConnection, concurrency: 2 },
    ),
    new Worker(
      QUEUE_NAMES.VIDEOS,
      async (job) => {
        if (job.name === 'animate-dialogue-chain') {
          await processors.handleAnimateDialogueChain(job.data.projectId, job.data.sceneIds || []);
        } else {
          await processors.handleAnimateScene(job.data.projectId, job.data.sceneId);
        }
      },
      // Un clip interrompu (redémarrage) échoue au lieu d'être rejoué, donc repayé.
      { connection: redisConnection, concurrency: videoConcurrency, maxStalledCount: 0 },
    ),
    new Worker(
      QUEUE_NAMES.RENDER,
      async (job) => {
        await processors.handleRenderProject(job.data.projectId);
      },
      { connection: redisConnection, concurrency: renderConcurrency },
    ),
    new Worker(
      QUEUE_NAMES.THUMBNAILS,
      async (job) => {
        if (job.name === 'regenerate-thumbnail') {
          await processors.handleRegenerateThumbnail(job.data.projectId, job.data.thumbnailId);
        } else if (job.name === 'rerender-thumbnail-overlay') {
          await processors.handleRerenderThumbnailOverlay(job.data.projectId, job.data.thumbnailId);
        } else if (job.name === 'render-scene1-thumbnail') {
          await processors.handleRenderScene1Thumbnail(job.data);
        } else {
          await processors.handleProposeThumbnails(job.data.projectId);
        }
      },
      { connection: redisConnection, concurrency: 2 },
    ),
    new Worker(
      QUEUE_NAMES.MAINTENANCE,
      async () => {
        const setting = await prisma.appSetting.findUnique({ where: { id: 'default' } });
        const days = setting?.retentionDays ?? Number(process.env.MEDIA_RETENTION_DAYS || 14);
        const deleted = await storage.purgeTempOlderThan(days);
        console.log(`[Maintenance] Purged ${deleted} temp media objects older than ${days} days.`);
      },
      { connection: redisConnection, concurrency: 1 },
    ),
  ];

  // Schedule daily storage retention cleanup
  const maintenanceQueue = new Queue(QUEUE_NAMES.MAINTENANCE, { connection: redisConnection });
  await maintenanceQueue.add(
    'purge-temp-media',
    {},
    {
      repeat: { pattern: '0 3 * * *' },
      jobId: 'daily-temp-purge',
    },
  );

  for (const w of workers) {
    w.on('failed', (job, err) => {
      // Chaîne interrompue (redémarrage) : libérer les scènes restées « en cours ».
      if (job?.name === 'animate-dialogue-chain') {
        void prisma.scene
          .updateMany({
            where: { id: { in: job.data.sceneIds || [] }, status: 'VIDEO_GENERATING' },
            data: { status: 'FAILED', errorLog: 'Génération interrompue : relancez ce clip.' },
          })
          .catch((e) => console.error('[Worker] Libération des scènes impossible :', e.message));
      }
      console.error(`[Worker:${w.name}] Job ${job?.id} (${job?.name}) failed:`, err.message);
    });
    w.on('completed', (job) => {
      console.log(`[Worker:${w.name}] Job ${job.id} (${job.name}) completed.`);
    });
  }

  console.log(
    `[ViraleWorker] Started (${workers.length} queues, img=${imageConcurrency}, vid=${videoConcurrency}, render=${renderConcurrency})`,
  );

  const shutdown = async () => {
    console.log('[ViraleWorker] Shutting down...');
    await Promise.all(workers.map((w) => w.close()));
    await maintenanceQueue.close();
    await closeWorkerConnections();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[ViraleWorker] Fatal startup error:', err);
  process.exit(1);
});
