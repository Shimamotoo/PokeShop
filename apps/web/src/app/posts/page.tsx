'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Globe,
  Handshake,
  LayoutGrid,
  Lock,
  MessageSquareText,
} from 'lucide-react';
import type { ListPostsResponse, PostView } from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/use-auth';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Card, EmptyState, buttonVariants } from '@/components/ui';
import { PostCard } from '@/features/social/components/post-card';
import { PostComposer } from '@/features/social/components/post-composer';
import { UserAvatar } from '@/features/social/components/user-avatar';

type PostsTab = 'public' | 'mine';

export default function PostsPage() {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<PostsTab>('public');
  const [posts, setPosts] = useState<PostView[]>([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPosts = useCallback(
    async (tab: PostsTab, signal?: AbortSignal) => {
      setIsLoadingPosts(true);
      setError(null);
      try {
        const endpoint = tab === 'mine' ? '/posts?mine=true' : '/posts';
        const data = await apiClient<ListPostsResponse>(endpoint, { signal });
        if (!signal?.aborted) {
          setPosts(data.items);
        }
      } catch (requestError) {
        if (!signal?.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Não foi possível carregar os posts.',
          );
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoadingPosts(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (activeTab === 'mine' && !isAuthenticated && !isAuthLoading) {
      setActiveTab('public');
      return;
    }

    const controller = new AbortController();
    loadPosts(activeTab, controller.signal);
    return () => controller.abort();
  }, [activeTab, isAuthenticated, isAuthLoading, loadPosts]);

  function handlePostCreated(created: PostView) {
    if (created.visibility === 'PRIVATE' && activeTab === 'public') {
      setActiveTab('mine');
      return;
    }
    setPosts((prev) => [created, ...prev]);
  }

  return (
    <div className="flex min-h-screen flex-col bg-primary text-ink-on-dark">
      <SiteHeader />

      <main className="mx-auto w-full max-w-[1080px] flex-1 px-4 py-6 md:px-6">
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[30%_minmax(0,1fr)]">
          {/* Coluna esquerda (30%) — Perfil, filtros do feed e regras */}
          <aside className="flex flex-col gap-4 md:sticky md:top-[88px]">
            <Card surface="dark" padding="none" className="overflow-hidden">
              <div
                aria-hidden="true"
                className="h-14 border-b border-border-dark bg-surface-recessed"
              />
              <div className="px-4 pb-4">
                <div className="-mt-7 mb-3 flex items-end justify-between">
                  <UserAvatar
                    name={user ? user.name : 'Visitante'}
                    size="lg"
                    tone={user ? 'accent' : 'subtle'}
                    className="ring-4 ring-surface-elevated"
                  />
                </div>

                {user ? (
                  <div>
                    <h1 className="truncate text-body font-bold text-ink-on-dark">
                      {user.name}
                    </h1>
                    <p className="mt-0.5 truncate text-caption text-ink-on-dark-muted">
                      {user.email}
                    </p>
                    <p className="mt-2 text-caption text-ink-on-dark-subtle">
                      Colecionador Pokémon TCG · Comunidade PokeShop
                    </p>
                  </div>
                ) : (
                  <div>
                    <h1 className="text-body font-bold text-ink-on-dark">
                      Visitante
                    </h1>
                    <p className="mt-1 text-caption text-ink-on-dark-muted">
                      Entre para publicar fotos, configurar privacidade e vincular anúncios.
                    </p>
                    {!isAuthLoading && (
                      <Link
                        href="/entrar"
                        className={buttonVariants({
                          variant: 'primary',
                          size: 'sm',
                          className: 'mt-3 w-full',
                        })}
                      >
                        Entrar na conta
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </Card>

            <Card surface="dark" padding="sm" className="flex flex-col gap-1">
              <p className="px-2 pb-1 text-caption font-semibold text-ink-on-dark-subtle">
                Visualização do feed
              </p>

              <button
                type="button"
                onClick={() => setActiveTab('public')}
                aria-pressed={activeTab === 'public'}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-body-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  activeTab === 'public'
                    ? 'bg-accent/15 font-semibold text-accent'
                    : 'text-ink-on-dark-muted hover:bg-surface-hover hover:text-ink-on-dark',
                )}
              >
                <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Feed público</span>
              </button>

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => setActiveTab('mine')}
                  aria-pressed={activeTab === 'mine'}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-body-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    activeTab === 'mine'
                      ? 'bg-accent/15 font-semibold text-accent'
                      : 'text-ink-on-dark-muted hover:bg-surface-hover hover:text-ink-on-dark',
                  )}
                >
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Meus posts</span>
                </button>
              )}

              <div className="my-1.5 h-px bg-border-dark" />

              <Link
                href="/"
                className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-body-sm font-medium text-ink-on-dark-muted no-underline transition-colors duration-150 hover:bg-surface-hover hover:text-ink-on-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Explorar catálogo</span>
              </Link>

              {isAuthenticated && (
                <Link
                  href="/negociacoes"
                  className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-body-sm font-medium text-ink-on-dark-muted no-underline transition-colors duration-150 hover:bg-surface-hover hover:text-ink-on-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Handshake className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Minhas negociações</span>
                </Link>
              )}
            </Card>
          </aside>

          {/* Coluna principal (70%) — Compositor e feed cronológico */}
          <section aria-label="Feed da comunidade" className="flex min-w-0 flex-col gap-4">
            {user ? (
              <PostComposer
                userId={user.id}
                userName={user.name}
                onPostCreated={handlePostCreated}
              />
            ) : (
              !isAuthLoading && (
                <Card
                  surface="dark"
                  padding="sm"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <p className="text-body-sm text-ink-on-dark-muted">
                    Entre na sua conta para publicar posts com fotos e vincular anúncios.
                  </p>
                  <Link
                    href="/entrar"
                    className={buttonVariants({ variant: 'primary', size: 'sm' })}
                  >
                    Entrar
                  </Link>
                </Card>
              )
            )}

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-border-dark" />
              <span className="text-caption text-ink-on-dark-muted">
                Exibindo:{' '}
                <strong className="font-semibold text-ink-on-dark">
                  {activeTab === 'mine' ? 'Meus posts' : 'Públicos'} · Mais recentes
                </strong>
              </span>
            </div>

            {error && (
              <Card
                surface="dark"
                padding="sm"
                className="border-semantic-error/40 text-body-sm text-semantic-error-soft"
              >
                {error}
              </Card>
            )}

            {isLoadingPosts ? (
              <div className="flex flex-col gap-4">
                <Card surface="dark" padding="md" className="h-40 animate-pulse" />
                <Card surface="dark" padding="md" className="h-40 animate-pulse" />
              </div>
            ) : posts.length === 0 ? (
              <EmptyState
                icon={<MessageSquareText className="h-6 w-6" aria-hidden="true" />}
                title={
                  activeTab === 'mine'
                    ? 'Você ainda não publicou nenhum post'
                    : 'Nenhum post público encontrado'
                }
                description={
                  activeTab === 'mine'
                    ? 'Clique em "Começar publicação" acima para criar seu primeiro post.'
                    : 'Quando colecionadores publicarem novidades públicas, elas aparecerão aqui.'
                }
              />
            ) : (
              <div className="flex flex-col gap-4">
                {posts.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
