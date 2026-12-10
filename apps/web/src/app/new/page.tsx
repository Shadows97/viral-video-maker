'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Clapperboard,
  ExternalLink,
  FileText,
  Flame,
  Globe2,
  Loader2,
  MessagesSquare,
  Mic,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  CHARACTER_STYLE_PRESETS,
  CharacterStyleId,
  DIALOGUE_SCENES_FORMAT,
  estimateCostUsd,
  isDialogueFormat,
  NICHE_PRESETS,
  NicheId,
  ProjectAudioMode,
  ProjectFormat,
  ResearchResult,
  ResearchSourceMode,
  VideoResolution,
  VIRAL_FORMULA_PRESETS,
  ViralFormula,
} from '@virale/shared';
import { apiFetch, PresetDto, ResearchSearchResponseDto } from '@/lib/api';

const SOURCE_MODE_OPTIONS: Array<{ id: ResearchSourceMode; label: string; hint: string }> = [
  { id: 'tiktok', label: 'Vidéos courtes (TikTok / Reels)', hint: 'Les formats qui fonctionnent cette semaine' },
  { id: 'all', label: 'Tout Internet (TikTok + Web + X)', hint: 'Recherche élargie multi-sources' },
  { id: 'x_only', label: 'Réseaux X (Twitter)', hint: 'Histoires et fils viraux' },
  { id: 'web_only', label: 'Articles & Actualités', hint: 'Faits insolites et récits' },
];

const LANG_OPTIONS = [
  { code: 'es', label: 'Espagnol (ES)' },
  { code: 'en', label: 'Anglais (EN)' },
  { code: 'pt', label: 'Portugais (PT)' },
  { code: 'fr', label: 'Français (FR)' },
  { code: 'de', label: 'Allemand (DE)' },
];

const FORMAT_OPTIONS: Array<{ id: ProjectFormat; label: string; hint: string; Icon: typeof Mic }> = [
  {
    id: 'DIALOGUE_SCENES',
    label: 'Scènes dialoguées',
    hint: 'Les personnages se parlent. 5 scènes de 15 s. Recommandé.',
    Icon: MessagesSquare,
  },
  { id: 'ANIMATED_SHORT', label: 'Mini-film à plans courts', hint: '12 à 16 scènes très courtes.', Icon: Clapperboard },
  { id: 'FACELESS_NARRATION', label: 'Histoire racontée', hint: 'Une voix off sur des images animées.', Icon: Mic },
];

export default function NewProjectPage() {
  const router = useRouter();
  const [tab, setTab] = useState<'research' | 'manual'>('manual');
  const [presets, setPresets] = useState<PresetDto[]>([]);
  const [presetId, setPresetId] = useState<string>('');
  const [projectFormat, setProjectFormat] = useState<ProjectFormat>('DIALOGUE_SCENES');
  const [videoBudgetUsd, setVideoBudgetUsd] = useState<number>(DIALOGUE_SCENES_FORMAT.defaultBudgetUsd);
  const [sceneEndingText, setSceneEndingText] = useState<string>(DIALOGUE_SCENES_FORMAT.defaultEndingCta);
  const [audioMode, setAudioMode] = useState<ProjectAudioMode>('NATIVE_VIDEO');
  const [nicheId, setNicheId] = useState<NicheId>('FRUITS_DRAMA');
  const [viralFormula, setViralFormula] = useState<ViralFormula>('CLASSIC_DRAMA');
  const [characterStyleId, setCharacterStyleId] = useState<CharacterStyleId>('FRUITS_PIXAR_CUTE');
  const [userTwist, setUserTwist] = useState('');
  const [keptMechanic, setKeptMechanic] = useState('');
  const [isPartOneCliffhanger, setIsPartOneCliffhanger] = useState(false);
  const [videoResolution, setVideoResolution] = useState<VideoResolution>('720p');
  const [endingCtaText, setEndingCtaText] = useState('Tu lui pardonnerais, toi ?');
  const [visualStyleHint, setVisualStyleHint] = useState(
    'Animation 3D style Pixar/Disney chaleureuse, expressions faciales exagérées, textures riches, éclairage cinématique doré 9:16',
  );

  function handleSelectFormat(fmt: ProjectFormat) {
    setProjectFormat(fmt);
    if (isDialogueFormat(fmt)) {
      setAudioMode('NATIVE_VIDEO');
      setCharacterStyleId('FRUITS_PIXAR_CUTE');
      setVisualStyleHint(
        'Animation 3D style Pixar/Disney chaleureuse, expressions faciales exagérées, textures riches, éclairage cinématique doré 9:16',
      );
    } else {
      setAudioMode('SINGLE_TTS');
      setCharacterStyleId('CINEMATIC_REALISM');
      setVisualStyleHint('Cinématographique sombre réaliste, contraste fort, éclairage dramatique 9:16');
    }
  }

  const isScenes = projectFormat === 'DIALOGUE_SCENES';
  const scenesCostUsd =
    DIALOGUE_SCENES_FORMAT.sceneCount *
    estimateCostUsd({
      model: 'grok-imagine-video-1.5',
      videoSeconds: DIALOGUE_SCENES_FORMAT.clipSeconds,
      resolution: videoResolution,
      inputImagesCount: 2,
    });

  const niche = NICHE_PRESETS.find((n) => n.id === nicheId);
  const formula = VIRAL_FORMULA_PRESETS.find((f) => f.id === viralFormula);
  const summary = [
    FORMAT_OPTIONS.find((f) => f.id === projectFormat)?.label,
    niche?.labelFr,
    CHARACTER_STYLE_PRESETS.find((s) => s.id === characterStyleId)?.name,
    isScenes ? `environ ${scenesCostUsd.toFixed(2)} $ de clips` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  // Research state
  const [topic, setTopic] = useState('histoire de fruits drame famille');
  const [languages, setLanguages] = useState<string[]>(['es', 'en', 'fr']);
  const [timeframe, setTimeframe] = useState<'24h' | '7d' | '30d'>('7d');
  const [sourceMode, setSourceMode] = useState<ResearchSourceMode>('tiktok');
  const [searching, setSearching] = useState(false);
  const [searchMeta, setSearchMeta] = useState<string | null>(null);
  const [results, setResults] = useState<ResearchResult[]>([]);

  // Manual state
  const [manualTitle, setManualTitle] = useState('');
  const [manualSource, setManualSource] = useState('');

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<PresetDto[]>('/presets')
      .then((list) => {
        setPresets(list);
        const def = list.find((p) => p.isDefault) || list[0];
        if (def) setPresetId(def.id);
      })
      .catch(() => undefined);
  }, []);

  function toggleLang(code: string) {
    setLanguages((prev) =>
      prev.includes(code) ? (prev.length > 1 ? prev.filter((l) => l !== code) : prev) : [...prev, code],
    );
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearching(true);
    setError(null);
    setSearchMeta(null);
    try {
      const res = await apiFetch<ResearchSearchResponseDto>('/research/search', {
        method: 'POST',
        body: JSON.stringify({ topic, languages, timeframe, sourceMode, count: 7 }),
      });
      setResults(res.results);
      setSearchMeta(
        `${res.results.length} idées trouvées via ${res.provider}/${res.model} en ${(res.durationMs / 1000).toFixed(1)} s (~$${res.estimatedCostUsd.toFixed(4)})`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSearching(false);
    }
  }

  async function createAndOpenProject(payload: {
    title: string;
    niche?: string;
    sourceContent: string;
    sourceUrl?: string;
    keptMechanicOverride?: string;
  }) {
    setCreating(true);
    setError(null);
    try {
      const bgmMood =
        viralFormula === 'ENCHANTED_ROYAL_TEST'
          ? 'FAIRY_WONDER'
          : viralFormula === 'FOREHEAD_COUNTER' || viralFormula === 'ADVENTURE_SURVIVAL'
            ? 'SUSPENSE_PAD'
            : 'DRAMATIC_PIANO';
      const created = await apiFetch<{ id: string }>('/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: payload.title,
          niche: payload.niche,
          sourceContent: payload.sourceContent,
          sourceUrl: payload.sourceUrl,
          visualStyleHint,
          projectFormat,
          audioMode,
          viralFormula,
          nicheId,
          userTwist: userTwist.trim() || undefined,
          keptMechanic: payload.keptMechanicOverride?.trim() || keptMechanic.trim() || undefined,
          isPartOneCliffhanger,
          videoResolution,
          bgmMood,
          characterStyleId,
          videoBudgetUsd: isScenes ? videoBudgetUsd : undefined,
          endingCtaText: isScenes
            ? sceneEndingText
            : projectFormat === 'ANIMATED_SHORT'
              ? endingCtaText
              : undefined,
          presetId: presetId || undefined,
        }),
      });
      router.push(`/projects/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Étape 1 — Votre histoire
        </h1>
        <p className="text-sm text-zinc-400">
          Écrivez votre histoire ou cherchez une idée. Le reste est déjà réglé.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Réglages pré-remplis, repliés par défaut */}
      <details className="group rounded-2xl border border-studio-border bg-studio-panel">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5">
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-zinc-300">Réglages de la vidéo (déjà prêts)</span>
            <span className="block text-xs text-zinc-400">{summary}</span>
          </span>
          <span className="shrink-0 rounded-lg border border-studio-border px-3 py-1.5 text-xs font-semibold text-violet-300">
            <span className="group-open:hidden">Modifier</span>
            <span className="hidden group-open:inline">Fermer</span>
          </span>
        </summary>

        <div className="space-y-5 border-t border-studio-border p-5">
          <div className="grid gap-2 md:grid-cols-3">
            {FORMAT_OPTIONS.map(({ id, label, hint, Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={projectFormat === id}
                onClick={() => handleSelectFormat(id)}
                className={`rounded-xl border p-3 text-left transition ${
                  projectFormat === id
                    ? 'border-violet-500 bg-violet-600/20 text-white'
                    : 'border-studio-border bg-studio-bg text-zinc-400 hover:border-zinc-600'
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-bold">
                  <Icon className="h-4 w-4 text-violet-400" />
                  {label}
                </span>
                <span className="mt-1 block text-[11px] text-zinc-400">{hint}</span>
              </button>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Univers des personnages</span>
              <select
                value={nicheId}
                onChange={(e) => {
                  const next = NICHE_PRESETS.find((n) => n.id === e.target.value);
                  if (!next) return;
                  setNicheId(next.id);
                  setCharacterStyleId(next.defaultStyleId);
                }}
                className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              >
                {NICHE_PRESETS.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.labelFr}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-[11px] text-zinc-400">{niche?.shortDescFr}</span>
            </label>

            {isDialogueFormat(projectFormat) && (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Type d’histoire</span>
                  <select
                    value={viralFormula}
                    onChange={(e) => {
                      const next = VIRAL_FORMULA_PRESETS.find((f) => f.id === e.target.value);
                      if (!next) return;
                      setViralFormula(next.id);
                      setCharacterStyleId(next.recommendedStyleId);
                    }}
                    className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                  >
                    {VIRAL_FORMULA_PRESETS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-[11px] text-zinc-400">{formula?.description}</span>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Style des images</span>
                  <select
                    value={characterStyleId}
                    onChange={(e) => setCharacterStyleId(e.target.value as CharacterStyleId)}
                    className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                  >
                    {CHARACTER_STYLE_PRESETS.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </label>

                {isScenes ? (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Dépense maximale pour les clips</span>
                    <select
                      value={videoBudgetUsd}
                      onChange={(e) => setVideoBudgetUsd(Number(e.target.value))}
                      className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                    >
                      {[8, 12, 15, 22, 30].map((v) => (
                        <option key={v} value={v}>
                          {v} $
                        </option>
                      ))}
                    </select>
                    <span className="mt-1 block text-[11px] text-zinc-400">
                      5 clips ≈ {scenesCostUsd.toFixed(2)} $, plus environ {(scenesCostUsd / 5).toFixed(2)} $ par clip refait.
                    </span>
                  </label>
                ) : (
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Voix des personnages</span>
                    <select
                      value={audioMode}
                      onChange={(e) => setAudioMode(e.target.value as ProjectAudioMode)}
                      className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                    >
                      <option value="NATIVE_VIDEO">Voix directe du clip (recommandé)</option>
                      <option value="HYBRID_LIPSYNC_TTS">Voix fixes synchronisées (Gemini)</option>
                      <option value="NATIVE_LIPSYNC_STS">Voix de studio (ElevenLabs)</option>
                      <option value="MULTI_VOICE_TTS">Une voix off par personnage</option>
                      <option value="SINGLE_TTS">Une seule voix off</option>
                    </select>
                  </label>
                )}

                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Qualité des clips</span>
                  <select
                    value={videoResolution}
                    onChange={(e) => setVideoResolution(e.target.value as VideoResolution)}
                    className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                  >
                    <option value="720p">720p (conseillé)</option>
                    <option value="480p">480p (moins cher)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    {isScenes ? 'Texte affiché à la fin' : 'Question finale (10 mots max)'}
                  </span>
                  <input
                    value={isScenes ? sceneEndingText : endingCtaText}
                    onChange={(e) =>
                      isScenes ? setSceneEndingText(e.target.value) : setEndingCtaText(e.target.value)
                    }
                    className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                  />
                </label>
              </>
            )}

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Un détail à vous (facultatif)</span>
              <input
                value={userTwist}
                onChange={(e) => setUserTwist(e.target.value)}
                placeholder="Ex : une valise rose devant la porte à minuit"
                className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              />
            </label>
          </div>

          {isDialogueFormat(projectFormat) && (
            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-zinc-200">
              <input
                type="checkbox"
                checked={isPartOneCliffhanger}
                onChange={(e) => setIsPartOneCliffhanger(e.target.checked)}
              />
              Histoire en 2 parties (la partie 1 s’arrête juste avant le retournement)
            </label>
          )}

          <details>
            <summary className="cursor-pointer text-xs font-semibold text-zinc-400 hover:text-zinc-200">
              Réglages experts
            </summary>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Moteurs IA</span>
                <select value={presetId} onChange={(e) => setPresetId(e.target.value)} className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none">
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Précision de style visuel</span>
                <input value={visualStyleHint} onChange={(e) => setVisualStyleHint(e.target.value)} className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none" />
              </label>
              <label className="block md:col-span-2">
                <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Mécanique reprise d’une vidéo qui marche</span>
                <input
                  value={keptMechanic}
                  onChange={(e) => setKeptMechanic(e.target.value)}
                  placeholder="Ex : retournement par un ticket caché"
                  className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </label>
            </div>
          </details>
        </div>
      </details>

      {/* Mode Switcher */}
      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
        <button
          type="button"
          onClick={() => setTab('manual')}
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition sm:justify-start ${
            tab === 'manual'
              ? 'bg-violet-600 text-white'
              : 'border border-studio-border bg-studio-panel text-zinc-400 hover:text-white'
          }`}
        >
          <FileText className="h-4 w-4 shrink-0" />
          J’ai mon histoire
        </button>
        <button
          type="button"
          onClick={() => setTab('research')}
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition sm:justify-start ${
            tab === 'research'
              ? 'bg-violet-600 text-white'
              : 'border border-studio-border bg-studio-panel text-zinc-400 hover:text-white'
          }`}
        >
          <Globe2 className="h-4 w-4 shrink-0" />
          Trouver une idée
        </button>
      </div>

      {tab === 'research' ? (
        <div className="space-y-5">
          <form
            onSubmit={handleSearch}
            className="space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="block flex-1">
                <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Quel genre d’histoire cherchez-vous ?</span>
                <input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  required
                  placeholder="Ex : drame de famille, chat sauvé..."
                  className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </label>
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                {searching ? 'Recherche en cours...' : 'Trouver des idées'}
              </button>
            </div>

            <details>
              <summary className="cursor-pointer text-xs font-semibold text-zinc-400 hover:text-zinc-200">
                Affiner la recherche (sources, période, langues)
              </summary>
              <div className="mt-3 space-y-4">
            <div>
              <span className="mb-2 block text-xs font-semibold text-zinc-300">
                Où chercher l’inspiration ?
              </span>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {SOURCE_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSourceMode(opt.id)}
                    className={`rounded-xl border px-3 py-2 text-left transition ${
                      sourceMode === opt.id
                        ? 'border-violet-500 bg-violet-600/20 text-white'
                        : 'border-studio-border bg-studio-bg text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {opt.id === 'tiktok' && <Flame className="h-3.5 w-3.5 text-fuchsia-400" />}
                      <span>{opt.label}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-400">{opt.hint}</div>
                  </button>
                ))}
              </div>
            </div>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Période</span>
                <select
                  value={timeframe}
                  onChange={(e) => setTimeframe(e.target.value as '24h' | '7d' | '30d')}
                  className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value="24h">Dernières 24h</option>
                  <option value="7d">Cette semaine</option>
                  <option value="30d">Ce mois-ci</option>
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-zinc-400">Langues à explorer :</span>
                {LANG_OPTIONS.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => toggleLang(l.code)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      languages.includes(l.code)
                        ? 'bg-violet-600/30 text-violet-200 ring-1 ring-violet-500'
                        : 'border border-studio-border bg-studio-bg text-zinc-400 hover:text-white'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              </div>
            </details>
          </form>

          {searchMeta && (
            <div className="text-xs font-medium text-emerald-300">{searchMeta}</div>
          )}

          {results.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              {results.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-studio-border bg-studio-panel p-5 hover:border-violet-500/60"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-fuchsia-600/25 px-2 py-0.5 text-[10px] font-bold text-fuchsia-300">
                            {item.platform || 'TikTok'}
                          </span>
                          <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                            {item.original_language.toUpperCase()}
                          </span>
                          {item.viral_signal && (
                            <span className="text-[11px] text-amber-300">{item.viral_signal}</span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-white">{item.title}</h3>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                        {item.retention_score}/10
                      </span>
                    </div>
                    <p className="rounded-lg bg-violet-950/40 px-3 py-2 text-xs italic text-violet-200">
                      Hook proposé : « {item.hook_idea_fr} »
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-300">{item.summary_fr}</p>
                    {item.hashtags && item.hashtags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.hashtags.slice(0, 6).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-md bg-studio-bg px-2 py-0.5 text-[11px] font-medium text-violet-300"
                          >
                            {tag.startsWith('#') ? tag : `#${tag}`}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                      <span>
                        <strong>Ce qu’il faut garder :</strong> {item.viral_angle_fr}
                      </span>
                      {item.source_url && item.source_url.startsWith('http') && (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-violet-300 hover:underline"
                        >
                          Voir l’original
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={creating}
                    onClick={() =>
                      createAndOpenProject({
                        title: item.title,
                        niche: topic,
                        sourceUrl: item.source_url,
                        keptMechanicOverride: item.viral_angle_fr,
                        sourceContent: `Accroche proposée: ${item.hook_idea_fr}\n\nMécanique à garder: ${item.viral_angle_fr}\n\nRésumé détaillé:\n${item.summary_fr}`,
                      })
                    }
                    className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" />
                    Choisir cette idée et continuer
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createAndOpenProject({
              title: manualTitle,
              sourceContent: manualSource,
            });
          }}
          className="space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-5"
        >
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Titre de votre vidéo (2 à 5 mots)</span>
            <input
              required
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="Ex: Elle ferme la porte"
              className="w-full rounded-xl border border-studio-border bg-studio-bg px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Racontez votre idée (ou collez un texte en français, espagnol ou anglais)
            </span>
            <textarea
              required
              rows={8}
              value={manualSource}
              onChange={(e) => setManualSource(e.target.value)}
              placeholder="Décrivez qui veut quoi, ce qui l’en empêche, et comment ça se termine..."
              className="w-full rounded-xl border border-studio-border bg-studio-bg p-3.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </label>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 sm:w-auto"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              Créer la vidéo et passer à l’histoire
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
