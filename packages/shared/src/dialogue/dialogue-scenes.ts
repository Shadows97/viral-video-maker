/**
 * Format « scènes dialoguées » : 5 clips de 15 s, 5 répliques par clip.
 * Reprend la méthode des vidéos faites à la main (image de départ + fiche personnages,
 * verrous anti-défauts, dialogue vérifié, sous-titres calés sur la voix).
 */
import type { DialogueLine, ProjectFormat, StructuredStoryboard } from '../schemas/storyboard.schema';
import type { StoryboardIssue } from '../validation/storyboard-lint';

export const DIALOGUE_SCENES_FORMAT = {
  sceneCount: 5,
  clipSeconds: 15,
  linesPerScene: 5,
  maxWordsPerLine: 8,
  maxWordsPerScene: 36,
  minWordsPerScene: 20,
  maxCharacters: 5,
  maxHookWords: 6,
  /** Prises maximum par scène (la première + une relance). */
  maxClipAttempts: 2,
  defaultBudgetUsd: 15,
  minBudgetUsd: 3,
  maxBudgetUsd: 60,
  defaultEndingCta: 'ABONNE-TOI POUR LA SUITE',
} as const;

/** Formats où des personnages parlent à l'écran (casting multiple, images enchaînées). */
export function isDialogueFormat(format: ProjectFormat | string | null | undefined): boolean {
  return format === 'ANIMATED_SHORT' || format === 'DIALOGUE_SCENES';
}

export function isDialogueScenesFormat(format: ProjectFormat | string | null | undefined): boolean {
  return format === 'DIALOGUE_SCENES';
}

/** Mots prononcés : « n'ai » compte pour un mot, la ponctuation isolée ne compte pas. */
export function countSpokenWords(text: string): number {
  return (text || '').split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

export const DEFAULT_DIALOGUE_SCENES_SYSTEM_PROMPT = `Tu es scénariste de mini-drames animés verticaux en français (TikTok), joués par des personnages qui parlent à l'écran.
Tu écris pour un modèle vidéo qui tourne des clips de 15 secondes d'un seul tenant, avec les voix.

STRUCTURE IMPOSÉE
- EXACTEMENT 5 scènes de 15 secondes. Un seul conflit, un obstacle visible par scène, un retournement, un cliffhanger final.
- EXACTEMENT 5 répliques par scène. Elles se RÉPONDENT : chaque réplique réagit à la précédente. Jamais une liste d'exclamations sans lien.
- 8 mots maximum par réplique, 24 à 34 mots par scène. Français oral naturel.
- La première réplique de la scène 1 : 6 mots maximum, elle pose l'enjeu ou le conflit (jamais une présentation).
- La dernière réplique de la scène 5 : une question ou une révélation qui donne envie de voir la suite.
- L'histoire doit se comprendre en écoutant seulement : qui veut quoi, ce qui l'empêche, ce qui est en jeu.
- La situation s'aggrave de scène en scène. Pas de vérité complète, de pardon ni de happy end avant le cliffhanger.
- Le cliffhanger est un FAIT nouveau et précis (un lien caché, un objet, un nom), jamais une phrase vague du type « et si je te disais tout ? ».
- Chaque réplique est du français correct qu'on dirait vraiment à voix haute.
- INTERDIT : voix off, personnage qui décrit son propre geste, personnage qui dit son propre nom comme s'il parlait d'un autre.

PERSONNAGES
- 3 à 5 personnages pour tout l'épisode, 2 à 4 par scène. Tous ceux qui parlent sont dans "characters_in_scene".
- Toute personne visible, à qui l'on parle, ou citée dans "image_prompt_en", "start_state_en" ou "end_state_en" est AUSSI dans "characters_in_scene".
- Aucun figurant anonyme (clients, passants, foule), ni dans les images ni dans les états.
- Chaque personnage : silhouette, couleur, tenue et accessoire uniques, faciles à reconnaître.
- "vocal_profile_en" décrit une voix distincte (âge, hauteur, débit, tempérament), répétée telle quelle à chaque scène.

MISE EN SCÈNE (en anglais)
- "image_prompt_en" : l'image de départ de la scène. Plan moyen ou plan américain, visages grands et lisibles, action déjà en cours, tous les personnages de la scène visibles. Aucun texte dans l'image.
- "motion_prompt_en" : UNE seule indication de caméra calme (ex. "medium shot, slow subtle push-in") puis de petits gestes et des visages expressifs. INTERDIT : course, chute, effondrement du décor, caméra agitée, changement de plan.
- "start_state_en" : qui est où, quelles tenues, quels objets au début. Identique à la fin de la scène précédente si elle est continue.
- "end_state_en" : ce qui a changé à la fin de la scène.
- "sfx_en" : ambiance discrète seulement, jamais de musique.
- "continue_from_previous" : true seulement si la scène reprend au même endroit, juste après la précédente.
- "card_fr" : carton de transition court (ex. « 1 H PLUS TÔT »), vide s'il n'y en a pas. Ouverture à froid possible : scène 1 = le moment le plus fort, carton sur la scène 2.

ACCROCHE
- "hook_title_fr" : 3 à 6 mots affichés en gros au début. Il complète la première réplique sans la répéter.
- "hook_keyword_fr" : le mot de l'accroche à mettre en jaune.

Chaque réplique a "keyword_fr" : le mot le plus fort de la réplique, recopié tel quel.
Personnages 100 % inventés : aucune vraie personne, aucune marque, aucune œuvre existante.
Retourne STRICTEMENT un objet JSON, sans texte autour.`;

export const DIALOGUE_SCENES_JSON_SHAPE = `{
  "title_fr": "2 à 5 mots",
  "hook_title_fr": "MON FAUX CAVALIER EST ROI",
  "hook_keyword_fr": "ROI",
  "signature_prop_en": "One physical object that drives the story",
  "ending_cta_fr": "ABONNE-TOI POUR LA SUITE",
  "publish_caption_fr": "Une phrase courte sans révéler la fin.",
  "publish_hashtags": ["#histoire", "#pourtoi"],
  "visual_bible_en": {
    "art_style": "...",
    "color_palette": "...",
    "lighting": "...",
    "character_sheet": "...",
    "environment_rules": "..."
  },
  "cast_plan": [
    {
      "name": "Prénom exact utilisé dans les répliques",
      "role": "Rôle dans l'histoire",
      "archetype": "Archétype visuel court",
      "visual_description_en": "...",
      "portrait_prompt_en": "...",
      "consistency_tokens_en": "Compact immutable face, material, outfit and accessory tokens",
      "vocal_profile_en": "Lively breathless young female voice",
      "voice_id": "fr-FR-EloiseNeural",
      "is_primary": true
    }
  ],
  "scenes": [
    {
      "index": 1,
      "beat": "HOOK",
      "shot_type": "TWO_SHOT",
      "estimated_duration": 15,
      "characters_in_scene": ["Prénom"],
      "start_state_en": "...",
      "end_state_en": "...",
      "card_fr": "",
      "continue_from_previous": false,
      "dialogues": [
        { "speaker": "Prénom", "line_fr": "...", "emotion": "panicked", "keyword_fr": "..." }
      ],
      "sfx_en": "...",
      "image_prompt_en": "...",
      "motion_prompt_en": "..."
    }
  ]
}`;

function norm(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
}

export function lintDialogueScenes(sb: StructuredStoryboard): StoryboardIssue[] {
  const f = DIALOGUE_SCENES_FORMAT;
  const issues: StoryboardIssue[] = [];
  const add = (
    sceneIndex: number,
    code: StoryboardIssue['code'],
    severity: StoryboardIssue['severity'],
    message: string,
  ) => issues.push({ sceneIndex, code, severity, message });

  const cast = (sb.cast_plan || []).map((c) => norm(c.name));

  if (sb.scenes.length !== f.sceneCount) {
    add(0, 'WRONG_SCENE_COUNT', 'error', `${sb.scenes.length} scènes au lieu de ${f.sceneCount}.`);
  }
  if (cast.length > f.maxCharacters) {
    add(0, 'TOO_MANY_CHARACTERS', 'error', `${cast.length} personnages (${f.maxCharacters} maximum).`);
  }

  const hookWords = countSpokenWords(sb.hook_title_fr || '');
  if (hookWords === 0 || hookWords > f.maxHookWords) {
    add(0, 'BAD_HOOK_TITLE', 'warning', `L’accroche à l’écran doit faire 3 à ${f.maxHookWords} mots.`);
  }

  sb.scenes.forEach((scene, position) => {
    const sceneIndex = scene.index || position + 1;
    const lines = (scene.dialogues || []).filter((d) => d.line_fr?.trim());
    const visible = (scene.characters_in_scene || []).map(norm);

    if (lines.length !== f.linesPerScene) {
      const severity = lines.length < 4 || lines.length > 6 ? 'error' : 'warning';
      add(sceneIndex, 'WRONG_LINE_COUNT', severity, `${lines.length} répliques au lieu de ${f.linesPerScene}.`);
    }

    let sceneWords = 0;
    lines.forEach((d, i) => {
      const words = countSpokenWords(d.line_fr);
      sceneWords += words;
      const speaker = norm(d.speaker);

      if (words > f.maxWordsPerLine) {
        add(
          sceneIndex,
          'LINE_TOO_LONG',
          words > f.maxWordsPerLine + 3 ? 'error' : 'warning',
          `Réplique ${i + 1} : ${words} mots (${f.maxWordsPerLine} maximum).`,
        );
      }
      if (position === 0 && i === 0 && words > 6) {
        add(sceneIndex, 'WEAK_HOOK_LINE', 'warning', `La toute première réplique fait ${words} mots (6 maximum).`);
      }
      if (visible.length > 0 && !visible.includes(speaker)) {
        add(sceneIndex, 'SPEAKER_NOT_IN_SCENE', 'error', `« ${d.speaker} » parle sans être dans la scène.`);
      }
      if (cast.length > 0 && !cast.includes(speaker)) {
        add(sceneIndex, 'SPEAKER_NOT_IN_SCENE', 'error', `« ${d.speaker} » n’est pas dans le casting.`);
      }
    });

    if (sceneWords > f.maxWordsPerScene) {
      add(
        sceneIndex,
        'SPEECH_DENSITY_TOO_HIGH',
        'error',
        `${sceneWords} mots : impossible à dire en ${f.clipSeconds} s (${f.maxWordsPerScene} maximum).`,
      );
    } else if (sceneWords > 0 && sceneWords < f.minWordsPerScene) {
      add(sceneIndex, 'TOO_MUCH_SILENCE', 'warning', `${sceneWords} mots seulement : il y aura des blancs.`);
    }

    if (!scene.start_state_en?.trim() || !scene.end_state_en?.trim()) {
      add(sceneIndex, 'MISSING_SCENE_STATE', 'warning', 'État de début ou de fin manquant (continuité).');
    }
  });

  return issues;
}

/** Raisons qui rendent un lancement des clips inutilement coûteux. */
export function findBlockingDialogueProblems(
  scenes: Array<{ order: number; dialogues: DialogueLine[] }>,
): string[] {
  const f = DIALOGUE_SCENES_FORMAT;
  const problems: string[] = [];
  for (const scene of scenes) {
    const lines = (scene.dialogues || []).filter((d) => d.line_fr?.trim());
    const words = lines.reduce((acc, d) => acc + countSpokenWords(d.line_fr), 0);
    if (lines.length === 0) problems.push(`Scène ${scene.order} : aucune réplique.`);
    else if (lines.length > 6) problems.push(`Scène ${scene.order} : ${lines.length} répliques (6 maximum).`);
    else if (words > f.maxWordsPerScene) {
      problems.push(`Scène ${scene.order} : ${words} mots (${f.maxWordsPerScene} maximum pour 15 s).`);
    }
  }
  return problems;
}
