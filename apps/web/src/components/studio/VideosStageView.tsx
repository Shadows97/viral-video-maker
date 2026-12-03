'use client';

import { useState } from 'react';
import { CheckCircle2, Film, Loader2, RefreshCw, Zap } from 'lucide-react';
import { apiFetch, mediaUrl, ProjectDetailDto, SceneDto } from '@/lib/api';

interface VideosStageViewProps {
  project: ProjectDetailDto;
  onRefresh: () => Promise<void>;
  onStageValidated: () => void;
}

export function VideosStageView({ project, onRefresh, onStageValidated }: VideosStageViewProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [motionDrafts, setMotionDrafts] = useState<Record<string, string>>({});

  const total = project.scenes.length;
  const readyVideos = project.scenes.filter((s) => Boolean(s.videoKey)).length;
  const generatingAny = project.scenes.some((s) => s.status === 'VIDEO_GENERATING');
  const allReady = total > 0 && readyVideos === total;

  async function handleGenerateVideos() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/generate-videos`, { method: 'POST' });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerateVideo(scene: SceneDto, mode?: 'AI' | 'KEN_BURNS') {
    setError(null);
    try {
      const editedMotion = motionDrafts[scene.id];
      if (editedMotion !== undefined) {
        await apiFetch(`/projects/${project.id}/scenes/${scene.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ motionPrompt: editedMotion }),
        });
      }
      await apiFetch(`/projects/${project.id}/scenes/${scene.id}/regenerate-video`, {
        method: 'POST',
        body: JSON.stringify(mode ? { videoMode: mode } : {}),
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleValidateVideos() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/validate-stage`, {
        method: 'POST',
        body: JSON.stringify({ stage: 'VIDEOS' }),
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

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-studio-border bg-studio-panel p-5">
        <div>
          <h2 className="text-lg font-bold text-white">Étape 5 — Animation Vidéo (Image-to-Video / Ken Burns)</h2>
          <p className="text-sm text-zinc-400">
            {readyVideos}/{total} clips vidéo prêts. Chaque génération IA est exécutée en arrière-plan (30 s à 2 min par clip) avec bascule Ken Burns automatique en cas de quota atteint.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <button
            type="button"
            disabled={busy || generatingAny || allReady}
            onClick={handleGenerateVideos}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50 sm:w-auto"
          >
            {generatingAny ? <Loader2 className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />}
            {readyVideos === 0
              ? `Animer les ${total} scènes`
              : readyVideos < total
                ? `Reprendre (${total - readyVideos} restantes)`
                : 'Tous les clips sont prêts'}
          </button>

          <button
            type="button"
            disabled={!allReady || busy || generatingAny}
            onClick={handleValidateVideos}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
          >
            <CheckCircle2 className="h-4 w-4" />
            Valider les clips → Montage & Miniature
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {project.scenes.map((scene) => {
          const isGen = scene.status === 'VIDEO_GENERATING';
          return (
            <div
              key={scene.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-studio-border bg-studio-panel"
            >
              <div className="relative aspect-[9/16] max-h-[340px] w-full bg-black">
                {scene.videoKey ? (
                  <video
                    src={mediaUrl(scene.videoKey)}
                    poster={scene.imageKey ? mediaUrl(scene.imageKey) : undefined}
                    controls
                    loop
                    playsInline
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="relative h-full w-full">
                    {scene.imageKey && (
                      <img
                        src={mediaUrl(scene.imageKey)}
                        alt=""
                        className="h-full w-full object-cover opacity-35"
                      />
                    )}
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-xs text-zinc-200">
                      {isGen ? (
                        <>
                          <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
                          <span>Animation en cours ({scene.videoMode})...</span>
                        </>
                      ) : scene.status === 'FAILED' ? (
                        <span className="text-red-300">{scene.errorLog || 'Erreur vidéo'}</span>
                      ) : (
                        <span>En attente d’animation</span>
                      )}
                    </div>
                  </div>
                )}

                <span className="absolute left-2.5 top-2.5 rounded-md bg-black/80 px-2 py-0.5 text-xs font-bold text-white">
                  #{scene.order} · {scene.videoMode}
                </span>
              </div>

              <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                <p className="line-clamp-2 text-xs text-zinc-200">{scene.narrationText}</p>
                <input
                  value={motionDrafts[scene.id] ?? scene.motionPrompt}
                  onChange={(e) =>
                    setMotionDrafts((prev) => ({ ...prev, [scene.id]: e.target.value }))
                  }
                  placeholder="Prompt mouvement caméra (EN)"
                  className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-[11px] text-zinc-300 focus:border-violet-500 focus:outline-none"
                />
                <div className="mt-auto flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isGen}
                    onClick={() => handleRegenerateVideo(scene, 'AI')}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-studio-border bg-studio-card px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-violet-500 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Régénérer IA
                  </button>
                  <button
                    type="button"
                    disabled={isGen}
                    onClick={() => handleRegenerateVideo(scene, 'KEN_BURNS')}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/40 disabled:opacity-50"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Ken Burns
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
