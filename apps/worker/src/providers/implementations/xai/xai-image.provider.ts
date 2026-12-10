import {
  estimateCostUsd,
  IImageProvider,
  ImageRequest,
  MediaAsset,
  ProviderExecutionContext,
  ProviderResult,
  ReferenceImageInput,
} from '@virale/shared';
import { downloadBinary, getXaiBaseUrl, xaiFetchJson } from './xai-client';

interface XaiImageApiResponse {
  data?: Array<{
    url?: string;
    b64_json?: string;
  }>;
}

export class XaiImageProvider implements IImageProvider {
  readonly name = 'xai';

  async generateImage(
    req: ImageRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<MediaAsset>> {
    if (!ctx.apiKey) throw new Error('Clé API xAI manquante.');
    const model = ctx.model || 'grok-imagine-image-2.0';
    const baseUrl = getXaiBaseUrl(ctx.baseUrl);
    const startedAt = Date.now();

    const enrichedPrompt = this.buildConsistentPrompt(req);

    // Collect up to 5 reference images (supports grok-imagine-image-2.0 multi-reference editing!)
    const refs: ReferenceImageInput[] =
      req.referenceImages && req.referenceImages.length > 0
        ? req.referenceImages.slice(0, 5)
        : req.referenceImageBuffer
          ? [
              {
                label: 'Main character reference portrait',
                buffer: req.referenceImageBuffer,
                mimeType: req.referenceImageMimeType || 'image/png',
              },
            ]
          : [];

    let apiResponse: XaiImageApiResponse | null = null;

    if (refs.length > 0) {
      try {
        const refMappingLines = refs.map((r, idx) => `- <IMAGE_${idx}>: ${r.label}`).join('\n');
        const multiPrompt = `Reference images mapping:\n${refMappingLines}\nStrictly preserve the exact visual identity, facial anatomy, headwear/crown, and outfit colors/design of each referenced character, as well as environment continuity when a previous shot is provided. Scene to generate: ${enrichedPrompt}`;

        const imagesPayload = refs.map((r) => ({
          url: `data:${r.mimeType || 'image/png'};base64,${r.buffer.toString('base64')}`,
        }));

        const editBody: Record<string, unknown> = {
          model,
          prompt: multiPrompt,
          aspect_ratio: req.aspectRatio,
          n: 1,
        };

        // Per xAI Image 2.0 spec: `images` (array) and `image` (single) are mutually exclusive
        if (refs.length > 1) {
          editBody.images = imagesPayload;
        } else {
          editBody.image = imagesPayload[0];
        }

        console.log(`[xAI Image] Calling /images/edits with ${refs.length} reference(s)...`);
        apiResponse = await xaiFetchJson<XaiImageApiResponse>(`${baseUrl}/images/edits`, ctx.apiKey, {
          method: 'POST',
          body: editBody,
          timeoutMs: 120_000,
          maxAttempts: 2,
        });
      } catch (err) {
        if (req.editOnly) throw err;
        console.warn(
          `[xAI Image] /images/edits failed (${err instanceof Error ? err.message : err}), falling back to /images/generations`,
        );
        apiResponse = null;
      }
    }

    if (!apiResponse) {
      apiResponse = await xaiFetchJson<XaiImageApiResponse>(`${baseUrl}/images/generations`, ctx.apiKey, {
        method: 'POST',
        body: {
          model,
          prompt: enrichedPrompt,
          aspect_ratio: req.aspectRatio,
          n: 1,
        },
        timeoutMs: 120_000,
        maxAttempts: 2,
      });
    }

    const first = apiResponse.data?.[0];
    if (!first || (!first.url && !first.b64_json)) {
      throw new Error('Réponse xAI Image vide (ni url ni b64_json).');
    }

    let buffer: Buffer;
    let mimeType = 'image/png';
    if (first.b64_json) {
      buffer = Buffer.from(first.b64_json, 'base64');
    } else {
      const downloaded = await downloadBinary(first.url!);
      buffer = downloaded.buffer;
      mimeType = downloaded.contentType.includes('jpeg') ? 'image/jpeg' : 'image/png';
    }

    return {
      data: {
        buffer,
        mimeType,
        extension: mimeType.includes('jpeg') ? 'jpg' : 'png',
      },
      usage: {
        provider: this.name,
        model,
        imagesCount: 1,
        costUsd: estimateCostUsd({ model, imagesCount: 1 }),
        durationMs: Date.now() - startedAt,
      },
    };
  }

  private buildConsistentPrompt(req: ImageRequest): string {
    const parts: string[] = [];
    if (req.artDirectionOverrideEn) {
      parts.push(`Master Art Style: ${req.artDirectionOverrideEn}`);
    } else if (req.visualBible) {
      parts.push(`Style: ${req.visualBible.art_style}.`);
    }
    if (req.visualBible) {
      parts.push(`Color & render quality: ${req.visualBible.color_palette}.`);
      // Avoid overriding rainy/night scene lighting with fixed "golden hour" from a generic bible
      const sceneLower = req.prompt.toLowerCase();
      const isNightOrRain = /\b(night|rain|rainy|storm|dark alley|moonlight|midnight)\b/.test(sceneLower);
      const bibleForcesGolden = /golden\s*hour/i.test(req.visualBible.lighting || '');
      if (!(isNightOrRain && bibleForcesGolden)) {
        parts.push(`Lighting quality: ${req.visualBible.lighting}.`);
      }
    }
    if (req.characterTokens) {
      parts.push(`Character & outfit lock: ${req.characterTokens}.`);
    }
    if (req.signaturePropEn) {
      parts.push(`Prop continuity (keep exact physical state): ${req.signaturePropEn}.`);
    }
    parts.push(`Scene (single coherent camera viewpoint, realistic 1:1 scale for vehicles/doors/furniture): ${req.prompt}`);
    parts.push(
      'Strong figure-ground separation with warm key light illuminating characters against a cooler deeper background, rich atmospheric depth and subtle living environmental motion cues (drifting mist, dust motes, sparks, breeze, or steam).',
    );
    parts.push(
      'Vertical 9:16 framing with 15% clear headroom above heads/crowns/hats and 18% bottom subtitle margin, never crop faces, ultra-sharp detail, no text, no numbers, no watermark, no logos.',
    );
    return parts.join(' ');
  }
}
