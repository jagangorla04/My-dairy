import type { ReactNode } from 'react';

export type StatusTone = 'success' | 'warning' | 'danger' | 'neutral';

interface StatusBadgeProps {
  tone: StatusTone;
  label: string;
  icon?: ReactNode;
  compact?: boolean;
}

const TONE_STYLES: Record<StatusTone, string> = {
  success: 'bg-dairy-100 text-dairy-900 border-dairy-200',
  warning: 'bg-amber-50 text-amber-900 border-amber-200',
  danger: 'bg-red-50 text-red-900 border-red-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
};

const DOT_STYLES: Record<StatusTone, string> = {
  success: 'bg-dairy-600',
  warning: 'bg-amber-500',
  danger: 'bg-red-600',
  neutral: 'bg-slate-400',
};

export function StatusBadge({ tone, label, icon, compact = false }: StatusBadgeProps) {
  const paddingClass = compact
    ? 'gap-1 px-2 py-1 text-[11px] sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-xs'
    : 'gap-1.5 px-2.5 py-1 text-xs sm:gap-2 sm:px-3 sm:py-1.5 sm:text-sm';

  return (
    <span
      className={`inline-flex max-w-full items-center rounded-full border font-semibold ${paddingClass} ${TONE_STYLES[tone]}`}
    >
      {icon ?? (
        <span
          className={`h-2 w-2 shrink-0 rounded-full sm:h-2.5 sm:w-2.5 ${DOT_STYLES[tone]}`}
          aria-hidden="true"
        />
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}
