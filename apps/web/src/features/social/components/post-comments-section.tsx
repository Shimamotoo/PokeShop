'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Send } from 'lucide-react';
import {
  MAX_POST_COMMENT_LENGTH,
  type ListPostCommentsResponse,
  type PostCommentView,
} from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import { formatDatePtBr } from '@/lib/format';
import { Button, Textarea } from '@/components/ui';
import { UserAvatar } from './user-avatar';

export interface PostCommentsSectionProps {
  postId: string;
  isAuthenticated: boolean;
  onCommentAdded?: () => void;
}

/** Lista e permite publicar comentários em um post autorizado. */
export function PostCommentsSection({
  postId,
  isAuthenticated,
  onCommentAdded,
}: PostCommentsSectionProps) {
  const [comments, setComments] = useState<PostCommentView[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadComments = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const response = await apiClient<ListPostCommentsResponse>(
          `/posts/${encodeURIComponent(postId)}/comments`,
          { signal },
        );
        if (!signal?.aborted) {
          setComments(response.items);
        }
      } catch (err) {
        if (!signal?.aborted) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar os comentários.',
          );
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [postId],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadComments(controller.signal);
    return () => controller.abort();
  }, [loadComments]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = content.trim();
    if (!trimmed || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const created = await apiClient<PostCommentView>(
        `/posts/${encodeURIComponent(postId)}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({ content: trimmed }),
        },
      );
      setComments((prev) => [...prev, created]);
      setContent('');
      onCommentAdded?.();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Não foi possível publicar seu comentário.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="border-t border-border-dark bg-surface-recessed/60 px-4 py-4 sm:px-5">
      {isLoading ? (
        <div className="flex flex-col gap-2">
          <div className="h-10 animate-pulse rounded-md bg-surface-elevated" />
          <div className="h-10 animate-pulse rounded-md bg-surface-elevated" />
        </div>
      ) : loadError ? (
        <p role="alert" className="text-caption text-semantic-error-soft">
          {loadError}
        </p>
      ) : comments.length === 0 ? (
        <p className="text-caption text-ink-on-dark-subtle">
          Nenhum comentário ainda. Seja o primeiro a comentar.
        </p>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Comentários do post">
          {comments.map((comment) => (
            <li key={comment.id} className="flex items-start gap-2.5">
              <UserAvatar name={comment.author.name} size="sm" tone="subtle" />
              <div className="min-w-0 flex-1 rounded-md border border-border-dark bg-surface-elevated px-3 py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="truncate text-caption font-bold text-ink-on-dark">
                    {comment.author.name}
                  </span>
                  <time
                    dateTime={comment.createdAt}
                    className="text-caption text-ink-on-dark-subtle"
                  >
                    {formatDatePtBr(comment.createdAt)}
                  </time>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-body-sm text-ink-on-dark">
                  {comment.content}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {isAuthenticated ? (
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2">
          <Textarea
            surface="dark"
            rows={2}
            maxLength={MAX_POST_COMMENT_LENGTH}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Escreva um comentário sobre este post..."
            aria-label="Escreva um comentário"
            error={submitError ?? undefined}
            className="min-h-[68px]"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-caption text-ink-on-dark-subtle">
              {content.length}/{MAX_POST_COMMENT_LENGTH}
            </span>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmitting || content.trim().length === 0}
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSubmitting ? 'Enviando...' : 'Comentar'}</span>
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-4 text-caption text-ink-on-dark-muted">
          <Link
            href="/entrar"
            className="font-semibold text-accent hover:underline"
          >
            Entre na sua conta
          </Link>{' '}
          para curtir ou comentar neste post.
        </p>
      )}
    </div>
  );
}
