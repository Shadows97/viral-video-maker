import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  BgmMoodEnum,
  CharacterSheetModeEnum,
  CharacterStyleIdEnum,
  countFrenchWords,
  DecisionSheetSchema,
  DialogueLine,
  DIALOGUE_SCENES_FORMAT,
  estimateCostUsd,
  findBlockingDialogueProblems,
  getCharacterStylePreset,
  isDialogueFormat,
  isDialogueScenesFormat,
  isStageUnlocked,
  NicheIdEnum,
  PipelineRoutingConfigSchema,
  PipelineStage,
  PipelineStageEnum,
  ProjectAudioModeEnum,
  ProjectFormatEnum,
  QUEUE_NAMES,
  ResilientSceneTransitionSchema,
  ResilientShotTypeSchema,
  STAGE_ORDER,
  SubtitleStyleSchema,
  VideoResolutionEnum,
  ViralFormulaEnum,
} from '@virale/shared';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { StorageService } from '../storage/storage.service';

export function parseValidatedStages(raw: unknown): PipelineStage[] {
  if (!Array.isArray(raw)) return ['TOPIC'];
  return raw.filter((item): item is PipelineStage => PipelineStageEnum.safeParse(item).success);
}

export function assertStageUnlocked(target: PipelineStage, validatedStages: string[]): void {
  if (!isStageUnlocked(target, validatedStages)) {
    const idx = STAGE_ORDER.indexOf(target);
    const prev = STAGE_ORDER[Math.max(0, idx - 1)];
    throw new BadRequestException(
      `Étape verrouillée : veuillez d'abord valider l'étape précédente (${prev}) avant de lancer "${target}".`,
    );
  }
}

function clampVideoBudget(value: unknown): number {
  const f = DIALOGUE_SCENES_FORMAT;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(f.minBudgetUsd, Math.min(f.maxBudgetUsd, value))
    : f.defaultBudgetUsd;
}

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly storage: StorageService,
  ) {}

  async listProjects() {
    const projects = await this.prisma.project.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        scenes: {
          select: { id: true, order: true, imageKey: true, videoKey: true, status: true },
          orderBy: { order: 'asc' },
        },
        thumbnails: {
          where: { isSelected: true },
          take: 1,
        },
      },
    });

    return projects.map((p) => ({
      ...p,
      validatedStages: parseValidatedStages(p.validatedStages),
      coverImageKey: p.thumbnails[0]?.finalImageKey || p.thumbnails[0]?.rawImageKey || p.scenes[0]?.imageKey || null,
      scenesCount: p.scenes.length,
      imagesReadyCount: p.scenes.filter((s) => Boolean(s.imageKey)).length,
      videosReadyCount: p.scenes.filter((s) => Boolean(s.videoKey)).length,
    }));
  }

  async getProject(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        characters: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
        scenes: { orderBy: { order: 'asc' } },
        thumbnails: { orderBy: { createdAt: 'asc' } },
        jobLogs: { orderBy: { createdAt: 'desc' }, take: 100 },
      },
    });
    if (!project) throw new NotFoundException(`Projet introuvable (${id}).`);
    return {
      ...project,
      validatedStages: parseValidatedStages(project.validatedStages),
    };
  }

  async createProject(body: {
    title: string;
    niche?: string;
    sourceContent: string;
    sourceUrl?: string;
    visualStyleHint?: string;
    projectFormat?: string;
    audioMode?: string;
    viralFormula?: string;
    userTwist?: string;
    keptMechanic?: string;
    nicheId?: string;
    isPartOneCliffhanger?: boolean;
    videoResolution?: string;
    trimSilences?: boolean;
    bgmMood?: string;
    characterStyleId?: string;
    customStylePrompt?: string;
    signaturePropEn?: string;
    endingCtaText?: string;
    qaEnabled?: boolean;
    qaMaxAutoRetries?: number;
    qaBudgetUsd?: number;
    qaMinScore?: number;
    videoBudgetUsd?: number;
    presetId?: string;
    routingOverride?: unknown;
  }) {
    const title = body.title?.trim();
    const sourceContent = body.sourceContent?.trim();
    if (!title || !sourceContent) {
      throw new BadRequestException('Le titre et le contenu source sont obligatoires.');
    }

    const projectFormat = ProjectFormatEnum.safeParse(body.projectFormat).success
      ? body.projectFormat!
      : 'FACELESS_NARRATION';
    const dialogueScenes = isDialogueScenesFormat(projectFormat);
    const defaultAudioMode = isDialogueFormat(projectFormat) ? 'NATIVE_VIDEO' : 'SINGLE_TTS';
    // Scènes dialoguées : les voix sont tournées avec le clip, il n'y a pas d'autre mode.
    const audioMode =
      !dialogueScenes && ProjectAudioModeEnum.safeParse(body.audioMode).success
        ? body.audioMode!
        : defaultAudioMode;
    const viralFormula = ViralFormulaEnum.safeParse(body.viralFormula).success
      ? body.viralFormula!
      : 'CLASSIC_DRAMA';
    const nicheId = NicheIdEnum.safeParse(body.nicheId).success
      ? body.nicheId!
      : 'FRUITS_DRAMA';
    const videoResolution = VideoResolutionEnum.safeParse(body.videoResolution).success
      ? body.videoResolution!
      : '720p';
    const bgmMood = BgmMoodEnum.safeParse(body.bgmMood).success
      ? body.bgmMood!
      : 'DRAMATIC_PIANO';
    const defaultStyle = isDialogueFormat(projectFormat) ? 'FRUITS_PIXAR_CUTE' : 'CINEMATIC_REALISM';
    const characterStyleId = CharacterStyleIdEnum.safeParse(body.characterStyleId).success
      ? body.characterStyleId!
      : defaultStyle;

    let routingOverride = body.routingOverride
      ? PipelineRoutingConfigSchema.parse(body.routingOverride)
      : undefined;
    let subtitleStyle = undefined;
    let musicAssetId = undefined;

    if (body.presetId) {
      const preset = await this.prisma.pipelinePreset.findUnique({ where: { id: body.presetId } });
      if (preset) {
        routingOverride = routingOverride || PipelineRoutingConfigSchema.parse(preset.routingConfig);
        subtitleStyle = SubtitleStyleSchema.parse(preset.subtitleStyle);
        musicAssetId = preset.musicAssetId || undefined;
      }
    }

    const project = await this.prisma.project.create({
      data: {
        title,
        niche: body.niche?.trim() || '',
        sourceContent,
        sourceUrl: body.sourceUrl?.trim() || null,
        visualStyleHint: body.visualStyleHint?.trim() || null,
        projectFormat,
        audioMode,
        viralFormula,
        userTwist: body.userTwist?.trim() || null,
        keptMechanic: body.keptMechanic?.trim() || null,
        nicheId,
        isPartOneCliffhanger: Boolean(body.isPartOneCliffhanger),
        videoResolution,
        trimSilences: body.trimSilences ?? true,
        bgmMood,
        qaEnabled: body.qaEnabled ?? true,
        qaMaxAutoRetries:
          typeof body.qaMaxAutoRetries === 'number'
            ? Math.max(0, Math.min(2, body.qaMaxAutoRetries))
            : 1,
        qaBudgetUsd:
          typeof body.qaBudgetUsd === 'number' ? Math.max(0.2, body.qaBudgetUsd) : 1.5,
        qaMinScore:
          typeof body.qaMinScore === 'number'
            ? Math.max(4, Math.min(9.5, body.qaMinScore))
            : 7.0,
        signaturePropEn: body.signaturePropEn?.trim() || null,
        videoBudgetUsd: clampVideoBudget(body.videoBudgetUsd),
        endingCtaText:
          body.endingCtaText?.trim() ||
          (dialogueScenes
            ? DIALOGUE_SCENES_FORMAT.defaultEndingCta
            : projectFormat === 'ANIMATED_SHORT'
              ? 'ABONNE-TOI POUR LA PARTIE 2'
              : null),
        characterSheetMode: isDialogueFormat(projectFormat) ? 'UNIFIED_SHEET' : 'INDIVIDUAL_PORTRAITS',
        characterStyleId,
        customStylePrompt: body.customStylePrompt?.trim() || null,
        status: 'DRAFT',
        currentStage: 'SCRIPT',
        validatedStages: ['TOPIC'],
        routingOverride: routingOverride ?? undefined,
        subtitleStyle: subtitleStyle ?? undefined,
        musicAssetId: musicAssetId ?? null,
      },
    });

    return {
      ...project,
      validatedStages: parseValidatedStages(project.validatedStages),
    };
  }

  async updateProjectConfig(
    id: string,
    body: {
      title?: string;
      projectFormat?: string;
      audioMode?: string;
      viralFormula?: string;
      userTwist?: string | null;
      keptMechanic?: string | null;
      nicheId?: string;
      isPartOneCliffhanger?: boolean;
      decisionSheet?: unknown;
      decisionApproved?: boolean;
      videoResolution?: string;
      trimSilences?: boolean;
      bgmMood?: string;
      qaEnabled?: boolean;
      qaMaxAutoRetries?: number;
      qaBudgetUsd?: number;
      qaMinScore?: number;
      videoBudgetUsd?: number;
      hookTitleFr?: string | null;
      hookKeywordFr?: string | null;
      signaturePropEn?: string | null;
      endingCtaText?: string | null;
      characterSheetMode?: string;
      characterStyleId?: string;
      customStylePrompt?: string | null;
      characterSheetPrompt?: string | null;
      closedLoopEnding?: boolean;
      routingOverride?: unknown;
      subtitleStyle?: unknown;
      musicAssetId?: string | null;
      visualBible?: unknown;
      fullScript?: string;
    },
  ) {
    const current = await this.getProject(id);
    const data: Record<string, unknown> = {};
    if (typeof body.title === 'string' && body.title.trim()) {
      data.title = body.title.trim();
    }
    if (body.projectFormat && ProjectFormatEnum.safeParse(body.projectFormat).success) {
      data.projectFormat = body.projectFormat;
    }
    if (body.audioMode && ProjectAudioModeEnum.safeParse(body.audioMode).success) {
      data.audioMode = body.audioMode;
    }
    if (isDialogueScenesFormat((data.projectFormat as string) || current.projectFormat)) {
      data.audioMode = 'NATIVE_VIDEO';
    }
    if (typeof body.videoBudgetUsd === 'number') {
      data.videoBudgetUsd = clampVideoBudget(body.videoBudgetUsd);
    }
    if (body.hookTitleFr !== undefined) {
      data.hookTitleFr = body.hookTitleFr?.trim() || null;
    }
    if (body.hookKeywordFr !== undefined) {
      data.hookKeywordFr = body.hookKeywordFr?.trim() || null;
    }
    if (body.viralFormula && ViralFormulaEnum.safeParse(body.viralFormula).success) {
      data.viralFormula = body.viralFormula;
    }
    if (body.userTwist !== undefined) {
      data.userTwist = body.userTwist?.trim() || null;
    }
    if (body.keptMechanic !== undefined) {
      data.keptMechanic = body.keptMechanic?.trim() || null;
    }
    if (body.nicheId && NicheIdEnum.safeParse(body.nicheId).success) {
      data.nicheId = body.nicheId;
    }
    if (typeof body.isPartOneCliffhanger === 'boolean') {
      data.isPartOneCliffhanger = body.isPartOneCliffhanger;
    }
    if (body.decisionSheet !== undefined) {
      data.decisionSheet = body.decisionSheet
        ? DecisionSheetSchema.parse(body.decisionSheet)
        : null;
    }
    if (typeof body.decisionApproved === 'boolean') {
      data.decisionApproved = body.decisionApproved;
    }
    if (body.videoResolution && VideoResolutionEnum.safeParse(body.videoResolution).success) {
      data.videoResolution = body.videoResolution;
    }
    if (typeof body.trimSilences === 'boolean') {
      data.trimSilences = body.trimSilences;
    }
    if (body.bgmMood && BgmMoodEnum.safeParse(body.bgmMood).success) {
      data.bgmMood = body.bgmMood;
    }
    if (typeof body.qaEnabled === 'boolean') {
      data.qaEnabled = body.qaEnabled;
    }
    if (typeof body.qaMaxAutoRetries === 'number') {
      data.qaMaxAutoRetries = Math.max(0, Math.min(2, Math.round(body.qaMaxAutoRetries)));
    }
    if (typeof body.qaBudgetUsd === 'number') {
      data.qaBudgetUsd = Math.max(0.2, Math.min(10, body.qaBudgetUsd));
    }
    if (typeof body.qaMinScore === 'number') {
      data.qaMinScore = Math.max(4, Math.min(9.5, body.qaMinScore));
    }
    if (body.signaturePropEn !== undefined) {
      data.signaturePropEn = body.signaturePropEn?.trim() || null;
    }
    if (body.endingCtaText !== undefined) {
      data.endingCtaText = body.endingCtaText?.trim() || null;
    }
    if (body.characterSheetMode && CharacterSheetModeEnum.safeParse(body.characterSheetMode).success) {
      data.characterSheetMode = body.characterSheetMode;
    }
    if (body.characterStyleId && CharacterStyleIdEnum.safeParse(body.characterStyleId).success) {
      data.characterStyleId = body.characterStyleId;
    }
    if (body.customStylePrompt !== undefined) {
      data.customStylePrompt = body.customStylePrompt?.trim() || null;
    }
    if (body.characterSheetPrompt !== undefined) {
      data.characterSheetPrompt = body.characterSheetPrompt?.trim() || null;
    }
    if (typeof body.closedLoopEnding === 'boolean') {
      data.closedLoopEnding = body.closedLoopEnding;
    }
    if (body.routingOverride !== undefined) {
      data.routingOverride = body.routingOverride
        ? PipelineRoutingConfigSchema.parse(body.routingOverride)
        : null;
    }
    if (body.subtitleStyle !== undefined) {
      data.subtitleStyle = body.subtitleStyle ? SubtitleStyleSchema.parse(body.subtitleStyle) : null;
    }
    if (body.musicAssetId !== undefined) {
      data.musicAssetId = body.musicAssetId;
    }
    if (body.visualBible !== undefined) {
      data.visualBible = body.visualBible;
    }
    if (typeof body.fullScript === 'string') {
      data.fullScript = body.fullScript;
      data.wordCount = countFrenchWords(body.fullScript);
    }

    const updated = await this.prisma.project.update({ where: { id }, data });
    await this.queue.publishProjectEvent({
      projectId: id,
      type: 'PROJECT_UPDATED',
      status: updated.status,
      stage: updated.currentStage,
    });
    return this.getProject(id);
  }

  async deleteProject(id: string) {
    await this.getProject(id);
    await this.prisma.project.delete({ where: { id } });
    await this.storage.deletePrefix(`projects/${id}/`).catch(() => 0);
    return { deleted: true, id };
  }

  async resetProjectStatus(id: string) {
    const project = await this.getProject(id);
    const nextStatus = project.finalVideoKey
      ? 'COMPLETED'
      : project.scenes.length > 0 && project.scenes.every((s) => Boolean(s.videoKey))
        ? 'VIDEOS_READY'
        : project.scenes.length > 0 && project.scenes.every((s) => Boolean(s.imageKey))
          ? 'IMAGES_READY'
          : project.scenes.length > 0
            ? 'SCRIPT_READY'
            : 'DRAFT';

    await this.prisma.project.update({
      where: { id },
      data: {
        status: nextStatus,
        errorMessage: null,
      },
    });

    await this.prisma.scene.updateMany({
      where: {
        projectId: id,
        status: { in: ['IMAGE_GENERATING', 'VIDEO_GENERATING'] },
      },
      data: { status: 'PENDING' },
    });

    await this.queue.publishProjectEvent({
      projectId: id,
      type: 'PROJECT_UPDATED',
      status: nextStatus,
      message: 'Statut réinitialisé — vous pouvez relancer l’étape.',
    });

    return this.getProject(id);
  }

  async validateStage(id: string, stageInput: string) {
    const parsedStage = PipelineStageEnum.safeParse(stageInput);
    if (!parsedStage.success) {
      throw new BadRequestException(`Étape inconnue: ${stageInput}`);
    }
    const stage = parsedStage.data;
    const project = await this.getProject(id);
    const validated = new Set<PipelineStage>(project.validatedStages);

    if (stage === 'SCRIPT') {
      if (!project.fullScript || project.scenes.length === 0) {
        throw new BadRequestException('Générez d’abord un scénario avec ses scènes avant de valider cette étape.');
      }
    }

    if (stage === 'CHARACTERS') {
      const hasSelected = project.characters.some((c) => c.isSelected);
      const hasSheet = Boolean(project.characterSheetImageKey);
      if (!hasSelected && !hasSheet && !project.skipCharacter) {
        throw new BadRequestException(
          'Générez une Planche Personnages, sélectionnez un personnage, ou choisissez "Sans personnage récurrent" avant de valider cette étape.',
        );
      }
    }

    if (stage === 'SCENES') {
      if (project.scenes.length === 0) {
        throw new BadRequestException('Aucune scène trouvée.');
      }
      const missingImages = project.scenes.filter((s) => !s.imageKey);
      if (missingImages.length > 0) {
        throw new BadRequestException(
          `${missingImages.length} scène(s) n'ont pas encore d'image générée. Générez toutes les images avant de passer à la vidéo.`,
        );
      }
    }

    if (stage === 'VIDEOS') {
      const missingVideos = project.scenes.filter((s) => !s.videoKey);
      if (missingVideos.length > 0) {
        throw new BadRequestException(
          `${missingVideos.length} scène(s) n'ont pas encore de clip vidéo prêt avant le montage final.`,
        );
      }
    }

    validated.add(stage);
    const currentIndex = STAGE_ORDER.indexOf(stage);
    const nextStage = STAGE_ORDER[Math.min(currentIndex + 1, STAGE_ORDER.length - 1)];

    await this.prisma.project.update({
      where: { id },
      data: {
        validatedStages: Array.from(validated),
        currentStage: nextStage,
        errorMessage: null,
      },
    });

    await this.queue.publishProjectEvent({
      projectId: id,
      type: 'STAGE_VALIDATED',
      stage: nextStage,
      message: `Étape ${stage} validée. Étape ${nextStage} débloquée.`,
    });

    return this.getProject(id);
  }

  // --- Étape 2 : Fiche de décision & Scénario ---
  async triggerGenerateDecisionSheet(id: string) {
    const project = await this.getProject(id);
    assertStageUnlocked('SCRIPT', project.validatedStages);

    await this.prisma.project.update({
      where: { id },
      data: {
        status: 'SCRIPTING',
        currentStage: 'SCRIPT',
        progressPct: 10,
        errorMessage: null,
      },
    });

    await this.queue.enqueue(QUEUE_NAMES.SCRIPT, 'generate-decision-sheet', { projectId: id });
    await this.queue.publishProjectEvent({
      projectId: id,
      type: 'PROGRESS',
      stage: 'SCRIPT',
      status: 'SCRIPTING',
      progressPct: 10,
      message: 'Préparation de la fiche de l’histoire (validation rapide avant découpage)...',
    });

    return { queued: true, stage: 'SCRIPT' };
  }

  async triggerGenerateScript(id: string) {
    const project = await this.getProject(id);
    assertStageUnlocked('SCRIPT', project.validatedStages);

    await this.prisma.project.update({
      where: { id },
      data: {
        status: 'SCRIPTING',
        currentStage: 'SCRIPT',
        progressPct: 10,
        errorMessage: null,
      },
    });

    await this.queue.enqueue(QUEUE_NAMES.SCRIPT, 'generate-script', { projectId: id });
    await this.queue.publishProjectEvent({
      projectId: id,
      type: 'PROGRESS',
      stage: 'SCRIPT',
      status: 'SCRIPTING',
      progressPct: 10,
      message: 'Génération du scénario et du storyboard en cours...',
    });

    return { queued: true, stage: 'SCRIPT' };
  }

  async updateScene(
    projectId: string,
    sceneId: string,
    body: {
      narrationText?: string;
      imagePrompt?: string;
      motionPrompt?: string;
      beat?: string;
      shotType?: string;
      characterStateOverrideEn?: string | null;
      transitionOut?: string;
      videoMode?: 'AI' | 'KEN_BURNS';
      estimatedDurationSec?: number;
      charactersInScene?: string[];
      dialogues?: DialogueLine[];
      sfxEn?: string;
      continueFromPrevious?: boolean;
      startStateEn?: string | null;
      endStateEn?: string | null;
      cardTextFr?: string | null;
    },
  ) {
    const scene = await this.prisma.scene.findFirst({ where: { id: sceneId, projectId } });
    if (!scene) throw new NotFoundException('Scène introuvable.');

    const derivedNarration =
      Array.isArray(body.dialogues) && body.dialogues.length > 0
        ? body.dialogues
            .map((d) => d.line_fr.trim())
            .filter(Boolean)
            .join(' ')
        : typeof body.narrationText === 'string'
          ? body.narrationText.trim()
          : undefined;

    const narrationChanged =
      derivedNarration !== undefined && derivedNarration !== scene.narrationText;

    const updated = await this.prisma.scene.update({
      where: { id: sceneId },
      data: {
        ...(derivedNarration !== undefined ? { narrationText: derivedNarration } : {}),
        ...(typeof body.imagePrompt === 'string' ? { imagePrompt: body.imagePrompt.trim() } : {}),
        ...(typeof body.motionPrompt === 'string' ? { motionPrompt: body.motionPrompt.trim() } : {}),
        ...(typeof body.beat === 'string' ? { beat: body.beat } : {}),
        ...(typeof body.shotType === 'string'
          ? { shotType: ResilientShotTypeSchema.parse(body.shotType) }
          : {}),
        ...(body.characterStateOverrideEn !== undefined
          ? { characterStateOverrideEn: body.characterStateOverrideEn?.trim() || null }
          : {}),
        ...(typeof body.transitionOut === 'string'
          ? { transitionOut: ResilientSceneTransitionSchema.parse(body.transitionOut) }
          : {}),
        ...(body.videoMode === 'AI' || body.videoMode === 'KEN_BURNS'
          ? { videoMode: body.videoMode }
          : {}),
        ...(typeof body.estimatedDurationSec === 'number'
          ? { estimatedDurationSec: body.estimatedDurationSec }
          : {}),
        ...(Array.isArray(body.charactersInScene)
          ? { charactersInScene: body.charactersInScene }
          : {}),
        ...(Array.isArray(body.dialogues) ? { dialogues: body.dialogues } : {}),
        ...(typeof body.sfxEn === 'string' ? { sfxEn: body.sfxEn.trim() } : {}),
        ...(typeof body.continueFromPrevious === 'boolean'
          ? { continueFromPrevious: body.continueFromPrevious }
          : {}),
        ...(body.startStateEn !== undefined ? { startStateEn: body.startStateEn?.trim() || null } : {}),
        ...(body.endStateEn !== undefined ? { endStateEn: body.endStateEn?.trim() || null } : {}),
        ...(body.cardTextFr !== undefined ? { cardTextFr: body.cardTextFr?.trim() || null } : {}),
        // Invalidate cached audio if narration/dialogue changed
        ...(narrationChanged ? { audioKey: null, audioDurationMs: null, wordTimestamps: undefined } : {}),
      },
    });

    // Scènes dialoguées : le clip déjà tourné dit encore l'ancien texte.
    if (narrationChanged && scene.videoKey) {
      const { projectFormat } = await this.prisma.project.findUniqueOrThrow({
        where: { id: projectId },
        select: { projectFormat: true },
      });
      if (isDialogueScenesFormat(projectFormat)) {
        await this.prisma.scene.update({
          where: { id: sceneId },
          data: {
            qaStatus: 'WARN',
            qaIssues: ['Répliques modifiées après le tournage : régénérez ce clip.'],
          },
        });
      }
    }

    if (narrationChanged) {
      const allScenes = await this.prisma.scene.findMany({
        where: { projectId },
        orderBy: { order: 'asc' },
      });
      const fullScript = allScenes.map((s) => s.narrationText).join(' ');
      await this.prisma.project.update({
        where: { id: projectId },
        data: {
          fullScript,
          wordCount: countFrenchWords(fullScript),
        },
      });
    }

    await this.queue.publishProjectEvent({
      projectId,
      type: 'SCENE_UPDATED',
      entityId: sceneId,
    });

    return updated;
  }

  async setAllScenesVideoMode(projectId: string, videoMode: 'AI' | 'KEN_BURNS') {
    if (videoMode !== 'AI' && videoMode !== 'KEN_BURNS') {
      throw new BadRequestException('videoMode invalide (AI ou KEN_BURNS).');
    }
    const project = await this.getProject(projectId);
    if (videoMode === 'KEN_BURNS' && isDialogueScenesFormat(project.projectFormat)) {
      throw new BadRequestException('Les scènes dialoguées ont besoin de clips parlants : Ken Burns est indisponible.');
    }
    await this.prisma.scene.updateMany({
      where: { projectId },
      data: { videoMode },
    });
    return this.getProject(projectId);
  }

  // --- Étape 3 : Proposition de personnages ---
  async triggerProposeCharacters(
    id: string,
    opts?: { characterStyleId?: string; customStylePrompt?: string },
  ) {
    const project = await this.getProject(id);
    assertStageUnlocked('CHARACTERS', project.validatedStages);

    const styleUpdate: Record<string, unknown> = {};
    if (opts?.characterStyleId && CharacterStyleIdEnum.safeParse(opts.characterStyleId).success) {
      styleUpdate.characterStyleId = opts.characterStyleId;
    }
    if (opts?.customStylePrompt !== undefined) {
      styleUpdate.customStylePrompt = opts.customStylePrompt?.trim() || null;
    }

    await this.prisma.project.update({
      where: { id },
      data: {
        status: 'PROPOSING_CHARACTERS',
        currentStage: 'CHARACTERS',
        characterSheetMode: 'INDIVIDUAL_PORTRAITS',
        skipCharacter: false,
        errorMessage: null,
        ...styleUpdate,
      },
    });

    await this.queue.enqueue(QUEUE_NAMES.CHARACTERS, 'propose-characters', { projectId: id });
    await this.queue.publishProjectEvent({
      projectId: id,
      type: 'PROGRESS',
      stage: 'CHARACTERS',
      status: 'PROPOSING_CHARACTERS',
      message: 'Génération des portraits individuels dans le style sélectionné...',
    });

    return { queued: true, stage: 'CHARACTERS' };
  }

  async addCharacter(
    projectId: string,
    body: {
      name: string;
      role?: string;
      archetype?: string;
      visualDescriptionEn: string;
      portraitPromptEn?: string;
      consistencyTokensEn?: string;
      vocalProfileEn?: string;
      voiceId?: string;
      isPrimary?: boolean;
    },
  ) {
    const project = await this.getProject(projectId);
    const name = body.name?.trim();
    const desc = body.visualDescriptionEn?.trim();
    if (!name || !desc) {
      throw new BadRequestException('Le nom et la description visuelle du personnage sont obligatoires.');
    }

    const stylePreset = getCharacterStylePreset(project.characterStyleId);
    const activeArt =
      project.characterStyleId === 'CUSTOM_STYLE' && project.customStylePrompt?.trim()
        ? project.customStylePrompt.trim()
        : stylePreset.artDirectionEn;

    const created = await this.prisma.characterOption.create({
      data: {
        projectId,
        name,
        role: body.role?.trim() || 'Personnage secondaire',
        archetype: body.archetype?.trim() || stylePreset.badge || 'Personnage expressif',
        visualDescriptionEn: desc,
        portraitPromptEn:
          body.portraitPromptEn?.trim() ||
          `Vertical 9:16 individual character reference portrait of ${name} (${desc}), strictly in style: ${activeArt}, 15% headroom above head/crown, neutral studio background, no text`,
        consistencyTokensEn: body.consistencyTokensEn?.trim() || desc,
        vocalProfileEn: body.vocalProfileEn?.trim() || null,
        voiceId: body.voiceId?.trim() || 'fr-FR-HenriNeural',
        isPrimary: Boolean(body.isPrimary),
        isSelected: true,
        status: 'GENERATING',
      },
    });

    await this.queue.enqueue(QUEUE_NAMES.CHARACTERS, 'regenerate-character-portrait', {
      projectId,
      characterId: created.id,
    });
    return created;
  }

  async updateCharacter(
    projectId: string,
    charId: string,
    body: {
      name?: string;
      role?: string;
      archetype?: string;
      visualDescriptionEn?: string;
      portraitPromptEn?: string;
      consistencyTokensEn?: string;
      vocalProfileEn?: string | null;
      voiceId?: string;
      isPrimary?: boolean;
    },
  ) {
    const char = await this.prisma.characterOption.findFirst({ where: { id: charId, projectId } });
    if (!char) throw new NotFoundException('Personnage introuvable.');

    return this.prisma.characterOption.update({
      where: { id: charId },
      data: {
        ...(typeof body.name === 'string' ? { name: body.name.trim() } : {}),
        ...(typeof body.role === 'string' ? { role: body.role.trim() } : {}),
        ...(typeof body.archetype === 'string' ? { archetype: body.archetype.trim() } : {}),
        ...(typeof body.visualDescriptionEn === 'string'
          ? { visualDescriptionEn: body.visualDescriptionEn.trim() }
          : {}),
        ...(typeof body.portraitPromptEn === 'string'
          ? { portraitPromptEn: body.portraitPromptEn.trim() }
          : {}),
        ...(typeof body.consistencyTokensEn === 'string'
          ? { consistencyTokensEn: body.consistencyTokensEn.trim() }
          : {}),
        ...(body.vocalProfileEn !== undefined
          ? { vocalProfileEn: body.vocalProfileEn?.trim() || null }
          : {}),
        ...(typeof body.voiceId === 'string' ? { voiceId: body.voiceId.trim() } : {}),
        ...(typeof body.isPrimary === 'boolean' ? { isPrimary: body.isPrimary } : {}),
      },
    });
  }

  async uploadCharacterVoiceSample(
    projectId: string,
    charId: string,
    file?: Express.Multer.File,
  ) {
    const char = await this.prisma.characterOption.findFirst({ where: { id: charId, projectId } });
    if (!char) throw new NotFoundException('Personnage introuvable.');
    if (!file || !file.buffer?.length) {
      throw new BadRequestException('Fichier audio MP3/WAV requis.');
    }

    const isWav =
      file.originalname?.toLowerCase().endsWith('.wav') || file.mimetype?.includes('wav');
    const ext = isWav ? 'wav' : 'mp3';
    const key = `projects/${projectId}/characters/${charId}-voice-sample-${Date.now()}.${ext}`;
    await this.storage.uploadBuffer(key, file.buffer, file.mimetype || 'audio/mpeg');

    const updated = await this.prisma.characterOption.update({
      where: { id: charId },
      data: { voiceSampleKey: key },
    });

    await this.queue.publishProjectEvent({
      projectId,
      type: 'CHARACTER_UPDATED',
      entityId: charId,
      message: `Extrait vocal importé pour "${char.name}".`,
    });

    return { character: updated, voiceSampleKey: key };
  }

  async triggerPreviewCharacterVoice(projectId: string, charId: string, sampleText?: string) {
    const char = await this.prisma.characterOption.findFirst({ where: { id: charId, projectId } });
    if (!char) throw new NotFoundException('Personnage introuvable.');

    await this.queue.enqueue(QUEUE_NAMES.AUDIO, 'preview-character-voice', {
      projectId,
      characterId: charId,
      sampleText: sampleText?.trim() || undefined,
    });
    return { queued: true, characterId: charId };
  }

  async createSequelProject(
    parentId: string,
    body?: { newHookConcept?: string; title?: string },
  ) {
    const parent = await this.prisma.project.findUnique({
      where: { id: parentId },
      include: {
        characters: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }] },
        scenes: { orderBy: { order: 'asc' } },
      },
    });
    if (!parent) throw new NotFoundException(`Projet parent introuvable (${parentId}).`);

    const prevEpisode = parent.episodeNumber ?? 1;
    const nextEpisode = prevEpisode + 1;
    const cleanTitle = parent.title.replace(/\s*\(Partie\s*\d+\)\s*$/i, '').trim();
    const sequelTitle = body?.title?.trim() || `${cleanTitle} (Partie ${nextEpisode})`;

    const tailNarration = parent.scenes
      .slice(-3)
      .map((s) => `Scène ${s.order}: ${s.narrationText}`)
      .join(' ');
    const previousEpisodeSummary = [
      `${parent.title} (Partie ${prevEpisode})`,
      parent.fullScript ? parent.fullScript.slice(0, 400) : '',
      tailNarration ? `Fin de l'épisode précédent (cliffhanger à résoudre directement) : ${tailNarration}` : '',
    ]
      .filter(Boolean)
      .join(' — ');

    const sourceContent =
      body?.newHookConcept?.trim() ||
      `Suite directe de "${cleanTitle}" (Partie ${prevEpisode}). Reprends exactement là où s'arrêtait l'épisode précédent (${tailNarration || parent.sourceContent}) avec un rebondissement fort et les mêmes personnages.`;

    const sequel = await this.prisma.$transaction(async (tx) => {
      const child = await tx.project.create({
        data: {
          title: sequelTitle,
          niche: parent.niche,
          sourceContent,
          sourceUrl: parent.sourceUrl,
          visualStyleHint: parent.visualStyleHint,
          projectFormat: parent.projectFormat,
          audioMode: parent.audioMode,
          viralFormula: parent.viralFormula,
          userTwist: parent.userTwist,
          keptMechanic: parent.keptMechanic,
          nicheId: parent.nicheId,
          isPartOneCliffhanger: false,
          videoResolution: parent.videoResolution,
          trimSilences: parent.trimSilences,
          bgmMood: parent.bgmMood,
          qaEnabled: parent.qaEnabled,
          qaMaxAutoRetries: parent.qaMaxAutoRetries,
          qaBudgetUsd: parent.qaBudgetUsd,
          qaMinScore: parent.qaMinScore,
          videoBudgetUsd: parent.videoBudgetUsd,
          signaturePropEn: parent.signaturePropEn,
          endingCtaText: isDialogueScenesFormat(parent.projectFormat)
            ? DIALOGUE_SCENES_FORMAT.defaultEndingCta
            : `ABONNE-TOI POUR LA PARTIE ${nextEpisode + 1}`,
          characterSheetMode: parent.characterSheetMode,
          characterStyleId: parent.characterStyleId,
          customStylePrompt: parent.customStylePrompt,
          characterSheetImageKey: parent.characterSheetImageKey,
          characterSheetPrompt: parent.characterSheetPrompt,
          visualBible: parent.visualBible ?? undefined,
          routingOverride: parent.routingOverride ?? undefined,
          subtitleStyle: parent.subtitleStyle ?? undefined,
          musicAssetId: parent.musicAssetId,
          parentProjectId: parent.id,
          episodeNumber: nextEpisode,
          previousEpisodeSummary,
          status: 'DRAFT',
          currentStage: 'SCRIPT',
          validatedStages: ['TOPIC'],
        },
      });

      if (parent.characters.length > 0) {
        await tx.characterOption.createMany({
          data: parent.characters.map((c) => ({
            projectId: child.id,
            name: c.name,
            role: c.role,
            archetype: c.archetype,
            visualDescriptionEn: c.visualDescriptionEn,
            portraitPromptEn: c.portraitPromptEn,
            consistencyTokensEn: c.consistencyTokensEn,
            vocalProfileEn: c.vocalProfileEn,
            voiceId: c.voiceId,
            voiceSampleKey: c.voiceSampleKey,
            imageKey: c.imageKey,
            isPrimary: c.isPrimary,
            isSelected: c.isSelected,
            status: c.status,
          })),
        });
      }

      return child;
    });

    await this.triggerGenerateScript(sequel.id);
    return this.getProject(sequel.id);
  }

  async toggleCharacterInCast(projectId: string, charId: string) {
    const char = await this.prisma.characterOption.findFirst({ where: { id: charId, projectId } });
    if (!char) throw new NotFoundException('Personnage introuvable.');

    const updated = await this.prisma.characterOption.update({
      where: { id: charId },
      data: { isSelected: !char.isSelected },
    });

    await this.queue.publishProjectEvent({
      projectId,
      type: 'CHARACTER_UPDATED',
      entityId: charId,
      message: `${updated.name} ${updated.isSelected ? 'ajouté au' : 'retiré du'} casting.`,
    });

    return this.getProject(projectId);
  }

  async regenerateCharacterPortrait(projectId: string, charId: string) {
    const char = await this.prisma.characterOption.findFirst({ where: { id: charId, projectId } });
    if (!char) throw new NotFoundException('Personnage introuvable.');

    await this.prisma.characterOption.update({
      where: { id: charId },
      data: { status: 'GENERATING', errorLog: null },
    });
    await this.queue.enqueue(QUEUE_NAMES.CHARACTERS, 'regenerate-character-portrait', {
      projectId,
      characterId: charId,
    });
    return { queued: true, characterId: charId };
  }

  async selectCharacter(projectId: string, charId: string) {
    const project = await this.getProject(projectId);
    const char = project.characters.find((c) => c.id === charId);
    if (!char) throw new NotFoundException('Personnage introuvable.');

    await this.prisma.characterOption.updateMany({
      where: { projectId },
      data: { isSelected: false },
    });
    await this.prisma.characterOption.update({
      where: { id: charId },
      data: { isSelected: true },
    });

    const currentBible = (project.visualBible as Record<string, unknown>) || {};
    const updatedBible = {
      ...currentBible,
      character_sheet: `${char.name} (${char.role}): ${char.consistencyTokensEn}`,
    };

    const validated = new Set<PipelineStage>(project.validatedStages);
    validated.add('CHARACTERS');

    await this.prisma.project.update({
      where: { id: projectId },
      data: {
        selectedCharacterId: charId,
        skipCharacter: false,
        visualBible: updatedBible,
        validatedStages: Array.from(validated),
        currentStage: 'SCENES',
        status: 'CHARACTER_READY',
      },
    });

    await this.queue.publishProjectEvent({
      projectId,
      type: 'STAGE_VALIDATED',
      stage: 'SCENES',
      entityId: charId,
      message: `Personnage "${char.name}" validé. Étape Scènes débloquée.`,
    });

    return this.getProject(projectId);
  }

  async skipCharacterSelection(projectId: string) {
    const project = await this.getProject(projectId);
    assertStageUnlocked('CHARACTERS', project.validatedStages);

    await this.prisma.characterOption.updateMany({
      where: { projectId },
      data: { isSelected: false },
    });

    const validated = new Set<PipelineStage>(project.validatedStages);
    validated.add('CHARACTERS');

    await this.prisma.project.update({
      where: { id: projectId },
      data: {
        selectedCharacterId: null,
        skipCharacter: true,
        validatedStages: Array.from(validated),
        currentStage: 'SCENES',
        status: 'CHARACTER_READY',
      },
    });

    await this.queue.publishProjectEvent({
      projectId,
      type: 'STAGE_VALIDATED',
      stage: 'SCENES',
      message: 'Mode sans personnage récurrent validé. Étape Scènes débloquée.',
    });

    return this.getProject(projectId);
  }

  async draftCharacterSheetPrompt(
    projectId: string,
    opts?: {
      mode?: string;
      characterStyleId?: string;
      customStylePrompt?: string;
      scenicBackdrop?: boolean;
    },
  ) {
    const project = await this.getProject(projectId);
    assertStageUnlocked('CHARACTERS', project.validatedStages);
    const mode =
      opts?.mode && CharacterSheetModeEnum.safeParse(opts.mode).success
        ? opts.mode
        : 'UNIFIED_SHEET';
    const characterStyleId =
      opts?.characterStyleId && CharacterStyleIdEnum.safeParse(opts.characterStyleId).success
        ? opts.characterStyleId
        : project.characterStyleId || 'FRUITS_PIXAR_CUTE';

    await this.prisma.project.update({
      where: { id: projectId },
      data: {
        characterSheetMode: mode,
        characterStyleId,
        ...(opts?.customStylePrompt !== undefined
          ? { customStylePrompt: opts.customStylePrompt?.trim() || null }
          : {}),
        characterSheetStatus: 'DRAFTING',
        errorMessage: null,
      },
    });

    await this.queue.enqueue(QUEUE_NAMES.CHARACTERS, 'draft-character-sheet-prompt', {
      projectId,
      mode,
      characterStyleId,
      scenicBackdrop: Boolean(opts?.scenicBackdrop),
    });

    await this.queue.publishProjectEvent({
      projectId,
      type: 'PROGRESS',
      stage: 'CHARACTERS',
      message: `Rédaction automatique du prompt de planche (${characterStyleId}) via Grok...`,
    });

    return { queued: true, mode, characterStyleId };
  }

  async generateCharacterSheet(projectId: string, promptOverride?: string, modeOverride?: string) {
    const project = await this.getProject(projectId);
    assertStageUnlocked('CHARACTERS', project.validatedStages);

    const finalPrompt = (promptOverride ?? project.characterSheetPrompt ?? '').trim();
    if (!finalPrompt || finalPrompt.length < 15) {
      throw new BadRequestException(
        'Le prompt de la Planche Personnages est vide ou trop court. Pré-remplissez-le via Grok ou saisissez votre propre prompt.',
      );
    }

    const mode =
      modeOverride && CharacterSheetModeEnum.safeParse(modeOverride).success
        ? modeOverride
        : project.characterSheetMode === 'INDIVIDUAL_PORTRAITS'
          ? 'CUSTOM_SHEET'
          : project.characterSheetMode;

    await this.prisma.project.update({
      where: { id: projectId },
      data: {
        characterSheetMode: mode,
        characterSheetPrompt: finalPrompt,
        characterSheetStatus: 'GENERATING',
        skipCharacter: false,
        errorMessage: null,
      },
    });

    await this.queue.enqueue(QUEUE_NAMES.CHARACTERS, 'generate-character-sheet', {
      projectId,
    });

    await this.queue.publishProjectEvent({
      projectId,
      type: 'PROGRESS',
      stage: 'CHARACTERS',
      message: 'Génération de la Planche Personnages 9:16 (1 image unique)...',
    });

    return { queued: true, mode };
  }

  async applyClosedLoop(projectId: string) {
    const project = await this.getProject(projectId);
    if (project.scenes.length < 2) {
      throw new BadRequestException('Au moins 2 scènes sont nécessaires pour la boucle fermée.');
    }
    const firstScene = project.scenes[0];
    const lastScene = project.scenes[project.scenes.length - 1];
    if (!firstScene.imageKey) {
      throw new BadRequestException("L'image de la scène 1 doit être générée avant d'appliquer la boucle fermée.");
    }

    await this.prisma.scene.update({
      where: { id: lastScene.id },
      data: {
        imageKey: firstScene.imageKey,
        status: 'IMAGE_READY',
        errorLog: null,
      },
    });

    await this.prisma.project.update({
      where: { id: projectId },
      data: { closedLoopEnding: true },
    });

    await this.queue.publishProjectEvent({
      projectId,
      type: 'SCENE_UPDATED',
      stage: 'SCENES',
      entityId: lastScene.id,
      message: `Boucle fermée appliquée : Scène ${lastScene.order} = copie exacte de Scène 1 !`,
    });

    return this.getProject(projectId);
  }

  async createScene1Thumbnail(
    projectId: string,
    body: { titleText?: string; partBadgeText?: string; sceneOrder?: number },
  ) {
    const project = await this.getProject(projectId);
    const targetOrder = body.sceneOrder || 1;
    const sourceScene =
      project.scenes.find((s) => s.order === targetOrder && s.imageKey) ||
      project.scenes.find((s) => Boolean(s.imageKey));

    if (!sourceScene?.imageKey) {
      throw new BadRequestException("Aucune image de scène disponible pour générer la miniature.");
    }

    const titleText = (body.titleText?.trim() || project.title).slice(0, 60);
    const partBadgeText = body.partBadgeText?.trim() || '';

    const created = await this.prisma.thumbnailOption.create({
      data: {
        projectId,
        conceptName: `Miniature Scène ${sourceScene.order} (3:4 + Fond Flou)`,
        hookTextFr: titleText,
        visualPromptEn: `FFmpeg Scene ${sourceScene.order} 3:4 centered on 1080x1920 blurred background`,
        compositionNotes: partBadgeText ? `Badge bas : ${partBadgeText}` : 'Sans badge partie',
        showTextOverlay: true,
        rawImageKey: sourceScene.imageKey,
        isSelected: false,
        status: 'GENERATING',
      },
    });

    await this.queue.enqueue(QUEUE_NAMES.THUMBNAILS, 'render-scene1-thumbnail', {
      projectId,
      thumbnailId: created.id,
      sourceImageKey: sourceScene.imageKey,
      titleText,
      partBadgeText,
    });

    await this.queue.publishProjectEvent({
      projectId,
      type: 'THUMBNAIL_UPDATED',
      entityId: created.id,
      message: `Création de la miniature 3:4 depuis la Scène ${sourceScene.order} (0 $)...`,
    });

    return created;
  }

  // --- Étape 4 : Images & Prévisualisation Scènes ---
  async triggerGenerateImages(id: string, forceAll = false) {
    const project = await this.getProject(id);
    assertStageUnlocked('SCENES', project.validatedStages);

    const targets = forceAll
      ? project.scenes
      : project.scenes.filter((s) => !s.imageKey || s.status === 'FAILED');

    if (targets.length === 0) {
      return { queued: false, message: 'Toutes les scènes ont déjà une image générée.', count: 0 };
    }

    await this.prisma.project.update({
      where: { id },
      data: {
        status: 'GENERATING_IMAGES',
        currentStage: 'SCENES',
        errorMessage: null,
      },
    });

    for (const scene of targets) {
      await this.prisma.scene.update({
        where: { id: scene.id },
        data: { status: 'IMAGE_GENERATING', errorLog: null },
      });
    }

    const needsOrderedContinuity =
      isDialogueFormat(project.projectFormat) ||
      targets.some((s) => Boolean(s.continueFromPrevious));

    if (needsOrderedContinuity) {
      await this.queue.enqueue(QUEUE_NAMES.IMAGES, 'generate-project-images-ordered', {
        projectId: id,
        sceneIds: targets.map((s) => s.id),
      });
    } else {
      for (const scene of targets) {
        await this.queue.enqueue(QUEUE_NAMES.IMAGES, 'generate-scene-image', {
          projectId: id,
          sceneId: scene.id,
        });
      }
    }

    await this.queue.publishProjectEvent({
      projectId: id,
      type: 'PROGRESS',
      stage: 'SCENES',
      status: 'GENERATING_IMAGES',
      message: `Génération de ${targets.length} image(s) 9:16 lancée...`,
    });

    return { queued: true, count: targets.length };
  }

  async regenerateSingleSceneImage(projectId: string, sceneId: string) {
    const scene = await this.prisma.scene.findFirst({ where: { id: sceneId, projectId } });
    if (!scene) throw new NotFoundException('Scène introuvable.');

    await this.prisma.scene.update({
      where: { id: sceneId },
      data: { status: 'IMAGE_GENERATING', errorLog: null },
    });
    await this.queue.enqueue(QUEUE_NAMES.IMAGES, 'generate-scene-image', {
      projectId,
      sceneId,
    });
    await this.queue.publishProjectEvent({
      projectId,
      type: 'SCENE_UPDATED',
      entityId: sceneId,
      status: 'IMAGE_GENERATING',
      message: `Régénération de l'image scène ${scene.order}...`,
    });

    return { queued: true, sceneId };
  }

  async triggerAudioPreview(id: string) {
    const project = await this.getProject(id);
    assertStageUnlocked('SCENES', project.validatedStages);

    const targets = project.scenes.filter((s) => !s.audioKey);
    if (targets.length === 0) {
      return { queued: false, message: 'Toutes les pistes voix off sont déjà prêtes.', count: 0 };
    }

    await this.queue.enqueue(QUEUE_NAMES.AUDIO, 'synthesize-project-audio', {
      projectId: id,
    });

    await this.queue.publishProjectEvent({
      projectId: id,
      type: 'PROGRESS',
      stage: 'SCENES',
      message: `Synthèse voix off Edge-TTS pour ${targets.length} scène(s)...`,
    });

    return { queued: true, count: targets.length };
  }

  // --- Étape 5 : Animation Vidéo (verrouillée tant que SCENES non validé) ---
  async triggerGenerateVideos(id: string, forceAll = false) {
    const project = await this.getProject(id);
    assertStageUnlocked('VIDEOS', project.validatedStages);

    const missingImages = project.scenes.filter((s) => !s.imageKey);
    if (missingImages.length > 0) {
      throw new BadRequestException(
        `Impossible de lancer la génération vidéo : ${missingImages.length} scène(s) n'ont pas d'image.`,
      );
    }

    let targets = forceAll
      ? project.scenes
      : project.scenes.filter((s) => !s.videoKey || s.status === 'FAILED');

    if (targets.length === 0) {
      return { queued: false, message: 'Tous les clips vidéo sont déjà générés.', count: 0 };
    }

    if (isDialogueScenesFormat(project.projectFormat)) {
      // Un second clic ne doit pas payer deux fois un clip déjà en cours.
      targets = targets.filter((s) => s.status !== 'VIDEO_GENERATING');
      if (targets.length === 0) {
        return { queued: false, message: 'Ces clips sont déjà en cours de génération.', count: 0 };
      }
      await this.assertDialogueClipsAffordable(project, targets);
    }

    await this.prisma.project.update({
      where: { id },
      data: {
        status: 'GENERATING_VIDEOS',
        currentStage: 'VIDEOS',
        errorMessage: null,
      },
    });

    // Des scènes raccordées se génèrent l'une après l'autre, sinon en parallèle.
    const chained =
      isDialogueScenesFormat(project.projectFormat) && targets.some((s) => s.continueFromPrevious);
    for (const scene of targets) {
      await this.prisma.scene.update({
        where: { id: scene.id },
        data: { status: 'VIDEO_GENERATING', errorLog: null },
      });
      if (!chained) {
        await this.queue.enqueue(QUEUE_NAMES.VIDEOS, 'animate-scene', {
          projectId: id,
          sceneId: scene.id,
        });
      }
    }
    if (chained) {
      await this.queue.enqueue(QUEUE_NAMES.VIDEOS, 'animate-dialogue-chain', {
        projectId: id,
        sceneIds: targets.map((s) => s.id),
      });
    }

    await this.queue.publishProjectEvent({
      projectId: id,
      type: 'PROGRESS',
      stage: 'VIDEOS',
      status: 'GENERATING_VIDEOS',
      message: `Animation de ${targets.length} scène(s) lancée...`,
    });

    return { queued: true, count: targets.length };
  }

  async regenerateSingleSceneVideo(projectId: string, sceneId: string, videoMode?: 'AI' | 'KEN_BURNS') {
    const project = await this.getProject(projectId);
    assertStageUnlocked('VIDEOS', project.validatedStages);

    const scene = await this.prisma.scene.findFirst({ where: { id: sceneId, projectId } });
    if (!scene) throw new NotFoundException('Scène introuvable.');
    if (!scene.imageKey) {
      throw new BadRequestException("Cette scène n'a pas encore d'image validée.");
    }
    if (isDialogueScenesFormat(project.projectFormat)) {
      if (videoMode === 'KEN_BURNS') {
        throw new BadRequestException('Les scènes dialoguées ont besoin de clips parlants : Ken Burns est indisponible.');
      }
      if (scene.status === 'VIDEO_GENERATING') {
        throw new BadRequestException('Ce clip est déjà en cours de génération.');
      }
      await this.assertDialogueClipsAffordable(project, [scene]);
    }

    await this.prisma.scene.update({
      where: { id: sceneId },
      data: {
        status: 'VIDEO_GENERATING',
        errorLog: null,
        ...(videoMode ? { videoMode } : {}),
      },
    });

    await this.queue.enqueue(QUEUE_NAMES.VIDEOS, 'animate-scene', {
      projectId,
      sceneId,
    });

    await this.queue.publishProjectEvent({
      projectId,
      type: 'SCENE_UPDATED',
      entityId: sceneId,
      status: 'VIDEO_GENERATING',
      message: `Régénération vidéo scène ${scene.order}...`,
    });

    return { queued: true, sceneId };
  }

  /** Refuse un lancement dont les répliques ne tiennent pas en 15 s, ou qui dépasse le plafond. */
  private async assertDialogueClipsAffordable(
    project: { id: string; videoResolution: string; videoBudgetUsd: number },
    targets: Array<{ order: number; dialogues: unknown }>,
  ): Promise<void> {
    const problems = findBlockingDialogueProblems(
      targets.map((s) => ({
        order: s.order,
        dialogues: Array.isArray(s.dialogues) ? (s.dialogues as DialogueLine[]) : [],
      })),
    );
    if (problems.length > 0) {
      throw new BadRequestException(`Corrigez les répliques avant de lancer les clips. ${problems.join(' ')}`);
    }

    const perClip = estimateCostUsd({
      model: 'grok-imagine-video-1.5',
      videoSeconds: DIALOGUE_SCENES_FORMAT.clipSeconds,
      resolution: project.videoResolution,
      inputImagesCount: 2,
    });
    const spent =
      (
        await this.prisma.jobLog.aggregate({
          where: { projectId: project.id, stage: { in: ['VIDEO', 'VIDEO_QA'] } },
          _sum: { costUsd: true },
        })
      )._sum.costUsd ?? 0;
    const needed = perClip * targets.length;
    if (spent + needed > project.videoBudgetUsd + 0.001) {
      throw new BadRequestException(
        `Plafond de dépense : ${targets.length} clip(s) coûtent environ ${needed.toFixed(2)} $, il reste ${Math.max(0, project.videoBudgetUsd - spent).toFixed(2)} $ sur ${project.videoBudgetUsd.toFixed(2)} $. Augmentez le plafond pour continuer.`,
      );
    }
  }

  // --- Étape 6 : Montage Final MP4 & Génération de Miniatures ---
  async triggerRender(id: string) {
    const project = await this.getProject(id);
    assertStageUnlocked('EXPORT', project.validatedStages);

    const missingVideos = project.scenes.filter((s) => !s.videoKey);
    if (missingVideos.length > 0) {
      throw new BadRequestException(
        `${missingVideos.length} scène(s) n'ont pas encore de clip vidéo pour le montage.`,
      );
    }

    await this.prisma.project.update({
      where: { id },
      data: {
        status: 'RENDERING',
        currentStage: 'EXPORT',
        progressPct: 15,
        errorMessage: null,
      },
    });

    await this.queue.enqueue(QUEUE_NAMES.RENDER, 'render-project', { projectId: id });
    await this.queue.publishProjectEvent({
      projectId: id,
      type: 'PROGRESS',
      stage: 'EXPORT',
      status: 'RENDERING',
      progressPct: 15,
      message: isDialogueScenesFormat(project.projectFormat)
        ? 'Montage : voix des clips, accroche et sous-titres...'
        : 'Assemblage FFmpeg (voix off, sous-titres dynamiques, musique duckée)...',
    });

    return { queued: true, stage: 'EXPORT' };
  }

  async triggerGenerateThumbnails(id: string) {
    const project = await this.getProject(id);
    if (!project.fullScript) {
      throw new BadRequestException('Un scénario est requis pour générer les propositions de miniatures.');
    }

    await this.queue.enqueue(QUEUE_NAMES.THUMBNAILS, 'propose-thumbnails', { projectId: id });
    await this.queue.publishProjectEvent({
      projectId: id,
      type: 'PROGRESS',
      stage: 'EXPORT',
      message: 'Génération de 3 propositions de miniatures virales...',
    });

    return { queued: true };
  }

  async updateThumbnail(
    projectId: string,
    thumbId: string,
    body: {
      hookTextFr?: string;
      visualPromptEn?: string;
      showTextOverlay?: boolean;
    },
  ) {
    const thumb = await this.prisma.thumbnailOption.findFirst({ where: { id: thumbId, projectId } });
    if (!thumb) throw new NotFoundException('Miniature introuvable.');

    const updated = await this.prisma.thumbnailOption.update({
      where: { id: thumbId },
      data: {
        ...(typeof body.hookTextFr === 'string' ? { hookTextFr: body.hookTextFr.trim() } : {}),
        ...(typeof body.visualPromptEn === 'string' ? { visualPromptEn: body.visualPromptEn.trim() } : {}),
        ...(typeof body.showTextOverlay === 'boolean' ? { showTextOverlay: body.showTextOverlay } : {}),
      },
    });

    // If only overlay text/toggle changed and rawImageKey exists, re-render overlay fast!
    if (
      thumb.rawImageKey &&
      (body.hookTextFr !== undefined || body.showTextOverlay !== undefined) &&
      body.visualPromptEn === undefined
    ) {
      await this.queue.enqueue(QUEUE_NAMES.THUMBNAILS, 'rerender-thumbnail-overlay', {
        projectId,
        thumbnailId: thumbId,
      });
    }

    return updated;
  }

  async regenerateThumbnail(projectId: string, thumbId: string) {
    const thumb = await this.prisma.thumbnailOption.findFirst({ where: { id: thumbId, projectId } });
    if (!thumb) throw new NotFoundException('Miniature introuvable.');

    await this.prisma.thumbnailOption.update({
      where: { id: thumbId },
      data: { status: 'GENERATING', errorLog: null },
    });

    await this.queue.enqueue(QUEUE_NAMES.THUMBNAILS, 'regenerate-thumbnail', {
      projectId,
      thumbnailId: thumbId,
    });

    return { queued: true, thumbnailId: thumbId };
  }

  async selectThumbnail(projectId: string, thumbId: string) {
    const thumb = await this.prisma.thumbnailOption.findFirst({ where: { id: thumbId, projectId } });
    if (!thumb) throw new NotFoundException('Miniature introuvable.');

    await this.prisma.thumbnailOption.updateMany({
      where: { projectId },
      data: { isSelected: false },
    });
    await this.prisma.thumbnailOption.update({
      where: { id: thumbId },
      data: { isSelected: true },
    });
    await this.prisma.project.update({
      where: { id: projectId },
      data: { selectedThumbnailId: thumbId },
    });

    await this.queue.publishProjectEvent({
      projectId,
      type: 'THUMBNAIL_UPDATED',
      entityId: thumbId,
      message: `Miniature "${thumb.conceptName}" sélectionnée.`,
    });

    return this.getProject(projectId);
  }

  async getJobLogs(projectId: string) {
    return this.prisma.jobLog.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
    });
  }
}
