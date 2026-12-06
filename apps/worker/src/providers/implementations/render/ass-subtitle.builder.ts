import { DEFAULT_SUBTITLE_STYLE, SubtitleStyle, WordTimestamp } from '@virale/shared';

function hexToAssColor(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '&H00FFFFFF';
  const r = clean.slice(0, 2);
  const g = clean.slice(2, 4);
  const b = clean.slice(4, 6);
  return `&H00${b}${g}${r}`.toUpperCase();
}

function formatAssTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const cs = Math.floor((safe % 1000) / 10);
  const totalSec = Math.floor(safe / 1000);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60) % 60;
  const h = Math.floor(totalSec / 3600);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function escapeAssText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\{/g, '\\{').replace(/\}/g, '\\}');
}

export interface EndingCtaBanner {
  text: string;
  startMs: number;
  endMs: number;
}

/**
 * Merges standalone French spaced punctuation tokens (`!`, `?`, `;`, `:`, `»`, `...`)
 * onto their neighboring word so ASS groups never start with orphan `! IL M'A`
 * and never isolate/drop trailing `?` into a separate 1-char group.
 */
export function mergeFrenchPunctuationTokens(rawWords: WordTimestamp[]): WordTimestamp[] {
  const cleaned = rawWords
    .map((w) => ({
      ...w,
      word: w.word.replace(/[\u00A0\u202F]+/g, ' ').trim(),
    }))
    .filter((w) => w.word.length > 0);

  const merged: WordTimestamp[] = [];
  let pendingPrefix = '';
  let pendingStartMs: number | null = null;

  for (const token of cleaned) {
    const t = token.word;
    const isOpeningOnly = /^[«"“„(\[{—–-]+$/.test(t);
    const isClosingOnly = /^[!?.;:,»"”)\]}…]+$/.test(t);

    if (isOpeningOnly && merged.length === 0) {
      pendingPrefix = pendingPrefix ? `${pendingPrefix}${t} ` : `${t} `;
      pendingStartMs = pendingStartMs !== null ? Math.min(pendingStartMs, token.startMs) : token.startMs;
      continue;
    }

    if (isOpeningOnly) {
      pendingPrefix = pendingPrefix ? `${pendingPrefix}${t} ` : `${t} `;
      pendingStartMs = pendingStartMs !== null ? Math.min(pendingStartMs, token.startMs) : token.startMs;
      continue;
    }

    if (isClosingOnly && merged.length > 0) {
      const prev = merged[merged.length - 1];
      const needsThinSpace = /^[!?;:»]/.test(t);
      prev.word = needsThinSpace ? `${prev.word} ${t}` : `${prev.word}${t}`;
      prev.endMs = Math.max(prev.endMs, token.endMs);
      continue;
    }

    const finalWord = pendingPrefix ? `${pendingPrefix}${t}` : t;
    const finalStart = pendingStartMs !== null ? Math.min(pendingStartMs, token.startMs) : token.startMs;
    pendingPrefix = '';
    pendingStartMs = null;

    merged.push({
      word: finalWord,
      startMs: finalStart,
      endMs: Math.max(finalStart + 40, token.endMs),
    });
  }

  return merged;
}

const FRENCH_GLUE_WORDS = new Set([
  'le', 'la', 'les', "l'", 'un', 'une', 'des', 'de', 'du', "d'", 'au', 'aux',
  'a', 'à', 'en', 'dans', 'sur', 'sous', 'par', 'pour', 'avec', 'sans', 'chez', 'vers',
  'je', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles',
  'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'son', 'sa', 'ses', 'notre', 'votre', 'leur', 'leurs',
  'ce', 'cet', 'cette', 'ces', 'ne', "n'", 'et', 'ou', 'mais', 'donc', 'car', 'que', 'qui', 'dont', 'où', 'si',
]);

const FRENCH_KEYWORD_STEMS = new Set([
  'jamais', 'rien', 'personne', 'stop', 'non', 'interdit', 'impossible', 'danger', 'vite',
  'secret', 'secrets', 'trahi', 'trahie', 'trahison', 'mensonge', 'menti', 'preuve', 'preuves',
  'million', 'millions', 'mille', 'seul', 'seule', 'mort', 'morte', 'feu', 'chute', 'tombe',
  'peur', 'choc', 'verite', 'partie', 'piege', 'vole', 'volee', 'dehors', 'pardon',
  'sauver', 'sauve', 'sauvee', 'cle', 'cles', 'argent', 'tresor', 'garde', 'attention', 'vrai',
]);

export function isFrenchGlueWord(raw: string): boolean {
  const clean = raw
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'’]+$/gu, '')
    .replace(/’/g, "'");
  if (!clean) return false;
  return FRENCH_GLUE_WORDS.has(clean) || /^(l|d|n|qu|j|c|s|m|t)'$/i.test(clean);
}

export function isFrenchKeyword(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/[0-9€%!?]/.test(trimmed)) return true;
  const asciiStem = trimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  return FRENCH_KEYWORD_STEMS.has(asciiStem);
}

/**
 * Groups words into readable phrase chunks (never splitting right after an article/preposition/clitic).
 */
export function groupWordsIntoSmartPhrases(
  words: WordTimestamp[],
  maxPerGroup = 4,
): WordTimestamp[][] {
  const safeMax = Math.max(2, Math.min(maxPerGroup, 6));
  const groups: WordTimestamp[][] = [];
  let current: WordTimestamp[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    current.push(w);
    const trimmed = w.word.trim();
    const endsClause = /[.!?;:,…]$/.test(trimmed);
    const hasNext = i + 1 < words.length;

    if (endsClause && current.length >= 1) {
      groups.push(current);
      current = [];
      continue;
    }

    if (current.length >= safeMax) {
      if (isFrenchGlueWord(trimmed) && hasNext && current.length === safeMax) {
        continue;
      }
      if (isFrenchGlueWord(trimmed) && hasNext && current.length > 2) {
        const orphan = current.pop()!;
        groups.push(current);
        current = [orphan];
      } else {
        groups.push(current);
        current = [];
      }
    }
  }

  if (current.length > 0) {
    groups.push(current);
  }
  return groups;
}

export function buildTikTokAssSubtitles(
  rawWords: WordTimestamp[],
  styleInput?: Partial<SubtitleStyle>,
  endingCta?: EndingCtaBanner,
): string {
  const words = mergeFrenchPunctuationTokens(rawWords);
  const style: SubtitleStyle = { ...DEFAULT_SUBTITLE_STYLE, ...(styleInput || {}) };
  const primaryAss = hexToAssColor(style.primaryColor);
  const highlightAss = hexToAssColor(style.highlightColor);
  const outlineAss = hexToAssColor(style.outlineColor);

  const effectiveFontSize =
    style.groupingMode === 'SMART_PHRASE' || (style.wordsPerGroup || 1) >= 3
      ? Math.min(style.fontSize, 56)
      : style.fontSize;

  const header = `[Script Info]
Title: ViraleVideoApp Dynamic Subtitles
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: TikTok,${style.fontName},${effectiveFontSize},${primaryAss},${highlightAss},${outlineAss},&H80000000,-1,0,0,0,100,100,0,0,1,${style.outlineWidth},3,2,80,80,${style.marginV},1
Style: TopCta,${style.fontName},48,${highlightAss},${highlightAss},&HB8000000,&HB8000000,-1,0,0,0,100,100,1,0,3,14,0,8,60,60,65,1
Style: CenterCta,${style.fontName},58,&H00FFFFFF,&H00FFFFFF,&H00000000,&H90000000,-1,0,0,0,100,100,0.5,0,1,6,3,5,80,80,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const dialogues: string[] = [];

  if (words.length > 0) {
    const maxPerGroup = Math.max(1, Math.min(style.wordsPerGroup || 1, 6));
    let groups: WordTimestamp[][];

    if (style.groupingMode === 'SMART_PHRASE' && maxPerGroup >= 2) {
      groups = groupWordsIntoSmartPhrases(words, maxPerGroup);
    } else {
      groups = [];
      let current: WordTimestamp[] = [];
      const fixedMax = Math.min(maxPerGroup, 5);
      for (const w of words) {
        current.push(w);
        const endsSentence = /[.!?;:]$/.test(w.word.trim());
        if (current.length >= fixedMax || (endsSentence && current.length >= 2)) {
          groups.push(current);
          current = [];
        }
      }
      if (current.length > 0) {
        groups.push(current);
      }
    }

    const useKeywordHighlight = Boolean(style.keywordHighlight);

    for (const group of groups) {
      for (let activeIdx = 0; activeIdx < group.length; activeIdx++) {
        const activeWord = group[activeIdx];
        const nextWord = group[activeIdx + 1];
        const startMs = activeWord.startMs;
        const endMs = Math.max(
          startMs + 80,
          nextWord ? Math.min(nextWord.startMs, Math.max(activeWord.endMs, startMs + 120)) : activeWord.endMs,
        );

        const rendered = group
          .map((token, idx) => {
            const display = escapeAssText(style.uppercase ? token.word.toUpperCase() : token.word);
            // In 1-word punchy @dramafruit mode, render crisp white pop-scale without turning every word yellow
            if (group.length === 1) {
              return `{\\fscx106\\fscy106}${display}`;
            }
            if (useKeywordHighlight) {
              const isKw = isFrenchKeyword(token.word);
              const isActive = idx === activeIdx;
              if (isKw && isActive) {
                return `{\\c${highlightAss}\\fscx107\\fscy107}${display}{\\c${primaryAss}\\fscx100\\fscy100}`;
              }
              if (isKw) {
                return `{\\c${highlightAss}}${display}{\\c${primaryAss}}`;
              }
              if (isActive) {
                return `{\\fscx106\\fscy106}${display}{\\fscx100\\fscy100}`;
              }
              return display;
            }
            // In multi-word karaoke mode, highlight the active word in yellow
            if (idx === activeIdx) {
              return `{\\c${highlightAss}\\fscx108\\fscy108}${display}{\\c${primaryAss}\\fscx100\\fscy100}`;
            }
            return display;
          })
          .join(' ');

        dialogues.push(
          `Dialogue: 0,${formatAssTime(startMs)},${formatAssTime(endMs)},TikTok,,0,0,0,,${rendered}`,
        );
      }
    }
  }

  if (endingCta && endingCta.text.trim() && endingCta.endMs > endingCta.startMs) {
    const useCenterEnd = style.ctaPosition !== 'TOP_SCENE';
    if (useCenterEnd) {
      // @dramafruit native TikTok CTA: centered during the final ~1.8s in clean white + black stroke
      const ctaStart = Math.max(endingCta.startMs, endingCta.endMs - 1900);
      const cleanCta = escapeAssText(endingCta.text.trim());
      dialogues.push(
        `Dialogue: 1,${formatAssTime(ctaStart)},${formatAssTime(endingCta.endMs)},CenterCta,,0,0,0,,${cleanCta}`,
      );
    } else {
      const ctaText = escapeAssText(endingCta.text.trim().toUpperCase());
      dialogues.push(
        `Dialogue: 1,${formatAssTime(endingCta.startMs)},${formatAssTime(endingCta.endMs)},TopCta,,0,0,0,,${ctaText}`,
      );
    }
  }

  return header + dialogues.join('\n') + (dialogues.length > 0 ? '\n' : '');
}
