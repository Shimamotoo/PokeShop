import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type CardSurface = 'dark' | 'paper';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

const SURFACE_CLASSES: Record<CardSurface, string> = {
  dark: 'bg-surface-elevated border-border-dark text-ink-on-dark',
  paper: 'bg-surface-paper border-border-paper text-ink-on-light',
};

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  surface?: CardSurface;
  padding?: CardPadding;
}

/** Superfície de conteúdo estruturada com espaçamento e bordas consistentes. */
export function Card({
  surface = 'dark',
  padding = 'md',
  className,
  ...props
}: CardProps) {
  return (
    <div
      className={cn('rounded-lg border', SURFACE_CLASSES[surface], PADDING_CLASSES[padding], className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1.5', className)} {...props} />;
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('text-h4 font-bold tracking-tight', className)} {...props} />;
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-body-sm opacity-80', className)} {...props} />;
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mt-4', className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mt-6 flex items-center gap-3', className)} {...props} />;
}
