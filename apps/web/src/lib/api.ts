import type {
  BgmMood,
  CharacterSheetMode,
  CharacterStyleId,
  DecisionSheet,
  DialogueLine,
  NicheId,
  PipelineRoutingConfig,
  PipelineStage,
  ProjectAudioMode,
  ProjectFormat,
  ProviderCatalogEntry,
  ResearchResult,
  SceneTransition,
  ShotType,
  StoryboardReviewSummary,
  SubtitleStyle,
  VideoResolution,
  ViralFormula,
  VisualBible,
  WordTimestamp,
} from '@virale/shared';

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

export function mediaUrl(key?: string | null, downloadName?: string): string {
  if (!key) return '';
  const base = `${API_BASE}/api/media/${key.split('/').map(encodeURIComponent).join('/')}`;
  if (downloadName) {
    return `${base}?download=${encodeURIComponent(downloadName)}`;
  }
  return base;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const res = await fetch(`${API_BASE}/api${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    },
    cache: 'no-store',
  });

  if (res.status === 401 && typeof window !== 'undefined' && window.location.pathname !== '/login') {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.assign(`/login?next=${next}`);
  }

  if (!res.ok) {
    let msg = `Erreur HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (typeof errBody?.message === 'string') msg = errBody.message;
      else if (Array.isArray(errBody?.message)) msg = errBody.message.join(', ');
    } catch {
      const txt = await res.text().catch(() => '');
      if (txt) msg = txt;
    }
    throw new Error(msg);
  }

  return (await res.json()) as T;
}

export interface CharacterOptionDto {
  id: string;
  projectId: string;
  name: string;
  role: string;
  archetype: string;
  visualDescriptionEn: string;
  portraitPromptEn: string;
  consistencyTokensEn: string;
  vocalProfileEn: string | null;
  voiceId: string | null;
  voiceSampleKey: string | null;
  isPrimary: boolean;
  imageKey: string | null;
  isSelected: boolean;
  status: string;
  errorLog: string | null;
}

export interface SceneDto {
  startStateEn?: string | null;
  endStateEn?: string | null;
  cardTextFr?: string | null;
  id: string;
  projectId: string;
  order: number;
  beat: string;
  shotType?: ShotType;
  narrationText: string;
  estimatedDurationSec: number;
  imagePrompt: string;
  motionPrompt: string;
  charactersInScene: string[] | null;
  dialogues: DialogueLine[] | null;
  sfxEn: string | null;
  characterStateOverrideEn?: string | null;
  transitionOut?: SceneTransition;
  continueFromPrevious: boolean;
  imageKey: string | null;
  videoKey: string | null;
  videoMode: 'AI' | 'KEN_BURNS';
  qaStatus?: string;
  qaScore?: number | null;
  qaIssues?: string[] | null;
  videoAttempts?: number;
  audioKey: string | null;
  audioDurationMs: number | null;
  wordTimestamps: WordTimestamp[] | null;
  status: string;
  errorLog: string | null;
}

export interface ThumbnailOptionDto {
  id: string;
  projectId: string;
  conceptName: string;
  hookTextFr: string;
  visualPromptEn: string;
  compositionNotes: string;
  showTextOverlay: boolean;
  rawImageKey: string | null;
  finalImageKey: string | null;
  isSelected: boolean;
  status: string;
  errorLog: string | null;
}

export interface JobLogDto {
  id: string;
  sceneId: string | null;
  stage: string;
  providerUsed: string;
  modelUsed: string;
  tokensOrUnits: Record<string, unknown> | null;
  costUsd: number;
  durationMs: number;
  status: string;
  errorMessage: string | null;
  createdAt: string;
}

export interface ProjectSummaryDto {
  id: string;
  title: string;
  niche: string;
  status: string;
  currentStage: PipelineStage;
  validatedStages: PipelineStage[];
  progressPct: number;
  wordCount: number;
  finalVideoKey: string | null;
  finalDurationMs: number | null;
  estimatedCostUsd: number;
  coverImageKey: string | null;
  scenesCount: number;
  imagesReadyCount: number;
  videosReadyCount: number;
  createdAt: string;
}

export interface ProjectDetailDto {
  id: string;
  title: string;
  niche: string;
  sourceContent: string;
  sourceUrl: string | null;
  visualStyleHint: string | null;
  projectFormat: ProjectFormat;
  audioMode: ProjectAudioMode;
  viralFormula?: ViralFormula;
  userTwist?: string | null;
  keptMechanic?: string | null;
  nicheId?: NicheId;
  isPartOneCliffhanger?: boolean;
  decisionSheet?: DecisionSheet | null;
  decisionApproved?: boolean;
  videoResolution?: VideoResolution;
  trimSilences?: boolean;
  publishCaptionFr?: string | null;
  publishHashtags?: string[] | null;
  parentProjectId?: string | null;
  episodeNumber?: number;
  previousEpisodeSummary?: string | null;
  bgmMood?: BgmMood;
  scriptReview?: StoryboardReviewSummary | null;
  qaEnabled?: boolean;
  qaMaxAutoRetries?: number;
  qaBudgetUsd?: number;
  qaMinScore?: number;
  videoBudgetUsd?: number;
  hookTitleFr?: string | null;
  hookKeywordFr?: string | null;
  signaturePropEn: string | null;
  endingCtaText: string | null;
  status: string;
  currentStage: PipelineStage;
  validatedStages: PipelineStage[];
  progressPct: number;
  routingOverride: PipelineRoutingConfig | null;
  subtitleStyle: SubtitleStyle | null;
  musicAssetId: string | null;
  visualBible: VisualBible | null;
  fullScript: string | null;
  wordCount: number;
  selectedCharacterId: string | null;
  skipCharacter: boolean;
  characterSheetMode: CharacterSheetMode;
  characterStyleId: CharacterStyleId;
  customStylePrompt: string | null;
  characterSheetPrompt: string | null;
  characterSheetImageKey: string | null;
  characterSheetStatus: string;
  closedLoopEnding: boolean;
  selectedThumbnailId: string | null;
  finalVideoKey: string | null;
  finalDurationMs: number | null;
  estimatedCostUsd: number;
  errorMessage: string | null;
  createdAt: string;
  characters: CharacterOptionDto[];
  scenes: SceneDto[];
  thumbnails: ThumbnailOptionDto[];
  jobLogs: JobLogDto[];
}

export interface MaskedCredentialDto {
  id: string;
  providerName: string;
  maskedKey: string;
  isActive: boolean;
  updatedAt: string;
}

export interface SettingsDto {
  id: string;
  defaultRoutingConfig: PipelineRoutingConfig;
  defaultSubtitleStyle: SubtitleStyle;
  researchSystemPrompt: string;
  scriptSystemPrompt: string;
  characterSystemPrompt: string;
  thumbnailSystemPrompt: string;
  retentionDays: number;
  providerCatalog: ProviderCatalogEntry[];
  frenchVoices: Array<{ id: string; label: string; gender: string; provider?: string }>;
  defaultPrompts: {
    researchSystemPrompt: string;
    scriptSystemPrompt: string;
    characterSystemPrompt: string;
    thumbnailSystemPrompt: string;
  };
}

export interface PresetDto {
  id: string;
  name: string;
  description: string;
  routingConfig: PipelineRoutingConfig;
  subtitleStyle: SubtitleStyle;
  isDefault: boolean;
}

export interface MusicAssetDto {
  id: string;
  name: string;
  s3Key: string;
  createdAt: string;
}

export interface ResearchSearchResponseDto {
  provider: string;
  model: string;
  durationMs: number;
  estimatedCostUsd: number;
  results: ResearchResult[];
}
