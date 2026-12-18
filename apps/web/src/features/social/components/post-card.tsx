'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  Heart,
  Lock,
  MessageCircle,
  Share2,
  Tag,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  ListingSaleTypeLabels,
  OrderStatusLabels,
  PostVisibilityLabels,
  type PostView,
} from '@pokeshop/shared';
import { Badge, Button, Card } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatBrlFromCents, formatDatePtBr } from '@/lib/format';
import { usePostLike } from '../hooks/use-post-like';
import { PostCommentsSection } from './post-comments-section';
import { UserAvatar } from './user-avatar';

export interface PostCardProps {
  post: PostView;
  isAuthenticated?: boolean;
  defaultCommentsOpen?: boolean;
  canFollow?: boolean;
  isFollowing?: boolean;
  isTogglingFollow?: boolean;
  onToggleFollow?: (authorId: string) => void;
}

/** Exibe um post da comunidade no estilo feed com interações de curtida, comentário e compartilhamento. */
export function PostCard({
  post,
  isAuthenticated = false,
  defaultCommentsOpen = false,
  canFollow = false,
  isFollowing = false,
  isTogglingFollow = false,
  onToggleFollow,
}: PostCardProps) {
  const isPrivate = post.visibility === 'PRIVATE';
  const [isCommentsOpen, setIsCommentsOpen] = useState(defaultCommentsOpen);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const {
    likedByMe,
    likesCount,
    isPending: isLikePending,
    error: likeError,
    toggleLike,
  } = usePostLike({
    postId: post.id,
    initialLikedByMe: post.likedByMe,
    initialLikesCount: post.likesCount,
    isAuthenticated,
    onUnauthenticated: () => {
      setAuthNotice('Entre na sua conta para curtir posts.');
    },
  });

  useEffect(() => {
    setCommentsCount(post.commentsCount);
  }, [post.commentsCount]);

  useEffect(() => {
    if (shareStatus === 'idle') {
      return;
    }

    const timer = window.setTimeout(() => {
      setShareStatus('idle');
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [shareStatus]);

  async function handleCopyShareLink() {
    const shareUrl = `${window.location.origin}/posts/${post.id}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const input = document.createElement('input');
        input.value = shareUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setShareStatus('copied');
    } catch {
      setShareStatus('error');
    }
  }

  return (
    <Card surface="dark" padding="none" className="overflow-hidden">
      <div className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <UserAvatar name={post.author.name} size="md" tone="subtle" />
            <div className="min-w-0">
              <p className="truncate text-body-sm font-bold text-ink-on-dark">
                {post.author.name}
              </p>
              <Link
                href={`/posts/${post.id}`}
                className="inline-block text-caption text-ink-on-dark-subtle no-underline transition-colors hover:text-accent hover:underline"
              >
                <time dateTime={post.createdAt}>
                  {formatDatePtBr(post.createdAt)}
                </time>
              </Link>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {canFollow && onToggleFollow && (
              <Button
                variant={isFollowing ? 'outline' : 'secondary'}
                size="sm"
                disabled={isTogglingFollow}
                aria-pressed={isFollowing}
                onClick={() => onToggleFollow(post.authorId)}
                className="h-7 px-2.5"
              >
                {isFollowing ? (
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isFollowing ? 'Seguindo' : 'Seguir'}</span>
              </Button>
            )}

            {isPrivate && (
              <Badge variant="warning">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{PostVisibilityLabels[post.visibility]}</span>
              </Badge>
            )}
          </div>
        </div>

        <p className="whitespace-pre-wrap break-words text-body leading-relaxed text-ink-on-dark">
          {post.content}
        </p>
      </div>

      {post.photos.length > 0 && (
        <div
          className={cn(
            'grid gap-1 border-y border-border-dark bg-surface-recessed',
            post.photos.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2',
          )}
        >
          {post.photos.map((photo, index) => (
            <div key={photo.id} className="overflow-hidden bg-surface-recessed">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.url}
                alt={`Foto ${index + 1} do post de ${post.author.name}`}
                className={cn(
                  'w-full object-cover',
                  post.photos.length === 1 ? 'max-h-[420px]' : 'h-60',
                )}
              />
            </div>
          ))}
        </div>
      )}

      {post.linkedListing && (
        <div className="p-4 sm:px-5">
          <Link
            href={`/listings/${post.linkedListing.id}`}
            className="group flex items-center justify-between gap-4 rounded-md border border-border-dark bg-surface-recessed p-3.5 no-underline transition-colors duration-150 hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border-dark bg-surface-elevated text-accent">
                <Tag className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-body-sm font-bold text-ink-on-dark group-hover:text-accent">
                    {post.linkedListing.cardName}
                  </span>
                  <Badge variant="neutral">
                    {OrderStatusLabels[post.linkedListing.status]}
                  </Badge>
                </div>
                <p className="mt-0.5 truncate text-caption text-ink-on-dark-muted">
                  {post.linkedListing.setName} ·{' '}
                  {ListingSaleTypeLabels[post.linkedListing.saleType]} ·{' '}
                  <strong className="text-ink-on-dark">
                    {formatBrlFromCents(
                      post.linkedListing.saleType === 'PROPOSTAS'
                        ? (post.linkedListing.startingPriceInCents ??
                            post.linkedListing.priceInCents)
                        : post.linkedListing.priceInCents,
                    )}
                  </strong>
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-accent">
              Ver anúncio
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </Link>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-dark px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isLikePending}
            aria-pressed={likedByMe}
            aria-label={likedByMe ? 'Remover curtida do post' : 'Curtir post'}
            onClick={() => {
              setAuthNotice(null);
              void toggleLike();
            }}
            className={cn(
              'h-8 px-2.5',
              likedByMe && 'bg-accent/10 text-accent hover:bg-accent/15',
            )}
          >
            <Heart
              className={cn('h-4 w-4', likedByMe && 'fill-current')}
              aria-hidden="true"
            />
            <span>{likesCount}</span>
            <span className="sr-only">curtidas</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={isCommentsOpen}
            aria-label="Alternar comentários do post"
            onClick={() => setIsCommentsOpen((prev) => !prev)}
            className={cn(
              'h-8 px-2.5',
              isCommentsOpen && 'bg-surface-hover text-ink-on-dark',
            )}
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>{commentsCount}</span>
            <span className="sr-only">comentários</span>
          </Button>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            void handleCopyShareLink();
          }}
          aria-label="Copiar link de compartilhamento do post"
          className="h-8 px-2.5"
        >
          {shareStatus === 'copied' ? (
            <>
              <Check className="h-4 w-4 text-accent" aria-hidden="true" />
              <span className="text-accent">Link copiado</span>
            </>
          ) : shareStatus === 'error' ? (
            <span className="text-semantic-error-soft">Não foi possível copiar</span>
          ) : (
            <>
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>Compartilhar</span>
            </>
          )}
        </Button>
      </div>

      {(likeError || authNotice) && (
        <div className="border-t border-border-dark bg-surface-recessed px-4 py-2 text-caption sm:px-5">
          {likeError && (
            <p role="alert" className="text-semantic-error-soft">
              {likeError}
            </p>
          )}
          {authNotice && (
            <p className="text-ink-on-dark-muted">
              {authNotice}{' '}
              <Link href="/entrar" className="font-semibold text-accent hover:underline">
                Entrar agora
              </Link>
            </p>
          )}
        </div>
      )}

      {isCommentsOpen && (
        <PostCommentsSection
          postId={post.id}
          isAuthenticated={isAuthenticated}
          onCommentAdded={() => setCommentsCount((prev) => prev + 1)}
        />
      )}
    </Card>
  );
}
