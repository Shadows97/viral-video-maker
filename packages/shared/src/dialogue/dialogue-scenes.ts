/**
 * Format « scènes dialoguées » : 5 clips de 15 s, 5 répliques par clip.
 * Reprend la méthode des vidéos faites à la main (image de départ + fiche personnages,
 * verrous anti-défauts, dialogue vérifié, sous-titres calés sur la voix).
 */
import type { DialogueLine, ProjectFormat, StructuredStoryboard } from '../schemas/storyboard.schema';
import type { HookOption, StoryboardIssue } from '../validation/storyboard-lint';

export const DIALOGUE_SCENES_FORMAT = {
  sceneCount: 5,
  clipSeconds: 15,
  /** Une vidéo de moins d'une minute n'est pas monétisable sur TikTok. */
  minTotalSec: 61.5,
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

CONSIGNES DE L'AUTEUR (elles priment)
- L'histoire source peut contenir des consignes : ton, nombre d'épisodes, où s'arrêter, ce qu'il ne faut ni montrer ni dire. Elles passent avant la mécanique demandée, la fiche de décision et les règles de récit ci-dessous (jamais avant le format : 5 scènes, 5 répliques, longueurs, JSON, ni avant la sécurité).
- Si l'auteur interdit de montrer ou d'expliquer quelque chose, aucune réplique, aucun état et aucune image ne le fait, même pour que l'histoire soit plus claire.
- N'ajoute ni lieu, ni pouvoir, ni explication qui contredit l'histoire source.

STRUCTURE IMPOSÉE
- EXACTEMENT 5 scènes de 15 secondes. Un seul conflit, un obstacle visible par scène, un retournement, un cliffhanger final.
- EXACTEMENT 5 répliques par scène. Elles se RÉPONDENT : chaque réplique réagit à la précédente. Jamais une liste d'exclamations sans lien.
- 8 mots maximum par réplique, 24 à 34 mots par scène. Français oral naturel.
- La première réplique de la scène 1 : 6 mots maximum, elle pose l'enjeu ou le conflit (jamais une présentation).
- La dernière réplique de la scène 5 : une question ou une révélation qui donne envie de voir la suite.
- L'histoire doit se comprendre en écoutant seulement : qui veut quoi, ce qui l'empêche, ce qui est en jeu.
- La situation s'aggrave de scène en scène. Pas de vérité complète, de pardon ni de happy end avant le cliffhanger.
- Le cliffhanger est un FAIT nouveau et précis (un lien caché, un objet, un nom), jamais une phrase vague du type « et si je te disais tout ? ».
- Chaque réplique est du français correct qu'on dirait vraiment à voix haute : oral, direct, un peu d'argot naturel quand le personnage s'y prête (« wesh », « c'est abusé »), jamais littéraire.
- UNE réplique culte, courte et mémorable, celle qu'on recopie en commentaire ; recopie-la mot pour mot dans "cult_line_fr".
- Un vrai DIALOGUE : dans chaque scène, au moins deux personnages se parlent, et la même personne ne dit jamais plus de deux répliques d'affilée. Si un seul personnage est conscient, celui qu'il affronte lui répond (provocation, menace, ordre) au lieu d'un monologue.
- Personne ne commente ce qu'il voit ou ce qui lui arrive (« Ma feuille s'illumine », « Le démon va frapper ») : l'image le montre, la réplique dit ce que le personnage veut, craint ou décide.
- INTERDIT : voix off, personnage qui décrit son propre geste, personnage qui dit son propre nom comme s'il parlait d'un autre.
- Rien ne sort de nulle part : un pouvoir, un objet, une blessure, une menace ou un personnage qui compte plus tard est d'abord vu ou évoqué dans une scène antérieure. Un pouvoir révélé à la fin est annoncé dès la scène 1 ou 2 par un petit détail visible, sans l'expliquer.
- Chaque conséquence est visible à l'écran : qui est blessé, tombé ou parti le reste dans les scènes suivantes.

PERSONNAGES
- 3 à 5 personnages pour tout l'épisode, 2 à 4 par scène. Tous ceux qui parlent sont dans "characters_in_scene".
- Une menace ou un antagoniste visible (monstre, démon, bête, ombre vivante), même muet, est un personnage à part entière : il compte dans les 5, figure dans "cast_plan" avec une description physique précise (taille, silhouette, cornes, couleurs, yeux) et dans "characters_in_scene" de chaque scène où on le voit. Il garde sa propre nature, il n'est pas transformé en la matière des autres.
- Une créature ne parle que si l'histoire source la fait parler. Sinon elle n'a AUCUNE réplique : ses grognements et rugissements vont dans "sfx_en". Jamais d'onomatopée (« GRRR », « ARGH », « Hmm ») comme réplique : les 5 répliques sont dites par ceux qui parlent vraiment.
- Un personnage à terre, blessé ou inconscient y RESTE tant que "end_state_en" n'écrit pas qu'il se relève. Aucune réplique ne lui ordonne de bouger ou de se placer (« reste derrière moi », « cours », « viens ») : c'est celui qui est debout qui se place devant lui.
- Toute personne visible, à qui l'on parle, ou citée dans "image_prompt_en", "start_state_en" ou "end_state_en" est AUSSI dans "characters_in_scene", même muette, allongée ou inconsciente.
- Quand une scène continue la précédente, personne ne disparaît ni ne change de place sans qu'on le voie : "characters_in_scene" reprend tous ceux qui sont encore là. Un départ est écrit dans "end_state_en" avant l'absence.
- Aucun figurant anonyme (clients, passants, foule), ni dans les images ni dans les états.
- Chaque personnage : silhouette, couleur, tenue et accessoire uniques, faciles à reconnaître.
- "vocal_profile_en" décrit une voix distincte (âge, hauteur, débit, tempérament), répétée telle quelle à chaque scène.

MISE EN SCÈNE (en anglais)
- "image_prompt_en" : l'image de départ de la scène, cadrage différent d'une scène à l'autre (gros plan, plan américain, contre-plongée, plan large), visages lisibles, action déjà en cours, tous les personnages de la scène visibles. Scène 1 : GROS PLAN ou plan américain sur celui qui parle en premier, visage et mains sur au moins la moitié de la hauteur, émotion ou geste déjà en cours, jamais un plan large d'ambiance. Aucun texte dans l'image, aucun élément qui n'existe pas encore dans l'histoire.
- "motion_prompt_en" : UNE seule indication de caméra (lent travelling avant, léger travelling latéral, contre-plongée qui monte…), différente de la scène précédente, puis de VRAIS gestes qui font avancer l'action (se lever, reculer, pointer du doigt, saisir ou lâcher un objet, se tourner vers l'autre). Mouvement visible dès la première seconde. INTERDIT : changement de plan, caméra agitée, effondrement du décor, poursuite.
- "start_state_en" : qui est où, quelles tenues, quels objets au début. Identique à la fin de la scène précédente si elle est continue.
- "end_state_en" : ce qui a changé à la fin de la scène.
- "sfx_en" : ambiance discrète seulement, jamais de musique.
- "continue_from_previous" : true seulement si la scène reprend au même endroit, juste après la précédente.
- "card_fr" : carton de transition court (ex. « 1 H PLUS TÔT »), vide s'il n'y en a pas. Ouverture à froid possible : scène 1 = le moment le plus fort, carton sur la scène 2.
  Un carton dit un saut dans le temps (« 1 H PLUS TARD », « LE LENDEMAIN »). Jamais « SOUDAIN », « AU MÊME MOMENT » ni au milieu d'une action, jamais avec "continue_from_previous" à true.

ACCROCHE
- "hook_options_fr" : écris d'abord 6 accroches de 3 à 6 mots, d'archétypes différents (injustice, enjeu ou compte à rebours, règle étrange, secret, retournement, question morale), et note chacune de 1 à 5 sur : claire en moins de 2 s, curiosité, émotion, cohérence avec l'image de la scène 1.
- "hook_title_fr" : la mieux notée des 6, affichée en gros au début. Elle complète la première réplique sans la répéter. Ce n'est JAMAIS le titre ni un résumé (« L'humiliation de X ») : elle pose un enjeu, une menace, une règle étrange ou une question.
- "hook_keyword_fr" : le mot de l'accroche à mettre en jaune.

Chaque réplique a "keyword_fr" : le mot le plus fort de la réplique, recopié tel quel.
Personnages 100 % inventés : aucune vraie personne, aucune marque, aucune œuvre existante.
Retourne STRICTEMENT un objet JSON, sans texte autour.`;

export const DIALOGUE_SCENES_JSON_SHAPE = `{
  "title_fr": "2 à 5 mots",
  "hook_options_fr": [
    { "text": "MON FAUX CAVALIER EST ROI", "archetype": "secret", "clarity": 5, "curiosity": 5, "emotion": 4, "fit": 5 }
  ],
  "hook_title_fr": "MON FAUX CAVALIER EST ROI",
  "cult_line_fr": "La réplique culte, recopiée mot pour mot",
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

const DEPARTURE =
  '(?:gone|left(?! (?:side|of|cheek|hand|arm|eye))|has left|exits?|exited|flees?|fled|(?:walk|run)(?:s|ed)? (?:away|off|out)|ran (?:away|off|out)|disappear(?:s|ed)?|vanish(?:es|ed)?|absent|nowhere|off-?screen|out of (?:view|sight|frame)|no longer (?:there|here|present|visible))';

/** Onomatopées qui ne sont pas des répliques : « GRRR », « ARGH », « Hmm »... */
const GRUNT = /^(?:g+r+h*|a*r+g+h+|r+o*a+r+|r+a+h+|h+m+|g+a+h+|u+g+h+|g+r+o+a+r+)$/i;

export function isGruntLine(text: string): boolean {
  const tokens = (text || '').split(/\s+/).map((t) => t.replace(/[^\p{L}]/gu, '')).filter(Boolean);
  return tokens.some((t) => GRUNT.test(t));
}

/** Un carton n'a de sens que pour un saut dans le temps. */
const TIME_JUMP =
  /\d|\b(?:plus tot|plus tard|lendemain|veille|heures?|minutes?|jours?|semaines?|mois|ans?|annees?|nuit|matin|soir|avant|apres|des annees|jadis|autrefois)\b/;

export function isTimeJumpCard(card: string | null | undefined): boolean {
  return TIME_JUMP.test(norm(card || ''));
}

/** Retire les cartons qui n'annoncent aucun saut dans le temps, ou qui coupent une action continue. */
export function dropFalseCards(sb: StructuredStoryboard): StructuredStoryboard {
  return {
    ...sb,
    scenes: sb.scenes.map((scene) =>
      scene.card_fr?.trim() && (scene.continue_from_previous || !isTimeJumpCard(scene.card_fr))
        ? { ...scene, card_fr: '' }
        : scene,
    ),
  };
}

const DOWN =
  '(?:lies|lying|lay|laid|on the (?:ground|floor)|collapsed|collapses|fallen|falls|fell|knocked (?:down|out)|unconscious|slumped|sprawled|kneel(?:s|ing)?|on (?:his|her|their) knees|sitting on the (?:ground|floor))';
const DOWN_BEFORE = '(?:fallen|injured|wounded|unconscious|collapsed|downed|kneeling)';
const RISE =
  '(?:stands? up|standing up|stood up|gets? up|got up|getting up|rises|rising|rose|back on (?:his|her|their) feet|on (?:his|her|their) feet|helped up|pulls? (?:himself|herself|themselves) up)';

function stateMatches(
  state: string | null | undefined,
  name: string,
  verbs: string,
  others: string[],
  before?: string,
): boolean {
  const n = escapeRegExp(norm(name));
  // « Ana shielding fallen Max » : l'adjectif porte sur Max, pas sur Ana.
  const notOther = others.length > 0 ? `(?!\\s+(?:${others.map((o) => escapeRegExp(norm(o))).join('|')})\\b)` : '';
  const after = new RegExp(`\\b${n}\\b(?:\\s+(?!not\\b|never\\b)[\\w-]+){0,3}?\\s+${verbs}\\b${notOther}`);
  const pre = before ? new RegExp(`\\b${before}\\s+${n}\\b`) : null;
  return norm(state || '')
    .split(/[.;!?,]|\b(?:while|but|and)\b/)
    .some((clause) => after.test(clause) || (pre ? pre.test(clause) : false));
}

/** Noms que l'état écrit montre à terre : « Max lying injured », « shielding fallen Max ». */
export function downedNames(state: string | null | undefined, names: string[]): string[] {
  return names.filter((name) => stateMatches(state, name, DOWN, names.filter((o) => o !== name), DOWN_BEFORE));
}

/** Noms que l'état écrit remet debout : « Ana stands up », « Max back on his feet ». */
export function risenNames(state: string | null | undefined, names: string[]): string[] {
  return names.filter((name) => stateMatches(state, name, RISE, []));
}

/** À terre au début de la scène et pas relevés à la fin : ils doivent y rester pendant tout le clip. */
export function groundedNames(
  startState: string | null | undefined,
  endState: string | null | undefined,
  names: string[],
): string[] {
  const risen = new Set(risenNames(endState, names));
  return downedNames(startState, names).filter((name) => !risen.has(name));
}

/** Ordres de déplacement qu'un personnage à terre ne peut pas suivre. */
const MOVE_ORDER = /\b(?:derriere moi|leve-toi|debout|cours|courez|viens|venez|suis-moi|suivez-moi|recule|reculez|va-t-en|fuis|fuyez|bouge|bougez|cache-toi|sauve-toi|va chercher)\b/;

/** Noms dont l'état écrit (en anglais) dit qu'ils sont partis : « Cit is gone », « Pom runs away ». */
export function departedNames(state: string | null | undefined, names: string[]): string[] {
  const clauses = norm(state || '').split(/[.;!?,]|\b(?:while|but)\b/);
  return names.filter((name) => {
    // Le nom est sujet du départ : au plus trois mots avant le verbe, sans négation ni préposition devant.
    const pattern = new RegExp(
      `(?<!\\b(?:around|near|behind|beside|of|from|at|on|to|with|toward|towards|over|under) )\\b${escapeRegExp(norm(name))}\\b(?:\\s+(?!not\\b|never\\b)\\w+){0,3}?\\s+${DEPARTURE}\\b`,
    );
    return clauses.some((clause) => pattern.test(clause));
  });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Le modèle oublie de lister des personnages que son propre état de début place dans la scène
 * (« Pom lies motionless nearby ») : on les ajoute à « characters_in_scene ».
 */
export function completeScenePresence(sb: StructuredStoryboard): StructuredStoryboard {
  const cast = (sb.cast_plan || []).map((c) => c.name).filter((name) => name?.trim());
  return {
    ...sb,
    scenes: sb.scenes.map((scene) => {
      const listed = scene.characters_in_scene || [];
      const state = norm(scene.start_state_en || '');
      const departed = new Set(departedNames(scene.start_state_en, cast));
      const missing = cast.filter(
        (name) =>
          !listed.some((n) => norm(n) === norm(name)) &&
          !departed.has(name) &&
          new RegExp(`\\b${escapeRegExp(norm(name))}\\b`).test(state),
      );
      return missing.length > 0 ? { ...scene, characters_in_scene: [...listed, ...missing] } : scene;
    }),
  };
}

function contentWords(value: string): string[] {
  return norm(value)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

/** L'accroche ne fait que redire le titre (au moins 70 % de ses mots en commun). */
export function hookRepeatsTitle(hook: string | null | undefined, title: string | null | undefined): boolean {
  const h = contentWords(hook || '');
  const t = new Set(contentWords(title || ''));
  if (h.length === 0 || t.size === 0) return false;
  return h.filter((w) => t.has(w)).length / h.length >= 0.7;
}

/** Accroches proposées, notées sur 20, de la meilleure à la moins bonne, sans celles qui redisent le titre. */
export function rankHookOptions(sb: StructuredStoryboard): HookOption[] {
  const seen = new Set<string>();
  return (sb.hook_options_fr || [])
    .map((o) => ({
      text: o.text.trim(),
      archetype: o.archetype,
      score: [o.clarity, o.curiosity, o.emotion, o.fit].reduce<number>((acc, n) => acc + (Number(n) || 0), 0),
    }))
    .filter((o) => {
      const k = norm(o.text);
      if (!o.text || seen.has(k) || hookRepeatsTitle(o.text, sb.title_fr)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => b.score - a.score);
}

/** Si l'accroche retenue redit le titre, on prend la mieux notée des autres. */
export function pickHook(sb: StructuredStoryboard): StructuredStoryboard {
  if (!hookRepeatsTitle(sb.hook_title_fr, sb.title_fr)) return sb;
  const best = rankHookOptions(sb)[0];
  return best ? { ...sb, hook_title_fr: best.text } : sb;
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
  if (hookWords > 0 && hookRepeatsTitle(sb.hook_title_fr, sb.title_fr)) {
    add(0, 'BAD_HOOK_TITLE', 'error', 'L’accroche reprend le titre : elle doit poser un enjeu, une menace ou une question.');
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

      if (isGruntLine(d.line_fr)) {
        add(
          sceneIndex,
          'NON_VERBAL_LINE',
          'error',
          `Réplique ${i + 1} (« ${d.line_fr} ») : un grognement n’est pas une réplique, mets-le dans "sfx_en" et donne la réplique à un personnage qui parle.`,
        );
      }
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

    const prevScene = position > 0 ? sb.scenes[position - 1] : null;
    const startState = scene.continue_from_previous && prevScene ? prevScene.end_state_en : scene.start_state_en;
    const grounded = groundedNames(startState, scene.end_state_en, scene.characters_in_scene || []);
    for (const line of lines) {
      const text = norm(line.line_fr || '');
      const target = grounded.find((name) => new RegExp(`\\b${escapeRegExp(norm(name))}\\b`).test(text));
      if (target && MOVE_ORDER.test(text)) {
        add(
          sceneIndex,
          'GROUNDED_MOVE',
          'warning',
          `« ${line.line_fr} » demande à ${target} de bouger alors qu’il est à terre : la vidéo le relèvera.`,
        );
      }
    }

    const speakers = lines.map((d) => norm(d.speaker));
    if (lines.length >= 3 && new Set(speakers).size < 2) {
      add(sceneIndex, 'MONOLOGUE', 'warning', 'Un seul personnage parle : fais répondre celui qu’il affronte.');
    } else if (speakers.some((s, k) => k >= 2 && s === speakers[k - 1] && s === speakers[k - 2])) {
      add(sceneIndex, 'MONOLOGUE', 'warning', 'Trois répliques d’affilée du même personnage : intercale une réponse.');
    }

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

    const previous = sb.scenes[position - 1];
    if (previous && scene.continue_from_previous && !scene.card_fr?.trim()) {
      const here = new Set([...visible, ...lines.map((d) => norm(d.speaker))]);
      const before = previous.characters_in_scene || [];
      const gone = new Set([
        ...departedNames(previous.end_state_en, before),
        ...departedNames(scene.start_state_en, before),
      ]);
      for (const name of before) {
        if (!here.has(norm(name)) && !gone.has(name)) {
          add(
            sceneIndex,
            'CHARACTER_VANISHED',
            'warning',
            `« ${name} » était là à la scène précédente et disparaît alors que l’action continue.`,
          );
        }
      }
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
