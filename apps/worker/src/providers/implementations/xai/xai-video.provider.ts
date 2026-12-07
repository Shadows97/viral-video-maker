import {
  estimateCostUsd,
  IVideoProvider,
  MediaAsset,
  ProviderExecutionContext,
  ProviderResult,
  usdFromXaiTicks,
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
  usage?: { cost_in_usd_ticks?: number };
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
    const duration = Math.max(3, Math.min(Math.round(req.durationSec || 5), 15));

    const dataUrl = `data:${req.imageMimeType || 'image/png'};base64,${req.imageBuffer.toString('base64')}`;
    const references = (req.referenceImages || []).map((r) => ({
      url: `data:${r.mimeType};base64,${r.buffer.toString('base64')}`,
    }));
    const resolution = req.resolution === '480p' ? '480p' : '720p';

    console.log(
      `[xAI Video] Submitting scene=${req.sceneIndex ?? '?'} model=${model} duration=${duration}s nativeAudio=${Boolean(req.generateNativeAudio)}`,
    );

    const maxWaitMs = duration > 12 ? 600_000 : 360_000;
    const pollIntervalMs = 4_000;
    let videoUrl: string | undefined;
    let finalDurationSec = duration;
    let lastModerationErr: unknown;
    let billedUsd: number | null = null;

    for (let modAttempt = 0; modAttempt <= 2; modAttempt++) {
      const promptForAttempt = req.promptOverride
        ? modAttempt === 0
          ? req.promptOverride
          : this.sanitizeFamilyAdventureText(req.promptOverride, modAttempt === 2)
        : modAttempt === 0
          ? this.buildVideoPrompt(req)
          : this.buildModerationSafePrompt(req, modAttempt as 1 | 2);

      try {
        const submitRes = await xaiFetchJson<VideoSubmitResponse>(
          `${baseUrl}/videos/generations`,
          ctx.apiKey,
          {
            method: 'POST',
            body: {
              model,
              prompt: promptForAttempt,
              image: { url: dataUrl },
              ...(references.length > 0 ? { reference_images: references } : {}),
              duration,
              aspect_ratio: req.aspectRatio || '9:16',
              resolution,
            },
            timeoutMs: 60_000,
            // Un envoi long rejoué à l'aveugle peut être facturé deux fois.
            maxAttempts: req.promptOverride ? 1 : 2,
          },
        );

        const requestId = submitRes.request_id || submitRes.id;
        if (!requestId) {
          throw new Error('xAI Video API n’a pas retourné de request_id.');
        }

        const attemptStart = Date.now();
        videoUrl = undefined;
        while (Date.now() - attemptStart < maxWaitMs) {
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
            billedUsd = usdFromXaiTicks(statusRes.usage?.cost_in_usd_ticks);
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
          throw new Error(
            `Timeout polling xAI Video (${requestId}) après ${Math.round(maxWaitMs / 1000)}s.`,
          );
        }
        break;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        const isModeration = /content-moderated|moderation/i.test(errMsg);
        if (isModeration && modAttempt < 2) {
          lastModerationErr = err;
          console.warn(
            `[xAI Video] Moderation hit on scene=${req.sceneIndex ?? '?'}, retrying with sanitized adventure prompt (${modAttempt + 1}/2)...`,
          );
          continue;
        }
        throw err;
      }
    }

    if (!videoUrl) {
      throw lastModerationErr instanceof Error
        ? lastModerationErr
        : new Error('xAI Video failed to produce a clip.');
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
        costUsd:
          billedUsd ??
          estimateCostUsd({
            model,
            videoSeconds: finalDurationSec,
            resolution,
            inputImagesCount: 1 + references.length,
          }),
        durationMs: Date.now() - startedAt,
      },
    };
  }

  private sanitizeMotionPrompt(raw?: string): string {
    if (!raw?.trim()) {
      return 'Dynamic tracking shot keeping characters readable while vigorously animating physical movement, snow, sparks, and expressive acting';
    }
    let cleaned = raw.trim();
    // Neutralize destructive camera moves and passive "locked frame" phrasings in 4-5s I2V
    cleaned = cleaned
      .replace(/\b(fast\s+)?whip[\s-]*pan\b/gi, 'subtle focus shift keeping faces centered')
      .replace(/\blocked[\s-]*frame\b/gi, 'energetic dynamic tracking camera keeping the action vivid')
      .replace(/\b(camera\s+)?(movement|moves?|panning|pans?)\s+from\s+outside\s+to\s+inside\b/gi, 'dynamic tracking framing matching the starting image')
      .replace(/\b(gentle\s+|fast\s+|smooth\s+)?camera\s+pan\s+from\s+[^,.]+?\s+to\s+the\s+[^,.]+/gi, 'dynamic medium tracking shot keeping both faces and action clearly visible')
      .replace(/\bcamera\s+circling(\s+\w+)?\s+around\b/gi, 'urgent dynamic push-in toward')
      .replace(/\b360[\s-]*degree\b/gi, 'energetic dynamic');
    return cleaned;
  }

  private sanitizeFamilyAdventureText(input: string, softenDialogue = false): string {
    let out = input
      .replace(/\b(burn\s+scars?|bleeding|blood|wounds?)\b/gi, 'stylized adventure marks')
      .replace(/\b(violently\s+kill(ed|ing)?|kill(s|ed|ing)?|murder(ed|ing)?|slaughter|die\b|dying)\b/gi, 'dramatic animated peril')
      .replace(/\b(terrified\s+child|screaming\s+in\s+terror)\b/gi, 'determined young hero in an exciting animated rescue')
      .replace(/\b(weapons?|knives|knife|stab|shoot(ing)?)\b/gi, 'adventure chase');
    if (softenDialogue) {
      out = out
        .replace(/\bmeurs\b/gi, 'tombes')
        .replace(/\bmort\b/gi, 'chute')
        .replace(/\btuer\b/gi, 'arrêter');
    }
    return out;
  }

  buildModerationSafePrompt(req: VideoRequest, attemptLevel: 1 | 2): string {
    const safeMotion =
      attemptLevel === 2
        ? 'Energetic dynamic camera following fast animated physical motion, expressive cartoon facial reactions, falling snow and flying sparks, dramatic family-friendly Pixar adventure energy'
        : this.sanitizeFamilyAdventureText(this.sanitizeMotionPrompt(req.motionPrompt));
    const safeDialogues = (req.dialogues || []).map((d) => ({
      ...d,
      line_fr: this.sanitizeFamilyAdventureText(d.line_fr, attemptLevel === 2),
      emotion: d.emotion === 'terrified' ? 'urgent' : d.emotion,
    }));
    const safeSfx = req.sfxEn ? this.sanitizeFamilyAdventureText(req.sfxEn) : undefined;
    return this.buildVideoPrompt({
      ...req,
      motionPrompt: safeMotion,
      dialogues: safeDialogues,
      sfxEn: safeSfx,
    });
  }

  buildVideoPrompt(req: VideoRequest): string {
    const cleanMotion = this.sanitizeMotionPrompt(req.motionPrompt);
    const stabilityHeader =
      'Single continuous uncut vertical 9:16 3D animated cinema shot starting seamlessly from the reference image. Preserve each character’s exact face and outfit identity while vigorously executing the physical action, body movement, and environmental physics described below (collapsing planks, breaking ice, falling debris, fast running, flying snow/sparks — NEVER freeze the action or keep props/structures artificially static). No camera cuts, no mid-clip scene transitions, no extra hallucinated characters, keep faces readable inside the frame.';

    const actingCore = `Kinetic camera & vigorous acting: ${cleanMotion}. Fast, energetic full-body movement and expressive cinematic facial acting from frame 1 to the end, dynamic wind/particles and real physical motion in the environment.`;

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
