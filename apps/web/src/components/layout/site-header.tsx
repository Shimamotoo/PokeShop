'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useAuth } from '@/features/auth/use-auth';
import { NegotiationsNavLink } from '@/features/chat/components/negotiations-nav-link';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export interface SiteHeaderProps {
  centerSlot?: ReactNode;
  rightSlot?: ReactNode;
  showAuthActions?: boolean;
  className?: string;
}

/** Cabeçalho global reutilizável seguindo o DESIGN.md e o layout responsivo do projeto. */
export function SiteHeader({
  centerSlot,
  rightSlot,
  showAuthActions = true,
  className,
}: SiteHeaderProps) {
  const { user, logout } = useAuth();

  return (
    <header
      className={cn(
        'sticky top-0 z-30 border-b border-border-dark bg-primary/95 backdrop-blur-sm',
        className,
      )}
    >
      <div className="mx-auto flex min-h-[72px] w-full max-w-[1320px] flex-wrap items-center gap-3 px-4 py-3 md:flex-nowrap md:gap-6 md:px-6 md:py-0">
        <Link
          href="/"
          aria-label="PokeShop, início"
          className="inline-flex shrink-0 items-center gap-2.5 text-h4 font-extrabold tracking-tight text-ink-on-dark no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-primary rounded-md"
        >
          <span
            aria-hidden="true"
            className="grid h-8 w-8 place-items-center rounded-md bg-accent text-body-sm font-extrabold text-ink-on-accent"
          >
            P
          </span>
          <span>PokeShop</span>
        </Link>

        {centerSlot && (
          <div className="order-3 w-full min-w-0 md:order-none md:max-w-[620px] md:flex-1">
            {centerSlot}
          </div>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-3 md:gap-4">
          {rightSlot ??
            (showAuthActions ? (
              user ? (
                <>
                  <div className="inline-flex items-center gap-2 rounded-md border border-border-dark bg-surface-elevated py-1 pl-3 pr-1.5 text-body-sm">
                    <span className="max-w-[140px] truncate font-semibold text-ink-on-dark">
                      {user.name}
                    </span>
                    <Button variant="outline" size="sm" onClick={logout} className="h-7 px-2.5">
                      Sair
                    </Button>
                  </div>
                  <NegotiationsNavLink />
                </>
              ) : (
                <>
                  <Link
                    href="/entrar"
                    className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                  >
                    Entrar
                  </Link>
                  <Link
                    href="/cadastro"
                    className={buttonVariants({ variant: 'primary', size: 'sm' })}
                  >
                    Criar conta
                  </Link>
                </>
              )
            ) : null)}
        </div>
      </div>
    </header>
  );
}
