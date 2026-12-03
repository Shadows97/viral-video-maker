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

export function buildTikTokAssSubtitles(
  words: WordTimestamp[],
  styleInput?: Partial<SubtitleStyle>,
  endingCta?: EndingCtaBanner,
): string {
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
Style: TopCta,${style.fontName},72,${highlightAss},${highlightAss},${outlineAss},&HA0000000,-1,0,0,0,100,100,1,0,1,6,4,8,60,60,180,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const dialogues: string[] = [];

  if (words.length > 0) {
    const groups: WordTimestamp[][] = [];
    let current: WordTimestamp[] = [];
    const maxPerGroup = Math.max(1, Math.min(style.wordsPerGroup || 3, 5));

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
    const ctaText = escapeAssText(endingCta.text.trim().toUpperCase());
    dialogues.push(
      `Dialogue: 1,${formatAssTime(endingCta.startMs)},${formatAssTime(endingCta.endMs)},TopCta,,0,0,0,,${ctaText}`,
    );
  }

  return header + dialogues.join('\n') + (dialogues.length > 0 ? '\n' : '');
}
