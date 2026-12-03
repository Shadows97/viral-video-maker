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
          resolution: '720p',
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

  private buildVideoPrompt(req: VideoRequest): string {
    const base = req.motionPrompt || 'Expressive cinematic animation, natural camera motion';
    if (!req.generateNativeAudio) {
      return req.sfxEn ? `${base}. Subtle ambient sound: ${req.sfxEn}.` : base;
    }

    const parts: string[] = [base];
    if (req.dialogues && req.dialogues.length > 0) {
      const lines = req.dialogues
        .map((d) => `${d.speaker} (${d.emotion || 'expressive'}) speaks in natural French: "${d.line_fr}"`)
        .join(' ');
      parts.push(`Synchronized lip-sync speech in crisp French: ${lines}`);
    }
    if (req.sfxEn) {
      parts.push(`Sound effects & ambience: ${req.sfxEn}.`);
    }
    return parts.join(' ');
  }
}
