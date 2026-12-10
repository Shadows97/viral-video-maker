import { slotOrderDirective } from '../providers/implementations/xai/xai-script.provider';
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { buildDialogueAss, chunkSizes, gapIssues, planTightShots, planTrims, renderDialogueMontage } from '../dialogue/dialogue-montage';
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

  it('coupe exactement au point de raccord et garde plus d’une minute', () => {
    const clips = [clip(9), clip(9), clip(9), clip(9), clip(9)].map((c, i) => ({
      ...c,
      keepStart: i > 0,
      fixedEndSec: i < 4 ? 12.3 : null,
    }));
    const trims = planTrims(clips);
    expect(trims.slice(0, 4).every((t) => t.startSec === 0 && t.endSec === 12.3)).toBe(true);
    const total = trims.reduce((acc, t) => acc + t.endSec - t.startSec, 0);
    expect(total).toBeGreaterThanOrEqual(61.4);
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
    expect(ass).toMatch(/0:00:00\.46,0:00:01\.36,Cap,,0,0,0,,MAIS C'EST MON/);
    expect(ass).toMatch(/0:00:01\.36,0:00:02\.35,Cap/);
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

  it('fait défiler une réplique longue en morceaux d’une ligne', () => {
    const line = 'Pour régner il faut tenir le cœur une minute';
    const ass = buildDialogueAss({
      scenes: [
        {
          offsetSec: 0,
          durationSec: 12,
          trimStartSec: 0,
          dialogues: [{ speaker: 'A', line_fr: line, emotion: 'x' }],
          words: line.split(' ').map((word, i) => ({ word, line: 0, startMs: i * 300, endMs: i * 300 + 300 })),
        },
      ],
    });
    const caps = ass.split('\n').filter((l) => l.includes(',Cap,')).map((l) => l.split(',,0,0,0,,')[1].replace(/\{[^}]*\}/g, ''));
    expect(caps).toEqual(['POUR RÉGNER IL', 'FAUT TENIR LE', 'CŒUR UNE MINUTE']);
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

describe('cadrage au montage', () => {
  const word = (line: number, startSec: number, endSec: number) => ({
    word: 'oui',
    line,
    startMs: startSec * 1000,
    endMs: endSec * 1000,
  });
  const words = [word(0, 0.2, 2), word(1, 2.3, 4), word(2, 4.2, 6), word(3, 6.4, 8)];

  it('change de plan juste avant chaque réplique, un plan sur deux en serré', () => {
    // Coupes à 2,18 s, 4,08 s, 6,28 s puis 8,7 s (silence de fin).
    expect(planTightShots(words, 0, 12)).toEqual([
      [65, 121],
      [188, 260],
    ]);
  });

  it('ignore les coupes qui feraient des plans trop courts', () => {
    expect(planTightShots([word(0, 0, 0.5), word(1, 0.6, 1), word(2, 3, 4)], 0, 5)).toEqual([[86, 149]]);
    expect(planTightShots([], 0, 12)).toEqual([]);
  });

  it('recadre réellement les plages serrées dans la vidéo', async () => {
    const workDir = mkdtempSync(join(tmpdir(), 'virale-framing-spec-'));
    try {
      const clip = join(workDir, 'clip.mp4');
      const output = join(workDir, 'final.mp4');
      // Fond noir à bordure blanche : la bordure disparaît dès que l'image est resserrée.
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=black:s=720x1280:r=24:d=12',
        '-vf', 'drawbox=x=0:y=0:w=iw:h=ih:color=white:t=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', clip,
      ]);
      await renderDialogueMontage({
        scenes: [{ videoPath: clip, dialogues: [], words, verified: true }],
        workDir,
        outputPath: output,
      });
      const corner = (frame: number) =>
        execFileSync('ffmpeg', [
          '-loglevel', 'error', '-i', output, '-vf', `select=eq(n\\,${frame}),crop=2:2:10:900,format=gray`,
          '-frames:v', '1', '-f', 'rawvideo', '-',
        ])[0];
      expect(corner(64)).toBeGreaterThan(200);
      expect(corner(65)).toBeLessThan(60);
      expect(corner(121)).toBeLessThan(60);
      expect(corner(122)).toBeGreaterThan(200);
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('rythme du dialogue', () => {
  it('découpe les répliques en morceaux de 2 à 3 mots', () => {
    expect([1, 3, 4, 5, 7, 8].map(chunkSizes)).toEqual([[1], [3], [2, 2], [3, 2], [3, 2, 2], [3, 3, 2]]);
  });

  it('signale les blancs de plus d’une seconde entre deux répliques', () => {
    const w = (line: number, startMs: number, endMs: number) => ({ word: 'oui', line, startMs, endMs });
    expect(gapIssues([w(0, 0, 900), w(1, 1500, 2000), w(2, 3400, 4000)])).toEqual([
      'Blanc de 1.4 s entre les répliques 2 et 3.',
    ]);
  });
});

describe('ordre des personnages sur la fiche', () => {
  it('reprend l’ordre utilisé pour les images des scènes', () => {
    const specs = ['red apple', 'smooth orange', 'banana with brown spot'].map((consistencyTokensEn) => ({ consistencyTokensEn }));
    expect(slotOrderDirective(['Far left', 'Center', 'Far right'], specs)).toBe(
      ' STRICT left-to-right order, do not swap anyone: far left = red apple; center = smooth orange; far right = banana with brown spot.',
    );
    expect(slotOrderDirective(['Far left'], specs.slice(0, 1))).toBe('');
  });
});
