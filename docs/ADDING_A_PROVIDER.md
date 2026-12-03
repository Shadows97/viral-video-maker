# Guide Technique — Ajouter un Nouveau Provider IA (Architecture Multi-Provider V2)

L'architecture de **ViraleVideoApp** applique un pattern **Strategy / Adapter** strict découplant totalement l'orchestrateur de pipeline (`apps/worker/src/processors.ts`) des API IA externes.

Toutes les capacités reposent sur **6 interfaces abstraites** définies dans `packages/shared/src/providers/interfaces.ts` :

| Capacité | Interface | Implémentation V1 |
| :--- | :--- | :--- |
| Recherche | `IResearchProvider` | `xai` (Grok Live Search) |
| Scénario / Personnages / Miniatures | `IScriptProvider` | `XaiScriptProvider` |
| Images 9:16 | `IImageProvider` | `XaiImageProvider` |
| Animation Vidéo | `IVideoProvider` | `XaiVideoProvider` + `FfmpegKenBurnsVideoProvider` |
| Voix Off | `ITTSProvider` | `EdgeTtsProvider` |
| Montage Final & Overlay Miniature | `IRenderProvider` | `FfmpegRenderProvider` |

---

## Exemple complet : Ajouter Anthropic Claude pour la Scénarisation (`IScriptProvider`)

Ajouter un nouveau fournisseur ne nécessite **aucune modification de la logique métier** du pipeline. Il suffit de suivre 3 étapes :

### Étape 1 — Créer l'adaptateur implémentant `IScriptProvider`

Créez le fichier `apps/worker/src/providers/implementations/anthropic/anthropic-script.provider.ts` :

```ts
import {
  CharacterProposal,
  CharacterProposalRequest,
  CharacterProposalsResponseSchema,
  countFrenchWords,
  IScriptProvider,
  ProviderExecutionContext,
  ProviderResult,
  ScriptRequest,
  StructuredStoryboard,
  StructuredStoryboardSchema,
  ThumbnailConcept,
  ThumbnailConceptsResponseSchema,
  ThumbnailProposalRequest,
} from '@virale/shared';

export class AnthropicScriptProvider implements IScriptProvider {
  readonly name = 'anthropic';

  async generateScript(
    req: ScriptRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<StructuredStoryboard>> {
    if (!ctx.apiKey) throw new Error('Clé API Anthropic manquante.');
    const model = ctx.model || 'claude-sonnet-4-5';
    const startedAt = Date.now();

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ctx.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: req.systemPrompt,
        messages: [{ role: 'user', content: req.sourceContent }],
      }),
    });

    const data = await response.json();
    const rawJson = JSON.parse(data.content[0].text);
    const parsed = StructuredStoryboardSchema.parse(rawJson);
    const fullText = parsed.scenes.map((s) => s.narration_fr).join(' ');

    return {
      data: { ...parsed, full_voiceover_fr: fullText, word_count: countFrenchWords(fullText) },
      usage: {
        provider: this.name,
        model,
        inputTokens: data.usage?.input_tokens,
        outputTokens: data.usage?.output_tokens,
        costUsd: 0.02, // ou utilisez estimateCostUsd() après ajout dans packages/shared/src/constants/pricing.ts
        durationMs: Date.now() - startedAt,
      },
    };
  }

  async proposeCharacters(
    req: CharacterProposalRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<CharacterProposal[]>> {
    // Même appel /v1/messages validé avec CharacterProposalsResponseSchema.parse(...)
    throw new Error('À implémenter');
  }

  async proposeThumbnails(
    req: ThumbnailProposalRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<ThumbnailConcept[]>> {
    // Même appel /v1/messages validé avec ThumbnailConceptsResponseSchema.parse(...)
    throw new Error('À implémenter');
  }
}
```

### Étape 2 — Enregistrer la classe dans `ProviderRegistry`

Dans `apps/worker/src/providers/register-providers.ts` :

```ts
import { AnthropicScriptProvider } from './implementations/anthropic/anthropic-script.provider';

export function createDefaultRegistry(): ProviderRegistry {
  const registry = new ProviderRegistry();

  registry
    .registerScript(new XaiScriptProvider())
    .registerScript(new AnthropicScriptProvider()) // <-- 1 seule ligne !
    .registerImage(new XaiImageProvider())
    // ...
```

### Étape 3 — Activer le choix dans le catalogue & saisir la clé API

1. Dans `packages/shared/src/providers/interfaces.ts`, passez `implementedV1: true` sur l'entrée `anthropic` de `PROVIDER_CATALOG` (et ajoutez la tarification dans `packages/shared/src/constants/pricing.ts`).
2. Dans `apps/web/src/app/settings/page.tsx`, ajoutez `<option value="anthropic">Anthropic Claude</option>` au sélecteur de l'étape Scénario.
3. Dans l'interface **Paramètres & Routage IA**, saisissez votre clé API Anthropic (automatiquement chiffrée en AES-256-GCM et testable via `/api/credentials/anthropic/test`) et sélectionnez **Anthropic Claude** pour l'étape Scénario.

Vous pouvez désormais mixer librement les modèles (ex. **Recherche Grok + Scénario Claude + Images GPT/Flux + Vidéo Kling/Grok + Voix ElevenLabs**) sans toucher à l'orchestrateur !
