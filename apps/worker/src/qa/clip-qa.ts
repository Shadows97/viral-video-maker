import { execFile } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';
import { z } from 'zod';
import { DialogueLine, estimateCostUsd } from '@virale/shared';
import { probeMediaDurationMs } from '../providers/implementations/tts/edge-tts.provider';
import { xaiVisionJson } from '../providers/implementations/xai/xai-client';

const execFileAsync = promisify(execFile);

export interface SpeechWindowInfo {
  hasAudio: boolean;
  totalDurationMs: number;
  speechStartMs: number;
  speechEndMs: number;
  activeSpeechMs: number;
}

export interface ClipQaResult {
  passed: boolean;
  score: number;
  issues: string[];
  retryHintEn?: string;
  internalCutsCount: number;
  costUsd: number;
  durationMs: number;
  modelUsed: string;
}

/**
 * Detects internal abrupt scene cuts inside a single AI video clip (e.g. unwanted whip-pan cuts or mid-clip jumps).
 */
export async function detectInternalSceneCuts(
  videoPath: string,
  durationMs?: number,
  sceneThreshold = 0.44,
): Promise<number[]> {
  const durSec = (durationMs ?? (await probeMediaDurationMs(videoPath))) / 1000;
  try {
    const { stderr } = await execFileAsync(
      'ffmpeg',
      [
        '-hide_banner',
        '-i',
        videoPath,
        '-vf',
        `select='gt(scene,${sceneThreshold})',showinfo`,
        '-an',
        '-f',
        'null',
        '-',
      ],
      { timeout: 45_000, maxBuffer: 10 * 1024 * 1024 },
    );

    const cutTimes: number[] = [];
    const regex = /pts_time:([0-9.]+)/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(stderr)) !== null) {
      const t = parseFloat(m[1]);
      // Ignore first 0.35s and tail 0.25s boundary frames
      if (Number.isFinite(t) && t > 0.35 && t < Math.max(0.6, durSec - 0.25)) {
        cutTimes.push(Math.round(t * 100) / 100);
      }
    }
    return cutTimes;
  } catch {
    return [];
  }
}

/**
 * Probes audio stream presence and exact active speech window using FFmpeg silencedetect.
 * Also powers HYBRID_LIPSYNC_TTS so fixed character TTS aligns onto the exact lip-sync speech window!
 */
export async function detectSpeechWindow(videoPath: string): Promise<SpeechWindowInfo> {
  const totalDurationMs = await probeMediaDurationMs(videoPath);
  try {
    const { stdout: streamsOut } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'a',
      '-show_entries',
      'stream=codec_type',
      '-of',
      'csv=p=0',
      videoPath,
    ]);
    if (!streamsOut.trim()) {
      return {
        hasAudio: false,
        totalDurationMs,
        speechStartMs: 0,
        speechEndMs: totalDurationMs,
        activeSpeechMs: 0,
      };
    }

    const { stderr } = await execFileAsync(
      'ffmpeg',
      [
        '-hide_banner',
        '-i',
        videoPath,
        '-vn',
        '-af',
        'silencedetect=noise=-36dB:d=0.3',
        '-f',
        'null',
        '-',
      ],
      { timeout: 30_000, maxBuffer: 5 * 1024 * 1024 },
    );

    const starts: number[] = [];
    const ends: number[] = [];
    for (const line of stderr.split(/\r?\n/)) {
      const sm = line.match(/silence_start:\s*([0-9.]+)/);
      if (sm) starts.push(parseFloat(sm[1]) * 1000);
      const em = line.match(/silence_end:\s*([0-9.]+)/);
      if (em) ends.push(parseFloat(em[1]) * 1000);
    }

    let silentMs = 0;
    for (let i = 0; i < starts.length; i++) {
      const s = starts[i];
      const e = i < ends.length ? ends[i] : totalDurationMs;
      if (e > s) silentMs += e - s;
    }

    const activeSpeechMs = Math.max(0, Math.round(totalDurationMs - silentMs));
    const speechStartMs =
      starts.length > 0 && starts[0] <= 120 && ends.length > 0
        ? Math.min(Math.round(ends[0]), Math.round(totalDurationMs * 0.45))
        : Math.min(180, Math.round(totalDurationMs * 0.05));
    const lastSilenceStart = starts.length > ends.length ? starts[starts.length - 1] : null;
    const speechEndMs =
      lastSilenceStart !== null && lastSilenceStart > speechStartMs + 400
        ? Math.round(lastSilenceStart)
        : Math.max(speechStartMs + 400, totalDurationMs - 120);

    return {
      hasAudio: true,
      totalDurationMs,
      speechStartMs,
      speechEndMs,
      activeSpeechMs,
    };
  } catch {
    return {
      hasAudio: false,
      totalDurationMs,
      speechStartMs: 150,
      speechEndMs: Math.max(500, totalDurationMs - 150),
      activeSpeechMs: totalDurationMs,
    };
  }
}

const VisionQaResponseSchema = z.object({
  identity_match: z.coerce.number().min(0).max(10).default(8),
  anatomy_ok: z.coerce.number().min(0).max(10).default(8),
  framing_ok: z.coerce.number().min(0).max(10).default(8),
  unexpected_subtitles_or_gibberish_text: z.boolean().optional().default(false),
  extra_hallucinated_characters: z.boolean().optional().default(false),
  motion_is_frozen_or_static: z.boolean().optional().default(false),
  overall_score: z.coerce.number().min(0).max(10).default(8),
  issues: z.array(z.string()).optional().default([]),
  retry_hint_en: z.string().optional().default(''),
});

export async function evaluateGeneratedClipQa(params: {
  videoBuffer: Buffer;
  startingImageBuffer: Buffer;
  sceneOrder: number;
  imagePrompt: string;
  motionPrompt: string;
  visibleCharacters: string[];
  dialogues: DialogueLine[];
  expectNativeSpeech: boolean;
  minScore: number;
  xaiApiKey?: string;
  visionModel?: string;
}): Promise<ClipQaResult> {
  const startedAt = Date.now();
  const workDir = mkdtempSync(join(tmpdir(), `virale-qa-${params.sceneOrder}-`));
  const issues: string[] = [];
  let costUsd = 0;
  let modelUsed = 'ffmpeg-probe';

  try {
    const clipPath = join(workDir, 'clip.mp4');
    writeFileSync(clipPath, params.videoBuffer);
    const durationMs = await probeMediaDurationMs(clipPath);

    // 1. Local FFmpeg scene-cut check
    const internalCuts = await detectInternalSceneCuts(clipPath, durationMs);
    if (internalCuts.length > 0) {
      issues.push(`Coupe caméra interne parasite détectée à ${internalCuts.join('s, ')}s`);
    }

    // 2. Local FFmpeg speech/audio check when native speech is expected
    if (params.expectNativeSpeech && params.dialogues.length > 0) {
      const speech = await detectSpeechWindow(clipPath);
      if (!speech.hasAudio || speech.activeSpeechMs < 350) {
        issues.push('Piste vocale native absente ou quasi muette malgré un dialogue attendu');
      }
    }

    // 3. Grok Vision 3-frame inspection (if xAI key is available)
    let visionScore = internalCuts.length > 0 ? 5.5 : 8.5;
    let retryHintEn =
      internalCuts.length > 0
        ? 'Keep strictly ONE continuous static/slow push-in camera shot without any camera cut or scene jump.'
        : '';

    if (params.xaiApiKey) {
      const visionModel = params.visionModel || 'grok-4.20-0309-non-reasoning';
      modelUsed = visionModel;
      const frameTimes = [0.15, 0.5, 0.85].map((r) =>
        Math.max(0.1, ((durationMs / 1000) * r)).toFixed(2),
      );
      const frameBuffers: Array<{ buffer: Buffer; mimeType: string }> = [
        { buffer: params.startingImageBuffer, mimeType: 'image/png' },
      ];

      for (let i = 0; i < frameTimes.length; i++) {
        const fp = join(workDir, `f_${i}.jpg`);
        try {
          await execFileAsync(
            'ffmpeg',
            [
              '-y',
              '-loglevel',
              'error',
              '-ss',
              frameTimes[i],
              '-i',
              clipPath,
              '-frames:v',
              '1',
              '-vf',
              'scale=384:-2',
              '-q:v',
              '5',
              fp,
            ],
            { timeout: 15_000 },
          );
          if (existsSync(fp)) {
            frameBuffers.push({ buffer: readFileSync(fp), mimeType: 'image/jpeg' });
          }
        } catch {
          // ignore frame extraction hiccup
        }
      }

      if (frameBuffers.length >= 3) {
        try {
          const speakers = params.dialogues.map((d) => d.speaker).join(', ') || 'None';
          const visRes = await xaiVisionJson({
            apiKey: params.xaiApiKey,
            model: visionModel,
            systemPrompt:
              'You are a strict Visual Quality Assurance supervisor for 9:16 3D animated short videos. Compare Image 1 (reference starting frame) against Images 2, 3, and 4 (extracted frames at 15%, 50%, 85% of the generated video clip). Return STRICT JSON.',
            userPrompt: `Scene #${params.sceneOrder}
Expected characters in frame: ${params.visibleCharacters.join(', ') || 'See Image 1'}
Active speaker(s): ${speakers}
Intended motion: ${params.motionPrompt}

Evaluate whether Images 2-4 stay faithful to Image 1 while actually executing the intended physical action.
IMPORTANT SCORING RULE: Dynamic physical motion, strong pose changes, expressive changing facial emotions, and collapsing/moving scenery (breaking planks, flying ice/snow, running, leaping) matching the intended motion ARE EXPECTED AND GOOD — do NOT penalize normal animation movement! Only deduct points for severe face/identity morphing, decapitated/cropped heads, hallucinated extra characters, unwanted gibberish text overlays, or a frozen/static clip that fails to animate the intended action.
Return JSON:
{
  "identity_match": 0-10,
  "anatomy_ok": 0-10,
  "framing_ok": 0-10,
  "unexpected_subtitles_or_gibberish_text": false,
  "extra_hallucinated_characters": false,
  "motion_is_frozen_or_static": false,
  "overall_score": 0-10,
  "issues": ["short French description of any real visual defect"],
  "retry_hint_en": "short English prompt instruction to fix the defect if overall_score < 7"
}`,
            images: frameBuffers,
          });

          costUsd += estimateCostUsd({
            model: visionModel,
            inputTokens: visRes.inputTokens,
            outputTokens: visRes.outputTokens,
          });

          const parsed = VisionQaResponseSchema.safeParse(visRes.json);
          if (parsed.success) {
            const v = parsed.data;
            visionScore = v.overall_score;
            if (internalCuts.length > 0) {
              visionScore = Math.min(visionScore, 5.5);
            }
            if (v.unexpected_subtitles_or_gibberish_text) {
              visionScore = Math.min(visionScore, 5.5);
              issues.push('Texte ou sous-titre parasite généré dans la vidéo');
            }
            if (v.extra_hallucinated_characters) {
              visionScore = Math.min(visionScore, 6.0);
              issues.push('Personnage supplémentaire non prévu apparu dans le plan');
            }
            if (v.motion_is_frozen_or_static) {
              visionScore = Math.min(visionScore, 5.5);
              issues.push('Clip trop figé ou action physique insuffisante');
              if (!retryHintEn) {
                retryHintEn = 'Ensure vigorous dynamic physical motion and environmental action from frame 1.';
              }
            }
            for (const iss of v.issues) {
              if (iss.trim() && !issues.includes(iss.trim())) {
                issues.push(iss.trim());
              }
            }
            if (v.retry_hint_en?.trim()) {
              retryHintEn = retryHintEn
                ? `${retryHintEn} ${v.retry_hint_en.trim()}`
                : v.retry_hint_en.trim();
            }
          }
        } catch (err) {
          console.warn(
            `[ClipQA] Vision check warning on scene ${params.sceneOrder}: ${err instanceof Error ? err.message : err}`,
          );
        }
      }
    }

    const finalScore = Math.round(visionScore * 10) / 10;
    const passed = finalScore >= params.minScore && internalCuts.length === 0;

    return {
      passed,
      score: finalScore,
      issues,
      retryHintEn: retryHintEn || undefined,
      internalCutsCount: internalCuts.length,
      costUsd,
      durationMs: Date.now() - startedAt,
      modelUsed,
    };
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}
