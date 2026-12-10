/**
 * Clip d'une « scène dialoguée » : 15 s avec voix, vérifiés par transcription.
 * Chaque génération coûte environ 2 $ en 720p : ce module ne relance jamais sans contrôle
 * du plafond, et ne laisse jamais BullMQ rejouer la tâche (il ne lève pas d'erreur).
 */
import { execFile } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';
import {
  alignDialogue,
  buildDialogueClipPrompt,
  buildHandoffReframePrompt,
  handoffFramingEn,
  groundedNames as groundedNames_,
  clipHandoffSec,
  DialogueAlignment,
  DialogueClipPromptInput,
  DialogueLine,
  DialogueWordTimestamp,
  DIALOGUE_SCENES_FORMAT,
  estimateCostUsd,
  MediaAsset,
  planContinuation,
  ReferenceImageInput,
  spreadDialogueTimings,
  VideoResolution,
  VisualBible,
} from '@virale/shared';
import { ProviderRegistry } from '../providers/provider-registry';
import { probeMediaDurationMs } from '../providers/implementations/tts/edge-tts.provider';
import { xaiTranscribe } from '../providers/implementations/xai/xai-stt';
import { detectInternalSceneCuts, detectSpeechWindow } from '../qa/clip-qa';
import { gapIssues, lastSpokenSec } from './dialogue-montage';
import { getDecryptedProviderKey, prisma, publishEvent, recordJobLog, resolveProjectRouting } from '../utils/db';
import { WorkerStorage } from '../utils/storage';

const execFileAsync = promisify(execFile);

/** Seul modèle testé avec image de départ + fiche de référence sur 15 s. */
const DIALOGUE_VIDEO_MODEL = 'grok-imagine-video-1.5';

/** Dépense engagée par des générations en cours (plusieurs scènes en parallèle). */
const reservedSpend = new Map<string, number>();

function reserve(projectId: string, amount: number): void {
  reservedSpend.set(projectId, Math.max(0, (reservedSpend.get(projectId) || 0) + amount));
}

async function videoSpendUsd(projectId: string): Promise<number> {
  const agg = await prisma.jobLog.aggregate({
    where: { projectId, stage: { in: ['VIDEO', 'VIDEO_QA'] } },
    _sum: { costUsd: true },
  });
  return (agg._sum.costUsd ?? 0) + (reservedSpend.get(projectId) || 0);
}

function normalizeName(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
}

function mimeFor(key: string): string {
  return key.endsWith('.jpg') || key.endsWith('.jpeg') ? 'image/jpeg' : 'image/png';
}

function sniffMime(buffer: Buffer): string {
  return buffer[0] === 0x89 && buffer[1] === 0x50 ? 'image/png' : 'image/jpeg';
}

interface Take {
  asset: MediaAsset;
  alignment: DialogueAlignment | null;
  words: DialogueWordTimestamp[];
  issues: string[];
}

/** Une prise vérifiée et correcte vaut mieux qu'une prise non vérifiée, elle-même mieux qu'une ratée. */
function takeRank(take: Take): number {
  if (!take.alignment) return 100;
  return (take.alignment.critical ? 0 : 200) + take.alignment.score;
}

async function inspectTake(params: {
  asset: MediaAsset;
  dialogues: DialogueLine[];
  names: string[];
  apiKey: string;
  projectId: string;
  sceneId: string;
}): Promise<Take> {
  const workDir = mkdtempSync(join(tmpdir(), 'virale-take-'));
  try {
    const videoPath = join(workDir, 'take.mp4');
    writeFileSync(videoPath, params.asset.buffer);
    const durationSec = (await probeMediaDurationMs(videoPath)) / 1000;
    const cuts = await detectInternalSceneCuts(videoPath, durationSec * 1000);
    const cutIssues = cuts.length > 0 ? [`Changement de plan détecté à ${cuts[0].toFixed(1)} s.`] : [];

    try {
      const wavPath = join(workDir, 'take.wav');
      await execFileAsync('ffmpeg', [
        '-y', '-loglevel', 'error', '-i', videoPath, '-vn', '-ac', '1', '-ar', '16000', wavPath,
      ]);
      const startedAt = Date.now();
      const transcript = await xaiTranscribe({
        apiKey: params.apiKey,
        audio: readFileSync(wavPath),
        keyterms: params.names,
      });
      await recordJobLog({
        projectId: params.projectId,
        sceneId: params.sceneId,
        stage: 'VIDEO_QA',
        usage: {
          provider: 'xai',
          model: 'xai-stt',
          costUsd: transcript.costUsd,
          durationMs: Date.now() - startedAt,
        },
      });
      const alignment = alignDialogue(params.dialogues, transcript.words, durationSec);
      return {
        asset: params.asset,
        alignment,
        words: alignment.words,
        issues: [...alignment.issues, ...gapIssues(alignment.words), ...cutIssues],
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(`[DialogueScene] Transcription impossible : ${reason}`);
      const speech = await detectSpeechWindow(videoPath);
      return {
        asset: params.asset,
        alignment: null,
        words: speech.hasAudio
          ? spreadDialogueTimings(params.dialogues, speech.speechStartMs / 1000, speech.speechEndMs / 1000)
          : [],
        issues: [
          speech.hasAudio
            ? 'Dialogue non vérifié (transcription indisponible) : sous-titres approximatifs, écoutez le clip.'
            : 'Le clip n’a pas de son.',
          ...cutIssues,
        ],
      };
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

/** Dernière image montée du clip précédent, si la scène doit s'y raccorder. */
async function previousClipFrame(
  storage: WorkerStorage,
  previous: { videoKey: string | null; wordTimestamps: unknown; qaStatus: string },
): Promise<{ buffer: Buffer; atSec: number }> {
  const workDir = mkdtempSync(join(tmpdir(), 'virale-handoff-'));
  try {
    const videoPath = join(workDir, 'previous.mp4');
    const framePath = join(workDir, 'frame.jpg');
    await storage.downloadToFile(previous.videoKey!, videoPath);
    const durationSec = (await probeMediaDurationMs(videoPath)) / 1000;
    const words = Array.isArray(previous.wordTimestamps)
      ? (previous.wordTimestamps as unknown as DialogueWordTimestamp[])
      : [];
    const atSec = clipHandoffSec(
      await lastSpokenSec(videoPath, words, previous.qaStatus === 'PASSED'),
      durationSec,
    );
    // Dernière image avant la coupe : ffmpeg rend la première image à partir du point demandé,
    // d'où 50 ms de recul (plus d'une image à 24 comme à 30 i/s, sans atteindre la coupe).
    const seekSec = Math.max(0, Math.min(atSec - 0.05, durationSec - 0.1));
    await execFileAsync('ffmpeg', [
      '-y', '-loglevel', 'error', '-ss', seekSec.toFixed(3), '-i', videoPath, '-frames:v', '1', '-q:v', '2', framePath,
    ]);
    return { buffer: readFileSync(framePath), atSec };
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

/**
 * Le clip raccordé garde l'instant mais pas le cadrage : on retouche la dernière image
 * en un nouvel angle (environ 0,04 $). En cas d'échec, on garde l'image brute.
 */
async function reframeHandoff(params: {
  deps: { registry: ProviderRegistry; storage: WorkerStorage };
  projectId: string;
  sceneId: string;
  order: number;
  frame: Buffer;
  sheetKey: string | null;
  firstSpeaker: string | undefined;
  imageRoute: { provider: string; model?: string } | undefined;
}): Promise<Buffer> {
  const route = params.imageRoute ?? { provider: 'xai' };
  try {
    const apiKey = await getDecryptedProviderKey(route.provider);
    if (!apiKey) throw new Error('clé API image manquante');
    const referenceImages: ReferenceImageInput[] = [
      { label: 'last frame of the previous shot (the exact instant to re-shoot)', buffer: params.frame, mimeType: 'image/jpeg' },
    ];
    if (params.sheetKey) {
      referenceImages.push({
        label: 'character reference sheet',
        buffer: await params.deps.storage.downloadBuffer(params.sheetKey),
        mimeType: mimeFor(params.sheetKey),
      });
    }
    const res = await params.deps.registry.getImage(route.provider).generateImage(
      {
        prompt: buildHandoffReframePrompt({
          framingEn: handoffFramingEn(params.order, params.firstSpeaker),
          hasSheet: referenceImages.length > 1,
        }),
        referenceImages,
        aspectRatio: '9:16',
        editOnly: true,
      },
      { apiKey, model: route.model },
    );
    await recordJobLog({ projectId: params.projectId, sceneId: params.sceneId, stage: 'IMAGE', usage: res.usage });
    await params.deps.storage.uploadBuffer(
      `projects/${params.projectId}/scenes/${params.order}/start-angle-${Date.now()}.${res.data.extension}`,
      res.data.buffer,
      res.data.mimeType,
    );
    return res.data.buffer;
  } catch (err) {
    console.warn(
      `[DialogueScene] Scène ${params.order} : nouvel angle impossible (${err instanceof Error ? err.message : err}), départ sur la dernière image.`,
    );
    return params.frame;
  }
}

export async function animateDialogueScene(
  deps: { registry: ProviderRegistry; storage: WorkerStorage },
  projectId: string,
  sceneId: string,
): Promise<void> {
  const [project, scene] = await Promise.all([
    prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      include: { characters: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }] } },
    }),
    prisma.scene.findUniqueOrThrow({ where: { id: sceneId } }),
  ]);

  try {
    if (!scene.imageKey) throw new Error('Image de départ manquante.');
    const dialogues = (Array.isArray(scene.dialogues) ? (scene.dialogues as unknown as DialogueLine[]) : []).filter(
      (d) => d.line_fr?.trim(),
    );
    if (dialogues.length === 0) throw new Error('Aucune réplique dans cette scène.');

    const { routing } = await resolveProjectRouting(projectId);
    if (routing.video.provider !== 'xai') {
      throw new Error(
        'Les scènes dialoguées exigent le moteur vidéo xAI (voix et lèvres synchronisées). Changez le moteur vidéo du projet.',
      );
    }
    const apiKey = await getDecryptedProviderKey('xai');
    if (!apiKey) throw new Error('Clé API xAI manquante.');
    const provider = deps.registry.getVideo('xai');

    // Raccord avec la scène précédente : ceux qui restent à l'écran sans parler sont déclarés aussi.
    const siblings = await prisma.scene.findMany({ where: { projectId }, orderBy: { order: 'asc' } });
    const continuation = planContinuation(siblings, scene.order);
    const previous = siblings.find((s) => s.order === scene.order - 1);
    const handoff =
      continuation.fromPrevious && previous?.videoKey
        ? await previousClipFrame(deps.storage, previous)
        : null;
    const silentNames = handoff ? continuation.silentNames : [];

    const wanted = new Set(
      [
        ...(Array.isArray(scene.charactersInScene) ? (scene.charactersInScene as string[]) : []),
        ...dialogues.map((d) => d.speaker),
        ...silentNames,
      ].map(normalizeName),
    );
    const selected = project.characters.filter((c) => c.isSelected);
    const pool = selected.length > 0 ? selected : project.characters;
    const inScene = pool.filter((c) => wanted.has(normalizeName(c.name)));
    const names = Array.from(new Set([...inScene.map((c) => c.name), ...dialogues.map((d) => d.speaker.trim())]));
    const characters = names.map((name) => {
      const c = inScene.find((x) => normalizeName(x.name) === normalizeName(name));
      return {
        name,
        descriptionEn: (c?.consistencyTokensEn || c?.visualDescriptionEn || 'as shown in the start image').slice(0, 320),
        voiceEn: c?.vocalProfileEn?.trim() || undefined,
      };
    });

    // Ceux qui sont à terre au départ (fin écrite du clip précédent en cas de raccord) y restent.
    const groundedNames = groundedNames_(
      scene.continueFromPrevious && previous ? previous.endStateEn : scene.startStateEn,
      scene.endStateEn,
      names,
    );

    const imageBuffer = handoff
      ? await reframeHandoff({
          deps,
          projectId,
          sceneId,
          order: scene.order,
          frame: handoff.buffer,
          sheetKey: project.characterSheetMode !== 'INDIVIDUAL_PORTRAITS' ? project.characterSheetImageKey : null,
          firstSpeaker: dialogues[0]?.speaker,
          imageRoute: routing.image,
        })
      : await deps.storage.downloadBuffer(scene.imageKey);
    const imageMimeType = handoff ? sniffMime(imageBuffer) : mimeFor(scene.imageKey);
    const referenceImages: ReferenceImageInput[] = [];
    let reference: DialogueClipPromptInput['reference'] = { kind: 'none' };
    if (project.characterSheetImageKey && project.characterSheetMode !== 'INDIVIDUAL_PORTRAITS') {
      referenceImages.push({
        label: 'character sheet',
        buffer: await deps.storage.downloadBuffer(project.characterSheetImageKey),
        mimeType: mimeFor(project.characterSheetImageKey),
      });
      reference = { kind: 'sheet' };
    } else {
      for (const c of inScene.filter((x) => x.imageKey).slice(0, DIALOGUE_SCENES_FORMAT.maxCharacters)) {
        referenceImages.push({
          label: c.name,
          buffer: await deps.storage.downloadBuffer(c.imageKey!),
          mimeType: mimeFor(c.imageKey!),
        });
      }
      if (referenceImages.length > 0) {
        reference = { kind: 'portraits', names: referenceImages.map((r) => r.label) };
      }
    }

    // Pas de direction artistique ici : elle décrit des costumes et accessoires (lunettes, capes...)
    // que le modèle ajoutait en cours de clip. Le style vient de l'image de départ.
    const visualBible = (project.visualBible as VisualBible | null) || null;
    const styleEn = [
      'Same rendering style as <IMAGE_0>',
      visualBible?.color_palette,
      visualBible?.lighting,
    ]
      .filter(Boolean)
      .join(', ');

    const resolution: VideoResolution = project.videoResolution === '480p' ? '480p' : '720p';
    const clipEstimate = estimateCostUsd({
      model: DIALOGUE_VIDEO_MODEL,
      videoSeconds: DIALOGUE_SCENES_FORMAT.clipSeconds,
      resolution,
      inputImagesCount: 1 + referenceImages.length,
    });
    const budget = project.videoBudgetUsd;
    const maxTakes =
      project.qaEnabled === false || project.qaMaxAutoRetries === 0 ? 1 : DIALOGUE_SCENES_FORMAT.maxClipAttempts;

    let best: Take | null = null;
    let takes = 0;
    let retryNoteEn: string | undefined;
    let budgetStopped = false;

    while (takes < maxTakes) {
      const spent = await videoSpendUsd(projectId);
      if (spent + clipEstimate > budget + 0.001) {
        budgetStopped = true;
        break;
      }
      reserve(projectId, clipEstimate);
      takes += 1;
      let asset: MediaAsset;
      try {
        const result = await provider.animateScene(
          {
            imageBuffer,
            imageMimeType,
            motionPrompt: scene.motionPrompt,
            durationSec: DIALOGUE_SCENES_FORMAT.clipSeconds,
            aspectRatio: '9:16',
            resolution,
            sceneIndex: scene.order,
            dialogues,
            generateNativeAudio: true,
            referenceImages,
            promptOverride: buildDialogueClipPrompt({
              characters,
              dialogues,
              // Raccord : l'image fait foi, un état écrit à l'avance la contredirait.
              startStateEn: handoff ? undefined : scene.startStateEn || undefined,
              endStateEn: scene.endStateEn || undefined,
              groundedNames,
              cameraEn: scene.motionPrompt,
              styleEn,
              ambientEn: scene.sfxEn || undefined,
              reference,
              retryNoteEn,
            }),
          },
          { apiKey, model: DIALOGUE_VIDEO_MODEL },
        );
        await recordJobLog({ projectId, sceneId, stage: 'VIDEO', usage: result.usage });
        asset = result.data;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        // Un clip abandonné après son envoi est probablement facturé : on le compte.
        if (/timeout polling/i.test(message)) {
          await recordJobLog({
            projectId,
            sceneId,
            stage: 'VIDEO',
            status: 'FAILED',
            errorMessage: message,
            usage: { provider: 'xai', model: DIALOGUE_VIDEO_MODEL, costUsd: clipEstimate, durationMs: 0 },
          });
        }
        if (!best) throw err;
        console.warn(`[DialogueScene] Scène ${scene.order} : deuxième prise impossible (${message}).`);
        break;
      } finally {
        reserve(projectId, -clipEstimate);
      }

      const take = await inspectTake({ asset, dialogues, names, apiKey, projectId, sceneId });
      if (!best || takeRank(take) >= takeRank(best)) best = take;

      // Sans transcription, rien ne justifie de payer une seconde prise.
      if (!take.alignment || !take.alignment.critical || takes >= maxTakes) break;

      retryNoteEn = take.alignment.retryNoteEn;
      await publishEvent({
        projectId,
        type: 'SCENE_UPDATED',
        stage: 'VIDEOS',
        entityId: sceneId,
        status: 'GENERATING',
        message: `Scène ${scene.order} : ${take.issues[0] || 'dialogue raté'} Deuxième prise...`,
      });
    }

    if (!best) {
      const spent = await videoSpendUsd(projectId);
      throw new Error(
        `Plafond de dépense atteint : ${spent.toFixed(2)} $ déjà engagés sur ${budget.toFixed(2)} $, et un clip coûte environ ${clipEstimate.toFixed(2)} $. Augmentez le plafond pour continuer.`,
      );
    }

    const failedDialogue = !best.alignment || best.alignment.critical;
    const issues = [...best.issues];
    if (budgetStopped && failedDialogue) issues.push('Pas de seconde prise : plafond de dépense atteint.');

    const key = `projects/${projectId}/scenes/${scene.order}/video-${Date.now()}.${best.asset.extension}`;
    await deps.storage.uploadBuffer(key, best.asset.buffer, best.asset.mimeType);
    await prisma.scene.update({
      where: { id: sceneId },
      data: {
        videoKey: key,
        videoMode: 'AI',
        status: 'VIDEO_READY',
        qaStatus: failedDialogue ? 'WARN' : 'PASSED',
        qaScore: best.alignment ? best.alignment.score : null,
        qaIssues: issues,
        videoAttempts: takes,
        startFrameFromSec: handoff?.atSec ?? null,
        wordTimestamps: best.words as unknown as object[],
        errorLog: null,
      },
    });

    // Le clip suivant partait de l'ancienne fin : il ne raccorde plus.
    await prisma.scene.updateMany({
      where: { projectId, order: scene.order + 1, startFrameFromSec: { not: null } },
      data: {
        startFrameFromSec: null,
        qaStatus: 'WARN',
        qaIssues: ['Le clip précédent a été refait : celui-ci ne raccorde plus, régénérez-le.'],
      },
    });

    const allScenes = await prisma.scene.findMany({ where: { projectId } });
    const readyCount = allScenes.filter((s) => Boolean(s.videoKey)).length;
    const pct = Math.round((readyCount / Math.max(allScenes.length, 1)) * 100);
    await prisma.project.update({
      where: { id: projectId },
      data: readyCount === allScenes.length ? { status: 'VIDEOS_READY', progressPct: 100 } : { progressPct: pct },
    });
    await publishEvent({
      projectId,
      type: 'SCENE_UPDATED',
      stage: 'VIDEOS',
      entityId: sceneId,
      status: 'VIDEO_READY',
      progressPct: pct,
      message: failedDialogue
        ? `Clip scène ${scene.order} gardé mais à vérifier : ${issues[0] || 'dialogue non conforme'}`
        : `Clip scène ${scene.order}/${allScenes.length} prêt, dialogue vérifié.`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[DialogueScene] Scène ${scene.order} : ${message}`);
    await prisma.scene.update({ where: { id: sceneId }, data: { status: 'FAILED', errorLog: message } });
    await publishEvent({
      projectId,
      type: 'SCENE_UPDATED',
      stage: 'VIDEOS',
      entityId: sceneId,
      status: 'FAILED',
      message: `Échec vidéo scène ${scene.order}: ${message}`,
    });
  }
}
