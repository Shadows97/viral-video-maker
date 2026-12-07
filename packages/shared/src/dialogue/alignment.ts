/**
 * Compare ce qui a été entendu dans un clip (transcription horodatée) avec les répliques
 * écrites : dit si le clip est bon, et donne les horodatages des sous-titres.
 */
import type { DialogueLine, WordTimestamp } from '../schemas/storyboard.schema';

export interface HeardWord {
  text: string;
  /** secondes */
  start: number;
  end: number;
}

/** Mot affiché en sous-titre ; `line` = numéro de la réplique (0, 1, 2…). */
export interface DialogueWordTimestamp extends WordTimestamp {
  line: number;
}

export interface DialogueLineMatch {
  index: number;
  coverage: number;
  startMs: number | null;
  endMs: number | null;
}

export interface DialogueAlignment {
  lines: DialogueLineMatch[];
  matchRatio: number;
  words: DialogueWordTimestamp[];
  /** Défauts en français, affichés à l'utilisateur. */
  issues: string[];
  /** Vrai si le clip doit être refait. */
  critical: boolean;
  score: number;
  /** Consigne en anglais pour la prise suivante. */
  retryNoteEn: string;
}

function tokenize(text: string): string[] {
  return (text || '')
    .replace(/œ/gi, 'oe')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Mots tels qu'affichés : la ponctuation isolée (« ? », « ! ») reste collée au mot d'avant. */
export function splitDisplayWords(line: string): string[] {
  const out: string[] = [];
  for (const token of (line || '').trim().split(/\s+/).filter(Boolean)) {
    if (!/[\p{L}\p{N}]/u.test(token) && out.length > 0) out[out.length - 1] += ` ${token}`;
    else out.push(token);
  }
  return out;
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const previous = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = previous;
    }
  }
  return row[b.length];
}

function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  if (longest < 3) return 0;
  const allowed = longest >= 6 ? 2 : 1;
  return editDistance(a, b) <= allowed ? 0.8 : 0;
}

interface ExpectedToken {
  token: string;
  line: number;
  word: number;
}

/** Alignement global (plus longue sous-séquence pondérée) entre attendu et entendu. */
function alignTokens(expected: string[], heard: string[]): Array<number | null> {
  const n = expected.length;
  const m = heard.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const sim = similarity(expected[i], heard[j]);
      table[i][j] = Math.max(table[i + 1][j], table[i][j + 1], sim > 0 ? table[i + 1][j + 1] + sim : 0);
    }
  }
  const matched = new Array<number | null>(n).fill(null);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const sim = similarity(expected[i], heard[j]);
    if (sim > 0 && table[i][j] === table[i + 1][j + 1] + sim) {
      matched[i] = j;
      i++;
      j++;
    } else if (table[i][j] === table[i + 1][j]) {
      i++;
    } else {
      j++;
    }
  }
  return matched;
}

interface TimedWord {
  word: string;
  line: number;
  start: number | null;
  end: number | null;
}

/** Donne un horaire aux mots non reconnus, entre leurs voisins reconnus. */
function fillTimings(words: TimedWord[], durationSec: number): DialogueWordTimestamp[] {
  const perWord = 0.28;
  for (let i = 0; i < words.length; ) {
    if (words[i].start !== null) {
      i++;
      continue;
    }
    let j = i;
    while (j < words.length && words[j].start === null) j++;
    const count = j - i;
    const before = i > 0 ? words[i - 1].end! : null;
    const after = j < words.length ? words[j].start! : null;
    let from = before ?? Math.max(0, (after ?? count * perWord) - count * perWord);
    let to = after ?? Math.min(durationSec, from + count * perWord);
    if (to - from < count * 0.08) to = from + count * 0.08;
    const step = (to - from) / count;
    for (let k = 0; k < count; k++) {
      words[i + k].start = from + k * step;
      words[i + k].end = from + (k + 1) * step;
    }
    i = j;
  }

  let cursor = 0;
  return words.map((w) => {
    const start = Math.max(cursor, w.start!);
    const end = Math.max(start + 0.06, w.end!);
    cursor = start;
    return { word: w.word, line: w.line, startMs: Math.round(start * 1000), endMs: Math.round(end * 1000) };
  });
}

/** Repli sans transcription : répartit les mots sur la plage où l'on entend parler. */
export function spreadDialogueTimings(
  dialogues: DialogueLine[],
  startSec: number,
  endSec: number,
): DialogueWordTimestamp[] {
  const flat = dialogues
    .filter((d) => d.line_fr?.trim())
    .flatMap((d, line) => splitDisplayWords(d.line_fr).map((word) => ({ word, line })));
  const weights = flat.map((w) => w.word.length + 2);
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const span = Math.max(0.5, endSec - startSec);
  let cursor = startSec;
  return flat.map((w, i) => {
    const length = (weights[i] / total) * span;
    const item = {
      word: w.word,
      line: w.line,
      startMs: Math.round(cursor * 1000),
      endMs: Math.round((cursor + length) * 1000),
    };
    cursor += length;
    return item;
  });
}

export function alignDialogue(
  dialogues: DialogueLine[],
  heardWords: HeardWord[],
  durationSec: number,
): DialogueAlignment {
  const lines = dialogues.filter((d) => d.line_fr?.trim());
  const display: TimedWord[] = [];
  const expected: ExpectedToken[] = [];
  lines.forEach((d, line) => {
    for (const word of splitDisplayWords(d.line_fr)) {
      const wordIndex = display.push({ word, line, start: null, end: null }) - 1;
      for (const token of tokenize(word)) expected.push({ token, line, word: wordIndex });
    }
  });

  const heard = heardWords.flatMap((w) => tokenize(w.text).map((token) => ({ token, start: w.start, end: w.end })));
  const matched = alignTokens(
    expected.map((e) => e.token),
    heard.map((h) => h.token),
  );

  const perLine = lines.map(() => ({ total: 0, hit: 0, start: Infinity, end: -Infinity }));
  expected.forEach((e, i) => {
    perLine[e.line].total++;
    const j = matched[i];
    if (j === null) return;
    const h = heard[j];
    const stats = perLine[e.line];
    stats.hit++;
    stats.start = Math.min(stats.start, h.start);
    stats.end = Math.max(stats.end, h.end);
    const target = display[e.word];
    target.start = target.start === null ? h.start : Math.min(target.start, h.start);
    target.end = target.end === null ? h.end : Math.max(target.end, h.end);
  });

  const lineMatches: DialogueLineMatch[] = perLine.map((s, index) => ({
    index,
    coverage: s.total === 0 ? 0 : s.hit / s.total,
    startMs: s.hit > 0 ? Math.round(s.start * 1000) : null,
    endMs: s.hit > 0 ? Math.round(s.end * 1000) : null,
  }));

  const hitCount = matched.filter((m) => m !== null).length;
  const matchRatio = expected.length === 0 ? 0 : hitCount / expected.length;
  const extraRatio = heard.length === 0 ? 0 : (heard.length - hitCount) / heard.length;

  const issues: string[] = [];
  const notes: string[] = [];
  let critical = false;

  if (heard.length === 0) {
    critical = true;
    issues.push('Aucune parole entendue dans le clip.');
    notes.push('The characters did not speak; every line must be spoken aloud');
  } else {
    for (const m of lineMatches) {
      if (m.coverage < 0.5) {
        critical = true;
        issues.push(`Réplique ${m.index + 1} absente ou déformée : « ${lines[m.index].line_fr.trim()} »`);
        notes.push(`Line ${m.index + 1} was missing or garbled; say it clearly and completely`);
      }
    }
    if (!critical && matchRatio < 0.75) {
      critical = true;
      issues.push('Trop de mots différents du texte prévu.');
      notes.push('Speak the exact French words, without improvising');
    }
    if (extraRatio > 0.4 && heard.length - hitCount >= 6) {
      critical = true;
      issues.push('Des paroles non prévues ont été ajoutées.');
      notes.push('Do not add any line that is not listed');
    }
    const lastHeardEnd = heard[heard.length - 1].end;
    const lastLine = lineMatches[lineMatches.length - 1];
    if (lastLine && lastLine.coverage < 0.8 && lastHeardEnd >= durationSec - 0.2) {
      critical = true;
      issues.push('La dernière réplique est coupée par la fin du clip.');
      notes.push('Speak faster so the last line ends before 13.5 s');
    }

    const timed = lineMatches.filter((m) => m.startMs !== null);
    if (timed.length > 0 && timed[0].startMs! > 1200) {
      issues.push(`La première réplique ne commence qu’à ${(timed[0].startMs! / 1000).toFixed(1)} s.`);
    }
    for (let i = 1; i < timed.length; i++) {
      const gap = (timed[i].startMs! - timed[i - 1].endMs!) / 1000;
      if (gap > 1.6) issues.push(`Blanc de ${gap.toFixed(1)} s avant la réplique ${timed[i].index + 1}.`);
    }
  }

  const words = heard.length > 0 ? fillTimings(display, durationSec) : [];
  const penalty = issues.length * 0.5 + (critical ? 3 : 0);
  const score = Math.max(0, Math.round((matchRatio * 10 - penalty) * 10) / 10);

  return {
    lines: lineMatches,
    matchRatio,
    words,
    issues,
    critical,
    score,
    retryNoteEn: notes.slice(0, 3).join('. '),
  };
}
