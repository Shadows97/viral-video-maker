import { HeardWord, usdFromXaiTicks } from '@virale/shared';
import { HttpStatusError, withRetry } from '../../../utils/retry';
import { getXaiBaseUrl } from './xai-client';

/** Tarif REST publié : 0,10 $ par heure d'audio. */
const STT_USD_PER_HOUR = 0.1;

export interface XaiTranscript {
  text: string;
  words: HeardWord[];
  durationSec: number;
  costUsd: number;
}

export async function xaiTranscribe(params: {
  apiKey: string;
  baseUrl?: string;
  audio: Buffer;
  fileName?: string;
  mimeType?: string;
  language?: string;
  /** Noms propres inventés, pour aider la reconnaissance. */
  keyterms?: string[];
}): Promise<XaiTranscript> {
  const url = `${getXaiBaseUrl(params.baseUrl)}/stt`;
  return withRetry(
    async () => {
      const form = new FormData();
      form.append('language', params.language || 'fr');
      for (const term of params.keyterms || []) form.append('keyterm', term);
      // L'API exige que le fichier soit le dernier champ.
      form.append(
        'file',
        new Blob([new Uint8Array(params.audio)], { type: params.mimeType || 'audio/wav' }),
        params.fileName || 'clip.wav',
      );

      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${params.apiKey}` },
        body: form,
        signal: AbortSignal.timeout(90_000),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new HttpStatusError(res.status, `xAI STT HTTP ${res.status}: ${body.slice(0, 300)}`, body);
      }

      const json = (await res.json()) as {
        text?: string;
        duration?: number;
        words?: Array<{ text?: string; word?: string; start?: number; end?: number }>;
        usage?: { cost_in_usd_ticks?: number };
      };
      if (!Array.isArray(json.words)) throw new Error('xAI STT : réponse sans horodatage des mots.');
      const durationSec = json.duration || 0;
      return {
        text: json.text || '',
        words: json.words.map((w) => ({
          text: w.text || w.word || '',
          start: Number(w.start) || 0,
          end: Number(w.end) || 0,
        })),
        durationSec,
        costUsd:
          usdFromXaiTicks(json.usage?.cost_in_usd_ticks) ??
          Math.round((durationSec / 3600) * STT_USD_PER_HOUR * 100000) / 100000,
      };
    },
    { maxAttempts: 2 },
  );
}
