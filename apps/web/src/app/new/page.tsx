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
  Mic,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  CHARACTER_STYLE_PRESETS,
  CharacterStyleId,
  ProjectAudioMode,
  ProjectFormat,
  ResearchResult,
  ResearchSourceMode,
  VIRAL_FORMULA_PRESETS,
  ViralFormula,
} from '@virale/shared';
import { apiFetch, PresetDto, ResearchSearchResponseDto } from '@/lib/api';

const SOURCE_MODE_OPTIONS: Array<{ id: ResearchSourceMode; label: string; hint: string }> = [
  { id: 'tiktok', label: 'TikTok & Formats Courts (Recommandé)', hint: 'Tendances TikTok, Reels & Shorts' },
  { id: 'all', label: 'Tout (TikTok + Web + X)', hint: 'Veille croisée multi-sources' },
  { id: 'x_only', label: 'X (Twitter) uniquement', hint: 'Threads et vidéos virales sur X' },
  { id: 'web_only', label: 'Web & Actualités', hint: 'Articles, Reddit et faits insolites' },
];

const LANG_OPTIONS = [
  { code: 'en', label: 'Anglais (EN)' },
  { code: 'es', label: 'Espagnol (ES)' },
  { code: 'pt', label: 'Portugais (PT)' },
  { code: 'fr', label: 'Français (FR)' },
  { code: 'de', label: 'Allemand (DE)' },
];

export default function NewProjectPage() {
  const router = useRouter();
  const [tab, setTab] = useState<'research' | 'manual'>('research');
  const [presets, setPresets] = useState<PresetDto[]>([]);
  const [presetId, setPresetId] = useState<string>('');
  const [projectFormat, setProjectFormat] = useState<ProjectFormat>('FACELESS_NARRATION');
  const [audioMode, setAudioMode] = useState<ProjectAudioMode>('SINGLE_TTS');
  const [viralFormula, setViralFormula] = useState<ViralFormula>('CLASSIC_DRAMA');
  const [characterStyleId, setCharacterStyleId] = useState<CharacterStyleId>('FRUITS_PIXAR_CUTE');
  const [endingCtaText, setEndingCtaText] = useState('ABONNE-TOI POUR LA PARTIE 2');
  const [visualStyleHint, setVisualStyleHint] = useState(
    'Cinématographique sombre réaliste, contraste fort, éclairage dramatique 9:16',
  );

  function handleSelectFormat(fmt: ProjectFormat) {
    setProjectFormat(fmt);
    if (fmt === 'ANIMATED_SHORT') {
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

  // Research state
  const [topic, setTopic] = useState('mystères scientifiques et faits historiques insolites');
  const [languages, setLanguages] = useState<string[]>(['en', 'es', 'pt']);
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
  }) {
    setCreating(true);
    setError(null);
    try {
      const bgmMood =
        viralFormula === 'ENCHANTED_ROYAL_TEST'
          ? 'FAIRY_WONDER'
          : viralFormula === 'FOREHEAD_COUNTER'
            ? 'SUSPENSE_PAD'
            : 'DRAMATIC_PIANO';
      const created = await apiFetch<{ id: string }>('/projects', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          visualStyleHint,
          projectFormat,
          audioMode,
          viralFormula,
          bgmMood,
          characterStyleId,
          endingCtaText: projectFormat === 'ANIMATED_SHORT' ? endingCtaText : undefined,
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
          Étape 1 — Veille Virale & Nouveau Projet
        </h1>
        <p className="text-sm text-zinc-400">
          Détectez des sujets viraux internationaux via Grok Live Search (Web + X) ou collez directement un script étranger / une idée brute.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Format de Vidéo Selector (Faceless vs Court-Métrage Dialogué 3D) */}
      <div className="space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-5">
        <div>
          <span className="mb-2 block text-xs font-semibold text-zinc-300">
            Format de production vidéo
          </span>
          <div className="grid gap-3 md:grid-cols-2">
            <button
              type="button"
              onClick={() => handleSelectFormat('FACELESS_NARRATION')}
              className={`rounded-xl border p-3.5 text-left transition ${
                projectFormat === 'FACELESS_NARRATION'
                  ? 'border-violet-500 bg-violet-600/20 text-white'
                  : 'border-studio-border bg-studio-bg text-zinc-400 hover:border-zinc-600'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold">
                <Mic className="h-4 w-4 text-violet-400" />
                Vidéo Faceless (Narration voix off)
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                16–20 scènes rythmées, 1 voix off narrative, idéal histoires vraies, mystères, documentaires.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleSelectFormat('ANIMATED_SHORT')}
              className={`rounded-xl border p-3.5 text-left transition ${
                projectFormat === 'ANIMATED_SHORT'
                  ? 'border-fuchsia-500 bg-fuchsia-600/20 text-white'
                  : 'border-studio-border bg-studio-bg text-zinc-400 hover:border-zinc-600'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold">
                <Clapperboard className="h-4 w-4 text-fuchsia-400" />
                Court-Métrage Dialogué 3D (Style Pixar / Série)
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                Multi-personnages récurrents, dialogues + lip-sync natif ou multi-voix FR, continuité de plan &amp; bandeau fin d’épisode.
              </p>
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Preset de routage IA (modifiable à tout moment)
            </span>
            <select
              value={presetId}
              onChange={(e) => setPresetId(e.target.value)}
              className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.description}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Direction visuelle souhaitée (Style)
            </span>
            <input
              value={visualStyleHint}
              onChange={(e) => setVisualStyleHint(e.target.value)}
              placeholder="Ex: Animation 3D stylisée Pixar chaleureuse, photoréaliste 8K, anime dramatique..."
              className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </label>
        </div>

        {projectFormat === 'ANIMATED_SHORT' && (
          <div className="space-y-4 border-t border-studio-border pt-4">
            <div>
              <span className="mb-2 block text-xs font-semibold text-fuchsia-300">
                Formule Virale (mécanique narrative &amp; rebondissements)
              </span>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {VIRAL_FORMULA_PRESETS.map((vf) => (
                  <button
                    key={vf.id}
                    type="button"
                    onClick={() => {
                      setViralFormula(vf.id);
                      setCharacterStyleId(vf.recommendedStyleId);
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      viralFormula === vf.id
                        ? 'border-fuchsia-500 bg-fuchsia-600/20 text-white'
                        : 'border-studio-border bg-studio-bg text-zinc-400 hover:border-zinc-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs font-bold text-white">
                      <span>{vf.name}</span>
                      <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-[10px] text-fuchsia-300">
                        {vf.badge}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-zinc-400">{vf.description}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-fuchsia-300">
                  Univers visuel (13 styles dont Compteur / Cristaux)
                </span>
                <select
                  value={characterStyleId}
                  onChange={(e) => setCharacterStyleId(e.target.value as CharacterStyleId)}
                  className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-fuchsia-500 focus:outline-none"
                >
                  {CHARACTER_STYLE_PRESETS.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.badge})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-fuchsia-300">
                  Mode Audio &amp; Dialogues
                </span>
                <select
                  value={audioMode}
                  onChange={(e) => setAudioMode(e.target.value as ProjectAudioMode)}
                  className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-fuchsia-500 focus:outline-none"
                >
                  <option value="NATIVE_VIDEO">
                    Audio Natif Lip-Sync + SFX (Grok 1.5)
                  </option>
                  <option value="HYBRID_LIPSYNC_TTS">
                    Hybrid Lip-Sync + Voix Fixes (Gemini / ElevenLabs / Edge)
                  </option>
                  <option value="NATIVE_LIPSYNC_STS">
                    Native Lip-Sync + ElevenLabs STS 1:1 (Timbre verouillé)
                  </option>
                  <option value="MULTI_VOICE_TTS">
                    Multi-Voix FR (Gemini TTS / ElevenLabs / Edge-TTS)
                  </option>
                  <option value="SINGLE_TTS">
                    Voix Off Unique narrative
                  </option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-fuchsia-300">
                  CTA fin d’épisode (centré 1,9 s à la fin)
                </span>
                <input
                  value={endingCtaText}
                  onChange={(e) => setEndingCtaText(e.target.value)}
                  placeholder="Ex: ABONNE-TOI POUR LA PARTIE 2"
                  className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-fuchsia-500 focus:outline-none"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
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
          Veille Virale IA (Web + X)
        </button>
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
          Import manuel (script / lien / idée)
        </button>
      </div>

      {tab === 'research' ? (
        <div className="space-y-5">
          <form
            onSubmit={handleSearch}
            className="space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-5"
          >
            <div>
              <span className="mb-2 block text-xs font-semibold text-zinc-300">
                Source prioritaire de la veille virale (Grok Live Search)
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

            <div className="grid gap-4 md:grid-cols-[1fr_180px]">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Niche / Thématique à explorer
                </span>
                <input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  required
                  placeholder="Ex: psychologie noire, découvertes spatiales, faits divers insolites..."
                  className="w-full rounded-xl border border-studio-border bg-studio-bg px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Fenêtre temporelle</span>
                <select
                  value={timeframe}
                  onChange={(e) => setTimeframe(e.target.value as '24h' | '7d' | '30d')}
                  className="w-full rounded-xl border border-studio-border bg-studio-bg px-3 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value="24h">Dernières 24h</option>
                  <option value="7d">7 derniers jours</option>
                  <option value="30d">30 derniers jours</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-zinc-400">Langues sources :</span>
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

              <button
                type="submit"
                disabled={searching}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50 sm:w-auto"
              >
                {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                {searching ? 'Veille Grok en cours...' : 'Rechercher des sujets viraux'}
              </button>
            </div>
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
                        <strong>Angle viral :</strong> {item.viral_angle_fr} · Source : {item.source_name}
                      </span>
                      {item.source_url && item.source_url.startsWith('http') && (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-violet-300 hover:underline"
                        >
                          Source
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
                        sourceContent: `Hook suggéré: ${item.hook_idea_fr}\n\nAngle viral: ${item.viral_angle_fr}\n\nRésumé détaillé:\n${item.summary_fr}`,
                      })
                    }
                    className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" />
                    Valider ce sujet et ouvrir le Studio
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
            <span className="mb-1.5 block text-xs font-semibold text-zinc-300">Titre du projet</span>
            <input
              required
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="Ex: L'homme qui a survécu 438 jours à la dérive dans le Pacifique"
              className="w-full rounded-xl border border-studio-border bg-studio-bg px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-300">
              Script étranger, transcription, article ou idée détaillée
            </span>
            <textarea
              required
              rows={8}
              value={manualSource}
              onChange={(e) => setManualSource(e.target.value)}
              placeholder="Collez ici un script en anglais/espagnol, une transcription TikTok/YouTube, ou les faits détaillés de votre histoire..."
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
              Créer le projet & passer à l’étape 2 (Scénario)
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
