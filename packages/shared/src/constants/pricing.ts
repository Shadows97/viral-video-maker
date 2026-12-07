export const QUEUE_NAMES = {
  SCRIPT: 'virale-script',
  CHARACTERS: 'virale-characters',
  IMAGES: 'virale-images',
  AUDIO: 'virale-audio',
  VIDEOS: 'virale-videos',
  RENDER: 'virale-render',
  THUMBNAILS: 'virale-thumbnails',
  MAINTENANCE: 'virale-maintenance',
} as const;

export function projectEventsChannel(projectId: string): string {
  return `virale:project-events:${projectId}`;
}

export interface ProjectEventPayload {
  projectId: string;
  type:
    | 'PROJECT_UPDATED'
    | 'STAGE_VALIDATED'
    | 'CHARACTER_UPDATED'
    | 'SCENE_UPDATED'
    | 'THUMBNAIL_UPDATED'
    | 'PROGRESS'
    | 'ERROR';
  stage?: string;
  status?: string;
  progressPct?: number;
  entityId?: string;
  message?: string;
  timestamp: string;
}

interface PricingRate {
  inputPer1M?: number;
  outputPer1M?: number;
  perImage?: number;
  perVideoSecond?: number;
  /** Tarif à la seconde quand il dépend de la définition. */
  perVideoSecondByResolution?: Record<string, number>;
  perInputImage?: number;
}

const MODEL_PRICING: Record<string, PricingRate> = {
  'grok-4.20-0309-non-reasoning': { inputPer1M: 2.0, outputPer1M: 6.0 },
  'grok-4.20-0309-reasoning': { inputPer1M: 3.0, outputPer1M: 12.0 },
  'grok-4.20-multi-agent-0309': { inputPer1M: 4.0, outputPer1M: 15.0 },
  'grok-4.5': { inputPer1M: 3.0, outputPer1M: 15.0 },
  'grok-4.6': { inputPer1M: 3.0, outputPer1M: 15.0 },
  'grok-4.7': { inputPer1M: 3.0, outputPer1M: 15.0 },
  'grok-3': { inputPer1M: 3.0, outputPer1M: 15.0 },
  'grok-3-mini': { inputPer1M: 0.3, outputPer1M: 0.5 },
  'grok-imagine-image-2.0': { perImage: 0.04 },
  'grok-imagine-image': { perImage: 0.04 },
  'grok-2-image': { perImage: 0.07 },
  // 720p mesuré sur l'API (usage.cost_in_usd_ticks) : 15 s + 2 images = 2,12 $.
  'grok-imagine-video-1.5': {
    perVideoSecond: 0.14,
    perVideoSecondByResolution: { '480p': 0.08, '720p': 0.14 },
    perInputImage: 0.01,
  },
  'grok-imagine-video-1.5-lite': { perVideoSecond: 0.02 },
  'grok-imagine-video': { perVideoSecond: 0.05 },
  'gemini-2.5-flash-preview-tts': { inputPer1M: 0.5, outputPer1M: 10.0 },
  'gemini-2.5-pro-preview-tts': { inputPer1M: 1.0, outputPer1M: 20.0 },
  'gemini-2.5-flash': { inputPer1M: 0.3, outputPer1M: 2.5 },
  'eleven_multilingual_sts_v2': { inputPer1M: 150.0 },
  'eleven_multilingual_v2': { inputPer1M: 150.0 },
  'ken-burns-30fps': { perVideoSecond: 0 },
  'edge-tts': { inputPer1M: 0 },
  'ffmpeg-local': { perVideoSecond: 0 },
};

export function estimateCostUsd(params: {
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  imagesCount?: number;
  videoSeconds?: number;
  resolution?: string;
  inputImagesCount?: number;
}): number {
  const rate = MODEL_PRICING[params.model];
  if (!rate) return 0;

  let total = 0;
  if (rate.inputPer1M && params.inputTokens) {
    total += (params.inputTokens / 1_000_000) * rate.inputPer1M;
  }
  if (rate.outputPer1M && params.outputTokens) {
    total += (params.outputTokens / 1_000_000) * rate.outputPer1M;
  }
  if (rate.perImage && params.imagesCount) {
    total += params.imagesCount * rate.perImage;
  }
  if (rate.perVideoSecond && params.videoSeconds) {
    const perSecond =
      (params.resolution && rate.perVideoSecondByResolution?.[params.resolution]) || rate.perVideoSecond;
    total += params.videoSeconds * perSecond;
  }
  if (rate.perInputImage && params.inputImagesCount) {
    total += params.inputImagesCount * rate.perInputImage;
  }
  return Math.round(total * 100000) / 100000;
}

/** xAI renvoie le coût réel en « ticks » : 10^10 ticks = 1 $. */
export function usdFromXaiTicks(ticks: unknown): number | null {
  return typeof ticks === 'number' && Number.isFinite(ticks) && ticks >= 0
    ? Math.round((ticks / 1e10) * 100000) / 100000
    : null;
}
