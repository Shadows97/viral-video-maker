/**
 * Montage des scènes dialoguées : coupe les silences de bord, garde les voix des clips,
 * incruste l'accroche, les sous-titres calés sur la parole, les cartons et la fin.
 */
import { execFile } from 'child_process';
import { statSync, writeFileSync } from 'fs';
import { join } from 'path';
import { promisify } from 'util';
import type { DialogueLine, DialogueWordTimestamp } from '@virale/shared';
import { probeMediaDurationMs } from '../providers/implementations/tts/edge-tts.provider';
import { detectSpeechWindow } from '../qa/clip-qa';

const execFileAsync = promisify(execFile);

/** Une vidéo de moins d'une minute n'est pas monétisable sur TikTok. */
const MIN_TOTAL_SEC = 61.5;
const FPS = 30;

export interface MontageScene {
  videoPath: string;
  dialogues: DialogueLine[];
  words: DialogueWordTimestamp[];
  /** Dialogue confirmé par la transcription : on peut couper au mot près. */
  verified: boolean;
  cardText?: string | null;
}

export interface MontageRequest {
  scenes: MontageScene[];
  hookTitle?: string | null;
  hookKeyword?: string | null;
  endingCta?: string | null;
  musicPath?: string;
  musicVolumeDb?: number;
  workDir: string;
  outputPath: string;
  onProgress?: (pct: number, message: string) => Promise<void> | void;
}

export interface TrimPlan {
  startSec: number;
  endSec: number;
}

export function planTrims(
  clips: Array<{ durationSec: number; firstWordSec: number | null; lastWordSec: number | null }>,
  minTotalSec = MIN_TOTAL_SEC,
): TrimPlan[] {
  const plans = clips.map((c) => ({
    startSec: c.firstWordSec !== null && c.firstWordSec > 0.9 ? c.firstWordSec - 0.35 : 0,
    endSec: c.lastWordSec !== null ? Math.min(c.durationSec, c.lastWordSec + 0.5) : c.durationSec,
  }));
  const total = () => plans.reduce((acc, p) => acc + (p.endSec - p.startSec), 0);

  // Rendre d'abord des fins de clips, puis des débuts, pour rester au-dessus d'une minute.
  let deficit = minTotalSec - total();
  if (deficit > 0) {
    const room = plans.map((p, i) => clips[i].durationSec - p.endSec);
    const available = room.reduce((a, b) => a + b, 0);
    if (available > 0) {
      const ratio = Math.min(1, deficit / available);
      plans.forEach((p, i) => {
        p.endSec += room[i] * ratio;
      });
    }
  }
  deficit = minTotalSec - total();
  for (const p of plans) {
    if (deficit <= 0) break;
    const give = Math.min(p.startSec, deficit);
    p.startSec -= give;
    deficit -= give;
  }
  return plans;
}

const STOPWORDS = new Set(
  'alors avec avoir cette comme dans elle elles encore enfin etait faire jamais leur mais meme moins nous pour quand quoi sans sont suis tout toute tous trop tres vous votre notre plus pas que qui est une des les mes tes ses aux sur chez deja aussi donc'.split(
    ' ',
  ),
);

function plain(value: string): string {
  return value
    .replace(/œ/gi, 'oe')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/** Indice du mot à colorer : celui demandé, sinon le plus long mot porteur de sens. */
function keywordIndex(words: string[], keyword?: string | null, fallback = true): number {
  const target = plain((keyword || '').split(/\s+/)[0] || '');
  if (target) {
    const found = words.findIndex((w) => plain(w) === target);
    if (found >= 0) return found;
    const partial = words.findIndex((w) => plain(w).includes(target));
    if (partial >= 0) return partial;
  }
  if (!fallback) return -1;
  let best = -1;
  let length = 3;
  words.forEach((w, i) => {
    const p = plain(w);
    if (p.length > length && !STOPWORDS.has(p)) {
      best = i;
      length = p.length;
    }
  });
  return best;
}

const YELLOW = '{\\c&H0000FFFF&}';
const WHITE = '{\\c&H00FFFFFF&}';

function clean(value: string): string {
  return value.replace(/[{}\\]/g, '').replace(/\s+/g, ' ').trim();
}

/** Remplit des lignes d'au plus `width` caractères ; renvoie les index des mots de chaque ligne. */
function fillLines(words: string[], width: number): number[][] {
  const lines: number[][] = [];
  let length = 0;
  words.forEach((word, i) => {
    if (lines.length === 0 || length + 1 + word.length > width) {
      lines.push([i]);
      length = word.length;
    } else {
      lines[lines.length - 1].push(i);
      length += 1 + word.length;
    }
  });
  return lines;
}

/**
 * Découpe en lignes d'au plus `maxChars` caractères, avec un mot coloré.
 * Les lignes sont équilibrées pour éviter un mot isolé en bas.
 */
function wrapAss(raw: string[], highlight: number, maxChars: number): string {
  const words = raw.map((w) => clean(w).toUpperCase());
  const count = fillLines(words, maxChars).length;
  let width = 1;
  while (width < maxChars && fillLines(words, width).length > count) width++;
  const render = (i: number) => {
    if (i !== highlight) return words[i];
    const core = words[i].match(/^(.*?)([\s.,;:!?…»]*)$/);
    return `${YELLOW}${core ? core[1] : words[i]}${WHITE}${core ? core[2] : ''}`;
  };
  return fillLines(words, width)
    .map((line) => line.map(render).join(' '))
    .join('\\N');
}

function assTime(sec: number): string {
  const cs = Math.max(0, Math.round(sec * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${h}:${pad(m)}:${pad(s)}.${pad(cs % 100)}`;
}

export interface AssScene {
  offsetSec: number;
  durationSec: number;
  /** Secondes coupées au début du clip : les horodatages des mots en tiennent compte. */
  trimStartSec: number;
  dialogues: DialogueLine[];
  words: DialogueWordTimestamp[];
  cardText?: string | null;
}

export function buildDialogueAss(params: {
  scenes: AssScene[];
  hookTitle?: string | null;
  hookKeyword?: string | null;
  endingCta?: string | null;
}): string {
  const events: string[] = [];
  const event = (layer: number, start: number, end: number, style: string, text: string) =>
    events.push(`Dialogue: ${layer},${assTime(start)},${assTime(end)},${style},,0,0,0,,${text}`);

  const total = params.scenes.reduce((acc, s) => Math.max(acc, s.offsetSec + s.durationSec), 0);

  const hook = clean(params.hookTitle || '');
  if (hook) {
    const words = hook.split(' ');
    event(
      2,
      0.15,
      Math.min(3.6, total),
      'Hook',
      `{\\fad(60,160)\\fscx92\\fscy92\\t(0,140,\\fscx100\\fscy100)}${wrapAss(words, keywordIndex(words, params.hookKeyword), 14)}`,
    );
  }

  params.scenes.forEach((scene, sceneIndex) => {
    const lines = scene.dialogues.filter((d) => d.line_fr?.trim());
    const byLine = new Map<number, DialogueWordTimestamp[]>();
    for (const w of scene.words) {
      const list = byLine.get(w.line) || [];
      list.push(w);
      byLine.set(w.line, list);
    }
    const ordered = [...byLine.entries()].sort((a, b) => a[0] - b[0]);
    const local = (ms: number) => ms / 1000 - scene.trimStartSec;

    ordered.forEach(([line, words], i) => {
      const start = Math.max(0, local(words[0].startMs) - 0.04);
      const spokenEnd = local(words[words.length - 1].endMs);
      const nextStart = i + 1 < ordered.length ? local(ordered[i + 1][1][0].startMs) - 0.04 : null;
      // Le sous-titre reste jusqu'au suivant s'il arrive vite, sinon un court instant après la parole.
      const end = nextStart !== null && nextStart - spokenEnd < 0.7 ? nextStart : spokenEnd + 0.35;
      const clampedEnd = Math.min(scene.durationSec, Math.max(start + 0.4, end));
      if (start >= scene.durationSec) return;
      const text = words.map((w) => w.word);
      event(
        1,
        scene.offsetSec + start,
        scene.offsetSec + clampedEnd,
        'Cap',
        wrapAss(text, keywordIndex(text, lines[line]?.keyword_fr), 32),
      );
    });

    const card = clean(scene.cardText || '');
    if (card && sceneIndex > 0) {
      event(
        2,
        scene.offsetSec,
        scene.offsetSec + Math.min(2.3, scene.durationSec),
        'Card',
        `{\\fad(40,120)}${wrapAss(card.split(' '), -1, 20)}`,
      );
    }
  });

  const ending = clean(params.endingCta || '');
  if (ending && total > 3) {
    event(2, total - 2.6, total, 'End', `{\\fad(160,0)}${wrapAss(ending.split(' '), -1, 30).replace(/\{\\c&H00FFFFFF&\}/g, '')}`);
  }

  return `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Hook,Anton,118,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,8,2,8,40,40,200,1
Style: Card,Anton,84,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,8,2,8,40,40,200,1
Style: Cap,Anton,68,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,7,2,2,70,70,430,1
Style: End,Anton,68,&H0000FFFF,&H0000FFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,8,2,8,36,36,180,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join('\n')}
`;
}

async function hasAudioStream(path: string): Promise<boolean> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', path,
  ]);
  return Boolean(stdout.trim());
}

async function ffmpeg(args: string[], cwd: string): Promise<void> {
  await execFileAsync('ffmpeg', ['-y', '-loglevel', 'error', ...args], {
    cwd,
    timeout: 900_000,
    maxBuffer: 20 * 1024 * 1024,
  });
}

export async function renderDialogueMontage(req: MontageRequest): Promise<{ durationMs: number; fileSizeBytes: number }> {
  const clips = [];
  for (const scene of req.scenes) {
    const durationSec = (await probeMediaDurationMs(scene.videoPath)) / 1000;
    const hasAudio = await hasAudioStream(scene.videoPath);
    const first = scene.words.length > 0 ? scene.words[0].startMs / 1000 : null;
    let last = scene.words.length > 0 ? Math.max(...scene.words.map((w) => w.endMs)) / 1000 : null;
    // Dialogue non confirmé : on ne coupe jamais avant la fin du son audible.
    if (last !== null && !scene.verified && hasAudio) {
      last = Math.max(last, (await detectSpeechWindow(scene.videoPath)).speechEndMs / 1000);
    }
    clips.push({ durationSec, hasAudio, firstWordSec: first, lastWordSec: last });
  }
  const trims = planTrims(clips);

  const segments: string[] = [];
  const assScenes: AssScene[] = [];
  let offsetSec = 0;
  for (let i = 0; i < req.scenes.length; i++) {
    const scene = req.scenes[i];
    const trim = trims[i];
    const frames = Math.max(1, Math.round((trim.endSec - trim.startSec) * FPS));
    const durationSec = frames / FPS;
    const segment = join(req.workDir, `seg_${i}.mov`);
    const silent = clips[i].hasAudio ? [] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'];
    await ffmpeg(
      [
        '-ss', trim.startSec.toFixed(3), '-i', scene.videoPath, ...silent,
        '-map', '0:v:0', '-map', clips[i].hasAudio ? '0:a:0' : '1:a:0',
        '-vf', `scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,fps=${FPS},tpad=stop_mode=clone:stop_duration=1,setsar=1,format=yuv420p`,
        '-af', `aresample=48000,aformat=channel_layouts=stereo,apad,afade=t=in:d=0.02,afade=t=out:st=${(durationSec - 0.05).toFixed(3)}:d=0.05`,
        '-frames:v', String(frames), '-t', durationSec.toFixed(3),
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-c:a', 'pcm_s16le',
        segment,
      ],
      req.workDir,
    );
    segments.push(segment);
    assScenes.push({
      offsetSec,
      durationSec,
      trimStartSec: trim.startSec,
      dialogues: scene.dialogues,
      words: scene.words,
      cardText: scene.cardText,
    });
    offsetSec += durationSec;
    await req.onProgress?.(50 + Math.round(((i + 1) / req.scenes.length) * 25), `Scène ${i + 1}/${req.scenes.length} préparée`);
  }

  writeFileSync(join(req.workDir, 'segments.txt'), segments.map((_, i) => `file 'seg_${i}.mov'`).join('\n'));
  writeFileSync(
    join(req.workDir, 'dialogue.ass'),
    buildDialogueAss({
      scenes: assScenes,
      hookTitle: req.hookTitle,
      hookKeyword: req.hookKeyword,
      endingCta: req.endingCta,
    }),
  );

  await req.onProgress?.(80, 'Sous-titres, accroche et encodage final...');
  // ffmpeg 5.1 perd la disposition des canaux après loudnorm : on la redéclare.
  const loudness = 'loudnorm=I=-14:TP=-1.5:LRA=11,aformat=sample_rates=48000:channel_layouts=stereo';
  const audioArgs = req.musicPath
    ? [
        '-stream_loop', '-1', '-i', req.musicPath,
        '-filter_complex',
        `[0:v]ass=dialogue.ass,format=yuv420p[v];[1:a]volume=${req.musicVolumeDb ?? -18}dB,aformat=sample_rates=48000:channel_layouts=stereo[m];[0:a][m]amix=inputs=2:duration=first:normalize=0,${loudness}[a]`,
        '-map', '[v]', '-map', '[a]',
      ]
    : ['-vf', 'ass=dialogue.ass,format=yuv420p', '-af', loudness];

  await ffmpeg(
    [
      '-f', 'concat', '-safe', '0', '-i', 'segments.txt',
      ...audioArgs,
      '-t', offsetSec.toFixed(3),
      '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '19', '-r', String(FPS),
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
      req.outputPath,
    ],
    req.workDir,
  );

  return {
    durationMs: await probeMediaDurationMs(req.outputPath),
    fileSizeBytes: statSync(req.outputPath).size,
  };
}
