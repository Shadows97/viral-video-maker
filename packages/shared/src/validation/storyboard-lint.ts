import { countFrenchWords, StructuredStoryboard } from '../schemas/storyboard.schema';

export type StoryboardIssueCode =
  | 'SPEAKER_NOT_IN_SCENE'
  | 'INVERTED_SPEAKER_OR_SELF_THIRD_PERSON'
  | 'TOO_MANY_SPEAKERS'
  | 'SPEECH_DENSITY_TOO_HIGH'
  | 'BEAT_MONOTONY'
  | 'TOTAL_DURATION_UNDER_60S'
  | 'NARRATION_DIALOGUE_MISMATCH'
  | 'FORBIDDEN_CAMERA_MOVE';

export interface StoryboardIssue {
  sceneIndex: number;
  code: StoryboardIssueCode;
  severity: 'error' | 'warning';
  message: string;
}

export interface StoryboardReviewChange {
  sceneIndex: number;
  field: string;
  summary: string;
}

export interface StoryboardReviewSummary {
  appliedDoctorPass: boolean;
  changes: StoryboardReviewChange[];
  remainingIssues: StoryboardIssue[];
}

export function lintStoryboard(sb: StructuredStoryboard): StoryboardIssue[] {
  const issues: StoryboardIssue[] = [];
  let totalDuration = 0;
  let consecutiveBeat = '';
  let beatRun = 0;

  for (const scene of sb.scenes) {
    const dur = Math.max(2, scene.estimated_duration || 4);
    totalDuration += dur;

    if (scene.beat === consecutiveBeat) {
      beatRun++;
      if (beatRun > 4) {
        issues.push({
          sceneIndex: scene.index,
          code: 'BEAT_MONOTONY',
          severity: 'warning',
          message: `Plus de 4 scènes consécutives avec le même beat "${scene.beat}".`,
        });
      }
    } else {
      consecutiveBeat = scene.beat;
      beatRun = 1;
    }

    const visibleLower = (scene.characters_in_scene || []).map((c) => c.trim().toLowerCase());
    const activeDialogues = (scene.dialogues || []).filter((d) => d.line_fr?.trim());
    const uniqueSpeakers = new Set(activeDialogues.map((d) => d.speaker.trim().toLowerCase()));

    if (uniqueSpeakers.size > 2 || activeDialogues.length > 2) {
      issues.push({
        sceneIndex: scene.index,
        code: 'TOO_MANY_SPEAKERS',
        severity: 'error',
        message: `${uniqueSpeakers.size} locuteurs / ${activeDialogues.length} répliques dans un seul plan (max 2 répliques courtes).`,
      });
    }

    for (const dlg of activeDialogues) {
      const spk = dlg.speaker.trim();
      const spkLower = spk.toLowerCase();
      const line = dlg.line_fr.trim();
      const lineLower = line.toLowerCase();

      // Speaker must be visible unless it's explicitly an ACTION_INSERT close-up on hands/prop
      if (
        scene.shot_type !== 'ACTION_INSERT' &&
        visibleLower.length > 0 &&
        !visibleLower.some((v) => v.includes(spkLower) || spkLower.includes(v))
      ) {
        issues.push({
          sceneIndex: scene.index,
          code: 'SPEAKER_NOT_IN_SCENE',
          severity: 'error',
          message: `Le locuteur "${spk}" parle mais est absent de characters_in_scene ([${scene.characters_in_scene.join(', ')}]).`,
        });
      }

      // Detect inverted speaker: character addressing themselves by their own name at start/end ("Victor, tu...", "Non, Topazito")
      // unless introducing themselves ("je suis X", "je m'appelle X", "c'est X")
      if (spkLower.length >= 3 && lineLower.includes(spkLower)) {
        const isSelfIntro =
          new RegExp(`(je\\s+suis|m['’]appelle|moi\\s+c['’]est|voici)\\s+[^.!?]{0,20}${spkLower}`, 'i').test(
            line,
          );
        if (!isSelfIntro) {
          issues.push({
            sceneIndex: scene.index,
            code: 'INVERTED_SPEAKER_OR_SELF_THIRD_PERSON',
            severity: 'error',
            message: `Inversion probable de locuteur : "${spk}" prononce son propre nom dans « ${line} » (cette réplique est probablement dite PAR un autre personnage À ${spk}).`,
          });
        }
      }
    }

    if (activeDialogues.length > 0) {
      const joined = activeDialogues.map((d) => d.line_fr.trim()).join(' ');
      if (scene.narration_fr.trim() && scene.narration_fr.trim() !== joined) {
        issues.push({
          sceneIndex: scene.index,
          code: 'NARRATION_DIALOGUE_MISMATCH',
          severity: 'warning',
          message: 'narration_fr ne correspond pas exactement aux répliques dialogues.',
        });
      }
    }

    const spokenText =
      activeDialogues.length > 0
        ? activeDialogues.map((d) => d.line_fr).join(' ')
        : scene.narration_fr || '';
    const words = countFrenchWords(spokenText);
    const maxWords = Math.ceil(dur * 2.8) + 2;
    if (words > maxWords) {
      issues.push({
        sceneIndex: scene.index,
        code: 'SPEECH_DENSITY_TOO_HIGH',
        severity: 'warning',
        message: `${words} mots pour ${dur.toFixed(1)}s (${(words / dur).toFixed(1)} mots/s) — risque de débit précipité.`,
      });
    }

    const motion = (scene.motion_prompt_en || '').toLowerCase();
    if (
      /\b(whip[\s-]*pan|outside\s+to\s+inside|360[\s-]*degree|camera\s+cuts?\s+to)\b/.test(motion)
    ) {
      issues.push({
        sceneIndex: scene.index,
        code: 'FORBIDDEN_CAMERA_MOVE',
        severity: 'error',
        message: `Mouvement caméra interdit dans motion_prompt_en: "${scene.motion_prompt_en}".`,
      });
    }
  }

  if (sb.scenes.length >= 8 && totalDuration < 58) {
    issues.push({
      sceneIndex: 0,
      code: 'TOTAL_DURATION_UNDER_60S',
      severity: 'error',
      message: `Durée cumulée (${totalDuration.toFixed(1)}s) inférieure au seuil de monétisation TikTok de 60 s.`,
    });
  }

  return issues;
}
