/**
 * Raccord entre deux clips dialogués : une scène qui continue la précédente démarre
 * de la dernière image montée du clip précédent, et non de sa propre image.
 */
import type { DialogueLine } from '../schemas/storyboard.schema';
import { departedNames, DIALOGUE_SCENES_FORMAT } from './dialogue-scenes';

export interface ContinuityScene {
  order: number;
  continueFromPrevious?: boolean | null;
  /** Un carton (« 1 H PLUS TARD ») annonce une ellipse : pas de raccord. */
  cardTextFr?: string | null;
  charactersInScene?: unknown;
  dialogues?: unknown;
  /** État écrit en fin de scène : un départ y retire le personnage de la suite. */
  endStateEn?: string | null;
  /** Renseigné quand le clip de la scène a réellement démarré du clip précédent. */
  startFrameFromSec?: number | null;
}

function key(name: string): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
}

/** Personnages déclarés dans la scène ou qui y parlent. */
export function sceneCharacterNames(scene: ContinuityScene): string[] {
  const listed = Array.isArray(scene.charactersInScene) ? (scene.charactersInScene as string[]) : [];
  const speakers = Array.isArray(scene.dialogues)
    ? (scene.dialogues as DialogueLine[]).map((d) => d.speaker)
    : [];
  const byKey = new Map<string, string>();
  for (const name of [...listed, ...speakers]) {
    if (name?.trim() && !byKey.has(key(name))) byKey.set(key(name), name.trim());
  }
  return [...byKey.values()];
}

/**
 * Décide si la scène `order` peut partir du clip précédent.
 * `silentNames` : ceux déjà à l'écran à la fin du clip précédent mais absents de la scène.
 * Un personnage nouveau impose l'image propre à la scène, sinon il parlerait sans être visible.
 */
export function planContinuation(
  scenes: ContinuityScene[],
  order: number,
): { fromPrevious: boolean; silentNames: string[] } {
  const none = { fromPrevious: false, silentNames: [] as string[] };
  const byOrder = new Map(scenes.map((s) => [s.order, s]));
  const scene = byOrder.get(order);
  const previous = byOrder.get(order - 1);
  if (!scene || !previous || !scene.continueFromPrevious || scene.cardTextFr?.trim()) return none;

  // Qui est à l'écran à la fin du clip précédent, en remontant la chaîne déjà raccordée.
  const present = new Map<string, string>();
  const departed = new Set<string>();
  for (let s: ContinuityScene | undefined = previous; s; s = byOrder.get(s.order - 1)) {
    const names = sceneCharacterNames(s);
    for (const name of departedNames(s.endStateEn, names)) departed.add(key(name));
    for (const name of names) if (!departed.has(key(name))) present.set(key(name), name);
    if (s.startFrameFromSec == null) break;
  }

  const wanted = sceneCharacterNames(scene);
  if (wanted.some((name) => !present.has(key(name)))) return none;
  const wantedKeys = new Set(wanted.map(key));
  return {
    fromPrevious: true,
    silentNames: [...present.entries()].filter(([k]) => !wantedKeys.has(k)).map(([, name]) => name),
  };
}

/**
 * Seconde à laquelle le montage quitte un clip suivi d'un raccord. Fixée dès la génération
 * (l'image de départ du clip suivant en dépend), et assez tardive pour que cinq clips
 * ainsi coupés dépassent toujours la durée minimale de la vidéo.
 */
export function clipHandoffSec(lastSpokenSec: number | null, clipDurationSec: number, fps = 30): number {
  const floor = DIALOGUE_SCENES_FORMAT.minTotalSec / DIALOGUE_SCENES_FORMAT.sceneCount;
  const wanted = lastSpokenSec === null ? clipDurationSec : Math.max(lastSpokenSec + 0.5, floor);
  return Math.round(Math.min(clipDurationSec, wanted) * fps) / fps;
}

/**
 * Nouveau cadrage pour un clip raccordé : même instant que la fin du clip précédent,
 * autre angle, en alternant plan rapproché sur celui qui parle et contrechamp large.
 */
export function handoffFramingEn(order: number, firstSpeaker: string | undefined): string {
  const speaker = firstSpeaker?.trim() || 'the first character who speaks';
  return order % 2 === 0
    ? `medium close-up on ${speaker} from a slightly low angle, face and hands filling half of the frame, the other characters still visible at the edges`
    : `wider three-quarter reverse angle from the other side, showing every character and the threat together, ${speaker} in the foreground`;
}

export function buildHandoffReframePrompt(params: {
  framingEn: string;
  hasSheet: boolean;
}): string {
  return [
    `Re-shoot the exact same instant as <IMAGE_0> from a new camera angle: ${params.framingEn}.`,
    'Keep everything from <IMAGE_0>: location, background, weather, every character with the same place, pose, expression, costume, props, damage and lighting.',
    'Add nothing and nobody, remove nobody.',
    params.hasSheet ? 'Every character keeps the exact design shown in <IMAGE_1>.' : '',
    'Only the camera moves. Single camera viewpoint, vertical 9:16, no text.',
  ]
    .filter(Boolean)
    .join(' ');
}
