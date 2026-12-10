import { z } from 'zod';

export const PipelineStageEnum = z.enum([
  'TOPIC',      // Étape 1 : Sujet / veille virale
  'SCRIPT',     // Étape 2 : Scénario & découpage
  'CHARACTERS', // Étape 3 : Proposition & sélection personnage
  'SCENES',     // Étape 4 : Images & prévisualisation des scènes avant vidéo
  'VIDEOS',     // Étape 5 : Animation vidéo (IA / Ken Burns)
  'EXPORT',     // Étape 6 : Voix off, montage MP4 & miniature virale
]);

export type PipelineStage = z.infer<typeof PipelineStageEnum>;

export const STAGE_ORDER: PipelineStage[] = [
  'TOPIC',
  'SCRIPT',
  'CHARACTERS',
  'SCENES',
  'VIDEOS',
  'EXPORT',
];

export const STAGE_LABELS: Record<PipelineStage, { number: number; title: string; shortTitle: string }> = {
  TOPIC: { number: 1, title: 'Idée & Niche', shortTitle: 'Idée' },
  SCRIPT: { number: 2, title: 'Histoire & Découpage', shortTitle: 'Histoire' },
  CHARACTERS: { number: 3, title: 'Personnages & Voix', shortTitle: 'Personnages' },
  SCENES: { number: 4, title: 'Images des scènes', shortTitle: 'Images' },
  VIDEOS: { number: 5, title: 'Clips animés', shortTitle: 'Clips animés' },
  EXPORT: { number: 6, title: 'Vidéo finale & Couverture', shortTitle: 'Vidéo finale' },
};

export const VideoResolutionEnum = z.enum(['720p', '480p']);
export type VideoResolution = z.infer<typeof VideoResolutionEnum>;

export const ProjectFormatEnum = z.enum(['FACELESS_NARRATION', 'ANIMATED_SHORT', 'DIALOGUE_SCENES']);
export type ProjectFormat = z.infer<typeof ProjectFormatEnum>;

export const ProjectAudioModeEnum = z.enum([
  'SINGLE_TTS',
  'MULTI_VOICE_TTS',
  'NATIVE_VIDEO',
  'HYBRID_LIPSYNC_TTS',
  'NATIVE_LIPSYNC_STS',
]);
export type ProjectAudioMode = z.infer<typeof ProjectAudioModeEnum>;

export const ViralFormulaEnum = z.enum([
  'CLASSIC_DRAMA',
  'FOREHEAD_COUNTER',
  'COMPLEX_TRANSFORMATION',
  'ENCHANTED_ROYAL_TEST',
  'ADVENTURE_SURVIVAL',
]);
export type ViralFormula = z.infer<typeof ViralFormulaEnum>;

export const BgmMoodEnum = z.enum([
  'AUTO',
  'DRAMATIC_PIANO',
  'FAIRY_WONDER',
  'SUSPENSE_PAD',
  'LIGHT_PLUCK',
  'TENSE_PULSE',
]);
export type BgmMood = z.infer<typeof BgmMoodEnum>;

export const ShotTypeEnum = z.enum([
  'MCU_SPEAKER',
  'TWO_SHOT',
  'WIDE_ESTABLISHING',
  'ACTION_INSERT',
]);
export type ShotType = z.infer<typeof ShotTypeEnum>;

function normalizeShotType(val: unknown): ShotType {
  if (typeof val !== 'string') return 'MCU_SPEAKER';
  const u = val.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (ShotTypeEnum.safeParse(u).success) return u as ShotType;
  if (u.includes('INSERT') || u.includes('DETAIL') || u.includes('PROP') || u.includes('HAND')) {
    return 'ACTION_INSERT';
  }
  if (u.includes('TWO') || u.includes('DUO') || u.includes('PAIR')) return 'TWO_SHOT';
  if (u.includes('WIDE') || u.includes('ESTAB') || u.includes('GROUP')) return 'WIDE_ESTABLISHING';
  return 'MCU_SPEAKER';
}

export const ResilientShotTypeSchema = z.preprocess(normalizeShotType, ShotTypeEnum);

export const SceneTransitionEnum = z.enum(['CUT', 'FADE_BLACK', 'DISSOLVE']);
export type SceneTransition = z.infer<typeof SceneTransitionEnum>;

function normalizeSceneTransition(val: unknown): SceneTransition {
  if (typeof val !== 'string') return 'CUT';
  const u = val.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (SceneTransitionEnum.safeParse(u).success) return u as SceneTransition;
  if (u.includes('BLACK') || u.includes('FADE')) return 'FADE_BLACK';
  if (u.includes('DISSOLVE') || u.includes('CROSS')) return 'DISSOLVE';
  return 'CUT';
}

export const ResilientSceneTransitionSchema = z.preprocess(
  normalizeSceneTransition,
  SceneTransitionEnum,
);

const optionalText = z
  .string()
  .nullish()
  .transform((v) => v ?? undefined);

export const DialogueLineSchema = z.object({
  speaker: z.string().min(1),
  line_fr: z.string().min(1),
  emotion: z.string().optional().default('expressive'),
  /** Mot mis en couleur dans le sous-titre (scènes dialoguées). */
  keyword_fr: optionalText,
});

export type DialogueLine = z.infer<typeof DialogueLineSchema>;

export const NarrativeBeatEnum = z.enum([
  'HOOK',
  'OPEN_LOOP',
  'TENSION',
  'REHOOK_TWIST',
  'CLIMAX',
  'CLIFFHANGER',
  'OUTRO',
]);

export type NarrativeBeat = z.infer<typeof NarrativeBeatEnum>;

function normalizeBeat(val: unknown): NarrativeBeat {
  if (typeof val !== 'string') return 'TENSION';
  const upper = val.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (NarrativeBeatEnum.safeParse(upper).success) return upper as NarrativeBeat;
  if (upper.includes('HOOK') && upper.includes('RE')) return 'REHOOK_TWIST';
  if (upper.includes('TWIST') || upper.includes('TURN')) return 'REHOOK_TWIST';
  if (upper.includes('HOOK') || upper.includes('INTRO')) return 'HOOK';
  if (upper.includes('OPEN') || upper.includes('LOOP') || upper.includes('SETUP')) return 'OPEN_LOOP';
  if (upper.includes('CLIMAX') || upper.includes('PEAK')) return 'CLIMAX';
  if (upper.includes('CLIFF') || upper.includes('SUSPENSE_END')) return 'CLIFFHANGER';
  if (upper.includes('OUTRO') || upper.includes('END') || upper.includes('CTA') || upper.includes('CHUTE')) {
    return 'OUTRO';
  }
  return 'TENSION';
}

export const ResilientNarrativeBeatSchema = z.preprocess(normalizeBeat, NarrativeBeatEnum);

export const VisualBibleSchema = z.object({
  art_style: z.string().min(3),
  color_palette: z.string().min(3),
  lighting: z.string().min(3),
  character_sheet: z.string().min(3),
  environment_rules: z.string().min(3),
});

export type VisualBible = z.infer<typeof VisualBibleSchema>;

export const CharacterProposalSchema = z.object({
  name: z.string().min(1),
  role: z.string().optional().default('Personnage'),
  archetype: z.string().optional().default('Expressif'),
  visual_description_en: z.string().min(5),
  portrait_prompt_en: z.string().min(5),
  consistency_tokens_en: z.string().min(3),
  vocal_profile_en: z.string().optional().default(''),
  voice_id: z.string().optional().default('fr-FR-HenriNeural'),
  is_primary: z.boolean().optional().default(false),
});

export type CharacterProposal = z.infer<typeof CharacterProposalSchema>;

export const SceneDraftSchema = z.object({
  index: z.coerce.number().int().min(1),
  beat: ResilientNarrativeBeatSchema.default('TENSION'),
  shot_type: ResilientShotTypeSchema.default('MCU_SPEAKER'),
  narration_fr: z.string().optional().default(''),
  estimated_duration: z.coerce.number().min(1.5).max(15).default(4.0),
  image_prompt_en: z.string().min(5),
  motion_prompt_en: z.string().optional().default('Subtle cinematic camera motion'),
  characters_in_scene: z.array(z.string()).optional().default([]),
  dialogues: z.array(DialogueLineSchema).optional().default([]),
  sfx_en: z.string().optional().default(''),
  character_state_override_en: z.string().optional().default(''),
  transition_out: ResilientSceneTransitionSchema.default('CUT'),
  continue_from_previous: z.boolean().optional().default(false),
  start_state_en: optionalText,
  end_state_en: optionalText,
  card_fr: optionalText,
});

export type SceneDraft = z.infer<typeof SceneDraftSchema>;

export const DecisionSheetCastItemSchema = z.object({
  name: z.string().min(1),
  material_or_type: z.string().optional().default(''),
  age: z.string().optional().default(''),
  role: z.string().optional().default(''),
  hue: z.string().optional().default(''),
  mark: z.string().optional().default(''),
  outfit: z.string().optional().default(''),
  goal: z.string().optional().default(''),
  voice_summary: z.string().optional().default(''),
});

export type DecisionSheetCastItem = z.infer<typeof DecisionSheetCastItemSchema>;

export const DecisionSheetSchema = z.object({
  title_options: z.array(z.string().min(2)).min(1).max(5).default([]),
  selected_title: z.string().min(2),
  summary_fr: z.string().min(5),
  engine_fr: z.string().min(3),
  obstacle_rule_fr: z.string().min(3),
  twist_fr: z.string().min(3),
  visible_mark_fr: z.string().optional().default(''),
  on_screen_metric_rule_fr: z.string().optional().default(''),
  single_location_en: z.string().min(3),
  cast: z.array(DecisionSheetCastItemSchema).min(1).max(4).default([]),
  beats_outline: z.array(z.string().min(3)).min(3).max(20).default([]),
  opening_line_options: z.array(z.string().min(3)).min(1).max(5).default([]),
  selected_opening_line: z.string().min(3),
});

export type DecisionSheet = z.infer<typeof DecisionSheetSchema>;

export const StructuredStoryboardSchema = z.object({
  title_fr: z.string().min(2),
  full_voiceover_fr: z.string().optional().default(''),
  word_count: z.coerce.number().int().min(0).optional().default(0),
  visual_bible_en: VisualBibleSchema,
  signature_prop_en: z.string().optional().default(''),
  ending_cta_fr: z.string().optional().default(''),
  hook_title_fr: optionalText,
  hook_keyword_fr: optionalText,
  hook_options_fr: z
    .array(
      z.object({
        text: z.string(),
        archetype: z.string().optional(),
        clarity: z.coerce.number().optional(),
        curiosity: z.coerce.number().optional(),
        emotion: z.coerce.number().optional(),
        fit: z.coerce.number().optional(),
      }),
    )
    .optional()
    .default([]),
  publish_caption_fr: z.string().optional().default(''),
  publish_hashtags: z.array(z.string()).optional().default([]),
  bgm_mood: BgmMoodEnum.optional().default('DRAMATIC_PIANO'),
  cast_plan: z.array(CharacterProposalSchema).optional().default([]),
  scenes: z.array(SceneDraftSchema).min(4).max(30),
});

export type StructuredStoryboard = z.infer<typeof StructuredStoryboardSchema>;

export const ResearchSourceModeEnum = z.enum(['tiktok', 'all', 'x_only', 'web_only']);
export type ResearchSourceMode = z.infer<typeof ResearchSourceModeEnum>;

export const ResearchResultSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(3),
  platform: z.string().optional().default('TikTok'),
  viral_angle_fr: z.string().min(5),
  viral_signal: z.string().optional().default(''),
  summary_fr: z.string().min(10),
  original_language: z.string().default('en'),
  source_name: z.string().default('TikTok / Web'),
  source_url: z.string().optional().default(''),
  hashtags: z.array(z.string()).optional().default([]),
  hook_idea_fr: z.string().min(5),
  retention_score: z.number().min(1).max(10).default(8),
});

export type ResearchResult = z.infer<typeof ResearchResultSchema>;

export const ResearchResponseSchema = z.object({
  results: z.array(ResearchResultSchema).min(1).max(15),
});

export const CharacterProposalsResponseSchema = z.object({
  proposals: z.array(CharacterProposalSchema).min(1).max(6),
});

export const ThumbnailConceptSchema = z.object({
  concept_name: z.string().min(2),
  hook_text_fr: z.string().min(2).max(50),
  visual_prompt_en: z.string().min(15),
  composition_notes: z.string().default(''),
});

export type ThumbnailConcept = z.infer<typeof ThumbnailConceptSchema>;

export const ThumbnailConceptsResponseSchema = z.object({
  concepts: z.array(ThumbnailConceptSchema).min(1).max(5),
});

export const WordTimestampSchema = z.object({
  word: z.string(),
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
});

export type WordTimestamp = z.infer<typeof WordTimestampSchema>;

export function countFrenchWords(text: string): number {
  const cleaned = text
    .replace(/[’']/g, ' ')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function estimateSpeechSeconds(wordCount: number, wordsPerSecond = 2.55): number {
  return Math.round((wordCount / wordsPerSecond) * 10) / 10;
}

export function isStageUnlocked(target: PipelineStage, validatedStages: string[]): boolean {
  const idx = STAGE_ORDER.indexOf(target);
  if (idx <= 0) return true;
  const previous = STAGE_ORDER[idx - 1];
  return validatedStages.includes(previous);
}
