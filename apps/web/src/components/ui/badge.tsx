import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type BadgeVariant =
  | 'neutral'
  | 'accent'
  | 'paper'
  | 'success'
  | 'error'
  | 'warning'
  | 'info';

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  neutral: 'bg-surface-recessed text-ink-on-dark-muted border-border-dark',
  accent: 'bg-accent text-ink-on-accent border-accent-active',
  paper: 'bg-surface-paper text-ink-on-light border-border-paper',
  success: 'bg-semantic-success/15 text-semantic-success-soft border-semantic-success/40',
  error: 'bg-semantic-error/15 text-semantic-error-soft border-semantic-error/40',
  warning: 'bg-accent/15 text-accent border-accent/40',
  info: 'bg-semantic-info/15 text-semantic-info-soft border-semantic-info/40',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

/** Indicador compacto que sempre acompanha texto explícito de status ou categoria. */
export function Badge({ variant = 'neutral', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-caption font-semibold leading-none whitespace-nowrap',
        BADGE_VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}
