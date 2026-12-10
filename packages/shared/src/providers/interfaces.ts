import type {
  BgmMood,
  CharacterProposal,
  DecisionSheet,
  DialogueLine,
  NarrativeBeat,
  ProjectAudioMode,
  ProjectFormat,
  ResearchResult,
  SceneTransition,
  StructuredStoryboard,
  ThumbnailConcept,
  VideoResolution,
  ViralFormula,
  VisualBible,
  WordTimestamp,
} from '../schemas/storyboard.schema';
import type { SubtitleStyle } from '../schemas/routing.schema';
import type { CharacterSheetMode, CharacterStyleId } from '../constants/character-templates';
import type { StoryboardReviewSummary } from '../validation/storyboard-lint';

export type ProviderCapability = 'research' | 'script' | 'image' | 'video' | 'tts' | 'render';

export interface ProviderUsage {
  provider: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  imagesCount?: number;
  videoSeconds?: number;
  audioCharacters?: number;
  costUsd: number;
  durationMs: number;
}

export interface ProviderResult<T> {
  data: T;
  usage: ProviderUsage;
}

export interface ProviderExecutionContext {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  signal?: AbortSignal;
}

export interface ResearchRequest {
  topic: string;
  languages: string[];
  timeframe: '24h' | '7d' | '30d';
  sourceMode?: 'tiktok' | 'all' | 'x_only' | 'web_only';
  count?: number;
  systemPrompt?: string;
}

export interface ScriptRequest {
  title?: string;
  sourceContent: string;
  visualStyleHint?: string;
  projectFormat?: ProjectFormat;
  viralFormula?: ViralFormula;
  nicheId?: string;
  userTwist?: string;
  keptMechanic?: string;
  isPartOneCliffhanger?: boolean;
  decisionSheet?: DecisionSheet;
  episodeNumber?: number;
  previousEpisodeContext?: string;
  targetDurationSec?: number;
  targetWordCountMin?: number;
  targetWordCountMax?: number;
  systemPrompt?: string;
  enableScriptDoctor?: boolean;
}

export interface DecisionSheetRequest {
  title?: string;
  sourceContent: string;
  projectFormat?: ProjectFormat;
  viralFormula?: ViralFormula;
  nicheId?: string;
  userTwist?: string;
  keptMechanic?: string;
  isPartOneCliffhanger?: boolean;
  episodeNumber?: number;
  previousEpisodeContext?: string;
  systemPrompt?: string;
}

export interface GeneratedStoryboardWithReview extends StructuredStoryboard {
  review_summary?: StoryboardReviewSummary;
}

export interface CharacterProposalRequest {
  title: string;
  fullScript: string;
  visualBible: VisualBible;
  projectFormat?: ProjectFormat;
  characterStyleId?: CharacterStyleId;
  customStylePrompt?: string;
  expectedCharacterNames?: string[];
  signaturePropEn?: string;
  count?: number;
  systemPrompt?: string;
}

export interface CharacterSheetPromptRequest {
  title: string;
  fullScript: string;
  visualBible: VisualBible;
  mode: CharacterSheetMode;
  characterStyleId?: CharacterStyleId;
  customStylePrompt?: string;
  scenicBackdrop?: boolean;
  expectedCharacterNames?: string[];
  characterSpecs?: Array<{
    name: string;
    role?: string;
    visualDescriptionEn: string;
    consistencyTokensEn: string;
    isPrimary?: boolean;
  }>;
  signaturePropEn?: string;
}

export interface ThumbnailProposalRequest {
  title: string;
  fullScript: string;
  visualBible: VisualBible;
  selectedCharacterDescription?: string;
  count?: number;
  systemPrompt?: string;
}

export interface ReferenceImageInput {
  label: string;
  buffer: Buffer;
  mimeType: string;
}

export interface ImageRequest {
  prompt: string;
  visualBible?: VisualBible;
  artDirectionOverrideEn?: string;
  characterTokens?: string;
  signaturePropEn?: string;
  referenceImageBuffer?: Buffer;
  referenceImageMimeType?: string;
  referenceImages?: ReferenceImageInput[];
  aspectRatio: '9:16' | '16:9' | '1:1';
  /** Retouche d'une image fournie : échouer plutôt que d'inventer une image sans elle. */
  editOnly?: boolean;
}

export interface MediaAsset {
  buffer: Buffer;
  mimeType: string;
  extension: string;
  width?: number;
  height?: number;
  durationMs?: number;
}

export interface VideoRequest {
  imageBuffer: Buffer;
  imageMimeType: string;
  motionPrompt: string;
  durationSec: number;
  aspectRatio: '9:16';
  resolution?: VideoResolution;
  sceneIndex?: number;
  visibleCharacters?: string[];
  speakerVocalProfiles?: Record<string, string>;
  dialogues?: DialogueLine[];
  sfxEn?: string;
  generateNativeAudio?: boolean;
  qaFeedbackHintEn?: string;
  /** Consigne envoyée telle quelle, sans les ajouts automatiques du provider. */
  promptOverride?: string;
  /** Images de référence (fiche personnages), citées <IMAGE_1>… après l'image de départ. */
  referenceImages?: ReferenceImageInput[];
}

export interface TTSRequest {
  text: string;
  voice: string;
  rate?: string;
  emotion?: string;
}

export interface AudioAssetWithTimestamps {
  buffer: Buffer;
  mimeType: string;
  extension: string;
  durationMs: number;
  words: WordTimestamp[];
}

export interface RenderSceneInput {
  order: number;
  beat?: NarrativeBeat;
  videoPath: string;
  audioPath?: string;
  audioDurationMs?: number;
  useNativeAudio?: boolean;
  useHybridVoiceOverlay?: boolean;
  narrationText?: string;
  dialogues?: DialogueLine[];
  transitionOut?: SceneTransition;
  words: WordTimestamp[];
}

export interface RenderRequest {
  scenes: RenderSceneInput[];
  audioMode?: ProjectAudioMode;
  bgmMood?: BgmMood;
  trimSilences?: boolean;
  endingCtaText?: string;
  musicPath?: string;
  musicVolumeDb: number;
  transition: 'cut' | 'fade';
  subtitleStyle: SubtitleStyle;
  outputPath: string;
  workDir: string;
  onProgress?: (pct: number, message: string) => Promise<void> | void;
}

export interface RenderedVideoAsset {
  outputPath: string;
  durationMs: number;
  fileSizeBytes: number;
  width: number;
  height: number;
}

export interface ThumbnailOverlayRequest {
  inputImagePath: string;
  outputImagePath: string;
  hookText: string;
  accentColor?: string;
}

export interface Scene1ThumbnailRequest {
  inputImagePath: string;
  outputImagePath: string;
  titleText: string;
  partBadgeText?: string;
  accentColor?: string;
}

export interface ProviderHealthResult {
  ok: boolean;
  latencyMs: number;
  availableModels?: string[];
  message: string;
}

export interface IResearchProvider {
  readonly name: string;
  searchTrending(
    req: ResearchRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<ResearchResult[]>>;
}

export interface IScriptProvider {
  readonly name: string;
  generateDecisionSheet?(
    req: DecisionSheetRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<DecisionSheet>>;
  generateScript(
    req: ScriptRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<GeneratedStoryboardWithReview>>;
  proposeCharacters(
    req: CharacterProposalRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<CharacterProposal[]>>;
  draftCharacterSheetPrompt(
    req: CharacterSheetPromptRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<{ prompt: string; characterNames: string[] }>>;
  proposeThumbnails(
    req: ThumbnailProposalRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<ThumbnailConcept[]>>;
}

export interface IImageProvider {
  readonly name: string;
  generateImage(
    req: ImageRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<MediaAsset>>;
}

export interface IVideoProvider {
  readonly name: string;
  animateScene(
    req: VideoRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<MediaAsset>>;
}

export interface ITTSProvider {
  readonly name: string;
  synthesizeSpeech(
    req: TTSRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<AudioAssetWithTimestamps>>;
}

export interface IRenderProvider {
  readonly name: string;
  renderTimeline(req: RenderRequest): Promise<ProviderResult<RenderedVideoAsset>>;
  renderThumbnailOverlay(req: ThumbnailOverlayRequest): Promise<void>;
  renderScene1Thumbnail(req: Scene1ThumbnailRequest): Promise<void>;
}

export interface IProviderHealthCheck {
  readonly name: string;
  testConnection(apiKey: string, baseUrl?: string): Promise<ProviderHealthResult>;
}

export interface ProviderCatalogEntry {
  id: string;
  displayName: string;
  requiresApiKey: boolean;
  capabilities: ProviderCapability[];
  defaultModels: Partial<Record<ProviderCapability, string[]>>;
  implementedV1: boolean;
  description: string;
}

export const PROVIDER_CATALOG: ProviderCatalogEntry[] = [
  {
    id: 'xai',
    displayName: 'xAI (Grok)',
    requiresApiKey: true,
    capabilities: ['research', 'script', 'image', 'video'],
    defaultModels: {
      research: ['grok-4.20-0309-non-reasoning', 'grok-4.20-0309-reasoning', 'grok-4.6', 'grok-4.7'],
      script: ['grok-4.20-0309-non-reasoning', 'grok-4.20-0309-reasoning', 'grok-4.6', 'grok-4.7'],
      image: ['grok-imagine-image-2.0', 'grok-imagine-image'],
      video: ['grok-imagine-video-1.5', 'grok-imagine-video-1.5-lite', 'grok-imagine-video'],
    },
    implementedV1: true,
    description: 'Provider tout-en-un V1 : Live Search Web+X, Scénario JSON, Images & Vidéo.',
  },
  {
    id: 'ffmpeg-ken-burns',
    displayName: 'FFmpeg Ken Burns (Local / Éco)',
    requiresApiKey: false,
    capabilities: ['video'],
    defaultModels: {
      video: ['ken-burns-30fps'],
    },
    implementedV1: true,
    description: 'Animation caméra Zoom/Pan fluide 100 % locale sans consommation de crédits vidéo.',
  },
  {
    id: 'edge-tts',
    displayName: 'Microsoft Edge-TTS (Gratuit)',
    requiresApiKey: false,
    capabilities: ['tts'],
    defaultModels: {
      tts: ['fr-FR-HenriNeural', 'fr-FR-DeniseNeural', 'fr-FR-RemyMultilingualNeural', 'fr-FR-VivienneMultilingualNeural'],
    },
    implementedV1: true,
    description: 'Voix neuronales francophones gratuites avec timestamps mot-à-mot.',
  },
  {
    id: 'ffmpeg-local',
    displayName: 'FFmpeg Worker (Local)',
    requiresApiKey: false,
    capabilities: ['render'],
    defaultModels: {
      render: ['tiktok-1080p', 'reels-1080p', 'shorts-1080p'],
    },
    implementedV1: true,
    description: 'Assemblage vidéo 1080×1920, audio ducking -18 dB et sous-titres dynamiques ASS.',
  },
  {
    id: 'google',
    displayName: 'Google Gemini (TTS Émotionnel & Multi-Voix)',
    requiresApiKey: true,
    capabilities: ['tts'],
    defaultModels: {
      tts: ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'],
    },
    implementedV1: true,
    description:
      'Synthèse vocale francophone ultra-naturelle pilotée par émotions (pleurs, rires, murmures, colère) et multi-locuteurs (Kore, Puck, Aoede, Charon, Fenrir, Leda...).',
  },
  {
    id: 'elevenlabs',
    displayName: 'ElevenLabs (TTS & Speech-to-Speech Lip-Sync 1:1)',
    requiresApiKey: true,
    capabilities: ['tts'],
    defaultModels: {
      tts: ['eleven_multilingual_v2', 'eleven_multilingual_sts_v2'],
    },
    implementedV1: true,
    description:
      'Voix ultra-expressives + conversion Speech-to-Speech (remplace le timbre de l’audio vidéo Grok par la voix fixe du personnage en gardant 100 % du lip-sync).',
  },
  {
    id: 'openai',
    displayName: 'OpenAI (V2 Ready)',
    requiresApiKey: true,
    capabilities: ['script', 'image', 'tts'],
    defaultModels: {
      script: ['gpt-4.1', 'gpt-4o'],
      image: ['gpt-image-1'],
      tts: ['gpt-4o-mini-tts'],
    },
    implementedV1: false,
    description: 'Prêt à brancher en V2 via ProviderRegistry.',
  },
  {
    id: 'anthropic',
    displayName: 'Anthropic Claude (V2 Ready)',
    requiresApiKey: true,
    capabilities: ['script'],
    defaultModels: {
      script: ['claude-sonnet-4-5', 'claude-opus-4-5'],
    },
    implementedV1: false,
    description: 'Prêt à brancher en V2 pour la scénarisation haute rétention.',
  },
];
