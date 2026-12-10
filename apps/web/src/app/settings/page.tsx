'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Music,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import type { PipelineRoutingConfig, SubtitleStyle } from '@virale/shared';
import {
  apiFetch,
  MaskedCredentialDto,
  MusicAssetDto,
  SettingsDto,
} from '@/lib/api';

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsDto | null>(null);
  const [credentials, setCredentials] = useState<MaskedCredentialDto[]>([]);
  const [musicAssets, setMusicAssets] = useState<MusicAssetDto[]>([]);

  const [keyInputs, setKeyInputs] = useState<Record<string, string>>({});
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string; availableModels?: string[] }>
  >({});
  const [testingProvider, setTestingProvider] = useState<string | null>(null);

  const [routing, setRouting] = useState<PipelineRoutingConfig | null>(null);
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle | null>(null);
  const [prompts, setPrompts] = useState({
    researchSystemPrompt: '',
    scriptSystemPrompt: '',
    characterSystemPrompt: '',
    thumbnailSystemPrompt: '',
  });
  const [retentionDays, setRetentionDays] = useState(14);

  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function loadAll() {
    const [s, creds, music] = await Promise.all([
      apiFetch<SettingsDto>('/settings'),
      apiFetch<MaskedCredentialDto[]>('/credentials'),
      apiFetch<MusicAssetDto[]>('/music'),
    ]);
    setSettings(s);
    setRouting(s.defaultRoutingConfig);
    setSubtitleStyle(s.defaultSubtitleStyle);
    setPrompts({
      researchSystemPrompt: s.researchSystemPrompt,
      scriptSystemPrompt: s.scriptSystemPrompt,
      characterSystemPrompt: s.characterSystemPrompt,
      thumbnailSystemPrompt: s.thumbnailSystemPrompt,
    });
    setRetentionDays(s.retentionDays);
    setCredentials(creds);
    setMusicAssets(music);
  }

  useEffect(() => {
    loadAll().catch((e) => setBanner({ type: 'err', text: String(e) }));
  }, []);

  async function handleSaveKey(providerId: string) {
    const raw = keyInputs[providerId]?.trim();
    if (!raw) return;
    try {
      await apiFetch(`/credentials/${providerId}`, {
        method: 'PUT',
        body: JSON.stringify({ apiKey: raw }),
      });
      setKeyInputs((prev) => ({ ...prev, [providerId]: '' }));
      setBanner({ type: 'ok', text: `Clé API "${providerId}" chiffrée (AES-256-GCM) et enregistrée.` });
      await loadAll();
    } catch (e) {
      setBanner({ type: 'err', text: e instanceof Error ? e.message : String(e) });
    }
  }

  async function handleDeleteKey(providerId: string) {
    await apiFetch(`/credentials/${providerId}`, { method: 'DELETE' });
    setBanner({ type: 'ok', text: `Clé API "${providerId}" supprimée.` });
    await loadAll();
  }

  async function handleTestKey(providerId: string) {
    setTestingProvider(providerId);
    try {
      const res = await apiFetch<{ ok: boolean; message: string; availableModels?: string[] }>(
        `/credentials/${providerId}/test`,
        {
          method: 'POST',
          body: JSON.stringify(keyInputs[providerId]?.trim() ? { apiKey: keyInputs[providerId].trim() } : {}),
        },
      );
      setTestResults((prev) => ({ ...prev, [providerId]: res }));
    } catch (e) {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: { ok: false, message: e instanceof Error ? e.message : String(e) },
      }));
    } finally {
      setTestingProvider(null);
    }
  }

  async function handleSaveSettings() {
    if (!routing || !subtitleStyle) return;
    setSaving(true);
    setBanner(null);
    try {
      await apiFetch('/settings', {
        method: 'PUT',
        body: JSON.stringify({
          defaultRoutingConfig: routing,
          defaultSubtitleStyle: subtitleStyle,
          ...prompts,
          retentionDays,
        }),
      });
      setBanner({ type: 'ok', text: 'Paramètres de routage, sous-titres et prompts enregistrés !' });
    } catch (e) {
      setBanner({ type: 'err', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadMusic(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    form.append('name', file.name.replace(/\.[^.]+$/, ''));
    try {
      await apiFetch('/music', { method: 'POST', body: form });
      setBanner({ type: 'ok', text: `Piste musicale "${file.name}" ajoutée.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : String(err) });
    }
  }

  if (!settings || !routing || !subtitleStyle) {
    return <div className="py-12 text-center text-sm text-zinc-400">Chargement des paramètres...</div>;
  }

  const keyProviders = settings.providerCatalog.filter((p) => p.requiresApiKey);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Réglages</h1>
          <p className="text-sm text-zinc-400">
            Ajoutez vos clés de connexion, choisissez les voix par défaut et votre musique de fond.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleSaveSettings}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50 sm:w-auto"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Enregistrer les réglages
        </button>
      </div>

      {banner && (
        <div
          className={`rounded-xl border p-3.5 text-sm ${
            banner.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
              : 'border-red-500/40 bg-red-950/40 text-red-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* 1. API KEYS */}
      <section className="space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-violet-400" />
          <h2 className="text-lg font-bold text-white">1. Vos clés de connexion aux moteurs vidéo &amp; voix</h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {keyProviders.map((prov) => {
            const stored = credentials.find((c) => c.providerName === prov.id);
            const testRes = testResults[prov.id];
            return (
              <div
                key={prov.id}
                className="flex flex-col gap-3 rounded-xl border border-studio-border bg-studio-card p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-white">{prov.displayName}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          prov.implementedV1
                            ? 'bg-violet-600/30 text-violet-200'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {prov.implementedV1 ? 'Actif V1' : 'Extensible V2'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">{prov.description}</p>
                  </div>
                  {stored && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-1 font-mono text-[11px] text-emerald-300">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {stored.maskedKey}
                    </span>
                  )}
                </div>

                <div className="flex min-w-0 gap-2">
                  <input
                    type="password"
                    value={keyInputs[prov.id] || ''}
                    onChange={(e) => setKeyInputs((p) => ({ ...p, [prov.id]: e.target.value }))}
                    placeholder={stored ? 'Saisir une nouvelle clé pour remplacer...' : `Coller votre clé API ${prov.displayName}...`}
                    className="min-w-0 flex-1 rounded-lg border border-studio-border bg-studio-bg px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveKey(prov.id)}
                    className="shrink-0 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    Enregistrer
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={testingProvider === prov.id || (!stored && !keyInputs[prov.id])}
                    onClick={() => handleTestKey(prov.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-studio-border bg-studio-bg px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-violet-500 disabled:opacity-40"
                  >
                    {testingProvider === prov.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Tester la connexion
                  </button>

                  {stored && (
                    <button
                      type="button"
                      onClick={() => handleDeleteKey(prov.id)}
                      className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer
                    </button>
                  )}
                </div>

                {testRes && (
                  <div
                    className={`flex items-start gap-2 rounded-lg p-2.5 text-xs ${
                      testRes.ok ? 'bg-emerald-950/40 text-emerald-200' : 'bg-red-950/40 text-red-200'
                    }`}
                  >
                    {testRes.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                    )}
                    <div>
                      <div>{testRes.message}</div>
                      {testRes.availableModels && testRes.availableModels.length > 0 && (
                        <div className="mt-1 font-mono text-[10px] text-emerald-300/80">
                          Modèles détectés : {testRes.availableModels.slice(0, 8).join(', ')}
                          {testRes.availableModels.length > 8 ? '...' : ''}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. RÉGLAGES AVANCÉS (MOTEURS IA & CONSIGNES SYSTÈME) — repliés par défaut */}
      <details className="rounded-2xl border border-studio-border bg-studio-panel p-5">
        <summary className="flex cursor-pointer items-center justify-between gap-2 text-base font-bold text-white hover:text-violet-200">
          <span className="inline-flex items-center gap-2">
            <Sliders className="h-5 w-5 text-violet-400" />
            2. Réglages avancés (choix des moteurs IA &amp; consignes — facultatif)
          </span>
          <span className="text-xs font-normal text-zinc-400">cliquer pour ouvrir</span>
        </summary>

        <div className="mt-5 space-y-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-bold text-zinc-200">Choix des moteurs par étape</div>

              <button
                type="button"
                onClick={() => {
                  setRouting({
                    ...routing,
                    research: { ...routing.research, provider: 'xai', model: 'grok-4.20-0309-non-reasoning' },
                    script: { ...routing.script, provider: 'xai', model: 'grok-4.20-0309-non-reasoning' },
                    image: { ...routing.image, provider: 'xai', model: 'grok-imagine-image-2.0' },
                    video: { ...routing.video, provider: 'xai', model: 'grok-imagine-video-1.5' },
                  });
                  setBanner({
                    type: 'ok',
                    text: 'Configuration rapide appliquée. Cliquez sur « Enregistrer les réglages » en haut.',
                  });
                }}
                className="rounded-lg border border-violet-500/40 bg-violet-600/20 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-600/30"
              >
                Remettre les moteurs rapides recommandés
              </button>
            </div>

        <datalist id="xai-text-models">
          {(testResults.xai?.availableModels?.filter((m) => !m.includes('imagine')) ||
            settings.providerCatalog.find((p) => p.id === 'xai')?.defaultModels.script ||
            []
          ).map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <datalist id="xai-image-models">
          {(testResults.xai?.availableModels?.filter((m) => m.includes('image')) ||
            settings.providerCatalog.find((p) => p.id === 'xai')?.defaultModels.image ||
            []
          ).map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <datalist id="xai-video-models">
          {(testResults.xai?.availableModels?.filter((m) => m.includes('video')) ||
            settings.providerCatalog.find((p) => p.id === 'xai')?.defaultModels.video ||
            []
          ).map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* Research */}
          <div className="space-y-2 rounded-xl border border-studio-border bg-studio-card p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-violet-300">1. Recherche Virale</div>
            <select
              value={routing.research.provider}
              onChange={(e) => setRouting({ ...routing, research: { ...routing.research, provider: e.target.value } })}
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-white"
            >
              <option value="xai">xAI (Grok Live Search TikTok/Web/X)</option>
            </select>
            <input
              list="xai-text-models"
              value={routing.research.model || ''}
              onChange={(e) => setRouting({ ...routing, research: { ...routing.research, model: e.target.value } })}
              placeholder="Modèle (ex: grok-4.20-0309-non-reasoning)"
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-zinc-200"
            />
          </div>

          {/* Script */}
          <div className="space-y-2 rounded-xl border border-studio-border bg-studio-card p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-violet-300">2. Scénario, Personnages & Miniatures</div>
            <select
              value={routing.script.provider}
              onChange={(e) => setRouting({ ...routing, script: { ...routing.script, provider: e.target.value } })}
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-white"
            >
              <option value="xai">xAI (Grok LLM)</option>
            </select>
            <input
              list="xai-text-models"
              value={routing.script.model || ''}
              onChange={(e) => setRouting({ ...routing, script: { ...routing.script, model: e.target.value } })}
              placeholder="Modèle rapide (ex: grok-4.20-0309-non-reasoning)"
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-zinc-200"
            />
            <input
              list="xai-text-models"
              value={routing.script.reasoningModel || ''}
              onChange={(e) => setRouting({ ...routing, script: { ...routing.script, reasoningModel: e.target.value } })}
              placeholder="Fiche & scénario (défaut : grok-4.20-0309-reasoning)"
              title="Modèle qui raisonne, utilisé pour la fiche de décision et le scénario. Plus lent et un peu plus cher, mais de meilleures histoires."
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-zinc-200"
            />
          </div>

          {/* Image */}
          <div className="space-y-2 rounded-xl border border-studio-border bg-studio-card p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-violet-300">3. Génération d’Images 9:16</div>
            <select
              value={routing.image.provider}
              onChange={(e) => setRouting({ ...routing, image: { ...routing.image, provider: e.target.value } })}
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-white"
            >
              <option value="xai">xAI (Grok Imagine Image)</option>
            </select>
            <input
              list="xai-image-models"
              value={routing.image.model || ''}
              onChange={(e) => setRouting({ ...routing, image: { ...routing.image, model: e.target.value } })}
              placeholder="Modèle (ex: grok-imagine-image-2.0)"
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-zinc-200"
            />
          </div>

          {/* Video */}
          <div className="space-y-2 rounded-xl border border-studio-border bg-studio-card p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-violet-300">4. Animation Vidéo</div>
            <select
              value={routing.video.provider}
              onChange={(e) => setRouting({ ...routing, video: { ...routing.video, provider: e.target.value } })}
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-white"
            >
              <option value="xai">xAI (Grok Imagine Video)</option>
              <option value="ffmpeg-ken-burns">FFmpeg Ken Burns (Éco 0 $)</option>
            </select>
            <input
              list="xai-video-models"
              value={routing.video.model || ''}
              onChange={(e) => setRouting({ ...routing, video: { ...routing.video, model: e.target.value } })}
              placeholder="Modèle (ex: grok-imagine-video-1.5)"
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-zinc-200"
            />
            <select
              value={routing.video.fallback || ''}
              onChange={(e) =>
                setRouting({ ...routing, video: { ...routing.video, fallback: e.target.value || null } })
              }
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 text-[11px] text-zinc-300"
            >
              <option value="ffmpeg-ken-burns">Fallback auto : FFmpeg Ken Burns</option>
              <option value="">Aucun fallback</option>
            </select>
          </div>

          {/* TTS */}
          <div className="space-y-2 rounded-xl border border-studio-border bg-studio-card p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-violet-300">5. Voix Off (TTS)</div>
            <select
              value={routing.tts.provider || 'edge-tts'}
              onChange={(e) => {
                const nextProv = e.target.value;
                const defaultVoice =
                  nextProv === 'google'
                    ? 'gemini:Kore'
                    : nextProv === 'elevenlabs'
                      ? 'elevenlabs:EXAVITQu4vr4xnSDxMaL'
                      : 'fr-FR-HenriNeural';
                setRouting({
                  ...routing,
                  tts: { ...routing.tts, provider: nextProv, voice: defaultVoice },
                });
              }}
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-white"
            >
              <option value="edge-tts">Microsoft Edge-TTS (Gratuit)</option>
              <option value="google">Google Gemini TTS (Émotionnel · Clé Google requise)</option>
              <option value="elevenlabs">ElevenLabs (Ultra-réaliste · Clé ElevenLabs requise)</option>
            </select>
            <select
              value={routing.tts.voice}
              onChange={(e) => setRouting({ ...routing, tts: { ...routing.tts, voice: e.target.value } })}
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-white"
            >
              <optgroup label="Edge-TTS (Gratuit)">
                {settings.frenchVoices
                  .filter((v) => !v.provider || v.provider === 'edge-tts')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Google Gemini TTS (Émotionnel)">
                {settings.frenchVoices
                  .filter((v) => v.provider === 'google')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="ElevenLabs">
                {settings.frenchVoices
                  .filter((v) => v.provider === 'elevenlabs')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
              </optgroup>
            </select>
            <input
              value={routing.tts.rate}
              onChange={(e) => setRouting({ ...routing, tts: { ...routing.tts, rate: e.target.value } })}
              placeholder="Vitesse (ex: +5%, +0%, +10%)"
              className="w-full rounded-lg border border-studio-border bg-studio-bg px-2.5 py-2 text-xs text-zinc-200"
            />
          </div>

          {/* Render & Storage */}
          <div className="space-y-2 rounded-xl border border-studio-border bg-studio-card p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-violet-300">6. Musique &amp; Nettoyage</div>
            <label className="flex items-center justify-between text-xs text-zinc-300">
              <span>Volume de la musique (dB)</span>
              <input
                type="number"
                min={-35}
                max={-5}
                value={routing.render.musicVolumeDb}
                onChange={(e) =>
                  setRouting({
                    ...routing,
                    render: { ...routing.render, musicVolumeDb: Number(e.target.value) },
                  })
                }
                className="w-20 rounded border border-studio-border bg-studio-bg px-2 py-1 text-right text-xs text-white"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-zinc-300">
              <span>Conserver les brouillons (jours)</span>
              <input
                type="number"
                min={1}
                max={365}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
                className="w-20 rounded border border-studio-border bg-studio-bg px-2 py-1 text-right text-xs text-white"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={routing.render.useCharacterReference}
                onChange={(e) =>
                  setRouting({
                    ...routing,
                    render: { ...routing.render, useCharacterReference: e.target.checked },
                  })
                }
              />
              Garder les mêmes personnages d’une scène à l’autre
            </label>
          </div>
        </div>
          </div>

          {/* 3. SYSTEM PROMPTS EDITOR */}
          <div className="space-y-4 border-t border-studio-border pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Consignes d’écriture IA (Prompts système)</h3>
              <button
                type="button"
                onClick={() => setPrompts(settings.defaultPrompts)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-studio-border bg-studio-card px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Remettre les consignes par défaut
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {(
                [
                  ['researchSystemPrompt', 'Consigne — Recherche d’idées'],
                  ['scriptSystemPrompt', 'Consigne — Histoire en voix off'],
                  ['characterSystemPrompt', 'Consigne — Création de personnages'],
                  ['thumbnailSystemPrompt', 'Consigne — Miniatures / Couvertures'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="block">
                  <span className="mb-1 block text-xs font-semibold text-zinc-300">{label}</span>
                  <textarea
                    rows={6}
                    value={prompts[key]}
                    onChange={(e) => setPrompts((p) => ({ ...p, [key]: e.target.value }))}
                    className="w-full rounded-xl border border-studio-border bg-studio-bg p-3 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </details>

      {/* 3. ROYALTY-FREE MUSIC LIBRARY */}
      <section className="space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Music className="h-5 w-5 text-violet-400" />
            <h2 className="text-lg font-bold text-white">3. Vos musiques de fond personnalisées</h2>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500">
            <Upload className="h-4 w-4" />
            Importer un MP3/WAV
            <input type="file" accept="audio/*" onChange={handleUploadMusic} className="hidden" />
          </label>
        </div>

        {musicAssets.length > 0 ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {musicAssets.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-xl border border-studio-border bg-studio-card px-3.5 py-2.5 text-xs"
              >
                <span className="truncate font-medium text-zinc-200">{m.name}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/music/${m.id}`, { method: 'DELETE' });
                    await loadAll();
                  }}
                  className="text-zinc-500 hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-zinc-400">
            Aucune piste personnalisée importée. Le moteur FFmpeg génère automatiquement une nappe ambiante douce libre de droits par défaut.
          </p>
        )}
      </section>
    </div>
  );
}
