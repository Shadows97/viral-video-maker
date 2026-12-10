import { z } from 'zod';

export const SubtitleStyleSchema = z.object({
  fontName: z.string().default('DejaVu Sans'),
  fontSize: z.number().int().min(32).max(110).default(64),
  primaryColor: z.string().default('#FFFFFF'),
  highlightColor: z.string().default('#FFE600'),
  outlineColor: z.string().default('#000000'),
  outlineWidth: z.number().min(1).max(10).default(5),
  wordsPerGroup: z.number().int().min(1).max(6).default(1),
  groupingMode: z.enum(['FIXED', 'SMART_PHRASE']).default('FIXED'),
  keywordHighlight: z.boolean().default(false),
  marginV: z.number().int().min(180).max(1100).default(360),
  uppercase: z.boolean().default(true),
  ctaPosition: z.enum(['CENTER_END', 'TOP_SCENE']).default('CENTER_END'),
});

export type SubtitleStyle = z.infer<typeof SubtitleStyleSchema>;

export const StageRouteSchema = z.object({
  provider: z.string().min(1),
  model: z.string().optional(),
  /** Étapes qui demandent de la réflexion (fiche de décision, scénario). */
  reasoningModel: z.string().optional(),
  fallback: z.string().nullable().optional(),
});

export const DEFAULT_REASONING_SCRIPT_MODEL = 'grok-4.20-0309-reasoning';

/**
 * Modèle des étapes d'écriture (fiche de décision, scénario) : un modèle qui raisonne,
 * sauf si le réglage en désigne un autre. Les tâches rapides gardent `model`.
 */
export function reasoningModelFor(route: { provider: string; model?: string; reasoningModel?: string }): string | undefined {
  if (route.reasoningModel?.trim()) return route.reasoningModel.trim();
  return route.provider === 'xai' ? DEFAULT_REASONING_SCRIPT_MODEL : route.model;
}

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
    reasoningModel: DEFAULT_REASONING_SCRIPT_MODEL,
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
  { id: 'fr-FR-HenriNeural', label: 'Edge · Henri (FR — Masculin dynamique)', gender: 'M', provider: 'edge-tts' },
  { id: 'fr-FR-RemyMultilingualNeural', label: 'Edge · Rémy (FR — Masculin narratif)', gender: 'M', provider: 'edge-tts' },
  { id: 'fr-FR-DeniseNeural', label: 'Edge · Denise (FR — Féminin clair)', gender: 'F', provider: 'edge-tts' },
  { id: 'fr-FR-VivienneMultilingualNeural', label: 'Edge · Vivienne (FR — Féminin chaleureux)', gender: 'F', provider: 'edge-tts' },
  { id: 'fr-FR-EloiseNeural', label: 'Edge · Éloïse (FR — Jeune & énergique)', gender: 'F', provider: 'edge-tts' },
  { id: 'fr-CA-AntoineNeural', label: 'Edge · Antoine (FR-CA — Masculin)', gender: 'M', provider: 'edge-tts' },
] as const;

export const GEMINI_TTS_VOICES = [
  { id: 'gemini:Kore', voiceName: 'Kore', label: 'Gemini · Kore (Féminin expressif & dramatique)', gender: 'F', provider: 'google' },
  { id: 'gemini:Aoede', voiceName: 'Aoede', label: 'Gemini · Aoede (Féminin doux & chaleureux)', gender: 'F', provider: 'google' },
  { id: 'gemini:Leda', voiceName: 'Leda', label: 'Gemini · Leda (Féminin jeune & vif)', gender: 'F', provider: 'google' },
  { id: 'gemini:Zephyr', voiceName: 'Zephyr', label: 'Gemini · Zephyr (Féminin lumineux)', gender: 'F', provider: 'google' },
  { id: 'gemini:Puck', voiceName: 'Puck', label: 'Gemini · Puck (Masculin énergique & expressif)', gender: 'M', provider: 'google' },
  { id: 'gemini:Charon', voiceName: 'Charon', label: 'Gemini · Charon (Masculin posé & profond)', gender: 'M', provider: 'google' },
  { id: 'gemini:Fenrir', voiceName: 'Fenrir', label: 'Gemini · Fenrir (Masculin intense / antagoniste)', gender: 'M', provider: 'google' },
  { id: 'gemini:Orus', voiceName: 'Orus', label: 'Gemini · Orus (Masculin grave / sage)', gender: 'M', provider: 'google' },
] as const;

export const ELEVENLABS_DEFAULT_VOICES = [
  { id: 'elevenlabs:pNInz6obpgDQGcFmaJgB', voiceId: 'pNInz6obpgDQGcFmaJgB', label: 'ElevenLabs · Adam (Masculin profond)', gender: 'M', provider: 'elevenlabs' },
  { id: 'elevenlabs:ErXwobaYiN019PkySvjV', voiceId: 'ErXwobaYiN019PkySvjV', label: 'ElevenLabs · Antoni (Masculin jeune)', gender: 'M', provider: 'elevenlabs' },
  { id: 'elevenlabs:VR6AewLTigWG4xSOukaG', voiceId: 'VR6AewLTigWG4xSOukaG', label: 'ElevenLabs · Arnold (Masculin grave)', gender: 'M', provider: 'elevenlabs' },
  { id: 'elevenlabs:EXAVITQu4vr4xnSDxMaL', voiceId: 'EXAVITQu4vr4xnSDxMaL', label: 'ElevenLabs · Sarah (Féminin expressif)', gender: 'F', provider: 'elevenlabs' },
  { id: 'elevenlabs:21m00Tcm4TlvDq8ikWAM', voiceId: '21m00Tcm4TlvDq8ikWAM', label: 'ElevenLabs · Rachel (Féminin doux)', gender: 'F', provider: 'elevenlabs' },
  { id: 'elevenlabs:XB0fDUnXU5powFXDhCwa', voiceId: 'XB0fDUnXU5powFXDhCwa', label: 'ElevenLabs · Charlotte (Féminin dramatique)', gender: 'F', provider: 'elevenlabs' },
] as const;

export const ALL_VOICE_OPTIONS = [
  ...FRENCH_EDGE_VOICES,
  ...GEMINI_TTS_VOICES,
  ...ELEVENLABS_DEFAULT_VOICES,
] as const;
