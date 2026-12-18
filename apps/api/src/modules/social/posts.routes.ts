import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  createPostCommentSchema,
  createPostSchema,
  listPostCommentsResponseSchema,
  listPostsQuerySchema,
  listPostsResponseSchema,
  postCommentResponseSchema,
  postLikeResponseSchema,
  postResponseSchema,
  presignDownloadResponseSchema,
  presignUploadRequestSchema,
  presignUploadResponseSchema,
} from '@pokeshop/shared';
import { z } from 'zod';
import type { AppJwtPayload } from '../../plugins/auth.plugin.js';
import {
  createS3StorageProvider,
  type S3StorageProvider,
} from '../listings/s3-storage.provider.js';
import {
  createPrismaPostsRepository,
  type PostsRepository,
} from './posts.repository.js';
import {
  authorizeAndSignPostMediaRead,
  createPostComment,
  getPostDetails,
  likePost,
  listPostComments,
  listPosts,
  PostError,
  publishPost,
  requestPostPhotoUploadPresign,
  unlikePost,
} from './posts.service.js';

export type PostsRoutesOptions = {
  postsRepository?: PostsRepository;
  s3Storage?: S3StorageProvider;
};

const errorResponseSchema = z.object({
  message: z.string(),
});

async function resolveOptionalUserId(
  request: FastifyRequest
): Promise<string | null> {
  if (!request.headers.authorization) {
    return null;
  }

  try {
    const payload = await request.jwtVerify<AppJwtPayload>();
    return payload.purpose === 'session' ? payload.sub : null;
  } catch {
    return null;
  }
}

export const postsRoutes: FastifyPluginAsyncZod<PostsRoutesOptions> = async (
  fastify,
  options
) => {
  const repository =
    options.postsRepository ?? createPrismaPostsRepository(fastify.prisma);
  const s3Storage = options.s3Storage ?? createS3StorageProvider();

  fastify.post(
    '/posts/media/presign-upload',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: presignUploadRequestSchema,
        response: {
          201: presignUploadResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const result = await requestPostPhotoUploadPresign(
          request.user.sub,
          request.body,
          s3Storage
        );
        return reply.code(201).send(result);
      } catch (error) {
        if (error instanceof PostError && error.statusCode === 400) {
          return reply.code(400).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.get(
    '/posts/media/presign-download',
    {
      schema: {
        querystring: z.object({
          s3Key: z.string().trim().min(1, 'Chave S3 é obrigatória.'),
        }),
        response: {
          200: presignDownloadResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const requesterUserId = await resolveOptionalUserId(request);

      try {
        const signed = await authorizeAndSignPostMediaRead(
          request.query.s3Key,
          requesterUserId,
          repository,
          s3Storage
        );
        return reply.code(200).send(signed);
      } catch (error) {
        if (
          error instanceof PostError &&
          (error.statusCode === 403 || error.statusCode === 404)
        ) {
          return reply.code(error.statusCode).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.post(
    '/posts',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: createPostSchema,
        response: {
          201: postResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const created = await publishPost(
          request.user.sub,
          request.body,
          repository,
          s3Storage
        );
        return reply.code(201).send(created);
      } catch (error) {
        if (
          error instanceof PostError &&
          (error.statusCode === 400 ||
            error.statusCode === 403 ||
            error.statusCode === 404)
        ) {
          return reply.code(error.statusCode).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.get(
    '/posts',
    {
      schema: {
        querystring: listPostsQuerySchema,
        response: {
          200: listPostsResponseSchema,
          401: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const requesterUserId = await resolveOptionalUserId(request);

      try {
        const items = await listPosts(
          request.query,
          requesterUserId,
          repository,
          s3Storage
        );
        return reply.code(200).send({ items });
      } catch (error) {
        if (error instanceof PostError && error.statusCode === 401) {
          return reply.code(401).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.get(
    '/posts/:id',
    {
      schema: {
        params: z.object({ id: z.string().uuid('ID do post inválido.') }),
        response: {
          200: postResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const requesterUserId = await resolveOptionalUserId(request);

      try {
        const post = await getPostDetails(
          request.params.id,
          requesterUserId,
          repository,
          s3Storage
        );
        return reply.code(200).send(post);
      } catch (error) {
        if (
          error instanceof PostError &&
          (error.statusCode === 403 || error.statusCode === 404)
        ) {
          return reply.code(error.statusCode).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.post(
    '/posts/:id/likes',
    {
      preHandler: [fastify.authenticate],
      schema: {
        params: z.object({ id: z.string().uuid('ID do post inválido.') }),
        response: {
          200: postLikeResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const result = await likePost(
          request.params.id,
          request.user.sub,
          repository
        );
        return reply.code(200).send(result);
      } catch (error) {
        if (
          error instanceof PostError &&
          (error.statusCode === 403 || error.statusCode === 404)
        ) {
          return reply.code(error.statusCode).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.delete(
    '/posts/:id/likes',
    {
      preHandler: [fastify.authenticate],
      schema: {
        params: z.object({ id: z.string().uuid('ID do post inválido.') }),
        response: {
          200: postLikeResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const result = await unlikePost(
          request.params.id,
          request.user.sub,
          repository
        );
        return reply.code(200).send(result);
      } catch (error) {
        if (
          error instanceof PostError &&
          (error.statusCode === 403 || error.statusCode === 404)
        ) {
          return reply.code(error.statusCode).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.get(
    '/posts/:id/comments',
    {
      schema: {
        params: z.object({ id: z.string().uuid('ID do post inválido.') }),
        response: {
          200: listPostCommentsResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const requesterUserId = await resolveOptionalUserId(request);

      try {
        const items = await listPostComments(
          request.params.id,
          requesterUserId,
          repository
        );
        return reply.code(200).send({ items });
      } catch (error) {
        if (
          error instanceof PostError &&
          (error.statusCode === 403 || error.statusCode === 404)
        ) {
          return reply.code(error.statusCode).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.post(
    '/posts/:id/comments',
    {
      preHandler: [fastify.authenticate],
      schema: {
        params: z.object({ id: z.string().uuid('ID do post inválido.') }),
        body: createPostCommentSchema,
        response: {
          201: postCommentResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const created = await createPostComment(
          request.params.id,
          request.user.sub,
          request.body,
          repository
        );
        return reply.code(201).send(created);
      } catch (error) {
        if (
          error instanceof PostError &&
          (error.statusCode === 400 ||
            error.statusCode === 403 ||
            error.statusCode === 404)
        ) {
          return reply.code(error.statusCode).send({ message: error.message });
        }
        throw error;
      }
    }
  );
};
