import { HttpStatusError, withRetry } from '../../../utils/retry';

export function getXaiBaseUrl(override?: string): string {
  return (override || process.env.XAI_BASE_URL || 'https://api.x.ai/v1').replace(/\/$/, '');
}

export async function xaiFetchJson<T>(
  url: string,
  apiKey: string,
  init: { method?: string; body?: unknown; timeoutMs?: number; maxAttempts?: number } = {},
): Promise<T> {
  const startedAt = Date.now();
  const method = init.method || 'POST';
  const maxAttempts = init.maxAttempts ?? 3;
  return withRetry(
    async () => {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(init.timeoutMs ?? 90_000),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new HttpStatusError(res.status, `xAI HTTP ${res.status} (${url}): ${text.slice(0, 350)}`, text);
      }

      const json = (await res.json()) as T;
      console.log(`[xAI] ${method} ${url} OK in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`);
      return json;
    },
    {
      maxAttempts,
      onRetry: (attempt, max, err, delayMs) => {
        console.warn(
          `[xAI Retry] ${method} ${url} attempt ${attempt}/${max} failed (${err instanceof Error ? err.message : err}). Waiting ${delayMs}ms...`,
        );
      },
    },
  );
}

export async function xaiChatJson(params: {
  apiKey: string;
  baseUrl?: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}): Promise<{ json: unknown; inputTokens?: number; outputTokens?: number }> {
  const baseUrl = getXaiBaseUrl(params.baseUrl);
  console.log(`[xAI Chat] Calling model=${params.model}...`);
  const data = await xaiFetchJson<{
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  }>(`${baseUrl}/chat/completions`, params.apiKey, {
    method: 'POST',
    body: {
      model: params.model,
      temperature: params.temperature ?? 0.65,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt },
      ],
    },
    // Un modèle qui raisonne met plusieurs minutes sur un scénario complet.
    timeoutMs: /reasoning/i.test(params.model) ? 420_000 : 180_000,
    maxAttempts: 2,
  });

  const content = data.choices?.[0]?.message?.content || '';
  return {
    json: extractJson(content),
    inputTokens: data.usage?.prompt_tokens,
    outputTokens: data.usage?.completion_tokens,
  };
}

export async function xaiVisionJson(params: {
  apiKey: string;
  baseUrl?: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  images: Array<{ buffer: Buffer; mimeType?: string }>;
  temperature?: number;
}): Promise<{ json: unknown; inputTokens?: number; outputTokens?: number }> {
  const baseUrl = getXaiBaseUrl(params.baseUrl);
  const userContent: Array<Record<string, unknown>> = params.images.map((img) => ({
    type: 'image_url',
    image_url: {
      url: `data:${img.mimeType || 'image/jpeg'};base64,${img.buffer.toString('base64')}`,
    },
  }));
  userContent.push({ type: 'text', text: params.userPrompt });

  const data = await xaiFetchJson<{
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  }>(`${baseUrl}/chat/completions`, params.apiKey, {
    method: 'POST',
    body: {
      model: params.model,
      temperature: params.temperature ?? 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: userContent },
      ],
    },
    timeoutMs: 90_000,
    maxAttempts: 2,
  });

  const content = data.choices?.[0]?.message?.content || '';
  return {
    json: extractJson(content),
    inputTokens: data.usage?.prompt_tokens,
    outputTokens: data.usage?.completion_tokens,
  };
}

export function extractJson(raw: string): unknown {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1));
    }
    throw new Error(`Réponse IA non JSON: ${cleaned.slice(0, 200)}`);
  }
}

export async function downloadBinary(url: string, timeoutMs = 120_000): Promise<{ buffer: Buffer; contentType: string }> {
  return withRetry(async () => {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) {
      throw new HttpStatusError(res.status, `Téléchargement média échoué HTTP ${res.status}`);
    }
    const arr = await res.arrayBuffer();
    return {
      buffer: Buffer.from(arr),
      contentType: res.headers.get('content-type') || 'application/octet-stream',
    };
  });
}
