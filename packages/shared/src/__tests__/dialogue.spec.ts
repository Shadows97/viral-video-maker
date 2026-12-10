import { completeScenePresence, departedNames, dropFalseCards, groundedNames, isGruntLine, pickHook, rankHookOptions } from '../dialogue/dialogue-scenes';
import { buildDialogueClipPrompt } from '../dialogue/clip-prompt';
import { clipHandoffSec, ContinuityScene, planContinuation } from '../dialogue/continuity';
import { describe, expect, it } from 'vitest';
import { estimateCostUsd, usdFromXaiTicks } from '../constants/pricing';
import { alignDialogue, spreadDialogueTimings } from '../dialogue/alignment';
import { buildDialogueClipPrompt } from '../dialogue/clip-prompt';
import { countSpokenWords, findBlockingDialogueProblems, lintDialogueScenes } from '../dialogue/dialogue-scenes';
import { StructuredStoryboardSchema } from '../schemas/storyboard.schema';

const line = (speaker: string, line_fr: string) => ({ speaker, line_fr, emotion: 'tense' });

const LINES = [
  line('Framboise', 'Piment, ne t\'assois pas !'),
  line('Piment', 'Mais c\'est mon trône, non ?'),
  line('Cédric', 'Il va tout fondre, imbéciles !'),
  line('Perle', 'Mon frère est roi, laissez-le !'),
  line('Maître Glaçon', 'Le plafond ! Il goutte !'),
];

/** Transcription réelle (faster-whisper) d'un clip fait à la main, fautes comprises. */
const HEARD = [
  {"text": "Piment,", "start": 0.0, "end": 0.56},
  {"text": "ne", "start": 0.82, "end": 0.98},
  {"text": "t", "start": 0.98, "end": 1.1},
  {"text": "'assois", "start": 1.1, "end": 1.36},
  {"text": "pas", "start": 1.36, "end": 1.58},
  {"text": "!", "start": 1.58, "end": 2.02},
  {"text": "Mais", "start": 2.02, "end": 2.22},
  {"text": "c", "start": 2.22, "end": 2.34},
  {"text": "'est", "start": 2.34, "end": 2.4},
  {"text": "mon", "start": 2.4, "end": 2.52},
  {"text": "trône,", "start": 2.52, "end": 2.94},
  {"text": "non", "start": 3.04, "end": 3.14},
  {"text": "?", "start": 3.14, "end": 3.86},
  {"text": "Il", "start": 3.86, "end": 4.12},
  {"text": "va", "start": 4.12, "end": 4.26},
  {"text": "tout", "start": 4.26, "end": 4.42},
  {"text": "fondre,", "start": 4.42, "end": 4.8},
  {"text": "imbécile", "start": 4.8, "end": 5.24},
  {"text": "!", "start": 5.24, "end": 5.92},
  {"text": "Mon", "start": 5.92, "end": 6.14},
  {"text": "frère", "start": 6.14, "end": 6.46},
  {"text": "et", "start": 6.46, "end": 6.56},
  {"text": "roi,", "start": 6.56, "end": 6.88},
  {"text": "laissez", "start": 7.24, "end": 7.58},
  {"text": "-le", "start": 7.58, "end": 7.7},
  {"text": "!", "start": 7.7, "end": 8.16},
  {"text": "Le", "start": 8.16, "end": 8.36},
  {"text": "plafond,", "start": 8.36, "end": 8.92},
  {"text": "il", "start": 9.24, "end": 9.44},
  {"text": "goûte", "start": 9.44, "end": 9.86},
  {"text": "!", "start": 9.86, "end": 10.12},
];

describe('alignDialogue', () => {
  it('accepte un clip correct malgré les fautes de transcription', () => {
    const res = alignDialogue(LINES, HEARD, 15.04);
    expect(res.critical).toBe(false);
    expect(res.matchRatio).toBeGreaterThan(0.85);
    expect(res.lines.every((l) => l.coverage >= 0.5)).toBe(true);
    // Les sous-titres reprennent le texte écrit, pas la transcription.
    expect(res.words.map((w) => w.word).join(' ')).toContain('goutte !');
    expect(new Set(res.words.map((w) => w.line)).size).toBe(5);
    for (let i = 1; i < res.words.length; i++) {
      expect(res.words[i].startMs).toBeGreaterThanOrEqual(res.words[i - 1].startMs);
    }
  });

  it('rejette un clip où une réplique manque', () => {
    const start = HEARD.findIndex((w) => w.text.startsWith('Il'));
    const withoutThird = [...HEARD.slice(0, start), ...HEARD.slice(start + 5)];
    const res = alignDialogue(LINES, withoutThird, 15);
    expect(res.critical).toBe(true);
    expect(res.issues.join(' ')).toContain('Réplique 3');
    expect(res.retryNoteEn).toContain('Line 3');
  });

  it('rejette des répliques dites dans le désordre ou un clip muet', () => {
    const swapped = alignDialogue([LINES[1], LINES[0], ...LINES.slice(2)], HEARD, 15);
    expect(swapped.critical).toBe(true);
    expect(alignDialogue(LINES, [], 15).critical).toBe(true);
  });

  it('répartit les mots quand il n\'y a pas de transcription', () => {
    const words = spreadDialogueTimings(LINES, 0.2, 12);
    expect(words[0].startMs).toBe(200);
    expect(words[words.length - 1].endMs).toBe(12000);
  });
});

describe('scènes dialoguées', () => {
  const board = (sceneCount: number, lines: ReturnType<typeof line>[]) =>
    StructuredStoryboardSchema.parse({
      title_fr: 'Le trône fond',
      hook_title_fr: 'MON FAUX CAVALIER EST ROI',
      visual_bible_en: { art_style: '3D animation', color_palette: 'blue', lighting: 'soft', character_sheet: 'five', environment_rules: 'palace' },
      cast_plan: ['Framboise', 'Piment', 'Cédric', 'Perle', 'Maître Glaçon'].map((name) => ({
        name,
        visual_description_en: 'fruit character',
        portrait_prompt_en: 'fruit portrait',
        consistency_tokens_en: 'tokens',
      })),
      scenes: Array.from({ length: sceneCount }, (_, i) => ({
        index: i + 1,
        estimated_duration: 15,
        image_prompt_en: 'medium shot',
        characters_in_scene: lines.map((l) => l.speaker),
        dialogues: lines,
        start_state_en: 'start',
        end_state_en: 'end',
        card_fr: null,
      })),
    });

  it('accepte 5 scènes de 5 répliques', () => {
    expect(lintDialogueScenes(board(5, LINES)).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('signale un mauvais découpage', () => {
    const codes = lintDialogueScenes(board(4, LINES.slice(0, 2))).map((i) => i.code);
    expect(codes).toContain('WRONG_SCENE_COUNT');
    expect(codes).toContain('WRONG_LINE_COUNT');
  });

  it('signale un personnage qui disparaît pendant une action continue', () => {
    const vanished = (extra: Record<string, unknown>) => {
      const sb = board(5, LINES);
      sb.scenes[0].characters_in_scene = [...(sb.scenes[0].characters_in_scene || []), 'Citron'];
      Object.assign(sb.scenes[1], extra);
      return lintDialogueScenes(sb).filter((i) => i.code === 'CHARACTER_VANISHED');
    };
    expect(vanished({ continue_from_previous: true, card_fr: '' }).map((i) => i.sceneIndex)).toEqual([2]);
    expect(vanished({ continue_from_previous: false })).toEqual([]);
    expect(vanished({ continue_from_previous: true, card_fr: '1 H PLUS TARD' })).toEqual([]);
  });

  it('ne signale pas un départ écrit', () => {
    const sb = board(5, LINES);
    sb.scenes[0].characters_in_scene = [...(sb.scenes[0].characters_in_scene || []), 'Citron'];
    sb.scenes[0].end_state_en = 'Perle stays by the throne. Citron is gone.';
    Object.assign(sb.scenes[1], { continue_from_previous: true, card_fr: '' });
    expect(lintDialogueScenes(sb).filter((i) => i.code === 'CHARACTER_VANISHED')).toEqual([]);
  });

  it('reconnaît un départ sans confondre les autres tournures', () => {
    const names = ['Pom', 'Cit', 'Fray'];
    expect(departedNames('Only Fray remains standing. Cit is gone.', names)).toEqual(['Cit']);
    expect(departedNames('Pom and Cit run away, Fray stays.', names)).toEqual(['Pom', 'Cit']);
    expect(departedNames('Pom looks at the spot where Cit disappeared.', names)).toEqual(['Cit']);
    expect(departedNames('Pom lies on the left side. The glow around Fray disappears.', names)).toEqual([]);
    expect(departedNames('Pom has not left, his cape with wilted leaves. Fray\'s smile vanishes.', names)).toEqual([]);
  });

  it('ajoute aux présents ceux que l’état de début place dans la scène', () => {
    const sb = board(5, LINES);
    sb.cast_plan = [...(sb.cast_plan || []), { ...sb.cast_plan![0], name: 'Pom' }, { ...sb.cast_plan![0], name: 'Cit' }];
    sb.scenes[2].start_state_en = 'Pom lies motionless nearby. Cit is gone from the courtyard.';
    const listed = sb.scenes[2].characters_in_scene || [];
    expect(completeScenePresence(sb).scenes[2].characters_in_scene).toEqual([...listed, 'Pom']);
  });

  it('refuse une accroche qui redit le titre et propose la mieux notée', () => {
    const sb = board(5, LINES);
    sb.title_fr = "L'humiliation de la myrtille";
    sb.hook_title_fr = "L'HUMILIATION DE LA MYRTILLE";
    sb.hook_options_fr = [
      { text: "L'humiliation de la myrtille", clarity: 5, curiosity: 5, emotion: 5, fit: 5 },
      { text: 'Révèle ton pouvoir ou disparais', clarity: 5, curiosity: 4, emotion: 5, fit: 5 },
      { text: 'Elle cache un pouvoir', clarity: 4, curiosity: 4, emotion: 3, fit: 4 },
    ];
    expect(lintDialogueScenes(sb).some((i) => i.code === 'BAD_HOOK_TITLE' && i.severity === 'error')).toBe(true);
    expect(rankHookOptions(sb).map((o) => [o.text, o.score])).toEqual([
      ['Révèle ton pouvoir ou disparais', 19],
      ['Elle cache un pouvoir', 15],
    ]);
    expect(pickHook(sb).hook_title_fr).toBe('Révèle ton pouvoir ou disparais');
  });

  it('garde à terre un blessé qui ne se relève pas', () => {
    const names = ['Ana', 'Max', 'Vor'];
    // Fins réelles des scènes 3 et 4 du test « Myrtille ».
    const end3 = 'Max lying injured on the ground with bruises, Ana standing near him protectively, Vor towering over them';
    const end4 = "Ana now shielding fallen Max with her body, her wilted leaf slightly reviving, Vor paused mid-strike";
    expect(groundedNames(end3, end4, names)).toEqual(['Max']);
    expect(groundedNames(end4, '', names)).toEqual(['Max']);
    expect(groundedNames(end3, 'Max gets up slowly behind Ana', names)).toEqual([]);
    expect(groundedNames("Ana on her knees after being pushed", 'Ana standing up facing Max', names)).toEqual([]);
    expect(groundedNames('Vor towering over Max', '', names)).toEqual([]);

    const prompt = buildDialogueClipPrompt({
      characters: names.map((name) => ({ name, descriptionEn: name })),
      dialogues: [{ speaker: 'Ana', line_fr: 'Je suis là.', emotion: '' }],
      groundedNames: ['Max'],
      reference: { kind: 'none' },
    });
    expect(prompt).toContain('Max stays down on the ground for the whole shot');
  });

  it('signale un ordre de bouger donné à un blessé', () => {
    const sb = board(5, LINES);
    sb.scenes[2].end_state_en = 'Max lying injured on the ground';
    sb.scenes[3].continue_from_previous = true;
    sb.scenes[3].characters_in_scene = ['Ana', 'Max'];
    sb.scenes[3].end_state_en = 'Ana shielding fallen Max';
    sb.scenes[3].dialogues = [
      { speaker: 'Ana', line_fr: 'Max reste derrière moi.', emotion: '' },
      { speaker: 'Max', line_fr: 'Pourquoi tu fais ça ?', emotion: '' },
    ];
    expect(lintDialogueScenes(sb).filter((i) => i.code === 'GROUNDED_MOVE').map((i) => i.sceneIndex)).toEqual([4]);
  });

  it('signale un monologue', () => {
    const monologue = (speakers: string[]) => {
      const sb = board(5, LINES);
      sb.scenes[3].dialogues = speakers.map((speaker, i) => ({ ...LINES[i], speaker }));
      sb.scenes[3].characters_in_scene = [...new Set([...(sb.scenes[3].characters_in_scene || []), ...speakers])];
      return lintDialogueScenes(sb).filter((i) => i.code === 'MONOLOGUE').map((i) => i.sceneIndex);
    };
    expect(monologue(['Perle', 'Perle', 'Perle', 'Perle', 'Perle'])).toEqual([4]);
    expect(monologue(['Perle', 'Perle', 'Perle', 'Cédric', 'Perle'])).toEqual([4]);
    expect(monologue(['Perle', 'Perle', 'Cédric', 'Perle', 'Perle'])).toEqual([]);
  });

  it('refuse les grognements comme répliques', () => {
    expect(isGruntLine('GRRRR...')).toBe(true);
    expect(isGruntLine('GRR... dernière.')).toBe(true);
    expect(isGruntLine('Argh !')).toBe(true);
    expect(isGruntLine('Gare à toi, Rai !')).toBe(false);
    expect(isGruntLine('Grand-mère arrive.')).toBe(false);
    const sb = board(5, LINES);
    sb.scenes[1].dialogues![0] = { ...sb.scenes[1].dialogues![0], line_fr: 'GRRRR...' };
    expect(lintDialogueScenes(sb).filter((i) => i.code === 'NON_VERBAL_LINE').map((i) => i.sceneIndex)).toEqual([2]);
  });

  it('ne garde que les cartons de saut dans le temps', () => {
    const sb = board(5, LINES);
    const cards = ['SOUDAIN...', 'AU MÊME MOMENT', '1 H PLUS TÔT', 'LE LENDEMAIN', '3 JOURS PLUS TARD'];
    sb.scenes.forEach((s, i) => Object.assign(s, { card_fr: cards[i], continue_from_previous: i === 4 }));
    expect(dropFalseCards(sb).scenes.map((s) => s.card_fr)).toEqual(['', '', '1 H PLUS TÔT', 'LE LENDEMAIN', '']);
  });

  it('bloque une scène trop bavarde pour 15 s', () => {
    const long = line('Piment', 'un deux trois quatre cinq six sept huit neuf dix');
    expect(findBlockingDialogueProblems([{ order: 1, dialogues: [long, long, long, long] }])).toHaveLength(1);
    expect(findBlockingDialogueProblems([{ order: 1, dialogues: LINES }])).toEqual([]);
    expect(countSpokenWords('Je n\'ai pas de famille… enfin si ?')).toBe(7);
  });

  it('construit la consigne vidéo avec verrous, fiche et répliques dans l\'ordre', () => {
    const prompt = buildDialogueClipPrompt({
      characters: [
        { name: 'Cédric', descriptionEn: 'grey pear', voiceEn: 'sharp male voice' },
        { name: 'Perle', descriptionEn: 'crystal pear bride' },
      ],
      dialogues: [LINES[2], LINES[3]],
      startStateEn: 'Perle stands by the throne',
      reference: { kind: 'sheet' },
    });
    expect(prompt).toMatch(/^HARD LOCK/);
    expect(prompt).toContain('Cedric, Perle');
    expect(prompt).toContain('<IMAGE_1> is the character reference sheet');
    expect(prompt).toContain('1. Cedric (sharp male voice, tense): « Il va tout fondre, imbéciles ! »');
    expect(prompt).toContain('two lines in this exact order');
    expect(prompt.indexOf('1. Cedric')).toBeLessThan(prompt.indexOf('2. Perle'));
  });
});

describe('tarif vidéo', () => {
  it('suit le coût réel mesuré sur l\'API', () => {
    const estimate = estimateCostUsd({ model: 'grok-imagine-video-1.5', videoSeconds: 15, resolution: '720p', inputImagesCount: 2 });
    expect(estimate).toBeCloseTo(2.12, 2);
    expect(usdFromXaiTicks(21_200_000_000)).toBeCloseTo(2.12, 2);
    expect(estimateCostUsd({ model: 'grok-imagine-video-1.5', videoSeconds: 15, resolution: '480p' })).toBeCloseTo(1.2, 2);
    expect(usdFromXaiTicks(undefined)).toBeNull();
  });
});

describe('raccord entre clips', () => {
  const scene = (order: number, names: string[], extra: Partial<ContinuityScene> = {}): ContinuityScene => ({
    order,
    continueFromPrevious: order > 1,
    charactersInScene: names,
    dialogues: [{ speaker: names[0], line_fr: 'Oui.' }],
    ...extra,
  });

  it('part du clip précédent et garde ceux qui restent à l’écran sans parler', () => {
    const scenes = [
      scene(1, ['Raisin', 'Fraise', 'Citron']),
      scene(2, ['Fraise', 'Raisin'], { startFrameFromSec: 12.3 }),
      scene(3, ['Fraise']),
    ];
    expect(planContinuation(scenes, 2)).toEqual({ fromPrevious: true, silentNames: ['Citron'] });
    expect(planContinuation(scenes, 3)).toEqual({ fromPrevious: true, silentNames: ['Raisin', 'Citron'] });
  });

  it('garde l’image propre à la scène pour un nouveau personnage, une ellipse ou une coupe', () => {
    const first = scene(1, ['Raisin', 'Fraise']);
    const own = { fromPrevious: false, silentNames: [] };
    expect(planContinuation([first, scene(2, ['Fraise', 'Citron'])], 2)).toEqual(own);
    expect(planContinuation([first, scene(2, ['Fraise'], { cardTextFr: '1 H PLUS TARD' })], 2)).toEqual(own);
    expect(planContinuation([first, scene(2, ['Fraise'], { continueFromPrevious: false })], 2)).toEqual(own);
    expect(planContinuation([first], 1)).toEqual(own);
  });

  it('ne fait pas revenir un personnage parti à la scène précédente', () => {
    const scenes = [
      scene(1, ['Raisin', 'Fraise', 'Citron'], { endStateEn: 'Citron runs away. Raisin stays.' }),
      scene(2, ['Raisin']),
    ];
    expect(planContinuation(scenes, 2)).toEqual({ fromPrevious: true, silentNames: ['Fraise'] });
  });

  it('quitte le clip après la dernière réplique, sans passer sous la durée minimale', () => {
    expect(clipHandoffSec(8, 15)).toBeCloseTo(12.3, 2);
    expect(clipHandoffSec(13, 15)).toBeCloseTo(13.5, 2);
    expect(clipHandoffSec(14.9, 15)).toBe(15);
    expect(clipHandoffSec(null, 15)).toBe(15);
  });
});
