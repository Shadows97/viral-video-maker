import { execFile, spawn } from 'child_process';
import { existsSync, statSync, writeFileSync } from 'fs';
import { join } from 'path';
import { promisify } from 'util';
import {
  IRenderProvider,
  ProviderResult,
  RenderedVideoAsset,
  RenderRequest,
  Scene1ThumbnailRequest,
  ThumbnailOverlayRequest,
  WordTimestamp,
} from '@virale/shared';
import { probeMediaDurationMs } from '../tts/edge-tts.provider';
import {
  buildTikTokAssSubtitles,
  EndingCtaBanner,
  mergeFrenchPunctuationTokens,
} from './ass-subtitle.builder';
import {
  BgmTensionCues,
  buildBgmTensionVolumeFilter,
  synthesizeMoodBgm,
} from './bgm-synthesizer';
import { detectSpeechWindow } from '../../../qa/clip-qa';

const execFileAsync = promisify(execFile);

function runFfmpegWithProgress(
  args: string[],
  options: {
    cwd: string;
    timeoutMs: number;
    totalDurationMs: number;
    onRatio?: (ratio: number) => Promise<void> | void;
  },
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-progress', 'pipe:1', '-nostats', ...args], {
      cwd: options.cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderrTail = '';
    let stdoutBuf = '';
    let lastEmitAt = 0;
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGKILL');
        reject(new Error(`Timeout FFmpeg après ${Math.round(options.timeoutMs / 1000)}s.`));
      }
    }, options.timeoutMs);

    child.stderr.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString('utf8')).slice(-4000);
    });

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBuf += chunk.toString('utf8');
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() || '';
      for (const line of lines) {
        const match = line.match(/^out_time_us=(-?\d+)/);
        if (match && options.totalDurationMs > 0 && options.onRatio) {
          const us = Number(match[1]);
          if (Number.isFinite(us) && us > 0) {
            const now = Date.now();
            if (now - lastEmitAt >= 2000) {
              lastEmitAt = now;
              const ratio = Math.max(0, Math.min(0.99, us / 1000 / options.totalDurationMs));
              Promise.resolve(options.onRatio(ratio)).catch(() => undefined);
            }
          }
        }
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`FFmpeg exited with code ${code}: ${stderrTail.trim()}`));
      }
    });
  });
}

async function hasAudioStream(filePath: string): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'a',
      '-show_entries',
      'stream=codec_type',
      '-of',
      'csv=p=0',
      filePath,
    ]);
    return stdout.trim().length > 0;
  } catch {
    return false;
  }
}

function interpolateWordsAcrossClip(text: string, clipDurationMs: number): WordTimestamp[] {
  const rawTokens = text
    .replace(/[\u00A0\u202F]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => ({ word, startMs: 0, endMs: 100 }));
  const words = mergeFrenchPunctuationTokens(rawTokens).map((t) => t.word);
  if (words.length === 0) return [];
  const leadPad = Math.min(250, Math.round(clipDurationMs * 0.06));
  const tailPad = Math.min(250, Math.round(clipDurationMs * 0.06));
  const activeSpan = Math.max(400, clipDurationMs - leadPad - tailPad);
  const weights = words.map((w) => Math.max(w.replace(/[^\p{L}\p{N}]/gu, '').length, 2));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let cursor = leadPad;
  return words.map((word, idx) => {
    const seg = (activeSpan * weights[idx]) / totalWeight;
    const item = {
      word,
      startMs: Math.round(cursor),
      endMs: Math.round(cursor + seg),
    };
    cursor += seg;
    return item;
  });
}

function wrapOverlayText(text: string, maxCharsPerLine = 16): string {
  const words = text.trim().toUpperCase().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current + ' ' + word).length <= maxCharsPerLine) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3).join('\n');
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, '\u2019')
    .replace(/%/g, '\\%');
}

function findBoldFont(): string | null {
  const candidates = [
    '/usr/share/fonts/truetype/anton/Anton-Regular.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    'C:/Windows/Fonts/impact.ttf',
    'C:/Windows/Fonts/arialbd.ttf',
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

export class FfmpegRenderProvider implements IRenderProvider {
  readonly name = 'ffmpeg-local';

  async renderTimeline(req: RenderRequest): Promise<ProviderResult<RenderedVideoAsset>> {
    const startedAt = Date.now();
    if (req.scenes.length === 0) {
      throw new Error('Aucune scène fournie pour le montage final.');
    }

    const workDir = req.workDir;
    const normalizedClips: string[] = [];
    const normalizedAudios: string[] = [];
    const globalWords: WordTimestamp[] = [];
    let cumulativeMs = 0;
    let lastSceneStartMs = 0;
    let tensionStartSec: number | undefined;
    let twistSec: number | undefined;
    let climaxSec: number | undefined;

    // 0. Measure raw total duration & compute safe silence-trimming budget (never dropping below 61.5s monetization threshold)
    const MIN_MONETIZATION_MS = 61_500;
    const rawClipDursMs: number[] = [];
    let rawTotalMs = 0;
    for (const sc of req.scenes) {
      const dur =
        sc.useNativeAudio || sc.useHybridVoiceOverlay || !sc.audioDurationMs
          ? await probeMediaDurationMs(sc.videoPath)
          : sc.audioDurationMs;
      rawClipDursMs.push(dur);
      rawTotalMs += dur;
    }
    let spareTrimBudgetMs =
      req.trimSilences !== false && rawTotalMs > MIN_MONETIZATION_MS
        ? rawTotalMs - MIN_MONETIZATION_MS
        : 0;

    // 1. Normalize each scene clip + audio (supports TTS, Hybrid Lip-Sync TTS, STS, Native Audio + FADE_BLACK + smart silence trim!)
    let prevEndedWithFadeBlack = false;
    for (let idx = 0; idx < req.scenes.length; idx++) {
      const scene = req.scenes[idx];
      const clipDurationMs = rawClipDursMs[idx];
      const clipHasNativeAudio =
        scene.useNativeAudio || scene.useHybridVoiceOverlay
          ? await hasAudioStream(scene.videoPath)
          : false;

      const normClip = join(workDir, `norm_scene_${scene.order}.mp4`);
      const normAudio = join(workDir, `norm_audio_${scene.order}.wav`);

      const fadeBlackOut = scene.transitionOut === 'FADE_BLACK';
      const fadeInFilter = prevEndedWithFadeBlack ? ',fade=t=in:st=0:d=0.30' : '';

      let sceneDurationMs: number;
      let sceneWords: WordTimestamp[] = scene.words || [];

      if (scene.useHybridVoiceOverlay && scene.audioPath && scene.audioDurationMs) {
        // HYBRID_LIPSYNC_TTS: keep 1.0x AI video lip-sync speed, align fixed character TTS onto active speech window!
        sceneDurationMs = Math.max(clipDurationMs, scene.audioDurationMs + 250);
        const targetSec = Math.max(0.5, sceneDurationMs / 1000);
        const clipSec = Math.max(0.5, clipDurationMs / 1000);
        const videoRatio = targetSec / clipSec;
        const fadeOutFilter =
          fadeBlackOut && targetSec > 0.8
            ? `,fade=t=out:st=${(targetSec - 0.35).toFixed(3)}:d=0.35`
            : '';

        const vf = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920${
          videoRatio > 1.02 && videoRatio <= 1.35 ? `,setpts=${videoRatio.toFixed(4)}*PTS` : ''
        },fps=30${fadeInFilter}${fadeOutFilter},format=yuv420p`;

        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-loglevel',
            'warning',
            '-i',
            scene.videoPath,
            '-t',
            targetSec.toFixed(3),
            '-an',
            '-vf',
            vf,
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-crf',
            '18',
            '-pix_fmt',
            'yuv420p',
            normClip,
          ],
          { timeout: 180_000 },
        );

        const speechWin = clipHasNativeAudio
          ? await detectSpeechWindow(scene.videoPath)
          : { speechStartMs: 120, speechEndMs: Math.max(600, sceneDurationMs - 120) };
        const windowSpanMs = Math.max(500, speechWin.speechEndMs - speechWin.speechStartMs);
        const rawTempo = scene.audioDurationMs / windowSpanMs;
        const tempo = Math.max(0.86, Math.min(1.18, rawTempo));
        const delayMs = Math.max(0, Math.min(600, speechWin.speechStartMs));
        const afadeOut =
          fadeBlackOut && targetSec > 0.8
            ? `,afade=t=out:st=${(targetSec - 0.35).toFixed(3)}:d=0.35`
            : '';

        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-loglevel',
            'warning',
            '-i',
            scene.audioPath,
            '-af',
            `atempo=${tempo.toFixed(3)},adelay=${delayMs}|${delayMs},apad=whole_dur=${targetSec.toFixed(3)}${afadeOut}`,
            '-ar',
            '48000',
            '-ac',
            '2',
            '-t',
            targetSec.toFixed(3),
            normAudio,
          ],
          { timeout: 60_000 },
        );

        sceneWords = (scene.words || []).map((w) => ({
          word: w.word,
          startMs: delayMs + Math.round(w.startMs / tempo),
          endMs: delayMs + Math.round(w.endMs / tempo),
        }));
      } else if (clipHasNativeAudio && scene.useNativeAudio) {
        // NATIVE_VIDEO / NATIVE_LIPSYNC_STS mode: keep 1.0x lip-sync speed, optionally trim leading/trailing dead air while preserving >= 61.5s total!
        let clipStartSec = 0;
        let trimmedDurMs = clipDurationMs;
        if (spareTrimBudgetMs > 300 && clipDurationMs > 2800 && !(scene.audioPath && existsSync(scene.audioPath))) {
          const sw = await detectSpeechWindow(scene.videoPath);
          if (sw.hasAudio && sw.activeSpeechMs >= 500) {
            const leadCutMs = sw.speechStartMs > 420 ? Math.min(450, sw.speechStartMs - 150) : 0;
            const rawTailSilence = clipDurationMs - sw.speechEndMs;
            const tailCutMs = rawTailSilence > 450 ? Math.min(500, rawTailSilence - 150) : 0;
            const totalWantedTrim = Math.min(
              spareTrimBudgetMs,
              Math.max(0, Math.min(leadCutMs + tailCutMs, clipDurationMs - 2500)),
            );
            if (totalWantedTrim > 150) {
              const actualLead = Math.min(leadCutMs, totalWantedTrim);
              clipStartSec = Math.round(actualLead) / 1000;
              trimmedDurMs = clipDurationMs - totalWantedTrim;
              spareTrimBudgetMs -= totalWantedTrim;
            }
          }
        }

        sceneDurationMs = trimmedDurMs;
        const targetSec = Math.max(0.5, sceneDurationMs / 1000);
        const fadeOutFilter =
          fadeBlackOut && targetSec > 0.8
            ? `,fade=t=out:st=${(targetSec - 0.35).toFixed(3)}:d=0.35`
            : '';
        const afadeOut =
          fadeBlackOut && targetSec > 0.8
            ? `,afade=t=out:st=${(targetSec - 0.35).toFixed(3)}:d=0.35`
            : '';

        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-loglevel',
            'warning',
            ...(clipStartSec > 0 ? ['-ss', clipStartSec.toFixed(3)] : []),
            '-i',
            scene.videoPath,
            '-t',
            targetSec.toFixed(3),
            '-an',
            '-vf',
            `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30${fadeInFilter}${fadeOutFilter},format=yuv420p`,
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-crf',
            '18',
            '-pix_fmt',
            'yuv420p',
            normClip,
          ],
          { timeout: 180_000 },
        );

        // If STS converted audio is provided in scene.audioPath, use it; otherwise extract native audio
        const hasStsAudio = Boolean(scene.audioPath && existsSync(scene.audioPath));
        const audioSource = hasStsAudio ? scene.audioPath! : scene.videoPath;
        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-loglevel',
            'warning',
            ...(!hasStsAudio && clipStartSec > 0 ? ['-ss', clipStartSec.toFixed(3)] : []),
            '-i',
            audioSource,
            '-vn',
            ...(afadeOut ? ['-af', afadeOut.slice(1)] : []),
            '-ar',
            '48000',
            '-ac',
            '2',
            '-t',
            targetSec.toFixed(3),
            normAudio,
          ],
          { timeout: 60_000 },
        );

        const spokenText =
          scene.dialogues && scene.dialogues.length > 0
            ? scene.dialogues.map((d) => d.line_fr.trim()).filter(Boolean).join(' ')
            : scene.narrationText || '';
        if (spokenText.trim()) {
          sceneWords = interpolateWordsAcrossClip(spokenText, sceneDurationMs);
        }
      } else {
        // TTS mode (SINGLE_TTS or MULTI_VOICE_TTS or fallback if clip has no native audio)
        if (!scene.audioPath || !scene.audioDurationMs) {
          throw new Error(`Scène ${scene.order}: piste audio TTS manquante.`);
        }
        sceneDurationMs = scene.audioDurationMs;
        const targetSec = Math.max(0.5, sceneDurationMs / 1000);
        const clipSec = Math.max(0.5, clipDurationMs / 1000);
        const ratio = targetSec / clipSec;
        const fadeOutFilter =
          fadeBlackOut && targetSec > 0.8
            ? `,fade=t=out:st=${(targetSec - 0.35).toFixed(3)}:d=0.35`
            : '';
        const afadeOut =
          fadeBlackOut && targetSec > 0.8
            ? `,afade=t=out:st=${(targetSec - 0.35).toFixed(3)}:d=0.35`
            : '';

        let vf: string;
        const inputArgs: string[] = [];
        if (ratio >= 0.75 && ratio <= 1.35) {
          vf = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setpts=${ratio.toFixed(4)}*PTS,fps=30${fadeInFilter}${fadeOutFilter},format=yuv420p`;
          inputArgs.push('-i', scene.videoPath);
        } else if (clipSec < targetSec) {
          inputArgs.push('-stream_loop', '-1', '-i', scene.videoPath);
          vf = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30${fadeInFilter}${fadeOutFilter},format=yuv420p`;
        } else {
          inputArgs.push('-i', scene.videoPath);
          vf = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30${fadeInFilter}${fadeOutFilter},format=yuv420p`;
        }

        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-loglevel',
            'warning',
            ...inputArgs,
            '-t',
            targetSec.toFixed(3),
            '-an',
            '-vf',
            vf,
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-crf',
            '18',
            '-pix_fmt',
            'yuv420p',
            normClip,
          ],
          { timeout: 180_000 },
        );

        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-loglevel',
            'warning',
            '-i',
            scene.audioPath,
            ...(afadeOut ? ['-af', afadeOut.slice(1)] : []),
            '-ar',
            '48000',
            '-ac',
            '2',
            '-t',
            targetSec.toFixed(3),
            normAudio,
          ],
          { timeout: 60_000 },
        );
      }

      prevEndedWithFadeBlack = fadeBlackOut;

      normalizedClips.push(normClip);
      normalizedAudios.push(normAudio);

      const normPct = 48 + Math.round(((idx + 1) / req.scenes.length) * 20);
      console.log(
        `[FFmpeg] Normalized scene ${scene.order} (${idx + 1}/${req.scenes.length}) -> ${normPct}%`,
      );
      if (req.onProgress) {
        await req.onProgress(
          normPct,
          `Normalisation scène ${idx + 1}/${req.scenes.length} (1080×1920 ultrafast)...`,
        );
      }

      if (idx === req.scenes.length - 1) {
        lastSceneStartMs = cumulativeMs;
      }

      const sceneStartSec = cumulativeMs / 1000;
      if (scene.beat === 'TENSION' && tensionStartSec === undefined) {
        tensionStartSec = sceneStartSec;
      }
      if (scene.beat === 'REHOOK_TWIST' && twistSec === undefined) {
        twistSec = sceneStartSec;
      }
      if (scene.beat === 'CLIMAX' && climaxSec === undefined) {
        climaxSec = sceneStartSec;
      }

      for (const w of sceneWords) {
        globalWords.push({
          word: w.word,
          startMs: cumulativeMs + w.startMs,
          endMs: cumulativeMs + w.endMs,
        });
      }
      cumulativeMs += sceneDurationMs;
    }

    // 2. Concatenate normalized clips & normalized voiceover/dialogue audio
    const videoListPath = join(workDir, 'videos.txt');
    const audioListPath = join(workDir, 'audios.txt');
    writeFileSync(
      videoListPath,
      normalizedClips.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'),
    );
    writeFileSync(
      audioListPath,
      normalizedAudios.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'),
    );

    const concatVideo = join(workDir, 'concat_video.mp4');
    const concatVoice = join(workDir, 'concat_voice.wav');

    await execFileAsync(
      'ffmpeg',
      ['-y', '-loglevel', 'warning', '-f', 'concat', '-safe', '0', '-i', videoListPath, '-c', 'copy', concatVideo],
      { timeout: 120_000 },
    );

    await execFileAsync(
      'ffmpeg',
      ['-y', '-loglevel', 'warning', '-f', 'concat', '-safe', '0', '-i', audioListPath, '-c', 'copy', concatVoice],
      { timeout: 120_000 },
    );

    // 3. Build ASS subtitles + optional Top CTA banner on final scene
    const endingCta: EndingCtaBanner | undefined = req.endingCtaText?.trim()
      ? {
          text: req.endingCtaText.trim(),
          startMs: lastSceneStartMs,
          endMs: cumulativeMs,
        }
      : undefined;

    const assContent = buildTikTokAssSubtitles(globalWords, req.subtitleStyle, endingCta);
    writeFileSync(join(workDir, 'subtitles.ass'), assContent, 'utf8');

    // 4. Prepare background music (uploaded track OR emotional harmonic score with beat tension curve)
    const totalSec = Math.max(1, cumulativeMs / 1000);
    const tensionCues: BgmTensionCues | undefined =
      tensionStartSec !== undefined || twistSec !== undefined || climaxSec !== undefined
        ? {
            tensionStartSec: tensionStartSec ?? Math.max(3, totalSec * 0.18),
            twistSec,
            climaxSec,
          }
        : undefined;

    const usingSynthesizedBgm = !req.musicPath || !existsSync(req.musicPath);
    const musicInput: string = usingSynthesizedBgm
      ? await synthesizeMoodBgm(workDir, totalSec, req.bgmMood || 'DRAMATIC_PIANO', tensionCues)
      : req.musicPath!;

    // 5. Final mix: burn ASS subtitles + duck music at musicVolumeDb under voice/dialogue
    const musicDb = req.musicVolumeDb ?? -18;
    const fadeOutStart = Math.max(0, totalSec - 1.5).toFixed(2);
    const bgmVolumeFilter = usingSynthesizedBgm
      ? `volume=${musicDb}dB`
      : buildBgmTensionVolumeFilter(totalSec, musicDb, tensionCues);
    const filterComplex = [
      `[0:v]ass=subtitles.ass,format=yuv420p[vout]`,
      `[1:a]aresample=48000,volume=1.05[voice]`,
      `[2:a]aresample=48000,${bgmVolumeFilter},afade=t=out:st=${fadeOutStart}:d=1.5[bgm]`,
      `[voice][bgm]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]`,
    ].join(';');

    if (req.onProgress) {
      await req.onProgress(70, 'Encodage final MP4 1080×1920 + sous-titres ASS (0%)...');
    }
    console.log(`[FFmpeg] Starting final encode (${totalSec.toFixed(1)}s)...`);

    await runFfmpegWithProgress(
      [
        '-y',
        '-loglevel',
        'warning',
        '-i',
        concatVideo,
        '-i',
        concatVoice,
        '-stream_loop',
        '-1',
        '-i',
        musicInput,
        '-filter_complex',
        filterComplex,
        '-map',
        '[vout]',
        '-map',
        '[aout]',
        '-c:v',
        'libx264',
        '-profile:v',
        'high',
        '-preset',
        'veryfast',
        '-crf',
        '21',
        '-r',
        '30',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        '-shortest',
        req.outputPath,
      ],
      {
        cwd: workDir,
        timeoutMs: 900_000,
        totalDurationMs: cumulativeMs,
        onRatio: async (ratio) => {
          const encodePct = Math.round(ratio * 100);
          const overallPct = 70 + Math.round(ratio * 28);
          console.log(`[FFmpeg] Final encode ${encodePct}% (overall ${overallPct}%)`);
          if (req.onProgress) {
            await req.onProgress(
              overallPct,
              `Encodage final MP4 1080×1920 + sous-titres : ${encodePct}%...`,
            );
          }
        },
      },
    );

    const finalDurationMs = await probeMediaDurationMs(req.outputPath);
    const size = statSync(req.outputPath).size;

    return {
      data: {
        outputPath: req.outputPath,
        durationMs: finalDurationMs,
        fileSizeBytes: size,
        width: 1080,
        height: 1920,
      },
      usage: {
        provider: this.name,
        model: 'tiktok-1080p',
        videoSeconds: Math.round(finalDurationMs / 1000),
        costUsd: 0,
        durationMs: Date.now() - startedAt,
      },
    };
  }

  async renderThumbnailOverlay(req: ThumbnailOverlayRequest): Promise<void> {
    const wrapped = wrapOverlayText(req.hookText);
    const escaped = escapeDrawtext(wrapped);
    const fontPath = findBoldFont();
    const fontOpt = fontPath
      ? `fontfile='${fontPath.replace(/\\/g, '/').replace(/:/g, '\\:')}':`
      : '';
    const accent = req.accentColor || '0xFFE600';

    const vf = [
      'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920',
      'drawbox=x=0:y=0:w=1080:h=520:color=black@0.42:t=fill',
      `drawtext=${fontOpt}text='${escaped}':fontcolor=${accent}:fontsize=96:borderw=10:bordercolor=black:shadowcolor=black@0.85:shadowx=5:shadowy=5:x=(w-text_w)/2:y=150:line_spacing=18`,
    ].join(',');

    await execFileAsync(
      'ffmpeg',
      ['-y', '-i', req.inputImagePath, '-vf', vf, '-frames:v', '1', req.outputImagePath],
      { timeout: 60_000 },
    );
  }

  /**
   * Pro viral thumbnail recipe from Scene 1:
   * - 1080x1920 blurred background
   * - Sharp 3:4 (1080x1440) Scene 1 centered at y=240
   * - Bold Anton yellow/white title with black outline placed over bodies (y=1180, never covering faces)
   * - Optional bottom badge ("PARTIE 1") at y=1735
   */
  async renderScene1Thumbnail(req: Scene1ThumbnailRequest): Promise<void> {
    const wrappedTitle = wrapOverlayText(req.titleText, 15);
    const escapedTitle = escapeDrawtext(wrappedTitle);
    const fontPath = findBoldFont();
    const fontOpt = fontPath
      ? `fontfile='${fontPath.replace(/\\/g, '/').replace(/:/g, '\\:')}':`
      : '';
    const accent = req.accentColor || '0xFFE600';

    const overlays: string[] = [
      `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,gblur=sigma=36,eq=brightness=-0.12[bg]`,
      `[0:v]scale=1080:1440:force_original_aspect_ratio=increase,crop=1080:1440[fg]`,
      `[bg][fg]overlay=0:240[comp]`,
    ];

    let currentLabel = 'comp';
    overlays.push(
      `[${currentLabel}]drawtext=${fontOpt}text='${escapedTitle}':fontcolor=${accent}:fontsize=102:borderw=12:bordercolor=black:shadowcolor=black@0.9:shadowx=6:shadowy=6:x=(w-text_w)/2:y=1180:line_spacing=18[titled]`,
    );
    currentLabel = 'titled';

    if (req.partBadgeText?.trim()) {
      const escapedBadge = escapeDrawtext(req.partBadgeText.trim().toUpperCase());
      overlays.push(
        `[${currentLabel}]drawtext=${fontOpt}text='${escapedBadge}':fontcolor=white:fontsize=74:borderw=10:bordercolor=black:shadowcolor=black@0.9:shadowx=5:shadowy=5:x=(w-text_w)/2:y=1735[out]`,
      );
      currentLabel = 'out';
    }

    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i',
        req.inputImagePath,
        '-filter_complex',
        overlays.join(';'),
        '-map',
        `[${currentLabel}]`,
        '-frames:v',
        '1',
        req.outputImagePath,
      ],
      { timeout: 60_000 },
    );
  }
}
