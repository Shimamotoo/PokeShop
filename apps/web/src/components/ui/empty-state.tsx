import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  variant?: 'default' | 'error';
  className?: string;
}

/** Estado vazio ou de erro padronizado com hierarquia clara e ação opcional. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  variant = 'default',
  className,
}: EmptyStateProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : undefined}
      className={cn(
        'flex flex-col items-center justify-center rounded-lg border px-6 py-12 text-center',
        variant === 'error'
          ? 'border-semantic-error/50 bg-semantic-error/10 text-ink-on-dark'
          : 'border-border-dark bg-surface-elevated text-ink-on-dark-muted',
        className,
      )}
    >
      {icon && (
        <div
          className={cn(
            'mb-3',
            variant === 'error' ? 'text-semantic-error-soft' : 'text-ink-on-dark-subtle',
          )}
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
      <h3 className="text-body-lg font-bold text-ink-on-dark">{title}</h3>
      {description && (
        <p className="mt-2 max-w-md text-body-sm leading-relaxed text-ink-on-dark-muted">
          {description}
        </p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
