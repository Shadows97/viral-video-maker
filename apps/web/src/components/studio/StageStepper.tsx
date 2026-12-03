'use client';

import { Check, Lock } from 'lucide-react';
import { isStageUnlocked, PipelineStage, STAGE_LABELS, STAGE_ORDER } from '@virale/shared';

interface StageStepperProps {
  activeStage: PipelineStage;
  validatedStages: PipelineStage[];
  onSelectStage: (stage: PipelineStage) => void;
}

export function StageStepper({ activeStage, validatedStages, onSelectStage }: StageStepperProps) {
  return (
    <div className="rounded-2xl border border-studio-border bg-studio-panel p-3 sm:p-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {STAGE_ORDER.map((stage) => {
          const meta = STAGE_LABELS[stage];
          const isValidated = validatedStages.includes(stage);
          const unlocked = isStageUnlocked(stage, validatedStages) || isValidated;
          const isActive = activeStage === stage;

          return (
            <button
              key={stage}
              type="button"
              disabled={!unlocked}
              onClick={() => unlocked && onSelectStage(stage)}
              className={`group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                isActive
                  ? 'border-violet-500 bg-violet-600/20 text-white shadow-md shadow-violet-900/30'
                  : isValidated
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:border-emerald-500/60'
                    : unlocked
                      ? 'border-studio-border bg-studio-card text-zinc-200 hover:border-zinc-500'
                      : 'cursor-not-allowed border-studio-border/50 bg-studio-bg/50 text-zinc-500 opacity-65'
              }`}
            >
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  isValidated
                    ? 'bg-emerald-500 text-zinc-950'
                    : isActive
                      ? 'bg-violet-500 text-white'
                      : unlocked
                        ? 'bg-zinc-800 text-zinc-200'
                        : 'bg-zinc-900 text-zinc-500'
                }`}
              >
                {isValidated ? (
                  <Check className="h-4 w-4 stroke-[3]" />
                ) : !unlocked ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  meta.number
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                  Étape {meta.number}
                </div>
                <div className="truncate text-xs font-semibold sm:text-sm">{meta.shortTitle}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
