import { describe, expect, it } from 'vitest';
import { buildDialogueAss, planTrims } from '../dialogue/dialogue-montage';
import { retrySpendUsd } from '../utils/retry-spend';

describe('montage des scènes dialoguées', () => {
  const clip = (lastWordSec: number) => ({ durationSec: 15, firstWordSec: 0.1, lastWordSec });

  it('coupe les silences de fin', () => {
    const trims = planTrims([clip(13), clip(13), clip(13), clip(13), clip(13)]);
    expect(trims.every((t) => t.startSec === 0 && t.endSec === 13.5)).toBe(true);
  });

  it('ne descend jamais sous une minute', () => {
    const trims = planTrims([clip(9), clip(9), clip(9), clip(9), clip(9)]);
    const total = trims.reduce((acc, t) => acc + t.endSec - t.startSec, 0);
    expect(total).toBeCloseTo(61.5, 1);
    expect(trims.every((t) => t.endSec <= 15)).toBe(true);
  });

  it('écrit accroche, sous-titres calés, carton et fin', () => {
    const scene = (offsetSec: number, cardText?: string) => ({
      offsetSec,
      durationSec: 12,
      trimStartSec: 0,
      dialogues: [{ speaker: 'A', line_fr: 'Mais c\'est mon trône, non ?', emotion: 'x', keyword_fr: 'trône' }],
      words: ['Mais', 'c\'est', 'mon', 'trône,', 'non ?'].map((word, i) => ({
        word,
        line: 0,
        startMs: 500 + i * 300,
        endMs: 800 + i * 300,
      })),
      cardText,
    });
    const ass = buildDialogueAss({
      scenes: [scene(0), scene(12, '1 h plus tôt')],
      hookTitle: 'Mon faux cavalier est roi',
      hookKeyword: 'roi',
      endingCta: 'Abonne-toi pour la suite',
    });
    expect(ass).toContain('Style: Hook,Anton,118');
    expect(ass).toMatch(/0:00:00\.15,0:00:03\.60,Hook/);
    expect(ass).toContain('{\\c&H0000FFFF&}ROI');
    expect(ass).toContain('{\\c&H0000FFFF&}TRÔNE{\\c&H00FFFFFF&},');
    expect(ass).toMatch(/0:00:00\.46,0:00:02\.35,Cap/);
    expect(ass).toMatch(/0:00:12\.00,0:00:14\.30,Card/);
    expect(ass).toMatch(/0:00:21\.40,0:00:24\.00,End/);
  });
});

describe('découpe des sous-titres', () => {
  const caption = (line: string) => {
    const words = line.split(' ');
    const ass = buildDialogueAss({
      scenes: [
        {
          offsetSec: 0,
          durationSec: 12,
          trimStartSec: 0,
          dialogues: [{ speaker: 'A', line_fr: line, emotion: 'x' }],
          words: words.map((word, i) => ({ word, line: 0, startMs: i * 300, endMs: i * 300 + 300 })),
        },
      ],
      hookTitle: 'Accroche',
      endingCta: 'Fin',
    });
    return ass.split('\n').find((l) => l.includes(',Cap,'))!.split(',,0,0,0,,')[1];
  };

  it('garde une réplique courte sur une ligne', () => {
    expect(caption('Mais c\'est mon propre trône !')).not.toContain('\\N');
  });

  it('équilibre les deux lignes d\'une réplique longue', () => {
    const [first, second] = caption('Pour régner il faut tenir le cœur une minute')
      .replace(/\{[^}]*\}/g, '')
      .split('\\N');
    expect(Math.abs(first.length - second.length)).toBeLessThanOrEqual(8);
  });
});

describe('budget de relance des autres formats', () => {
  it('ne compte pas la première prise de chaque scène', () => {
    const logs = [
      { sceneId: 'a', costUsd: 0.7 },
      { sceneId: 'b', costUsd: 0.7 },
      { sceneId: 'a', costUsd: 0.7 },
    ];
    expect(retrySpendUsd(logs)).toBeCloseTo(0.7);
  });
});
