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

  const header = `[Script Info]
Title: ViraleVideoApp Dynamic Subtitles
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: TikTok,${style.fontName},${style.fontSize},${primaryAss},${highlightAss},${outlineAss},&H80000000,-1,0,0,0,100,100,0,0,1,${style.outlineWidth},3,2,70,70,${style.marginV},1
Style: TopCta,${style.fontName},48,${highlightAss},${highlightAss},&HB8000000,&HB8000000,-1,0,0,0,100,100,1,0,3,14,0,8,60,60,65,1
Style: CenterCta,${style.fontName},58,&H00FFFFFF,&H00FFFFFF,&H00000000,&H90000000,-1,0,0,0,100,100,0.5,0,1,6,3,5,80,80,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const dialogues: string[] = [];

  if (words.length > 0) {
    const groups: WordTimestamp[][] = [];
    let current: WordTimestamp[] = [];
    const maxPerGroup = Math.max(1, Math.min(style.wordsPerGroup || 1, 5));

    for (const w of words) {
      current.push(w);
      const endsSentence = /[.!?;:]$/.test(w.word.trim());
      if (current.length >= maxPerGroup || (endsSentence && current.length >= 2)) {
        groups.push(current);
        current = [];
      }
    }
    if (current.length > 0) {
      groups.push(current);
    }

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
            // In 1-word punchy @dramafruit mode, render crisp white pop-scale without turning every word yellow;
            // in multi-word karaoke mode, highlight the active word in yellow!
            if (group.length === 1) {
              return `{\\fscx106\\fscy106}${display}`;
            }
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
