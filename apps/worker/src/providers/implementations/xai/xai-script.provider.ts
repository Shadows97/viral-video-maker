import {
  CharacterProposal,
  CharacterProposalRequest,
  CharacterProposalsResponseSchema,
  CharacterSheetPromptRequest,
  countFrenchWords,
  DecisionSheet,
  DecisionSheetRequest,
  DecisionSheetSchema,
  DEFAULT_CHARACTER_SHEET_SYSTEM_PROMPT,
  DEFAULT_CHARACTER_SYSTEM_PROMPT,
  DEFAULT_DECISION_SHEET_SYSTEM_PROMPT,
  DEFAULT_DIALOGUE_SCENES_SYSTEM_PROMPT,
  DEFAULT_DIALOGUE_SCRIPT_SYSTEM_PROMPT,
  DEFAULT_MULTI_CHARACTER_SYSTEM_PROMPT,
  DEFAULT_SCRIPT_DOCTOR_SYSTEM_PROMPT,
  DEFAULT_SCRIPT_SYSTEM_PROMPT,
  DEFAULT_THUMBNAIL_SYSTEM_PROMPT,
  DIALOGUE_SCENES_FORMAT,
  DIALOGUE_SCENES_JSON_SHAPE,
  estimateCostUsd,
  GeneratedStoryboardWithReview,
  getCharacterStylePreset,
  getNichePreset,
  IScriptProvider,
  isDialogueFormat,
  isDialogueScenesFormat,
  lintDialogueScenes,
  completeScenePresence,
  dropFalseCards,
  pickHook,
  rankHookOptions,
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

/** Rappel de l'ordre gauche-droite, identique à celui utilisé pour les images des scènes. */
export function slotOrderDirective(slotNames: string[], specs?: Array<{ consistencyTokensEn: string }>): string {
  if (!specs || specs.length < 2) return '';
  const order = specs
    .slice(0, slotNames.length)
    .map((c, idx) => `${slotNames[idx].toLowerCase()} = ${c.consistencyTokensEn}`)
    .join('; ');
  return ` STRICT left-to-right order, do not swap anyone: ${order}.`;
}

export class XaiScriptProvider implements IScriptProvider {
  readonly name = 'xai';

  async generateDecisionSheet(
    req: DecisionSheetRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<DecisionSheet>> {
    if (!ctx.apiKey) throw new Error('Clé API xAI manquante.');
    const model = ctx.model || 'grok-4.20-0309-non-reasoning';
    const startedAt = Date.now();
    const niche = getNichePreset(req.nicheId);
    const formula = VIRAL_FORMULA_PRESETS.find((f) => f.id === req.viralFormula);

    const twistLine = req.userTwist?.trim()
      ? `\nMA TOUCHE PERSONNELLE IMPOSÉE (PRIORITÉ ABSOLUE sur tout le reste) : ${req.userTwist.trim()}`
      : '';
    const mechanicLine = req.keptMechanic?.trim()
      ? `\nMÉCANIQUE À GARDER de la source (change noms, lieu, motif, fin et chaque réplique) : ${req.keptMechanic.trim()}`
      : '';
    const partLine = req.isPartOneCliffhanger
      ? `\nFORMAT PARTIE 1 : la dernière scène s'arrête juste avant le retournement, sur la question dite à voix haute par celui qu'on rejette.`
      : req.episodeNumber && req.episodeNumber > 1
        ? `\nFORMAT PARTIE ${req.episodeNumber} (Suite) : structure en 4 temps : (1) 4-6 premières secondes payant la question précédente, (2) 1 obstacle neuf, (3) 1 retournement neuf, (4) nouvelle question. Contexte : ${req.previousEpisodeContext || ''}`
        : '';

    const formulaExtra =
      req.viralFormula === 'ADVENTURE_SURVIVAL'
        ? `\nMODE AVENTURE/SURVIE : "single_location_en" peut décrire un même monde cohérent traversant 3 à 4 zones reliées (même palette chromatique chaud/froid), avec un accessoire signature constant tenu par le héros du début à la fin.`
        : '';

    const userPrompt = `Titre / Idée de départ : ${req.title || 'Court-métrage viral'}
Niche (${niche.labelFr}) : ${niche.promptInjectionFr}
Sécurité légale : ${niche.safetyGuardEn}
${formula ? `Formule (${formula.name}) : ${formula.scriptDirectiveFr}` : ''}${formulaExtra}${twistLine}${mechanicLine}${partLine}

Matière source (ses consignes d’auteur priment) :
"""
${req.sourceContent}
"""`;

    const res = await xaiChatJson({
      apiKey: ctx.apiKey,
      baseUrl: ctx.baseUrl,
      model,
      systemPrompt: req.systemPrompt || DEFAULT_DECISION_SHEET_SYSTEM_PROMPT,
      userPrompt,
      temperature: 0.7,
    });

    const parsed = DecisionSheetSchema.parse(res.json);
    return {
      data: parsed,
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

  async generateScript(
    req: ScriptRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<GeneratedStoryboardWithReview>> {
    if (!ctx.apiKey) throw new Error('Clé API xAI manquante.');
    if (isDialogueScenesFormat(req.projectFormat)) {
      return this.generateDialogueScenes(req, ctx);
    }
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
        const currentTotalSec = parsed.scenes.reduce(
          (acc, s) => acc + Math.max(2, s.estimated_duration || 4),
          0,
        );
        console.log(
          `[ScriptDoctor] Reviewing storyboard (${parsed.scenes.length} scenes, ${currentTotalSec.toFixed(1)}s, ${issues.length} lint findings)...`,
        );
        const doctorRes = await xaiChatJson({
          apiKey: ctx.apiKey,
          baseUrl: ctx.baseUrl,
          model,
          temperature: 0.3,
          systemPrompt: DEFAULT_SCRIPT_DOCTOR_SYSTEM_PROMPT,
          userPrompt: `Format du projet : ${
            isShort
              ? 'ANIMATED_SHORT (dialogues vifs, 15 à 18 plans rapides de 4.0 à 4.5 s chacun, somme 66 à 74 s, ZÉRO scène muette, ZÉRO auto-narration "Alors je / Mais Nom", ZÉRO locked frame)'
              : 'FACELESS_NARRATION (voix off, 16 à 18 plans de 3.6 à 4.2 s chacun)'
          }
Durée cumulée actuelle : ${currentTotalSec.toFixed(1)} s (OBLIGATOIRE >= 64 s : si < 64 s ou < 15 plans, AJOUTE des scènes dynamiques !)

Source / Synopsis original :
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

    if (isShort && parsed.scenes.length >= 11) {
      let totalSec = parsed.scenes.reduce((acc, s) => acc + Math.max(2, s.estimated_duration || 4), 0);
      if (totalSec < 64) {
        const deficit = 64.5 - totalSec;
        const adjustable = parsed.scenes.filter((s) => (s.estimated_duration || 4) < 5.9);
        if (adjustable.length > 0) {
          const boost = deficit / adjustable.length;
          parsed = {
            ...parsed,
            scenes: parsed.scenes.map((s) => {
              const cur = s.estimated_duration || 4.3;
              if (cur >= 5.9) return s;
              const next = Math.min(6.0, Math.round((cur + boost) * 10) / 10);
              return { ...s, estimated_duration: next };
            }),
          };
          totalSec = parsed.scenes.reduce((acc, s) => acc + s.estimated_duration, 0);
          issues = lintStoryboard(parsed);
          doctorChanges.push({
            sceneIndex: 0,
            field: 'estimated_duration',
            summary: `Ajustement automatique de la durée totale à ${totalSec.toFixed(1)}s (>= 64s TikTok).`,
          });
        }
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

  /** 5 scènes de 15 s à 5 répliques, avec une seule passe de correction si des règles sont violées. */
  private async generateDialogueScenes(
    req: ScriptRequest,
    ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<GeneratedStoryboardWithReview>> {
    const model = ctx.model || 'grok-4.20-0309-non-reasoning';
    const systemPrompt = req.systemPrompt || DEFAULT_DIALOGUE_SCENES_SYSTEM_PROMPT;
    const userPrompt = this.buildDialogueScenesPrompt(req);
    const startedAt = Date.now();
    let totalIn = 0;
    let totalOut = 0;

    const ask = async (prompt: string, temperature?: number) => {
      const res = await xaiChatJson({
        apiKey: ctx.apiKey!,
        baseUrl: ctx.baseUrl,
        model,
        systemPrompt,
        userPrompt: prompt,
        temperature,
      });
      totalIn += res.inputTokens || 0;
      totalOut += res.outputTokens || 0;
      const check = StructuredStoryboardSchema.safeParse(res.json);
      if (!check.success) return { error: JSON.stringify(check.error.flatten()) };
      const normalized = dropFalseCards(completeScenePresence(normalizeStoryboardComputedFields(check.data)));
      return {
        storyboard: {
          ...normalized,
          scenes: normalized.scenes.map((s) => ({
            ...s,
            estimated_duration: DIALOGUE_SCENES_FORMAT.clipSeconds,
          })),
        },
      };
    };

    let attempt = await ask(userPrompt);
    if (!attempt.storyboard) {
      attempt = await ask(
        `${userPrompt}\n\nATTENTION : ta réponse précédente n'était pas au bon format (${attempt.error}). Respecte STRICTEMENT le schéma JSON.`,
      );
    }
    if (!attempt.storyboard) throw new Error(`Échec validation storyboard Grok: ${attempt.error}`);

    let storyboard: StructuredStoryboard = attempt.storyboard;
    let issues = lintDialogueScenes(storyboard);
    let appliedDoctorPass = false;
    const changes: StoryboardReviewChange[] = [];

    if (req.enableScriptDoctor !== false && issues.length > 0) {
      try {
        const fixed = await ask(
          `${userPrompt}\n\nVoici ta version précédente :\n${JSON.stringify(storyboard)}\n\nElle viole ces règles :\n${issues
            .map((i) => `- Scène ${i.sceneIndex} : ${i.message}`)
            .join('\n')}\n\nRenvoie le storyboard COMPLET corrigé, même format JSON, sans changer ce qui est déjà bon.`,
          0.3,
        );
        if (fixed.storyboard) {
          const nextIssues = lintDialogueScenes(fixed.storyboard);
          const weight = (list: typeof issues) =>
            list.reduce((acc, i) => acc + (i.severity === 'error' ? 10 : 1), 0);
          if (weight(nextIssues) < weight(issues)) {
            changes.push({
              sceneIndex: 0,
              field: 'storyboard',
              summary: `Relecture automatique : ${issues.length} problème(s) avant, ${nextIssues.length} après.`,
            });
            storyboard = fixed.storyboard;
            issues = nextIssues;
            appliedDoctorPass = true;
          }
        }
      } catch (err) {
        console.warn(`[DialogueScenes] Correction ignorée: ${err instanceof Error ? err.message : err}`);
      }
    }

    return {
      data: {
        ...pickHook(storyboard),
        review_summary: {
          appliedDoctorPass,
          changes,
          remainingIssues: lintDialogueScenes(pickHook(storyboard)),
          hookOptions: rankHookOptions(storyboard),
        },
      },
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

  private buildDialogueScenesPrompt(req: ScriptRequest): string {
    const niche = getNichePreset(req.nicheId);
    const formula = VIRAL_FORMULA_PRESETS.find((f) => f.id === req.viralFormula);
    const blocks = [
      `Titre / idée de départ : ${req.decisionSheet?.selected_title || req.title || 'Mini-drame'}${
        req.episodeNumber && req.episodeNumber > 1 ? ` (Partie ${req.episodeNumber})` : ''
      }`,
      `Style visuel souhaité : ${req.visualStyleHint || 'Animation 3D expressive'}`,
      `Niche (${niche.labelFr}) : ${niche.promptInjectionFr}\nSécurité légale : ${niche.safetyGuardEn}`,
      formula ? `Mécanique (${formula.name}), à adapter aux 5 scènes : ${formula.scriptDirectiveFr}` : '',
      req.userTwist?.trim() ? `TOUCHE PERSONNELLE IMPOSÉE (priorité absolue) : ${req.userTwist.trim()}` : '',
      req.keptMechanic?.trim()
        ? `Mécanique à garder de la source (change noms, lieu, fin et chaque réplique) : ${req.keptMechanic.trim()}`
        : '',
      req.isPartOneCliffhanger ? 'PARTIE 1 : arrête-toi juste avant le retournement.' : '',
      req.previousEpisodeContext?.trim()
        ? `SUITE : la scène 1 répond à la question laissée ouverte, avec les mêmes personnages.\nÉpisode précédent :\n${req.previousEpisodeContext.trim()}`
        : '',
      req.decisionSheet
        ? `Fiche de décision validée (titre, lieu, retournement et casting à respecter ; le découpage reste de 5 scènes ; le casting de la fiche ne dispense pas d’ajouter au "cast_plan" l’antagoniste ou la créature visible ; là où la fiche contredit les consignes de l’auteur, ce sont les consignes qui comptent) :\n${JSON.stringify(req.decisionSheet)}`
        : '',
      `Histoire source (ses consignes d’auteur priment) :\n"""\n${req.sourceContent}\n"""`,
      `Retourne STRICTEMENT un objet JSON au format exact :\n${DIALOGUE_SCENES_JSON_SHAPE}`,
    ];
    return blocks.filter(Boolean).join('\n\n');
  }

  private buildFacelessPrompt(req: ScriptRequest): string {
    const targetMin = req.targetWordCountMin ?? 158;
    const targetMax = req.targetWordCountMax ?? 175;
    const niche = getNichePreset(req.nicheId);
    const twistBlock = req.userTwist?.trim()
      ? `\nMA TOUCHE PERSONNELLE IMPOSÉE (passe avant tout le reste) : ${req.userTwist.trim()}`
      : '';
    const mechanicBlock = req.keptMechanic?.trim()
      ? `\nMÉCANIQUE À GARDER : ${req.keptMechanic.trim()}`
      : '';
    const sheetBlock = req.decisionSheet
      ? `\nFICHE DE DÉCISION VALIDÉE (respecte STRICTEMENT titre, lieu, retournement, objet planté et fil) :\n${JSON.stringify(req.decisionSheet, null, 2)}`
      : '';

    return `Titre / Sujet : ${req.decisionSheet?.selected_title || req.title || 'Sans titre'}
Niche (${niche.labelFr}) : ${niche.promptInjectionFr} (${niche.safetyGuardEn})
Style visuel souhaité : ${req.visualStyleHint || 'Cinématographique immersif haute qualité, contraste fort'}
Longueur stricte : entre ${targetMin} et ${targetMax} mots en français (pour ~${req.targetDurationSec ?? 65} secondes).${twistBlock}${mechanicBlock}${sheetBlock}

Matière source / histoire à adapter en français viral :
"""
${req.sourceContent}
"""

Retourne STRICTEMENT un objet JSON au format exact :
{
  "title_fr": "2 à 5 mots nommant le tort",
  "full_voiceover_fr": "...",
  "word_count": 165,
  "publish_caption_fr": "Une phrase d'accroche sans révéler la fin.",
  "publish_hashtags": ["#histoire", "#storytimefr", "#pourtoi"],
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
      "shot_type": "TWO_SHOT",
      "narration_fr": "...",
      "estimated_duration": 3.8,
      "image_prompt_en": "...",
      "motion_prompt_en": "..."
    }
  ]
}`;
  }

  private buildAnimatedShortPrompt(req: ScriptRequest): string {
    const formula = VIRAL_FORMULA_PRESETS.find((f) => f.id === req.viralFormula);
    const niche = getNichePreset(req.nicheId);
    const formulaBlock = formula
      ? `\nMécanique imposée (${formula.name}) :\n${formula.scriptDirectiveFr}\n`
      : '';
    const nicheBlock = `\nNiche (${niche.labelFr}) : ${niche.promptInjectionFr}\nSécurité légale : ${niche.safetyGuardEn}\n`;
    const twistBlock = req.userTwist?.trim()
      ? `\nMA TOUCHE PERSONNELLE IMPOSÉE (PRIORITÉ ABSOLUE sur tout le reste) : ${req.userTwist.trim()}\n`
      : '';
    const mechanicBlock = req.keptMechanic?.trim()
      ? `\nMÉCANIQUE À GARDER de la vidéo source (change noms, lieu, motif, fin et chaque réplique) : ${req.keptMechanic.trim()}\n`
      : '';
    const partOneBlock = req.isPartOneCliffhanger
      ? `\nCECI EST LA PARTIE 1 : la dernière scène s'arrête juste avant le retournement (sur une porte fermée, un bandage ou un secret pas encore dit), et la dernière réplique pose une question au public (<= 10 mots).\n`
      : '';
    const sequelBlock = req.previousEpisodeContext?.trim()
      ? `\nCONTEXTE PARTIE ${req.episodeNumber || 2} (SUITE EN 4 TEMPS) : (1) les 4 à 6 premières secondes paient la question de la partie 1 ; (2) 1 seul obstacle neuf ; (3) 1 retournement neuf ; (4) nouvelle question finale. Mêmes noms. Scène 1 "continue_from_previous": true.\nRésumé épisode précédent :\n"""\n${req.previousEpisodeContext.trim()}\n"""\n`
      : '';
    const sheetBlock = req.decisionSheet
      ? `\nFICHE DE DÉCISION VALIDÉE PAR L'UTILISATEUR (verrou absolu sur titre="${req.decisionSheet.selected_title}", 1re réplique="${req.decisionSheet.selected_opening_line}", lieu="${req.decisionSheet.single_location_en}", marque="${req.decisionSheet.visible_mark_fr}", casting, fil) :\n${JSON.stringify(req.decisionSheet, null, 2)}\n`
      : '';

    const isAdventure = req.viralFormula === 'ADVENTURE_SURVIVAL';
    const adventureNote = isAdventure
      ? `\n- MODE AVENTURE/SURVIE : danger visible dès la seconde 0, héros avec son accessoire signature dans chaque plan, progression sur 3 à 4 zones reliées, moment de faux espoir puis rebondissement choc + gros plan sidéré avant la question finale.`
      : '';

    return `Titre / Concept de départ : ${req.decisionSheet?.selected_title || req.title || 'Court-métrage 3D viral'}${req.episodeNumber && req.episodeNumber > 1 ? ` (Partie ${req.episodeNumber})` : ''}
Style visuel souhaité : ${req.visualStyleHint || 'Animation 3D expressive 9:16'}
Durée cible OBLIGATOIRE (> 60 s pour monétisation TikTok) : 15 à 18 plans nerveux de 4.0 à 4.5 secondes (somme 66 à 74 secondes, JAMAIS moins de 15 plans).${nicheBlock}${formulaBlock}${twistBlock}${mechanicBlock}${partOneBlock}${sequelBlock}${sheetBlock}
Règles critiques de découpage :
- Cadrages "shot_type" alternés à chaque plan ("MCU_SPEAKER", "TWO_SHOT", "WIDE_ESTABLISHING", "ACTION_INSERT", max 2 inserts).
- ZÉRO scène muette : chaque plan contient 1 réplique vive (7 à 12 mots, 1 seul locuteur). ZÉRO auto-narration robotique (« Alors je... », « Mais Prénom... », description évidente) : uniquement des cris, ordres, menaces ou accusations directs !
- Chaque "motion_prompt_en" décrit une caméra DYNAMIQUE + action physique vigoureuse + physique réelle du décor qui bouge/casse (planches brisées qui tombent, glace qui éclate). INTERDIT : "locked frame", "static".${adventureNote}
- Plan court de réaction en gros plan (MCU_SPEAKER, 3.5-4.2 s) juste après REHOOK_TWIST / CLIMAX (et avant le CTA Partie 2).
- VÉRIFICATION STRICTE DU SPEAKER : "speaker" est TOUJOURS celui qui dit "je/mon", JAMAIS la personne interpellée !
- Aucun chronomètre flottant en coin d'écran dans les prompts d'image.
- Utilise "transition_out": "FADE_BLACK" uniquement pour une ellipse réelle, sinon "CUT".
- Répète "character_state_override_en" sur TOUS les plans suivants dès qu'un état physique/tenue change.

Inspiration / histoire source (à adapter en épisode complet, logique et captivant) :
"""
${req.sourceContent}
"""

Retourne STRICTEMENT un objet JSON au format exact :
{
  "title_fr": "2 à 5 mots nommant le tort",
  "full_voiceover_fr": "...",
  "word_count": 145,
  "bgm_mood": "DRAMATIC_PIANO",
  "signature_prop_en": "Physical object planted before scene 3",
  "ending_cta_fr": "Abonne-toi pour la partie ${(req.episodeNumber || 1) + 1}",
  "publish_caption_fr": "Une phrase courte sans révéler la fin.",
  "publish_hashtags": ["#histoiredefruits", "#storytimefr", "#pourtoi"],
  "visual_bible_en": {
    "art_style": "3D animated cinema",
    "color_palette": "Rich cinematic palette",
    "lighting": "Natural warm volumetric light",
    "character_sheet": "3 distinct characters max",
    "environment_rules": "${
      req.decisionSheet?.single_location_en ||
      (isAdventure
        ? 'One spectacular world across 3-4 connected zones with shared warm-vs-cool color mood'
        : 'Single consistent French location')
    }"
  },
  "cast_plan": [
    {
      "name": "NomSignature",
      "role": "Celui qui encaisse",
      "archetype": "Protagoniste expressif",
      "visual_description_en": "...",
      "portrait_prompt_en": "...",
      "consistency_tokens_en": "...",
      "vocal_profile_en": "Warm emotional 22yo French female soprano, clear articulation",
      "voice_id": "fr-FR-EloiseNeural",
      "is_primary": true
    }
  ],
  "scenes": [
    {
      "index": 1,
      "beat": "HOOK",
      "shot_type": "TWO_SHOT",
      "narration_fr": "Réplique d'accroche...",
      "estimated_duration": 4.5,
      "characters_in_scene": ["NomSignature"],
      "dialogues": [
        { "speaker": "NomSignature", "line_fr": "Réplique d'accroche...", "emotion": "shocked" }
      ],
      "sfx_en": "Quiet street ambience, door creak",
      "character_state_override_en": "",
      "transition_out": "CUT",
      "continue_from_previous": false,
      "image_prompt_en": "Eye-level two-shot, Character A standing in front of Character B, already mid-gesture holding prop, exact single location...",
      "motion_prompt_en": "Slow subtle push-in, speaker talks emotionally while other listens with mouth closed, faces fully in frame"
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
    const isShort = isDialogueFormat(req.projectFormat);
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
      "vocal_profile_en": "Short English description of this character's distinct voice",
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

    const sheetCount = Math.max(1, req.characterSpecs?.length || 3);
    const slotNames =
      sheetCount >= 5
        ? ['Far left', 'Left of center', 'Center', 'Right of center', 'Far right']
        : sheetCount === 4
          ? ['Far left', 'Left of center', 'Right of center', 'Far right']
          : ['Far left', 'Center', 'Far right'];
    const backdropRule = req.scenicBackdrop
      ? `Place all ${sheetCount} characters standing side-by-side full-body in an epic wide cinematic lineup set inside their rich thematic world background (like a movie poster), vertical 9:16, zero text.`
      : `Place all ${sheetCount} characters in full-body front view with equal scale on a ${stylePreset.sheetBackgroundEn}, zero text, no labels.`;

    const isSheetFruitStyle = Boolean(req.characterStyleId?.startsWith('FRUITS_'));
    const sheetFruitRuleEn = isSheetFruitStyle
      ? '\nCRITICAL FRUIT ANATOMY: Unmistakable non-human organic fruit skin/rind/seeds/leafy crown across the entire head and face (never smooth peach human skin under closed helmets).'
      : '';

    const baseSheetPrompt =
      sheetCount > 3
        ? DEFAULT_CHARACTER_SHEET_SYSTEM_PROMPT.replace(
            '3 characters maximum',
            `Exactly ${sheetCount} characters, all of them`,
          ).replace('far left, center, far right', slotNames.join(', ').toLowerCase())
        : DEFAULT_CHARACTER_SHEET_SYSTEM_PROMPT;
    const systemPrompt = `${baseSheetPrompt}

CHOSEN VISUAL STYLE (${stylePreset.id}):
${activeArtDirection}
- ${backdropRule}${sheetFruitRuleEn}
- Place the locked profiles left to right in EXACTLY their Slot order. Never reorder them by role, age or importance.
- A monster, demon or creature antagonist listed in the profiles keeps its own nature (never turn it into a fruit) and is drawn clearly taller than the others.
- Write 100% in natural English ONLY (ASCII letters only, strip French accents).`;

    const lockedProfilesBlock =
      req.characterSpecs && req.characterSpecs.length > 0
        ? `\nLOCKED CHARACTER PROFILES (STRICTLY preserve exact age, gender, skin/material, visible scar/mark, outfit & prop — assign strictly to ${slotNames.join(' / ')}, NEVER invent different people, NEVER draw names as text):\n${req.characterSpecs
            .map(
              (c, idx) =>
                `- Slot ${idx + 1} (${slotNames[Math.min(idx, slotNames.length - 1)]}, role: ${c.role || (c.isPrimary ? 'protagonist' : 'supporting')}): ${c.visualDescriptionEn} | Tokens: ${c.consistencyTokensEn}`,
            )
            .join('\n')}\n`
        : '';

    const userPrompt = `Story Title: ${req.title}
Expected characters from scenes: ${req.expectedCharacterNames?.join(', ') || 'Infer 3 to 5 key characters from the script'}
Recurring signature prop: ${req.signaturePropEn || 'None'}${lockedProfilesBlock}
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
        // Les images des scènes désignent chaque personnage par sa place : l'ordre est imposé ici aussi.
        prompt: stripFrenchAccents(`${parsed.prompt}${slotOrderDirective(slotNames, req.characterSpecs)}`),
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
