import { execFile } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';
import {
  IVideoProvider,
  MediaAsset,
  ProviderExecutionContext,
  ProviderResult,
  VideoRequest,
} from '@virale/shared';

const execFileAsync = promisify(execFile);

export class FfmpegKenBurnsVideoProvider implements IVideoProvider {
  readonly name = 'ffmpeg-ken-burns';

  async animateScene(
    req: VideoRequest,
    _ctx: ProviderExecutionContext,
  ): Promise<ProviderResult<MediaAsset>> {
    const startedAt = Date.now();
    const durationSec = Math.max(2, Math.min(req.durationSec || 4, 12));
    const fps = 30;
    const totalFrames = Math.round(durationSec * fps);
    const workDir = mkdtempSync(join(tmpdir(), 'virale-kb-'));

    try {
      const ext = req.imageMimeType.includes('jpeg') ? 'jpg' : 'png';
      const inputPath = join(workDir, `input.${ext}`);
      const outputPath = join(workDir, 'clip.mp4');
      writeFileSync(inputPath, req.imageBuffer);

      // Vary camera motion across scenes for dynamic pacing
      const mode = (req.sceneIndex ?? 0) % 4;
      let zoompanExpr: string;
      if (mode === 0) {
        // Smooth zoom-in centered
        zoompanExpr = `zoompan=z='min(zoom+0.0012,1.16)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1080x1920:fps=${fps}`;
      } else if (mode === 1) {
        // Smooth zoom-out
        zoompanExpr = `zoompan=z='if(eq(on,1),1.15,max(zoom-0.0012,1.0))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1080x1920:fps=${fps}`;
      } else if (mode === 2) {
        // Slow pan left -> right with slight zoom
        zoompanExpr = `zoompan=z='1.12':x='(iw-iw/zoom)*(on/${totalFrames})':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1080x1920:fps=${fps}`;
      } else {
        // Slow pan right -> left with slight zoom
        zoompanExpr = `zoompan=z='1.12':x='(iw-iw/zoom)*(1-on/${totalFrames})':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1080x1920:fps=${fps}`;
      }

      // Upscale input cleanly to 9:16 2160x3840 first so zoompan never jitters or distorts
      const vf = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,scale=2160:3840,${zoompanExpr},format=yuv420p`;

      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-loop',
          '1',
          '-i',
          inputPath,
          '-vf',
          vf,
          '-t',
          durationSec.toFixed(2),
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '20',
          '-pix_fmt',
          'yuv420p',
          '-r',
          String(fps),
          outputPath,
        ],
        { timeout: 120_000 },
      );

      const buffer = readFileSync(outputPath);

      return {
        data: {
          buffer,
          mimeType: 'video/mp4',
          extension: 'mp4',
          width: 1080,
          height: 1920,
          durationMs: Math.round(durationSec * 1000),
        },
        usage: {
          provider: this.name,
          model: 'ken-burns-30fps',
          videoSeconds: durationSec,
          costUsd: 0,
          durationMs: Date.now() - startedAt,
        },
      };
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }
}
