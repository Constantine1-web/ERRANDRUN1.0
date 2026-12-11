import React from 'react';

export interface StepItem {
  number: number;
  label: string;
}

interface ErStepperProps {
  steps: StepItem[];
  currentStep: number;
  className?: string;
}

export function ErStepper({ steps, currentStep, className = '' }: ErStepperProps) {
  return (
    <nav aria-label="Errand creation steps" className={`grid grid-cols-5 gap-2 sm:gap-3 ${className}`}>
      {steps.map((step) => {
        const isDone = step.number < currentStep;
        const isCurrent = step.number === currentStep;
        return (
          <div key={step.number} className="space-y-2">
            <div
              className={[
                'h-[3px] w-full rounded-full transition-colors',
                isDone ? 'bg-er-green' : isCurrent ? 'bg-[var(--text)]' : 'bg-er-border',
              ].join(' ')}
            />
            <p
              aria-current={isCurrent ? 'step' : undefined}
              className={[
                'text-xs sm:text-[13px] truncate',
                isCurrent ? 'font-bold text-er-text' : 'font-medium text-er-muted',
              ].join(' ')}
            >
              {step.number} {step.label}
            </p>
          </div>
        );
      })}
    </nav>
  );
}
