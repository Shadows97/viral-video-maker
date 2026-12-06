import {
  estimateCostUsd,
  IVideoProvider,
  MediaAsset,
  ProviderExecutionContext,
  ProviderResult,
  VideoRequest,
} from '@virale/shared';
import { downloadBinary, getXaiBaseUrl, xaiFetchJson } from './xai-client';

interface VideoSubmitResponse {
  request_id?: string;
  id?: string;
}

interface VideoStatusResponse {
  status?: string;
  video?: {
    url?: string;
    duration?: number;
  };
  url?: string;
  error?: string | { message?: string };
}

export class XaiVideoProvider implements IVideoProvider {
  readonly name = 'xai';

  async animateScene(
    req: VideoRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<MediaAsset>> {
    if (!ctx.apiKey) throw new Error('Clé API xAI manquante.');
    const model = ctx.model || 'grok-imagine-video-1.5';
    const baseUrl = getXaiBaseUrl(ctx.baseUrl);
    const startedAt = Date.now();
    const duration = Math.max(3, Math.min(Math.round(req.durationSec || 5), 12));

    const dataUrl = `data:${req.imageMimeType || 'image/png'};base64,${req.imageBuffer.toString('base64')}`;
    const finalPrompt = this.buildVideoPrompt(req);

    console.log(
      `[xAI Video] Submitting scene=${req.sceneIndex ?? '?'} model=${model} duration=${duration}s nativeAudio=${Boolean(req.generateNativeAudio)}`,
    );

    const submitRes = await xaiFetchJson<VideoSubmitResponse>(
      `${baseUrl}/videos/generations`,
      ctx.apiKey,
      {
        method: 'POST',
        body: {
          model,
          prompt: finalPrompt,
          image: { url: dataUrl },
          duration,
          aspect_ratio: req.aspectRatio || '9:16',
          resolution: req.resolution === '480p' ? '480p' : '720p',
        },
        timeoutMs: 60_000,
        maxAttempts: 2,
      },
    );

    const requestId = submitRes.request_id || submitRes.id;
    if (!requestId) {
      throw new Error('xAI Video API n’a pas retourné de request_id.');
    }

    const maxWaitMs = 360_000;
    const pollIntervalMs = 4_000;
    let videoUrl: string | undefined;
    let finalDurationSec = duration;

    while (Date.now() - startedAt < maxWaitMs) {
      await new Promise((r) => setTimeout(r, pollIntervalMs));
      const statusRes = await xaiFetchJson<VideoStatusResponse>(
        `${baseUrl}/videos/${encodeURIComponent(requestId)}`,
        ctx.apiKey,
        { method: 'GET', timeoutMs: 30_000, maxAttempts: 2 },
      );

      const st = (statusRes.status || '').toLowerCase();
      if (st === 'done' || st === 'completed' || st === 'succeeded') {
        videoUrl = statusRes.video?.url || statusRes.url;
        if (statusRes.video?.duration) {
          finalDurationSec = statusRes.video.duration;
        }
        break;
      }
      if (st === 'failed' || st === 'error' || st === 'cancelled') {
        const msg =
          typeof statusRes.error === 'string'
            ? statusRes.error
            : statusRes.error?.message || 'Génération vidéo échouée';
        throw new Error(`xAI Video échouée (${requestId}): ${msg}`);
      }
    }

    if (!videoUrl) {
      throw new Error(`Timeout polling xAI Video (${requestId}) après ${Math.round(maxWaitMs / 1000)}s.`);
    }

    const downloaded = await downloadBinary(videoUrl, 120_000);

    return {
      data: {
        buffer: downloaded.buffer,
        mimeType: 'video/mp4',
        extension: 'mp4',
        durationMs: Math.round(finalDurationSec * 1000),
      },
      usage: {
        provider: this.name,
        model,
        videoSeconds: finalDurationSec,
        costUsd: estimateCostUsd({ model, videoSeconds: finalDurationSec }),
        durationMs: Date.now() - startedAt,
      },
    };
  }

  private sanitizeMotionPrompt(raw?: string): string {
    if (!raw?.trim()) {
      return 'Slow subtle push-in keeping characters centered in eye-level framing, natural expressive facial acting';
    }
    let cleaned = raw.trim();
    // Neutralize destructive camera moves that decapitate characters or trigger mid-clip cuts/morphs in 5s I2V
    cleaned = cleaned
      .replace(/\b(fast\s+)?whip[\s-]*pan\b/gi, 'subtle focus shift keeping faces centered')
      .replace(/\b(camera\s+)?(movement|moves?|panning|pans?)\s+from\s+outside\s+to\s+inside\b/gi, 'steady framing matching the starting image')
      .replace(/\b(gentle\s+|fast\s+|smooth\s+)?camera\s+pan\s+from\s+[^,.]+?\s+to\s+the\s+[^,.]+/gi, 'steady medium framing keeping both faces and hands clearly visible')
      .replace(/\bcamera\s+circling(\s+\w+)?\s+around\b/gi, 'gentle slow push-in toward')
      .replace(/\b360[\s-]*degree\b/gi, 'subtle steady');
    return cleaned;
  }

  private buildVideoPrompt(req: VideoRequest): string {
    const cleanMotion = this.sanitizeMotionPrompt(req.motionPrompt);
    const stabilityHeader =
      'Single continuous uncut vertical 9:16 shot starting seamlessly from the reference image. Keep every character’s exact face, anatomy, crown/hair, outfit colors, scale, and background architecture 100% consistent from start to finish — no camera cuts, no scene transitions, no morphing, no extra characters, keep all heads and faces fully inside the frame.';

    const actingCore = `Camera & acting: ${cleanMotion}. Lively full-body physical acting with clear exaggerated facial expressions readable on a small phone screen, clear eye contact and natural blinking, subtle living background motion.`;

    if (!req.generateNativeAudio) {
      const sfxPart = req.sfxEn ? ` Subtle ambient sound: ${req.sfxEn}.` : '';
      return `${stabilityHeader} ${actingCore}${sfxPart} No on-screen text, no subtitles, no watermark.`;
    }

    const parts: string[] = [stabilityHeader, actingCore];
    const activeDialogues = (req.dialogues || []).filter((d) => d.line_fr?.trim());

    if (activeDialogues.length === 1) {
      const d = activeDialogues[0];
      const speaker = d.speaker.trim();
      const vocalProfile =
        req.speakerVocalProfiles?.[speaker] ||
        req.speakerVocalProfiles?.[speaker.toLowerCase()] ||
        '';
      const vocalTag = vocalProfile ? `, vocal timbre [${vocalProfile}]` : '';
      const silentOthers = (req.visibleCharacters || [])
        .map((c) => c.trim())
        .filter((c) => c && c.toLowerCase() !== speaker.toLowerCase());
      const listenerClause =
        silentOthers.length > 0
          ? ` ${silentOthers.join(' and ')} listen and react with facial expressions ONLY while keeping their mouths closed.`
          : ' Any other visible character listens silently without moving their lips.';

      parts.push(
        `Exclusive synchronized French lip-sync: ONLY ${speaker} (${d.emotion || 'expressive'}${vocalTag}) moves their lips and speaks clearly in natural-paced French: "${d.line_fr.trim()}".${listenerClause}`,
      );
    } else if (activeDialogues.length > 1) {
      const turns = activeDialogues
        .map((d, idx) => {
          const spk = d.speaker.trim();
          const vp =
            req.speakerVocalProfiles?.[spk] || req.speakerVocalProfiles?.[spk.toLowerCase()] || '';
          return `Turn ${idx + 1}: ONLY ${spk} (${d.emotion || 'expressive'}${vp ? `, ${vp}` : ''}) speaks in clear French: "${d.line_fr.trim()}" while others keep their mouths closed`;
        })
        .join('; ');
      parts.push(`Sequential turn-taking French lip-sync dialogue: ${turns}.`);
    } else {
      parts.push('Characters keep their mouths closed (no spoken dialogue in this shot).');
    }

    if (req.sfxEn) {
      parts.push(`Clean foley & ambient soundscape: ${req.sfxEn}.`);
    }
    if (req.qaFeedbackHintEn?.trim()) {
      parts.push(`CRITICAL QA CORRECTION: ${req.qaFeedbackHintEn.trim()}`);
    }
    parts.push('No on-screen subtitle text, no speech bubbles, no watermarks.');
    return parts.join(' ');
  }
}
