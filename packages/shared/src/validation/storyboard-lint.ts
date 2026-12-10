import { countFrenchWords, StructuredStoryboard } from '../schemas/storyboard.schema';

export type StoryboardIssueCode =
  | 'SPEAKER_NOT_IN_SCENE'
  | 'INVERTED_SPEAKER_OR_SELF_THIRD_PERSON'
  | 'TOO_MANY_SPEAKERS'
  | 'SPEECH_DENSITY_TOO_HIGH'
  | 'BEAT_MONOTONY'
  | 'TOTAL_DURATION_UNDER_60S'
  | 'NARRATION_DIALOGUE_MISMATCH'
  | 'FORBIDDEN_CAMERA_MOVE'
  | 'REPEATED_SHOT_TYPE'
  | 'TITLE_TOO_LONG'
  | 'TOO_MANY_CHARACTERS'
  | 'CHARACTER_VANISHED'
  | 'NON_VERBAL_LINE'
  | 'MONOLOGUE'
  | 'GROUNDED_MOVE'
  | 'CONTAINS_PUIS_SEQUENCE'
  | 'MISSING_FINAL_QUESTION'
  | 'STATIC_MOTION_PROMPT'
  | 'MISSING_REACTION_SHOT'
  | 'EMPTY_DIALOGUE_SCENE'
  | 'ROBOTIC_NARRATION_DIALOGUE'
  | 'TOO_FEW_SCENES_FOR_PACING'
  | 'WRONG_SCENE_COUNT'
  | 'WRONG_LINE_COUNT'
  | 'LINE_TOO_LONG'
  | 'WEAK_HOOK_LINE'
  | 'BAD_HOOK_TITLE'
  | 'TOO_MUCH_SILENCE'
  | 'MISSING_SCENE_STATE';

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

export interface HookOption {
  text: string;
  archetype?: string;
  /** Somme des quatre notes (clarté, curiosité, émotion, cohérence), sur 20. */
  score: number;
}

export interface StoryboardReviewSummary {
  appliedDoctorPass: boolean;
  changes: StoryboardReviewChange[];
  remainingIssues: StoryboardIssue[];
  /** Accroches proposées par le scénariste, de la mieux notée à la moins bien notée. */
  hookOptions?: HookOption[];
}

export function lintStoryboard(sb: StructuredStoryboard): StoryboardIssue[] {
  const issues: StoryboardIssue[] = [];
  let totalDuration = 0;
  let consecutiveBeat = '';
  let beatRun = 0;
  let prevShotType = '';

  if (countFrenchWords(sb.title_fr || '') > 5) {
    issues.push({
      sceneIndex: 0,
      code: 'TITLE_TOO_LONG',
      severity: 'warning',
      message: `Titre "${sb.title_fr}" > 5 mots (risque d’être tronqué sur la miniature/TikTok).`,
    });
  }

  if ((sb.cast_plan?.length ?? 0) > 3) {
    issues.push({
      sceneIndex: 0,
      code: 'TOO_MANY_CHARACTERS',
      severity: 'warning',
      message: `${sb.cast_plan!.length} personnages dans le casting (3 maximum recommandés pour la clarté).`,
    });
  }

  const isAnimatedDialogueShort = (sb.cast_plan?.length ?? 0) > 0;
  if (isAnimatedDialogueShort && sb.scenes.length < 14) {
    issues.push({
      sceneIndex: 0,
      code: 'TOO_FEW_SCENES_FOR_PACING',
      severity: 'warning',
      message: `${sb.scenes.length} scènes seulement — visez 15 à 18 plans dynamiques (4.0–4.5 s) pour un rythme nerveux >= 64 s.`,
    });
  }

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

    if (prevShotType && scene.shot_type && scene.shot_type === prevShotType) {
      issues.push({
        sceneIndex: scene.index,
        code: 'REPEATED_SHOT_TYPE',
        severity: 'warning',
        message: `Cadrage "${scene.shot_type}" identique au plan précédent (alternez MCU_SPEAKER / TWO_SHOT / ACTION_INSERT).`,
      });
    }
    prevShotType = scene.shot_type || '';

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

    if (isAnimatedDialogueShort && activeDialogues.length === 0 && !spokenText.trim()) {
      issues.push({
        sceneIndex: scene.index,
        code: 'EMPTY_DIALOGUE_SCENE',
        severity: 'error',
        message: 'Scène muette sans réplique : ajoutez un dialogue vif de 7 à 12 mots pour éviter un temps mort.',
      });
    }

    if (
      spokenText.trim() &&
      (/^(alors\s+je\b|mais\s+[A-ZÉÈÊÎÔÙ][a-zéèêîôù]+\b)/i.test(spokenText.trim()) ||
        /^(j['’]atteins\b|la\s+passerelle\s+craque\b|la\s+lanterne\s+tremble\b)/i.test(
          spokenText.trim(),
        ))
    ) {
      issues.push({
        sceneIndex: scene.index,
        code: 'ROBOTIC_NARRATION_DIALOGUE',
        severity: 'warning',
        message: `Réplique descriptive ou auto-narrée (« ${spokenText.trim()} ») : remplacez par une réplique directe et vivante.`,
      });
    }

    if (/\b(puis|et ensuite)\b/i.test(spokenText)) {
      issues.push({
        sceneIndex: scene.index,
        code: 'CONTAINS_PUIS_SEQUENCE',
        severity: 'warning',
        message: 'Présence de « puis / et ensuite » : vérifiez que le plan ne raconte qu’un seul événement.',
      });
    }

    const words = countFrenchWords(spokenText);
    const maxWords = Math.ceil(dur * 2.3) + 2;
    if (words > maxWords) {
      issues.push({
        sceneIndex: scene.index,
        code: 'SPEECH_DENSITY_TOO_HIGH',
        severity: 'warning',
        message: `${words} mots pour ${dur.toFixed(1)}s (${(words / dur).toFixed(1)} mots/s > 2.3 mots/s) — risque de débit précipité.`,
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

    const motionWords = motion.trim().split(/\s+/).filter(Boolean).length;
    const hasKineticCue =
      /\b(push|pull|pan|track|zoom|tilt|step|run|climb|fall|grab|hold|grip|turn|lean|reach|cry|shout|gasp|trembl|shiver|dodge|jump|walk|look|stare|smile|frown|nod|shake|hand|face|eye|act|react|gestur|move|motion|steady|locked|slow|subtle|breath|blink)\b/.test(
        motion,
      );
    if (motionWords < 5 || !hasKineticCue) {
      issues.push({
        sceneIndex: scene.index,
        code: 'STATIC_MOTION_PROMPT',
        severity: 'warning',
        message: `motion_prompt_en trop court ou trop statique (« ${scene.motion_prompt_en} ») — décrivez une action physique visible.`,
      });
    }
  }

  if (sb.scenes.length >= 10) {
    let twistIdx = -1;
    for (let i = 0; i < sb.scenes.length - 1; i++) {
      if (sb.scenes[i].beat === 'REHOOK_TWIST' || sb.scenes[i].beat === 'CLIMAX') {
        twistIdx = i;
      }
    }
    if (twistIdx >= 0) {
      const followUps = sb.scenes.slice(twistIdx + 1, twistIdx + 3);
      const hasReaction = followUps.some(
        (s) => s.shot_type === 'MCU_SPEAKER' || (s.estimated_duration || 5) <= 4.5,
      );
      if (!hasReaction) {
        issues.push({
          sceneIndex: sb.scenes[twistIdx].index,
          code: 'MISSING_REACTION_SHOT',
          severity: 'warning',
          message:
            'Ajoutez un plan court de réaction en gros plan (MCU_SPEAKER, <= 4,5 s) juste après le rebondissement principal.',
        });
      }
    }
  }

  const lastScene = sb.scenes[sb.scenes.length - 1];
  if (lastScene) {
    const lastActive = (lastScene.dialogues || []).filter((d) => d.line_fr?.trim());
    const lastText = (
      lastActive.length > 0
        ? lastActive[lastActive.length - 1].line_fr
        : lastScene.narration_fr || ''
    ).trim();
    if (lastText && (!lastText.endsWith('?') || countFrenchWords(lastText) > 12)) {
      issues.push({
        sceneIndex: lastScene.index,
        code: 'MISSING_FINAL_QUESTION',
        severity: 'warning',
        message: 'La dernière réplique devrait être une question courte au public (<= 12 mots, terminée par « ? »).',
      });
    }
  }

  if (sb.scenes.length >= 8 && totalDuration < 62) {
    issues.push({
      sceneIndex: 0,
      code: 'TOTAL_DURATION_UNDER_60S',
      severity: 'error',
      message: `Durée cumulée (${totalDuration.toFixed(1)}s) inférieure au seuil de monétisation TikTok de 60 s (cible >= 64 s).`,
    });
  }

  return issues;
}
