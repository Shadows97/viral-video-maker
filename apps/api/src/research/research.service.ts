import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  DEFAULT_RESEARCH_SYSTEM_PROMPT,
  estimateCostUsd,
  PipelineRoutingConfigSchema,
  ResearchResponseSchema,
  ResearchResult,
  ResearchSourceMode,
  ResearchSourceModeEnum,
} from '@virale/shared';
import { CredentialsService } from '../credentials/credentials.service';
import { SettingsService } from '../settings/settings.service';

export interface SearchTrendingInput {
  topic: string;
  languages?: string[];
  timeframe?: '24h' | '7d' | '30d';
  sourceMode?: ResearchSourceMode;
  count?: number;
}

@Injectable()
export class ResearchService {
  private readonly logger = new Logger(ResearchService.name);

  constructor(
    private readonly credentials: CredentialsService,
    private readonly settings: SettingsService,
  ) {}

  async searchTrending(input: SearchTrendingInput): Promise<{
    provider: string;
    model: string;
    sourceMode: ResearchSourceMode;
    durationMs: number;
    estimatedCostUsd: number;
    results: ResearchResult[];
  }> {
    const topic = input.topic?.trim();
    if (!topic) {
      throw new BadRequestException('Veuillez indiquer une niche ou un thème de recherche.');
    }

    const appSettings = await this.settings.getSettings();
    const routing = PipelineRoutingConfigSchema.parse(appSettings.defaultRoutingConfig);
    const provider = routing.research.provider || 'xai';
    const model = routing.research.model || 'grok-4.20-0309-non-reasoning';
    const languages = input.languages?.length ? input.languages : ['en', 'es', 'pt'];
    const timeframe = input.timeframe || '7d';
    const sourceMode: ResearchSourceMode = ResearchSourceModeEnum.safeParse(input.sourceMode).success
      ? (input.sourceMode as ResearchSourceMode)
      : 'tiktok';
    const count = Math.min(Math.max(input.count || 7, 3), 10);

    if (provider !== 'xai') {
      throw new BadRequestException(
        `Le provider de recherche "${provider}" n'est pas encore implémenté en V1. Sélectionnez "xai" dans Paramètres.`,
      );
    }

    const apiKey = await this.credentials.getDecryptedKey('xai');
    const baseUrl = (process.env.XAI_BASE_URL || 'https://api.x.ai/v1').replace(/\/$/, '');
    const systemPrompt = appSettings.researchSystemPrompt || DEFAULT_RESEARCH_SYSTEM_PROMPT;
    const timeframeLabel =
      timeframe === '24h' ? 'dernières 24 heures' : timeframe === '7d' ? '7 derniers jours' : '30 derniers jours';

    const sourceInstructions = this.buildSourceInstructions(sourceMode);
    const tools = this.buildSearchTools(sourceMode);

    const userPrompt = `Thématique / Niche : "${topic}"
Langues sources à explorer en priorité : ${languages.join(', ')}
Fenêtre temporelle : ${timeframeLabel}
Mode de veille : ${sourceMode}
Nombre d'idées virales attendues : ${count}

${sourceInstructions}

Traduis et adapte ensuite chaque synthèse en français pour une vidéo verticale faceless de 65 secondes.

Retourne UNIQUEMENT un JSON strict au format :
{
  "results": [
    {
      "title": "Titre accrocheur en français",
      "platform": "TikTok",
      "viral_angle_fr": "Pourquoi cela déclenche curiosité, partages ou débat sur TikTok/Reels",
      "viral_signal": "Signal de viralité observé (ex: Tendance TikTok #storytime, forte traction virale sur X/Shorts)",
      "summary_fr": "Résumé factuel détaillé (4 à 6 phrases riches en faits concrets utilisables pour un script de 65s)",
      "original_language": "en",
      "source_name": "Compte TikTok / créateur / média / compte X",
      "source_url": "https://...",
      "hashtags": ["#tiktokviral", "#storytime", "#faitdivers"],
      "hook_idea_fr": "Proposition de phrase d'accroche choc 0-3s en français",
      "retention_score": 9
    }
  ]
}`;

    this.logger.log(`Starting viral research (model=${model}, mode=${sourceMode}, topic="${topic}")`);
    const startedAt = Date.now();
    const rawText = await this.callXaiResponsesWithFallback(
      baseUrl,
      apiKey,
      model,
      systemPrompt,
      userPrompt,
      tools,
    );
    const durationMs = Date.now() - startedAt;
    this.logger.log(`Viral research completed in ${(durationMs / 1000).toFixed(1)}s`);

    const jsonPayload = this.extractJsonObject(rawText.text);
    const parsed = ResearchResponseSchema.safeParse(jsonPayload);
    if (!parsed.success) {
      this.logger.warn(`Research schema mismatch: ${JSON.stringify(parsed.error.flatten())}`);
      throw new BadRequestException(
        'La réponse IA de recherche ne correspond pas au format JSON attendu. Réessayez ou ajustez le modèle dans Paramètres.',
      );
    }

    const results = parsed.data.results.map((item, idx) => ({
      ...item,
      id: `res-${Date.now()}-${idx + 1}`,
    }));

    return {
      provider,
      model,
      sourceMode,
      durationMs,
      estimatedCostUsd: estimateCostUsd({
        model,
        inputTokens: rawText.inputTokens,
        outputTokens: rawText.outputTokens,
      }),
      results,
    };
  }

  private buildSearchTools(mode: ResearchSourceMode): Array<{ type: 'web_search' | 'x_search' }> {
    if (mode === 'x_only') return [{ type: 'x_search' }];
    if (mode === 'web_only') return [{ type: 'web_search' }];
    return [{ type: 'web_search' }, { type: 'x_search' }];
  }

  private buildSourceInstructions(mode: ResearchSourceMode): string {
    switch (mode) {
      case 'tiktok':
        return `CONSIGNE CIBLAGE TIKTOK PRIORITAIRE :
- Cherche en priorité des vidéos, tendances, hashtags et histoires qui buzzent actuellement sur TikTok (via tiktok.com, TikTok Creative Center, classements de tendances TikTok, et les vidéos virales TikTok/Reels/Shorts massivement relayées sur X et Reddit).
- Effectue des requêtes orientées "viral TikTok", "site:tiktok.com", "trending on TikTok" dans les langues demandées.
- Mets "TikTok" (ou "YouTube Shorts" / "Reels" selon l'origine exacte) dans le champ "platform" et renseigne les vrais hashtags viraux associés dans "hashtags".`;
      case 'x_only':
        return `CONSIGNE CIBLAGE X (TWITTER) :
- Utilise x_search pour repérer des threads viraux, vidéos à fort engagement et histoires qui créent un débat massif sur X dans les langues demandées.`;
      case 'web_only':
        return `CONSIGNE CIBLAGE WEB & MÉDIAS :
- Utilise web_search pour dénicher des faits réels étonnants, découvertes, articles viraux Reddit/presse internationale faciles à transformer en vidéo storytelling 9:16.`;
      default:
        return `CONSIGNE VEILLE MULTI-SOURCES (TIKTOK + WEB + X) :
- Combine web_search et x_search pour croiser les tendances TikTok/Shorts, les discussions virales sur X et les sujets médias internationaux à très fort potentiel de rétention.`;
    }
  }

  private async callXaiResponsesWithFallback(
    baseUrl: string,
    apiKey: string,
    model: string,
    systemPrompt: string,
    userPrompt: string,
    tools: Array<{ type: 'web_search' | 'x_search' }>,
  ): Promise<{ text: string; inputTokens?: number; outputTokens?: number }> {
    const responsesRes = await fetch(`${baseUrl}/responses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        input: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        tools,
      }),
      signal: AbortSignal.timeout(90_000),
    });

    if (responsesRes.ok) {
      const data = (await responsesRes.json()) as {
        output_text?: string;
        output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const text =
        data.output_text ||
        (data.output || [])
          .flatMap((o) => o.content || [])
          .map((c) => c.text || '')
          .join('\n');
      if (text.trim()) {
        return {
          text,
          inputTokens: data.usage?.input_tokens,
          outputTokens: data.usage?.output_tokens,
        };
      }
    }

    const fallbackRes = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.7,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!fallbackRes.ok) {
      const errText = await fallbackRes.text().catch(() => '');
      throw new BadRequestException(`Erreur xAI Recherche HTTP ${fallbackRes.status}: ${errText.slice(0, 300)}`);
    }

    const chat = (await fallbackRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    return {
      text: chat.choices?.[0]?.message?.content || '',
      inputTokens: chat.usage?.prompt_tokens,
      outputTokens: chat.usage?.completion_tokens,
    };
  }

  private extractJsonObject(raw: string): unknown {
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
      throw new BadRequestException('Impossible de parser le JSON retourné par Grok.');
    }
  }
}
