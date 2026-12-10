import { execFile } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';
import {
  BgmMood,
  CharacterSheetMode,
  CharacterStyleId,
  DecisionSheet,
  DEFAULT_SUBTITLE_STYLE,
  DialogueLine,
  DIALOGUE_SCENES_FORMAT,
  getCharacterStylePreset,
  effectiveStyleId,
  isDialogueFormat,
  isDialogueScenesFormat,
  IVideoProvider,
  NarrativeBeat,
  ProjectAudioMode,
  ProjectFormat,
  ReferenceImageInput,
  SceneTransition,
  stripFrenchAccents,
  SubtitleStyleSchema,
  VideoResolution,
  ViralFormula,
  VisualBible,
  WordTimestamp,
  reasoningModelFor,
} from '@virale/shared';
import { ProviderRegistry } from './providers/provider-registry';
import { probeMediaDurationMs } from './providers/implementations/tts/edge-tts.provider';
import { ElevenLabsProvider } from './providers/implementations/tts/elevenlabs.provider';
import { evaluateGeneratedClipQa } from './qa/clip-qa';
import { animateDialogueScene } from './dialogue/animate-dialogue-scene';
import { renderDialogueProject } from './dialogue/render-dialogue-project';
import { retrySpendUsd } from './utils/retry-spend';
import { WorkerStorage } from './utils/storage';
import {
  getDecryptedProviderKey,
  prisma,
  publishEvent,
  recordJobLog,
  resolveProjectRouting,
} from './utils/db';

const execFileAsync = promisify(execFile);

export class PipelineProcessors {
  constructor(
    private readonly registry: ProviderRegistry,
    private readonly storage: WorkerStorage,
  ) {}

  async handleGenerateDecisionSheet(projectId: string): Promise<void> {
    const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    const { routing } = await resolveProjectRouting(projectId);
    const provider = this.registry.getScript(routing.script.provider);
    if (!provider.generateDecisionSheet) {
      throw new Error(`Le provider "${routing.script.provider}" ne supporte pas la Fiche de Décision.`);
    }
    const apiKey = await getDecryptedProviderKey(routing.script.provider);
    const modelUsed = reasoningModelFor(routing.script) || 'grok-4.20-0309-non-reasoning';
    const projectFormat = (project.projectFormat || 'FACELESS_NARRATION') as ProjectFormat;

    try {
      const result = await provider.generateDecisionSheet(
        {
          title: project.title,
          sourceContent: project.sourceContent,
          projectFormat,
          viralFormula: (project.viralFormula || 'CLASSIC_DRAMA') as ViralFormula,
          nicheId: project.nicheId || undefined,
          userTwist: project.userTwist || undefined,
          keptMechanic: project.keptMechanic || undefined,
          isPartOneCliffhanger: Boolean(project.isPartOneCliffhanger),
          episodeNumber: project.episodeNumber ?? 1,
          previousEpisodeContext: project.previousEpisodeSummary || undefined,
        },
        { apiKey, model: modelUsed },
      );

      await recordJobLog({ projectId, stage: 'DECISION_SHEET', usage: result.usage });

      const chosenTitle = result.data.selected_title?.trim();
      await prisma.project.update({
        where: { id: projectId },
        data: {
          decisionSheet: result.data as unknown as object,
          decisionApproved: false,
          title:
            !project.title?.trim() || project.title.trim().toLowerCase() === 'sans titre'
              ? chosenTitle || project.title
              : project.title,
          status: 'DRAFT',
          currentStage: 'SCRIPT',
          progressPct: 100,
          errorMessage: null,
        },
      });

      await publishEvent({
        projectId,
        type: 'PROJECT_UPDATED',
        stage: 'SCRIPT',
        status: 'DRAFT',
        progressPct: 100,
        message: 'Fiche de l’histoire prête ! Validez les choix puis lancez les scènes.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.project.update({
        where: { id: projectId },
        data: { status: 'FAILED', errorMessage: message },
      });
      await publishEvent({ projectId, type: 'ERROR', stage: 'SCRIPT', message });
      throw err;
    }
  }

  async handleGenerateScript(projectId: string): Promise<void> {
    const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    const { routing, appSetting } = await resolveProjectRouting(projectId);
    const provider = this.registry.getScript(routing.script.provider);
    const apiKey = await getDecryptedProviderKey(routing.script.provider);
    const modelUsed = reasoningModelFor(routing.script) || 'grok-4.20-0309-non-reasoning';
    const projectFormat = (project.projectFormat || 'FACELESS_NARRATION') as ProjectFormat;

    console.log(
      `[Script] Starting project=${projectId} format=${projectFormat} provider=${routing.script.provider} model=${modelUsed}`,
    );
    await publishEvent({
      projectId,
      type: 'PROGRESS',
      stage: 'SCRIPT',
      status: 'SCRIPTING',
      progressPct: 25,
      message: `Rédaction de l’histoire (${isDialogueScenesFormat(projectFormat) ? 'Scènes dialoguées' : projectFormat === 'ANIMATED_SHORT' ? 'Mini-film dialogué' : 'Voix off'}) via ${modelUsed}...`,
    });

    try {
      // Les scènes dialoguées ont leurs propres règles, distinctes des consignes réglables.
      const systemPrompt = isDialogueScenesFormat(projectFormat)
        ? undefined
        : projectFormat === 'ANIMATED_SHORT'
          ? appSetting?.dialogueScriptSystemPrompt || undefined
          : appSetting?.scriptSystemPrompt || undefined;

      const decisionSheet =
        project.decisionApproved && project.decisionSheet
          ? (project.decisionSheet as unknown as DecisionSheet)
          : undefined;

      const result = await provider.generateScript(
        {
          title: project.title,
          sourceContent: project.sourceContent,
          visualStyleHint: project.visualStyleHint || undefined,
          projectFormat,
          viralFormula: (project.viralFormula || 'CLASSIC_DRAMA') as ViralFormula,
          nicheId: project.nicheId || undefined,
          userTwist: project.userTwist || undefined,
          keptMechanic: project.keptMechanic || undefined,
          isPartOneCliffhanger: Boolean(project.isPartOneCliffhanger),
          decisionSheet,
          episodeNumber: project.episodeNumber ?? 1,
          previousEpisodeContext: project.previousEpisodeSummary || undefined,
          enableScriptDoctor: true,
          systemPrompt,
        },
        { apiKey, model: modelUsed },
      );

      await recordJobLog({ projectId, stage: 'SCRIPT', usage: result.usage });

      const dialogueScenes = isDialogueScenesFormat(projectFormat);
      const defaultVideoMode =
        !dialogueScenes && routing.video.provider === 'ffmpeg-ken-burns' ? 'KEN_BURNS' : 'AI';
      const epNum = project.episodeNumber ?? 1;
      const rawCaption = result.data.publish_caption_fr?.trim() || `${result.data.title_fr || project.title}`;
      const needsPartPrefix = Boolean(project.isPartOneCliffhanger || epNum > 1);
      const formattedCaption =
        needsPartPrefix && !/^partie\s*\d+/i.test(rawCaption)
          ? `Partie ${epNum} · ${rawCaption}`
          : rawCaption;
      const formattedHashtags =
        result.data.publish_hashtags && result.data.publish_hashtags.length > 0
          ? result.data.publish_hashtags.slice(0, 4)
          : ['#histoiredefruits', '#storytimefr', '#pourtoi'];

      await prisma.$transaction(async (tx) => {
        await tx.scene.deleteMany({ where: { projectId } });
        await tx.project.update({
          where: { id: projectId },
          data: {
            title:
              !project.title?.trim() || project.title.trim().toLowerCase() === 'sans titre'
                ? result.data.title_fr || project.title
                : project.title,
            fullScript: result.data.full_voiceover_fr,
            wordCount: result.data.word_count,
            visualBible: result.data.visual_bible_en,
            bgmMood:
              project.bgmMood && project.bgmMood !== 'AUTO'
                ? project.bgmMood
                : result.data.bgm_mood || 'DRAMATIC_PIANO',
            publishCaptionFr: formattedCaption,
            publishHashtags: formattedHashtags as unknown as object,
            scriptReview: result.data.review_summary
              ? (result.data.review_summary as unknown as object)
              : undefined,
            signaturePropEn: result.data.signature_prop_en || project.signaturePropEn || null,
            endingCtaText: dialogueScenes
              ? project.endingCtaText || result.data.ending_cta_fr || DIALOGUE_SCENES_FORMAT.defaultEndingCta
              : result.data.ending_cta_fr || project.endingCtaText || null,
            hookTitleFr: result.data.hook_title_fr?.trim() || null,
            hookKeywordFr: result.data.hook_keyword_fr?.trim() || null,
            status: 'SCRIPT_READY',
            currentStage: 'SCRIPT',
            progressPct: 100,
            errorMessage: null,
          },
        });
        await tx.scene.createMany({
          data: result.data.scenes.map((s) => ({
            projectId,
            order: s.index,
            beat: s.beat,
            shotType: s.shot_type || 'MCU_SPEAKER',
            narrationText: s.narration_fr,
            estimatedDurationSec: s.estimated_duration,
            imagePrompt: s.image_prompt_en,
            motionPrompt: s.motion_prompt_en,
            charactersInScene: s.characters_in_scene?.length ? s.characters_in_scene : undefined,
            dialogues: s.dialogues?.length ? s.dialogues : undefined,
            sfxEn: s.sfx_en || null,
            characterStateOverrideEn: s.character_state_override_en || null,
            transitionOut: s.transition_out || 'CUT',
            continueFromPrevious: Boolean(s.continue_from_previous),
            startStateEn: s.start_state_en || null,
            endStateEn: s.end_state_en || null,
            cardTextFr: s.card_fr?.trim() || null,
            videoMode: defaultVideoMode,
            status: 'PENDING',
          })),
        });

        // Pre-seed cast options from cast_plan if returned for a dialogue format (skip if Sequel already cloned parent cast)
        const existingCastCount = await tx.characterOption.count({ where: { projectId } });
        const preserveClonedCast = Boolean(project.parentProjectId && existingCastCount > 0);
        if (
          isDialogueFormat(projectFormat) &&
          !preserveClonedCast &&
          result.data.cast_plan &&
          result.data.cast_plan.length > 0
        ) {
          await tx.characterOption.deleteMany({ where: { projectId } });
          await tx.characterOption.createMany({
            data: result.data.cast_plan.map((c, idx) => ({
              projectId,
              name: c.name,
              role: c.role,
              archetype: c.archetype,
              visualDescriptionEn: c.visual_description_en,
              portraitPromptEn: c.portrait_prompt_en,
              consistencyTokensEn: c.consistency_tokens_en,
              vocalProfileEn: c.vocal_profile_en || null,
              voiceId: c.voice_id || (idx === 0 ? 'fr-FR-EloiseNeural' : 'fr-FR-HenriNeural'),
              isPrimary: Boolean(c.is_primary || idx === 0),
              isSelected: true,
              status: 'PENDING',
            })),
          });
        }
      });

      const docFixes = result.data.review_summary?.changes?.length ?? 0;
      await publishEvent({
        projectId,
        type: 'PROJECT_UPDATED',
        stage: 'SCRIPT',
        status: 'SCRIPT_READY',
        progressPct: 100,
        message: `Scénario généré : ${result.data.scenes.length} scènes, ${result.data.word_count} mots${docFixes > 0 ? ` (Script Doctor : ${docFixes} ajustements)` : ''}.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.project.update({
        where: { id: projectId },
        data: { status: 'FAILED', errorMessage: message },
      });
      await publishEvent({ projectId, type: 'ERROR', stage: 'SCRIPT', message });
      throw err;
    }
  }

  async handleProposeCharacters(projectId: string): Promise<void> {
    const project = await prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      include: {
        scenes: { orderBy: { order: 'asc' } },
        characters: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      },
    });
    if (!project.fullScript || !project.visualBible) {
      throw new Error('Scénario et Visual Bible requis avant de proposer des personnages.');
    }

    const { routing, appSetting } = await resolveProjectRouting(projectId);
    const scriptProvider = this.registry.getScript(routing.script.provider);
    const scriptKey = await getDecryptedProviderKey(routing.script.provider);
    const projectFormat = (project.projectFormat || 'FACELESS_NARRATION') as ProjectFormat;

    try {
      // Collect unique character names referenced across scenes
      const sceneCharNames = Array.from(
        new Set(
          project.scenes.flatMap((s) => {
            const arr = Array.isArray(s.charactersInScene) ? (s.charactersInScene as string[]) : [];
            const dlgs = Array.isArray(s.dialogues)
              ? (s.dialogues as unknown as DialogueLine[]).map((d) => d.speaker)
              : [];
            return [...arr, ...dlgs].map((n) => n?.trim()).filter(Boolean);
          }),
        ),
      );

      // Always regenerate character proposals in the user's chosen style!
      const proposalsRes = await scriptProvider.proposeCharacters(
        {
          title: project.title,
          fullScript: project.fullScript,
          visualBible: project.visualBible as VisualBible,
          projectFormat,
          characterStyleId: effectiveStyleId(
            project.characterStyleId,
            project.scenes.map((s) => s.imagePrompt),
          ),
          customStylePrompt: project.customStylePrompt || undefined,
          expectedCharacterNames: sceneCharNames,
          signaturePropEn: project.signaturePropEn || undefined,
          count: isDialogueFormat(projectFormat) ? Math.max(3, Math.min(sceneCharNames.length || 4, 5)) : 3,
          systemPrompt: isDialogueFormat(projectFormat) ? undefined : appSetting?.characterSystemPrompt || undefined,
        },
        { apiKey: scriptKey, model: routing.script.model },
      );

      await recordJobLog({ projectId, stage: 'CHARACTER_PROPOSALS', usage: proposalsRes.usage });

      await prisma.characterOption.deleteMany({ where: { projectId } });
      const created = [];
      for (let idx = 0; idx < proposalsRes.data.length; idx++) {
        const p = proposalsRes.data[idx];
        const row = await prisma.characterOption.create({
          data: {
            projectId,
            name: p.name,
            role: p.role,
            archetype: p.archetype,
            visualDescriptionEn: p.visual_description_en,
            portraitPromptEn: p.portrait_prompt_en,
            consistencyTokensEn: p.consistency_tokens_en,
            vocalProfileEn: p.vocal_profile_en || null,
            voiceId: p.voice_id || (idx === 0 ? 'fr-FR-EloiseNeural' : 'fr-FR-HenriNeural'),
            isPrimary: Boolean(p.is_primary || idx === 0),
            isSelected: isDialogueFormat(projectFormat),
            status: 'GENERATING',
          },
        });
        created.push(row);
      }
      const targetChars = created;

      await publishEvent({
        projectId,
        type: 'PROGRESS',
        stage: 'CHARACTERS',
        message: `Génération des portraits pour ${targetChars.length} personnage(s)...`,
      });

      await Promise.all(targetChars.map((char) => this.handleRegenerateCharacterPortrait(projectId, char.id)));

      await prisma.project.update({
        where: { id: projectId },
        data: { status: 'CHARACTERS_READY', currentStage: 'CHARACTERS', errorMessage: null },
      });
      await publishEvent({
        projectId,
        type: 'PROJECT_UPDATED',
        stage: 'CHARACTERS',
        status: 'CHARACTERS_READY',
        message: 'Portraits du casting prêts pour validation.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.project.update({
        where: { id: projectId },
        data: { status: 'FAILED', errorMessage: message },
      });
      await publishEvent({ projectId, type: 'ERROR', stage: 'CHARACTERS', message });
      throw err;
    }
  }

  async handleRegenerateCharacterPortrait(projectId: string, characterId: string): Promise<void> {
    const [project, char] = await Promise.all([
      prisma.project.findUniqueOrThrow({
        where: { id: projectId },
        include: { scenes: { select: { imagePrompt: true } } },
      }),
      prisma.characterOption.findUniqueOrThrow({ where: { id: characterId } }),
    ]);
    const { routing } = await resolveProjectRouting(projectId);
    const imageProvider = this.registry.getImage(routing.image.provider);
    const apiKey = await getDecryptedProviderKey(routing.image.provider);
    const stylePreset = getCharacterStylePreset(
      effectiveStyleId(project.characterStyleId, (project.scenes || []).map((s) => s.imagePrompt)),
    );
    const stylePrefix =
      project.characterStyleId === 'CUSTOM_STYLE' && project.customStylePrompt?.trim()
        ? project.customStylePrompt.trim()
        : stylePreset.artDirectionEn;

    try {
      const res = await imageProvider.generateImage(
        {
          prompt: stripFrenchAccents(
            `${stylePrefix ? `Art Style: ${stylePrefix} ` : ''}${char.portraitPromptEn}. Full or three-quarter reference portrait with 15-20% clear headroom above head/crown/hat, never crop face or forehead, clean neutral studio backdrop, no text.`,
          ),
          aspectRatio: '9:16',
        },
        { apiKey, model: routing.image.model },
      );

      const key = `projects/${projectId}/characters/${characterId}-${Date.now()}.${res.data.extension}`;
      await this.storage.uploadBuffer(key, res.data.buffer, res.data.mimeType);
      await recordJobLog({ projectId, stage: 'CHARACTER_IMAGE', usage: res.usage });

      await prisma.characterOption.update({
        where: { id: characterId },
        data: { imageKey: key, status: 'READY', errorLog: null },
      });
      await publishEvent({
        projectId,
        type: 'CHARACTER_UPDATED',
        entityId: characterId,
        status: 'READY',
        message: `Portrait de "${char.name}" généré.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.characterOption.update({
        where: { id: characterId },
        data: { status: 'FAILED', errorLog: message },
      });
      await publishEvent({
        projectId,
        type: 'CHARACTER_UPDATED',
        entityId: characterId,
        status: 'FAILED',
        message,
      });
    }
  }

  async handleDraftCharacterSheetPrompt(
    projectId: string,
    mode: CharacterSheetMode,
    characterStyleId?: CharacterStyleId,
    scenicBackdrop?: boolean,
  ): Promise<void> {
    const project = await prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      include: {
        scenes: { orderBy: { order: 'asc' } },
        characters: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }] },
      },
    });
    if (!project.fullScript || !project.visualBible) {
      throw new Error('Scénario et Visual Bible requis avant de générer le prompt de planche.');
    }

    const { routing } = await resolveProjectRouting(projectId);
    const scriptProvider = this.registry.getScript(routing.script.provider);
    const apiKey = await getDecryptedProviderKey(routing.script.provider);
    const resolvedStyle = effectiveStyleId(
      characterStyleId || project.characterStyleId,
      project.scenes.map((s) => s.imagePrompt),
    );

    const expectedNames = Array.from(
      new Set(
        project.scenes.flatMap((s) => {
          const arr = Array.isArray(s.charactersInScene) ? (s.charactersInScene as string[]) : [];
          const dlgs = Array.isArray(s.dialogues)
            ? (s.dialogues as unknown as DialogueLine[]).map((d) => d.speaker)
            : [];
          return [...arr, ...dlgs].map((n) => n?.trim()).filter(Boolean);
        }),
      ),
    );

    const selectedChars = project.characters.filter((c) => c.isSelected);
    const sheetChars = (selectedChars.length > 0 ? selectedChars : project.characters).slice(
      0,
      isDialogueScenesFormat(project.projectFormat) ? DIALOGUE_SCENES_FORMAT.maxCharacters : 3,
    );

    try {
      const res = await scriptProvider.draftCharacterSheetPrompt(
        {
          title: project.title,
          fullScript: project.fullScript,
          visualBible: project.visualBible as VisualBible,
          mode,
          characterStyleId: resolvedStyle,
          customStylePrompt: project.customStylePrompt || undefined,
          scenicBackdrop: Boolean(scenicBackdrop),
          expectedCharacterNames: expectedNames,
          characterSpecs: sheetChars.map((c) => ({
            name: c.name,
            role: c.role || undefined,
            visualDescriptionEn: c.visualDescriptionEn,
            consistencyTokensEn: c.consistencyTokensEn,
            isPrimary: c.isPrimary,
          })),
          signaturePropEn: isDialogueScenesFormat(project.projectFormat)
            ? undefined
            : project.signaturePropEn || undefined,
        },
        { apiKey, model: routing.script.model },
      );

      await recordJobLog({ projectId, stage: 'CHARACTER_SHEET_PROMPT', usage: res.usage });

      await prisma.project.update({
        where: { id: projectId },
        data: {
          characterSheetMode: mode,
          characterSheetPrompt: res.data.prompt,
          characterSheetStatus: 'DRAFT_READY',
          errorMessage: null,
        },
      });

      await publishEvent({
        projectId,
        type: 'PROJECT_UPDATED',
        stage: 'CHARACTERS',
        message: 'Prompt de Planche Personnages pré-rempli ! Vous pouvez l’éditer puis générer la planche.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.project.update({
        where: { id: projectId },
        data: { characterSheetStatus: 'FAILED', errorMessage: message },
      });
      await publishEvent({ projectId, type: 'ERROR', stage: 'CHARACTERS', message });
      throw err;
    }
  }

  async handleGenerateCharacterSheet(projectId: string): Promise<void> {
    const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    if (!project.characterSheetPrompt?.trim()) {
      throw new Error('Prompt de Planche Personnages manquant.');
    }

    const { routing } = await resolveProjectRouting(projectId);
    const imageProvider = this.registry.getImage(routing.image.provider);
    const apiKey = await getDecryptedProviderKey(routing.image.provider);

    try {
      // Send the user's exact/edited sheet prompt cleanly (ASCII-safe)
      const cleanPrompt = stripFrenchAccents(project.characterSheetPrompt.trim());
      const res = await imageProvider.generateImage(
        {
          prompt: cleanPrompt,
          aspectRatio: '9:16',
        },
        { apiKey, model: routing.image.model },
      );

      const key = `projects/${projectId}/characters/sheet-${Date.now()}.${res.data.extension}`;
      await this.storage.uploadBuffer(key, res.data.buffer, res.data.mimeType);
      await recordJobLog({ projectId, stage: 'CHARACTER_SHEET_IMAGE', usage: res.usage });

      await prisma.project.update({
        where: { id: projectId },
        data: {
          characterSheetImageKey: key,
          characterSheetStatus: 'READY',
          status: 'CHARACTERS_READY',
          errorMessage: null,
        },
      });

      await publishEvent({
        projectId,
        type: 'PROJECT_UPDATED',
        stage: 'CHARACTERS',
        status: 'CHARACTERS_READY',
        message: 'Planche Personnages 9:16 prête ! Validez-la pour passer aux scènes.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.project.update({
        where: { id: projectId },
        data: { characterSheetStatus: 'FAILED', errorMessage: message },
      });
      await publishEvent({ projectId, type: 'ERROR', stage: 'CHARACTERS', message });
      throw err;
    }
  }

  async handleGenerateProjectImagesOrdered(projectId: string, sceneIds: string[]): Promise<void> {
    const [project, allScenes] = await Promise.all([
      prisma.project.findUniqueOrThrow({ where: { id: projectId } }),
      prisma.scene.findMany({ where: { projectId }, orderBy: { order: 'asc' } }),
    ]);
    const totalScenes = allScenes.length;
    const scenes = allScenes.filter((s) => sceneIds.includes(s.id));

    for (const scene of scenes) {
      try {
        // Closed-loop TikTok retention rule: last scene image = exact copy of Scene 1!
        if (project.closedLoopEnding && totalScenes >= 2 && scene.order === totalScenes) {
          const freshFirst = await prisma.scene.findFirst({ where: { projectId, order: 1 } });
          if (freshFirst?.imageKey) {
            await prisma.scene.update({
              where: { id: scene.id },
              data: { imageKey: freshFirst.imageKey, status: 'IMAGE_READY', errorLog: null },
            });
            await publishEvent({
              projectId,
              type: 'SCENE_UPDATED',
              stage: 'SCENES',
              entityId: scene.id,
              status: 'IMAGE_READY',
              progressPct: 100,
              message: `Boucle fermée : Scène ${scene.order} copiée depuis Scène 1 (0 $).`,
            });
            continue;
          }
        }
        await this.handleGenerateSceneImage(projectId, scene.id);
      } catch (err) {
        console.error(
          `[ImagesOrdered] Scene ${scene.order} failed, continuing next scenes:`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  }

  async handleGenerateSceneImage(projectId: string, sceneId: string): Promise<void> {
    const [project, scene] = await Promise.all([
      prisma.project.findUniqueOrThrow({
        where: { id: projectId },
        include: {
          characters: { where: { isSelected: true }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }] },
          scenes: { select: { imagePrompt: true } },
        },
      }),
      prisma.scene.findUniqueOrThrow({ where: { id: sceneId } }),
    ]);

    const { routing } = await resolveProjectRouting(projectId);
    const imageProvider = this.registry.getImage(routing.image.provider);
    const apiKey = await getDecryptedProviderKey(routing.image.provider);

    const sceneCharNames = Array.isArray(scene.charactersInScene)
      ? (scene.charactersInScene as string[]).map((n) => n.toLowerCase().trim())
      : [];

    const useUnifiedSheet =
      Boolean(project.characterSheetImageKey) &&
      project.characterSheetMode !== 'INDIVIDUAL_PORTRAITS';

    const stylePreset = getCharacterStylePreset(
      effectiveStyleId(project.characterStyleId, (project.scenes || []).map((s) => s.imagePrompt)),
    );
    const activeArtDirection =
      project.characterStyleId === 'CUSTOM_STYLE' && project.customStylePrompt?.trim()
        ? project.customStylePrompt.trim()
        : stylePreset.artDirectionEn;

    const referenceImages: ReferenceImageInput[] = [];
    let combinedTokens = '';
    let scenePromptToSend = scene.imagePrompt;
    let hasSheetRef = false;
    let hasPrevShotRef = false;

    if (routing.render.useCharacterReference) {
      if (useUnifiedSheet && project.characterSheetImageKey) {
        try {
          const sheetBuf = await this.storage.downloadBuffer(project.characterSheetImageKey);
          const orderedSheetChars = project.characters.slice(
            0,
            isDialogueScenesFormat(project.projectFormat) ? DIALOGUE_SCENES_FORMAT.maxCharacters : 3,
          );
          const slotNames =
            orderedSheetChars.length >= 5
              ? ['Far left', 'Left of center', 'Center', 'Right of center', 'Far right']
              : orderedSheetChars.length === 4
                ? ['Far left', 'Left of center', 'Right of center', 'Far right']
                : ['Far left', 'Center', 'Far right'];
          const slotDesc =
            orderedSheetChars.length > 0
              ? orderedSheetChars
                  .map((c, idx) => {
                    const slot = slotNames[idx] || 'Far right';
                    return `${slot} = "${c.name}" (${c.consistencyTokensEn})`;
                  })
                  .join('; ')
              : 'characters standing left to right';
          const requiredCharsText =
            sceneCharNames.length > 0 ? sceneCharNames.join(', ') : 'only the scene characters';
          const matchedChars =
            sceneCharNames.length > 0
              ? project.characters.filter((c) =>
                  sceneCharNames.some(
                    (name) => c.name.toLowerCase().includes(name) || name.includes(c.name.toLowerCase()),
                  ),
                )
              : orderedSheetChars;
          if (matchedChars.length > 0) {
            combinedTokens = matchedChars.map((c) => `${c.name}: ${c.consistencyTokensEn}`).join(' | ');
          }

          referenceImages.push({
            label: `Master Character Reference Sheet (${Math.max(orderedSheetChars.length, 1)} positions left-to-right: ${slotDesc}). STRICTLY depict EVERY character listed for this scene (${requiredCharsText}) matching their exact slot face and outfit, and omit anyone not in this scene`,
            buffer: sheetBuf,
            mimeType: project.characterSheetImageKey.endsWith('.jpg') ? 'image/jpeg' : 'image/png',
          });
          hasSheetRef = true;
        } catch {
          // fall through cleanly
        }
      } else {
        let matchedChars =
          sceneCharNames.length > 0
            ? project.characters.filter((c) =>
                sceneCharNames.some(
                  (name) => c.name.toLowerCase().includes(name) || name.includes(c.name.toLowerCase()),
                ),
              )
            : [];

        if (matchedChars.length === 0 && project.characters.length > 0) {
          matchedChars = [project.characters[0]];
        }

        combinedTokens = matchedChars.map((c) => `${c.name}: ${c.consistencyTokensEn}`).join(' | ');

        for (const char of matchedChars.slice(0, 4)) {
          if (!char.imageKey) continue;
          try {
            const buf = await this.storage.downloadBuffer(char.imageKey);
            referenceImages.push({
              label: `Character "${char.name}" (${char.role}): ${char.consistencyTokensEn}`,
              buffer: buf,
              mimeType: char.imageKey.endsWith('.jpg') ? 'image/jpeg' : 'image/png',
            });
          } catch {
            // ignore missing ref
          }
        }
      }

      // Shot-to-shot visual continuity: attach previous scene image (or parent episode final shot for Part 2 Scene 1)
      if (scene.continueFromPrevious && referenceImages.length < 5) {
        const prevScene =
          scene.order > 1
            ? await prisma.scene.findFirst({ where: { projectId, order: scene.order - 1 } })
            : project.parentProjectId
              ? await prisma.scene.findFirst({
                  where: { projectId: project.parentProjectId },
                  orderBy: { order: 'desc' },
                })
              : null;
        if (prevScene?.imageKey) {
          try {
            const prevBuf = await this.storage.downloadBuffer(prevScene.imageKey);
            referenceImages.push({
              label:
                scene.order === 1
                  ? 'Final shot of Part 1 (continue directly from this exact ending pose, bandages/prop/state, and location)'
                  : 'Immediately preceding shot (keep exact same location, weather, lighting, vehicle/room scale, and exact current outfit color & mud/cleanliness state)',
              buffer: prevBuf,
              mimeType: prevScene.imageKey.endsWith('.jpg') ? 'image/jpeg' : 'image/png',
            });
            hasPrevShotRef = true;
          } catch {
            // ignore missing previous image
          }
        }
      }

      const stateOverrideDirective = scene.characterStateOverrideEn?.trim()
        ? ` MANDATORY SCENE PHYSICAL/OUTFIT STATE OVERRIDE (apply only for this shot while keeping exact face/identity): ${stripFrenchAccents(scene.characterStateOverrideEn)}.`
        : '';
      // Scènes dialoguées : tous les interlocuteurs visibles dès l'image de départ, le clip part d'elle.
      const shotFramingHint = isDialogueScenesFormat(project.projectFormat)
        ? ` Framing: medium shot with every character of this scene visible, faces large and readable in the upper-middle of the frame, mid-action.${scene.startStateEn ? ` Starting state: ${stripFrenchAccents(scene.startStateEn)}.` : ''}`
        : scene.shotType === 'ACTION_INSERT'
          ? ' Framing: close-up action insert focusing on hands, object, receipt, or forehead detail in context.'
          : scene.shotType === 'TWO_SHOT'
            ? ' Framing: medium two-shot showing both characters interacting with clear 15% headroom.'
            : scene.shotType === 'MCU_SPEAKER'
              ? ' Framing: medium close-up (chest up) focused on the speaking character with 15% headroom.'
              : '';

      if (hasSheetRef) {
        const presentNames = Array.isArray(scene.charactersInScene)
          ? (scene.charactersInScene as string[]).map(stripFrenchAccents).join(', ')
          : '';
        const prevIdx = referenceImages.length - 1;
        const continuityDirective = hasPrevShotRef
          ? ` Maintain strict direct shot-to-shot continuity with <IMAGE_${prevIdx}> (keep the exact same background setting, weather, time of day, vehicle/furniture scale, and keep every character's exact outfit color and physical condition unchanged from <IMAGE_${prevIdx}>).`
          : '';
        scenePromptToSend = `Using ONLY the named characters needed for this shot with their exact faces, fruit/skin anatomy, crowns/headwear, and signature outfits from <IMAGE_0>, create scene ${scene.order} (single coherent camera viewpoint, vertical 9:16, 15% headroom above heads/crowns, no text). ${presentNames ? `Characters visible in this frame ONLY: ${presentNames}. ` : ''}${stateOverrideDirective}${shotFramingHint}${continuityDirective} Action & framing: ${stripFrenchAccents(scene.imagePrompt)}. Realistic 1:1 scale for any car/door/bench relative to the characters, sharp expressive faces, no text, no numbers.`;
      } else if (stateOverrideDirective || shotFramingHint) {
        scenePromptToSend = `${stripFrenchAccents(scene.imagePrompt)}.${stateOverrideDirective}${shotFramingHint}`;
      }
    }

    // Only pass signaturePropEn when the primary character is present in this scene (prevents teleporting the protagonist's prop into scenes where they aren't present!)
    const primaryChar = project.characters.find((c) => c.isPrimary) || project.characters[0];
    const isPrimaryInScene =
      sceneCharNames.length === 0 ||
      !primaryChar ||
      sceneCharNames.some(
        (n) => primaryChar.name.toLowerCase().includes(n) || n.includes(primaryChar.name.toLowerCase()),
      );

    try {
      const res = await imageProvider.generateImage(
        {
          prompt: scenePromptToSend,
          visualBible: (project.visualBible as VisualBible) || undefined,
          artDirectionOverrideEn: activeArtDirection || undefined,
          characterTokens: combinedTokens || undefined,
          // Scènes dialoguées : les objets viennent de l'état de début de chaque scène.
          signaturePropEn:
            !isDialogueScenesFormat(project.projectFormat) && isPrimaryInScene
              ? project.signaturePropEn || undefined
              : undefined,
          referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
          aspectRatio: '9:16',
        },
        { apiKey, model: routing.image.model },
      );

      const key = `projects/${projectId}/scenes/${scene.order}/image-${Date.now()}.${res.data.extension}`;
      await this.storage.uploadBuffer(key, res.data.buffer, res.data.mimeType);
      await recordJobLog({ projectId, sceneId, stage: 'IMAGE', usage: res.usage });

      await prisma.scene.update({
        where: { id: sceneId },
        data: { imageKey: key, status: 'IMAGE_READY', errorLog: null },
      });

      const allScenes = await prisma.scene.findMany({ where: { projectId } });
      const readyCount = allScenes.filter((s) => Boolean(s.imageKey)).length;
      const pct = Math.round((readyCount / Math.max(allScenes.length, 1)) * 100);

      if (readyCount === allScenes.length) {
        await prisma.project.update({
          where: { id: projectId },
          data: { status: 'IMAGES_READY', progressPct: 100 },
        });
      } else {
        await prisma.project.update({
          where: { id: projectId },
          data: { progressPct: pct },
        });
      }

      await publishEvent({
        projectId,
        type: 'SCENE_UPDATED',
        stage: 'SCENES',
        entityId: sceneId,
        status: 'IMAGE_READY',
        progressPct: pct,
        message: `Image scène ${scene.order}/${allScenes.length} prête${referenceImages.length > 1 ? ` (${referenceImages.length} refs)` : ''}.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.scene.update({
        where: { id: sceneId },
        data: { status: 'FAILED', errorLog: message },
      });
      await publishEvent({
        projectId,
        type: 'SCENE_UPDATED',
        stage: 'SCENES',
        entityId: sceneId,
        status: 'FAILED',
        message: `Échec image scène ${scene.order}: ${message}`,
      });
      throw err;
    }
  }

  private async synthesizeWithVoiceRouting(params: {
    text: string;
    voice: string;
    rate?: string;
    emotion?: string;
    routingTtsProvider: string;
    routingTtsModel?: string;
  }) {
    const rawVoice = params.voice?.trim() || 'fr-FR-HenriNeural';
    const isGeminiVoice = rawVoice.startsWith('gemini:');
    const isElevenVoice = rawVoice.startsWith('elevenlabs:');
    const desiredProvider = isGeminiVoice
      ? 'google'
      : isElevenVoice
        ? 'elevenlabs'
        : params.routingTtsProvider || 'edge-tts';

    const fallbackEdgeVoice = (): string => {
      const lower = rawVoice.toLowerCase();
      if (
        lower.includes('eloise') ||
        lower.includes('leda') ||
        lower.includes('aoede') ||
        lower.includes('kore') ||
        lower.includes('zephyr') ||
        lower.includes('exavit') ||
        lower.includes('21m00') ||
        lower.includes('xb0fdu') ||
        lower.includes('sarah') ||
        lower.includes('rachel')
      ) {
        return 'fr-FR-EloiseNeural';
      }
      if (lower.includes('denise') || lower.includes('vivienne')) {
        return rawVoice;
      }
      return lower.includes('neural') ? rawVoice : 'fr-FR-HenriNeural';
    };

    if (desiredProvider === 'google' || desiredProvider === 'elevenlabs') {
      try {
        const apiKey = await getDecryptedProviderKey(desiredProvider);
        const provider = this.registry.getTTS(desiredProvider);
        const model =
          desiredProvider === 'google'
            ? params.routingTtsProvider === 'google' && params.routingTtsModel
              ? params.routingTtsModel
              : 'gemini-2.5-flash-preview-tts'
            : params.routingTtsProvider === 'elevenlabs' && params.routingTtsModel
              ? params.routingTtsModel
              : 'eleven_multilingual_v2';

        return await provider.synthesizeSpeech(
          {
            text: params.text,
            voice: rawVoice,
            rate: params.rate,
            emotion: params.emotion,
          },
          { apiKey, model },
        );
      } catch (err) {
        console.warn(
          `[TTS Routing] Provider "${desiredProvider}" indisponible pour "${rawVoice}" (${err instanceof Error ? err.message : err}), repli gratuit Edge-TTS.`,
        );
      }
    }

    const edgeProvider = this.registry.getTTS('edge-tts');
    return edgeProvider.synthesizeSpeech(
      {
        text: params.text,
        voice: fallbackEdgeVoice(),
        rate: params.rate,
        emotion: params.emotion,
      },
      {},
    );
  }

  async handlePreviewCharacterVoice(
    projectId: string,
    characterId: string,
    sampleText?: string,
  ): Promise<void> {
    const [char, { routing }] = await Promise.all([
      prisma.characterOption.findUniqueOrThrow({ where: { id: characterId } }),
      resolveProjectRouting(projectId),
    ]);

    const phrase =
      sampleText?.trim() ||
      `Bonjour, je suis ${char.name}. Voici ma voix pour notre prochaine histoire !`;

    const res = await this.synthesizeWithVoiceRouting({
      text: phrase,
      voice: char.voiceId || routing.tts.voice || 'fr-FR-HenriNeural',
      rate: routing.tts.rate || '+5%',
      emotion: char.vocalProfileEn || 'expressive and clear',
      routingTtsProvider: routing.tts.provider,
      routingTtsModel: (routing.tts as { model?: string }).model,
    });

    const key = `projects/${projectId}/characters/${characterId}-voice-preview-${Date.now()}.${res.data.extension}`;
    await this.storage.uploadBuffer(key, res.data.buffer, res.data.mimeType);
    await recordJobLog({ projectId, stage: 'TTS_PREVIEW', usage: res.usage });

    await prisma.characterOption.update({
      where: { id: characterId },
      data: { voiceSampleKey: key },
    });

    await publishEvent({
      projectId,
      type: 'CHARACTER_UPDATED',
      entityId: characterId,
      status: 'VOICE_PREVIEW_READY',
      message: `Aperçu vocal de "${char.name}" prêt (${(res.data.durationMs / 1000).toFixed(1)}s).`,
    });
  }

  async handleSynthesizeProjectAudio(projectId: string): Promise<void> {
    const [project, { routing }] = await Promise.all([
      prisma.project.findUniqueOrThrow({
        where: { id: projectId },
        include: {
          characters: true,
          scenes: { orderBy: { order: 'asc' } },
        },
      }),
      resolveProjectRouting(projectId),
    ]);

    // Les scènes dialoguées gardent les voix tournées avec le clip.
    if (isDialogueScenesFormat(project.projectFormat)) return;

    const defaultVoice = routing.tts.voice || 'fr-FR-HenriNeural';
    const rate = routing.tts.rate || '+5%';
    const isMultiVoice =
      project.audioMode === 'MULTI_VOICE_TTS' ||
      project.audioMode === 'HYBRID_LIPSYNC_TTS' ||
      project.projectFormat === 'ANIMATED_SHORT';

    const voiceLookup = (speaker: string): string => {
      const norm = speaker.toLowerCase().trim();
      const match = project.characters.find(
        (c) => c.name.toLowerCase().includes(norm) || norm.includes(c.name.toLowerCase()),
      );
      return match?.voiceId || defaultVoice;
    };

    for (const scene of project.scenes) {
      if (scene.audioKey && scene.audioDurationMs) continue;
      if (
        (project.audioMode === 'NATIVE_VIDEO' || project.audioMode === 'NATIVE_LIPSYNC_STS') &&
        scene.videoMode !== 'KEN_BURNS'
      ) {
        continue;
      }

      const dialogues = Array.isArray(scene.dialogues)
        ? (scene.dialogues as unknown as DialogueLine[]).filter((d) => d.line_fr?.trim())
        : [];

      if (isMultiVoice && dialogues.length > 1) {
        // Multi-voice dialogue synthesis: synthesize each speaker line with their own voice & concat with 150ms natural pauses
        const workDir = mkdtempSync(join(tmpdir(), `virale-mv-${scene.order}-`));
        try {
          const lineFiles: string[] = [];
          const combinedWords: WordTimestamp[] = [];
          let offsetMs = 0;
          let totalChars = 0;
          let totalCost = 0;
          const usedProviders = new Set<string>();
          const startedAt = Date.now();

          const pausePath = join(workDir, 'pause.wav');
          await execFileAsync('ffmpeg', [
            '-y',
            '-f',
            'lavfi',
            '-i',
            'anullsrc=r=48000:cl=stereo',
            '-t',
            '0.15',
            pausePath,
          ]);

          for (let li = 0; li < dialogues.length; li++) {
            const line = dialogues[li];
            const voice = voiceLookup(line.speaker);
            const seg = await this.synthesizeWithVoiceRouting({
              text: line.line_fr.trim(),
              voice,
              rate,
              emotion: line.emotion,
              routingTtsProvider: routing.tts.provider,
              routingTtsModel: (routing.tts as { model?: string }).model,
            });
            totalChars += line.line_fr.length;
            totalCost += seg.usage.costUsd || 0;
            usedProviders.add(seg.usage.provider);

            const rawMp3 = join(workDir, `line_${li}.${seg.data.extension}`);
            const normWav = join(workDir, `line_${li}.wav`);
            writeFileSync(rawMp3, seg.data.buffer);
            await execFileAsync('ffmpeg', ['-y', '-i', rawMp3, '-ar', '48000', '-ac', '2', normWav]);
            lineFiles.push(normWav);

            for (const w of seg.data.words) {
              combinedWords.push({
                word: w.word,
                startMs: offsetMs + w.startMs,
                endMs: offsetMs + w.endMs,
              });
            }
            offsetMs += seg.data.durationMs;

            if (li < dialogues.length - 1) {
              lineFiles.push(pausePath);
              offsetMs += 150;
            }
          }

          const listFile = join(workDir, 'list.txt');
          writeFileSync(
            listFile,
            lineFiles.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'),
          );
          const mergedMp3 = join(workDir, 'scene_merged.mp3');
          await execFileAsync('ffmpeg', [
            '-y',
            '-f',
            'concat',
            '-safe',
            '0',
            '-i',
            listFile,
            '-c:a',
            'libmp3lame',
            '-b:a',
            '192k',
            mergedMp3,
          ]);

          const finalDurMs = await probeMediaDurationMs(mergedMp3);
          const key = `projects/${projectId}/scenes/${scene.order}/audio-mv-${Date.now()}.mp3`;
          await this.storage.uploadBuffer(key, readFileSync(mergedMp3), 'audio/mpeg');
          await recordJobLog({
            projectId,
            sceneId: scene.id,
            stage: 'TTS_MULTI_VOICE',
            usage: {
              provider: Array.from(usedProviders).join('+') || routing.tts.provider,
              model: 'multi-voice-cast',
              audioCharacters: totalChars,
              costUsd: Math.round(totalCost * 10000) / 10000,
              durationMs: Date.now() - startedAt,
            },
          });

          await prisma.scene.update({
            where: { id: scene.id },
            data: {
              audioKey: key,
              audioDurationMs: finalDurMs,
              wordTimestamps: combinedWords,
            },
          });

          await publishEvent({
            projectId,
            type: 'SCENE_UPDATED',
            entityId: scene.id,
            message: `Dialogues multi-voix scène ${scene.order}/${project.scenes.length} prêts (${(finalDurMs / 1000).toFixed(1)}s).`,
          });
        } finally {
          rmSync(workDir, { recursive: true, force: true });
        }
      } else {
        const chosenVoice =
          isMultiVoice && dialogues.length === 1 ? voiceLookup(dialogues[0].speaker) : defaultVoice;
        const textToSpeak = dialogues.length === 1 ? dialogues[0].line_fr.trim() : scene.narrationText;
        const emotion = dialogues.length === 1 ? dialogues[0].emotion : undefined;

        const res = await this.synthesizeWithVoiceRouting({
          text: textToSpeak,
          voice: chosenVoice,
          rate,
          emotion,
          routingTtsProvider: routing.tts.provider,
          routingTtsModel: (routing.tts as { model?: string }).model,
        });

        const key = `projects/${projectId}/scenes/${scene.order}/audio-${Date.now()}.${res.data.extension}`;
        await this.storage.uploadBuffer(key, res.data.buffer, res.data.mimeType);
        await recordJobLog({ projectId, sceneId: scene.id, stage: 'TTS', usage: res.usage });

        await prisma.scene.update({
          where: { id: scene.id },
          data: {
            audioKey: key,
            audioDurationMs: res.data.durationMs,
            wordTimestamps: res.data.words,
          },
        });

        await publishEvent({
          projectId,
          type: 'SCENE_UPDATED',
          entityId: scene.id,
          message: `Voix off scène ${scene.order}/${project.scenes.length} prête (${(res.data.durationMs / 1000).toFixed(1)}s).`,
        });
      }
    }
  }

  /**
   * Clips dialogués raccordés : un par un, chacun partant de la fin du précédent.
   * Si un clip échoue, les suivants qui en dépendent ne sont pas lancés (ni payés).
   */
  async handleAnimateDialogueChain(projectId: string, sceneIds: string[]): Promise<void> {
    const scenes = await prisma.scene.findMany({
      where: { projectId, id: { in: sceneIds } },
      orderBy: { order: 'asc' },
    });
    const failed = new Set<number>();
    for (const scene of scenes) {
      if (scene.continueFromPrevious && !scene.cardTextFr?.trim() && failed.has(scene.order - 1)) {
        const message = `Non lancé : le clip de la scène ${scene.order - 1} a échoué et celui-ci doit s’y raccorder.`;
        failed.add(scene.order);
        await prisma.scene.update({ where: { id: scene.id }, data: { status: 'FAILED', errorLog: message } });
        await publishEvent({
          projectId,
          type: 'SCENE_UPDATED',
          stage: 'VIDEOS',
          entityId: scene.id,
          status: 'FAILED',
          message,
        });
        continue;
      }
      await this.handleAnimateScene(projectId, scene.id);
      const after = await prisma.scene.findUnique({ where: { id: scene.id } });
      if (after?.status !== 'VIDEO_READY') failed.add(scene.order);
    }
  }

  async handleAnimateScene(projectId: string, sceneId: string): Promise<void> {
    const [project, scene] = await Promise.all([
      prisma.project.findUniqueOrThrow({
        where: { id: projectId },
        include: { characters: true },
      }),
      prisma.scene.findUniqueOrThrow({ where: { id: sceneId } }),
    ]);
    if (isDialogueScenesFormat(project.projectFormat)) {
      await animateDialogueScene({ registry: this.registry, storage: this.storage }, projectId, sceneId);
      return;
    }
    if (!scene.imageKey) {
      throw new Error(`Scène ${scene.order} sans image.`);
    }

    const { routing } = await resolveProjectRouting(projectId);
    const imageBuffer = await this.storage.downloadBuffer(scene.imageKey);
    const imageMimeType = scene.imageKey.endsWith('.jpg') ? 'image/jpeg' : 'image/png';
    const dialogues = Array.isArray(scene.dialogues)
      ? (scene.dialogues as unknown as DialogueLine[])
      : [];
    const rawVisibleChars = Array.isArray(scene.charactersInScene)
      ? (scene.charactersInScene as string[])
      : [];
    const targetDurationSec = scene.audioDurationMs
      ? Math.max(3, Math.min(8, Math.ceil(scene.audioDurationMs / 1000)))
      : Math.max(3, Math.min(8, Math.round(scene.estimatedDurationSec || 4)));

    const speakerVocalProfiles: Record<string, string> = {};
    for (const c of project.characters) {
      if (c.vocalProfileEn?.trim()) {
        speakerVocalProfiles[c.name] = c.vocalProfileEn.trim();
      }
    }

    // Guard against Closed-Loop image mismatch: if this scene reuses Scene 1's image, only animate characters actually present in Scene 1!
    let effectiveMotionPrompt = scene.motionPrompt;
    let effectiveVisibleChars = rawVisibleChars;
    let effectiveDialogues = dialogues;
    if (scene.order > 1) {
      const firstScene = await prisma.scene.findFirst({ where: { projectId, order: 1 } });
      if (firstScene?.imageKey && firstScene.imageKey === scene.imageKey) {
        const scene1Chars = Array.isArray(firstScene.charactersInScene)
          ? (firstScene.charactersInScene as string[])
          : [];
        effectiveVisibleChars = scene1Chars;
        effectiveMotionPrompt =
          firstScene.motionPrompt ||
          'Slow subtle push-in keeping the character centered in the exact starting scene, expressive emotion, no camera cuts';
        if (scene1Chars.length > 0 && dialogues.length > 0) {
          // Keep only lines spoken by characters actually visible in Scene 1's image to prevent morphing absent characters into the frame!
          effectiveDialogues = dialogues.filter((d) =>
            scene1Chars.some(
              (c) =>
                c.toLowerCase().includes(d.speaker.toLowerCase()) ||
                d.speaker.toLowerCase().includes(c.toLowerCase()),
            ),
          );
        }
      }
    }

    const primaryProvider =
      scene.videoMode === 'KEN_BURNS' ? 'ffmpeg-ken-burns' : routing.video.provider;
    const fallbackProvider = scene.videoMode === 'KEN_BURNS' ? null : routing.video.fallback;
    const generateNativeAudio =
      project.audioMode === 'NATIVE_VIDEO' ||
      project.audioMode === 'NATIVE_LIPSYNC_STS' ||
      project.audioMode === 'HYBRID_LIPSYNC_TTS';
    const qaEnabled = project.qaEnabled !== false && scene.videoMode !== 'KEN_BURNS';
    const maxAutoRetries = qaEnabled ? Math.max(0, Math.min(2, project.qaMaxAutoRetries ?? 1)) : 0;
    const qaBudgetUsd = project.qaBudgetUsd ?? 1.5;
    const qaMinScore = project.qaMinScore ?? 7.0;

    try {
      let qaFeedbackHintEn: string | undefined;
      let attempts = 0;
      let bestResult: Awaited<ReturnType<IVideoProvider['animateScene']>> | null = null;
      let bestUsedFallback = false;
      let bestQa: Awaited<ReturnType<typeof evaluateGeneratedClipQa>> | null = null;

      while (attempts <= maxAutoRetries) {
        attempts += 1;
        const { result, usedFallback } = await this.registry.executeWithFallback({
          primaryName: primaryProvider,
          fallbackName: fallbackProvider,
          execute: async (providerName) => {
            const provider = this.registry.getVideo(providerName);
            const apiKey =
              providerName === 'ffmpeg-ken-burns' ? undefined : await getDecryptedProviderKey(providerName);
            return provider.animateScene(
              {
                imageBuffer,
                imageMimeType,
                motionPrompt: effectiveMotionPrompt,
                durationSec: targetDurationSec,
                aspectRatio: '9:16',
                resolution: (project.videoResolution === '480p' ? '480p' : '720p') as VideoResolution,
                sceneIndex: scene.order,
                visibleCharacters: effectiveVisibleChars,
                speakerVocalProfiles:
                  Object.keys(speakerVocalProfiles).length > 0 ? speakerVocalProfiles : undefined,
                dialogues: effectiveDialogues,
                sfxEn: scene.sfxEn || undefined,
                generateNativeAudio,
                qaFeedbackHintEn,
              },
              {
                apiKey,
                model: providerName === routing.video.provider ? routing.video.model : undefined,
              },
            );
          },
          onFallback: (err, fb) => {
            console.warn(
              `[Video Fallback] Scène ${scene.order}: ${primaryProvider} a échoué (${err instanceof Error ? err.message : err}), bascule vers ${fb}`,
            );
          },
        });

        await recordJobLog({
          projectId,
          sceneId,
          stage: 'VIDEO',
          usage: result.usage,
          status: usedFallback ? 'FALLBACK' : 'SUCCESS',
        });

        if (usedFallback || !qaEnabled) {
          bestResult = result;
          bestUsedFallback = usedFallback;
          break;
        }

        const xaiKey = await getDecryptedProviderKey('xai').catch(() => undefined);
        const qaRes = await evaluateGeneratedClipQa({
          videoBuffer: result.data.buffer,
          startingImageBuffer: imageBuffer,
          sceneOrder: scene.order,
          imagePrompt: scene.imagePrompt,
          motionPrompt: effectiveMotionPrompt,
          visibleCharacters: effectiveVisibleChars,
          dialogues: effectiveDialogues,
          expectNativeSpeech: generateNativeAudio,
          minScore: qaMinScore,
          xaiApiKey: xaiKey,
        });

        if (qaRes.costUsd > 0) {
          await recordJobLog({
            projectId,
            sceneId,
            stage: 'VIDEO_QA',
            usage: {
              provider: 'xai',
              model: qaRes.modelUsed,
              costUsd: qaRes.costUsd,
              durationMs: qaRes.durationMs,
            },
          });
        }

        if (!bestResult || !bestQa || qaRes.score >= bestQa.score) {
          bestResult = result;
          bestUsedFallback = usedFallback;
          bestQa = qaRes;
        }

        if (qaRes.passed || attempts > maxAutoRetries) {
          break;
        }

        // Le budget QA ne concerne que les relances : la première prise de chaque scène n'y compte pas.
        const videoLogs = await prisma.jobLog.findMany({
          where: { projectId, stage: 'VIDEO' },
          orderBy: { createdAt: 'asc' },
          select: { sceneId: true, costUsd: true },
        });
        const spentSoFar = retrySpendUsd(videoLogs);
        if (spentSoFar + (result.usage.costUsd || 0.25) > qaBudgetUsd) {
          console.warn(
            `[ClipQA] Scène ${scene.order}: score=${qaRes.score} (< ${qaMinScore}) mais budget QA (${spentSoFar.toFixed(2)}\$/${qaBudgetUsd.toFixed(2)}\$) atteint, conservation du clip.`,
          );
          break;
        }

        qaFeedbackHintEn = qaRes.retryHintEn || qaRes.issues.join('; ');
        await publishEvent({
          projectId,
          type: 'SCENE_UPDATED',
          stage: 'VIDEOS',
          entityId: sceneId,
          status: 'GENERATING',
          message: `QA scène ${scene.order}: score ${qaRes.score.toFixed(1)}/10 (${qaRes.issues[0] || 'imperfection'}), régénération ciblée...`,
        });
      }

      if (!bestResult) {
        throw new Error(`Aucun résultat vidéo produit pour la scène ${scene.order}.`);
      }

      const key = `projects/${projectId}/scenes/${scene.order}/video-${Date.now()}.${bestResult.data.extension}`;
      await this.storage.uploadBuffer(key, bestResult.data.buffer, bestResult.data.mimeType);

      const finalQaStatus = bestQa ? (bestQa.passed ? 'PASSED' : 'WARN') : 'SKIPPED';
      await prisma.scene.update({
        where: { id: sceneId },
        data: {
          videoKey: key,
          ...(bestUsedFallback ? { videoMode: 'KEN_BURNS' } : {}),
          status: 'VIDEO_READY',
          qaStatus: finalQaStatus,
          qaScore: bestQa ? bestQa.score : null,
          qaIssues: bestQa ? (bestQa.issues as unknown as object) : undefined,
          videoAttempts: attempts,
          errorLog: null,
        },
      });

      const allScenes = await prisma.scene.findMany({ where: { projectId } });
      const readyCount = allScenes.filter((s) => Boolean(s.videoKey)).length;
      const pct = Math.round((readyCount / Math.max(allScenes.length, 1)) * 100);

      if (readyCount === allScenes.length) {
        await prisma.project.update({
          where: { id: projectId },
          data: { status: 'VIDEOS_READY', progressPct: 100 },
        });
      } else {
        await prisma.project.update({
          where: { id: projectId },
          data: { progressPct: pct },
        });
      }

      await publishEvent({
        projectId,
        type: 'SCENE_UPDATED',
        stage: 'VIDEOS',
        entityId: sceneId,
        status: 'VIDEO_READY',
        progressPct: pct,
        message: `Clip vidéo scène ${scene.order}/${allScenes.length} prêt${bestUsedFallback ? ' (fallback Ken Burns)' : bestQa ? ` · QA ${bestQa.score.toFixed(1)}/10` : ''}.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.scene.update({
        where: { id: sceneId },
        data: { status: 'FAILED', errorLog: message },
      });
      await publishEvent({
        projectId,
        type: 'SCENE_UPDATED',
        stage: 'VIDEOS',
        entityId: sceneId,
        status: 'FAILED',
        message: `Échec vidéo scène ${scene.order}: ${message}`,
      });
      throw err;
    }
  }

  async handleRenderProject(projectId: string): Promise<void> {
    const { projectFormat } = await prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { projectFormat: true },
    });
    if (isDialogueScenesFormat(projectFormat)) {
      await renderDialogueProject({ storage: this.storage }, projectId);
      return;
    }
    const workDir = mkdtempSync(join(tmpdir(), `virale-render-${projectId}-`));
    try {
      const initialProject = await prisma.project.findUniqueOrThrow({
        where: { id: projectId },
        include: {
          scenes: { orderBy: { order: 'asc' } },
          characters: true,
        },
      });
      const audioMode = (initialProject.audioMode || 'SINGLE_TTS') as ProjectAudioMode;
      const isNativeLike = audioMode === 'NATIVE_VIDEO' || audioMode === 'NATIVE_LIPSYNC_STS';

      // Always synthesize TTS for TTS/Hybrid modes or Ken Burns scenes so no scene is ever silent
      const needsTts =
        !isNativeLike ||
        initialProject.scenes.some((s) => s.videoMode === 'KEN_BURNS' && !s.audioKey);

      if (needsTts) {
        await prisma.project.update({ where: { id: projectId }, data: { progressPct: 25 } });
        await publishEvent({
          projectId,
          type: 'PROGRESS',
          stage: 'EXPORT',
          status: 'RENDERING',
          progressPct: 25,
          message:
            audioMode === 'HYBRID_LIPSYNC_TTS'
              ? 'Synthèse des voix fixes (Hybrid Lip-Sync)...'
              : audioMode === 'MULTI_VOICE_TTS'
                ? 'Synthèse des dialogues multi-voix par personnage...'
                : 'Vérification / synthèse des pistes voix off...',
        });
        await this.handleSynthesizeProjectAudio(projectId);
      }

      const [project, { routing, appSetting }] = await Promise.all([
        prisma.project.findUniqueOrThrow({
          where: { id: projectId },
          include: {
            scenes: { orderBy: { order: 'asc' } },
            characters: true,
          },
        }),
        resolveProjectRouting(projectId),
      ]);

      await prisma.project.update({ where: { id: projectId }, data: { progressPct: 45 } });
      await publishEvent({
        projectId,
        type: 'PROGRESS',
        stage: 'EXPORT',
        status: 'RENDERING',
        progressPct: 45,
        message: 'Téléchargement des clips et préparation de la timeline FFmpeg...',
      });

      let elevenStsKey: string | undefined;
      if (audioMode === 'NATIVE_LIPSYNC_STS') {
        elevenStsKey = await getDecryptedProviderKey('elevenlabs').catch(() => undefined);
        if (!elevenStsKey) {
          console.warn(
            `[Render STS] Clé ElevenLabs non configurée pour le projet ${projectId}, conservation de l'audio natif des clips.`,
          );
        }
      }

      const sceneInputs = [];
      for (const scene of project.scenes) {
        if (!scene.videoKey) {
          throw new Error(`Scène ${scene.order} sans clip vidéo.`);
        }
        const videoPath = join(workDir, `scene_${scene.order}.mp4`);
        await this.storage.downloadToFile(scene.videoKey, videoPath);

        const dialogues = Array.isArray(scene.dialogues)
          ? (scene.dialogues as unknown as DialogueLine[])
          : undefined;
        let useHybridVoiceOverlay =
          audioMode === 'HYBRID_LIPSYNC_TTS' && scene.videoMode === 'AI' && Boolean(scene.audioKey);
        let useNativeAudio =
          (audioMode === 'NATIVE_VIDEO' || audioMode === 'NATIVE_LIPSYNC_STS') && scene.videoMode === 'AI';

        let audioPath: string | undefined;
        let audioDurationMs = scene.audioDurationMs ?? undefined;

        // Defense-in-depth: if an AI-flagged clip has no audio stream (e.g. silent Ken Burns fallback),
        // auto-synthesize TTS for that scene instead of crashing the final render.
        if (useNativeAudio && !scene.audioKey) {
          const { stdout: aStreamOut } = await execFileAsync('ffprobe', [
            '-v',
            'error',
            '-select_streams',
            'a',
            '-show_entries',
            'stream=codec_type',
            '-of',
            'csv=p=0',
            videoPath,
          ]).catch(() => ({ stdout: '' }));
          if (!aStreamOut.trim()) {
            console.warn(
              `[Render] Scène ${scene.order}: clip sans piste audio native, bascule automatique vers TTS.`,
            );
            await prisma.scene.update({
              where: { id: scene.id },
              data: { videoMode: 'KEN_BURNS' },
            });
            await this.handleSynthesizeProjectAudio(projectId);
            const refreshedScene = await prisma.scene.findUniqueOrThrow({ where: { id: scene.id } });
            if (refreshedScene.audioKey) {
              audioPath = join(workDir, `audio_${scene.order}.mp3`);
              await this.storage.downloadToFile(refreshedScene.audioKey, audioPath);
              audioDurationMs = refreshedScene.audioDurationMs ?? undefined;
              useNativeAudio = false;
              useHybridVoiceOverlay = false;
            }
          }
        }

        if (audioMode === 'NATIVE_LIPSYNC_STS' && scene.videoMode === 'AI' && elevenStsKey) {
          try {
            const rawSpeechWav = join(workDir, `raw_sts_${scene.order}.wav`);
            await execFileAsync('ffmpeg', [
              '-y',
              '-loglevel',
              'error',
              '-i',
              videoPath,
              '-vn',
              '-acodec',
              'pcm_s16le',
              '-ar',
              '44100',
              '-ac',
              '1',
              rawSpeechWav,
            ]);
            const mainSpeaker = dialogues?.[0]?.speaker?.toLowerCase().trim() || '';
            const charMatch = mainSpeaker
              ? project.characters.find(
                  (c) =>
                    c.name.toLowerCase().includes(mainSpeaker) ||
                    mainSpeaker.includes(c.name.toLowerCase()),
                )
              : project.characters.find((c) => c.isPrimary) || project.characters[0];
            const stsVoiceId = charMatch?.voiceId || routing.tts.voice || 'fr-FR-HenriNeural';
            const elevenProvider = this.registry.getTTS('elevenlabs') as ElevenLabsProvider;
            const stsRes = await elevenProvider.convertSpeechToSpeech({
              inputAudioBuffer: readFileSync(rawSpeechWav),
              inputMimeType: 'audio/wav',
              voiceId: stsVoiceId,
              apiKey: elevenStsKey,
            });
            const stsMp3 = join(workDir, `audio_${scene.order}.mp3`);
            writeFileSync(stsMp3, stsRes.buffer);
            audioPath = stsMp3;
            audioDurationMs = await probeMediaDurationMs(stsMp3);
            await recordJobLog({
              projectId,
              sceneId: scene.id,
              stage: 'TTS_STS',
              usage: {
                provider: 'elevenlabs',
                model: stsRes.modelUsed,
                costUsd: stsRes.costUsd,
                durationMs: stsRes.durationMs,
              },
            });
          } catch (stsErr) {
            console.warn(
              `[Render STS] Scène ${scene.order}: conversion Speech-to-Speech échouée (${stsErr instanceof Error ? stsErr.message : stsErr}), repli sur l'audio natif.`,
            );
          }
        } else if (scene.audioKey) {
          audioPath = join(workDir, `audio_${scene.order}.mp3`);
          await this.storage.downloadToFile(scene.audioKey, audioPath);
        } else if (!useNativeAudio) {
          throw new Error(`Scène ${scene.order} sans piste audio TTS.`);
        }

        sceneInputs.push({
          order: scene.order,
          beat: scene.beat as NarrativeBeat,
          videoPath,
          audioPath,
          audioDurationMs,
          useNativeAudio,
          useHybridVoiceOverlay,
          narrationText: scene.narrationText,
          dialogues,
          transitionOut: (scene.transitionOut || 'CUT') as SceneTransition,
          words: (scene.wordTimestamps as WordTimestamp[]) || [],
        });
      }

      let musicPath: string | undefined;
      if (project.musicAssetId) {
        const music = await prisma.musicAsset.findUnique({ where: { id: project.musicAssetId } });
        if (music) {
          musicPath = join(workDir, 'music.mp3');
          await this.storage.downloadToFile(music.s3Key, musicPath);
        }
      }

      const subtitleStyle = project.subtitleStyle
        ? SubtitleStyleSchema.parse(project.subtitleStyle)
        : appSetting?.defaultSubtitleStyle
          ? SubtitleStyleSchema.parse(appSetting.defaultSubtitleStyle)
          : DEFAULT_SUBTITLE_STYLE;

      const outputPath = join(workDir, 'final.mp4');
      const renderProvider = this.registry.getRender(routing.render.provider);

      await prisma.project.update({ where: { id: projectId }, data: { progressPct: 48 } });
      await publishEvent({
        projectId,
        type: 'PROGRESS',
        stage: 'EXPORT',
        status: 'RENDERING',
        progressPct: 48,
        message: `Normalisation rapide des ${sceneInputs.length} scènes 1080×1920...`,
      });

      let lastReportedPct = 48;
      const rendered = await renderProvider.renderTimeline({
        scenes: sceneInputs,
        audioMode,
        bgmMood: (project.bgmMood || 'DRAMATIC_PIANO') as BgmMood,
        trimSilences: project.trimSilences !== false,
        endingCtaText: project.endingCtaText || undefined,
        musicPath,
        musicVolumeDb: routing.render.musicVolumeDb ?? -18,
        transition: routing.render.transition ?? 'cut',
        subtitleStyle,
        outputPath,
        workDir,
        onProgress: async (pct, message) => {
          const clamped = Math.max(lastReportedPct, Math.min(99, Math.round(pct)));
          if (clamped === lastReportedPct && pct < 70) return;
          lastReportedPct = clamped;
          await prisma.project.update({
            where: { id: projectId },
            data: { progressPct: clamped },
          });
          await publishEvent({
            projectId,
            type: 'PROGRESS',
            stage: 'EXPORT',
            status: 'RENDERING',
            progressPct: clamped,
            message,
          });
        },
      });

      const finalKey = `projects/${projectId}/final/video-${Date.now()}.mp4`;
      await this.storage.uploadFile(finalKey, rendered.data.outputPath, 'video/mp4');
      await recordJobLog({ projectId, stage: 'RENDER', usage: rendered.usage });

      await prisma.project.update({
        where: { id: projectId },
        data: {
          finalVideoKey: finalKey,
          finalDurationMs: rendered.data.durationMs,
          status: 'COMPLETED',
          currentStage: 'EXPORT',
          progressPct: 100,
          errorMessage: null,
        },
      });

      await publishEvent({
        projectId,
        type: 'PROJECT_UPDATED',
        stage: 'EXPORT',
        status: 'COMPLETED',
        progressPct: 100,
        message: `Vidéo finale prête (${(rendered.data.durationMs / 1000).toFixed(1)}s, 1080×1920 MP4) !`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.project.update({
        where: { id: projectId },
        data: { status: 'FAILED', errorMessage: message },
      });
      await publishEvent({ projectId, type: 'ERROR', stage: 'EXPORT', message });
      throw err;
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  async handleProposeThumbnails(projectId: string): Promise<void> {
    const project = await prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      include: { characters: { where: { isSelected: true }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }] } },
    });
    if (!project.fullScript || !project.visualBible) {
      throw new Error('Scénario requis pour proposer des miniatures.');
    }

    const { routing, appSetting } = await resolveProjectRouting(projectId);
    const scriptProvider = this.registry.getScript(routing.script.provider);
    const apiKey = await getDecryptedProviderKey(routing.script.provider);

    const castSummary = project.characters
      .map((c) => `${c.name} (${c.role}): ${c.consistencyTokensEn}`)
      .join(' | ');

    const conceptsRes = await scriptProvider.proposeThumbnails(
      {
        title: project.title,
        fullScript: project.fullScript,
        visualBible: project.visualBible as VisualBible,
        selectedCharacterDescription: castSummary || undefined,
        count: 3,
        systemPrompt: appSetting?.thumbnailSystemPrompt || undefined,
      },
      { apiKey, model: routing.script.model },
    );

    await recordJobLog({ projectId, stage: 'THUMBNAIL_CONCEPTS', usage: conceptsRes.usage });

    await prisma.thumbnailOption.deleteMany({ where: { projectId } });
    const created = [];
    for (let i = 0; i < conceptsRes.data.length; i++) {
      const c = conceptsRes.data[i];
      const row = await prisma.thumbnailOption.create({
        data: {
          projectId,
          conceptName: c.concept_name,
          hookTextFr: c.hook_text_fr,
          visualPromptEn: c.visual_prompt_en,
          compositionNotes: c.composition_notes,
          showTextOverlay: true,
          isSelected: i === 0,
          status: 'GENERATING',
        },
      });
      created.push(row);
    }

    if (created[0]) {
      await prisma.project.update({
        where: { id: projectId },
        data: { selectedThumbnailId: created[0].id },
      });
    }

    await Promise.all(created.map((t) => this.handleRegenerateThumbnail(projectId, t.id)));
  }

  async handleRegenerateThumbnail(projectId: string, thumbnailId: string): Promise<void> {
    const [project, thumb] = await Promise.all([
      prisma.project.findUniqueOrThrow({
        where: { id: projectId },
        include: {
          characters: { where: { isSelected: true }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }], take: 3 },
        },
      }),
      prisma.thumbnailOption.findUniqueOrThrow({ where: { id: thumbnailId } }),
    ]);

    const { routing } = await resolveProjectRouting(projectId);
    const imageProvider = this.registry.getImage(routing.image.provider);
    const apiKey = await getDecryptedProviderKey(routing.image.provider);

    const referenceImages: ReferenceImageInput[] = [];
    if (routing.render.useCharacterReference) {
      for (const char of project.characters) {
        if (!char.imageKey) continue;
        try {
          const buf = await this.storage.downloadBuffer(char.imageKey);
          referenceImages.push({
            label: `Character "${char.name}": ${char.consistencyTokensEn}`,
            buffer: buf,
            mimeType: char.imageKey.endsWith('.jpg') ? 'image/jpeg' : 'image/png',
          });
        } catch {
          // ignore
        }
      }
    }

    try {
      const imgRes = await imageProvider.generateImage(
        {
          prompt: thumb.visualPromptEn,
          visualBible: (project.visualBible as VisualBible) || undefined,
          characterTokens: project.characters.map((c) => c.consistencyTokensEn).join(' | ') || undefined,
          signaturePropEn: project.signaturePropEn || undefined,
          referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
          aspectRatio: '9:16',
        },
        { apiKey, model: routing.image.model },
      );

      const rawKey = `projects/${projectId}/thumbnails/${thumbnailId}-raw-${Date.now()}.${imgRes.data.extension}`;
      await this.storage.uploadBuffer(rawKey, imgRes.data.buffer, imgRes.data.mimeType);
      await recordJobLog({ projectId, stage: 'THUMBNAIL_IMAGE', usage: imgRes.usage });

      await prisma.thumbnailOption.update({
        where: { id: thumbnailId },
        data: { rawImageKey: rawKey },
      });

      await this.handleRerenderThumbnailOverlay(projectId, thumbnailId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.thumbnailOption.update({
        where: { id: thumbnailId },
        data: { status: 'FAILED', errorLog: message },
      });
      await publishEvent({
        projectId,
        type: 'THUMBNAIL_UPDATED',
        entityId: thumbnailId,
        status: 'FAILED',
        message,
      });
    }
  }

  async handleRerenderThumbnailOverlay(projectId: string, thumbnailId: string): Promise<void> {
    const thumb = await prisma.thumbnailOption.findUniqueOrThrow({ where: { id: thumbnailId } });
    if (!thumb.rawImageKey) return;

    const { routing } = await resolveProjectRouting(projectId);
    const renderProvider = this.registry.getRender(routing.render.provider);

    if (!thumb.showTextOverlay || !thumb.hookTextFr.trim()) {
      await prisma.thumbnailOption.update({
        where: { id: thumbnailId },
        data: { finalImageKey: thumb.rawImageKey, status: 'READY', errorLog: null },
      });
      await publishEvent({
        projectId,
        type: 'THUMBNAIL_UPDATED',
        entityId: thumbnailId,
        status: 'READY',
        message: `Miniature "${thumb.conceptName}" prête.`,
      });
      return;
    }

    const workDir = mkdtempSync(join(tmpdir(), 'virale-thumb-'));
    try {
      const rawBuf = await this.storage.downloadBuffer(thumb.rawImageKey);
      const inPath = join(workDir, 'raw.png');
      const outPath = join(workDir, 'final.png');
      writeFileSync(inPath, rawBuf);

      await renderProvider.renderThumbnailOverlay({
        inputImagePath: inPath,
        outputImagePath: outPath,
        hookText: thumb.hookTextFr,
      });

      const finalKey = `projects/${projectId}/thumbnails/${thumbnailId}-final-${Date.now()}.png`;
      await this.storage.uploadBuffer(finalKey, readFileSync(outPath), 'image/png');

      await prisma.thumbnailOption.update({
        where: { id: thumbnailId },
        data: { finalImageKey: finalKey, status: 'READY', errorLog: null },
      });

      await publishEvent({
        projectId,
        type: 'THUMBNAIL_UPDATED',
        entityId: thumbnailId,
        status: 'READY',
        message: `Miniature "${thumb.conceptName}" prête avec accroche.`,
      });
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  async handleRenderScene1Thumbnail(params: {
    projectId: string;
    thumbnailId: string;
    sourceImageKey: string;
    titleText: string;
    partBadgeText?: string;
  }): Promise<void> {
    const { projectId, thumbnailId, sourceImageKey, titleText, partBadgeText } = params;
    const { routing } = await resolveProjectRouting(projectId);
    const renderProvider = this.registry.getRender(routing.render.provider);
    const workDir = mkdtempSync(join(tmpdir(), 'virale-s1thumb-'));

    try {
      const rawBuf = await this.storage.downloadBuffer(sourceImageKey);
      const inPath = join(workDir, 'scene1.png');
      const outPath = join(workDir, 'scene1_thumb.png');
      writeFileSync(inPath, rawBuf);

      await renderProvider.renderScene1Thumbnail({
        inputImagePath: inPath,
        outputImagePath: outPath,
        titleText,
        partBadgeText,
      });

      const finalKey = `projects/${projectId}/thumbnails/${thumbnailId}-scene1-${Date.now()}.png`;
      await this.storage.uploadBuffer(finalKey, readFileSync(outPath), 'image/png');

      await prisma.thumbnailOption.updateMany({
        where: { projectId },
        data: { isSelected: false },
      });
      await prisma.thumbnailOption.update({
        where: { id: thumbnailId },
        data: {
          finalImageKey: finalKey,
          isSelected: true,
          status: 'READY',
          errorLog: null,
        },
      });
      await prisma.project.update({
        where: { id: projectId },
        data: { selectedThumbnailId: thumbnailId },
      });

      await publishEvent({
        projectId,
        type: 'THUMBNAIL_UPDATED',
        entityId: thumbnailId,
        status: 'READY',
        message: 'Miniature Pro 3:4 sur fond flou prête à télécharger (0 $) !',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.thumbnailOption.update({
        where: { id: thumbnailId },
        data: { status: 'FAILED', errorLog: message },
      });
      await publishEvent({
        projectId,
        type: 'THUMBNAIL_UPDATED',
        entityId: thumbnailId,
        status: 'FAILED',
        message,
      });
      throw err;
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }
}
