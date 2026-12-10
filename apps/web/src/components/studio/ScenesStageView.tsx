'use client';

import { DIALOGUE_SCENES_FORMAT, estimateCostUsd, isDialogueFormat } from '@virale/shared';
import { useState } from 'react';
import {
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Mic,
  RefreshCw,
  Repeat,
  Sparkles,
  Zap,
} from 'lucide-react';
import { apiFetch, mediaUrl, ProjectDetailDto, SceneDto } from '@/lib/api';
import { AnimaticPlayer } from './AnimaticPlayer';

interface ScenesStageViewProps {
  project: ProjectDetailDto;
  onRefresh: () => Promise<void>;
  onStageValidated: () => void;
}

export function ScenesStageView({ project, onRefresh, onStageValidated }: ScenesStageViewProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [promptDrafts, setPromptDrafts] = useState<Record<string, { imagePrompt?: string; motionPrompt?: string }>>({});

  const totalScenes = project.scenes.length;
  const readyImages = project.scenes.filter((s) => Boolean(s.imageKey)).length;
  const generatingAny = project.scenes.some((s) => s.status === 'IMAGE_GENERATING');
  const allImagesReady = totalScenes > 0 && readyImages === totalScenes;

  const aiVideoScenesCount = project.scenes.filter((s) => s.videoMode === 'AI').length;
  // Les scènes dialoguées tournent des clips de 15 s, bien plus chers que les plans courts.
  const clipCostUsd =
    project.projectFormat === 'DIALOGUE_SCENES'
      ? estimateCostUsd({
          model: 'grok-imagine-video-1.5',
          videoSeconds: DIALOGUE_SCENES_FORMAT.clipSeconds,
          resolution: project.videoResolution || '720p',
          inputImagesCount: 2,
        })
      : 4 * 0.05;
  const estVideoCost = (aiVideoScenesCount * clipCostUsd).toFixed(2);

  async function handleGenerateImages(force = false) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/generate-images${force ? '?force=true' : ''}`, {
        method: 'POST',
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateAudioPreview() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/generate-audio-preview`, { method: 'POST' });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerateSceneImage(scene: SceneDto) {
    setError(null);
    try {
      const draft = promptDrafts[scene.id];
      if (draft) {
        await apiFetch(`/projects/${project.id}/scenes/${scene.id}`, {
          method: 'PATCH',
          body: JSON.stringify(draft),
        });
      }
      await apiFetch(`/projects/${project.id}/scenes/${scene.id}/regenerate-image`, {
        method: 'POST',
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleToggleVideoMode(scene: SceneDto, mode: 'AI' | 'KEN_BURNS') {
    await apiFetch(`/projects/${project.id}/scenes/${scene.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ videoMode: mode }),
    });
    await onRefresh();
  }

  async function handleSetAllVideoMode(mode: 'AI' | 'KEN_BURNS') {
    setBusy(true);
    try {
      await apiFetch(`/projects/${project.id}/scenes/video-mode`, {
        method: 'POST',
        body: JSON.stringify({ videoMode: mode }),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleClosedLoop(checked: boolean) {
    await apiFetch(`/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ closedLoopEnding: checked }),
    });
    await onRefresh();
  }

  async function handleApplyClosedLoopNow() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/scenes/apply-closed-loop`, { method: 'POST' });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleValidateScenes() {
    setBusy(true);
    setError(null);
    try {
      // Save any dirty motion/image prompts before moving to Video stage
      for (const [sceneId, draft] of Object.entries(promptDrafts)) {
        await apiFetch(`/projects/${project.id}/scenes/${sceneId}`, {
          method: 'PATCH',
          body: JSON.stringify(draft),
        });
      }
      setPromptDrafts({});
      await apiFetch(`/projects/${project.id}/validate-stage`, {
        method: 'POST',
        body: JSON.stringify({ stage: 'SCENES' }),
      });
      await onRefresh();
      onStageValidated();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Stage 4 Action Header */}
      <div className="rounded-2xl border border-studio-border bg-studio-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              Étape 4 — Images des scènes ({readyImages}/{totalScenes})
            </h2>
            <p className="text-sm text-zinc-400">
              Vérifiez les images avant d’animer la vidéo. Vous pouvez refaire une seule image ratée sans toucher aux autres.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || generatingAny}
              onClick={() => handleGenerateImages(false)}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {generatingAny ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImageIcon className="h-4 w-4" />
              )}
              {readyImages === 0
                ? `Créer les ${totalScenes} images`
                : readyImages < totalScenes
                  ? `Terminer (${totalScenes - readyImages} restantes)`
                  : 'Toutes les images sont prêtes'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleGenerateAudioPreview}
              className="inline-flex items-center gap-1.5 rounded-xl border border-studio-border bg-studio-card px-3.5 py-2.5 text-xs font-semibold text-zinc-200 hover:border-violet-500"
              title="Permet d'écouter un aperçu gratuit des voix sur les images avant d'animer"
            >
              <Mic className="h-4 w-4 text-violet-400" />
              Écouter un aperçu (gratuit)
            </button>
          </div>
        </div>

        {/* Unified Character Sheet Active Banner + Closed Loop TikTok Option */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-studio-border pt-4">
          <div className="flex flex-wrap items-center gap-3">
            {project.characterSheetImageKey &&
              project.characterSheetMode !== 'INDIVIDUAL_PORTRAITS' && (
                <div className="flex items-center gap-2.5 rounded-xl border border-fuchsia-500/35 bg-fuchsia-950/20 px-3 py-1.5">
                  <img
                    src={mediaUrl(project.characterSheetImageKey)}
                    alt="Image modèle"
                    className="h-10 w-6 rounded object-cover"
                  />
                  <div className="text-[11px]">
                    <div className="inline-flex items-center gap-1 font-bold text-fuchsia-200">
                      <Layers className="h-3 w-3" />
                      Image modèle des personnages active
                    </div>
                    <div className="text-zinc-400">
                      Chaque scène garde exactement les mêmes visages et tenues.
                    </div>
                  </div>
                </div>
              )}

            <label
              title="Copie l'image de la scène 1 à la toute fin pour boucler la vidéo en continu. Déconseillé si la fin se passe ailleurs !"
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-studio-border bg-studio-bg px-3 py-2 text-xs text-zinc-200"
            >
              <input
                type="checkbox"
                checked={Boolean(project.closedLoopEnding)}
                onChange={(e) => handleToggleClosedLoop(e.target.checked)}
              />
              <Repeat className="h-3.5 w-3.5 text-emerald-400" />
              <span>
                Boucle fluide avec le début
                {isDialogueFormat(project.projectFormat) && (
                  <span className="ml-1.5 text-[10px] text-amber-300">
                    (déconseillé si votre fin révèle un secret ailleurs)
                  </span>
                )}
              </span>
            </label>

            {project.scenes[0]?.imageKey && project.scenes.length >= 2 && (
              <button
                type="button"
                disabled={busy}
                onClick={handleApplyClosedLoopNow}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/40"
              >
                <Repeat className="h-3.5 w-3.5" />
                Reprendre l’image 1 pour la fin (gratuit)
              </button>
            )}
          </div>
        </div>

        {/* Bulk Animation Mode selector + Validation Gate */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-studio-border pt-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-400">Type d’animation à l’étape suivante :</span>
            <button
              type="button"
              onClick={() => handleSetAllVideoMode('AI')}
              className="inline-flex items-center gap-1 rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1 font-semibold text-zinc-200 hover:border-violet-500"
            >
              <Sparkles className="h-3.5 w-3.5 text-violet-400" />
              Tout en animation complète
            </button>
            <button
              type="button"
              onClick={() => handleSetAllVideoMode('KEN_BURNS')}
              className="inline-flex items-center gap-1 rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1 font-semibold text-emerald-300 hover:border-emerald-500"
            >
              <Zap className="h-3.5 w-3.5" />
              Tout en zoom léger (gratuit)
            </button>
            <span className="text-zinc-400">
              ({aiVideoScenesCount} animées / {totalScenes - aiVideoScenesCount} zoom léger — ~${estVideoCost})
            </span>
          </div>

          <button
            type="button"
            disabled={!allImagesReady || busy || generatingAny}
            onClick={handleValidateScenes}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
          >
            <CheckCircle2 className="h-4 w-4" />
            Valider les images → Animer les clips
          </button>
        </div>
      </div>

      {/* Dedicated 9:16 Animatic Preview Player */}
      {readyImages > 0 && <AnimaticPlayer scenes={project.scenes} />}

      {/* Storyboard Grid with Unit Regeneration */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {project.scenes.map((scene) => {
          const draft = promptDrafts[scene.id] || {};
          const isGen = scene.status === 'IMAGE_GENERATING';
          return (
            <div
              key={scene.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-studio-border bg-studio-panel"
            >
              <div className="relative aspect-[9/16] max-h-[320px] w-full bg-zinc-950">
                {scene.imageKey ? (
                  <img
                    src={mediaUrl(scene.imageKey)}
                    alt={`Scène ${scene.order}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs text-zinc-500">
                    {isGen ? (
                      <>
                        <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
                        <span>Génération image...</span>
                      </>
                    ) : scene.status === 'FAILED' ? (
                      <span className="px-3 text-center text-red-400">{scene.errorLog || 'Erreur'}</span>
                    ) : (
                      <span>Image en attente</span>
                    )}
                  </div>
                )}

                <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                  <span className="rounded-md bg-black/75 px-2 py-0.5 text-xs font-bold text-white">
                    #{scene.order}
                  </span>
                  <span className="rounded-md bg-violet-600/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                    {scene.beat}
                  </span>
                </div>

                <div className="absolute right-2.5 top-2.5 flex rounded-lg bg-black/75 p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => handleToggleVideoMode(scene, 'AI')}
                    className={`rounded-md px-2 py-0.5 ${
                      scene.videoMode === 'AI' ? 'bg-violet-600 text-white' : 'text-zinc-400'
                    }`}
                  >
                    IA
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleVideoMode(scene, 'KEN_BURNS')}
                    className={`rounded-md px-2 py-0.5 ${
                      scene.videoMode === 'KEN_BURNS' ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400'
                    }`}
                  >
                    Éco
                  </button>
                </div>
              </div>

                <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                {((scene.charactersInScene && scene.charactersInScene.length > 0) ||
                  scene.continueFromPrevious) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    {scene.charactersInScene?.map((c) => (
                      <span
                        key={c}
                        className="rounded-full bg-fuchsia-600/20 px-2 py-0.5 font-semibold text-fuchsia-300"
                      >
                        {c}
                      </span>
                    ))}
                    {scene.continueFromPrevious && (
                      <span className="rounded-full bg-violet-600/25 px-2 py-0.5 font-semibold text-violet-200">
                        Même décor que #{scene.order - 1}
                      </span>
                    )}
                  </div>
                )}
                <p className="text-xs font-medium text-zinc-100">{scene.narrationText}</p>

                <details className="rounded-lg border border-studio-border/60 bg-studio-bg/40 px-2.5 py-1.5">
                  <summary className="cursor-pointer text-[11px] font-medium text-zinc-400 hover:text-zinc-200">
                    Modifier la consigne image (avancé)
                  </summary>
                  <textarea
                    rows={2}
                    value={draft.imagePrompt ?? scene.imagePrompt}
                    onChange={(e) =>
                      setPromptDrafts((prev) => ({
                        ...prev,
                        [scene.id]: { ...prev[scene.id], imagePrompt: e.target.value },
                      }))
                    }
                    placeholder="Consigne visuelle en anglais"
                    className="mt-1.5 w-full rounded-lg border border-studio-border bg-studio-bg p-2 text-[11px] text-zinc-300 focus:border-violet-500 focus:outline-none"
                  />
                </details>

                <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                    <Film className="h-3.5 w-3.5" />
                    {scene.videoMode === 'AI' ? 'Animation complète' : 'Zoom léger (gratuit)'}
                  </span>
                  <button
                    type="button"
                    disabled={isGen}
                    onClick={() => handleRegenerateSceneImage(scene)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-studio-border bg-studio-card px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-violet-500 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isGen ? 'animate-spin' : ''}`} />
                    Refaire cette image
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
