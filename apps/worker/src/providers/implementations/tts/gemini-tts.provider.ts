import { execFile } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';
import {
  AudioAssetWithTimestamps,
  estimateCostUsd,
  ITTSProvider,
  ProviderExecutionContext,
  ProviderResult,
  TTSRequest,
  WordTimestamp,
} from '@virale/shared';
import { HttpStatusError, withRetry } from '../../../utils/retry';
import { probeMediaDurationMs } from './edge-tts.provider';

const execFileAsync = promisify(execFile);

const VALID_GEMINI_VOICES = new Set([
  'Zephyr',
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Leda',
  'Orus',
  'Aoede',
  'Callirrhoe',
  'Autonoe',
  'Enceladus',
  'Iapetus',
  'Umbriel',
  'Algieba',
  'Despina',
  'Erinome',
  'Algenib',
  'Rasalgethi',
  'Laomedeia',
  'Achernar',
  'Alnilam',
  'Schedar',
  'Gacrux',
  'Pulcherrima',
  'Achird',
  'Zubenelgenubi',
  'Vindemiatrix',
  'Sadachbia',
  'Sadaltager',
  'Sulafat',
]);

export function resolveGeminiVoiceName(rawVoice?: string): string {
  if (!rawVoice) return 'Kore';
  const stripped = rawVoice.startsWith('gemini:') ? rawVoice.slice('gemini:'.length).trim() : rawVoice.trim();
  if (VALID_GEMINI_VOICES.has(stripped)) return stripped;
  // Graceful fallback when mapping from Edge-TTS / ElevenLabs voice IDs
  const lower = stripped.toLowerCase();
  if (lower.includes('eloise')) return 'Leda';
  if (lower.includes('vivienne') || lower.includes('rachel')) return 'Aoede';
  if (lower.includes('denise') || lower.includes('sarah') || lower.includes('charlotte')) return 'Kore';
  if (lower.includes('remy') || lower.includes('arnold') || lower.includes('adam')) return 'Charon';
  if (lower.includes('henri') || lower.includes('antoine') || lower.includes('antoni')) return 'Puck';
  return 'Kore';
}

function buildPcm16WavHeader(pcmByteLength: number, sampleRate = 24000, numChannels = 1): Buffer {
  const blockAlign = numChannels * 2;
  const byteRate = sampleRate * blockAlign;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmByteLength, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34); // BitsPerSample
  header.write('data', 36);
  header.writeUInt32LE(pcmByteLength, 40);
  return header;
}

function interpolateWords(text: string, durationMs: number): WordTimestamp[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lead = Math.min(120, Math.round(durationMs * 0.04));
  const tail = Math.min(140, Math.round(durationMs * 0.05));
  const span = Math.max(250, durationMs - lead - tail);
  const weights = words.map((w) => Math.max(w.replace(/[^\p{L}\p{N}]/gu, '').length, 2));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let cursor = lead;
  return words.map((word, idx) => {
    const seg = (span * weights[idx]) / totalWeight;
    const item = {
      word,
      startMs: Math.round(cursor),
      endMs: Math.round(cursor + seg),
    };
    cursor += seg;
    return item;
  });
}

interface GeminiTtsApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        inlineData?: {
          mimeType?: string;
          data?: string;
        };
      }>;
    };
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
  };
}

export class GeminiTtsProvider implements ITTSProvider {
  readonly name = 'google';

  async synthesizeSpeech(
    req: TTSRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<AudioAssetWithTimestamps>> {
    if (!ctx.apiKey) {
      throw new Error('Clé API Google Gemini manquante (configurez-la dans Paramètres -> Google Gemini).');
    }

    const startedAt = Date.now();
    const model = ctx.model || 'gemini-2.5-flash-preview-tts';
    const voiceName = resolveGeminiVoiceName(req.voice);
    const baseUrl = (ctx.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
    const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(ctx.apiKey)}`;

    const emotionDirective =
      req.emotion && req.emotion.trim() && req.emotion.trim().toLowerCase() !== 'expressive'
        ? ` (${req.emotion.trim()})`
        : '';
    const promptText = `Say in natural expressive French${emotionDirective}: "${req.text.trim()}"`;

    const apiRes = await withRetry(
      async () => {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName,
                  },
                },
              },
            },
          }),
          signal: AbortSignal.timeout(90_000),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw new HttpStatusError(
            res.status,
            `Gemini TTS HTTP ${res.status}: ${errText.slice(0, 300)}`,
            errText,
          );
        }
        return (await res.json()) as GeminiTtsApiResponse;
      },
      { maxAttempts: 2 },
    );

    const inline = apiRes.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
    if (!inline?.data) {
      throw new Error('Réponse Gemini TTS sans données audio (inlineData vide).');
    }

    const rawBytes = Buffer.from(inline.data, 'base64');
    const mime = (inline.mimeType || 'audio/L16;rate=24000').toLowerCase();

    const workDir = mkdtempSync(join(tmpdir(), 'virale-gemini-tts-'));
    try {
      const inputPath = join(workDir, 'raw_in.wav');
      const outputMp3 = join(workDir, 'voice.mp3');

      if (mime.includes('l16') || mime.includes('pcm')) {
        const rateMatch = mime.match(/rate=(\d+)/);
        const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
        const wavHeader = buildPcm16WavHeader(rawBytes.length, sampleRate, 1);
        writeFileSync(inputPath, Buffer.concat([wavHeader, rawBytes]));
      } else {
        writeFileSync(inputPath, rawBytes);
      }

      await execFileAsync(
        'ffmpeg',
        ['-y', '-loglevel', 'error', '-i', inputPath, '-ar', '48000', '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '192k', outputMp3],
        { timeout: 30_000 },
      );

      const durationMs = await probeMediaDurationMs(outputMp3);
      const mp3Buffer = readFileSync(outputMp3);
      const words = interpolateWords(req.text, durationMs);

      const inTok = apiRes.usageMetadata?.promptTokenCount || Math.ceil(promptText.length / 4);
      const outTok = apiRes.usageMetadata?.candidatesTokenCount || Math.ceil((durationMs / 1000) * 32);

      return {
        data: {
          buffer: mp3Buffer,
          mimeType: 'audio/mpeg',
          extension: 'mp3',
          durationMs,
          words,
        },
        usage: {
          provider: this.name,
          model: `${model}/${voiceName}`,
          inputTokens: inTok,
          outputTokens: outTok,
          audioCharacters: req.text.length,
          costUsd: estimateCostUsd({ model, inputTokens: inTok, outputTokens: outTok }),
          durationMs: Date.now() - startedAt,
        },
      };
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }
}
