import {
  CharacterProposal,
  CharacterProposalRequest,
  CharacterProposalsResponseSchema,
  CharacterSheetPromptRequest,
  countFrenchWords,
  DEFAULT_CHARACTER_SYSTEM_PROMPT,
  DEFAULT_DIALOGUE_SCRIPT_SYSTEM_PROMPT,
  DEFAULT_MULTI_CHARACTER_SYSTEM_PROMPT,
  DEFAULT_SCRIPT_DOCTOR_SYSTEM_PROMPT,
  DEFAULT_SCRIPT_SYSTEM_PROMPT,
  DEFAULT_THUMBNAIL_SYSTEM_PROMPT,
  estimateCostUsd,
  GeneratedStoryboardWithReview,
  getCharacterStylePreset,
  IScriptProvider,
  lintStoryboard,
  ProviderExecutionContext,
  ProviderResult,
  ScriptRequest,
  StoryboardReviewChange,
  stripFrenchAccents,
  StructuredStoryboard,
  StructuredStoryboardSchema,
  ThumbnailConcept,
  ThumbnailConceptsResponseSchema,
  ThumbnailProposalRequest,
  VIRAL_FORMULA_PRESETS,
} from '@virale/shared';
import { z } from 'zod';
import { xaiChatJson } from './xai-client';

function normalizeStoryboardComputedFields(raw: StructuredStoryboard): StructuredStoryboard {
  const normalizedScenes = raw.scenes.map((s, idx) => {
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
  return {
    ...raw,
    full_voiceover_fr: computedFull,
    word_count: realWords,
    scenes: normalizedScenes,
  };
}

export class XaiScriptProvider implements IScriptProvider {
  readonly name = 'xai';

  async generateScript(
    req: ScriptRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<GeneratedStoryboardWithReview>> {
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
        parsed = normalizeStoryboardComputedFields(check.data);
        break;
      }
      lastErr = JSON.stringify(check.error.flatten());
    }

    if (!parsed) {
      throw new Error(`Échec validation storyboard Grok: ${lastErr}`);
    }

    // Run deterministic linter + automatic Script Doctor review pass
    let issues = lintStoryboard(parsed);
    let appliedDoctorPass = false;
    let doctorChanges: StoryboardReviewChange[] = [];

    const shouldRunDoctor =
      req.enableScriptDoctor !== false && (isShort || issues.some((i) => i.severity === 'error'));

    if (shouldRunDoctor) {
      try {
        console.log(
          `[ScriptDoctor] Reviewing storyboard (${parsed.scenes.length} scenes, ${issues.length} lint findings)...`,
        );
        const doctorRes = await xaiChatJson({
          apiKey: ctx.apiKey,
          baseUrl: ctx.baseUrl,
          model,
          temperature: 0.3,
          systemPrompt: DEFAULT_SCRIPT_DOCTOR_SYSTEM_PROMPT,
          userPrompt: `Source / Synopsis original :
"""
${req.sourceContent}
"""

Anomalies détectées par le linter déterministe (${issues.length}) :
${issues.length > 0 ? issues.map((i) => `- Scène ${i.sceneIndex} [${i.code}]: ${i.message}`).join('\n') : '- Aucune erreur syntaxique, mais vérifie impérativement la cohérence des locuteurs (qui parle à qui), l’absence d’ellipse et les transitions.'}

Storyboard JSON à vérifier et corriger :
${JSON.stringify(parsed, null, 2)}`,
        });
        totalIn += doctorRes.inputTokens || 0;
        totalOut += doctorRes.outputTokens || 0;

        const docObj = doctorRes.json as {
          storyboard?: unknown;
          changes?: Array<{ sceneIndex?: number; field?: string; summary?: string }>;
        };
        const candidateRaw = docObj?.storyboard ?? doctorRes.json;
        const candidateCheck = StructuredStoryboardSchema.safeParse(candidateRaw);
        if (candidateCheck.success) {
          const candidate = normalizeStoryboardComputedFields(candidateCheck.data);
          const nextIssues = lintStoryboard(candidate);
          const prevErrors = issues.filter((i) => i.severity === 'error').length;
          const nextErrors = nextIssues.filter((i) => i.severity === 'error').length;
          if (nextErrors <= prevErrors) {
            parsed = candidate;
            issues = nextIssues;
            appliedDoctorPass = true;
            doctorChanges = (docObj?.changes || [])
              .filter((c) => c && c.summary)
              .map((c) => ({
                sceneIndex: Number(c.sceneIndex || 0),
                field: String(c.field || 'scene'),
                summary: String(c.summary),
              }));
            console.log(
              `[ScriptDoctor] Applied ${doctorChanges.length} fix(es), remaining issues=${issues.length}`,
            );
          }
        }
      } catch (err) {
        console.warn(
          `[ScriptDoctor] Review pass skipped on warning: ${err instanceof Error ? err.message : err}`,
        );
      }
    }

    const finalWithReview: GeneratedStoryboardWithReview = {
      ...parsed,
      review_summary: {
        appliedDoctorPass,
        changes: doctorChanges,
        remainingIssues: issues,
      },
    };

    return {
      data: finalWithReview,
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
    const formula = VIRAL_FORMULA_PRESETS.find((f) => f.id === req.viralFormula);
    const formulaBlock = formula
      ? `\nMécanique Virale imposée (${formula.name}) :\n${formula.scriptDirectiveFr}\n`
      : '';
    const sequelBlock = req.previousEpisodeContext?.trim()
      ? `\nCONTEXTE SUITE DIRECTE (ÉPISODE ${req.episodeNumber || 2}) — conserve EXACTEMENT les mêmes noms de personnages, personnalités et reprends l'histoire immédiatement après le cliffhanger précédent :\n"""\n${req.previousEpisodeContext.trim()}\n"""\n`
      : '';

    return `Titre / Concept de départ : ${req.title || 'Court-métrage 3D viral'}${req.episodeNumber && req.episodeNumber > 1 ? ` (Partie ${req.episodeNumber})` : ''}
Style visuel 3D souhaité : ${req.visualStyleHint || 'Animation 3D style @dramafruit / Pixar ultra-expressive, corps humains adultes proportionnés 1:1, cadrage vertical 9:16'}
Durée cible OBLIGATOIRE (> 60 s pour monétisation TikTok) : 15 à 19 plans rythmés de 3.0 à 6.0 secondes (~64 à 72 secondes au montage, 135 à 175 mots parlés).${formulaBlock}${sequelBlock}
Règles critiques de découpage :
- Varie les durées (3 à 6 s) et le cadrage shot_type : "MCU_SPEAKER" (champ/contre-champ sur celui qui parle), "TWO_SHOT" (confrontation à 2), "ACTION_INSERT" (1 à 2 gros plans de 3 s sur un geste clé : ticket déchiré, bague rendue, compteur).
- 1 SEUL locuteur par plan (5 à 12 mots naturels, <= 2.4 mots/s), ou 2 répliques éclair <= 10 mots. JAMAIS 3 locuteurs dans le même plan !
- VÉRIFICATION STRICTE DU SPEAKER : "speaker" est TOUJOURS celui qui dit "je/mon", JAMAIS la personne interpellée !
- Utilise transition_out="FADE_BLACK" lors d'une opération, d'un saut dans le temps ("Une semaine plus tard") ou d'un changement majeur d'acte ; sinon "CUT".
- Utilise character_state_override_en dès qu'un personnage change de tenue/état (ex: blouse d'hôpital + bandages, perte de cape, changement de compteur LED sur le front).

Inspiration / histoire source (à adapter en épisode complet, logique et captivant) :
"""
${req.sourceContent}
"""

Retourne STRICTEMENT un objet JSON au format exact :
{
  "title_fr": "...",
  "full_voiceover_fr": "...",
  "word_count": 155,
  "bgm_mood": "DRAMATIC_PIANO",
  "signature_prop_en": "Optional recurring prop in English",
  "ending_cta_fr": "Abonne-toi pour la partie ${(req.episodeNumber || 1) + 1}",
  "visual_bible_en": {
    "art_style": "Pixar/Disney 3D stylized animation, proportional adult human bodies, expressive material/fruit heads",
    "color_palette": "Rich cinematic colors adapting naturally to each scene's mood",
    "lighting": "Volumetric 3D global illumination adapting naturally to each scene's time-of-day and weather",
    "character_sheet": "Summary of main cast and their exact signature outfits & colors",
    "environment_rules": "Authentic French urban/story locations with strict 1:1 realistic human-proportioned scale"
  },
  "cast_plan": [
    {
      "name": "NomSignatureDuProtagoniste",
      "role": "Protagoniste",
      "archetype": "Héroïne / Héros expressif",
      "visual_description_en": "...",
      "portrait_prompt_en": "Vertical 9:16 3D character reference portrait of ..., three-quarter view with 15-20% headroom above head/crown, neutral studio backdrop, no text",
      "consistency_tokens_en": "...",
      "vocal_profile_en": "Warm emotional 24yo French female soprano voice, expressive delivery",
      "voice_id": "fr-FR-EloiseNeural",
      "is_primary": true
    }
  ],
  "scenes": [
    {
      "index": 1,
      "beat": "HOOK",
      "shot_type": "TWO_SHOT",
      "narration_fr": "Réplique exacte prononcée à la 1re personne par le speaker...",
      "estimated_duration": 4.0,
      "characters_in_scene": ["NomSignatureDuProtagoniste"],
      "dialogues": [
        { "speaker": "NomSignatureDuProtagoniste", "line_fr": "Réplique exacte prononcée à la 1re personne par le speaker...", "emotion": "heartbroken tearful" }
      ],
      "sfx_en": "Subtle dramatic swell, bustling Parisian street ambience",
      "character_state_override_en": "",
      "transition_out": "CUT",
      "continue_from_previous": false,
      "image_prompt_en": "Vertical 9:16 eye-level medium shot with 15% headroom above head: <NomSignatureDuProtagoniste> (...) wearing (...) in front of French cafe...",
      "motion_prompt_en": "Slow subtle push-in keeping the character's full head and expressive face centered in frame as they speak emotionally, no camera cuts"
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

    const isFruitStyle = Boolean(req.characterStyleId?.startsWith('FRUITS_'));
    const fruitRuleEn = isFruitStyle
      ? '\n- CRITICAL FRUIT ANATOMY: Every single character MUST have unmistakable non-human organic fruit skin/rind/seeds/crown across their face and head (NEVER smooth human skin under a helmet — keep headwear/helmets open-faced or crown-shaped so their fruit head, stem/leaves, and textured fruit skin are 100% obvious).'
      : '';

    const styleDirectiveBlock = `MANDATORY CHARACTER ART STYLE (${stylePreset.id}):
${activeArtDirection}
Mandatory English Prompt Rules:
- Write 100% of visual_description_en, portrait_prompt_en, and consistency_tokens_en in natural English ONLY (never include French words).
- Adapt each character's role and clothing authentically into this chosen universe (do NOT carry over incompatible terrestrial/modern bible props or fabrics if the chosen style is fantasy, underwater, steampunk, anime, or stop-motion).${fruitRuleEn}
- Every portrait_prompt_en MUST specify: "three-quarter or full-body vertical 9:16 portrait with 15-20% clear headroom above head/crown/hat so forehead and headwear are never cropped, neutral studio background, no text".
- Give each character a unique signature accessory (never duplicate the exact same prop across two characters). Use plain ASCII names without accents in English prompts.`;

    const userPrompt = isShort
      ? `${styleDirectiveBlock}

Titre de l'épisode : ${req.title}
Personnages mentionnés dans les scènes : ${req.expectedCharacterNames?.join(', ') || 'À déduire du script (2 à 4 personnages)'}
Contexte narratif (ignore tout style de la Visual Bible qui contredirait le style imposé ci-dessus) :
${JSON.stringify(req.visualBible, null, 2)}

Script dialogué :
"""
${req.fullScript}
"""

Génère le CASTING COMPLET (${req.expectedCharacterNames?.length ? req.expectedCharacterNames.length : `3 à ${count}`} personnages distincts : 1 protagoniste is_primary=true + les personnages secondaires) TOUS strictement dans le style visuel imposé ci-dessus.
Format JSON strict :
{
  "proposals": [
    {
      "name": "Nom exact utilisé dans le scénario",
      "role": "Protagoniste / Personnage secondaire",
      "archetype": "Archétype visuel court (FR)",
      "visual_description_en": "Detailed English visual description strictly in the mandatory style",
      "portrait_prompt_en": "Vertical 9:16 individual character reference portrait matching the mandatory style above, three-quarter body view with 15-20% clear headroom above head/crown/hat, expressive face, clean neutral studio backdrop, no text...",
      "consistency_tokens_en": "Compact immutable English character visual & outfit tokens",
      "voice_id": "fr-FR-EloiseNeural",
      "is_primary": true
    }
  ]
}`
      : `${styleDirectiveBlock}

Titre de la vidéo : ${req.title}
Contexte Visual Bible :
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
      "archetype": "Archétype visuel court (FR)",
      "visual_description_en": "Detailed English description",
      "portrait_prompt_en": "Vertical 9:16 character reference portrait matching the mandatory style above, three-quarter body view with 15-20% clear headroom above head/hat, neutral studio backdrop, no text...",
      "consistency_tokens_en": "Compact immutable English character visual tokens",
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

    const isSheetFruitStyle = Boolean(req.characterStyleId?.startsWith('FRUITS_'));
    const sheetFruitRuleEn = isSheetFruitStyle
      ? '\n- CRITICAL FRUIT ANATOMY: Every single character MUST have unmistakable non-human organic fruit skin/rind/seeds/leafy crown across their entire face and head (NEVER smooth human peach/apricot skin under a closed helmet — keep any headwear open-faced or crown-shaped so their fruit head and textured fruit skin are 100% obvious).'
      : '';

    const systemPrompt = `You are a Master Character Sheet Prompt Engineer for vertical 9:16 animated & cinematic videos.
Generate ONE single clean 100% English image-generation prompt for a vertical 9:16 character reference sheet of 3 to 5 characters from the story, strictly embodying this chosen visual style:

CHOSEN VISUAL STYLE (${stylePreset.id}):
${activeArtDirection}

MANDATORY ENGLISH PROMPT RULES:
- Write 100% in natural English ONLY (translate any French story details into English; NEVER output any French words or sentences).
- ${backdropRule}
- Frame all characters full-body from head to toe with generous breathing room: 15-20% empty headroom above heads/crowns, 10% floor margin below boots/feet, and 8% side margins on left and right edges so no arms, hats, or ankles are ever cropped.${sheetFruitRuleEn}
- Describe each character cleanly by position from left to right (e.g. "On the far left, Clara: ... In the center, Victor: ... On the far right, Maxime: ..."). Do NOT write "(1)", "(2)", "#1", or any numbers/labels so the image model never renders numbered badges or text!
- Adapt each character's role and social status from the script into authentic attire of the chosen universe (e.g. in underwater Atlantis or medieval fantasy, translate modern terrestrial clothes like flour aprons or tweed vests into matching world-authentic attire; give each character a distinct non-duplicated accessory).
- Use ONLY plain ASCII letters in character names (no French accents: Cedric, Maitre Glacon, Lea, etc.).
- End with: "Same characters and exact outfits must be reusable across all scenes, full-body head-to-toe framing with 15% headroom and side margins, clear distinct silhouettes, sharp expressive faces, strictly no text, no numbers, no labels, no watermark."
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
