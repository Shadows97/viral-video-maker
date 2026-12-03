import { ProviderRegistry } from './provider-registry';
import { XaiScriptProvider } from './implementations/xai/xai-script.provider';
import { XaiImageProvider } from './implementations/xai/xai-image.provider';
import { XaiVideoProvider } from './implementations/xai/xai-video.provider';
import { FfmpegKenBurnsVideoProvider } from './implementations/ffmpeg/ken-burns-video.provider';
import { EdgeTtsProvider } from './implementations/tts/edge-tts.provider';
import { GeminiTtsProvider } from './implementations/tts/gemini-tts.provider';
import { ElevenLabsProvider } from './implementations/tts/elevenlabs.provider';
import { FfmpegRenderProvider } from './implementations/render/ffmpeg-render.provider';

/**
 * Point d'enregistrement central de tous les providers IA & médias.
 */
export function createDefaultRegistry(): ProviderRegistry {
  const registry = new ProviderRegistry();

  registry
    .registerScript(new XaiScriptProvider())
    .registerImage(new XaiImageProvider())
    .registerVideo(new XaiVideoProvider())
    .registerVideo(new FfmpegKenBurnsVideoProvider())
    .registerTTS(new EdgeTtsProvider())
    .registerTTS(new GeminiTtsProvider())
    .registerTTS(new ElevenLabsProvider())
    .registerRender(new FfmpegRenderProvider());

  return registry;
}
