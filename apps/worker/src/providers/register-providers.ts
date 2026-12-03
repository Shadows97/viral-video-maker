import { ProviderRegistry } from './provider-registry';
import { XaiScriptProvider } from './implementations/xai/xai-script.provider';
import { XaiImageProvider } from './implementations/xai/xai-image.provider';
import { XaiVideoProvider } from './implementations/xai/xai-video.provider';
import { FfmpegKenBurnsVideoProvider } from './implementations/ffmpeg/ken-burns-video.provider';
import { EdgeTtsProvider } from './implementations/tts/edge-tts.provider';
import { FfmpegRenderProvider } from './implementations/render/ffmpeg-render.provider';

/**
 * Point d'enregistrement central de tous les providers IA & médias.
 * Pour ajouter un provider V2 (ex. Anthropic, OpenAI, ElevenLabs, Kling),
 * instanciez votre classe ici et enregistrez-la dans le registre.
 */
export function createDefaultRegistry(): ProviderRegistry {
  const registry = new ProviderRegistry();

  registry
    .registerScript(new XaiScriptProvider())
    .registerImage(new XaiImageProvider())
    .registerVideo(new XaiVideoProvider())
    .registerVideo(new FfmpegKenBurnsVideoProvider())
    .registerTTS(new EdgeTtsProvider())
    .registerRender(new FfmpegRenderProvider());

  return registry;
}
