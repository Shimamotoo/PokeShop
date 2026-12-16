import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  assertCanAccessPost,
  PostError,
  publishPost,
  validateAndExtractPostLinks,
} from './posts.service.js';
import type { PostsRepository, StoredPostRecord } from './posts.repository.js';
import type { S3StorageProvider } from '../listings/s3-storage.provider.js';

describe('Serviço de posts sociais (regras puras e validações)', () => {
  describe('validateAndExtractPostLinks', () => {
    it('retorna array vazio quando não há links nem linkedListingId', () => {
      const result = validateAndExtractPostLinks(
        'Abri um booster de Evoluções em Paldea hoje!',
        null
      );
      assert.deepEqual(result, []);
    });

    it('aceita link relativo interno /listings/<uuid> no texto', () => {
      const listingId = randomUUID();
      const result = validateAndExtractPostLinks(
        `Coloquei meu Charizard à venda aqui: /listings/${listingId}`,
        null
      );
      assert.deepEqual(result, [listingId]);
    });

    it('aceita links absolutos internos permitidos e deduplica com linkedListingId', () => {
      const listingIdA = randomUUID();
      const listingIdB = randomUUID();

      const result = validateAndExtractPostLinks(
        `Confira http://localhost:3000/listings/${listingIdA} e também https://pokeshop.com.br/listings/${listingIdB}`,
        listingIdA
      );

      assert.deepEqual(result, [listingIdA, listingIdB]);
    });

    it('rejeita URLs externas (http://, https:// e www.) com PostError 400', () => {
      const listingId = randomUUID();

      for (const externalText of [
        'Compre na minha loja externa https://mercadolivre.com.br/carta',
        `Clone suspeito http://evil.example/listings/${listingId}`,
        'Acesse www.google.com para mais detalhes',
      ]) {
        assert.throws(
          () => validateAndExtractPostLinks(externalText, null),
          (error: unknown) =>
            error instanceof PostError && error.statusCode === 400
        );
      }
    });

    it('rejeita link interno que não aponta para /listings/<uuid> válido', () => {
      for (const invalidInternalText of [
        'Veja https://pokeshop.com.br/termos',
        'Link quebrado https://pokeshop.com.br/listings/nao-e-um-uuid',
      ]) {
        assert.throws(
          () => validateAndExtractPostLinks(invalidInternalText, null),
          (error: unknown) =>
            error instanceof PostError && error.statusCode === 400
        );
      }
    });
  });

  describe('assertCanAccessPost', () => {
    const authorId = randomUUID();
    const otherUserId = randomUUID();

    it('permite leitura de post PUBLIC para visitante anônimo e outro usuário', () => {
      assert.doesNotThrow(() =>
        assertCanAccessPost({ authorId, visibility: 'PUBLIC' }, null)
      );
      assert.doesNotThrow(() =>
        assertCanAccessPost({ authorId, visibility: 'PUBLIC' }, otherUserId)
      );
    });

    it('permite leitura de post PRIVATE apenas para o próprio autor', () => {
      assert.doesNotThrow(() =>
        assertCanAccessPost({ authorId, visibility: 'PRIVATE' }, authorId)
      );
    });

    it('nega leitura de post PRIVATE com PostError 403 para visitante e outro usuário', () => {
      assert.throws(
        () => assertCanAccessPost({ authorId, visibility: 'PRIVATE' }, null),
        (error: unknown) =>
          error instanceof PostError && error.statusCode === 403
      );

      assert.throws(
        () =>
          assertCanAccessPost({ authorId, visibility: 'PRIVATE' }, otherUserId),
        (error: unknown) =>
          error instanceof PostError && error.statusCode === 403
      );
    });

    it('nega leitura de post PUBLIC quando o perfil do autor é PRIVATE (exceto para o próprio autor)', () => {
      assert.doesNotThrow(() =>
        assertCanAccessPost(
          {
            authorId,
            visibility: 'PUBLIC',
            authorProfileVisibility: 'PRIVATE',
          },
          authorId
        )
      );

      assert.throws(
        () =>
          assertCanAccessPost(
            {
              authorId,
              visibility: 'PUBLIC',
              authorProfileVisibility: 'PRIVATE',
            },
            null
          ),
        (error: unknown) =>
          error instanceof PostError && error.statusCode === 403
      );

      assert.throws(
        () =>
          assertCanAccessPost(
            {
              authorId,
              visibility: 'PUBLIC',
              authorProfileVisibility: 'PRIVATE',
            },
            otherUserId
          ),
        (error: unknown) =>
          error instanceof PostError && error.statusCode === 403
      );
    });
  });

  describe('publishPost (validação de fotos e anti-IDOR)', () => {
    const stubRepo: PostsRepository = {
      async create(data): Promise<StoredPostRecord> {
        const now = new Date();
        return {
          id: randomUUID(),
          authorId: data.authorId,
          content: data.content,
          visibility: data.visibility,
          linkedListingId: data.linkedListingId,
          createdAt: now,
          updatedAt: now,
          author: {
            id: data.authorId,
            name: 'Treinador',
            profileVisibility: 'PUBLIC',
          },
          photos: data.photoKeys.map((s3Key, index) => ({
            id: randomUUID(),
            s3Key,
            orderIndex: index,
          })),
          linkedListing: null,
        };
      },
      async findById() {
        return null;
      },
      async findMany() {
        return [];
      },
      async findListingById() {
        return null;
      },
      async findPostMediaAccessContext() {
        return null;
      },
    };

    const stubS3: S3StorageProvider = {
      async createPresignedUploadUrl(input) {
        return {
          s3Key: `posts/${input.sellerId}/${input.fileName}`,
          uploadUrl: 'https://s3-fake.pokeshop.test/upload',
          expiresIn: 900,
        };
      },
      async createPresignedDownloadUrl(s3Key) {
        return {
          s3Key,
          downloadUrl: `https://s3-fake.pokeshop.test/download/${encodeURIComponent(s3Key)}`,
          expiresIn: 900,
        };
      },
    };

    it('rejeita mais de 4 fotos por post', async () => {
      const authorId = randomUUID();
      await assert.rejects(
        () =>
          publishPost(
            authorId,
            {
              content: 'Post com excesso de fotos',
              visibility: 'PUBLIC',
              photoKeys: [1, 2, 3, 4, 5].map(
                (i) => `posts/${authorId}/foto-${i}.jpg`
              ),
            },
            stubRepo,
            stubS3
          ),
        (error: unknown) =>
          error instanceof PostError && error.statusCode === 400
      );
    });

    it('rejeita photoKey que pertence a outro usuário (anti-IDOR)', async () => {
      const authorId = randomUUID();
      const otherUserId = randomUUID();
      await assert.rejects(
        () =>
          publishPost(
            authorId,
            {
              content: 'Tentando anexar mídia alheia',
              visibility: 'PUBLIC',
              photoKeys: [`posts/${otherUserId}/segredo.png`],
            },
            stubRepo,
            stubS3
          ),
        (error: unknown) =>
          error instanceof PostError && error.statusCode === 400
      );
    });
  });
});
