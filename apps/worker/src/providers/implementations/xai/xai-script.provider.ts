import {
  CharacterProposal,
  CharacterProposalRequest,
  CharacterProposalsResponseSchema,
  CharacterSheetPromptRequest,
  countFrenchWords,
  DEFAULT_CHARACTER_SYSTEM_PROMPT,
  DEFAULT_DIALOGUE_SCRIPT_SYSTEM_PROMPT,
  DEFAULT_MULTI_CHARACTER_SYSTEM_PROMPT,
  DEFAULT_SCRIPT_SYSTEM_PROMPT,
  DEFAULT_THUMBNAIL_SYSTEM_PROMPT,
  estimateCostUsd,
  getCharacterStylePreset,
  IScriptProvider,
  ProviderExecutionContext,
  ProviderResult,
  ScriptRequest,
  stripFrenchAccents,
  StructuredStoryboard,
  StructuredStoryboardSchema,
  ThumbnailConcept,
  ThumbnailConceptsResponseSchema,
  ThumbnailProposalRequest,
} from '@virale/shared';
import { z } from 'zod';
import { xaiChatJson } from './xai-client';

export class XaiScriptProvider implements IScriptProvider {
  readonly name = 'xai';

  async generateScript(
    req: ScriptRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<StructuredStoryboard>> {
    if (!ctx.apiKey) throw new Error('Clé API xAI manquante.');
    const model = ctx.model || 'grok-4.20-0309-non-reasoning';
    const isShort = req.projectFormat === 'ANIMATED_SHORT';
    const systemPrompt =
      req.systemPrompt ||
      (isShort ? DEFAULT_DIALOGUE_SCRIPT_SYSTEM_PROMPT : DEFAULT_SCRIPT_SYSTEM_PROMPT);

    const userPrompt = isShort
      ? this.buildAnimatedShortPrompt(req)
      : this.buildFacelessPrompt(req);

    const startedAt = Date.now();
    let totalIn = 0;
    let totalOut = 0;
    let parsed: StructuredStoryboard | null = null;
    let lastErr = '';

    for (let attempt = 1; attempt <= 2; attempt++) {
      const promptToSend =
        attempt === 1
          ? userPrompt
          : `${userPrompt}\n\nATTENTION CORRECTION : ta réponse précédente a échoué la validation (${lastErr}). Respecte STRICTEMENT le schéma JSON demandé.`;

      const res = await xaiChatJson({
        apiKey: ctx.apiKey,
        baseUrl: ctx.baseUrl,
        model,
        systemPrompt,
        userPrompt: promptToSend,
      });
      totalIn += res.inputTokens || 0;
      totalOut += res.outputTokens || 0;

      const check = StructuredStoryboardSchema.safeParse(res.json);
      if (check.success) {
        const normalizedScenes = check.data.scenes.map((s, idx) => {
          const derivedNarration =
            s.dialogues && s.dialogues.length > 0
              ? s.dialogues.map((d) => d.line_fr.trim()).filter(Boolean).join(' ')
              : s.narration_fr.trim();
          return {
            ...s,
            index: idx + 1,
            narration_fr: derivedNarration || s.narration_fr,
          };
        });
        const computedFull = normalizedScenes.map((s) => s.narration_fr).join(' ');
        const realWords = countFrenchWords(computedFull);
        parsed = {
          ...check.data,
          full_voiceover_fr: computedFull,
          word_count: realWords,
          scenes: normalizedScenes,
        };
        break;
      }
      lastErr = JSON.stringify(check.error.flatten());
    }

    if (!parsed) {
      throw new Error(`Échec validation storyboard Grok: ${lastErr}`);
    }

    return {
      data: parsed,
      usage: {
        provider: this.name,
        model,
        inputTokens: totalIn,
        outputTokens: totalOut,
        costUsd: estimateCostUsd({ model, inputTokens: totalIn, outputTokens: totalOut }),
        durationMs: Date.now() - startedAt,
      },
    };
  }

  private buildFacelessPrompt(req: ScriptRequest): string {
    const targetMin = req.targetWordCountMin ?? 158;
    const targetMax = req.targetWordCountMax ?? 175;
    return `Titre / Sujet : ${req.title || 'Sans titre'}
Style visuel souhaité : ${req.visualStyleHint || 'Cinématographique immersif haute qualité, contraste fort'}
Longueur stricte : entre ${targetMin} et ${targetMax} mots en français (pour ~${req.targetDurationSec ?? 65} secondes).

Matière source / histoire à adapter en français viral :
"""
${req.sourceContent}
"""

Retourne STRICTEMENT un objet JSON au format exact :
{
  "title_fr": "...",
  "full_voiceover_fr": "...",
  "word_count": 165,
  "visual_bible_en": {
    "art_style": "...",
    "color_palette": "...",
    "lighting": "...",
    "character_sheet": "...",
    "environment_rules": "..."
  },
  "scenes": [
    {
      "index": 1,
      "beat": "HOOK",
      "narration_fr": "...",
      "estimated_duration": 3.5,
      "image_prompt_en": "...",
      "motion_prompt_en": "..."
    }
  ]
}`;
  }

  private buildAnimatedShortPrompt(req: ScriptRequest): string {
    return `Titre / Concept de départ : ${req.title || 'Court-métrage 3D viral'}
Style visuel 3D souhaité : ${req.visualStyleHint || 'Animation 3D style Pixar/Disney chaleureuse, expressions faciales exagérées, éclairage cinématique doré, cadrage vertical 9:16'}
Durée cible : ~60 à 65 secondes (10 à 13 scènes de 4.5 à 6 secondes).

Inspiration / histoire source (à réinventer en mini-épisode original dialogué et drôle/captivant) :
"""
${req.sourceContent}
"""

Retourne STRICTEMENT un objet JSON au format exact :
{
  "title_fr": "...",
  "full_voiceover_fr": "...",
  "word_count": 140,
  "signature_prop_en": "Distinctive recurring object in English (e.g. small pink pastry box tied with ribbon)",
  "ending_cta_fr": "ABONNE-TOI POUR LA SUITE",
  "visual_bible_en": {
    "art_style": "Pixar/Disney 3D stylized animation, crisp fur/cloth textures, expressive faces",
    "color_palette": "...",
    "lighting": "...",
    "character_sheet": "Summary of main cast and signature outfits",
    "environment_rules": "..."
  },
  "cast_plan": [
    {
      "name": "Léa",
      "role": "Protagoniste",
      "archetype": "Livreuse intrépide et expressive",
      "visual_description_en": "...",
      "portrait_prompt_en": "Pixar 3D vertical 9:16 character reference portrait of ...",
      "consistency_tokens_en": "...",
      "voice_id": "fr-FR-EloiseNeural",
      "is_primary": true
    }
  ],
  "scenes": [
    {
      "index": 1,
      "beat": "HOOK",
      "narration_fr": "Ne lâche pas ! Madame, sauvez le gâteau d'abord.",
      "estimated_duration": 5.0,
      "characters_in_scene": ["Léa", "Brocoli"],
      "dialogues": [
        { "speaker": "Léa", "line_fr": "Ne lâche pas !", "emotion": "panicked" },
        { "speaker": "Brocoli", "line_fr": "Madame, sauvez le gâteau d'abord.", "emotion": "deadpan calm" }
      ],
      "sfx_en": "Creaking rope, distant bustling lobby ambience",
      "continue_from_previous": false,
      "image_prompt_en": "Pixar 3D vertical 9:16 cinematic frame of ...",
      "motion_prompt_en": "Dynamic camera sway, panicked expressive face, clinging tightly to rope"
    }
  ]
}`;
  }

  async proposeCharacters(
    req: CharacterProposalRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<CharacterProposal[]>> {
    if (!ctx.apiKey) throw new Error('Clé API xAI manquante.');
    const model = ctx.model || 'grok-4.20-0309-non-reasoning';
    const isShort = req.projectFormat === 'ANIMATED_SHORT';
    const stylePreset = getCharacterStylePreset(req.characterStyleId);
    const activeArtDirection =
      req.characterStyleId === 'CUSTOM_STYLE' && req.customStylePrompt?.trim()
        ? req.customStylePrompt.trim()
        : stylePreset.artDirectionEn;

    const systemPrompt =
      req.systemPrompt ||
      (isShort ? DEFAULT_MULTI_CHARACTER_SYSTEM_PROMPT : DEFAULT_CHARACTER_SYSTEM_PROMPT);
    const count = req.count ?? (isShort ? 4 : 3);

    const styleDirectiveBlock = `MANDATORY CHARACTER ART STYLE (${stylePreset.name}):
${activeArtDirection}
Rules:
- ${stylePreset.rules.join('\n- ')}
- Every character's portrait_prompt_en and consistency_tokens_en MUST strictly follow this exact art direction (skin texture, costumes, lighting, universe). Use plain ASCII names without accents in English prompts.`;

    const userPrompt = isShort
      ? `${styleDirectiveBlock}

Titre de l'épisode : ${req.title}
Objet fil rouge : ${req.signaturePropEn || 'Aucun'}
Personnages mentionnés dans les scènes : ${req.expectedCharacterNames?.join(', ') || 'À déduire du script (2 à 4 personnages)'}
Direction artistique (Visual Bible) :
${JSON.stringify(req.visualBible, null, 2)}

Script dialogué :
"""
${req.fullScript}
"""

Génère le CASTING COMPLET (${req.expectedCharacterNames?.length ? req.expectedCharacterNames.length : `3 à ${count}`} personnages distincts : 1 protagoniste is_primary=true + les personnages secondaires) TOUS dans le style visuel imposé ci-dessus.
Format JSON strict :
{
  "proposals": [
    {
      "name": "Nom exact utilisé dans le scénario",
      "role": "Protagoniste / Personnage secondaire",
      "archetype": "Archétype visuel court",
      "visual_description_en": "Description détaillée en anglais dans le style imposé",
      "portrait_prompt_en": "Vertical 9:16 individual character portrait matching the mandatory style above, full or three-quarter body, expressive face, clean matching studio/world lighting, no text...",
      "consistency_tokens_en": "Compact immutable character visual tokens in English",
      "voice_id": "fr-FR-EloiseNeural",
      "is_primary": true
    }
  ]
}`
      : `${styleDirectiveBlock}

Titre de la vidéo : ${req.title}
Direction artistique (Visual Bible) :
${JSON.stringify(req.visualBible, null, 2)}

Script complet :
"""
${req.fullScript}
"""

Propose EXACTEMENT ${count} options distinctes de personnage principal dans le style visuel imposé ci-dessus.
Format JSON strict :
{
  "proposals": [
    {
      "name": "Prénom / surnom",
      "role": "Rôle dans l'histoire (ex: Explorateur, Enquêteur, Protagoniste)",
      "archetype": "Archétype visuel court",
      "visual_description_en": "Description détaillée en anglais",
      "portrait_prompt_en": "Vertical 9:16 character portrait matching the mandatory style above, no text, ...",
      "consistency_tokens_en": "Compact immutable character visual tokens in English",
      "voice_id": "fr-FR-HenriNeural",
      "is_primary": true
    }
  ]
}`;

    const startedAt = Date.now();
    const res = await xaiChatJson({
      apiKey: ctx.apiKey,
      baseUrl: ctx.baseUrl,
      model,
      systemPrompt,
      userPrompt,
    });

    const parsed = CharacterProposalsResponseSchema.parse(res.json);
    return {
      data: parsed.proposals,
      usage: {
        provider: this.name,
        model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        costUsd: estimateCostUsd({
          model,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
        }),
        durationMs: Date.now() - startedAt,
      },
    };
  }

  async draftCharacterSheetPrompt(
    req: CharacterSheetPromptRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<{ prompt: string; characterNames: string[] }>> {
    if (!ctx.apiKey) throw new Error('Clé API xAI manquante.');
    const model = ctx.model || 'grok-4.20-0309-non-reasoning';
    const stylePreset = getCharacterStylePreset(req.characterStyleId);
    const activeArtDirection =
      req.characterStyleId === 'CUSTOM_STYLE' && req.customStylePrompt?.trim()
        ? req.customStylePrompt.trim()
        : stylePreset.artDirectionEn;

    const backdropRule = req.scenicBackdrop
      ? 'Place all 3 to 5 characters standing side-by-side full-body in an epic wide cinematic lineup set directly inside their rich thematic world background (like a movie ensemble cast poster), vertical 9:16, no text.'
      : `Place all 3 to 5 characters in full-body front view with equal/clear proportions on a ${stylePreset.sheetBackgroundEn}, organized cleanly in 1 or 2 rows, no text, so every character is effortlessly reusable as a reference.`;

    const systemPrompt = `You are a Master Character Sheet Prompt Engineer for vertical 9:16 animated & cinematic videos.
Generate ONE single clean English image-generation prompt for a vertical 9:16 character reference sheet of 3 to 5 characters from the story, strictly embodying this chosen visual style:

CHOSEN VISUAL STYLE (${stylePreset.name}):
${activeArtDirection}

MANDATORY RULES:
- ${backdropRule}
- ${stylePreset.rules.join('\n- ')}
- Number each character cleanly: (1) Name: ..., (2) Name: ..., (3) Name: ... (3 to 5 characters max).
- Use ONLY plain ASCII letters in character names (no French accents: Cedric, Maitre Glacon, Lea, etc.).
- Reserve one warm accent colour for the key troublemaker/protagonist when appropriate.
- End with: "Same characters must be reusable across all scenes, clear distinct silhouettes, sharp expressive faces, no text, no watermark."
Return STRICTLY valid JSON: { "prompt": "...", "character_names": ["Name1", "Name2", ...] }.`;

    const userPrompt = `Story Title: ${req.title}
Expected characters from scenes: ${req.expectedCharacterNames?.join(', ') || 'Infer 3 to 5 key characters from the script'}
Recurring signature prop: ${req.signaturePropEn || 'None'}
Visual Bible:
${JSON.stringify(req.visualBible, null, 2)}

Script:
"""
${req.fullScript}
"""

Write the complete character reference sheet prompt in English now, strictly in the "${stylePreset.name}" style.`;

    const startedAt = Date.now();
    const res = await xaiChatJson({
      apiKey: ctx.apiKey,
      baseUrl: ctx.baseUrl,
      model,
      systemPrompt,
      userPrompt,
    });

    const schema = z.object({
      prompt: z.string().min(20),
      character_names: z.array(z.string()).optional().default([]),
    });
    const parsed = schema.parse(res.json);

    return {
      data: {
        prompt: stripFrenchAccents(parsed.prompt),
        characterNames: parsed.character_names.map((n) => stripFrenchAccents(n)),
      },
      usage: {
        provider: this.name,
        model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        costUsd: estimateCostUsd({
          model,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
        }),
        durationMs: Date.now() - startedAt,
      },
    };
  }

  async proposeThumbnails(
    req: ThumbnailProposalRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<ThumbnailConcept[]>> {
    if (!ctx.apiKey) throw new Error('Clé API xAI manquante.');
    const model = ctx.model || 'grok-4.20-0309-non-reasoning';
    const systemPrompt = req.systemPrompt || DEFAULT_THUMBNAIL_SYSTEM_PROMPT;
    const count = req.count ?? 3;

    const userPrompt = `Titre : ${req.title}
Personnage(s) validé(s) : ${req.selectedCharacterDescription || 'Aucun personnage imposé'}
Direction artistique : ${JSON.stringify(req.visualBible, null, 2)}

Script :
"""
${req.fullScript}
"""

Propose EXACTEMENT ${count} concepts de miniatures virales 9:16 ultra-cliquables.
Format JSON strict :
{
  "concepts": [
    {
      "concept_name": "Nom court du concept",
      "hook_text_fr": "2 à 5 mots choc max 38 chars",
      "visual_prompt_en": "Dramatic vertical 9:16 thumbnail image prompt in English, clean upper negative space for text overlay, NO text inside the image...",
      "composition_notes": "Pourquoi ce cadrage attire le clic"
    }
  ]
}`;

    const startedAt = Date.now();
    const res = await xaiChatJson({
      apiKey: ctx.apiKey,
      baseUrl: ctx.baseUrl,
      model,
      systemPrompt,
      userPrompt,
    });

    const parsed = ThumbnailConceptsResponseSchema.parse(res.json);
    return {
      data: parsed.concepts,
      usage: {
        provider: this.name,
        model,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        costUsd: estimateCostUsd({
          model,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
        }),
        durationMs: Date.now() - startedAt,
      },
    };
  }
}
