import { execFile } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { BgmMood, BgmMoodEnum, DialogueLine, DialogueWordTimestamp, DIALOGUE_SCENES_FORMAT } from '@virale/shared';
import { synthesizeMoodBgm } from '../providers/implementations/render/bgm-synthesizer';
import { promisify } from 'util';
import { prisma, publishEvent, recordJobLog, resolveProjectRouting } from '../utils/db';
import { WorkerStorage } from '../utils/storage';
import { MontageScene, renderDialogueMontage } from './dialogue-montage';

const execFileAsync = promisify(execFile);

export async function renderDialogueProject(
  deps: { storage: WorkerStorage },
  projectId: string,
): Promise<void> {
  const workDir = mkdtempSync(join(tmpdir(), `virale-dialogue-${projectId}-`));
  const startedAt = Date.now();
  const progress = async (pct: number, message: string) => {
    await prisma.project.update({ where: { id: projectId }, data: { progressPct: pct } });
    await publishEvent({ projectId, type: 'PROGRESS', stage: 'EXPORT', status: 'RENDERING', progressPct: pct, message });
  };

  try {
    const project = await prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      include: { scenes: { orderBy: { order: 'asc' } } },
    });
    const { routing } = await resolveProjectRouting(projectId);
    await progress(40, 'Téléchargement des clips...');

    const scenes: MontageScene[] = [];
    for (const scene of project.scenes) {
      if (!scene.videoKey) throw new Error(`Scène ${scene.order} sans clip vidéo.`);
      const videoPath = join(workDir, `clip_${scene.order}.mp4`);
      await deps.storage.downloadToFile(scene.videoKey, videoPath);
      const words = Array.isArray(scene.wordTimestamps)
        ? (scene.wordTimestamps as unknown as DialogueWordTimestamp[]).filter((w) => typeof w.line === 'number')
        : [];
      scenes.push({
        videoPath,
        dialogues: Array.isArray(scene.dialogues) ? (scene.dialogues as unknown as DialogueLine[]) : [],
        words,
        verified: scene.qaStatus === 'PASSED',
        cardText: scene.cardTextFr,
        startFrameFromSec: scene.startFrameFromSec,
      });
    }

    let musicPath: string | undefined;
    if (project.musicAssetId) {
      const music = await prisma.musicAsset.findUnique({ where: { id: project.musicAssetId } });
      if (music) {
        musicPath = join(workDir, 'music.mp3');
        await deps.storage.downloadToFile(music.s3Key, musicPath);
      }
    }
    // Sans piste choisie, une musique tendue et rythmée plutôt que le silence (le piano lent casse le rythme).
    if (!musicPath) {
      const chosen = BgmMoodEnum.safeParse(project.bgmMood).data;
      const mood: BgmMood = !chosen || chosen === 'AUTO' || chosen === 'DRAMATIC_PIANO' ? 'TENSE_PULSE' : chosen;
      const raw = await synthesizeMoodBgm(workDir, DIALOGUE_SCENES_FORMAT.sceneCount * DIALOGUE_SCENES_FORMAT.clipSeconds, mood);
      // Le morceau généré est très faible : on le ramène au niveau d'une piste masterisée (-10 LUFS),
      // pour que le réglage de volume de la musique donne le même résultat qu'avec une vraie piste.
      musicPath = join(workDir, 'music.wav');
      await execFileAsync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', 'loudnorm=I=-10:TP=-1:LRA=11', '-ar', '48000', musicPath]);
    }

    const outputPath = join(workDir, 'final.mp4');
    const rendered = await renderDialogueMontage({
      scenes,
      hookTitle: project.hookTitleFr || project.title,
      hookKeyword: project.hookKeywordFr,
      endingCta: project.endingCtaText || DIALOGUE_SCENES_FORMAT.defaultEndingCta,
      musicPath,
      musicVolumeDb: routing.render.musicVolumeDb ?? -18,
      workDir,
      outputPath,
      onProgress: progress,
    });

    const finalKey = `projects/${projectId}/final/video-${Date.now()}.mp4`;
    await deps.storage.uploadFile(finalKey, outputPath, 'video/mp4');
    await recordJobLog({
      projectId,
      stage: 'RENDER',
      usage: { provider: 'ffmpeg-local', model: 'dialogue-montage', costUsd: 0, durationMs: Date.now() - startedAt },
    });
    await prisma.project.update({
      where: { id: projectId },
      data: {
        finalVideoKey: finalKey,
        finalDurationMs: rendered.durationMs,
        status: 'COMPLETED',
        currentStage: 'EXPORT',
        progressPct: 100,
        errorMessage: null,
      },
    });
    await publishEvent({
      projectId,
      type: 'PROJECT_UPDATED',
      stage: 'EXPORT',
      status: 'COMPLETED',
      progressPct: 100,
      message: `Vidéo finale prête (${(rendered.durationMs / 1000).toFixed(1)}s, 1080×1920 MP4) !`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.project.update({ where: { id: projectId }, data: { status: 'FAILED', errorMessage: message } });
    await publishEvent({ projectId, type: 'ERROR', stage: 'EXPORT', message });
    throw err;
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}
