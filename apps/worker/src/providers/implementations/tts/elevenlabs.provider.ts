import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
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

export function resolveElevenLabsVoiceId(rawVoice?: string): string {
  if (!rawVoice) return 'pNInz6obpgDQGcFmaJgB'; // Adam
  if (rawVoice.startsWith('elevenlabs:')) {
    return rawVoice.slice('elevenlabs:'.length).trim() || 'pNInz6obpgDQGcFmaJgB';
  }
  if (/^[a-zA-Z0-9]{18,26}$/.test(rawVoice.trim())) {
    return rawVoice.trim();
  }
  const lower = rawVoice.toLowerCase();
  if (lower.includes('eloise') || lower.includes('leda')) return 'EXAVITQu4vr4xnSDxMaL'; // Sarah
  if (lower.includes('vivienne') || lower.includes('aoede')) return '21m00Tcm4TlvDq8ikWAM'; // Rachel
  if (lower.includes('denise') || lower.includes('kore')) return 'XB0fDUnXU5powFXDhCwa'; // Charlotte
  if (lower.includes('remy') || lower.includes('charon')) return 'VR6AewLTigWG4xSOukaG'; // Arnold
  return 'pNInz6obpgDQGcFmaJgB'; // Adam
}

function interpolateWords(text: string, durationMs: number): WordTimestamp[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const weights = words.map((w) => Math.max(w.replace(/[^\p{L}\p{N}]/gu, '').length, 2));
  const total = weights.reduce((a, b) => a + b, 0);
  let cursor = 0;
  return words.map((word, idx) => {
    const seg = (durationMs * weights[idx]) / total;
    const item = { word, startMs: Math.round(cursor), endMs: Math.round(cursor + seg) };
    cursor += seg;
    return item;
  });
}

export class ElevenLabsProvider implements ITTSProvider {
  readonly name = 'elevenlabs';

  async synthesizeSpeech(
    req: TTSRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<AudioAssetWithTimestamps>> {
    if (!ctx.apiKey) {
      throw new Error('Clé API ElevenLabs manquante.');
    }
    const startedAt = Date.now();
    const model = ctx.model || 'eleven_multilingual_v2';
    const voiceId = resolveElevenLabsVoiceId(req.voice);
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`;

    const mp3Buffer = await withRetry(
      async () => {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': ctx.apiKey!,
          },
          body: JSON.stringify({
            text: req.text.trim(),
            model_id: model,
            voice_settings: {
              stability: 0.45,
              similarity_boost: 0.8,
              style: 0.35,
              use_speaker_boost: true,
            },
          }),
          signal: AbortSignal.timeout(60_000),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw new HttpStatusError(res.status, `ElevenLabs TTS HTTP ${res.status}: ${errText.slice(0, 300)}`, errText);
        }
        return Buffer.from(await res.arrayBuffer());
      },
      { maxAttempts: 2 },
    );

    const workDir = mkdtempSync(join(tmpdir(), 'virale-11labs-'));
    try {
      const p = join(workDir, 'voice.mp3');
      writeFileSync(p, mp3Buffer);
      const durationMs = await probeMediaDurationMs(p);
      return {
        data: {
          buffer: mp3Buffer,
          mimeType: 'audio/mpeg',
          extension: 'mp3',
          durationMs,
          words: interpolateWords(req.text, durationMs),
        },
        usage: {
          provider: this.name,
          model: `${model}/${voiceId}`,
          audioCharacters: req.text.length,
          costUsd: estimateCostUsd({ model, inputTokens: req.text.length }),
          durationMs: Date.now() - startedAt,
        },
      };
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  /**
   * Speech-to-Speech (STS) voice timbre conversion:
   * Preserves 100% of the exact lip-sync timing, pauses, sobs, and laughs of a Grok video's native audio,
   * while replacing the vocal timbre with the character's fixed ElevenLabs voice!
   */
  async convertSpeechToSpeech(params: {
    inputAudioBuffer: Buffer;
    inputMimeType?: string;
    voiceId: string;
    apiKey: string;
    model?: string;
  }): Promise<{ buffer: Buffer; costUsd: number; durationMs: number; modelUsed: string }> {
    const startedAt = Date.now();
    const resolvedVoice = resolveElevenLabsVoiceId(params.voiceId);
    const model = params.model || 'eleven_multilingual_sts_v2';
    const url = `https://api.elevenlabs.io/v1/speech-to-speech/${encodeURIComponent(resolvedVoice)}?output_format=mp3_44100_128`;

    const buffer = await withRetry(
      async () => {
        const form = new FormData();
        const blob = new Blob([new Uint8Array(params.inputAudioBuffer)], {
          type: params.inputMimeType || 'audio/wav',
        });
        form.append('audio', blob, 'scene_speech.wav');
        form.append('model_id', model);
        form.append('remove_background_noise', 'true');
        form.append(
          'voice_settings',
          JSON.stringify({
            stability: 0.5,
            similarity_boost: 0.85,
            style: 0.2,
            use_speaker_boost: true,
          }),
        );

        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'xi-api-key': params.apiKey,
          },
          body: form,
          signal: AbortSignal.timeout(90_000),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw new HttpStatusError(res.status, `ElevenLabs STS HTTP ${res.status}: ${errText.slice(0, 300)}`, errText);
        }
        return Buffer.from(await res.arrayBuffer());
      },
      { maxAttempts: 2 },
    );

    return {
      buffer,
      costUsd: 0.015,
      durationMs: Date.now() - startedAt,
      modelUsed: `${model}/${resolvedVoice}`,
    };
  }
}
