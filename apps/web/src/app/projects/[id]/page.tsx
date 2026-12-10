'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Activity, AlertCircle, ArrowLeft, CheckCircle2, DollarSign } from 'lucide-react';
import type { PipelineStage } from '@virale/shared';
import { API_BASE, apiFetch, MusicAssetDto, ProjectDetailDto } from '@/lib/api';
import { StageStepper } from '@/components/studio/StageStepper';
import { ScriptStageView } from '@/components/studio/ScriptStageView';
import { CharactersStageView } from '@/components/studio/CharactersStageView';
import { ScenesStageView } from '@/components/studio/ScenesStageView';
import { VideosStageView } from '@/components/studio/VideosStageView';
import { ExportStageView } from '@/components/studio/ExportStageView';

export default function ProjectStudioPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const [project, setProject] = useState<ProjectDetailDto | null>(null);
  const [musicAssets, setMusicAssets] = useState<MusicAssetDto[]>([]);
  const [activeStage, setActiveStage] = useState<PipelineStage>('SCRIPT');
  const [liveMessage, setLiveMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProject = useCallback(async () => {
    try {
      const data = await apiFetch<ProjectDetailDto>(`/projects/${projectId}`);
      setProject(data);
      setError(null);
      return data;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadProject().then((p) => {
      if (p) setActiveStage(p.currentStage === 'TOPIC' ? 'SCRIPT' : p.currentStage);
    });
    apiFetch<MusicAssetDto[]>('/music').then(setMusicAssets).catch(() => undefined);
  }, [loadProject]);

  // Real-time Server-Sent Events subscription
  useEffect(() => {
    if (!projectId) return;
    const es = new EventSource(`${API_BASE}/api/projects/${projectId}/events`, { withCredentials: true });
    es.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        if (parsed.type === 'HEARTBEAT') return;
        if (parsed.message) setLiveMessage(parsed.message);
        loadProject();
      } catch {
        // ignore malformed heartbeat
      }
    };
    return () => es.close();
  }, [projectId, loadProject]);

  if (loading) {
    return <div className="py-16 text-center text-sm text-zinc-400">Chargement du Studio...</div>;
  }

  if (error || !project) {
    return (
      <div className="rounded-2xl border border-red-500/40 bg-red-950/30 p-6 text-sm text-red-200">
        {error || 'Projet introuvable.'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Project Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="rounded-xl border border-studio-border bg-studio-panel p-2 text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-white sm:text-2xl">{project.title}</h1>
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-zinc-400">
              <span>Statut : <strong className="text-violet-300">{project.status}</strong></span>
              <span>·</span>
              <span className="rounded-full border border-fuchsia-500/30 bg-fuchsia-950/30 px-2.5 py-0.5 text-[11px] font-medium text-fuchsia-200">
                {project.projectFormat === 'DIALOGUE_SCENES'
                  ? 'Scènes dialoguées'
                  : project.projectFormat === 'ANIMATED_SHORT'
                    ? 'Court-Métrage 3D Dialogué'
                    : 'Faceless Narration'}
              </span>
              <span className="rounded-full border border-cyan-500/30 bg-cyan-950/30 px-2.5 py-0.5 text-[11px] font-medium text-cyan-200">
                {project.audioMode === 'NATIVE_VIDEO'
                  ? 'Audio Lip-Sync Natif IA'
                  : project.audioMode === 'MULTI_VOICE_TTS'
                    ? 'Multi-Voix Edge-TTS'
                    : 'Voix Off Unique'}
              </span>
              <span>·</span>
              <span>{project.scenes.length} scènes</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 font-mono text-zinc-200">
                <DollarSign className="h-3.5 w-3.5 text-amber-400" />
                {project.estimatedCostUsd.toFixed(4)}
              </span>
            </div>
          </div>
        </div>

        {liveMessage && (
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/40 bg-violet-950/50 px-3.5 py-1.5 text-xs font-medium text-violet-200">
            <Activity className="h-3.5 w-3.5 animate-pulse text-violet-400" />
            {liveMessage}
          </div>
        )}
      </div>

      {project.errorMessage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-950/40 p-3.5 text-sm text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <div>
            <strong>Dernière erreur pipeline :</strong> {project.errorMessage}
          </div>
        </div>
      )}

      {/* 6-Step Gated Stepper */}
      <StageStepper
        activeStage={activeStage}
        validatedStages={project.validatedStages}
        onSelectStage={setActiveStage}
      />

      {/* Active Stage Content */}
      {activeStage === 'TOPIC' && (
        <div className="space-y-4 rounded-2xl border border-studio-border bg-studio-panel p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Étape 1 — Sujet & Source Validés</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Validée
            </span>
          </div>
          <p className="whitespace-pre-wrap rounded-xl bg-studio-bg p-4 text-sm text-zinc-200">
            {project.sourceContent}
          </p>
          <button
            type="button"
            onClick={() => setActiveStage('SCRIPT')}
            className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500"
          >
            Aller à l’étape 2 (Scénario)
          </button>
        </div>
      )}

      {activeStage === 'SCRIPT' && (
        <ScriptStageView
          project={project}
          onRefresh={async () => {
            await loadProject();
          }}
          onStageValidated={() => setActiveStage('CHARACTERS')}
        />
      )}

      {activeStage === 'CHARACTERS' && (
        <CharactersStageView
          project={project}
          onRefresh={async () => {
            await loadProject();
          }}
          onStageValidated={() => setActiveStage('SCENES')}
        />
      )}

      {activeStage === 'SCENES' && (
        <ScenesStageView
          project={project}
          onRefresh={async () => {
            await loadProject();
          }}
          onStageValidated={() => setActiveStage('VIDEOS')}
        />
      )}

      {activeStage === 'VIDEOS' && (
        <VideosStageView
          project={project}
          onRefresh={async () => {
            await loadProject();
          }}
          onStageValidated={() => setActiveStage('EXPORT')}
        />
      )}

      {activeStage === 'EXPORT' && (
        <ExportStageView
          project={project}
          musicAssets={musicAssets}
          onRefresh={async () => {
            await loadProject();
          }}
        />
      )}
    </div>
  );
}
