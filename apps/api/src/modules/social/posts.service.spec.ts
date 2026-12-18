import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { PostVisibility } from '@pokeshop/shared';
import {
  assertCanAccessPost,
  createPostComment,
  getPostDetails,
  likePost,
  listPostComments,
  listPosts,
  PostError,
  publishPost,
  unlikePost,
  validateAndExtractPostLinks,
} from './posts.service.js';
import type {
  PostsRepository,
  StoredPostComment,
  StoredPostRecord,
} from './posts.repository.js';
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
          likesCount: 0,
          commentsCount: 0,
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
      async likePost() {},
      async unlikePost() {},
      async countLikes() {
        return 0;
      },
      async findLikedPostIds() {
        return [];
      },
      async createComment(data) {
        const now = new Date();
        return {
          id: randomUUID(),
          postId: data.postId,
          authorId: data.authorId,
          content: data.content,
          createdAt: now,
          updatedAt: now,
          author: { id: data.authorId, name: 'Treinador' },
        };
      },
      async findCommentsByPostId() {
        return [];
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

  describe('Curtidas, comentários e leitura autorizada (Ticket 11)', () => {
    function createInMemoryPostsRepo(initialPosts: StoredPostRecord[]): PostsRepository {
      const posts = [...initialPosts];
      const likes = new Set<string>();
      const comments: StoredPostComment[] = [];

      const likeKey = (postId: string, userId: string) => `${postId}::${userId}`;

      const withCounts = (post: StoredPostRecord): StoredPostRecord => ({
        ...post,
        likesCount: Array.from(likes).filter((entry) =>
          entry.startsWith(`${post.id}::`)
        ).length,
        commentsCount: comments.filter((c) => c.postId === post.id).length,
      });

      return {
        async create(data) {
          const now = new Date();
          const created: StoredPostRecord = {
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
            photos: [],
            linkedListing: null,
            likesCount: 0,
            commentsCount: 0,
          };
          posts.push(created);
          return created;
        },
        async findById(postId) {
          const found = posts.find((p) => p.id === postId);
          return found ? withCounts(found) : null;
        },
        async findMany() {
          return posts.map(withCounts);
        },
        async findListingById() {
          return null;
        },
        async findPostMediaAccessContext() {
          return null;
        },
        async likePost(postId, userId) {
          likes.add(likeKey(postId, userId));
        },
        async unlikePost(postId, userId) {
          likes.delete(likeKey(postId, userId));
        },
        async countLikes(postId) {
          return Array.from(likes).filter((entry) =>
            entry.startsWith(`${postId}::`)
          ).length;
        },
        async findLikedPostIds(userId, postIds) {
          const requested = new Set(postIds);
          const result: string[] = [];
          for (const entry of likes) {
            const [postId, likerId] = entry.split('::');
            if (likerId === userId && requested.has(postId)) {
              result.push(postId);
            }
          }
          return result;
        },
        async createComment(data) {
          const now = new Date();
          const created: StoredPostComment = {
            id: randomUUID(),
            postId: data.postId,
            authorId: data.authorId,
            content: data.content,
            createdAt: now,
            updatedAt: now,
            author: { id: data.authorId, name: 'Colecionador' },
          };
          comments.push(created);
          return created;
        },
        async findCommentsByPostId(postId) {
          return comments.filter((c) => c.postId === postId);
        },
      };
    }

    function makeStoredPost(params: {
      authorId: string;
      visibility?: PostVisibility;
      authorProfileVisibility?: PostVisibility;
    }): StoredPostRecord {
      const now = new Date();
      return {
        id: randomUUID(),
        authorId: params.authorId,
        content: 'Carta rara da coleção',
        visibility: params.visibility ?? 'PUBLIC',
        linkedListingId: null,
        createdAt: now,
        updatedAt: now,
        author: {
          id: params.authorId,
          name: 'Autor',
          profileVisibility: params.authorProfileVisibility ?? 'PUBLIC',
        },
        photos: [],
        linkedListing: null,
        likesCount: 0,
        commentsCount: 0,
      };
    }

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

    it('likePost e unlikePost são idempotentes e atualizam contagem em post público', async () => {
      const authorId = randomUUID();
      const userId = randomUUID();
      const post = makeStoredPost({ authorId });
      const repo = createInMemoryPostsRepo([post]);

      const firstLike = await likePost(post.id, userId, repo);
      assert.deepEqual(firstLike, {
        postId: post.id,
        likedByMe: true,
        likesCount: 1,
      });

      const duplicateLike = await likePost(post.id, userId, repo);
      assert.deepEqual(duplicateLike, {
        postId: post.id,
        likedByMe: true,
        likesCount: 1,
      });

      const details = await getPostDetails(post.id, userId, repo, stubS3);
      assert.equal(details.likesCount, 1);
      assert.equal(details.likedByMe, true);

      const listed = await listPosts({}, userId, repo, stubS3);
      assert.equal(listed[0].likedByMe, true);

      const firstUnlike = await unlikePost(post.id, userId, repo);
      assert.deepEqual(firstUnlike, {
        postId: post.id,
        likedByMe: false,
        likesCount: 0,
      });

      const duplicateUnlike = await unlikePost(post.id, userId, repo);
      assert.deepEqual(duplicateUnlike, {
        postId: post.id,
        likedByMe: false,
        likesCount: 0,
      });
    });

    it('likePost e unlikePost retornam 404 para post inexistente e 403 para post/perfil privado de terceiro', async () => {
      const authorId = randomUUID();
      const otherUserId = randomUUID();
      const privatePost = makeStoredPost({ authorId, visibility: 'PRIVATE' });
      const privateProfilePost = makeStoredPost({
        authorId,
        visibility: 'PUBLIC',
        authorProfileVisibility: 'PRIVATE',
      });
      const repo = createInMemoryPostsRepo([privatePost, privateProfilePost]);

      await assert.rejects(
        () => likePost(randomUUID(), otherUserId, repo),
        (err: unknown) => err instanceof PostError && err.statusCode === 404
      );

      await assert.rejects(
        () => likePost(privatePost.id, otherUserId, repo),
        (err: unknown) => err instanceof PostError && err.statusCode === 403
      );

      await assert.rejects(
        () => unlikePost(privateProfilePost.id, otherUserId, repo),
        (err: unknown) => err instanceof PostError && err.statusCode === 403
      );

      const selfLike = await likePost(privatePost.id, authorId, repo);
      assert.equal(selfLike.likedByMe, true);
      assert.equal(selfLike.likesCount, 1);
    });

    it('createPostComment e listPostComments validam texto, autorização e retornam em ordem cronológica', async () => {
      const authorId = randomUUID();
      const readerId = randomUUID();
      const publicPost = makeStoredPost({ authorId });
      const privatePost = makeStoredPost({ authorId, visibility: 'PRIVATE' });
      const repo = createInMemoryPostsRepo([publicPost, privatePost]);

      await assert.rejects(
        () =>
          createPostComment(publicPost.id, readerId, { content: '   ' }, repo),
        (err: unknown) => err instanceof PostError && err.statusCode === 400
      );

      await assert.rejects(
        () =>
          createPostComment(
            privatePost.id,
            readerId,
            { content: 'Tentando comentar no privado' },
            repo
          ),
        (err: unknown) => err instanceof PostError && err.statusCode === 403
      );

      await assert.rejects(
        () => listPostComments(privatePost.id, null, repo),
        (err: unknown) => err instanceof PostError && err.statusCode === 403
      );

      await assert.rejects(
        () => listPostComments(randomUUID(), null, repo),
        (err: unknown) => err instanceof PostError && err.statusCode === 404
      );

      const c1 = await createPostComment(
        publicPost.id,
        readerId,
        { content: 'Carta linda!' },
        repo
      );
      const c2 = await createPostComment(
        publicPost.id,
        authorId,
        { content: 'Obrigado!' },
        repo
      );

      const list = await listPostComments(publicPost.id, null, repo);
      assert.deepEqual(
        list.map((c) => c.id),
        [c1.id, c2.id]
      );
    });
  });
});
