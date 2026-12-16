'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Globe,
  Handshake,
  LayoutGrid,
  Lock,
  MessageSquareText,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  CollectorProfileView,
  FeedResponse,
  FollowActionResponse,
  ListCollectorsResponse,
  ListPostsResponse,
  PostView,
  ProfileVisibility,
} from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/use-auth';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Badge, Button, Card, EmptyState, buttonVariants } from '@/components/ui';
import { PostCard } from '@/features/social/components/post-card';
import { PostComposer } from '@/features/social/components/post-composer';
import { UserAvatar } from '@/features/social/components/user-avatar';

type PostsTab = 'public' | 'following' | 'mine';

const TAB_LABELS: Record<PostsTab, string> = {
  public: 'Públicos · Mais recentes',
  following: 'Seguindo · Mais recentes',
  mine: 'Meus posts · Mais recentes',
};

export default function PostsPage() {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<PostsTab>('public');
  const [posts, setPosts] = useState<PostView[]>([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [myProfile, setMyProfile] = useState<CollectorProfileView | null>(null);
  const [collectors, setCollectors] = useState<CollectorProfileView[]>([]);
  const [isUpdatingVisibility, setIsUpdatingVisibility] = useState(false);
  const [pendingFollowId, setPendingFollowId] = useState<string | null>(null);
  const [socialNotice, setSocialNotice] = useState<string | null>(null);

  const loadPosts = useCallback(
    async (tab: PostsTab, signal?: AbortSignal) => {
      setIsLoadingPosts(true);
      setError(null);
      try {
        const endpoint =
          tab === 'following'
            ? '/feed'
            : tab === 'mine'
              ? '/posts?mine=true'
              : '/posts';
        const data = await apiClient<ListPostsResponse | FeedResponse>(endpoint, {
          signal,
        });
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

  const loadSocialProfiles = useCallback(
    async (currentUserId: string, signal?: AbortSignal) => {
      try {
        const [profileData, collectorsData] = await Promise.all([
          apiClient<CollectorProfileView>(`/profiles/${currentUserId}`, {
            signal,
          }),
          apiClient<ListCollectorsResponse>('/profiles', { signal }),
        ]);

        if (!signal?.aborted) {
          setMyProfile(profileData);
          setCollectors(collectorsData.items.filter((c) => !c.isOwnProfile));
        }
      } catch {
        // Falha não-bloqueante para a listagem de colecionadores
      }
    },
    [],
  );

  useEffect(() => {
    if (
      (activeTab === 'mine' || activeTab === 'following') &&
      !isAuthenticated &&
      !isAuthLoading
    ) {
      setActiveTab('public');
      return;
    }

    const controller = new AbortController();
    loadPosts(activeTab, controller.signal);
    return () => controller.abort();
  }, [activeTab, isAuthenticated, isAuthLoading, loadPosts]);

  useEffect(() => {
    if (!user) {
      setMyProfile(null);
      setCollectors([]);
      return;
    }

    const controller = new AbortController();
    loadSocialProfiles(user.id, controller.signal);
    return () => controller.abort();
  }, [user, loadSocialProfiles]);

  const followingMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const collector of collectors) {
      map.set(collector.id, collector.isFollowing);
    }
    return map;
  }, [collectors]);

  function handlePostCreated(created: PostView) {
    if (created.visibility === 'PRIVATE' && activeTab !== 'mine') {
      setActiveTab('mine');
      return;
    }
    if (activeTab === 'following') {
      setActiveTab('public');
      return;
    }
    setPosts((prev) => [created, ...prev]);
  }

  async function handleVisibilityChange(nextVisibility: ProfileVisibility) {
    if (!user || !myProfile || myProfile.profileVisibility === nextVisibility) {
      return;
    }

    setIsUpdatingVisibility(true);
    setSocialNotice(null);
    try {
      const updated = await apiClient<CollectorProfileView>(
        '/profiles/me/visibility',
        {
          method: 'PATCH',
          body: JSON.stringify({ profileVisibility: nextVisibility }),
        },
      );
      setMyProfile(updated);
      if (activeTab === 'public') {
        await loadPosts('public');
      }
    } catch (requestError) {
      setSocialNotice(
        requestError instanceof Error
          ? requestError.message
          : 'Não foi possível atualizar a visibilidade do perfil.',
      );
    } finally {
      setIsUpdatingVisibility(false);
    }
  }

  async function handleToggleFollow(targetUserId: string) {
    if (!user || pendingFollowId) {
      return;
    }

    const currentlyFollowing = followingMap.get(targetUserId) ?? false;
    setPendingFollowId(targetUserId);
    setSocialNotice(null);

    try {
      const result = await apiClient<FollowActionResponse>(
        `/profiles/${targetUserId}/follow`,
        {
          method: currentlyFollowing ? 'DELETE' : 'POST',
        },
      );

      setCollectors((prev) =>
        prev.map((collector) =>
          collector.id === targetUserId
            ? {
                ...collector,
                isFollowing: result.isFollowing,
                followersCount: result.followersCount,
              }
            : collector,
        ),
      );

      setMyProfile((prev) =>
        prev
          ? {
              ...prev,
              followingCount: Math.max(
                0,
                prev.followingCount + (result.isFollowing ? 1 : -1),
              ),
            }
          : prev,
      );

      if (activeTab === 'following') {
        await loadPosts('following');
      }
    } catch (requestError) {
      setSocialNotice(
        requestError instanceof Error
          ? requestError.message
          : 'Não foi possível atualizar o vínculo de seguidor.',
      );
    } finally {
      setPendingFollowId(null);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-primary text-ink-on-dark">
      <SiteHeader />

      <main className="mx-auto w-full max-w-[1080px] flex-1 px-4 py-6 md:px-6">
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[30%_minmax(0,1fr)]">
          {/* Coluna esquerda (30%) — Perfil, visibilidade, filtros e colecionadores */}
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

                  {user && myProfile && (
                    <Badge
                      variant={
                        myProfile.profileVisibility === 'PRIVATE'
                          ? 'warning'
                          : 'neutral'
                      }
                    >
                      {myProfile.profileVisibility === 'PRIVATE' ? (
                        <Lock className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Globe className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>
                        {myProfile.profileVisibility === 'PRIVATE'
                          ? 'Perfil privado'
                          : 'Perfil público'}
                      </span>
                    </Badge>
                  )}
                </div>

                {user ? (
                  <div>
                    <h1 className="truncate text-body font-bold text-ink-on-dark">
                      {user.name}
                    </h1>
                    <p className="mt-0.5 truncate text-caption text-ink-on-dark-muted">
                      {user.email}
                    </p>

                    {myProfile && (
                      <div className="mt-3 flex flex-col gap-2 border-t border-border-dark pt-3">
                        <p className="text-caption text-ink-on-dark-muted">
                          <strong className="text-ink-on-dark">
                            {myProfile.followersCount}
                          </strong>{' '}
                          seguidores ·{' '}
                          <strong className="text-ink-on-dark">
                            {myProfile.followingCount}
                          </strong>{' '}
                          seguindo
                        </p>

                        <div
                          role="group"
                          aria-label="Visibilidade do perfil"
                          className="grid grid-cols-2 gap-1.5"
                        >
                          <Button
                            variant={
                              myProfile.profileVisibility === 'PUBLIC'
                                ? 'secondary'
                                : 'outline'
                            }
                            size="sm"
                            disabled={isUpdatingVisibility}
                            aria-pressed={
                              myProfile.profileVisibility === 'PUBLIC'
                            }
                            onClick={() => handleVisibilityChange('PUBLIC')}
                            className="h-8 px-2"
                          >
                            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Público</span>
                          </Button>
                          <Button
                            variant={
                              myProfile.profileVisibility === 'PRIVATE'
                                ? 'secondary'
                                : 'outline'
                            }
                            size="sm"
                            disabled={isUpdatingVisibility}
                            aria-pressed={
                              myProfile.profileVisibility === 'PRIVATE'
                            }
                            onClick={() => handleVisibilityChange('PRIVATE')}
                            className="h-8 px-2"
                          >
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Privado</span>
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <h1 className="text-body font-bold text-ink-on-dark">
                      Visitante
                    </h1>
                    <p className="mt-1 text-caption text-ink-on-dark-muted">
                      Entre para seguir colecionadores, configurar privacidade e publicar fotos.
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
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('following')}
                    aria-pressed={activeTab === 'following'}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-body-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                      activeTab === 'following'
                        ? 'bg-accent/15 font-semibold text-accent'
                        : 'text-ink-on-dark-muted hover:bg-surface-hover hover:text-ink-on-dark',
                    )}
                  >
                    <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Seguindo</span>
                  </button>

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
                </>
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

            {isAuthenticated && collectors.length > 0 && (
              <Card surface="dark" padding="sm" className="flex flex-col gap-2">
                <p className="px-2 text-caption font-semibold text-ink-on-dark-subtle">
                  Colecionadores
                </p>

                <ul className="flex flex-col gap-1.5">
                  {collectors.slice(0, 6).map((collector) => {
                    const isBusy = pendingFollowId === collector.id;
                    return (
                      <li
                        key={collector.id}
                        className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-surface-hover"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <UserAvatar
                            name={collector.name}
                            size="sm"
                            tone="subtle"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-caption font-semibold text-ink-on-dark">
                              {collector.name}
                            </p>
                            <p className="truncate text-caption text-ink-on-dark-subtle">
                              {collector.profileVisibility === 'PRIVATE'
                                ? 'Perfil privado'
                                : `${collector.followersCount} seguidores`}
                            </p>
                          </div>
                        </div>

                        <Button
                          variant={collector.isFollowing ? 'outline' : 'secondary'}
                          size="sm"
                          disabled={isBusy}
                          aria-pressed={collector.isFollowing}
                          onClick={() => handleToggleFollow(collector.id)}
                          className="h-7 shrink-0 px-2"
                        >
                          {collector.isFollowing ? (
                            <UserCheck
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <UserPlus
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          <span>
                            {collector.isFollowing ? 'Seguindo' : 'Seguir'}
                          </span>
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}

            {socialNotice && (
              <Card
                surface="dark"
                padding="sm"
                className="border-semantic-error/40 text-caption text-semantic-error-soft"
              >
                {socialNotice}
              </Card>
            )}
          </aside>

          {/* Coluna principal (70%) — Compositor e feed cronológico */}
          <section
            aria-label="Feed da comunidade"
            className="flex min-w-0 flex-col gap-4"
          >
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
                    Entre na sua conta para seguir colecionadores, publicar fotos e vincular anúncios.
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
                  {TAB_LABELS[activeTab]}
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
                  activeTab === 'following'
                    ? 'Nenhum post no seu feed de seguidos'
                    : activeTab === 'mine'
                      ? 'Você ainda não publicou nenhum post'
                      : 'Nenhum post público encontrado'
                }
                description={
                  activeTab === 'following'
                    ? 'Siga colecionadores públicos na barra lateral ou nos posts para acompanhar as novidades aqui.'
                    : activeTab === 'mine'
                      ? 'Clique em "Começar publicação" acima para criar seu primeiro post.'
                      : 'Quando colecionadores públicos publicarem novidades, elas aparecerão aqui.'
                }
              />
            ) : (
              <div className="flex flex-col gap-4">
                {posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    canFollow={Boolean(user && user.id !== post.authorId)}
                    isFollowing={followingMap.get(post.authorId) ?? false}
                    isTogglingFollow={pendingFollowId === post.authorId}
                    onToggleFollow={handleToggleFollow}
                  />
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
