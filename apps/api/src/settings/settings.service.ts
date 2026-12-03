import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  ALL_VOICE_OPTIONS,
  DEFAULT_CHARACTER_SYSTEM_PROMPT,
  DEFAULT_DIALOGUE_SCRIPT_SYSTEM_PROMPT,
  DEFAULT_RESEARCH_SYSTEM_PROMPT,
  DEFAULT_ROUTING_CONFIG,
  DEFAULT_SCRIPT_SYSTEM_PROMPT,
  DEFAULT_SUBTITLE_STYLE,
  DEFAULT_THUMBNAIL_SYSTEM_PROMPT,
  PipelineRoutingConfigSchema,
  PROMPT_ENGINE_VERSION,
  PROVIDER_CATALOG,
  SubtitleStyleSchema,
} from '@virale/shared';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class SettingsService implements OnModuleInit {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDefaults();
  }

  async ensureDefaults(): Promise<void> {
    const existing = await this.prisma.appSetting.findUnique({ where: { id: 'default' } });
    if (!existing) {
      await this.prisma.appSetting.create({
        data: {
          id: 'default',
          defaultRoutingConfig: DEFAULT_ROUTING_CONFIG,
          defaultSubtitleStyle: DEFAULT_SUBTITLE_STYLE,
          researchSystemPrompt: DEFAULT_RESEARCH_SYSTEM_PROMPT,
          scriptSystemPrompt: DEFAULT_SCRIPT_SYSTEM_PROMPT,
          dialogueScriptSystemPrompt: DEFAULT_DIALOGUE_SCRIPT_SYSTEM_PROMPT,
          characterSystemPrompt: DEFAULT_CHARACTER_SYSTEM_PROMPT,
          thumbnailSystemPrompt: DEFAULT_THUMBNAIL_SYSTEM_PROMPT,
          retentionDays: Number(process.env.MEDIA_RETENTION_DAYS || 14),
        },
      });
      this.logger.log('Seeded default AppSetting');
    } else {
      // Auto-upgrade legacy v1 seeded system prompts to v2 director prompts
      const updates: Record<string, string> = {};
      if (!existing.researchSystemPrompt?.includes(PROMPT_ENGINE_VERSION)) {
        updates.researchSystemPrompt = DEFAULT_RESEARCH_SYSTEM_PROMPT;
      }
      if (!existing.scriptSystemPrompt?.includes(PROMPT_ENGINE_VERSION)) {
        updates.scriptSystemPrompt = DEFAULT_SCRIPT_SYSTEM_PROMPT;
      }
      if (!existing.dialogueScriptSystemPrompt?.includes(PROMPT_ENGINE_VERSION)) {
        updates.dialogueScriptSystemPrompt = DEFAULT_DIALOGUE_SCRIPT_SYSTEM_PROMPT;
        updates.characterSystemPrompt = DEFAULT_CHARACTER_SYSTEM_PROMPT;
      }
      if (!existing.thumbnailSystemPrompt?.includes(PROMPT_ENGINE_VERSION)) {
        updates.thumbnailSystemPrompt = DEFAULT_THUMBNAIL_SYSTEM_PROMPT;
      }
      if (Object.keys(updates).length > 0) {
        await this.prisma.appSetting.update({
          where: { id: 'default' },
          data: updates,
        });
        this.logger.log(`Upgraded AppSetting system prompts to ${PROMPT_ENGINE_VERSION}`);
      }
    }

    const presetsCount = await this.prisma.pipelinePreset.count();
    if (presetsCount === 0) {
      await this.prisma.pipelinePreset.createMany({
        data: [
          {
            name: 'Full Grok V1 (Qualité Max)',
            description: '100 % clé API xAI (Live Search, Script, Images 9:16, Vidéo IA) + Edge-TTS + FFmpeg',
            routingConfig: DEFAULT_ROUTING_CONFIG,
            subtitleStyle: DEFAULT_SUBTITLE_STYLE,
            isDefault: true,
          },
          {
            name: 'Grok Éco (Ken Burns 0 € Vidéo)',
            description: 'Grok pour Recherche/Script/Images 9:16 + animation caméra FFmpeg Ken Burns sans coût vidéo',
            routingConfig: {
              ...DEFAULT_ROUTING_CONFIG,
              video: {
                provider: 'ffmpeg-ken-burns',
                model: 'ken-burns-30fps',
                fallback: null,
              },
            },
            subtitleStyle: DEFAULT_SUBTITLE_STYLE,
            isDefault: false,
          },
        ],
      });
      this.logger.log('Seeded default PipelinePresets');
    }
  }

  async getSettings() {
    await this.ensureDefaults();
    const setting = await this.prisma.appSetting.findUniqueOrThrow({ where: { id: 'default' } });
    return {
      ...setting,
      dialogueScriptSystemPrompt:
        setting.dialogueScriptSystemPrompt || DEFAULT_DIALOGUE_SCRIPT_SYSTEM_PROMPT,
      providerCatalog: PROVIDER_CATALOG,
      frenchVoices: ALL_VOICE_OPTIONS,
      defaultPrompts: {
        researchSystemPrompt: DEFAULT_RESEARCH_SYSTEM_PROMPT,
        scriptSystemPrompt: DEFAULT_SCRIPT_SYSTEM_PROMPT,
        dialogueScriptSystemPrompt: DEFAULT_DIALOGUE_SCRIPT_SYSTEM_PROMPT,
        characterSystemPrompt: DEFAULT_CHARACTER_SYSTEM_PROMPT,
        thumbnailSystemPrompt: DEFAULT_THUMBNAIL_SYSTEM_PROMPT,
      },
    };
  }

  async updateSettings(body: {
    defaultRoutingConfig?: unknown;
    defaultSubtitleStyle?: unknown;
    researchSystemPrompt?: string;
    scriptSystemPrompt?: string;
    dialogueScriptSystemPrompt?: string;
    characterSystemPrompt?: string;
    thumbnailSystemPrompt?: string;
    retentionDays?: number;
  }) {
    await this.ensureDefaults();
    const data: Record<string, unknown> = {};

    if (body.defaultRoutingConfig !== undefined) {
      const parsed = PipelineRoutingConfigSchema.safeParse(body.defaultRoutingConfig);
      if (!parsed.success) {
        throw new BadRequestException(parsed.error.flatten());
      }
      data.defaultRoutingConfig = parsed.data;
    }

    if (body.defaultSubtitleStyle !== undefined) {
      const parsed = SubtitleStyleSchema.safeParse(body.defaultSubtitleStyle);
      if (!parsed.success) {
        throw new BadRequestException(parsed.error.flatten());
      }
      data.defaultSubtitleStyle = parsed.data;
    }

    if (typeof body.researchSystemPrompt === 'string') {
      data.researchSystemPrompt = body.researchSystemPrompt;
    }
    if (typeof body.scriptSystemPrompt === 'string') {
      data.scriptSystemPrompt = body.scriptSystemPrompt;
    }
    if (typeof body.dialogueScriptSystemPrompt === 'string') {
      data.dialogueScriptSystemPrompt = body.dialogueScriptSystemPrompt;
    }
    if (typeof body.characterSystemPrompt === 'string') {
      data.characterSystemPrompt = body.characterSystemPrompt;
    }
    if (typeof body.thumbnailSystemPrompt === 'string') {
      data.thumbnailSystemPrompt = body.thumbnailSystemPrompt;
    }
    if (typeof body.retentionDays === 'number' && body.retentionDays >= 1 && body.retentionDays <= 365) {
      data.retentionDays = Math.floor(body.retentionDays);
    }

    return this.prisma.appSetting.update({
      where: { id: 'default' },
      data,
    });
  }

  async listPresets() {
    await this.ensureDefaults();
    return this.prisma.pipelinePreset.findMany({ orderBy: [{ isDefault: 'desc' }, { name: 'asc' }] });
  }

  async createPreset(body: {
    name: string;
    description?: string;
    routingConfig: unknown;
    subtitleStyle?: unknown;
    systemPromptTemplate?: string;
    musicAssetId?: string;
  }) {
    const routing = PipelineRoutingConfigSchema.parse(body.routingConfig);
    const subtitleStyle = SubtitleStyleSchema.parse(body.subtitleStyle ?? DEFAULT_SUBTITLE_STYLE);
    return this.prisma.pipelinePreset.create({
      data: {
        name: body.name.trim(),
        description: body.description?.trim() || '',
        routingConfig: routing,
        subtitleStyle,
        systemPromptTemplate: body.systemPromptTemplate || null,
        musicAssetId: body.musicAssetId || null,
      },
    });
  }

  async deletePreset(id: string) {
    await this.prisma.pipelinePreset.delete({ where: { id } });
    return { deleted: true };
  }

  async listMusic() {
    return this.prisma.musicAsset.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async uploadMusic(file: Express.Multer.File, name?: string) {
    if (!file) throw new BadRequestException('Fichier audio manquant.');
    const safeName = (name?.trim() || file.originalname).replace(/\.[^.]+$/, '');
    const ext = file.originalname.split('.').pop()?.toLowerCase() || 'mp3';
    const key = `music/${Date.now()}-${safeName.replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
    await this.storage.uploadBuffer(key, file.buffer, file.mimetype || 'audio/mpeg');
    return this.prisma.musicAsset.create({
      data: {
        name: safeName,
        s3Key: key,
      },
    });
  }

  async deleteMusic(id: string) {
    await this.prisma.musicAsset.delete({ where: { id } });
    return { deleted: true };
  }
}
