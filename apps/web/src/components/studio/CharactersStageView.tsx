'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  Save,
  SkipForward,
  Sparkles,
  Upload,
  UserCheck,
  Users,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  ALL_VOICE_OPTIONS,
  CHARACTER_STYLE_PRESETS,
  CharacterStyleId,
  getCharacterStylePreset,
  styleConflictsWithStory,
  isUnifiedSheetMode,
  isDialogueFormat,
} from '@virale/shared';
import { apiFetch, CharacterOptionDto, mediaUrl, ProjectDetailDto } from '@/lib/api';

interface CharactersStageViewProps {
  project: ProjectDetailDto;
  onRefresh: () => Promise<void>;
  onStageValidated: () => void;
}

export function CharactersStageView({
  project,
  onRefresh,
  onStageValidated,
}: CharactersStageViewProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Axis 1: Output format (Unified Character Sheet vs Individual Portraits)
  const [formatMode, setFormatMode] = useState<'UNIFIED_SHEET' | 'INDIVIDUAL_PORTRAITS'>(
    isUnifiedSheetMode(project.characterSheetMode) ? 'UNIFIED_SHEET' : 'INDIVIDUAL_PORTRAITS',
  );
  // Axis 2: Visual Style Universe (10 styles including the 5 Fruit Worlds + Custom Style)
  const [styleId, setStyleId] = useState<CharacterStyleId>(
    project.characterStyleId ||
      (isDialogueFormat(project.projectFormat) ? 'FRUITS_PIXAR_CUTE' : 'CINEMATIC_REALISM'),
  );
  const [customStylePrompt, setCustomStylePrompt] = useState(project.customStylePrompt || '');
  const [scenicBackdrop, setScenicBackdrop] = useState(false);

  const [sheetPrompt, setSheetPrompt] = useState(project.characterSheetPrompt || '');
  const [lastSyncedServerPrompt, setLastSyncedServerPrompt] = useState(
    project.characterSheetPrompt || '',
  );
  const [promptStyleOwner, setPromptStyleOwner] = useState<CharacterStyleId>(
    project.characterStyleId ||
      (isDialogueFormat(project.projectFormat) ? 'FRUITS_PIXAR_CUTE' : 'CINEMATIC_REALISM'),
  );
  const [promptDrafts, setPromptDrafts] = useState<Record<string, string>>({});
  const [vocalDrafts, setVocalDrafts] = useState<Record<string, string>>({});
  const [previewingCharId, setPreviewingCharId] = useState<string | null>(null);
  const [uploadingVoiceCharId, setUploadingVoiceCharId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newChar, setNewChar] = useState({
    name: '',
    role: 'Personnage secondaire',
    visualDescriptionEn: '',
    voiceId: 'fr-FR-HenriNeural',
  });

  useEffect(() => {
    const incoming = project.characterSheetPrompt || '';
    if (incoming && incoming !== lastSyncedServerPrompt) {
      setSheetPrompt(incoming);
      setLastSyncedServerPrompt(incoming);
      if (project.characterStyleId) {
        setPromptStyleOwner(project.characterStyleId);
      }
    }
  }, [project.characterSheetPrompt, project.characterStyleId, lastSyncedServerPrompt]);

  const isAnimatedShort = isDialogueFormat(project.projectFormat);
  const activeStyle = getCharacterStylePreset(styleId);
  const hasStyleMismatchOnPrompt =
    Boolean(sheetPrompt.trim()) && promptStyleOwner !== styleId && !project.characterSheetStatus?.includes('DRAFTING');
  const selectedCount = project.characters.filter((c) => c.isSelected).length;
  const selectedWithImageCount = project.characters.filter((c) => c.isSelected && Boolean(c.imageKey)).length;
  const isProposing =
    project.status === 'PROPOSING_CHARACTERS' ||
    project.characters.some((c) => c.status === 'GENERATING');
  const isSheetDrafting = project.characterSheetStatus === 'DRAFTING';
  const isSheetGenerating = project.characterSheetStatus === 'GENERATING';

  async function persistFormatAndStyle(
    nextFormat: 'UNIFIED_SHEET' | 'INDIVIDUAL_PORTRAITS',
    nextStyle: CharacterStyleId,
    nextCustom?: string,
  ) {
    await apiFetch(`/projects/${project.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        characterSheetMode: nextFormat,
        characterStyleId: nextStyle,
        ...(nextCustom !== undefined ? { customStylePrompt: nextCustom } : {}),
      }),
    });
    await onRefresh();
  }

  async function handleSelectFormat(next: 'UNIFIED_SHEET' | 'INDIVIDUAL_PORTRAITS') {
    setFormatMode(next);
    setError(null);
    await persistFormatAndStyle(next, styleId);
  }

  async function handleSelectStyle(next: CharacterStyleId) {
    setStyleId(next);
    setError(null);
    await persistFormatAndStyle(formatMode, next);
  }

  async function handleDraftSheetPrompt() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/character-sheet/draft-prompt`, {
        method: 'POST',
        body: JSON.stringify({
          mode: 'UNIFIED_SHEET',
          characterStyleId: styleId,
          customStylePrompt: styleId === 'CUSTOM_STYLE' ? customStylePrompt : undefined,
          scenicBackdrop,
        }),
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
        body: JSON.stringify({
          characterSheetMode: 'UNIFIED_SHEET',
          characterStyleId: styleId,
          customStylePrompt: styleId === 'CUSTOM_STYLE' ? customStylePrompt : undefined,
          characterSheetPrompt: sheetPrompt,
        }),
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
        body: JSON.stringify({ prompt: sheetPrompt, mode: 'UNIFIED_SHEET' }),
      });
      await onRefresh();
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
      await apiFetch(`/projects/${project.id}/propose-characters`, {
        method: 'POST',
        body: JSON.stringify({
          characterStyleId: styleId,
          customStylePrompt: styleId === 'CUSTOM_STYLE' ? customStylePrompt : undefined,
        }),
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

  async function handleVocalProfileSave(charId: string, vocalProfileEn: string) {
    await apiFetch(`/projects/${project.id}/characters/${charId}`, {
      method: 'PATCH',
      body: JSON.stringify({ vocalProfileEn }),
    });
    await onRefresh();
  }

  async function handlePreviewVoice(charId: string) {
    setPreviewingCharId(charId);
    setError(null);
    try {
      await apiFetch(`/projects/${project.id}/characters/${charId}/preview-voice`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPreviewingCharId(null);
    }
  }

  async function handleUploadVoiceSample(charId: string, file?: File | null) {
    if (!file) return;
    setUploadingVoiceCharId(charId);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      await apiFetch(`/projects/${project.id}/characters/${charId}/voice-sample`, {
        method: 'POST',
        body: form,
      });
      await onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploadingVoiceCharId(null);
    }
  }

  function renderVoiceOptgroups() {
    const groups: Array<{ provider: string; label: string }> = [
      { provider: 'edge-tts', label: 'Voix gratuites (automatique)' },
      { provider: 'google', label: 'Voix expressives (Google · clé requise)' },
      { provider: 'elevenlabs', label: 'Voix cinéma (ElevenLabs · clé requise)' },
    ];
    return groups.map((g) => (
      <optgroup key={g.provider} label={g.label}>
        {ALL_VOICE_OPTIONS.filter((v) => v.provider === g.provider).map((v) => (
          <option key={v.id} value={v.id}>
            {v.label}
          </option>
        ))}
      </optgroup>
    ));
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

      {/* SECTION 1: FORMAT (Planche Unifiée vs Portraits Individuels) */}
      <div className="space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">
              Étape 3 — Personnages &amp; Voix
            </h2>
            <p className="text-sm text-zinc-400">
              Créez une image modèle avec tous vos personnages (pour qu’ils gardent toujours le même visage), ou un portrait par personnage.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleSkipCharacter}
            className="inline-flex items-center gap-1.5 rounded-xl border border-studio-border bg-studio-card px-3.5 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-500 hover:text-white"
          >
            <SkipForward className="h-4 w-4" />
            Aucun personnage récurrent
          </button>
        </div>

        <div>
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
            1. Comment créer vos personnages ?
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <button
              type="button"
              onClick={() => handleSelectFormat('UNIFIED_SHEET')}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                formatMode === 'UNIFIED_SHEET'
                  ? 'border-fuchsia-500 bg-fuchsia-600/15 text-white ring-1 ring-fuchsia-500/40'
                  : 'border-studio-border bg-studio-bg text-zinc-400 hover:border-zinc-600'
              }`}
            >
              <Layers className="mt-0.5 h-5 w-5 shrink-0 text-fuchsia-400" />
              <div>
                <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-white">
                  <span>Image modèle de tous les personnages (Recommandé)</span>
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-fuchsia-500/25 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200">
                    1 image · $0.04
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Tous vos personnages sur une seule image modèle, utilisée sur toutes les scènes pour garder exactement les mêmes visages et vêtements.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectFormat('INDIVIDUAL_PORTRAITS')}
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                formatMode === 'INDIVIDUAL_PORTRAITS'
                  ? 'border-violet-500 bg-violet-600/15 text-white ring-1 ring-violet-500/40'
                  : 'border-studio-border bg-studio-bg text-zinc-400 hover:border-zinc-600'
              }`}
            >
              <Users className="mt-0.5 h-5 w-5 shrink-0 text-violet-400" />
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <span>Portraits Individuels</span>
                  <span className="rounded-full bg-violet-500/25 px-2 py-0.5 text-[10px] font-bold text-violet-200">
                    1 image / perso
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Génère un portrait vertical 9:16 dédié pour chaque personnage dans le style choisi, régénérable indépendamment.
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* SECTION 2: VISUAL STYLE GALLERY (compatible with BOTH Sheet & Individual Portraits!) */}
        <div className="pt-2">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
            <Palette className="h-3.5 w-3.5 text-fuchsia-400" />
            <span>2. Style visuel des personnages (valable en Planche comme en Portraits)</span>
          </div>

          {styleConflictsWithStory(
            styleId,
            project.scenes.map((s) => s.imagePrompt),
          ) && (
            <p className="mb-3 rounded-xl border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200">
              Votre histoire est écrite avec des fruits : ce style les remplacerait. Les images utiliseront le style
              « Fruits 3D Pixar Mignon ». Pour garder le rendu de votre choix, prenez un style « Fruits ».
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 lg:grid-cols-5">
            {CHARACTER_STYLE_PRESETS.map((preset) => {
              const selected = styleId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectStyle(preset.id)}
                  className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition ${
                    selected
                      ? 'border-fuchsia-400 bg-studio-card ring-2 ring-fuchsia-500/50'
                      : 'border-studio-border bg-studio-bg hover:border-zinc-500'
                  }`}
                >
                  <div className="relative h-24 w-full overflow-hidden bg-zinc-950 sm:h-28">
                    {preset.previewImage ? (
                      <img
                        src={preset.previewImage}
                        alt={preset.name}
                        className="h-full w-full object-cover object-top transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div
                        className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${preset.accentGradient}`}
                      >
                        <Sparkles className="h-6 w-6 text-white/75" />
                      </div>
                    )}
                    <span className="absolute left-2 top-2 rounded-full bg-black/75 px-2 py-0.5 text-[9px] font-bold text-zinc-100 backdrop-blur">
                      {preset.badge}
                    </span>
                    {selected && (
                      <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-fuchsia-500 text-zinc-950 shadow">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <div className="p-2.5">
                    <div className="line-clamp-2 text-xs font-bold leading-tight text-white">{preset.name}</div>
                    <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-zinc-400">
                      {preset.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Custom Free Style Prompt Box */}
          {styleId === 'CUSTOM_STYLE' && (
            <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-950/15 p-3.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-300">
                  Votre style personnalisé (appliqué à la Planche ou aux Portraits)
                </span>
                <button
                  type="button"
                  onClick={() => persistFormatAndStyle(formatMode, 'CUSTOM_STYLE', customStylePrompt)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
                >
                  <Save className="h-3 w-3" />
                  Enregistrer ce style
                </button>
              </div>
              <textarea
                rows={3}
                value={customStylePrompt}
                onChange={(e) => setCustomStylePrompt(e.target.value)}
                placeholder="Ex: Cyberpunk neon claymation 3D, vegetable characters wearing futuristic street-techwear, glossy plastic-clay textures, rainy Tokyo neon rim light, ultra-expressive faces, no text..."
                className="w-full rounded-lg border border-studio-border bg-studio-bg p-2.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* SECTION 3A: UNIFIED SHEET WORKSPACE */}
      {formatMode === 'UNIFIED_SHEET' ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">
                  3. Prompt de la Planche — Style : <span className="text-fuchsia-300">{activeStyle.name}</span>
                </h3>
                <p className="text-xs text-zinc-400">
                  Pré-remplissez automatiquement avec Grok à partir de votre scénario dans ce style, ou écrivez/modifiez librement votre prompt avant de générer.
                </p>
              </div>

              <button
                type="button"
                disabled={busy || isSheetDrafting}
                onClick={() => {
                  setPromptStyleOwner(styleId);
                  handleDraftSheetPrompt();
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-violet-500/50 bg-violet-600/20 px-3.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-600/30 disabled:opacity-50 sm:w-auto"
              >
                {isSheetDrafting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                {isSheetDrafting
                  ? 'Rédaction par Grok...'
                  : 'Générer le prompt dans ce style (Grok)'}
              </button>
            </div>

            {hasStyleMismatchOnPrompt && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200">
                <span>
                  Vous avez changé de style vers <strong>{activeStyle.name}</strong> : pensez à régénérer le prompt ci-dessous avant de lancer l’image !
                </span>
                <button
                  type="button"
                  disabled={busy || isSheetDrafting}
                  onClick={() => {
                    setPromptStyleOwner(styleId);
                    handleDraftSheetPrompt();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-zinc-950 hover:bg-amber-400"
                >
                  <Wand2 className="h-3 w-3" />
                  Adapter le prompt à {activeStyle.name}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="sheetBg"
                  checked={!scenicBackdrop}
                  onChange={() => setScenicBackdrop(false)}
                />
                <span>Fond studio gris neutre (recommandé pour cohérence maximale des scènes)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="sheetBg"
                  checked={scenicBackdrop}
                  onChange={() => setScenicBackdrop(true)}
                />
                <span>Décor épique de groupe (façon affiche de film)</span>
              </label>
            </div>

            <textarea
              rows={8}
              value={sheetPrompt}
              onChange={(e) => {
                setSheetPrompt(e.target.value);
                setPromptStyleOwner(styleId);
              }}
              placeholder={`Cliquez sur « Générer le prompt dans ce style (Grok) » pour créer la fiche des personnages de votre scénario en style "${activeStyle.name}", ou collez directement votre propre prompt...`}
              className="w-full rounded-xl border border-studio-border bg-studio-bg p-3.5 font-mono text-xs leading-relaxed text-zinc-100 focus:border-fuchsia-500 focus:outline-none"
            />

            <div className="rounded-xl border border-studio-border/70 bg-studio-bg/60 p-3">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Règles du style actif ({activeStyle.name})
              </div>
              <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-zinc-400">
                {activeStyle.rules.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveSheetPrompt}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-studio-border bg-studio-card px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-violet-500 sm:w-auto"
              >
                <Save className="h-3.5 w-3.5" />
                Enregistrer le prompt
              </button>

              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  disabled={busy || isSheetGenerating || !sheetPrompt.trim()}
                  onClick={handleGenerateSheet}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-fuchsia-600/20 hover:bg-fuchsia-500 disabled:opacity-50 sm:w-auto"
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
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50 sm:w-auto"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Valider la Planche → Scènes
                  </button>
                )}
              </div>
            </div>

            {isAnimatedShort && project.characters.length > 0 && (
              <div className="border-t border-studio-border pt-4">
                <div className="mb-2 text-xs font-bold text-zinc-300">
                  Voix des personnages (gratuites, Google ou cinéma — avec écoute directe)
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {project.characters.map((char) => (
                    <div
                      key={char.id}
                      className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-studio-border bg-studio-bg p-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span className="truncate font-semibold text-white">{char.name}</span>
                        <select
                          value={char.voiceId || 'fr-FR-HenriNeural'}
                          onChange={(e) => handleVoiceChange(char.id, e.target.value)}
                          className="max-w-[60%] truncate rounded border border-studio-border bg-studio-panel px-2 py-1 text-[11px] text-zinc-200"
                        >
                          {renderVoiceOptgroups()}
                        </select>
                      </div>
                      <input
                        value={vocalDrafts[char.id] ?? char.vocalProfileEn ?? ''}
                        onChange={(e) =>
                          setVocalDrafts((prev) => ({ ...prev, [char.id]: e.target.value }))
                        }
                        onBlur={(e) => handleVocalProfileSave(char.id, e.target.value)}
                        placeholder="Timbre / émotion vocale EN (ex: warm 22yo French female soprano)"
                        className="w-full rounded border border-studio-border/70 bg-studio-panel px-2 py-1 text-[10px] text-zinc-300 placeholder:text-zinc-500"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={previewingCharId === char.id}
                          onClick={() => handlePreviewVoice(char.id)}
                          className="inline-flex items-center gap-1 rounded border border-violet-500/40 bg-violet-950/30 px-2 py-1 text-[10px] font-semibold text-violet-200 hover:bg-violet-900/40 disabled:opacity-50"
                        >
                          {previewingCharId === char.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Volume2 className="h-3 w-3" />
                          )}
                          Écouter
                        </button>
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-studio-border bg-studio-panel px-2 py-1 text-[10px] font-semibold text-zinc-300 hover:border-fuchsia-500">
                          {uploadingVoiceCharId === char.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Upload className="h-3 w-3" />
                          )}
                          Importer .mp3/.wav
                          <input
                            type="file"
                            accept=".mp3,.wav,audio/*"
                            className="hidden"
                            onChange={(e) => handleUploadVoiceSample(char.id, e.target.files?.[0])}
                          />
                        </label>
                      </div>
                      {char.voiceSampleKey && (
                        <audio controls src={mediaUrl(char.voiceSampleKey)} className="h-7 w-full" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 9:16 Sheet Preview */}
          <div className="flex flex-col items-center rounded-2xl border border-studio-border bg-studio-panel p-4">
            <div className="mb-2 flex w-full items-center justify-between text-xs">
              <span className="font-bold text-white">Aperçu image modèle</span>
              {project.characterSheetImageKey && (
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  Image modèle prête
                </span>
              )}
            </div>
            <div className="relative mx-auto aspect-[9/16] w-full max-w-[280px] overflow-hidden rounded-xl border border-studio-border bg-zinc-950 lg:max-w-none">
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
                        Sélectionnez un style ci-dessus, générez ou écrivez votre prompt, puis lancez la planche.
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* SECTION 3B: INDIVIDUAL PORTRAITS IN SELECTED STYLE */
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-studio-border bg-studio-panel p-4">
            <div className="text-xs text-zinc-300">
              Format <strong>Portraits Individuels</strong> · Style actif :{' '}
              <strong className="text-fuchsia-300">{activeStyle.name}</strong>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                disabled={busy || isProposing}
                onClick={handleProposeCharacters}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50 sm:w-auto"
              >
                {isProposing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {project.characters.length > 0
                  ? `Régénérer les portraits (${activeStyle.name})`
                  : `Générer les portraits (${activeStyle.name})`}
              </button>

              {isAnimatedShort && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowAddForm((v) => !v)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-studio-border bg-studio-card px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-fuchsia-500 sm:w-auto"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Ajouter un personnage
                  </button>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      isProposing ||
                      selectedCount === 0 ||
                      selectedWithImageCount < selectedCount
                    }
                    onClick={handleValidateStage}
                    title={
                      selectedWithImageCount < selectedCount
                        ? 'Générez d’abord les portraits des personnages sélectionnés avant de valider.'
                        : undefined
                    }
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                  >
                    <Users className="h-4 w-4" />
                    {selectedWithImageCount < selectedCount
                      ? `Générez d’abord les portraits (${selectedWithImageCount}/${selectedCount})`
                      : `Valider le casting (${selectedCount} persos) → Scènes`}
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
                placeholder="Nom du personnage (ex: Capitaine Avocat)"
                className="rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-white"
              />
              <select
                value={newChar.voiceId}
                onChange={(e) => setNewChar((c) => ({ ...c, voiceId: e.target.value }))}
                className="rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-white"
              >
                {renderVoiceOptgroups()}
              </select>
              <textarea
                required
                rows={2}
                value={newChar.visualDescriptionEn}
                onChange={(e) => setNewChar((c) => ({ ...c, visualDescriptionEn: e.target.value }))}
                placeholder="Description visuelle en anglais (le style actif sera appliqué automatiquement)"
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
                  <div className="relative aspect-[9/16] max-h-[480px] w-full bg-zinc-950">
                    {char.imageKey ? (
                      <img
                        src={mediaUrl(char.imageKey)}
                        alt={char.name}
                        className="h-full w-full object-contain"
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
                      <div className="space-y-1.5 rounded-xl border border-studio-border/80 bg-studio-bg/60 p-2.5">
                        <select
                          value={char.voiceId || 'fr-FR-HenriNeural'}
                          onChange={(e) => handleVoiceChange(char.id, e.target.value)}
                          className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-xs text-white"
                        >
                          {renderVoiceOptgroups()}
                        </select>
                        <input
                          value={vocalDrafts[char.id] ?? char.vocalProfileEn ?? ''}
                          onChange={(e) =>
                            setVocalDrafts((prev) => ({ ...prev, [char.id]: e.target.value }))
                          }
                          onBlur={(e) => handleVocalProfileSave(char.id, e.target.value)}
                          placeholder="Timbre vocal EN (ex: trembling 22yo soprano)"
                          className="w-full rounded-lg border border-studio-border/70 bg-studio-panel px-2 py-1 text-[11px] text-zinc-300"
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={previewingCharId === char.id}
                            onClick={() => handlePreviewVoice(char.id)}
                            className="inline-flex items-center gap-1 rounded border border-violet-500/40 bg-violet-950/30 px-2 py-1 text-[10px] font-semibold text-violet-200 hover:bg-violet-900/40 disabled:opacity-50"
                          >
                            {previewingCharId === char.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Volume2 className="h-3 w-3" />
                            )}
                            Écouter
                          </button>
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-studio-border bg-studio-panel px-2 py-1 text-[10px] font-semibold text-zinc-300 hover:border-fuchsia-500">
                            {uploadingVoiceCharId === char.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Upload className="h-3 w-3" />
                            )}
                            Importer .mp3/.wav
                            <input
                              type="file"
                              accept=".mp3,.wav,audio/*"
                              className="hidden"
                              onChange={(e) => handleUploadVoiceSample(char.id, e.target.files?.[0])}
                            />
                          </label>
                        </div>
                        {char.voiceSampleKey && (
                          <audio controls src={mediaUrl(char.voiceSampleKey)} className="h-7 w-full" />
                        )}
                      </div>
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
                Cliquez sur « Générer les portraits ({activeStyle.name}) » pour créer les personnages dans cet univers visuel.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
