'use client';

import { useEffect, useState } from 'react';
import {
  ChevronRight,
  Globe,
  Lock,
  LogOut,
  Moon,
  Pencil,
  Settings,
  Sun,
} from 'lucide-react';
import type {
  CollectorProfileView,
  ProfileVisibility,
} from '@pokeshop/shared';
import { Button } from '@/components/ui';
import { apiClient } from '@/lib/api-client';
import { cn } from '@/lib/cn';

export interface ProfileMenuDropdownProps {
  userId: string;
  profileVisibility?: ProfileVisibility;
  isUpdatingVisibility?: boolean;
  onVisibilityChange?: (nextVisibility: ProfileVisibility) => Promise<void> | void;
  onLogout: () => void;
  onClose: () => void;
}

/** Dropdown reutilizável de opções da conta/perfil (usado no header global e no card de perfil). */
export function ProfileMenuDropdown({
  userId,
  profileVisibility,
  isUpdatingVisibility,
  onVisibilityChange,
  onLogout,
  onClose,
}: ProfileMenuDropdownProps) {
  const [isDarkThemeUi, setIsDarkThemeUi] = useState(true);
  const [internalVisibility, setInternalVisibility] =
    useState<ProfileVisibility>(profileVisibility ?? 'PUBLIC');
  const [isSavingInternal, setIsSavingInternal] = useState(false);

  const isControlled = typeof onVisibilityChange === 'function';
  const currentVisibility = isControlled
    ? (profileVisibility ?? 'PUBLIC')
    : internalVisibility;
  const isBusy = isControlled
    ? Boolean(isUpdatingVisibility)
    : isSavingInternal;

  useEffect(() => {
    if (isControlled) {
      return;
    }

    const controller = new AbortController();
    apiClient<CollectorProfileView>(`/profiles/${userId}`, {
      signal: controller.signal,
    })
      .then((profile) => {
        if (!controller.signal.aborted) {
          setInternalVisibility(profile.profileVisibility);
        }
      })
      .catch(() => {
        // Mantém fallback visual se não carregar
      });

    return () => controller.abort();
  }, [isControlled, userId]);

  async function handleSelectVisibility(nextVisibility: ProfileVisibility) {
    if (nextVisibility === currentVisibility || isBusy) {
      return;
    }

    if (onVisibilityChange) {
      await onVisibilityChange(nextVisibility);
      return;
    }

    setIsSavingInternal(true);
    try {
      const updated = await apiClient<CollectorProfileView>(
        '/profiles/me/visibility',
        {
          method: 'PATCH',
          body: JSON.stringify({ profileVisibility: nextVisibility }),
        },
      );
      setInternalVisibility(updated.profileVisibility);
    } finally {
      setIsSavingInternal(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-label="Configurações do perfil"
      className="absolute right-0 top-full z-30 mt-2 w-64 rounded-lg border border-border-dark bg-surface-elevated p-3 shadow-lg"
    >
      <div className="flex flex-col gap-0.5 pb-2">
        <button
          type="button"
          className="flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-body-sm text-ink-on-dark transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="flex items-center gap-2.5">
            <Pencil
              className="h-4 w-4 text-ink-on-dark-muted"
              aria-hidden="true"
            />
            <span>Editar perfil</span>
          </span>
          <ChevronRight
            className="h-4 w-4 text-ink-on-dark-subtle"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          className="flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-body-sm text-ink-on-dark transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="flex items-center gap-2.5">
            <Settings
              className="h-4 w-4 text-ink-on-dark-muted"
              aria-hidden="true"
            />
            <span>Configurações</span>
          </span>
          <ChevronRight
            className="h-4 w-4 text-ink-on-dark-subtle"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={isDarkThemeUi}
          onClick={() => setIsDarkThemeUi((dark) => !dark)}
          className="flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-body-sm text-ink-on-dark transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="flex items-center gap-2.5">
            {isDarkThemeUi ? (
              <Moon
                className="h-4 w-4 text-ink-on-dark-muted"
                aria-hidden="true"
              />
            ) : (
              <Sun className="h-4 w-4 text-accent" aria-hidden="true" />
            )}
            <span>{isDarkThemeUi ? 'Tema escuro' : 'Tema claro'}</span>
          </span>

          <span
            aria-hidden="true"
            className={cn(
              'inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-150',
              isDarkThemeUi
                ? 'justify-end border-accent/60 bg-accent/20'
                : 'justify-start border-border-dark bg-surface-recessed',
            )}
          >
            <span
              className={cn(
                'h-3.5 w-3.5 rounded-full transition-colors duration-150',
                isDarkThemeUi ? 'bg-accent' : 'bg-ink-on-dark-muted',
              )}
            />
          </span>
        </button>
      </div>

      <div className="h-px bg-border-dark" />

      <div className="pt-3">
        <p className="mb-2 text-caption font-semibold text-ink-on-dark-subtle">
          Visibilidade do perfil
        </p>
        <div
          role="group"
          aria-label="Visibilidade do perfil"
          className="grid grid-cols-2 gap-1.5"
        >
          <Button
            variant={currentVisibility === 'PUBLIC' ? 'secondary' : 'outline'}
            size="sm"
            disabled={isBusy}
            aria-pressed={currentVisibility === 'PUBLIC'}
            onClick={() => handleSelectVisibility('PUBLIC')}
            className="h-8 px-2"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Público</span>
          </Button>
          <Button
            variant={currentVisibility === 'PRIVATE' ? 'secondary' : 'outline'}
            size="sm"
            disabled={isBusy}
            aria-pressed={currentVisibility === 'PRIVATE'}
            onClick={() => handleSelectVisibility('PRIVATE')}
            className="h-8 px-2"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Privado</span>
          </Button>
        </div>
      </div>

      <div className="my-2.5 h-px bg-border-dark" />

      <button
        type="button"
        onClick={() => {
          onClose();
          onLogout();
        }}
        className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-body-sm text-semantic-error-soft transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        <span>Sair</span>
      </button>
    </div>
  );
}
