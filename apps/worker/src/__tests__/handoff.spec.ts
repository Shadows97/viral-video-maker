import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  prisma: {
    project: { findUniqueOrThrow: vi.fn(), update: vi.fn() },
    scene: { findUniqueOrThrow: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    jobLog: { aggregate: vi.fn(async () => ({ _sum: { costUsd: 0 } })) },
  },
  getDecryptedProviderKey: vi.fn(async () => 'test-key'),
  publishEvent: vi.fn(),
  recordJobLog: vi.fn(),
  resolveProjectRouting: vi.fn(async () => ({ routing: { video: { provider: 'xai' } } })),
}));
vi.mock('../utils/db', () => db);
vi.mock('../providers/implementations/xai/xai-stt', () => ({
  xaiTranscribe: vi.fn(async () => ({ words: [], costUsd: 0 })),
}));

import { animateDialogueScene } from '../dialogue/animate-dialogue-scene';
import { PipelineProcessors } from '../processors';

const workDir = mkdtempSync(join(tmpdir(), 'virale-handoff-spec-'));
const clipPath = join(workDir, 'previous.mp4');

/** Couleur du premier pixel d'une image. */
function pixel(image: Buffer): number[] {
  const path = join(workDir, 'frame.jpg');
  writeFileSync(path, image);
  const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', path, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  return [raw[0], raw[1], raw[2]];
}

const character = (name: string) => ({ name, isSelected: true, consistencyTokensEn: `${name} tokens` });

const scene = (order: number, names: string[], extra: Record<string, unknown> = {}) => ({
  id: `s${order}`,
  order,
  imageKey: `image-${order}.png`,
  videoKey: null as string | null,
  continueFromPrevious: order > 1,
  cardTextFr: null,
  charactersInScene: names,
  dialogues: [{ speaker: names[0], line_fr: 'Oui.' }],
  wordTimestamps: null as unknown,
  qaStatus: 'PENDING',
  startFrameFromSec: null,
  startStateEn: 'WRITTEN START STATE',
  motionPrompt: 'Static medium shot',
  ...extra,
});

describe('raccord à la génération', () => {
  beforeAll(() => {
    // Rouge jusqu'à 12 s, vert jusqu'au raccord (12,3 s), bleu ensuite.
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=red:s=90x160:r=30:d=12',
      '-f', 'lavfi', '-i', 'color=lime:s=90x160:r=30:d=0.3',
      '-f', 'lavfi', '-i', 'color=blue:s=90x160:r=30:d=2.7',
      '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono',
      '-filter_complex', '[0:v][1:v][2:v]concat=n=3[v]',
      '-map', '[v]', '-map', '3:a', '-t', '15', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', clipPath,
    ]);
  });
  afterAll(() => rmSync(workDir, { recursive: true, force: true }));
  beforeEach(() => vi.clearAllMocks());

  const setup = () => {
    const previous = scene(1, ['Raisin', 'Fraise', 'Citron'], {
      videoKey: 'previous.mp4',
      qaStatus: 'PASSED',
      wordTimestamps: [{ word: 'Oui.', line: 0, startMs: 7500, endMs: 8000 }],
    });
    const current = scene(2, ['Fraise', 'Raisin']);
    db.prisma.project.findUniqueOrThrow.mockResolvedValue({
      videoResolution: '720p',
      videoBudgetUsd: 15,
      qaEnabled: false,
      characterSheetImageKey: null,
      characters: ['Raisin', 'Fraise', 'Citron'].map(character),
    });
    db.prisma.scene.findUniqueOrThrow.mockResolvedValue(current);
    db.prisma.scene.findMany.mockResolvedValue([previous, current]);

    const animateScene = vi.fn(async (_request: any, _context: any) => ({
      data: { buffer: readFileSync(clipPath), extension: 'mp4', mimeType: 'video/mp4' },
      usage: {},
    }));
    const downloadBuffer = vi.fn(async () => Buffer.from('own-image'));
    const storage = {
      downloadBuffer,
      downloadToFile: vi.fn(async (_key: string, path: string) => writeFileSync(path, readFileSync(clipPath))),
      uploadBuffer: vi.fn(),
    };

    return { animateScene, downloadBuffer, storage };
  };

  it('démarre de la dernière image montée du précédent si le nouvel angle échoue', async () => {
    const { animateScene, downloadBuffer, storage } = setup();
    const generateImage = vi.fn(async () => {
      throw new Error('edit refusé');
    });
    await animateDialogueScene(
      { registry: { getVideo: () => ({ animateScene }), getImage: () => ({ generateImage }) } as any, storage: storage as any },
      'p1',
      's2',
    );

    expect(generateImage).toHaveBeenCalledTimes(1);
    const request = animateScene.mock.calls[0][0];
    expect(request.imageMimeType).toBe('image/jpeg');
    const [r, g, b] = pixel(request.imageBuffer);
    expect(g).toBeGreaterThan(200);
    expect(r + b).toBeLessThan(80);
    expect(downloadBuffer).not.toHaveBeenCalledWith('image-2.png');
    // Citron reste à l'écran sans parler ; l'état de départ écrit n'est pas imposé.
    expect(request.promptOverride).toContain('Citron');
    expect(request.promptOverride).not.toContain('WRITTEN START STATE');
    expect(db.prisma.scene.update.mock.calls.at(-1)![0].data).toMatchObject({
      status: 'VIDEO_READY',
      startFrameFromSec: 12.3,
    });
  });

  it('retouche la dernière image en un nouvel angle avant de tourner', async () => {
    const { animateScene, storage } = setup();
    const reframed = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const generateImage = vi.fn(async (_request: any, _context: any) => ({
      data: { buffer: reframed, extension: 'png', mimeType: 'image/png' },
      usage: {},
    }));
    await animateDialogueScene(
      { registry: { getVideo: () => ({ animateScene }), getImage: () => ({ generateImage }) } as any, storage: storage as any },
      'p1',
      's2',
    );

    const imageRequest = generateImage.mock.calls[0][0];
    expect(imageRequest.editOnly).toBe(true);
    expect(imageRequest.prompt).toContain('Re-shoot the exact same instant');
    expect(imageRequest.prompt).toContain('Fraise');
    const [r, g, b] = pixel(imageRequest.referenceImages[0].buffer);
    expect(g).toBeGreaterThan(200);
    expect(r + b).toBeLessThan(80);
    const request = animateScene.mock.calls[0][0];
    expect(request.imageBuffer).toBe(reframed);
    expect(request.imageMimeType).toBe('image/png');
  });

  it('ne lance pas les clips qui dépendent d’un clip raté', async () => {
    const scenes = [
      scene(1, ['A']),
      scene(2, ['A']),
      scene(3, ['A']),
      scene(4, ['A'], { continueFromPrevious: false }),
    ];
    db.prisma.scene.findMany.mockResolvedValue(scenes);
    db.prisma.scene.findUnique.mockImplementation(async ({ where }: any) => ({
      status: where.id === 's1' ? 'FAILED' : 'VIDEO_READY',
    }));
    const handleAnimateScene = vi.fn();

    await PipelineProcessors.prototype.handleAnimateDialogueChain.call(
      { handleAnimateScene } as any,
      'p1',
      scenes.map((s) => s.id),
    );

    expect(handleAnimateScene.mock.calls.map((c) => c[1])).toEqual(['s1', 's4']);
    expect(db.prisma.scene.update.mock.calls.map((c) => c[0].where.id)).toEqual(['s2', 's3']);
  });
});
