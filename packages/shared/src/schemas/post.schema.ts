import { z } from 'zod';
import {
  listingSaleTypeSchema,
  listingStatusSchema,
} from './listing.schema.js';

export const MIN_POST_PHOTOS = 0;
export const MAX_POST_PHOTOS = 4;
export const MAX_POST_CONTENT_LENGTH = 2000;
export const MAX_POST_COMMENT_LENGTH = 1000;

export const postVisibilitySchema = z.enum(['PUBLIC', 'PRIVATE']);
export type PostVisibility = z.infer<typeof postVisibilitySchema>;

export const PostVisibilityLabels: Record<PostVisibility, string> = {
  PUBLIC: 'Público',
  PRIVATE: 'Privado',
};

export const createPostSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'O conteúdo do post é obrigatório.')
    .max(MAX_POST_CONTENT_LENGTH, 'O post não pode exceder 2000 caracteres.'),
  visibility: postVisibilitySchema.default('PUBLIC'),
  linkedListingId: z
    .string()
    .uuid('ID do anúncio vinculado inválido.')
    .optional()
    .nullable(),
  photoKeys: z
    .array(z.string().trim().min(1, 'Chave S3 da foto é obrigatória.'))
    .max(MAX_POST_PHOTOS, 'Máximo de 4 fotos permitidas por post.')
    .default([]),
});

export type CreatePostInput = z.infer<typeof createPostSchema>;

export const postPhotoSchema = z.object({
  id: z.string().uuid(),
  s3Key: z.string(),
  url: z.string().url(),
  orderIndex: z.number().int(),
});

export type PostPhotoView = z.infer<typeof postPhotoSchema>;

export const postAuthorSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
});

export const postLinkedListingSchema = z.object({
  id: z.string().uuid(),
  cardName: z.string(),
  setName: z.string(),
  saleType: listingSaleTypeSchema,
  priceInCents: z.number().int(),
  startingPriceInCents: z.number().int().nullable(),
  status: listingStatusSchema,
});

export type PostLinkedListingView = z.infer<typeof postLinkedListingSchema>;

export const postResponseSchema = z.object({
  id: z.string().uuid(),
  authorId: z.string().uuid(),
  content: z.string(),
  visibility: postVisibilitySchema,
  linkedListingId: z.string().uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  author: postAuthorSchema,
  photos: z.array(postPhotoSchema),
  linkedListing: postLinkedListingSchema.nullable(),
  likesCount: z.number().int().nonnegative(),
  commentsCount: z.number().int().nonnegative(),
  likedByMe: z.boolean(),
});

export type PostView = z.infer<typeof postResponseSchema>;

export const postLikeResponseSchema = z.object({
  postId: z.string().uuid(),
  likedByMe: z.boolean(),
  likesCount: z.number().int().nonnegative(),
});

export type PostLikeResponse = z.infer<typeof postLikeResponseSchema>;

export const createPostCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'O comentário não pode ficar vazio.')
    .max(
      MAX_POST_COMMENT_LENGTH,
      'O comentário não pode exceder 1000 caracteres.'
    ),
});

export type CreatePostCommentInput = z.infer<typeof createPostCommentSchema>;

export const postCommentResponseSchema = z.object({
  id: z.string().uuid(),
  postId: z.string().uuid(),
  authorId: z.string().uuid(),
  content: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  author: postAuthorSchema,
});

export type PostCommentView = z.infer<typeof postCommentResponseSchema>;

export const listPostCommentsResponseSchema = z.object({
  items: z.array(postCommentResponseSchema),
});

export type ListPostCommentsResponse = z.infer<
  typeof listPostCommentsResponseSchema
>;

export const listPostsQuerySchema = z.object({
  authorId: z.string().uuid().optional(),
  mine: z.enum(['true', 'false']).optional(),
});

export type ListPostsQuery = z.infer<typeof listPostsQuerySchema>;

export const listPostsResponseSchema = z.object({
  items: z.array(postResponseSchema),
});

export type ListPostsResponse = z.infer<typeof listPostsResponseSchema>;
