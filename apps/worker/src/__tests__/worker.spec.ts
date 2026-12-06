import { describe, it, expect } from 'vitest';
import { execFile } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';
import { DEFAULT_SUBTITLE_STYLE } from '@virale/shared';
import { ProviderRegistry } from '../providers/provider-registry';
import { buildTikTokAssSubtitles } from '../providers/implementations/render/ass-subtitle.builder';
import { synthesizeMoodBgm } from '../providers/implementations/render/bgm-synthesizer';
import { FfmpegKenBurnsVideoProvider } from '../providers/implementations/ffmpeg/ken-burns-video.provider';
import { FfmpegRenderProvider } from '../providers/implementations/render/ffmpeg-render.provider';
import { XaiVideoProvider } from '../providers/implementations/xai/xai-video.provider';
import { detectInternalSceneCuts } from '../qa/clip-qa';
import { HttpStatusError, withRetry } from '../utils/retry';

const execFileAsync = promisify(execFile);

describe('ProviderRegistry & Retry Resilience', () => {
  it('retries 429 errors with backoff and eventually succeeds', async () => {
    let calls = 0;
    const res = await withRetry(
      async () => {
        calls++;
        if (calls < 3) throw new HttpStatusError(429, 'Rate limited');
        return 'ok';
      },
      { maxAttempts: 4, baseDelayMs: 10, maxDelayMs: 30 },
    );
    expect(res).toBe('ok');
    expect(calls).toBe(3);
  });

  it('falls back transparently from primary video provider to ffmpeg-ken-burns', async () => {
    const registry = new ProviderRegistry();
    const { result, usedProvider, usedFallback } = await registry.executeWithFallback({
      primaryName: 'xai',
      fallbackName: 'ffmpeg-ken-burns',
      execute: async (name) => {
        if (name === 'xai') throw new Error('Quota exceeded');
        return `rendered-by-${name}`;
      },
    });
    expect(result).toBe('rendered-by-ffmpeg-ken-burns');
    expect(usedProvider).toBe('ffmpeg-ken-burns');
    expect(usedFallback).toBe(true);
  });

  it('unlocks kinetic physics in XaiVideoProvider prompts, strips locked frame, and sanitizes moderation words', () => {
    const xaiVid = new XaiVideoProvider();
    const prompt = xaiVid.buildVideoPrompt({
      imageBuffer: Buffer.from(''),
      imageMimeType: 'image/png',
      motionPrompt: 'locked frame, wooden bridge planks collapse violently',
      durationSec: 4,
      aspectRatio: '9:16',
      generateNativeAudio: true,
      dialogues: [{ speaker: 'Lio', line_fr: 'Attrape ma main !', emotion: 'urgent' }],
    });
    expect(prompt).not.toContain('background architecture 100% consistent');
    expect(prompt.toLowerCase()).not.toContain('locked frame');
    expect(prompt).toContain('collapsing planks');
    expect(prompt).toContain('NEVER freeze the action');

    const modSafe = xaiVid.buildModerationSafePrompt(
      {
        imageBuffer: Buffer.from(''),
        imageMimeType: 'image/png',
        motionPrompt: 'boy with burn scar screams in terror as planks break',
        durationSec: 4,
        aspectRatio: '9:16',
        generateNativeAudio: true,
        dialogues: [{ speaker: 'Kael', line_fr: 'Cours ou tu meurs !', emotion: 'menacing' }],
      },
      2,
    );
    expect(modSafe.toLowerCase()).not.toContain('burn scar');
    expect(modSafe.toLowerCase()).not.toContain('meurs');
  });
});

describe('ASS Dynamic Subtitles Builder', () => {
  it('groups words into 2-3 word blocks with active-word highlight override', () => {
    const ass = buildTikTokAssSubtitles(
      [
        { word: 'Personne', startMs: 0, endMs: 350 },
        { word: 'ne', startMs: 350, endMs: 500 },
        { word: 'savait', startMs: 500, endMs: 900 },
        { word: 'ce', startMs: 950, endMs: 1100 },
        { word: 'secret.', startMs: 1100, endMs: 1600 },
      ],
      { ...DEFAULT_SUBTITLE_STYLE, wordsPerGroup: 3, uppercase: true },
    );

    expect(ass).toContain('PlayResX: 1080');
    expect(ass).toContain('PlayResY: 1920');
    expect(ass).toContain('{\\c&H0000E6FF\\fscx108\\fscy108}PERSONNE');
    expect(ass).toContain('SECRET.');
  });

  it('includes a top CTA banner on the final scene when ctaPosition is TOP_SCENE', () => {
    const ass = buildTikTokAssSubtitles(
      [{ word: 'Ensemble.', startMs: 4000, endMs: 5000 }],
      { ...DEFAULT_SUBTITLE_STYLE, ctaPosition: 'TOP_SCENE' },
      { text: 'Abonne-toi pour la suite', startMs: 3500, endMs: 5500 },
    );
    expect(ass).toContain('Style: TopCta,');
    expect(ass).toContain('TopCta,,0,0,0,,ABONNE-TOI POUR LA SUITE');
  });

  it('renders 1-word white pop-scale subtitles and centered ending CTA over the final 1.9s by default', () => {
    const ass = buildTikTokAssSubtitles(
      [
        { word: 'Personne', startMs: 0, endMs: 450 },
        { word: 'ne', startMs: 450, endMs: 700 },
      ],
      { ...DEFAULT_SUBTITLE_STYLE, wordsPerGroup: 1, uppercase: true, ctaPosition: 'CENTER_END' },
      { text: 'Abonne-toi pour la partie 2', startMs: 1000, endMs: 4500 },
    );
    expect(ass).toContain('{\\fscx106\\fscy106}PERSONNE');
    expect(ass).toContain('{\\fscx106\\fscy106}NE');
    expect(ass).toContain('Dialogue: 1,0:00:02.60,0:00:04.50,CenterCta,,0,0,0,,Abonne-toi pour la partie 2');
  });

  it('merges standalone French spaced punctuation (! and ?) onto preceding words without orphan leading punctuation', () => {
    const ass = buildTikTokAssSubtitles(
      [
        { word: 'Il', startMs: 0, endMs: 200 },
        { word: "m'a", startMs: 200, endMs: 400 },
        { word: 'pris', startMs: 400, endMs: 700 },
        { word: '!', startMs: 700, endMs: 800 },
        { word: "C'est", startMs: 900, endMs: 1200 },
        { word: 'pour', startMs: 1200, endMs: 1400 },
        { word: 'moi', startMs: 1400, endMs: 1700 },
        { word: '?', startMs: 1700, endMs: 1850 },
      ],
      { ...DEFAULT_SUBTITLE_STYLE, wordsPerGroup: 3, uppercase: true },
    );

    expect(ass).toContain('PRIS !');
    expect(ass).toContain('MOI ?');
    expect(ass).not.toContain(',,! ');
    expect(ass).not.toContain('}! ');
  });

  it('supports SMART_PHRASE grouping without orphan glue words, highlights keywords, and raises marginV to 420', () => {
    const ass = buildTikTokAssSubtitles(
      [
        { word: 'Il', startMs: 0, endMs: 180 },
        { word: 'a', startMs: 180, endMs: 320 },
        { word: 'volé', startMs: 320, endMs: 650 },
        { word: 'la', startMs: 650, endMs: 800 },
        { word: 'valise', startMs: 800, endMs: 1200 },
        { word: 'de', startMs: 1200, endMs: 1350 },
        { word: '500', startMs: 1350, endMs: 1700 },
        { word: '€', startMs: 1700, endMs: 1850 },
        { word: '!', startMs: 1850, endMs: 1950 },
        { word: 'Jamais', startMs: 2050, endMs: 2450 },
        { word: 'je', startMs: 2450, endMs: 2600 },
        { word: 'lâcherai.', startMs: 2600, endMs: 3100 },
      ],
      {
        ...DEFAULT_SUBTITLE_STYLE,
        wordsPerGroup: 4,
        marginV: 420,
        groupingMode: 'SMART_PHRASE',
        keywordHighlight: true,
        highlightColor: '#FFE600',
        uppercase: true,
      },
    );

    expect(ass).toContain('WrapStyle: 0');
    expect(ass).toContain('Style: TikTok,DejaVu Sans,56,');
    expect(ass).toContain(',80,80,420,1');
    // Must not cut right after "LA" (absorbed "VALISE" into first phrase)
    expect(ass).toContain('LA VALISE');
    // Numeric & exclamation keywords receive yellow highlight color
    expect(ass).toContain('{\\c&H0000E6FF');
    expect(ass).toContain('JAMAIS');
  });

  it('preserves fontSize 64 in 1-word TikTok mode with WrapStyle 0', () => {
    const ass = buildTikTokAssSubtitles(
      [{ word: 'Courir', startMs: 0, endMs: 400 }],
      { ...DEFAULT_SUBTITLE_STYLE, fontSize: 64, wordsPerGroup: 1, groupingMode: 'FIXED' },
    );
    expect(ass).toContain('WrapStyle: 0');
    expect(ass).toContain('Style: TikTok,DejaVu Sans,64,');
  });
});

describe('FFmpeg Ken Burns, Timeline Render & Thumbnail Overlay (Integration)', () => {
  it('renders a valid 1080x1920 H.264/AAC MP4 and a viral thumbnail with text overlay', async () => {
    const workDir = mkdtempSync(join(tmpdir(), 'virale-test-render-'));
    try {
      const img1 = join(workDir, 'img1.png');
      const img2 = join(workDir, 'img2.png');
      const audio1 = join(workDir, 'audio1.wav');
      const audio2 = join(workDir, 'audio2.wav');

      // Generate 2 vertical test images + 2 test audio tones via FFmpeg
      await execFileAsync('ffmpeg', [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=0x1e293b:s=720x1280:d=1',
        '-frames:v',
        '1',
        img1,
      ]);
      await execFileAsync('ffmpeg', [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=0x312e81:s=720x1280:d=1',
        '-frames:v',
        '1',
        img2,
      ]);
      await execFileAsync('ffmpeg', [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=2.0',
        audio1,
      ]);
      await execFileAsync('ffmpeg', [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=520:duration=2.0',
        audio2,
      ]);

      // 1. Test Ken Burns provider
      const kb = new FfmpegKenBurnsVideoProvider();
      const clip1Res = await kb.animateScene(
        {
          imageBuffer: readFileSync(img1),
          imageMimeType: 'image/png',
          motionPrompt: 'zoom in',
          durationSec: 2,
          aspectRatio: '9:16',
          sceneIndex: 0,
        },
        {},
      );
      const clip2Res = await kb.animateScene(
        {
          imageBuffer: readFileSync(img2),
          imageMimeType: 'image/png',
          motionPrompt: 'pan',
          durationSec: 2,
          aspectRatio: '9:16',
          sceneIndex: 2,
        },
        {},
      );

      const clip1Path = join(workDir, 'clip1.mp4');
      const clip2Path = join(workDir, 'clip2.mp4');
      const { writeFileSync } = await import('fs');
      writeFileSync(clip1Path, clip1Res.data.buffer);
      writeFileSync(clip2Path, clip2Res.data.buffer);

      // 2. Test full timeline render with ASS subtitles + ducked ambient music
      const renderer = new FfmpegRenderProvider();
      const finalMp4 = join(workDir, 'final.mp4');
      const rendered = await renderer.renderTimeline({
        scenes: [
          {
            order: 1,
            videoPath: clip1Path,
            audioPath: audio1,
            audioDurationMs: 2000,
            words: [
              { word: 'Incroyable', startMs: 0, endMs: 900 },
              { word: 'découverte', startMs: 950, endMs: 1900 },
            ],
          },
          {
            order: 2,
            videoPath: clip2Path,
            audioPath: audio2,
            audioDurationMs: 2000,
            words: [
              { word: 'Regarde', startMs: 0, endMs: 900 },
              { word: 'jusqu’au bout', startMs: 950, endMs: 1900 },
            ],
          },
        ],
        musicVolumeDb: -18,
        transition: 'cut',
        subtitleStyle: DEFAULT_SUBTITLE_STYLE,
        outputPath: finalMp4,
        workDir,
      });

      expect(existsSync(finalMp4)).toBe(true);
      expect(rendered.data.durationMs).toBeGreaterThanOrEqual(3500);

      // Probe final video streams with ffprobe
      const { stdout } = await execFileAsync('ffprobe', [
        '-v',
        'error',
        '-show_streams',
        '-of',
        'json',
        finalMp4,
      ]);
      const probed = JSON.parse(stdout) as { streams: Array<{ codec_type: string; codec_name: string; width?: number; height?: number }> };
      const vStream = probed.streams.find((s) => s.codec_type === 'video');
      const aStream = probed.streams.find((s) => s.codec_type === 'audio');
      expect(vStream?.codec_name).toBe('h264');
      expect(vStream?.width).toBe(1080);
      expect(vStream?.height).toBe(1920);
      expect(aStream?.codec_name).toBe('aac');

      // 3. Test viral thumbnail overlay rendering
      const thumbOut = join(workDir, 'thumb_overlay.png');
      await renderer.renderThumbnailOverlay({
        inputImagePath: img1,
        outputImagePath: thumbOut,
        hookText: 'IL A TOUT CHANGÉ !',
      });
      expect(existsSync(thumbOut)).toBe(true);
      expect(statSync(thumbOut).size).toBeGreaterThan(5000);

      // 4. Test NATIVE_VIDEO mode (clips with built-in lip-sync audio + ending CTA banner!)
      const nativeClip1 = join(workDir, 'native1.mp4');
      const nativeClip2 = join(workDir, 'native2.mp4');
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        clip1Path,
        '-i',
        audio1,
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-shortest',
        nativeClip1,
      ]);
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        clip2Path,
        '-i',
        audio2,
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-shortest',
        nativeClip2,
      ]);

      const nativeFinal = join(workDir, 'native_final.mp4');
      const nativeRendered = await renderer.renderTimeline({
        audioMode: 'NATIVE_VIDEO',
        endingCtaText: 'ABONNE-TOI POUR LA SUITE',
        scenes: [
          {
            order: 1,
            videoPath: nativeClip1,
            useNativeAudio: true,
            dialogues: [{ speaker: 'Léa', line_fr: 'Ne lâche pas !', emotion: 'panicked' }],
            words: [],
          },
          {
            order: 2,
            videoPath: nativeClip2,
            useNativeAudio: true,
            dialogues: [{ speaker: 'Brocoli', line_fr: 'Sauvez le gâteau.', emotion: 'calm' }],
            words: [],
          },
        ],
        musicVolumeDb: -18,
        transition: 'cut',
        subtitleStyle: DEFAULT_SUBTITLE_STYLE,
        outputPath: nativeFinal,
        workDir,
      });

      expect(existsSync(nativeFinal)).toBe(true);
      expect(nativeRendered.data.durationMs).toBeGreaterThanOrEqual(3500);

      // 5. Test Scene 1 Pro Thumbnail (3:4 centered at y=240 on 1080x1920 blurred bg + PARTIE 1)
      const scene1Thumb = join(workDir, 'scene1_pro_thumb.png');
      await renderer.renderScene1Thumbnail({
        inputImagePath: img1,
        outputImagePath: scene1Thumb,
        titleText: "MON EX SE MARIE AUJOURD'HUI",
        partBadgeText: 'PARTIE 1',
      });
      expect(existsSync(scene1Thumb)).toBe(true);
      const { stdout: thumbProbe } = await execFileAsync('ffprobe', [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height',
        '-of',
        'csv=p=0',
        scene1Thumb,
      ]);
      expect(thumbProbe.trim()).toBe('1080,1920');

      // 6. Test emotional BGM synthesizer (DRAMATIC_PIANO)
      const bgmPath = await synthesizeMoodBgm(workDir, 4, 'DRAMATIC_PIANO');
      expect(existsSync(bgmPath)).toBe(true);
      expect(statSync(bgmPath).size).toBeGreaterThan(20_000);

      // 7. Test FFmpeg scene-cut detector (smooth clip = 0 cuts, hard 2-color jump = >= 1 cut)
      const smoothClip = join(workDir, 'smooth.mp4');
      await execFileAsync('ffmpeg', [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=0x223344:s=360x640:d=2:r=24',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        smoothClip,
      ]);
      const smoothCuts = await detectInternalSceneCuts(smoothClip, 2000);
      expect(smoothCuts).toEqual([]);

      const jumpedClip = join(workDir, 'jumped.mp4');
      await execFileAsync('ffmpeg', [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=0xFF0000:s=360x640:d=1.2:r=24',
        '-f',
        'lavfi',
        '-i',
        'color=c=0x00FF00:s=360x640:d=1.2:r=24',
        '-filter_complex',
        '[0:v][1:v]concat=n=2:v=1:a=0[v]',
        '-map',
        '[v]',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        jumpedClip,
      ]);
      const jumpedCuts = await detectInternalSceneCuts(jumpedClip, 2400, 0.35);
      expect(jumpedCuts.length).toBeGreaterThanOrEqual(1);

      // 8. Test FADE_BLACK transition + DRAMATIC_PIANO auto-BGM render
      const fadeFinal = join(workDir, 'fade_final.mp4');
      const fadeRendered = await renderer.renderTimeline({
        audioMode: 'MULTI_VOICE_TTS',
        bgmMood: 'DRAMATIC_PIANO',
        scenes: [
          {
            order: 1,
            videoPath: clip1Path,
            audioPath: audio1,
            audioDurationMs: 2000,
            transitionOut: 'FADE_BLACK',
            words: [{ word: 'Transition', startMs: 0, endMs: 1800 }],
          },
          {
            order: 2,
            videoPath: clip2Path,
            audioPath: audio2,
            audioDurationMs: 2000,
            transitionOut: 'CUT',
            words: [{ word: 'Finale.', startMs: 0, endMs: 1800 }],
          },
        ],
        musicVolumeDb: -18,
        transition: 'cut',
        subtitleStyle: DEFAULT_SUBTITLE_STYLE,
        outputPath: fadeFinal,
        workDir,
      });
      expect(existsSync(fadeFinal)).toBe(true);
      expect(fadeRendered.data.durationMs).toBeGreaterThanOrEqual(3500);

      // 9. Test trimSilences safety guard (never cuts below 61.5s when clips are short)
      const trimSafeOut = join(workDir, 'trim_safe.mp4');
      const trimSafeRes = await renderer.renderTimeline({
        audioMode: 'NATIVE_VIDEO',
        trimSilences: true,
        scenes: [
          { order: 1, videoPath: nativeClip1, useNativeAudio: true, words: [{ word: 'Un', startMs: 0, endMs: 1000 }] },
          { order: 2, videoPath: nativeClip2, useNativeAudio: true, words: [{ word: 'Deux', startMs: 0, endMs: 1000 }] },
        ],
        musicVolumeDb: -18,
        transition: 'cut',
        subtitleStyle: DEFAULT_SUBTITLE_STYLE,
        outputPath: trimSafeOut,
        workDir,
      });
      expect(existsSync(trimSafeOut)).toBe(true);
      expect(trimSafeRes.data.durationMs).toBeGreaterThanOrEqual(3500);

      // 10. Test dynamic tension BGM synthesis with beat cues (TENSION -> REHOOK_TWIST drop -> CLIMAX)
      const dynamicBgmPath = await synthesizeMoodBgm(workDir, 18, 'SUSPENSE_PAD', {
        tensionStartSec: 4,
        twistSec: 12,
        climaxSec: 14,
      });
      expect(existsSync(dynamicBgmPath)).toBe(true);
      expect(statSync(dynamicBgmPath).size).toBeGreaterThan(100_000);
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }, 120_000);
});
