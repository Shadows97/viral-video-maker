'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { countFrenchWords, DialogueLine, estimateSpeechSeconds, SceneTransition, ShotType, VisualBible } from '@virale/shared';
import { apiFetch, ProjectDetailDto, SceneDto } from '@/lib/api';

interface ScriptStageViewProps {
  project: ProjectDetailDto;
  onRefresh: () => Promise<void>;
  onStageValidated: () => void;
}

export function ScriptStageView({ project, onRefresh, onStageValidated }: ScriptStageViewProps) {
  const [busy, setBusy] = useState(false);
  const [savingSceneId, setSavingSceneId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [bible, setBible] = useState<VisualBible>(
    project.visualBible || {
      art_style: '',
      color_palette: '',
      lighting: '',
      character_sheet: '',
      environment_rules: '',
    },
  );
  const [signaturePropEn, setSignaturePropEn] = useState(project.signaturePropEn || '');
  const [endingCtaText, setEndingCtaText] = useState(project.endingCtaText || '');
  const [sceneDrafts, setSceneDrafts] = useState<Record<string, Partial<SceneDto>>>({});

  const isAnimatedShort = project.projectFormat === 'ANIMATED_SHORT';
  const liveWordCount = project.scenes.length
    ? countFrenchWords(
        project.scenes
          .map((s) => sceneDrafts[s.id]?.narrationText ?? s.narrationText)
          .join(' '),
      )
    : project.wordCount;
  const estClipSeconds = project.scenes.reduce(
    (sum, s) => sum + Math.max(4, Math.round(s.estimatedDurationSec || 5)),
    0,
  );
  const estSeconds = isAnimatedShort && project.scenes.length > 0 ? estClipSeconds : estimateSpeechSeconds(liveWordCount);
  const isTooShort = project.scenes.length > 0 && (isAnimatedShort ? estSeconds < 60 : liveWordCount < 155);
  const isGenerating = project.status === 'SCRIPTING';

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isGenerating]);

  async function handleResetStatus() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/reset-status`, { method: 'POST' });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateScript() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/generate-script`, { method: 'POST' });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveBible() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          visualBible: bible,
          signaturePropEn: signaturePropEn || null,
          endingCtaText: endingCtaText || null,
        }),
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveScene(scene: SceneDto) {
    const draft = sceneDrafts[scene.id];
    if (!draft) return;
    setSavingSceneId(scene.id);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/scenes/${scene.id}`, {
        method: 'PATCH',
        body: JSON.stringify(draft),
      });
      setSceneDrafts((prev) => {
        const next = { ...prev };
        delete next[scene.id];
        return next;
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingSceneId(null);
    }
  }

  async function handleValidateAndContinue() {
    setBusy(true);
    setError(null);
    try {
      // Save any pending scene edits first
      for (const [sceneId, draft] of Object.entries(sceneDrafts)) {
        await apiFetch(`/projects/${project.id}/scenes/${sceneId}`, {
          method: 'PATCH',
          body: JSON.stringify(draft),
        });
      }
      setSceneDrafts({});
      await apiFetch(`/projects/${project.id}/validate-stage`, {
        method: 'POST',
        body: JSON.stringify({ stage: 'SCRIPT' }),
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

      {/* Header Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-studio-border bg-studio-panel p-5">
        <div>
          <h2 className="text-lg font-bold text-white">
            Étape 2 — Scénario & Découpage ({isAnimatedShort ? '13–15 scènes · > 60 s' : '16–19 scènes · > 60 s'})
          </h2>
          <p className="text-sm text-zinc-400">
            {isAnimatedShort
              ? 'Générez le court-métrage dialogué (> 60 s, 1 locuteur/plan privilégié pour un lip-sync parfait), ajustez chaque scène puis validez.'
              : 'Générez le script optimisé rétention (> 60 s / 162–180 mots), ajustez chaque scène puis validez pour passer au casting personnage.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy || isGenerating}
            onClick={handleGenerateScript}
            className="inline-flex items-center gap-2 rounded-xl border border-violet-500/50 bg-violet-600/20 px-4 py-2.5 text-sm font-semibold text-violet-200 hover:bg-violet-600/30 disabled:opacity-50"
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : project.scenes.length > 0 ? (
              <RefreshCw className="h-4 w-4" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {isGenerating
              ? `Génération en cours (${elapsedSec} s)...`
              : project.scenes.length > 0
                ? 'Régénérer le scénario'
                : 'Générer le scénario avec Grok'}
          </button>

          {isGenerating && (
            <button
              type="button"
              disabled={busy}
              onClick={handleResetStatus}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/40"
              title="Débloquer le statut si le modèle met trop de temps"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Débloquer / Annuler
            </button>
          )}

          {project.scenes.length > 0 && (
            <button
              type="button"
              disabled={busy || isGenerating}
              onClick={handleValidateAndContinue}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Valider le scénario → Personnages
            </button>
          )}
        </div>
      </div>

      {/* Word Count & Monetization Gauge */}
      {project.scenes.length > 0 && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
            isTooShort
              ? 'border-amber-500/50 bg-amber-950/30 text-amber-200'
              : 'border-emerald-500/40 bg-emerald-950/25 text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-3">
            {isTooShort ? (
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            )}
            <div className="text-sm">
              <strong>{liveWordCount} mots</strong> (~{estSeconds} s estimées) —{' '}
              {isTooShort
                ? 'Attention : en dessous de 155 mots (~60 s), la vidéo risque de ne pas atteindre le seuil de monétisation TikTok.'
                : 'Durée idéale pour dépasser le seuil de 60 s de monétisation TikTok !'}
            </div>
          </div>
          <span className="rounded-full bg-black/30 px-3 py-1 text-xs font-semibold">
            {project.scenes.length} scènes
          </span>
        </div>
      )}

      {/* Script Doctor v3.1 Review Banner */}
      {project.scriptReview && (
        <div className="space-y-2 rounded-xl border border-violet-500/35 bg-violet-950/20 p-4 text-xs text-zinc-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-violet-200">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <span>Audit automatique Script Doctor v3.1</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-black/30 px-2.5 py-0.5 font-mono text-[11px] text-zinc-300">
                {project.scriptReview.changes.length} correction(s) ·{' '}
                <strong
                  className={
                    project.scriptReview.remainingIssues.length === 0
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                  }
                >
                  {project.scriptReview.remainingIssues.length} alerte(s)
                </strong>
              </span>
              {project.scriptReview.appliedDoctorPass && (
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  Relu &amp; corrigé par IA
                </span>
              )}
            </div>
          </div>
          {project.scriptReview.changes.length > 0 && (
            <div className="text-[11px] text-emerald-200/90">
              <strong>Corrections appliquées :</strong>{' '}
              {project.scriptReview.changes
                .slice(0, 4)
                .map((c) => `Scène ${c.sceneIndex} (${c.summary})`)
                .join(' · ')}
            </div>
          )}
          {project.scriptReview.remainingIssues.length > 0 && (
            <div className="text-[11px] text-amber-300">
              <strong>Points d’attention :</strong>{' '}
              {project.scriptReview.remainingIssues
                .slice(0, 3)
                .map((w) => `Scène ${w.sceneIndex}: ${w.message}`)
                .join(' · ')}
            </div>
          )}
        </div>
      )}

      {/* Visual Bible Editor */}
      {project.visualBible && (
        <div className="rounded-2xl border border-studio-border bg-studio-panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-violet-300">
              Fiche de Cohérence Visuelle (Visual Bible EN)
            </h3>
            <button
              type="button"
              onClick={handleSaveBible}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-studio-border bg-studio-card px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-violet-500"
            >
              <Save className="h-3.5 w-3.5" />
              Enregistrer la fiche
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {(
              [
                ['art_style', 'Style artistique'],
                ['color_palette', 'Palette de couleurs'],
                ['lighting', 'Éclairage'],
                ['environment_rules', 'Décors & atmosphère'],
              ] as const
            ).map(([field, label]) => (
              <label key={field} className="block">
                <span className="mb-1 block text-xs font-medium text-zinc-400">{label}</span>
                <input
                  value={bible[field] || ''}
                  onChange={(e) => setBible((b) => ({ ...b, [field]: e.target.value }))}
                  className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-zinc-100 focus:border-violet-500 focus:outline-none"
                />
              </label>
            ))}
            {isAnimatedShort && (
              <>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-fuchsia-300">
                    Objet fil rouge / signature (EN)
                  </span>
                  <input
                    value={signaturePropEn}
                    onChange={(e) => setSignaturePropEn(e.target.value)}
                    placeholder="Ex: Small pink pastry box tied with silk ribbon"
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-zinc-100 focus:border-fuchsia-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-fuchsia-300">
                    Bandeau CTA fin d’épisode (FR)
                  </span>
                  <input
                    value={endingCtaText}
                    onChange={(e) => setEndingCtaText(e.target.value)}
                    placeholder="Ex: ABONNE-TOI POUR LA SUITE"
                    className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-zinc-100 focus:border-fuchsia-500 focus:outline-none"
                  />
                </label>
              </>
            )}
          </div>
        </div>
      )}

      {/* Scenes Script Table */}
      {project.scenes.length > 0 ? (
        <div className="space-y-3">
          {project.scenes.map((scene) => {
            const draft = sceneDrafts[scene.id] || {};
            const isDirty = Object.keys(draft).length > 0;
            const currentDialogues: DialogueLine[] = (draft.dialogues ?? scene.dialogues ?? []) as DialogueLine[];
            const currentChars: string[] = (draft.charactersInScene ?? scene.charactersInScene ?? []) as string[];
            const currentContinuity = draft.continueFromPrevious ?? scene.continueFromPrevious;
            const currentShotType = (draft.shotType ?? scene.shotType ?? 'MCU_SPEAKER') as ShotType;
            const currentTransition = (draft.transitionOut ?? scene.transitionOut ?? 'CUT') as SceneTransition;
            const currentText = draft.narrationText ?? scene.narrationText;
            const sceneWordCount = countFrenchWords(currentText);
            const durSec = Math.max(1, draft.estimatedDurationSec ?? scene.estimatedDurationSec ?? 5);
            const wordsPerSec = sceneWordCount / durSec;
            const paceAlert = isAnimatedShort && (wordsPerSec > 2.6 || durSec < 3 || durSec > 8);

            const updateDialogues = (next: DialogueLine[]) => {
              const joined = next.map((d) => d.line_fr.trim()).filter(Boolean).join(' ');
              setSceneDrafts((prev) => ({
                ...prev,
                [scene.id]: {
                  ...prev[scene.id],
                  dialogues: next,
                  narrationText: joined || scene.narrationText,
                },
              }));
            };

            return (
              <div
                key={scene.id}
                className="rounded-xl border border-studio-border bg-studio-panel p-4 transition hover:border-zinc-700"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-violet-600/25 px-2 py-0.5 text-xs font-bold text-violet-300">
                      Scène {scene.order}
                    </span>
                    <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold text-zinc-300">
                      {scene.beat}
                    </span>
                    {isAnimatedShort && (
                      <select
                        value={currentShotType}
                        onChange={(e) =>
                          setSceneDrafts((prev) => ({
                            ...prev,
                            [scene.id]: { ...prev[scene.id], shotType: e.target.value as ShotType },
                          }))
                        }
                        title="Cadrage cinéma de ce plan"
                        className="rounded-md border border-violet-500/30 bg-violet-950/30 px-1.5 py-0.5 text-[11px] font-semibold text-violet-200"
                      >
                        <option value="MCU_SPEAKER">MCU (Speaker)</option>
                        <option value="TWO_SHOT">Two-Shot (2 persos)</option>
                        <option value="ACTION_INSERT">Insert Action</option>
                      </select>
                    )}
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        paceAlert
                          ? 'border border-amber-500/40 bg-amber-950/30 text-amber-300'
                          : 'bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      ~{durSec} s · {wordsPerSec.toFixed(1)} mots/s
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSceneDrafts((prev) => ({
                          ...prev,
                          [scene.id]: {
                            ...prev[scene.id],
                            transitionOut: currentTransition === 'FADE_BLACK' ? 'CUT' : 'FADE_BLACK',
                          },
                        }))
                      }
                      title="Cliquer pour basculer CUT / Fondu au noir (ellipse temporelle)"
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
                        currentTransition === 'FADE_BLACK'
                          ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                          : 'border-studio-border bg-studio-bg text-zinc-400 hover:text-white'
                      }`}
                    >
                      {currentTransition === 'FADE_BLACK' ? '◼ FADE_BLACK' : '✂ CUT'}
                    </button>
                    {isAnimatedShort && currentChars.length > 0 && (
                      <span className="rounded-md bg-fuchsia-600/20 px-2 py-0.5 text-[11px] font-medium text-fuchsia-300">
                        Persos : {currentChars.join(', ')}
                      </span>
                    )}
                    {scene.order > 1 && (
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-studio-border bg-studio-bg px-2 py-0.5 text-[11px] text-zinc-300">
                        <input
                          type="checkbox"
                          checked={currentContinuity}
                          onChange={(e) =>
                            setSceneDrafts((prev) => ({
                              ...prev,
                              [scene.id]: { ...prev[scene.id], continueFromPrevious: e.target.checked },
                            }))
                          }
                        />
                        <Link2 className="h-3 w-3 text-violet-400" />
                        Continuité plan #{scene.order - 1}
                      </label>
                    )}
                  </div>
                  {isDirty && (
                    <button
                      type="button"
                      disabled={savingSceneId === scene.id}
                      onClick={() => handleSaveScene(scene)}
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Enregistrer
                    </button>
                  )}
                </div>

                {isAnimatedShort && (
                  <div className="mb-3 space-y-2 rounded-xl border border-fuchsia-500/20 bg-studio-bg/70 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">
                        Dialogues de la scène (Lip-Sync / Multi-Voix)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateDialogues([
                            ...currentDialogues,
                            { speaker: currentChars[0] || 'Personnage', line_fr: '', emotion: 'expressive' },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-fuchsia-500/40 px-2 py-0.5 text-[11px] font-semibold text-fuchsia-200 hover:bg-fuchsia-600/20"
                      >
                        <Plus className="h-3 w-3" />
                        Réplique
                      </button>
                    </div>
                    {currentDialogues.map((dlg, dIdx) => (
                      <div key={dIdx} className="grid gap-2 sm:grid-cols-[120px_110px_1fr_auto]">
                        <input
                          value={dlg.speaker}
                          onChange={(e) => {
                            const next = [...currentDialogues];
                            next[dIdx] = { ...dlg, speaker: e.target.value };
                            updateDialogues(next);
                          }}
                          placeholder="Personnage"
                          className="rounded-lg border border-studio-border bg-studio-panel px-2 py-1.5 text-xs font-semibold text-fuchsia-200"
                        />
                        <input
                          value={dlg.emotion || ''}
                          onChange={(e) => {
                            const next = [...currentDialogues];
                            next[dIdx] = { ...dlg, emotion: e.target.value };
                            updateDialogues(next);
                          }}
                          placeholder="Émotion"
                          className="rounded-lg border border-studio-border bg-studio-panel px-2 py-1.5 text-xs text-zinc-300"
                        />
                        <input
                          value={dlg.line_fr}
                          onChange={(e) => {
                            const next = [...currentDialogues];
                            next[dIdx] = { ...dlg, line_fr: e.target.value };
                            updateDialogues(next);
                          }}
                          placeholder="Réplique en français..."
                          className="rounded-lg border border-studio-border bg-studio-panel px-2.5 py-1.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => updateDialogues(currentDialogues.filter((_, i) => i !== dIdx))}
                          className="rounded-lg p-1.5 text-zinc-500 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    <input
                      value={draft.sfxEn ?? scene.sfxEn ?? ''}
                      onChange={(e) =>
                        setSceneDrafts((prev) => ({
                          ...prev,
                          [scene.id]: { ...prev[scene.id], sfxEn: e.target.value },
                        }))
                      }
                      placeholder="Bruitages / SFX (EN) : ex. creaking rope, elevator bell ding, squishy jam footsteps"
                      className="w-full rounded-lg border border-studio-border bg-studio-panel px-2.5 py-1.5 text-[11px] text-zinc-300"
                    />
                    <input
                      value={draft.characterStateOverrideEn ?? scene.characterStateOverrideEn ?? ''}
                      onChange={(e) =>
                        setSceneDrafts((prev) => ({
                          ...prev,
                          [scene.id]: { ...prev[scene.id], characterStateOverrideEn: e.target.value },
                        }))
                      }
                      placeholder="État / Tenue évolutive sur cette scène (EN) : ex. wearing torn muddy apron, glowing 95/100 forehead counter"
                      className="w-full rounded-lg border border-fuchsia-500/20 bg-studio-panel px-2.5 py-1.5 text-[11px] text-fuchsia-200 placeholder:text-zinc-500"
                    />
                  </div>
                )}

                <div className="grid gap-3 lg:grid-cols-3">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-zinc-400">
                      {isAnimatedShort ? 'Texte sous-titres (auto-synchronisé)' : 'Narration Voix Off (FR)'}
                    </span>
                    <textarea
                      rows={3}
                      value={draft.narrationText ?? scene.narrationText}
                      onChange={(e) =>
                        setSceneDrafts((prev) => ({
                          ...prev,
                          [scene.id]: { ...prev[scene.id], narrationText: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-studio-border bg-studio-bg p-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-zinc-400">
                      Prompt Visuel 9:16 (EN)
                    </span>
                    <textarea
                      rows={3}
                      value={draft.imagePrompt ?? scene.imagePrompt}
                      onChange={(e) =>
                        setSceneDrafts((prev) => ({
                          ...prev,
                          [scene.id]: { ...prev[scene.id], imagePrompt: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-studio-border bg-studio-bg p-2.5 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-zinc-400">
                      Prompt Animation Caméra (EN)
                    </span>
                    <textarea
                      rows={3}
                      value={draft.motionPrompt ?? scene.motionPrompt}
                      onChange={(e) =>
                        setSceneDrafts((prev) => ({
                          ...prev,
                          [scene.id]: { ...prev[scene.id], motionPrompt: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-studio-border bg-studio-bg p-2.5 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-studio-border bg-studio-panel/40 p-10 text-center">
          <Sparkles className="mx-auto mb-3 h-8 w-8 text-violet-400" />
          <p className="text-sm font-medium text-zinc-300">
            Aucun scénario généré pour ce projet.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Cliquez sur « Générer le scénario avec Grok » pour transformer votre source en storyboard viral de{' '}
            {isAnimatedShort ? '13–15 scènes (> 60 s)' : '16–19 scènes (> 60 s)'}.
          </p>
        </div>
      )}
    </div>
  );
}
