import type { DialogueLine } from '../schemas/storyboard.schema';

export interface DialogueClipCharacter {
  name: string;
  descriptionEn: string;
  voiceEn?: string;
}

export interface DialogueClipPromptInput {
  /** Personnages autorisés dans cette scène. */
  characters: DialogueClipCharacter[];
  dialogues: DialogueLine[];
  startStateEn?: string;
  endStateEn?: string;
  /** Personnages à terre au départ qui ne se relèvent pas dans cette scène. */
  groundedNames?: string[];
  /** Une seule indication de caméra + petits gestes. */
  cameraEn?: string;
  styleEn?: string;
  ambientEn?: string;
  /** 'sheet' : <IMAGE_1> est la fiche commune ; 'portraits' : une image par personnage nommé. */
  reference: { kind: 'sheet' } | { kind: 'portraits'; names: string[] } | { kind: 'none' };
  /** Défauts relevés sur la prise précédente. */
  retryNoteEn?: string;
}

function ascii(value: string): string {
  return (value || '')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'Oe')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function sentence(value: string): string {
  const v = value.trim();
  return /[.!?]$/.test(v) ? v : `${v}.`;
}

const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

export function buildDialogueClipPrompt(input: DialogueClipPromptInput): string {
  const lines = input.dialogues.filter((d) => d.line_fr?.trim());
  const names = input.characters.map((c) => ascii(c.name));
  const count = COUNT_WORDS[lines.length] || String(lines.length);
  const voiceByName = new Map(input.characters.map((c) => [ascii(c.name).toLowerCase(), c.voiceEn || '']));

  const lock = [
    `HARD LOCK (obey first): Only these characters may appear in the foreground or speak: ${names.join(', ')}.`,
    'Distant blurred figures already present in the start image stay silent and still. No other new characters.',
    `Start state: as in <IMAGE_0>${input.startStateEn?.trim() ? `, ${sentence(ascii(input.startStateEn))}` : '.'}`,
    input.endStateEn?.trim() ? `End state: ${sentence(ascii(input.endStateEn))}` : '',
    (input.groundedNames?.length ?? 0) > 0
      ? `${input.groundedNames!.map(ascii).join(' and ')} ${input.groundedNames!.length > 1 ? 'stay' : 'stays'} down on the ground for the whole shot, exactly where they are in <IMAGE_0>: never standing up, kneeling up, walking or moving behind anyone; only head, face and arms move.`
      : '',
    'Anyone lying or sitting on the ground in <IMAGE_0> stays down unless the end state says they get up.',
    'Costumes and props stay as described; they do not change, appear, vanish or teleport.',
    'Nobody gains eyewear, headwear, a mask or any garment or accessory that is not already visible on them in <IMAGE_0>.',
    'Forbidden: extra people; faceless characters; readable text or logos; subtitles; music; objects that jump; scene cuts.',
    `Timing: first line starts within 0.5 s; ${count} lines in this exact order, lip-synced; last line ends before 13.5 s and must not be cut off; no gap over 1 s between two lines. Trailing silence after the last line is acceptable.`,
  ]
    .filter(Boolean)
    .join(' ');

  const referenceLine =
    input.reference.kind === 'sheet'
      ? 'Start exactly from <IMAGE_0>. <IMAGE_1> is the character reference sheet: use it only for faces and costumes, never show the sheet itself.'
      : input.reference.kind === 'portraits'
        ? `Start exactly from <IMAGE_0>. Character references, for faces and costumes only: ${input.reference.names
            .map((n, i) => `<IMAGE_${i + 1}> is ${ascii(n)}`)
            .join(', ')}.`
        : 'Start exactly from <IMAGE_0> and keep every face and costume identical to it.';

  const dialogueBlock = lines.map((d, i) => {
    const speaker = ascii(d.speaker);
    const voice = voiceByName.get(speaker.toLowerCase()) || '';
    const direction = [voice.trim(), ascii(d.emotion || '').trim()].filter(Boolean).join(', ');
    return `${i + 1}. ${speaker}${direction ? ` (${direction})` : ''}: « ${d.line_fr.trim()} »`;
  });

  return [
    lock,
    referenceLine,
    input.styleEn?.trim() ? `${sentence(ascii(input.styleEn))} Vertical 9:16.` : 'Vertical 9:16.',
    `Characters: ${input.characters.map((c) => `${ascii(c.name)}, ${sentence(ascii(c.descriptionEn))}`).join(' ')}`,
    `Camera: ${sentence(ascii(input.cameraEn?.trim() || 'medium shot, almost static'))} One continuous shot.`,
    'Dialogue in French, spoken on screen, in this exact order, back to back:',
    ...dialogueBlock,
    `Natural low ambient sound only${input.ambientEn?.trim() ? ` (${ascii(input.ambientEn.trim())})` : ''}. No music.`,
    input.retryNoteEn?.trim() ? `Fix from the previous take: ${sentence(input.retryNoteEn)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
