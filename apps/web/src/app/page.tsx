'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Clapperboard,
  Clock,
  DollarSign,
  Download,
  ExternalLink,
  PlusCircle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { STAGE_LABELS } from '@virale/shared';
import { apiFetch, mediaUrl, ProjectSummaryDto } from '@/lib/api';

export default function DashboardPage() {
  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const data = await apiFetch<ProjectSummaryDto[]>('/projects');
      setProjects(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleDelete(id: string, title: string) {
    if (!confirm(`Supprimer définitivement le projet "${title}" et ses médias ?`)) return;
    await apiFetch(`/projects/${id}`, { method: 'DELETE' });
    setProjects((prev) => prev.filter((p) => p.id !== id));
  }

  const completedCount = projects.filter((p) => p.status === 'COMPLETED').length;
  const totalCost = projects.reduce((sum, p) => sum + (p.estimatedCostUsd || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Tableau de bord des projets</h1>
          <p className="text-sm text-zinc-400">
            Pilotez vos productions vidéo 9:16 étape par étape avec validation à chaque phase.
          </p>
        </div>
        <Link
          href="/new"
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 hover:bg-violet-500 sm:w-auto"
        >
          <PlusCircle className="h-4 w-4" />
          Nouveau projet / Veille IA
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-studio-border bg-studio-panel p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Projets créés</span>
            <Clapperboard className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{projects.length}</div>
        </div>
        <div className="rounded-2xl border border-studio-border bg-studio-panel p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Vidéos exportées (MP4)</span>
            <Sparkles className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-400">{completedCount}</div>
        </div>
        <div className="rounded-2xl border border-studio-border bg-studio-panel p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Coût API cumulé estimé</span>
            <DollarSign className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">${totalCost.toFixed(3)}</div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-sm text-red-200">
          {error} — Vérifiez que le conteneur API (`:4000`) est démarré.
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-zinc-400">Chargement des projets...</div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-studio-border bg-studio-panel/40 p-12 text-center">
          <Sparkles className="mx-auto mb-3 h-10 w-10 text-violet-400" />
          <h2 className="text-lg font-bold text-white">Prêt pour votre première vidéo virale ?</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-400">
            Commencez par renseigner votre clé API xAI (Grok) dans Paramètres, puis lancez une veille virale internationale ou importez votre premier sujet.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              href="/settings"
              className="rounded-xl border border-studio-border bg-studio-card px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:border-violet-500"
            >
              1. Configurer ma clé API Grok
            </Link>
            <Link
              href="/new"
              className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              2. Créer un projet
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
            const stageMeta = STAGE_LABELS[p.currentStage] || { number: 1, shortTitle: p.currentStage };
            return (
              <div
                key={p.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-studio-border bg-studio-panel transition hover:border-violet-500/50"
              >
                <div className="relative h-48 w-full bg-zinc-950">
                  {p.coverImageKey ? (
                    <img
                      src={mediaUrl(p.coverImageKey)}
                      alt={p.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-gradient-to-br from-violet-950/50 to-zinc-950 text-xs text-zinc-500">
                      Aperçu disponible dès l’étape 4
                    </div>
                  )}
                  <span className="absolute left-3 top-3 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-violet-300 backdrop-blur">
                    Étape {stageMeta.number}/6 · {stageMeta.shortTitle}
                  </span>
                  <span
                    className={`absolute right-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                      p.status === 'COMPLETED'
                        ? 'bg-emerald-500 text-zinc-950'
                        : p.status === 'FAILED'
                          ? 'bg-red-500 text-white'
                          : 'bg-zinc-900/90 text-zinc-200'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div>
                    <h3 className="line-clamp-1 text-base font-bold text-white">{p.title}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                      <span>{p.scenesCount} scènes</span>
                      <span>·</span>
                      <span>{p.wordCount} mots</span>
                      {p.finalDurationMs && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <Clock className="h-3 w-3" />
                            {(p.finalDurationMs / 1000).toFixed(1)} s
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span className="font-mono text-zinc-300">${p.estimatedCostUsd.toFixed(3)}</span>
                    </div>
                  </div>

                  <div className="mt-auto flex items-center gap-2 pt-2">
                    <Link
                      href={`/projects/${p.id}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Ouvrir le Studio
                    </Link>

                    {p.finalVideoKey && (
                      <a
                        href={mediaUrl(p.finalVideoKey, `${p.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.mp4`)}
                        className="inline-flex items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-2 text-emerald-300 hover:bg-emerald-900/40"
                        title="Télécharger le MP4"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDelete(p.id, p.title)}
                      className="inline-flex items-center justify-center rounded-xl border border-studio-border bg-studio-card p-2 text-zinc-400 hover:border-red-500/60 hover:text-red-400"
                      title="Supprimer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
