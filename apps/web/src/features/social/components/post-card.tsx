'use client';

import Link from 'next/link';
import { ArrowUpRight, Globe, Lock, Tag, UserCheck, UserPlus } from 'lucide-react';
import {
  ListingSaleTypeLabels,
  OrderStatusLabels,
  PostVisibilityLabels,
  type PostView,
} from '@pokeshop/shared';
import { Badge, Button, Card } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatBrlFromCents, formatDatePtBr } from '@/lib/format';
import { UserAvatar } from './user-avatar';

export interface PostCardProps {
  post: PostView;
  canFollow?: boolean;
  isFollowing?: boolean;
  isTogglingFollow?: boolean;
  onToggleFollow?: (authorId: string) => void;
}

/** Exibe um post da comunidade no estilo feed com avatar, visibilidade, fotos e anúncio interno. */
export function PostCard({
  post,
  canFollow = false,
  isFollowing = false,
  isTogglingFollow = false,
  onToggleFollow,
}: PostCardProps) {
  const isPrivate = post.visibility === 'PRIVATE';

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
              <time
                dateTime={post.createdAt}
                className="block text-caption text-ink-on-dark-subtle"
              >
                {formatDatePtBr(post.createdAt)}
              </time>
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

            <Badge variant={isPrivate ? 'warning' : 'neutral'}>
              {isPrivate ? (
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{PostVisibilityLabels[post.visibility]}</span>
            </Badge>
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
    </Card>
  );
}
