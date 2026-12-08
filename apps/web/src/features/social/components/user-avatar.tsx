import { cn } from '@/lib/cn';

export interface UserAvatarProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'accent' | 'subtle';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'h-9 w-9 text-caption',
  md: 'h-12 w-12 text-body-sm',
  lg: 'h-16 w-16 text-h4',
};

const TONE_CLASSES: Record<NonNullable<UserAvatarProps['tone']>, string> = {
  accent: 'bg-accent text-ink-on-accent border-accent-active',
  subtle: 'bg-surface-recessed text-ink-on-dark border-border-dark-strong',
};

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Avatar circular com iniciais do colecionador alinhado aos tokens do DESIGN.md. */
export function UserAvatar({
  name,
  size = 'md',
  tone = 'accent',
  className,
}: UserAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full border font-bold tracking-tight',
        SIZE_CLASSES[size],
        TONE_CLASSES[tone],
        className,
      )}
    >
      {getInitials(name)}
    </span>
  );
}
