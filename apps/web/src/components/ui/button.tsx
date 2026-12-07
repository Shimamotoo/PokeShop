import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-ink-on-accent border border-transparent hover:bg-accent-hover active:bg-accent-active',
  secondary:
    'bg-secondary text-ink-on-light border border-border-paper hover:bg-surface-paper-muted',
  outline:
    'bg-transparent text-ink-on-dark border border-border-dark hover:border-border-dark-strong hover:bg-surface-elevated',
  ghost:
    'bg-transparent text-ink-on-dark-muted border border-transparent hover:text-ink-on-dark hover:bg-surface-elevated',
  destructive:
    'bg-semantic-error text-secondary border border-transparent hover:opacity-90',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-caption',
  md: 'h-10 px-4 text-body-sm',
  lg: 'h-12 px-6 text-body',
};

/** Gera classes padrão de botão reutilizáveis inclusive em links estilizados. */
export function buttonVariants({
  variant = 'primary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-colors duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-primary',
    'disabled:opacity-50 disabled:pointer-events-none',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/** Botão base alinhado aos tokens de cor, espaçamento e acessibilidade do DESIGN.md. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', type = 'button', className, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  );
});
