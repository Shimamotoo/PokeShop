'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Handshake, LayoutGrid, Users } from 'lucide-react';
import { useAuth } from '@/features/auth/use-auth';
import { NegotiationsNavLink } from '@/features/chat/components/negotiations-nav-link';
import { ProfileMenuDropdown } from '@/features/social/components/profile-menu-dropdown';
import { UserAvatar } from '@/features/social/components/user-avatar';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export interface SiteHeaderProps {
  centerSlot?: ReactNode;
  rightSlot?: ReactNode;
  showAuthActions?: boolean;
  className?: string;
}

/** Cabeçalho global reutilizável com navegação centralizada no desktop e compacta no mobile. */
export function SiteHeader({
  centerSlot,
  rightSlot,
  showAuthActions = true,
  className,
}: SiteHeaderProps) {
  const { user, logout } = useAuth();
  const pathname = usePathname() ?? '/';
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isAccountMenuOpen) {
      return;
    }

    function handleClickOutside(event: MouseEvent) {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setIsAccountMenuOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsAccountMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isAccountMenuOpen]);

  const isCatalogActive =
    pathname === '/' ||
    pathname.startsWith('/catalog') ||
    pathname.startsWith('/listings');
  const isCommunityActive = pathname.startsWith('/posts');
  const isNegotiationsActive = pathname.startsWith('/negociacoes');

  const navItems = [
    {
      href: '/',
      label: 'Catálogo',
      icon: LayoutGrid,
      active: isCatalogActive,
      visible: true,
    },
    {
      href: '/posts',
      label: 'Comunidade',
      icon: Users,
      active: isCommunityActive,
      visible: true,
    },
    {
      href: '/negociacoes',
      label: 'Negociações',
      icon: Handshake,
      active: isNegotiationsActive,
      visible: Boolean(user),
    },
  ];

  return (
    <header
      className={cn(
        'sticky top-0 z-30 border-b border-border-dark bg-primary/95 backdrop-blur-sm',
        className,
      )}
    >
      <div className="flex min-h-[68px] w-full flex-wrap items-center gap-3 px-4 py-2 md:grid md:grid-cols-[1fr_auto_1fr] md:items-center md:gap-4 md:px-6 md:py-0">
        {/* Extrema esquerda no desktop: Logo + campo de busca (no mobile, `contents` preserva a ordem empilhada) */}
        <div className="contents md:flex md:min-w-0 md:items-center md:gap-4">
          <Link
            href="/"
            aria-label="PokeShop, início"
            className="inline-flex shrink-0 items-center gap-2.5 rounded-md text-h4 font-extrabold tracking-tight text-ink-on-dark no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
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
            <div className="order-4 w-full min-w-0 md:order-none md:max-w-[360px] md:flex-1">
              {centerSlot}
            </div>
          )}
        </div>

        {/* Centro no desktop: navegação principal */}
        <nav
          aria-label="Navegação principal"
          className="order-3 flex w-full items-stretch justify-around border-t border-border-dark pt-1 md:order-none md:w-auto md:justify-center md:gap-1 md:border-t-0 md:pt-0"
        >
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={item.active ? 'page' : undefined}
                  className={cn(
                    'flex min-w-[78px] flex-col items-center justify-center gap-0.5 border-b-2 px-3 py-2 text-caption font-medium no-underline transition-colors duration-150',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset rounded-t-md',
                    item.active
                      ? 'border-accent font-semibold text-ink-on-dark'
                      : 'border-transparent text-ink-on-dark-muted hover:text-ink-on-dark',
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
        </nav>

        {/* Extrema direita no desktop: sino + avatar do usuário */}
        <div className="ml-auto flex shrink-0 items-center gap-2.5 md:ml-0 md:justify-self-end md:gap-3">
          {rightSlot ??
            (showAuthActions ? (
              user ? (
                <>
                  <NegotiationsNavLink />
                  <div ref={accountMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setIsAccountMenuOpen((open) => !open)}
                      aria-label={`Conta de ${user.name}`}
                      aria-haspopup="menu"
                      aria-expanded={isAccountMenuOpen}
                      className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
                    >
                      <UserAvatar
                        name={user.name}
                        size="sm"
                        tone="accent"
                        className="h-9 w-9 text-caption"
                      />
                    </button>

                    {isAccountMenuOpen && (
                      <ProfileMenuDropdown
                        userId={user.id}
                        onLogout={logout}
                        onClose={() => setIsAccountMenuOpen(false)}
                      />
                    )}
                  </div>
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
