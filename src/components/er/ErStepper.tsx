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
  const activeStep = steps.find((s) => s.number === currentStep);

  return (
    <nav aria-label="Errand creation steps" className={`space-y-2 ${className}`}>
      <div className="grid grid-cols-5 gap-2 sm:gap-3">
        {steps.map((step) => {
          const isDone = step.number < currentStep;
          const isCurrent = step.number === currentStep;
          return (
            <div key={step.number} className="space-y-2 min-w-0">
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
                <span className="sm:hidden">{step.number}</span>
                <span className="hidden sm:inline">
                  {step.number} {step.label}
                </span>
              </p>
            </div>
          );
        })}
      </div>
      {activeStep && (
        <p className="sm:hidden text-xs font-semibold text-er-muted">
          Step {activeStep.number} of {steps.length}: <span className="text-er-text">{activeStep.label}</span>
        </p>
      )}
    </nav>
  );
}
