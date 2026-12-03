'use client';

import { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  SkipForward,
  Sparkles,
  UserCheck,
  Users,
  Wand2,
} from 'lucide-react';
import {
  CHARACTER_SHEET_TEMPLATES,
  CharacterSheetMode,
  FRENCH_EDGE_VOICES,
  FRUITS_DRAMA_EXAMPLE_PROMPT,
} from '@virale/shared';
import { apiFetch, CharacterOptionDto, mediaUrl, ProjectDetailDto } from '@/lib/api';

interface CharactersStageViewProps {
  project: ProjectDetailDto;
  onRefresh: () => Promise<void>;
  onStageValidated: () => void;
}

const SHEET_MODES: CharacterSheetMode[] = [
  'SHEET_FRUITS_3D',
  'SHEET_PIXAR_3D',
  'CUSTOM_SHEET',
  'INDIVIDUAL_PORTRAITS',
];

export function CharactersStageView({
  project,
  onRefresh,
  onStageValidated,
}: CharactersStageViewProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<CharacterSheetMode>(
    project.characterSheetMode ||
      (project.projectFormat === 'ANIMATED_SHORT' ? 'SHEET_FRUITS_3D' : 'INDIVIDUAL_PORTRAITS'),
  );
  const [sheetPrompt, setSheetPrompt] = useState(project.characterSheetPrompt || '');
  const [promptDrafts, setPromptDrafts] = useState<Record<string, string>>({});
  const [showAddForm, setShowAddForm] = useState(false);
  const [newChar, setNewChar] = useState({
    name: '',
    role: 'Personnage secondaire',
    visualDescriptionEn: '',
    voiceId: 'fr-FR-HenriNeural',
  });

  // Sync prompt from server when Grok finishes drafting it
  useEffect(() => {
    if (project.characterSheetPrompt && project.characterSheetStatus === 'DRAFT_READY') {
      setSheetPrompt(project.characterSheetPrompt);
    }
  }, [project.characterSheetPrompt, project.characterSheetStatus]);

  const isAnimatedShort = project.projectFormat === 'ANIMATED_SHORT';
  const isSheetMode = mode !== 'INDIVIDUAL_PORTRAITS';
  const templateMeta = CHARACTER_SHEET_TEMPLATES[mode];

  const selectedCount = project.characters.filter((c) => c.isSelected).length;
  const isProposing =
    project.status === 'PROPOSING_CHARACTERS' ||
    project.characters.some((c) => c.status === 'GENERATING');
  const isSheetDrafting = project.characterSheetStatus === 'DRAFTING';
  const isSheetGenerating = project.characterSheetStatus === 'GENERATING';

  async function handleChangeMode(nextMode: CharacterSheetMode) {
    setMode(nextMode);
    setError(null);
    await apiFetch(`/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ characterSheetMode: nextMode }),
    });
    await onRefresh();
  }

  async function handleDraftSheetPrompt() {
    setBusy(true);
    setError(null);
    try {
      const targetMode = mode === 'CUSTOM_SHEET' ? 'SHEET_FRUITS_3D' : mode;
      await apiFetch(`/projects/${project.id}/character-sheet/draft-prompt`, {
        method: 'POST',
        body: JSON.stringify({ mode: targetMode }),
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSheetPrompt() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ characterSheetMode: mode, characterSheetPrompt: sheetPrompt }),
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateSheet() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/character-sheet/generate`, {
        method: 'POST',
        body: JSON.stringify({ prompt: sheetPrompt, mode }),
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleValidateStage() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/validate-stage`, {
        method: 'POST',
        body: JSON.stringify({ stage: 'CHARACTERS' }),
      });
      await onRefresh();
      onStageValidated();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleProposeCharacters() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/propose-characters`, { method: 'POST' });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerate(char: CharacterOptionDto) {
    setError(null);
    try {
      const editedPrompt = promptDrafts[char.id];
      if (editedPrompt !== undefined) {
        await apiFetch(`/projects/${project.id}/characters/${char.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ portraitPromptEn: editedPrompt }),
        });
      }
      await apiFetch(`/projects/${project.id}/characters/${char.id}/regenerate`, {
        method: 'POST',
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleVoiceChange(charId: string, voiceId: string) {
    await apiFetch(`/projects/${project.id}/characters/${charId}`, {
      method: 'PATCH',
      body: JSON.stringify({ voiceId }),
    });
    await onRefresh();
  }

  async function handleToggleInCast(charId: string) {
    await apiFetch(`/projects/${project.id}/characters/${charId}/toggle`, { method: 'POST' });
    await onRefresh();
  }

  async function handleAddCharacter(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/characters`, {
        method: 'POST',
        body: JSON.stringify(newChar),
      });
      setNewChar({
        name: '',
        role: 'Personnage secondaire',
        visualDescriptionEn: '',
        voiceId: 'fr-FR-HenriNeural',
      });
      setShowAddForm(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSelectSingleCharacter(charId: string) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/characters/${charId}/select`, { method: 'POST' });
      await onRefresh();
      onStageValidated();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleSkipCharacter() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/characters/skip`, { method: 'POST' });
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

      {/* Template / Mode Selector Bar */}
      <div className="space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">
              Étape 3 — Fiche Personnages &amp; Casting Visuel
            </h2>
            <p className="text-sm text-zinc-400">
              Choisissez un template de <strong>Planche Personnages unifiée</strong> (1 seule image 9:16 ultra-cohérente à $0.04), collez votre propre prompt libre, ou passez en portraits individuels.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleSkipCharacter}
            className="inline-flex items-center gap-1.5 rounded-xl border border-studio-border bg-studio-card px-3.5 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-500 hover:text-white"
          >
            <SkipForward className="h-4 w-4" />
            Sans personnage récurrent
          </button>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {SHEET_MODES.map((m) => {
            const tpl = CHARACTER_SHEET_TEMPLATES[m];
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => handleChangeMode(m)}
                className={`rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-fuchsia-500 bg-fuchsia-600/15 text-white ring-1 ring-fuchsia-500/40'
                    : 'border-studio-border bg-studio-bg text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-white">{tpl.title}</span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      active ? 'bg-fuchsia-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    {tpl.badge}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">{tpl.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* MODE A: UNIFIED CHARACTER REFERENCE SHEET (Fruits 3D / Pixar 3D / Custom Prompt) */}
      {isSheetMode ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-fuchsia-400" />
                <h3 className="text-sm font-bold text-white">
                  Prompt de la Planche Personnages (100 % éditable)
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy || isSheetDrafting}
                  onClick={handleDraftSheetPrompt}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/50 bg-violet-600/20 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-600/30 disabled:opacity-50"
                >
                  {isSheetDrafting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  {isSheetDrafting ? 'Rédaction par Grok...' : 'Pré-remplir depuis le scénario (Grok)'}
                </button>

                <button
                  type="button"
                  onClick={() => setSheetPrompt(FRUITS_DRAMA_EXAMPLE_PROMPT)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-studio-border bg-studio-card px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-fuchsia-500"
                  title="Charge le prompt exact 'Les Fruits du Drame' (Framboise, Piment, Cedric, Perle, Maitre Glacon)"
                >
                  <BookOpen className="h-3.5 w-3.5 text-fuchsia-400" />
                  Exemple Fruits du Drame
                </button>
              </div>
            </div>

            <textarea
              rows={8}
              value={sheetPrompt}
              onChange={(e) => setSheetPrompt(e.target.value)}
              placeholder={
                templateMeta.reusablePattern ||
                'Collez ou écrivez votre prompt complet de fiche personnages 9:16 (plain light grey background, full-body front view, no text...)'
              }
              className="w-full rounded-xl border border-studio-border bg-studio-bg p-3.5 font-mono text-xs leading-relaxed text-zinc-100 focus:border-fuchsia-500 focus:outline-none"
            />

            {/* Rules reminder */}
            <div className="rounded-xl border border-studio-border/70 bg-studio-bg/60 p-3">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Règles appliquées ({templateMeta.title})
              </div>
              <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-zinc-400">
                {templateMeta.rules.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveSheetPrompt}
                className="inline-flex items-center gap-1.5 rounded-xl border border-studio-border bg-studio-card px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-violet-500"
              >
                <Save className="h-3.5 w-3.5" />
                Enregistrer le prompt
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busy || isSheetGenerating || !sheetPrompt.trim()}
                  onClick={handleGenerateSheet}
                  className="inline-flex items-center gap-2 rounded-xl bg-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-fuchsia-600/20 hover:bg-fuchsia-500 disabled:opacity-50"
                >
                  {isSheetGenerating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : project.characterSheetImageKey ? (
                    <RefreshCw className="h-4 w-4" />
                  ) : (
                    <ImageIcon className="h-4 w-4" />
                  )}
                  {isSheetGenerating
                    ? 'Génération de la planche...'
                    : project.characterSheetImageKey
                      ? 'Régénérer la planche ($0.04)'
                      : 'Générer la Planche 9:16 ($0.04)'}
                </button>

                {project.characterSheetImageKey && (
                  <button
                    type="button"
                    disabled={busy || isSheetGenerating}
                    onClick={handleValidateStage}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Valider la Planche → Scènes
                  </button>
                )}
              </div>
            </div>

            {/* Optional voice assignment list for Multi-Voice TTS */}
            {isAnimatedShort && project.characters.length > 0 && (
              <div className="border-t border-studio-border pt-4">
                <div className="mb-2 text-xs font-bold text-zinc-300">
                  Voix FR assignées aux personnages (si vous utilisez le mode Multi-Voix Edge-TTS)
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {project.characters.map((char) => (
                    <div
                      key={char.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-white">{char.name}</span>
                      <select
                        value={char.voiceId || 'fr-FR-HenriNeural'}
                        onChange={(e) => handleVoiceChange(char.id, e.target.value)}
                        className="rounded border border-studio-border bg-studio-panel px-2 py-1 text-[11px] text-zinc-200"
                      >
                        {FRENCH_EDGE_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: 9:16 Character Sheet Preview */}
          <div className="flex flex-col items-center rounded-2xl border border-studio-border bg-studio-panel p-4">
            <div className="mb-2 flex w-full items-center justify-between text-xs">
              <span className="font-bold text-white">Aperçu Planche 9:16</span>
              {project.characterSheetImageKey && (
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  Référence &lt;IMAGE_0&gt;
                </span>
              )}
            </div>
            <div className="relative aspect-[9/16] w-full overflow-hidden rounded-xl border border-studio-border bg-zinc-950">
              {project.characterSheetImageKey ? (
                <img
                  src={mediaUrl(project.characterSheetImageKey)}
                  alt="Planche Personnages"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 px-5 text-center text-xs text-zinc-400">
                  {isSheetGenerating ? (
                    <>
                      <Loader2 className="h-7 w-7 animate-spin text-fuchsia-400" />
                      <span>Génération de la planche unique 9:16...</span>
                    </>
                  ) : (
                    <>
                      <Layers className="h-7 w-7 text-zinc-600" />
                      <span>
                        Cliquez sur « Pré-remplir depuis le scénario » ou collez votre prompt, puis lancez la génération de la planche.
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* MODE B: INDIVIDUAL PORTRAITS (existing workflow preserved 100%) */
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-studio-border bg-studio-panel p-4">
            <div className="text-xs text-zinc-300">
              Mode <strong>Portraits Individuels</strong> : génère 1 portrait 9:16 par personnage.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy || isProposing}
                onClick={handleProposeCharacters}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {isProposing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {project.characters.length > 0 ? 'Régénérer les portraits' : 'Générer les portraits'}
              </button>

              {isAnimatedShort && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowAddForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-studio-border bg-studio-card px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-fuchsia-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Ajouter un personnage
                  </button>
                  <button
                    type="button"
                    disabled={busy || isProposing || selectedCount === 0}
                    onClick={handleValidateStage}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-45"
                  >
                    <Users className="h-4 w-4" />
                    Valider le casting ({selectedCount} persos) → Scènes
                  </button>
                </>
              )}
            </div>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddCharacter}
              className="grid gap-3 rounded-2xl border border-fuchsia-500/40 bg-studio-panel p-4 md:grid-cols-2"
            >
              <input
                required
                value={newChar.name}
                onChange={(e) => setNewChar((c) => ({ ...c, name: e.target.value }))}
                placeholder="Nom du personnage (ex: Dame Ananas)"
                className="rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-white"
              />
              <select
                value={newChar.voiceId}
                onChange={(e) => setNewChar((c) => ({ ...c, voiceId: e.target.value }))}
                className="rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-white"
              >
                {FRENCH_EDGE_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
              <textarea
                required
                rows={2}
                value={newChar.visualDescriptionEn}
                onChange={(e) => setNewChar((c) => ({ ...c, visualDescriptionEn: e.target.value }))}
                placeholder="Description visuelle en anglais"
                className="rounded-lg border border-studio-border bg-studio-bg p-2.5 text-xs text-white md:col-span-2"
              />
              <div className="flex justify-end gap-2 md:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-lg border border-studio-border px-3 py-1.5 text-xs text-zinc-300"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-fuchsia-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-fuchsia-500"
                >
                  Créer &amp; générer portrait
                </button>
              </div>
            </form>
          )}

          {project.characters.length > 0 ? (
            <div className="grid gap-5 md:grid-cols-3">
              {project.characters.map((char) => (
                <div
                  key={char.id}
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-studio-panel transition ${
                    char.isSelected
                      ? 'border-emerald-500 ring-2 ring-emerald-500/30'
                      : 'border-studio-border hover:border-violet-500/50'
                  }`}
                >
                  <div className="relative aspect-[9/16] max-h-[360px] w-full bg-zinc-950">
                    {char.imageKey ? (
                      <img
                        src={mediaUrl(char.imageKey)}
                        alt={char.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs text-zinc-400">
                        {char.status === 'GENERATING' ? (
                          <>
                            <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
                            <span>Génération du portrait...</span>
                          </>
                        ) : char.status === 'FAILED' ? (
                          <span className="px-4 text-center text-red-400">{char.errorLog || 'Échec'}</span>
                        ) : (
                          <span>Portrait prêt à générer</span>
                        )}
                      </div>
                    )}

                    {char.isSelected && (
                      <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-bold text-zinc-950 shadow">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isAnimatedShort ? 'Dans le casting' : 'Sélectionné'}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-white">{char.name}</h3>
                        <span className="rounded-full bg-violet-600/20 px-2 py-0.5 text-[11px] font-medium text-violet-300">
                          {char.role}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-400">{char.archetype}</p>
                    </div>

                    {isAnimatedShort && (
                      <select
                        value={char.voiceId || 'fr-FR-HenriNeural'}
                        onChange={(e) => handleVoiceChange(char.id, e.target.value)}
                        className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-xs text-white"
                      >
                        {FRENCH_EDGE_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    )}

                    <textarea
                      rows={3}
                      value={promptDrafts[char.id] ?? char.portraitPromptEn}
                      onChange={(e) =>
                        setPromptDrafts((prev) => ({ ...prev, [char.id]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-studio-border bg-studio-bg p-2 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
                    />

                    <div className="mt-auto flex flex-col gap-2 pt-2">
                      <button
                        type="button"
                        disabled={char.status === 'GENERATING'}
                        onClick={() => handleRegenerate(char)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-studio-border bg-studio-card px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-violet-500 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {char.imageKey ? 'Régénérer ce portrait' : 'Générer ce portrait'}
                      </button>

                      {isAnimatedShort ? (
                        <button
                          type="button"
                          onClick={() => handleToggleInCast(char.id)}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold ${
                            char.isSelected
                              ? 'border border-emerald-500/40 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-950/50'
                              : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {char.isSelected ? 'Inclus dans le casting (retirer)' : 'Inclure dans le casting'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy || char.status === 'GENERATING'}
                          onClick={() => handleSelectSingleCharacter(char.id)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                          <UserCheck className="h-4 w-4" />
                          Choisir &amp; Valider → Scènes
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-studio-border bg-studio-panel/40 p-10 text-center">
              <UserCheck className="mx-auto mb-3 h-8 w-8 text-violet-400" />
              <p className="text-sm font-medium text-zinc-300">
                Cliquez sur « Générer les portraits » pour créer des portraits individuels.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
