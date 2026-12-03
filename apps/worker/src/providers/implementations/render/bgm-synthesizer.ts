import { execFile } from 'child_process';
import { join } from 'path';
import { promisify } from 'util';
import { BgmMood } from '@virale/shared';

const execFileAsync = promisify(execFile);

/**
 * Synthesizes a genuine polyphonic emotional musical score (warm piano-strings chord progression
 * with gentle harmonic envelopes + soft reverb + subtle 0:00 cinematic hook swell) via FFmpeg lavfi.
 * Replaces flat pink noise when no custom MP3 is selected!
 */
export async function synthesizeMoodBgm(
  workDir: string,
  durationSec: number,
  mood: BgmMood = 'DRAMATIC_PIANO',
): Promise<string> {
  const outPath = join(workDir, 'mood_bgm.wav');
  const d = Math.max(2, Math.ceil(durationSec) + 2);

  let expr: string;
  let postFilter = 'lowpass=f=2400,aecho=0.8:0.85:180|360:0.28|0.18';

  switch (mood) {
    case 'FAIRY_WONDER': {
      // Magical celesta/harp progression: Dmaj -> Bm -> Gmaj -> Asus4 (3.0s bars)
      expr = [
        '0.22*exp(-0.9*mod(t,1.5))*(',
        'if(lt(mod(floor(t/3),4),1), sin(2*PI*293.66*t)+0.7*sin(2*PI*369.99*t)+0.6*sin(2*PI*440*t)+0.35*sin(2*PI*587.33*t),',
        'if(lt(mod(floor(t/3),4),2), sin(2*PI*246.94*t)+0.7*sin(2*PI*293.66*t)+0.6*sin(2*PI*369.99*t)+0.35*sin(2*PI*493.88*t),',
        'if(lt(mod(floor(t/3),4),3), sin(2*PI*196.00*t)+0.7*sin(2*PI*246.94*t)+0.6*sin(2*PI*293.66*t)+0.35*sin(2*PI*392.00*t),',
        'sin(2*PI*220.00*t)+0.7*sin(2*PI*293.66*t)+0.6*sin(2*PI*329.63*t)+0.35*sin(2*PI*440.00*t))))',
        ')',
      ].join('');
      postFilter = 'lowpass=f=3200,aecho=0.8:0.88:220|440:0.32|0.22';
      break;
    }
    case 'SUSPENSE_PAD': {
      // Dark cinematic tension drone + slow minor pulse: Dm -> Bb -> Gm -> A
      expr = [
        '0.20*(0.65+0.35*sin(2*PI*0.33*t))*(',
        'if(lt(mod(floor(t/4),4),1), sin(2*PI*146.83*t)+0.6*sin(2*PI*220*t)+0.4*sin(2*PI*349.23*t),',
        'if(lt(mod(floor(t/4),4),2), sin(2*PI*116.54*t)+0.6*sin(2*PI*174.61*t)+0.4*sin(2*PI*293.66*t),',
        'if(lt(mod(floor(t/4),4),3), sin(2*PI*98.00*t)+0.6*sin(2*PI*146.83*t)+0.4*sin(2*PI*233.08*t),',
        'sin(2*PI*110.00*t)+0.6*sin(2*PI*164.81*t)+0.4*sin(2*PI*277.18*t))))',
        ')',
      ].join('');
      postFilter = 'lowpass=f=1400,aecho=0.8:0.88:260:0.3';
      break;
    }
    case 'LIGHT_PLUCK': {
      // Gentle warm comedic/story pluck: C -> Am -> F -> G (1.0s soft plucks)
      expr = [
        '0.24*exp(-2.4*mod(t,0.75))*(',
        'if(lt(mod(floor(t/3),4),1), sin(2*PI*261.63*t)+0.6*sin(2*PI*329.63*t)+0.5*sin(2*PI*392.00*t),',
        'if(lt(mod(floor(t/3),4),2), sin(2*PI*220.00*t)+0.6*sin(2*PI*261.63*t)+0.5*sin(2*PI*329.63*t),',
        'if(lt(mod(floor(t/3),4),3), sin(2*PI*174.61*t)+0.6*sin(2*PI*220.00*t)+0.5*sin(2*PI*261.63*t),',
        'sin(2*PI*196.00*t)+0.6*sin(2*PI*246.94*t)+0.5*sin(2*PI*293.66*t))))',
        ')',
      ].join('');
      break;
    }
    case 'DRAMATIC_PIANO':
    case 'AUTO':
    default: {
      // Emotional melancholic piano & warm strings progression (@dramafruit signature): Am -> F -> C -> G (3.2s bars)
      expr = [
        '(0.22*exp(-0.65*mod(t,1.6))+0.08)*(1-exp(-12*mod(t,1.6)))*(',
        'if(lt(mod(floor(t/3.2),4),1), 0.8*sin(2*PI*110.00*t)+sin(2*PI*220.00*t)+0.75*sin(2*PI*261.63*t)+0.65*sin(2*PI*329.63*t)+0.25*sin(2*PI*440*t),',
        'if(lt(mod(floor(t/3.2),4),2), 0.8*sin(2*PI*87.31*t)+sin(2*PI*174.61*t)+0.75*sin(2*PI*220.00*t)+0.65*sin(2*PI*261.63*t)+0.25*sin(2*PI*349.23*t),',
        'if(lt(mod(floor(t/3.2),4),3), 0.8*sin(2*PI*130.81*t)+sin(2*PI*261.63*t)+0.75*sin(2*PI*329.63*t)+0.65*sin(2*PI*392.00*t)+0.25*sin(2*PI*523.25*t),',
        '0.8*sin(2*PI*98.00*t)+sin(2*PI*196.00*t)+0.75*sin(2*PI*246.94*t)+0.65*sin(2*PI*293.66*t)+0.25*sin(2*PI*392.00*t))))',
        ') + 0.30*exp(-3.5*t)*sin(2*PI*65.41*t)',
      ].join('');
      break;
    }
  }

  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'warning',
      '-f',
      'lavfi',
      '-i',
      `aevalsrc='${expr}':s=48000:d=${d}`,
      '-af',
      `${postFilter},aformat=sample_rates=48000:channel_layouts=stereo`,
      outPath,
    ],
    { timeout: 60_000 },
  );

  return outPath;
}
