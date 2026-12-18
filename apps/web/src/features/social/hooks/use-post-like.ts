'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PostLikeResponse } from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';

export interface UsePostLikeParams {
  postId: string;
  initialLikedByMe: boolean;
  initialLikesCount: number;
  isAuthenticated: boolean;
  onUnauthenticated?: () => void;
}

export interface UsePostLikeResult {
  likedByMe: boolean;
  likesCount: number;
  isPending: boolean;
  error: string | null;
  toggleLike: () => Promise<void>;
}

export function usePostLike({
  postId,
  initialLikedByMe,
  initialLikesCount,
  isAuthenticated,
  onUnauthenticated,
}: UsePostLikeParams): UsePostLikeResult {
  const [likedByMe, setLikedByMe] = useState(initialLikedByMe);
  const [likesCount, setLikesCount] = useState(initialLikesCount);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLikedByMe(initialLikedByMe);
  }, [initialLikedByMe]);

  useEffect(() => {
    setLikesCount(initialLikesCount);
  }, [initialLikesCount]);

  const toggleLike = useCallback(async () => {
    if (!isAuthenticated) {
      onUnauthenticated?.();
      return;
    }

    if (isPending) {
      return;
    }

    const previousLiked = likedByMe;
    const previousCount = likesCount;
    const nextLiked = !previousLiked;
    const nextCount = Math.max(0, previousCount + (nextLiked ? 1 : -1));

    setError(null);
    setIsPending(true);
    setLikedByMe(nextLiked);
    setLikesCount(nextCount);

    try {
      const response = await apiClient<PostLikeResponse>(
        `/posts/${encodeURIComponent(postId)}/likes`,
        { method: nextLiked ? 'POST' : 'DELETE' },
      );
      setLikedByMe(response.likedByMe);
      setLikesCount(response.likesCount);
    } catch (err) {
      setLikedByMe(previousLiked);
      setLikesCount(previousCount);
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar a curtida.',
      );
    } finally {
      setIsPending(false);
    }
  }, [postId, likedByMe, likesCount, isPending, isAuthenticated, onUnauthenticated]);

  return {
    likedByMe,
    likesCount,
    isPending,
    error,
    toggleLike,
  };
}
