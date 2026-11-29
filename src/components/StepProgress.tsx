import { Check } from 'lucide-react';
import type { WizardStep } from '../types/arrangement';

interface StepProgressProps {
  currentStep: WizardStep;
  maxReachedStep: number;
  onSelectStep: (step: WizardStep) => void;
  disabled?: boolean;
}

const STEPS: Array<{ id: WizardStep; num: number; shortLabel: string; fullLabel: string }> = [
  { id: 'vase', num: 1, shortLabel: 'Bình', fullLabel: 'Thêm bình' },
  { id: 'flowers', num: 2, shortLabel: 'Hoa', fullLabel: 'Thêm hoa' },
  { id: 'confirm', num: 3, shortLabel: 'Xác nhận', fullLabel: 'Xác nhận' },
  { id: 'result', num: 4, shortLabel: 'Kết quả', fullLabel: 'Kết quả' },
];

export function stepToIndex(step: WizardStep): number {
  return STEPS.findIndex((s) => s.id === step);
}

export function StepProgress({
  currentStep,
  maxReachedStep,
  onSelectStep,
  disabled = false,
}: StepProgressProps) {
  const activeIdx = stepToIndex(currentStep);

  return (
    <nav aria-label="Tiến trình cắm hoa" className="w-full py-3 sm:py-4">
      <ol className="grid grid-cols-4 gap-1.5 sm:gap-3">
        {STEPS.map((step, idx) => {
          const isActive = idx === activeIdx;
          const isCompleted = idx < activeIdx;
          const canClick = !disabled && idx <= maxReachedStep && idx !== activeIdx;

          return (
            <li key={step.id} className="min-w-0">
              <button
                type="button"
                disabled={!canClick}
                onClick={() => canClick && onSelectStep(step.id)}
                aria-current={isActive ? 'step' : undefined}
                className={`w-full min-h-[48px] px-1.5 sm:px-3 py-2 rounded-xl text-center sm:text-left transition-colors flex flex-col justify-center gap-1.5 ${
                  isActive
                    ? 'bg-white border border-[#1F5E43] text-[#1C231E]'
                    : isCompleted
                      ? 'bg-[#EFF2EC] text-[#1C231E] hover:bg-[#E4E9E0]'
                      : 'bg-transparent text-[#6E7A71]'
                } ${!canClick && !isActive ? 'opacity-65 cursor-default' : ''}`}
              >
                <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-2">
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums ${
                      isActive
                        ? 'bg-[#1F5E43] text-white'
                        : isCompleted
                          ? 'bg-[#1F5E43]/15 text-[#1F5E43]'
                          : 'bg-[#E3E6E0] text-[#546057]'
                    }`}
                  >
                    {isCompleted ? <Check className="w-3 h-3" aria-hidden="true" /> : step.num}
                  </span>
                  <span className="text-[11px] sm:text-sm font-semibold whitespace-nowrap leading-none">
                    <span className="sm:hidden">{step.shortLabel}</span>
                    <span className="hidden sm:inline">{step.fullLabel}</span>
                  </span>
                </div>
                <div
                  className={`h-1 w-full rounded-full transition-colors ${
                    isActive || isCompleted ? 'bg-[#1F5E43]' : 'bg-[#E3E6E0]'
                  }`}
                />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
