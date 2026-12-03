import { execFile } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { promisify } from 'util';
import {
  AudioAssetWithTimestamps,
  ITTSProvider,
  ProviderExecutionContext,
  ProviderResult,
  TTSRequest,
  WordTimestamp,
} from '@virale/shared';

const execFileAsync = promisify(execFile);

export async function probeMediaDurationMs(filePath: string): Promise<number> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]);
  const seconds = parseFloat(stdout.trim());
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error(`Impossible de lire la durée de ${filePath}`);
  }
  return Math.round(seconds * 1000);
}

function interpolateWordsFallback(text: string, durationMs: number): WordTimestamp[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const weights = words.map((w) => Math.max(w.replace(/[^\p{L}\p{N}]/gu, '').length, 1));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let cursor = 0;
  return words.map((word, idx) => {
    const seg = (durationMs * weights[idx]) / totalWeight;
    const item = {
      word,
      startMs: Math.round(cursor),
      endMs: Math.round(cursor + seg),
    };
    cursor += seg;
    return item;
  });
}

export class EdgeTtsProvider implements ITTSProvider {
  readonly name = 'edge-tts';

  private resolveBridgeScript(): string {
    const candidates = [
      resolve(process.cwd(), 'scripts/edge_tts_bridge.py'),
      resolve(__dirname, '../../../../scripts/edge_tts_bridge.py'),
    ];
    for (const c of candidates) {
      if (existsSync(c)) return c;
    }
    throw new Error(`edge_tts_bridge.py introuvable (${candidates.join(', ')})`);
  }

  async synthesizeSpeech(
    req: TTSRequest,
    _ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<AudioAssetWithTimestamps>> {
    const startedAt = Date.now();
    const workDir = mkdtempSync(join(tmpdir(), 'virale-tts-'));
    const voice = req.voice || 'fr-FR-HenriNeural';
    const rate = req.rate || '+5%';

    try {
      const outAudio = join(workDir, 'voice.mp3');
      const outJson = join(workDir, 'words.json');
      const scriptPath = this.resolveBridgeScript();
      const pythonBin = process.platform === 'win32' ? 'python' : 'python3';

      await execFileAsync(
        pythonBin,
        [
          scriptPath,
          '--text',
          req.text,
          '--voice',
          voice,
          '--rate',
          rate,
          '--out-audio',
          outAudio,
          '--out-json',
          outJson,
        ],
        { timeout: 60_000 },
      );

      const durationMs = await probeMediaDurationMs(outAudio);
      const audioBuffer = readFileSync(outAudio);
      let words: WordTimestamp[] = [];
      try {
        const parsed = JSON.parse(readFileSync(outJson, 'utf8')) as { words?: WordTimestamp[] };
        words = parsed.words || [];
      } catch {
        words = [];
      }

      if (words.length === 0) {
        words = interpolateWordsFallback(req.text, durationMs);
      }

      return {
        data: {
          buffer: audioBuffer,
          mimeType: 'audio/mpeg',
          extension: 'mp3',
          durationMs,
          words,
        },
        usage: {
          provider: this.name,
          model: voice,
          audioCharacters: req.text.length,
          costUsd: 0,
          durationMs: Date.now() - startedAt,
        },
      };
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }
}
