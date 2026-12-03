import { z } from 'zod';

export const SubtitleStyleSchema = z.object({
  fontName: z.string().default('DejaVu Sans'),
  fontSize: z.number().int().min(32).max(110).default(64),
  primaryColor: z.string().default('#FFFFFF'),
  highlightColor: z.string().default('#FFE600'),
  outlineColor: z.string().default('#000000'),
  outlineWidth: z.number().min(1).max(10).default(5),
  wordsPerGroup: z.number().int().min(1).max(6).default(3),
  marginV: z.number().int().min(200).max(1100).default(540),
  uppercase: z.boolean().default(true),
});

export type SubtitleStyle = z.infer<typeof SubtitleStyleSchema>;

export const StageRouteSchema = z.object({
  provider: z.string().min(1),
  model: z.string().optional(),
  fallback: z.string().nullable().optional(),
});

export const TtsRouteSchema = z.object({
  provider: z.string().min(1).default('edge-tts'),
  voice: z.string().default('fr-FR-HenriNeural'),
  rate: z.string().default('+5%'),
  fallback: z.string().nullable().optional(),
});

export const RenderRouteSchema = z.object({
  provider: z.string().min(1).default('ffmpeg-local'),
  preset: z.enum(['tiktok-1080p', 'reels-1080p', 'shorts-1080p']).default('tiktok-1080p'),
  transition: z.enum(['cut', 'fade']).default('cut'),
  musicVolumeDb: z.number().min(-35).max(-5).default(-18),
  useCharacterReference: z.boolean().default(true),
});

export const PipelineRoutingConfigSchema = z.object({
  research: StageRouteSchema.default({
    provider: 'xai',
    model: 'grok-4.20-0309-non-reasoning',
    fallback: null,
  }),
  script: StageRouteSchema.default({
    provider: 'xai',
    model: 'grok-4.20-0309-non-reasoning',
    fallback: null,
  }),
  image: StageRouteSchema.default({
    provider: 'xai',
    model: 'grok-imagine-image-2.0',
    fallback: null,
  }),
  video: StageRouteSchema.default({
    provider: 'xai',
    model: 'grok-imagine-video-1.5',
    fallback: 'ffmpeg-ken-burns',
  }),
  tts: TtsRouteSchema.default({
    provider: 'edge-tts',
    voice: 'fr-FR-HenriNeural',
    rate: '+5%',
    fallback: null,
  }),
  render: RenderRouteSchema.default({
    provider: 'ffmpeg-local',
    preset: 'tiktok-1080p',
    transition: 'cut',
    musicVolumeDb: -18,
    useCharacterReference: true,
  }),
});

export type PipelineRoutingConfig = z.infer<typeof PipelineRoutingConfigSchema>;

export const DEFAULT_ROUTING_CONFIG: PipelineRoutingConfig = PipelineRoutingConfigSchema.parse({});

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = SubtitleStyleSchema.parse({});

export const FRENCH_EDGE_VOICES = [
  { id: 'fr-FR-HenriNeural', label: 'Henri (FR — Masculin dynamique)', gender: 'M' },
  { id: 'fr-FR-RemyMultilingualNeural', label: 'Rémy (FR — Masculin narratif)', gender: 'M' },
  { id: 'fr-FR-DeniseNeural', label: 'Denise (FR — Féminin clair)', gender: 'F' },
  { id: 'fr-FR-VivienneMultilingualNeural', label: 'Vivienne (FR — Féminin storytelling)', gender: 'F' },
  { id: 'fr-FR-EloiseNeural', label: 'Éloïse (FR — Jeune & énergique)', gender: 'F' },
  { id: 'fr-CA-AntoineNeural', label: 'Antoine (FR-CA — Masculin)', gender: 'M' },
] as const;
