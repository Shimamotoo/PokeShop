import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  collectorProfileSchema,
  feedResponseSchema,
  followActionResponseSchema,
  listCollectorsResponseSchema,
  updateProfileVisibilitySchema,
} from '@pokeshop/shared';
import { z } from 'zod';
import type { AppJwtPayload } from '../../plugins/auth.plugin.js';
import {
  createS3StorageProvider,
  type S3StorageProvider,
} from '../listings/s3-storage.provider.js';
import {
  createPrismaSocialRepository,
  type SocialRepository,
} from './social.repository.js';
import {
  followCollector,
  getCollectorProfile,
  getFollowingFeed,
  listCollectors,
  SocialError,
  unfollowCollector,
  updateMyProfileVisibility,
} from './social.service.js';

export type SocialRoutesOptions = {
  socialRepository?: SocialRepository;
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

export const socialRoutes: FastifyPluginAsyncZod<SocialRoutesOptions> = async (
  fastify,
  options
) => {
  const repository =
    options.socialRepository ?? createPrismaSocialRepository(fastify.prisma);
  const s3Storage = options.s3Storage ?? createS3StorageProvider();

  fastify.patch(
    '/profiles/me/visibility',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: updateProfileVisibilitySchema,
        response: {
          200: collectorProfileSchema,
          401: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const updated = await updateMyProfileVisibility(
          request.user.sub,
          request.body.profileVisibility,
          repository
        );
        return reply.code(200).send(updated);
      } catch (error) {
        if (error instanceof SocialError && error.statusCode === 404) {
          return reply.code(404).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.get(
    '/profiles',
    {
      schema: {
        response: {
          200: listCollectorsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const requesterUserId = await resolveOptionalUserId(request);
      const items = await listCollectors(requesterUserId, repository);
      return reply.code(200).send({ items });
    }
  );

  fastify.get(
    '/profiles/:id',
    {
      schema: {
        params: z.object({ id: z.string().uuid('ID de perfil inválido.') }),
        response: {
          200: collectorProfileSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const requesterUserId = await resolveOptionalUserId(request);
      try {
        const profile = await getCollectorProfile(
          request.params.id,
          requesterUserId,
          repository
        );
        return reply.code(200).send(profile);
      } catch (error) {
        if (error instanceof SocialError && error.statusCode === 404) {
          return reply.code(404).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.post(
    '/profiles/:id/follow',
    {
      preHandler: [fastify.authenticate],
      schema: {
        params: z.object({ id: z.string().uuid('ID de perfil inválido.') }),
        response: {
          200: followActionResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const result = await followCollector(
          request.user.sub,
          request.params.id,
          repository
        );
        return reply.code(200).send(result);
      } catch (error) {
        if (
          error instanceof SocialError &&
          (error.statusCode === 400 || error.statusCode === 404)
        ) {
          return reply.code(error.statusCode).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.delete(
    '/profiles/:id/follow',
    {
      preHandler: [fastify.authenticate],
      schema: {
        params: z.object({ id: z.string().uuid('ID de perfil inválido.') }),
        response: {
          200: followActionResponseSchema,
          401: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      try {
        const result = await unfollowCollector(
          request.user.sub,
          request.params.id,
          repository
        );
        return reply.code(200).send(result);
      } catch (error) {
        if (error instanceof SocialError && error.statusCode === 404) {
          return reply.code(404).send({ message: error.message });
        }
        throw error;
      }
    }
  );

  fastify.get(
    '/feed',
    {
      preHandler: [fastify.authenticate],
      schema: {
        response: {
          200: feedResponseSchema,
          401: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const items = await getFollowingFeed(
        request.user.sub,
        repository,
        s3Storage
      );
      return reply.code(200).send({ items });
    }
  );
};
