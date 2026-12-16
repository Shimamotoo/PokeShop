import { z } from 'zod';
import { listPostsResponseSchema, postVisibilitySchema } from './post.schema.js';

export const profileVisibilitySchema = postVisibilitySchema;
export type ProfileVisibility = z.infer<typeof profileVisibilitySchema>;

export const updateProfileVisibilitySchema = z.object({
  profileVisibility: profileVisibilitySchema,
});

export type UpdateProfileVisibilityInput = z.infer<typeof updateProfileVisibilitySchema>;

export const collectorProfileSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  profileVisibility: profileVisibilitySchema,
  followersCount: z.number().int().nonnegative(),
  followingCount: z.number().int().nonnegative(),
  isFollowing: z.boolean(),
  isOwnProfile: z.boolean(),
});

export type CollectorProfileView = z.infer<typeof collectorProfileSchema>;

export const listCollectorsResponseSchema = z.object({
  items: z.array(collectorProfileSchema),
});

export type ListCollectorsResponse = z.infer<typeof listCollectorsResponseSchema>;

export const followActionResponseSchema = z.object({
  followingId: z.string().uuid(),
  isFollowing: z.boolean(),
  followersCount: z.number().int().nonnegative(),
});

export type FollowActionResponse = z.infer<typeof followActionResponseSchema>;

export const feedResponseSchema = listPostsResponseSchema;
export type FeedResponse = z.infer<typeof feedResponseSchema>;
