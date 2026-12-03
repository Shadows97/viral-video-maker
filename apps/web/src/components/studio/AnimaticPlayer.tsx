'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { mediaUrl, SceneDto } from '@/lib/api';

interface AnimaticPlayerProps {
  scenes: SceneDto[];
}

export function AnimaticPlayer({ scenes }: AnimaticPlayerProps) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const safeIndex = Math.min(index, Math.max(0, scenes.length - 1));
  const current = scenes[safeIndex];
  const hasAnyAudio = scenes.some((s) => Boolean(s.audioKey));

  useEffect(() => {
    if (!playing || !current) return;

    // If the scene has real Edge-TTS audio, synchronize advancement with the audio end event
    if (current.audioKey && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.muted = muted;
      audioRef.current.play().catch(() => undefined);
      return;
    }

    // Otherwise advance automatically according to estimatedDurationSec
    const delayMs = Math.max(1800, Math.round((current.estimatedDurationSec || 3.5) * 1000));
    const timer = setTimeout(() => {
      if (safeIndex < scenes.length - 1) {
        setIndex((i) => i + 1);
      } else {
        setPlaying(false);
      }
    }, delayMs);

    return () => clearTimeout(timer);
  }, [playing, safeIndex, current, scenes.length, muted]);

  useEffect(() => {
    if (!playing && audioRef.current) {
      audioRef.current.pause();
    }
  }, [playing]);

  if (!current) return null;

  const totalSec = scenes.reduce(
    (acc, s) => acc + (s.audioDurationMs ? s.audioDurationMs / 1000 : s.estimatedDurationSec || 3.5),
    0,
  );

  return (
    <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-b from-studio-panel to-studio-bg p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-white">
            Prévisualisation Animatic 9:16 (avant génération vidéo)
          </h3>
          <p className="text-xs text-zinc-400">
            Vérifiez le rythme visuel, la cohérence du personnage et la narration avant de dépenser des crédits vidéo.
            Durée estimée : <strong className="text-zinc-200">{totalSec.toFixed(1)} s</strong>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasAnyAudio && (
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="rounded-lg border border-studio-border bg-studio-card p-2 text-zinc-300 hover:text-white"
              title={muted ? 'Réactiver le son' : 'Couper le son'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={safeIndex === 0}
            className="rounded-lg border border-studio-border bg-studio-card p-2 text-zinc-300 hover:text-white disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!playing && safeIndex === scenes.length - 1) setIndex(0);
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? 'Pause' : 'Lire la prévisualisation'}
          </button>
          <button
            type="button"
            onClick={() => setIndex((i) => Math.min(scenes.length - 1, i + 1))}
            disabled={safeIndex >= scenes.length - 1}
            className="rounded-lg border border-studio-border bg-studio-card p-2 text-zinc-300 hover:text-white disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid items-center gap-6 lg:grid-cols-[270px_1fr]">
        {/* Realistic vertical 9:16 phone frame */}
        <div className="mx-auto w-[250px] overflow-hidden rounded-[28px] border-4 border-zinc-800 bg-black shadow-2xl shadow-black/70">
          <div className="relative aspect-[9/16] w-full bg-zinc-950">
            {current.imageKey ? (
              <img
                src={mediaUrl(current.imageKey)}
                alt={`Scène ${current.order}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs text-zinc-500">
                Image scène {current.order} non générée
              </div>
            )}

            <div className="absolute left-3 top-3 flex items-center gap-1.5">
              <span className="rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur">
                Scène {current.order}/{scenes.length}
              </span>
              <span className="rounded-full bg-violet-600/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                {current.beat}
              </span>
            </div>

            {/* Simulated TikTok Safe-Zone Captions Preview */}
            <div className="pointer-events-none absolute inset-x-3 bottom-20 rounded-lg bg-black/65 px-3 py-2 text-center backdrop-blur-sm">
              <p className="text-xs font-extrabold uppercase leading-snug tracking-wide text-yellow-300 drop-shadow">
                {current.narrationText}
              </p>
            </div>

            {current.audioKey && (
              <audio
                ref={audioRef}
                key={current.audioKey}
                src={mediaUrl(current.audioKey)}
                onEnded={() => {
                  if (playing) {
                    if (safeIndex < scenes.length - 1) setIndex((i) => i + 1);
                    else setPlaying(false);
                  }
                }}
              />
            )}
          </div>
        </div>

        {/* Scene timeline selector & metadata */}
        <div className="space-y-4">
          <div className="rounded-xl border border-studio-border bg-studio-card p-4">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-violet-400">
                Scène #{current.order} — {current.beat}
              </span>
              <span className="text-xs text-zinc-400">
                {current.audioDurationMs
                  ? `Voix réelle : ${(current.audioDurationMs / 1000).toFixed(2)} s`
                  : `Durée estimée : ${current.estimatedDurationSec} s`}
              </span>
            </div>
            <p className="text-sm font-medium text-white">{current.narrationText}</p>
            <div className="mt-3 grid gap-2 text-xs text-zinc-400 sm:grid-cols-2">
              <div className="rounded-lg bg-studio-bg p-2.5">
                <div className="mb-0.5 font-semibold text-zinc-300">Prompt image (EN)</div>
                <p className="line-clamp-3">{current.imagePrompt}</p>
              </div>
              <div className="rounded-lg bg-studio-bg p-2.5">
                <div className="mb-0.5 font-semibold text-zinc-300">Mouvement prévu ({current.videoMode})</div>
                <p className="line-clamp-3">{current.motionPrompt}</p>
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-zinc-400">
              Timeline des plans (cliquez sur une miniature pour sauter à la scène)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {scenes.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setIndex(idx)}
                  className={`relative h-14 w-9 overflow-hidden rounded-md border transition ${
                    idx === safeIndex
                      ? 'border-violet-400 ring-2 ring-violet-500/60'
                      : s.imageKey
                        ? 'border-studio-border opacity-80 hover:opacity-100'
                        : 'border-dashed border-zinc-700 bg-zinc-900 opacity-50'
                  }`}
                  title={`Scène ${s.order}: ${s.narrationText}`}
                >
                  {s.imageKey ? (
                    <img src={mediaUrl(s.imageKey)} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-[10px] text-zinc-500">{s.order}</span>
                  )}
                  <span className="absolute bottom-0 right-0 bg-black/75 px-1 text-[9px] font-bold text-white">
                    {s.order}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
