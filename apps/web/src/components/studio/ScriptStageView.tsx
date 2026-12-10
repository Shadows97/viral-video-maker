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
import { countFrenchWords, DecisionSheet, DialogueLine, estimateSpeechSeconds, SceneTransition, ShotType, VisualBible, isDialogueFormat, countSpokenWords, DIALOGUE_SCENES_FORMAT } from '@virale/shared';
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
  const [sheetDraft, setSheetDraft] = useState<DecisionSheet | null>(project.decisionSheet || null);

  useEffect(() => {
    if (project.decisionSheet) {
      setSheetDraft(project.decisionSheet);
    }
  }, [project.decisionSheet]);

  const isScenes = project.projectFormat === 'DIALOGUE_SCENES';
  const isAnimatedShort = isDialogueFormat(project.projectFormat);
  const [hookTitle, setHookTitle] = useState(project.hookTitleFr || '');
  const [hookKeyword, setHookKeyword] = useState(project.hookKeywordFr || '');
  useEffect(() => {
    setHookTitle(project.hookTitleFr || '');
    setHookKeyword(project.hookKeywordFr || '');
  }, [project.hookTitleFr, project.hookKeywordFr]);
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

  async function handleGenerateDecisionSheet() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/generate-decision-sheet`, { method: 'POST' });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveSheetAndGenerateScript() {
    if (!sheetDraft) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: sheetDraft.selected_title || project.title,
          decisionSheet: sheetDraft,
          decisionApproved: true,
        }),
      });
      await apiFetch(`/projects/${project.id}/generate-script`, { method: 'POST' });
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

  async function handleSaveHook() {
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ hookTitleFr: hookTitle, hookKeywordFr: hookKeyword }),
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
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
            Étape 2 — Votre histoire &amp; découpage ({isScenes ? '5 scènes de 15 s · > 60 s' : isAnimatedShort ? '12–16 scènes · > 60 s' : '16–18 scènes · > 60 s'})
          </h2>
          <p className="text-sm text-zinc-400">
            {isAnimatedShort
              ? 'Préparez d’abord la fiche de l’histoire pour valider le titre, l’accroche et le fil avant de payer les images.'
              : 'Générez une histoire de plus d’une minute optimisée pour être regardée jusqu’à la fin.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy || isGenerating}
            onClick={handleGenerateDecisionSheet}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {sheetDraft ? 'Refaire la fiche de l’histoire' : '1. Préparer la fiche (5 s)'}
          </button>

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
              ? `Écriture en cours (${elapsedSec} s)...`
              : project.scenes.length > 0
                ? 'Réécrire toutes les scènes'
                : 'Écrire directement les scènes'}
          </button>

          {isGenerating && (
            <button
              type="button"
              disabled={busy}
              onClick={handleResetStatus}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/40"
              title="Débloquer si l’écriture met trop de temps"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Annuler l’attente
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
              Valider l’histoire → Personnages
            </button>
          )}
        </div>
      </div>

      {/* Fiche de Décision interactive (validation avant de lancer les scènes / images) */}
      {sheetDraft && (
        <div className="space-y-4 rounded-2xl border border-emerald-500/40 bg-emerald-950/15 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-emerald-200">
                Fiche de votre histoire (à valider avant les images)
              </h3>
              <p className="text-xs text-zinc-400">
                Choisissez votre titre préféré, votre première phrase d’accroche, ajustez si besoin puis lancez l’écriture des scènes.
              </p>
            </div>
            <button
              type="button"
              disabled={busy || isGenerating}
              onClick={handleApproveSheetAndGenerateScript}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              Valider cette fiche et écrire les scènes
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Choisir un titre court (2 à 5 mots)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(sheetDraft.title_options?.length ? sheetDraft.title_options : [sheetDraft.selected_title]).map(
                  (tOpt) => (
                    <button
                      key={tOpt}
                      type="button"
                      onClick={() => setSheetDraft((s) => (s ? { ...s, selected_title: tOpt } : s))}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        sheetDraft.selected_title === tOpt
                          ? 'border-emerald-400 bg-emerald-500/25 text-white'
                          : 'border-studio-border bg-studio-bg text-zinc-300 hover:border-zinc-500'
                      }`}
                    >
                      {tOpt}
                    </button>
                  ),
                )}
              </div>
              <input
                value={sheetDraft.selected_title}
                onChange={(e) => setSheetDraft((s) => (s ? { ...s, selected_title: e.target.value } : s))}
                className="mt-2 w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 text-xs text-white"
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-zinc-300">
                Choisir la première phrase (les 2 premières secondes)
              </span>
              <div className="space-y-1.5">
                {(sheetDraft.opening_line_options?.length
                  ? sheetDraft.opening_line_options
                  : [sheetDraft.selected_opening_line]
                ).map((lineOpt) => (
                  <button
                    key={lineOpt}
                    type="button"
                    onClick={() => setSheetDraft((s) => (s ? { ...s, selected_opening_line: lineOpt } : s))}
                    className={`block w-full rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                      sheetDraft.selected_opening_line === lineOpt
                        ? 'border-emerald-400 bg-emerald-500/20 text-white'
                        : 'border-studio-border bg-studio-bg text-zinc-300 hover:border-zinc-500'
                    }`}
                  >
                    « {lineOpt} »
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3 text-xs">
            <label className="block">
              <span className="mb-1 block font-semibold text-zinc-400">Qui veut quoi (moteur)</span>
              <input
                value={sheetDraft.engine_fr}
                onChange={(e) => setSheetDraft((s) => (s ? { ...s, engine_fr: e.target.value } : s))}
                className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-white"
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-semibold text-zinc-400">Règle qui bloque</span>
              <input
                value={sheetDraft.obstacle_rule_fr}
                onChange={(e) => setSheetDraft((s) => (s ? { ...s, obstacle_rule_fr: e.target.value } : s))}
                className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-white"
              />
            </label>
            <label className="block">
              <span className="mb-1 block font-semibold text-zinc-400">Retournement &amp; objet clé</span>
              <input
                value={sheetDraft.twist_fr}
                onChange={(e) => setSheetDraft((s) => (s ? { ...s, twist_fr: e.target.value } : s))}
                className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-white"
              />
            </label>
          </div>

          <div>
            <span className="mb-1 block text-xs font-semibold text-zinc-400">
              Compteur / élément chiffré à l’écran (facultatif — cohérence début → fin)
            </span>
            <input
              value={sheetDraft.on_screen_metric_rule_fr || ''}
              onChange={(e) =>
                setSheetDraft((s) => (s ? { ...s, on_screen_metric_rule_fr: e.target.value } : s))
              }
              placeholder="Ex: Aucun, ou jauge de batterie passant de 80 % à 5 % à la fin"
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-xs text-white"
            />
          </div>

          <div>
            <span className="mb-1 block text-xs font-semibold text-zinc-400">
              Fil de l’histoire (chaque ligne = une nouvelle étape avec « Alors / Mais »)
            </span>
            <textarea
              rows={4}
              value={sheetDraft.beats_outline.join('\n')}
              onChange={(e) =>
                setSheetDraft((s) =>
                  s ? { ...s, beats_outline: e.target.value.split('\n').filter((l) => l.trim()) } : s,
                )
              }
              className="w-full rounded-lg border border-studio-border bg-studio-bg p-2.5 text-xs text-zinc-200"
            />
          </div>
        </div>
      )}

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
              <span>Vérification automatique de l’histoire</span>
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

      {/* Visual Bible Editor (replié par défaut) */}
      {project.visualBible && (
        <details className="rounded-2xl border border-studio-border bg-studio-panel p-4">
          <summary className="flex cursor-pointer items-center justify-between gap-2 text-xs font-bold text-violet-300 hover:text-violet-200">
            <span>Décor &amp; ambiance générale (options avancées)</span>
            <span className="text-[11px] font-normal text-zinc-400">cliquer pour ouvrir</span>
          </summary>
          <div className="mt-4 space-y-3">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveBible}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-studio-border bg-studio-card px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-violet-500"
              >
                <Save className="h-3.5 w-3.5" />
                Enregistrer ces réglages
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {(
                [
                  ['art_style', 'Style visuel'],
                  ['color_palette', 'Couleurs'],
                  ['lighting', 'Lumière'],
                  ['environment_rules', 'Lieu unique (EN)'],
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
                      Objet clé de l’histoire (EN)
                    </span>
                    <input
                      value={signaturePropEn}
                      onChange={(e) => setSignaturePropEn(e.target.value)}
                      placeholder="Ex: Pink suitcase, golden key"
                      className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-zinc-100 focus:border-fuchsia-500 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-fuchsia-300">
                      {isScenes ? 'Texte de fin affiché à l’écran (FR)' : 'Question finale affichée à l’écran (FR)'}
                    </span>
                    <input
                      value={endingCtaText}
                      onChange={(e) => setEndingCtaText(e.target.value)}
                      placeholder="Ex: Tu lui pardonnerais, toi ?"
                      className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-zinc-100 focus:border-fuchsia-500 focus:outline-none"
                    />
                  </label>
                </>
              )}
            </div>
          </div>
        </details>
      )}

      {isScenes && project.scenes.length > 0 && (
        <div className="grid gap-3 rounded-2xl border border-emerald-500/30 bg-studio-panel p-4 md:grid-cols-[1fr_200px_auto] md:items-end">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-emerald-300">
              Accroche affichée en gros au début (3 à 6 mots)
            </span>
            <input
              value={hookTitle}
              onChange={(e) => setHookTitle(e.target.value)}
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-sm font-bold uppercase text-white focus:border-emerald-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-zinc-400">Mot en jaune</span>
            <input
              value={hookKeyword}
              onChange={(e) => setHookKeyword(e.target.value)}
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-sm uppercase text-amber-300 focus:border-emerald-500 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={handleSaveHook}
            disabled={hookTitle === (project.hookTitleFr || '') && hookKeyword === (project.hookKeywordFr || '')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            Enregistrer
          </button>
          {(project.scriptReview?.hookOptions?.length ?? 0) > 0 && (
            <div className="md:col-span-3">
              <span className="mb-1 block text-xs font-medium text-zinc-400">
                Autres accroches proposées (note sur 20) : cliquez pour la reprendre, puis Enregistrer
              </span>
              <div className="flex flex-wrap gap-2">
                {project.scriptReview!.hookOptions!.map((option) => (
                  <button
                    key={option.text}
                    type="button"
                    onClick={() => setHookTitle(option.text)}
                    className={`rounded-full border px-3 py-1 text-xs uppercase ${
                      option.text.toLowerCase() === hookTitle.toLowerCase()
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-studio-border text-zinc-300 hover:border-emerald-500'
                    }`}
                  >
                    {option.text} <span className="text-zinc-500">· {option.score}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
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
            const spokenWords = currentDialogues.reduce((acc, d) => acc + countSpokenWords(d.line_fr), 0);
            const paceAlert = isScenes
              ? currentDialogues.length !== DIALOGUE_SCENES_FORMAT.linesPerScene ||
                spokenWords > DIALOGUE_SCENES_FORMAT.maxWordsPerScene
              : isAnimatedShort && (wordsPerSec > 2.6 || durSec < 3 || durSec > 8);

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
                    {isAnimatedShort && !isScenes && (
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
                        <option value="MCU_SPEAKER">Gros plan (celui qui parle)</option>
                        <option value="TWO_SHOT">Plan à deux</option>
                        <option value="ACTION_INSERT">Détail d’action (mains / objet)</option>
                      </select>
                    )}
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        paceAlert
                          ? 'border border-amber-500/40 bg-amber-950/30 text-amber-300'
                          : 'bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      {isScenes
                        ? `15 s · ${currentDialogues.length} répliques · ${spokenWords} mots`
                        : `~${durSec} s · ${wordsPerSec.toFixed(1)} mots/s`}
                    </span>
                    {!isScenes && (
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
                      title="Cliquer pour basculer Coupure nette / Fondu au noir (saut dans le temps)"
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
                        currentTransition === 'FADE_BLACK'
                          ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                          : 'border-studio-border bg-studio-bg text-zinc-400 hover:text-white'
                      }`}
                    >
                      {currentTransition === 'FADE_BLACK' ? '◼ Fondu au noir' : '✂ Coupure nette'}
                    </button>
                    )}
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
                        Même décor que #{scene.order - 1}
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
                    {isScenes &&
                      (
                        [
                          ['cardTextFr', 'Carton affiché au début de la scène (facultatif) : ex. 1 H PLUS TÔT'],
                          ['startStateEn', 'État au début (EN) : qui est où, tenues, objets'],
                          ['endStateEn', 'État à la fin (EN) : ce qui a changé'],
                        ] as const
                      ).map(([field, placeholder]) => (
                        <input
                          key={field}
                          value={draft[field] ?? scene[field] ?? ''}
                          onChange={(e) =>
                            setSceneDrafts((prev) => ({
                              ...prev,
                              [scene.id]: { ...prev[scene.id], [field]: e.target.value },
                            }))
                          }
                          placeholder={placeholder}
                          className="w-full rounded-lg border border-emerald-500/20 bg-studio-panel px-2.5 py-1.5 text-[11px] text-zinc-200 placeholder:text-zinc-500"
                        />
                      ))}
                  </div>
                )}

                <div className="space-y-3">
                  {!isScenes && (
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-zinc-400">
                      {isAnimatedShort ? 'Texte affiché à l’écran (sous-titres)' : 'Texte raconté (voix off)'}
                    </span>
                    <textarea
                      rows={2}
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
                  )}

                  <details className="rounded-lg border border-studio-border/60 bg-studio-bg/40 px-3 py-2">
                    <summary className="cursor-pointer text-[11px] font-medium text-zinc-400 hover:text-zinc-200">
                      Consignes techniques IA de cette scène (avancé — description image &amp; caméra)
                    </summary>
                    <div className="mt-2 grid gap-3 md:grid-cols-2">
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-semibold text-zinc-400">
                          Description de l’image (en anglais)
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
                          Mouvement de caméra (en anglais)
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
                  </details>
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
            {isScenes ? '5 scènes de 15 s' : isAnimatedShort ? '13–15 scènes (> 60 s)' : '16–19 scènes (> 60 s)'}.
          </p>
        </div>
      )}
    </div>
  );
}
