'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, Lock } from 'lucide-react';
import type { PostView } from '@pokeshop/shared';
import { ApiError, apiClient } from '@/lib/api-client';
import { useAuth } from '@/features/auth/use-auth';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Card, EmptyState, buttonVariants } from '@/components/ui';
import { PostCard } from '@/features/social/components/post-card';

export default function PostDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const [post, setPost] = useState<PostView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadPost = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setErrorStatus(null);
      setErrorMessage(null);
      try {
        const data = await apiClient<PostView>(
          `/posts/${encodeURIComponent(id)}`,
          { signal },
        );
        if (!signal?.aborted) {
          setPost(data);
        }
      } catch (err) {
        if (!signal?.aborted) {
          if (err instanceof ApiError) {
            setErrorStatus(err.status);
            setErrorMessage(err.message);
          } else {
            setErrorMessage(
              err instanceof Error
                ? err.message
                : 'Não foi possível carregar este post.',
            );
          }
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [id],
  );

  useEffect(() => {
    if (isAuthLoading) {
      return;
    }

    const controller = new AbortController();
    loadPost(controller.signal);
    return () => controller.abort();
  }, [isAuthLoading, loadPost]);

  return (
    <div className="flex min-h-screen flex-col bg-surface-primary text-ink-on-dark">
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
        <div className="mb-6">
          <Link
            href="/posts"
            className="inline-flex items-center gap-2 text-body-sm font-medium text-ink-on-dark-muted no-underline transition-colors hover:text-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Voltar para Comunidade</span>
          </Link>
        </div>

        {isLoading || isAuthLoading ? (
          <Card surface="dark" padding="md" className="h-56 animate-pulse" />
        ) : errorStatus === 403 ? (
          <EmptyState
            icon={<Lock className="h-6 w-6" aria-hidden="true" />}
            title="Este post é privado"
            description={
              errorMessage ||
              'O conteúdo pertence a um post privado ou a um colecionador com perfil privado.'
            }
            action={
              !isAuthenticated ? (
                <Link
                  href="/entrar"
                  className={buttonVariants({ variant: 'primary', size: 'sm' })}
                >
                  Entrar na minha conta
                </Link>
              ) : (
                <Link
                  href="/posts"
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  Ir para a comunidade
                </Link>
              )
            }
          />
        ) : errorMessage || !post ? (
          <EmptyState
            variant="error"
            icon={<AlertCircle className="h-6 w-6" aria-hidden="true" />}
            title="Post não encontrado"
            description={
              errorMessage ||
              'O link compartilhado não corresponde a um post disponível.'
            }
            action={
              <Link
                href="/posts"
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                Explorar posts públicos
              </Link>
            }
          />
        ) : (
          <PostCard
            post={post}
            isAuthenticated={isAuthenticated}
            defaultCommentsOpen
          />
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
