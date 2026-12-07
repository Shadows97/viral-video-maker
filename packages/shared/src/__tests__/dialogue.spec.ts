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
