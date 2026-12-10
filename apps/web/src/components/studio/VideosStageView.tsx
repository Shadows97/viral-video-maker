'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Film, Loader2, RefreshCw, ShieldCheck, Zap } from 'lucide-react';
import { DIALOGUE_SCENES_FORMAT, estimateCostUsd } from '@virale/shared';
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
  const [onlyCheckFilter, setOnlyCheckFilter] = useState(false);

  const isScenes = project.projectFormat === 'DIALOGUE_SCENES';
  const clipCost = estimateCostUsd({
    model: 'grok-imagine-video-1.5',
    videoSeconds: DIALOGUE_SCENES_FORMAT.clipSeconds,
    resolution: project.videoResolution || '720p',
    inputImagesCount: 2,
  });
  const budget = project.videoBudgetUsd ?? DIALOGUE_SCENES_FORMAT.defaultBudgetUsd;
  const spent = project.jobLogs
    .filter((l) => l.stage === 'VIDEO' || l.stage === 'VIDEO_QA')
    .reduce((acc, l) => acc + (l.costUsd || 0), 0);
  const total = project.scenes.length;
  const readyVideos = project.scenes.filter((s) => Boolean(s.videoKey)).length;
  const generatingAny = project.scenes.some((s) => s.status === 'VIDEO_GENERATING');
  const allReady = total > 0 && readyVideos === total;
  const warnCount = project.scenes.filter(
    (s) => s.qaStatus === 'WARN' || s.status === 'FAILED',
  ).length;
  const displayedScenes = onlyCheckFilter
    ? project.scenes.filter((s) => s.qaStatus === 'WARN' || s.status === 'FAILED')
    : project.scenes;

  async function handleUpdateQaConfig(patch: {
    qaEnabled?: boolean;
    qaMaxAutoRetries?: number;
    qaBudgetUsd?: number;
    videoResolution?: '720p' | '480p';
    videoBudgetUsd?: number;
  }) {
    await apiFetch(`/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await onRefresh();
  }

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
          <h2 className="text-lg font-bold text-white">Étape 5 — Clips animés ({readyVideos}/{total})</h2>
          <p className="text-sm text-zinc-400">
            {isScenes
              ? `Chaque scène devient un clip parlant de 15 s (environ ${clipCost.toFixed(2)} $). Le dialogue est réécouté : s’il est raté, une seconde prise est tournée. Les images, elles, sont à vérifier à l’œil. Une scène qui continue la précédente démarre de la dernière image de son clip : les clips sont alors tournés un par un.`
              : 'Chaque image s’anime pendant 30 s à 2 min en arrière-plan. Si un clip présente un défaut, il est automatiquement signalé ou refait.'}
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
              ? `Animer les ${total} clips${isScenes ? ` (≈ ${(clipCost * total).toFixed(2)} $)` : ''}`
              : readyVideos < total
                ? `Continuer (${total - readyVideos} restants${isScenes ? `, ≈ ${(clipCost * (total - readyVideos)).toFixed(2)} $` : ''})`
                : 'Tous les clips sont prêts'}
          </button>

          <button
            type="button"
            disabled={!allReady || busy || generatingAny}
            onClick={handleValidateVideos}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
          >
            <CheckCircle2 className="h-4 w-4" />
            Valider les clips → Vidéo finale
          </button>
        </div>
      </div>

      {/* Contrôle qualité & Qualité vidéo */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-studio-border bg-studio-panel/70 px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-1.5 text-zinc-300">
            Qualité :
            <select
              value={project.videoResolution || '720p'}
              onChange={(e) => handleUpdateQaConfig({ videoResolution: e.target.value as '720p' | '480p' })}
              className="rounded border border-studio-border bg-studio-bg px-2 py-1 text-zinc-100"
            >
              <option value="720p">Standard HD (720p)</option>
              <option value="480p">Économique (480p)</option>
            </select>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-zinc-200">
            <input
              type="checkbox"
              checked={project.qaEnabled ?? true}
              onChange={(e) => handleUpdateQaConfig({ qaEnabled: e.target.checked })}
            />
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Contrôle qualité automatique
          </label>
          {isScenes && (
            <label className="inline-flex items-center gap-1.5 text-zinc-300">
              Plafond :
              <select
                value={budget}
                onChange={(e) => handleUpdateQaConfig({ videoBudgetUsd: Number(e.target.value) })}
                className="rounded border border-studio-border bg-studio-bg px-2 py-1 text-zinc-100"
              >
                {Array.from(new Set([8, 12, 15, 22, 30, 45, budget]))
                  .sort((a, b) => a - b)
                  .map((v) => (
                    <option key={v} value={v}>
                      {v} $
                    </option>
                  ))}
              </select>
              <span className={spent > budget - clipCost ? 'text-amber-300' : 'text-zinc-400'}>
                dépensé : {spent.toFixed(2)} $
              </span>
            </label>
          )}
          {!isScenes && (
          <>
          <label className="inline-flex items-center gap-1.5 text-zinc-400">
            Nouveaux essais auto :
            <select
              value={project.qaMaxAutoRetries ?? 1}
              onChange={(e) => handleUpdateQaConfig({ qaMaxAutoRetries: Number(e.target.value) })}
              className="rounded border border-studio-border bg-studio-bg px-2 py-1 text-zinc-200"
            >
              <option value={0}>Aucun (vérifier seulement)</option>
              <option value={1}>1 essai max</option>
              <option value={2}>2 essais max</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-1.5 text-zinc-400">
            Budget sécurité :
            <select
              value={project.qaBudgetUsd ?? 1.5}
              onChange={(e) => handleUpdateQaConfig({ qaBudgetUsd: Number(e.target.value) })}
              className="rounded border border-studio-border bg-studio-bg px-2 py-1 text-zinc-200"
            >
              <option value={0.75}>0.75 $</option>
              <option value={1.5}>1.50 $</option>
              <option value={3.0}>3.00 $</option>
            </select>
          </label>
          </>
          )}
        </div>

        {warnCount > 0 && (
          <button
            type="button"
            onClick={() => setOnlyCheckFilter((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-bold transition ${
              onlyCheckFilter
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-amber-500/40 bg-amber-950/30 text-amber-300 hover:bg-amber-950/50'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {onlyCheckFilter ? 'Voir tous les clips' : `Clips à vérifier (${warnCount})`}
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {displayedScenes.map((scene) => {
          const isGen = scene.status === 'VIDEO_GENERATING';
          const qaScoreStr = typeof scene.qaScore === 'number' ? scene.qaScore.toFixed(1) : null;
          return (
            <div
              key={scene.id}
              className={`flex flex-col overflow-hidden rounded-2xl border bg-studio-panel ${
                scene.qaStatus === 'WARN' ? 'border-amber-500/50' : 'border-studio-border'
              }`}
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
                  #{scene.order} · {scene.videoMode === 'AI' ? 'Animé' : 'Zoom léger'}
                  {scene.videoAttempts && scene.videoAttempts > 1 ? ` (${scene.videoAttempts} essais)` : ''}
                </span>
                {scene.qaStatus && scene.qaStatus !== 'PENDING' && scene.qaStatus !== 'SKIPPED' && (
                  <span
                    className={`absolute right-2.5 top-2.5 rounded-md px-2 py-0.5 text-[11px] font-bold shadow ${
                      scene.qaStatus === 'PASSED'
                        ? 'bg-emerald-500/90 text-zinc-950'
                        : 'bg-amber-500/90 text-zinc-950'
                    }`}
                  >
                    {isScenes
                      ? scene.qaStatus === 'PASSED'
                        ? 'Dialogue vérifié'
                        : 'À écouter'
                      : `Note ${qaScoreStr ?? '—'}/10`}
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col gap-2.5 p-3.5">
                <p className="line-clamp-2 text-xs text-zinc-200">{scene.narrationText}</p>
                {Array.isArray(scene.qaIssues) && scene.qaIssues.length > 0 && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-950/25 px-2.5 py-1.5 text-[11px] text-amber-200">
                    {scene.qaIssues.slice(0, isScenes ? 4 : 2).join(' · ')}
                  </div>
                )}
                <details className="rounded-lg border border-studio-border/60 bg-studio-bg/40 px-2.5 py-1.5">
                  <summary className="cursor-pointer text-[11px] font-medium text-zinc-400 hover:text-zinc-200">
                    Modifier le mouvement de caméra (avancé)
                  </summary>
                  <input
                    value={motionDrafts[scene.id] ?? scene.motionPrompt}
                    onChange={(e) =>
                      setMotionDrafts((prev) => ({ ...prev, [scene.id]: e.target.value }))
                    }
                    placeholder="Mouvement caméra (en anglais)"
                    className="mt-1.5 w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-[11px] text-zinc-300 focus:border-violet-500 focus:outline-none"
                  />
                </details>
                <div className="mt-auto flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isGen}
                    onClick={() => handleRegenerateVideo(scene, 'AI')}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-studio-border bg-studio-card px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-violet-500 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refaire le clip{isScenes ? ` (≈ ${clipCost.toFixed(2)} $)` : ''}
                  </button>
                  {!isScenes && (
                  <button
                    type="button"
                    disabled={isGen}
                    onClick={() => handleRegenerateVideo(scene, 'KEN_BURNS')}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/40 disabled:opacity-50"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Zoom léger
                  </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
