'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Receipt,
  RefreshCw,
  Sparkles,
  Type,
} from 'lucide-react';
import { BgmMood, DEFAULT_SUBTITLE_STYLE } from '@virale/shared';
import { apiFetch, mediaUrl, MusicAssetDto, ProjectDetailDto, ThumbnailOptionDto } from '@/lib/api';

interface ExportStageViewProps {
  project: ProjectDetailDto;
  musicAssets: MusicAssetDto[];
  onRefresh: () => Promise<void>;
}

export function ExportStageView({ project, musicAssets, onRefresh }: ExportStageViewProps) {
  const router = useRouter();
  const [busyRender, setBusyRender] = useState(false);
  const [busyThumb, setBusyThumb] = useState(false);
  const [busySequel, setBusySequel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [endingCta, setEndingCta] = useState(project.endingCtaText || '');
  const [scene1Title, setScene1Title] = useState(project.title);
  const [scene1Badge, setScene1Badge] = useState(`PARTIE ${project.episodeNumber ?? 1}`);
  const [scene1Order, setScene1Order] = useState(1);
  const [thumbDrafts, setThumbDrafts] = useState<
    Record<string, { hookTextFr?: string; visualPromptEn?: string; showTextOverlay?: boolean }>
  >({});

  const isRendering = project.status === 'RENDERING';
  const generatingThumbs = project.thumbnails.some((t) => t.status === 'GENERATING');
  const selectedThumb = project.thumbnails.find((t) => t.isSelected) || project.thumbnails[0];
  const activeWordsPerGroup = project.subtitleStyle?.wordsPerGroup ?? DEFAULT_SUBTITLE_STYLE.wordsPerGroup;

  async function handleSelectMusic(musicAssetId: string) {
    await apiFetch(`/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ musicAssetId: musicAssetId || null }),
    });
    await onRefresh();
  }

  async function handleUpdateBgmMood(bgmMood: BgmMood) {
    await apiFetch(`/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ bgmMood }),
    });
    await onRefresh();
  }

  async function handleQuickSubtitlePreset(mode: 'ONE_WORD' | 'KARAOKE_3') {
    const base = project.subtitleStyle || DEFAULT_SUBTITLE_STYLE;
    const nextStyle =
      mode === 'ONE_WORD'
        ? { ...base, wordsPerGroup: 1, marginV: 360, highlightColor: '#FFFFFF', ctaPosition: 'CENTER_END' }
        : { ...base, wordsPerGroup: 3, marginV: 220, highlightColor: '#FFE600', ctaPosition: 'CENTER_END' };
    await apiFetch(`/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ subtitleStyle: nextStyle }),
    });
    await onRefresh();
  }

  async function handleCreateSequel() {
    setBusySequel(true);
    setError(null);
    try {
      const sequel = await apiFetch<{ id: string }>(`/projects/${project.id}/create-sequel`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      router.push(`/projects/${sequel.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusySequel(false);
    }
  }

  async function handleUpdateAudioMode(audioMode: string) {
    await apiFetch(`/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ audioMode }),
    });
    await onRefresh();
  }

  async function handleSaveCta() {
    await apiFetch(`/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ endingCtaText: endingCta.trim() || null }),
    });
    await onRefresh();
  }

  async function handleRender() {
    setBusyRender(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/render`, { method: 'POST' });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyRender(false);
    }
  }

  async function handleGenerateThumbnails() {
    setBusyThumb(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/generate-thumbnails`, { method: 'POST' });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyThumb(false);
    }
  }

  async function handleCreateScene1Thumbnail() {
    setBusyThumb(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/thumbnails/from-scene1`, {
        method: 'POST',
        body: JSON.stringify({
          titleText: scene1Title,
          partBadgeText: scene1Badge,
          sceneOrder: scene1Order,
        }),
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyThumb(false);
    }
  }

  async function handleApplyOverlay(thumb: ThumbnailOptionDto) {
    const draft = thumbDrafts[thumb.id];
    if (!draft) return;
    await apiFetch(`/projects/${project.id}/thumbnails/${thumb.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        hookTextFr: draft.hookTextFr ?? thumb.hookTextFr,
        showTextOverlay: draft.showTextOverlay ?? thumb.showTextOverlay,
      }),
    });
    await onRefresh();
  }

  async function handleRegenerateThumbnail(thumb: ThumbnailOptionDto) {
    const draft = thumbDrafts[thumb.id];
    if (draft) {
      await apiFetch(`/projects/${project.id}/thumbnails/${thumb.id}`, {
        method: 'PATCH',
        body: JSON.stringify(draft),
      });
    }
    await apiFetch(`/projects/${project.id}/thumbnails/${thumb.id}/regenerate`, {
      method: 'POST',
    });
    await onRefresh();
  }

  async function handleSelectThumbnail(thumbId: string) {
    await apiFetch(`/projects/${project.id}/thumbnails/${thumbId}/select`, { method: 'POST' });
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Two-Column Finale: MP4 Render + Viral Thumbnail Generator */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* LEFT: Final MP4 Rendering */}
        <div className="flex flex-col gap-4 rounded-2xl border border-studio-border bg-studio-panel p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">Montage Final MP4 (1080×1920)</h2>
              <p className="text-xs text-zinc-400">
                Voix off Edge-TTS synchronisée, sous-titres dynamiques style TikTok, audio ducking -18 dB.
              </p>
            </div>
            <Film className="h-5 w-5 text-violet-400" />
          </div>

          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-zinc-400">Mode Audio Final</span>
                <select
                  value={project.audioMode || 'SINGLE_TTS'}
                  onChange={(e) => handleUpdateAudioMode(e.target.value)}
                  className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value="NATIVE_VIDEO">Audio Natif Lip-Sync + SFX (Grok 1.5)</option>
                  <option value="HYBRID_LIPSYNC_TTS">
                    Hybrid Lip-Sync + Voix Fixes (Gemini / ElevenLabs / Edge)
                  </option>
                  <option value="NATIVE_LIPSYNC_STS">
                    Native Lip-Sync + ElevenLabs STS 1:1 (Timbre verrouillé)
                  </option>
                  <option value="MULTI_VOICE_TTS">Multi-Voix par Personnage (Gemini / ElevenLabs / Edge)</option>
                  <option value="SINGLE_TTS">Voix Off Unique narrative</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-zinc-400">
                  Musique de fond (Upload ou BGM auto)
                </span>
                <div className="flex gap-2">
                  <select
                    value={project.musicAssetId || ''}
                    onChange={(e) => handleSelectMusic(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                  >
                    <option value="">BGM émotionnelle auto</option>
                    {musicAssets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  {!project.musicAssetId && (
                    <select
                      value={project.bgmMood || 'DRAMATIC_PIANO'}
                      onChange={(e) => handleUpdateBgmMood(e.target.value as BgmMood)}
                      className="rounded-lg border border-studio-border bg-studio-bg px-2 py-2 text-xs text-violet-200 focus:border-violet-500 focus:outline-none"
                    >
                      <option value="DRAMATIC_PIANO">Piano Dramatique</option>
                      <option value="FAIRY_WONDER">Harpe Féerique</option>
                      <option value="SUSPENSE_PAD">Suspense / Tension</option>
                      <option value="LIGHT_PLUCK">Cordes Douces</option>
                      <option value="NONE">Silence BGM</option>
                    </select>
                  )}
                </div>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-studio-border bg-studio-bg/60 px-3 py-2 text-xs">
              <span className="font-medium text-zinc-300">Style de sous-titres TikTok :</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleQuickSubtitlePreset('ONE_WORD')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    activeWordsPerGroup === 1
                      ? 'bg-violet-600 text-white'
                      : 'border border-studio-border bg-studio-card text-zinc-300 hover:text-white'
                  }`}
                >
                  1-Mot Viral (Blanc bas)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSubtitlePreset('KARAOKE_3')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    activeWordsPerGroup > 1
                      ? 'bg-violet-600 text-white'
                      : 'border border-studio-border bg-studio-card text-zinc-300 hover:text-white'
                  }`}
                >
                  Karaoké 3-Mots (Jaune)
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
              <label className="w-full sm:flex-1">
                <span className="mb-1 block text-xs font-medium text-zinc-400">
                  Bandeau CTA fin d’épisode (haut du dernier plan, optionnel)
                </span>
                <input
                  value={endingCta}
                  onChange={(e) => setEndingCta(e.target.value)}
                  onBlur={handleSaveCta}
                  placeholder="Ex: ABONNE-TOI POUR LA SUITE"
                  className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-white focus:border-fuchsia-500 focus:outline-none"
                />
              </label>

              <button
                type="button"
                disabled={busyRender || isRendering}
                onClick={async () => {
                  await handleSaveCta();
                  await handleRender();
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50 sm:w-auto"
              >
                {isRendering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {isRendering
                  ? `Montage (${project.progressPct}%)...`
                  : project.finalVideoKey
                    ? 'Relancer le montage'
                    : 'Lancer le montage MP4'}
              </button>
            </div>
          </div>

          {/* Video Player */}
          <div className="mx-auto w-full max-w-[280px] overflow-hidden rounded-[24px] border-4 border-zinc-800 bg-black shadow-2xl">
            <div className="aspect-[9/16] w-full bg-zinc-950">
              {project.finalVideoKey ? (
                <video
                  src={mediaUrl(project.finalVideoKey)}
                  poster={
                    selectedThumb?.finalImageKey
                      ? mediaUrl(selectedThumb.finalImageKey)
                      : undefined
                  }
                  controls
                  playsInline
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center text-xs text-zinc-400">
                  {isRendering ? (
                    <>
                      <Loader2 className="h-8 w-8 animate-spin text-violet-400" />
                      <span>Assemblage FFmpeg en cours ({project.progressPct}%)...</span>
                    </>
                  ) : (
                    <span>Cliquez sur « Lancer le montage MP4 » pour assembler la vidéo finale.</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {project.finalVideoKey && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-3">
              <div className="text-xs text-emerald-200">
                <strong>Prêt à publier !</strong>{' '}
                {project.finalDurationMs ? `${(project.finalDurationMs / 1000).toFixed(1)} s · ` : ''}
                1080×1920 H.264 / AAC
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={mediaUrl(project.finalVideoKey, `${project.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.mp4`)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                >
                  <Download className="h-4 w-4" />
                  Télécharger MP4
                </a>
                {project.projectFormat === 'ANIMATED_SHORT' && (
                  <button
                    type="button"
                    disabled={busySequel}
                    onClick={handleCreateSequel}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-fuchsia-500/50 bg-fuchsia-600/25 px-3.5 py-2 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-600/40 disabled:opacity-50"
                  >
                    {busySequel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    Créer la Partie {(project.episodeNumber ?? 1) + 1} (Suite)
                  </button>
                )}
              </div>
            </div>
          )}

          {!project.finalVideoKey && project.projectFormat === 'ANIMATED_SHORT' && (
            <button
              type="button"
              disabled={busySequel}
              onClick={handleCreateSequel}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-fuchsia-500/40 bg-fuchsia-950/20 px-3.5 py-2 text-xs font-semibold text-fuchsia-200 hover:bg-fuchsia-900/30 disabled:opacity-50"
            >
              {busySequel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Créer directement la Partie {(project.episodeNumber ?? 1) + 1} (cloner casting &amp; planche)
            </button>
          )}
        </div>

        {/* RIGHT: Dedicated Viral Thumbnail Generator */}
        <div className="flex flex-col gap-4 rounded-2xl border border-studio-border bg-studio-panel p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">Générateur de Miniature Virale (9:16)</h2>
              <p className="text-xs text-zinc-400">
                3 propositions dédiées à fort CTR, texte d’accroche éditable & incrustation instantanée.
              </p>
            </div>
            <button
              type="button"
              disabled={busyThumb || generatingThumbs}
              onClick={handleGenerateThumbnails}
              className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-fuchsia-500 disabled:opacity-50"
            >
              {generatingThumbs ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImageIcon className="h-4 w-4" />
              )}
              {project.thumbnails.length > 0 ? '3 propositions IA' : 'Générer 3 miniatures IA'}
            </button>
          </div>

          {/* Instant 0$ Pro Thumbnail from Scene 1 (3:4 centered at y=240 on blurred 1080x1920 + Anton title + PARTIE X) */}
          {project.scenes.some((s) => Boolean(s.imageKey)) && (
            <div className="space-y-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/15 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-300">
                  Miniature Pro depuis Scène 1 (3:4 sur fond flou · 0 $ · instantané)
                </span>
                <select
                  value={scene1Order}
                  onChange={(e) => setScene1Order(Number(e.target.value))}
                  className="rounded border border-studio-border bg-studio-bg px-2 py-1 text-[11px] text-zinc-200"
                >
                  {project.scenes
                    .filter((s) => Boolean(s.imageKey))
                    .map((s) => (
                      <option key={s.id} value={s.order}>
                        Scène {s.order}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_130px]">
                <input
                  value={scene1Title}
                  onChange={(e) => setScene1Title(e.target.value)}
                  placeholder="Titre en Anton (posé sur les corps, hors visages)"
                  className="rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
                <input
                  value={scene1Badge}
                  onChange={(e) => setScene1Badge(e.target.value)}
                  placeholder="PARTIE 1"
                  className="rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={busyThumb}
                onClick={handleCreateScene1Thumbnail}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Créer la miniature 3:4 sur fond flou (0 $)
              </button>
            </div>
          )}

          {project.thumbnails.length > 0 ? (
            <div className="space-y-4">
              {project.thumbnails.map((thumb) => {
                const draft = thumbDrafts[thumb.id] || {};
                const imgKey = thumb.finalImageKey || thumb.rawImageKey;
                const isGen = thumb.status === 'GENERATING';
                return (
                  <div
                    key={thumb.id}
                    className={`grid gap-3 rounded-xl border p-3 sm:grid-cols-[120px_1fr] ${
                      thumb.isSelected
                        ? 'border-emerald-500 bg-emerald-950/15'
                        : 'border-studio-border bg-studio-card/60'
                    }`}
                  >
                    <div className="relative aspect-[9/16] w-full overflow-hidden rounded-lg bg-zinc-950">
                      {imgKey ? (
                        <img
                          src={mediaUrl(imgKey)}
                          alt={thumb.conceptName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                          {isGen ? <Loader2 className="h-5 w-5 animate-spin text-fuchsia-400" /> : '...'}
                        </div>
                      )}
                      {thumb.isSelected && (
                        <span className="absolute left-1.5 top-1.5 rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">
                          Active
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{thumb.conceptName}</span>
                        <label className="inline-flex items-center gap-1 text-[11px] text-zinc-300">
                          <input
                            type="checkbox"
                            checked={draft.showTextOverlay ?? thumb.showTextOverlay}
                            onChange={(e) =>
                              setThumbDrafts((prev) => ({
                                ...prev,
                                [thumb.id]: { ...prev[thumb.id], showTextOverlay: e.target.checked },
                              }))
                            }
                          />
                          Texte incrusté
                        </label>
                      </div>

                      <div className="flex gap-1.5">
                        <input
                          value={draft.hookTextFr ?? thumb.hookTextFr}
                          onChange={(e) =>
                            setThumbDrafts((prev) => ({
                              ...prev,
                              [thumb.id]: { ...prev[thumb.id], hookTextFr: e.target.value },
                            }))
                          }
                          placeholder="Accroche courte (ex: PERSONNE NE L’A VU)"
                          className="flex-1 rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-xs text-white focus:border-fuchsia-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleApplyOverlay(thumb)}
                          className="inline-flex items-center gap-1 rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-fuchsia-500"
                          title="Mettre à jour uniquement le texte incrusté (instantané et gratuit)"
                        >
                          <Type className="h-3.5 w-3.5" />
                          Appliquer
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        value={draft.visualPromptEn ?? thumb.visualPromptEn}
                        onChange={(e) =>
                          setThumbDrafts((prev) => ({
                            ...prev,
                            [thumb.id]: { ...prev[thumb.id], visualPromptEn: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-studio-border bg-studio-bg p-2 text-[11px] text-zinc-300 focus:border-fuchsia-500 focus:outline-none"
                      />

                      <div className="mt-auto flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isGen}
                          onClick={() => handleRegenerateThumbnail(thumb)}
                          className="inline-flex items-center gap-1 rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-fuchsia-500"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Régénérer image
                        </button>

                        {!thumb.isSelected && (
                          <button
                            type="button"
                            onClick={() => handleSelectThumbnail(thumb.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Sélectionner
                          </button>
                        )}

                        {imgKey && (
                          <a
                            href={mediaUrl(
                              imgKey,
                              `miniature_${project.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`,
                            )}
                            className="ml-auto inline-flex items-center gap-1 rounded-lg bg-fuchsia-600/25 px-2.5 py-1.5 text-[11px] font-semibold text-fuchsia-200 hover:bg-fuchsia-600/40"
                          >
                            <Download className="h-3 w-3" />
                            PNG
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-studio-border bg-studio-bg/40 p-8 text-center">
              <ImageIcon className="mb-2 h-8 w-8 text-fuchsia-400" />
              <p className="text-sm font-medium text-zinc-300">Aucune miniature générée</p>
              <p className="mt-1 text-xs text-zinc-500">
                Cliquez sur « Générer 3 miniatures » pour créer 3 concepts viraux 9:16 prêts à télécharger.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Cost & JobLog Audit Panel */}
      <div className="rounded-2xl border border-studio-border bg-studio-panel p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="inline-flex items-center gap-2 text-sm font-bold text-white">
            <Receipt className="h-4 w-4 text-violet-400" />
            Journal des Appels & Coût de Production ({project.jobLogs.length} opérations)
          </h3>
          <span className="rounded-full bg-violet-600/20 px-3 py-1 text-xs font-bold text-violet-300">
            Coût total estimé : ${project.estimatedCostUsd.toFixed(4)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-studio-border text-zinc-400">
              <tr>
                <th className="py-2 pr-3">Étape</th>
                <th className="py-2 pr-3">Provider / Modèle</th>
                <th className="py-2 pr-3">Statut</th>
                <th className="py-2 pr-3">Durée</th>
                <th className="py-2 text-right">Coût ($)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-studio-border/60 text-zinc-300">
              {project.jobLogs.slice(0, 25).map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-3 font-medium text-white">{log.stage}</td>
                  <td className="py-2 pr-3">
                    {log.providerUsed} · <span className="text-zinc-400">{log.modelUsed}</span>
                  </td>
                  <td className="py-2 pr-3">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        log.status === 'FALLBACK'
                          ? 'bg-amber-500/20 text-amber-300'
                          : log.status === 'FAILED'
                            ? 'bg-red-500/20 text-red-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {log.status}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-zinc-400">{(log.durationMs / 1000).toFixed(1)} s</td>
                  <td className="py-2 text-right font-mono">${log.costUsd.toFixed(4)}</td>
                </tr>
              ))}
              {project.jobLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-zinc-500">
                    Aucune opération enregistrée pour le moment.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
