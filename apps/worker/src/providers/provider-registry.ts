import type {
  IImageProvider,
  IRenderProvider,
  IResearchProvider,
  IScriptProvider,
  ITTSProvider,
  IVideoProvider,
} from '@virale/shared';

export class ProviderRegistry {
  private readonly research = new Map<string, IResearchProvider>();
  private readonly script = new Map<string, IScriptProvider>();
  private readonly image = new Map<string, IImageProvider>();
  private readonly video = new Map<string, IVideoProvider>();
  private readonly tts = new Map<string, ITTSProvider>();
  private readonly render = new Map<string, IRenderProvider>();

  registerResearch(provider: IResearchProvider): this {
    this.research.set(provider.name, provider);
    return this;
  }

  registerScript(provider: IScriptProvider): this {
    this.script.set(provider.name, provider);
    return this;
  }

  registerImage(provider: IImageProvider): this {
    this.image.set(provider.name, provider);
    return this;
  }

  registerVideo(provider: IVideoProvider): this {
    this.video.set(provider.name, provider);
    return this;
  }

  registerTTS(provider: ITTSProvider): this {
    this.tts.set(provider.name, provider);
    return this;
  }

  registerRender(provider: IRenderProvider): this {
    this.render.set(provider.name, provider);
    return this;
  }

  getResearch(name: string): IResearchProvider {
    const p = this.research.get(name);
    if (!p) throw new Error(`Provider recherche introuvable dans le registre: "${name}"`);
    return p;
  }

  getScript(name: string): IScriptProvider {
    const p = this.script.get(name);
    if (!p) throw new Error(`Provider scénario introuvable dans le registre: "${name}"`);
    return p;
  }

  getImage(name: string): IImageProvider {
    const p = this.image.get(name);
    if (!p) throw new Error(`Provider image introuvable dans le registre: "${name}"`);
    return p;
  }

  getVideo(name: string): IVideoProvider {
    const p = this.video.get(name);
    if (!p) throw new Error(`Provider vidéo introuvable dans le registre: "${name}"`);
    return p;
  }

  getTTS(name: string): ITTSProvider {
    const p = this.tts.get(name);
    if (!p) throw new Error(`Provider TTS introuvable dans le registre: "${name}"`);
    return p;
  }

  getRender(name: string): IRenderProvider {
    const p = this.render.get(name);
    if (!p) throw new Error(`Provider rendu introuvable dans le registre: "${name}"`);
    return p;
  }

  async executeWithFallback<T>(params: {
    primaryName: string;
    fallbackName?: string | null;
    execute: (providerName: string) => Promise<T>;
    onFallback?: (primaryError: unknown, fallbackName: string) => void;
  }): Promise<{ result: T; usedProvider: string; usedFallback: boolean }> {
    try {
      const result = await params.execute(params.primaryName);
      return { result, usedProvider: params.primaryName, usedFallback: false };
    } catch (err) {
      if (!params.fallbackName || params.fallbackName === params.primaryName) {
        throw err;
      }
      params.onFallback?.(err, params.fallbackName);
      const result = await params.execute(params.fallbackName);
      return { result, usedProvider: params.fallbackName, usedFallback: true };
    }
  }
}
