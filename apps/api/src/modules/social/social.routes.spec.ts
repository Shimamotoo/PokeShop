import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { ProfileVisibility } from '@pokeshop/shared';
import type {
  AuthUserRepository,
  CreateUserRecordInput,
  StoredUserRecord,
} from '../auth/auth.service.js';
import type { S3StorageProvider } from '../listings/s3-storage.provider.js';
import type {
  PostMediaAccessContext,
  PostsRepository,
  StoredPostRecord,
} from './posts.repository.js';
import type {
  SocialRepository,
  StoredCollectorProfile,
} from './social.repository.js';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5433/pokeshop_test?schema=public';

process.env.DATABASE_URL = TEST_DATABASE_URL;

function formatBirthDateForAge(yearsOld: number): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() - yearsOld);
  return date.toISOString().slice(0, 10);
}

describe('Rotas HTTP de rede social e feed (/profiles e /feed)', () => {
  let app: FastifyInstance;
  let signedDownloads: string[];
  let usePostgresTestDb = false;

  type InMemoryUser = StoredUserRecord & {
    profileVisibility: ProfileVisibility;
  };

  const testUsers: InMemoryUser[] = [];
  const testPosts: StoredPostRecord[] = [];
  const testFollows = new Set<string>();

  const followKey = (followerId: string, followingId: string) =>
    `${followerId}::${followingId}`;

  const fakeS3Storage: S3StorageProvider = {
    async createPresignedUploadUrl(input) {
      const prefix = input.prefix ?? 'posts';
      const s3Key = `${prefix}/${input.sellerId}/${randomUUID()}-${input.fileName}`;
      return {
        s3Key,
        uploadUrl: `https://s3-fake.pokeshop.test/upload/${encodeURIComponent(s3Key)}?expires=900`,
        expiresIn: 900,
      };
    },
    async createPresignedDownloadUrl(s3Key) {
      signedDownloads.push(s3Key);
      return {
        s3Key,
        downloadUrl: `https://s3-fake.pokeshop.test/download/${encodeURIComponent(s3Key)}?expires=900`,
        expiresIn: 900,
      };
    },
  };

  const fallbackAuthRepo: AuthUserRepository = {
    async findByEmail(email) {
      return testUsers.find((u) => u.email === email) ?? null;
    },
    async findById(id) {
      return testUsers.find((u) => u.id === id) ?? null;
    },
    async findByGoogleId(googleId) {
      return testUsers.find((u) => u.googleId === googleId) ?? null;
    },
    async create(data: CreateUserRecordInput) {
      const created: InMemoryUser = {
        id: randomUUID(),
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash ?? null,
        birthDate: data.birthDate,
        termsAcceptedAt: data.termsAcceptedAt,
        googleId: data.googleId ?? null,
        role: 'USER',
        isBanned: false,
        profileVisibility: 'PUBLIC',
      };
      testUsers.push(created);
      return created;
    },
    async linkGoogleId(userId, googleId) {
      const user = testUsers.find((u) => u.id === userId);
      if (!user) throw new Error('User not found');
      user.googleId = googleId;
      return user;
    },
  };

  const fallbackPostsRepo: PostsRepository = {
    async create(data) {
      const author = testUsers.find((u) => u.id === data.authorId);
      if (!author) throw new Error('Author not found');

      const now = new Date();
      const record: StoredPostRecord = {
        id: randomUUID(),
        authorId: data.authorId,
        content: data.content,
        visibility: data.visibility,
        linkedListingId: data.linkedListingId,
        createdAt: now,
        updatedAt: now,
        author: {
          id: author.id,
          name: author.name,
          profileVisibility: author.profileVisibility,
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
      testPosts.unshift(record);
      return record;
    },
    async findById(postId) {
      const post = testPosts.find((p) => p.id === postId);
      if (!post) return null;
      const author = testUsers.find((u) => u.id === post.authorId);
      return {
        ...post,
        author: {
          ...post.author,
          profileVisibility: author?.profileVisibility ?? post.author.profileVisibility,
        },
      };
    },
    async findMany(filter) {
      return testPosts
        .map((post) => {
          const author = testUsers.find((u) => u.id === post.authorId);
          return {
            ...post,
            author: {
              ...post.author,
              profileVisibility:
                author?.profileVisibility ?? post.author.profileVisibility,
            },
          };
        })
        .filter((p) => {
          if (filter.authorId && p.authorId !== filter.authorId) return false;
          if (
            filter.onlyPublic &&
            (p.visibility !== 'PUBLIC' || p.author.profileVisibility !== 'PUBLIC')
          ) {
            return false;
          }
          return true;
        });
    },
    async findListingById() {
      return null;
    },
    async findPostMediaAccessContext(
      s3Key
    ): Promise<PostMediaAccessContext | null> {
      for (const post of testPosts) {
        if (post.photos.some((photo) => photo.s3Key === s3Key)) {
          const author = testUsers.find((u) => u.id === post.authorId);
          return {
            s3Key,
            postId: post.id,
            authorId: post.authorId,
            visibility: post.visibility,
            authorProfileVisibility:
              author?.profileVisibility ?? post.author.profileVisibility,
          };
        }
      }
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
      const author = testUsers.find((u) => u.id === data.authorId);
      const now = new Date();
      return {
        id: randomUUID(),
        postId: data.postId,
        authorId: data.authorId,
        content: data.content,
        createdAt: now,
        updatedAt: now,
        author: {
          id: data.authorId,
          name: author?.name ?? 'Colecionador',
        },
      };
    },
    async findCommentsByPostId() {
      return [];
    },
  };

  function toCollectorProfile(user: InMemoryUser): StoredCollectorProfile {
    let followersCount = 0;
    let followingCount = 0;
    for (const entry of testFollows) {
      const [followerId, followingId] = entry.split('::');
      if (followingId === user.id) followersCount += 1;
      if (followerId === user.id) followingCount += 1;
    }

    return {
      id: user.id,
      name: user.name,
      profileVisibility: user.profileVisibility,
      isBanned: user.isBanned,
      followersCount,
      followingCount,
    };
  }

  const fallbackSocialRepo: SocialRepository = {
    async findProfileById(userId) {
      const user = testUsers.find((u) => u.id === userId);
      return user ? toCollectorProfile(user) : null;
    },
    async listActiveProfiles() {
      return testUsers.filter((u) => !u.isBanned).map(toCollectorProfile);
    },
    async updateProfileVisibility(userId, visibility) {
      const user = testUsers.find((u) => u.id === userId);
      if (!user) return null;
      user.profileVisibility = visibility;
      return toCollectorProfile(user);
    },
    async isFollowing(followerId, followingId) {
      return testFollows.has(followKey(followerId, followingId));
    },
    async findFollowingIds(followerId) {
      const ids: string[] = [];
      for (const entry of testFollows) {
        const [fId, targetId] = entry.split('::');
        if (fId === followerId) ids.push(targetId);
      }
      return ids;
    },
    async createFollow(followerId, followingId) {
      testFollows.add(followKey(followerId, followingId));
    },
    async deleteFollow(followerId, followingId) {
      testFollows.delete(followKey(followerId, followingId));
    },
    async countFollowers(userId) {
      let count = 0;
      for (const entry of testFollows) {
        const [, targetId] = entry.split('::');
        if (targetId === userId) count += 1;
      }
      return count;
    },
    async findFeedCandidatePosts(authorIds) {
      const allowed = new Set(authorIds);
      return testPosts
        .filter((post) => allowed.has(post.authorId))
        .map((post) => {
          const author = testUsers.find((u) => u.id === post.authorId);
          return {
            ...post,
            author: {
              ...post.author,
              profileVisibility:
                author?.profileVisibility ?? post.author.profileVisibility,
            },
          };
        });
    },
    async findLikedPostIds() {
      return [];
    },
  };

  before(async () => {
    signedDownloads = [];

    const [{ buildApp }, { prisma }] = await Promise.all([
      import('../../app.js'),
      import('@pokeshop/database'),
    ]);

    try {
      await prisma.$queryRaw`SELECT 1`;
      usePostgresTestDb = true;
    } catch {
      usePostgresTestDb = false;
    }

    app = buildApp({
      logger: false,
      ...(usePostgresTestDb
        ? {
            posts: {
              s3Storage: fakeS3Storage,
            },
            social: {
              s3Storage: fakeS3Storage,
            },
          }
        : {
            auth: {
              authRepository: fallbackAuthRepo,
            },
            posts: {
              postsRepository: fallbackPostsRepo,
              s3Storage: fakeS3Storage,
            },
            social: {
              socialRepository: fallbackSocialRepo,
              s3Storage: fakeS3Storage,
            },
          }),
    });
    await app.ready();
  });

  beforeEach(async () => {
    signedDownloads.length = 0;

    if (usePostgresTestDb) {
      const { prisma } = await import('@pokeshop/database');
      await prisma.notification.deleteMany();
      await prisma.chatMessage.deleteMany();
      await prisma.chatRoom.deleteMany();
      await prisma.postComment.deleteMany();
      await prisma.postLike.deleteMany();
      await prisma.postPhoto.deleteMany();
      await prisma.post.deleteMany();
      await prisma.follow.deleteMany();
      await prisma.listingPhoto.deleteMany();
      await prisma.proposal.deleteMany();
      await prisma.order.deleteMany();
      await prisma.listing.deleteMany();
      await prisma.collectionItem.deleteMany();
      await prisma.collection.deleteMany();
      await prisma.card.deleteMany();
      await prisma.user.deleteMany();
    } else {
      testUsers.length = 0;
      testPosts.length = 0;
      testFollows.clear();
    }
  });

  after(async () => {
    if (app) {
      await app.close();
    }
  });

  async function registerAndLogin(name: string, email: string) {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        name,
        email,
        password: 'password-123',
        birthDate: formatBirthDateForAge(22),
        termsAccepted: true,
      },
    });

    assert.equal(res.statusCode, 201);
    return res.json() as {
      token: string;
      user: { id: string; email: string; name: string };
    };
  }

  async function createPostForUser(
    token: string,
    content: string,
    visibility: ProfileVisibility = 'PUBLIC',
    photoKeys: string[] = []
  ) {
    const res = await app.inject({
      method: 'POST',
      url: '/posts',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        content,
        visibility,
        photoKeys,
      },
    });
    assert.equal(res.statusCode, 201);
    return res.json() as { id: string; createdAt: string };
  }

  it('Exige autenticação (401) para seguir, deixar de seguir, alterar visibilidade e ler /feed', async () => {
    const targetId = randomUUID();

    for (const req of [
      { method: 'GET' as const, url: '/feed' },
      { method: 'POST' as const, url: `/profiles/${targetId}/follow` },
      { method: 'DELETE' as const, url: `/profiles/${targetId}/follow` },
      {
        method: 'PATCH' as const,
        url: '/profiles/me/visibility',
        payload: { profileVisibility: 'PRIVATE' },
      },
    ]) {
      const res = await app.inject(req);
      assert.equal(res.statusCode, 401);
    }
  });

  it('Permite seguir e deixar de seguir colecionadores (idempotência, bloqueio de auto-follow e 404)', async () => {
    const red = await registerAndLogin('Red Pallet', 'red@pokeshop.br');
    const misty = await registerAndLogin('Misty Cerulean', 'misty@pokeshop.br');

    // Auto-follow rejeitado -> 400
    const selfFollowRes = await app.inject({
      method: 'POST',
      url: `/profiles/${red.user.id}/follow`,
      headers: { authorization: `Bearer ${red.token}` },
    });
    assert.equal(selfFollowRes.statusCode, 400);

    // Perfil inexistente -> 404
    const missingFollowRes = await app.inject({
      method: 'POST',
      url: `/profiles/${randomUUID()}/follow`,
      headers: { authorization: `Bearer ${red.token}` },
    });
    assert.equal(missingFollowRes.statusCode, 404);

    // Seguir Misty -> 200
    const followRes = await app.inject({
      method: 'POST',
      url: `/profiles/${misty.user.id}/follow`,
      headers: { authorization: `Bearer ${red.token}` },
    });
    assert.equal(followRes.statusCode, 200);
    assert.deepEqual(followRes.json(), {
      followingId: misty.user.id,
      isFollowing: true,
      followersCount: 1,
    });

    // Repetir follow -> idempotente
    const repeatFollowRes = await app.inject({
      method: 'POST',
      url: `/profiles/${misty.user.id}/follow`,
      headers: { authorization: `Bearer ${red.token}` },
    });
    assert.equal(repeatFollowRes.statusCode, 200);
    assert.equal(repeatFollowRes.json().followersCount, 1);

    // Consultar perfil de Misty autenticado como Red reflete isFollowing=true
    const profileRes = await app.inject({
      method: 'GET',
      url: `/profiles/${misty.user.id}`,
      headers: { authorization: `Bearer ${red.token}` },
    });
    assert.equal(profileRes.statusCode, 200);
    assert.equal(profileRes.json().isFollowing, true);
    assert.equal(profileRes.json().followersCount, 1);

    // Deixar de seguir Misty -> 200
    const unfollowRes = await app.inject({
      method: 'DELETE',
      url: `/profiles/${misty.user.id}/follow`,
      headers: { authorization: `Bearer ${red.token}` },
    });
    assert.equal(unfollowRes.statusCode, 200);
    assert.deepEqual(unfollowRes.json(), {
      followingId: misty.user.id,
      isFollowing: false,
      followersCount: 0,
    });
  });

  it('GET /feed exibe apenas posts de perfis seguidos em ordem cronológica (mais recentes primeiro)', async () => {
    const reader = await registerAndLogin('Ash Ketchum', 'ash@pokeshop.br');
    const misty = await registerAndLogin('Misty Cerulean', 'misty@pokeshop.br');
    const brock = await registerAndLogin('Brock Pewter', 'brock@pokeshop.br');
    const gary = await registerAndLogin('Gary Oak', 'gary@pokeshop.br');

    // Reader segue Misty e Brock, mas não segue Gary
    await app.inject({
      method: 'POST',
      url: `/profiles/${misty.user.id}/follow`,
      headers: { authorization: `Bearer ${reader.token}` },
    });
    await app.inject({
      method: 'POST',
      url: `/profiles/${brock.user.id}/follow`,
      headers: { authorization: `Bearer ${reader.token}` },
    });

    const first = await createPostForUser(misty.token, 'Primeiro post (Misty)');
    await new Promise((r) => setTimeout(r, 15));
    const second = await createPostForUser(brock.token, 'Segundo post (Brock)');
    await new Promise((r) => setTimeout(r, 15));
    await createPostForUser(gary.token, 'Post de quem não sigo (Gary)');
    await new Promise((r) => setTimeout(r, 15));
    const third = await createPostForUser(misty.token, 'Terceiro post (Misty)');

    const feedRes = await app.inject({
      method: 'GET',
      url: '/feed',
      headers: { authorization: `Bearer ${reader.token}` },
    });
    assert.equal(feedRes.statusCode, 200);
    const items = feedRes.json().items as Array<{ id: string; content: string }>;

    assert.deepEqual(
      items.map((item) => item.id),
      [third.id, second.id, first.id]
    );

    // Após deixar de seguir Brock, o feed remove os posts de Brock
    await app.inject({
      method: 'DELETE',
      url: `/profiles/${brock.user.id}/follow`,
      headers: { authorization: `Bearer ${reader.token}` },
    });

    const afterUnfollowFeed = await app.inject({
      method: 'GET',
      url: '/feed',
      headers: { authorization: `Bearer ${reader.token}` },
    });
    assert.equal(afterUnfollowFeed.statusCode, 200);
    assert.deepEqual(
      (afterUnfollowFeed.json().items as Array<{ id: string }>).map((i) => i.id),
      [third.id, first.id]
    );
  });

  it('Respeita visibilidade de perfil e post no feed, nos detalhes e no Policy Gate S3', async () => {
    const follower = await registerAndLogin('Tracey Sketchit', 'tracey@pokeshop.br');
    const author = await registerAndLogin('Sabrina Saffron', 'sabrina@pokeshop.br');

    // Upload de mídia do post público do autor
    const presignRes = await app.inject({
      method: 'POST',
      url: '/posts/media/presign-upload',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        fileName: 'alakazam.webp',
        contentType: 'image/webp',
        fileSize: 204_800,
      },
    });
    assert.equal(presignRes.statusCode, 201);
    const photoKey = presignRes.json().s3Key as string;

    const publicPost = await createPostForUser(
      author.token,
      'Meu Alakazam foil público!',
      'PUBLIC',
      [photoKey]
    );
    const privatePost = await createPostForUser(
      author.token,
      'Nota privada da Sabrina',
      'PRIVATE'
    );

    // Seguidor segue autor (perfil ainda PUBLIC)
    const followRes = await app.inject({
      method: 'POST',
      url: `/profiles/${author.user.id}/follow`,
      headers: { authorization: `Bearer ${follower.token}` },
    });
    assert.equal(followRes.statusCode, 200);

    // Feed mostra apenas o post PUBLIC (nunca o PRIVATE)
    const feedWhenPublic = await app.inject({
      method: 'GET',
      url: '/feed',
      headers: { authorization: `Bearer ${follower.token}` },
    });
    assert.equal(feedWhenPublic.statusCode, 200);
    assert.deepEqual(
      (feedWhenPublic.json().items as Array<{ id: string }>).map((i) => i.id),
      [publicPost.id]
    );

    // Autor muda visibilidade do perfil para PRIVATE
    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/profiles/me/visibility',
      headers: { authorization: `Bearer ${author.token}` },
      payload: { profileVisibility: 'PRIVATE' },
    });
    assert.equal(patchRes.statusCode, 200);
    assert.equal(patchRes.json().profileVisibility, 'PRIVATE');

    signedDownloads.length = 0;

    // 1. Feed do seguidor não exibe mais posts do perfil PRIVATE
    const feedWhenPrivate = await app.inject({
      method: 'GET',
      url: '/feed',
      headers: { authorization: `Bearer ${follower.token}` },
    });
    assert.equal(feedWhenPrivate.statusCode, 200);
    assert.equal(feedWhenPrivate.json().items.length, 0);

    // 2. Listagem pública e detalhe também bloqueiam visitante e seguidor
    const publicListRes = await app.inject({ method: 'GET', url: '/posts' });
    assert.equal(publicListRes.statusCode, 200);
    assert.equal(publicListRes.json().items.length, 0);

    const followerDetailRes = await app.inject({
      method: 'GET',
      url: `/posts/${publicPost.id}`,
      headers: { authorization: `Bearer ${follower.token}` },
    });
    assert.equal(followerDetailRes.statusCode, 403);

    // 3. Policy Gate S3 bloqueia presign-download sem assinar URL
    const followerMediaRes = await app.inject({
      method: 'GET',
      url: `/posts/media/presign-download?s3Key=${encodeURIComponent(photoKey)}`,
      headers: { authorization: `Bearer ${follower.token}` },
    });
    assert.equal(followerMediaRes.statusCode, 403);
    assert.equal(signedDownloads.length, 0);

    // 4. Própria autora continua vendo seus posts em /posts?mine=true
    const ownPostsRes = await app.inject({
      method: 'GET',
      url: '/posts?mine=true',
      headers: { authorization: `Bearer ${author.token}` },
    });
    assert.equal(ownPostsRes.statusCode, 200);
    assert.equal(ownPostsRes.json().items.length, 2);

    // 5. Ao voltar o perfil para PUBLIC, apenas o post PUBLIC volta ao feed (post PRIVATE continua oculto)
    const reopenRes = await app.inject({
      method: 'PATCH',
      url: '/profiles/me/visibility',
      headers: { authorization: `Bearer ${author.token}` },
      payload: { profileVisibility: 'PUBLIC' },
    });
    assert.equal(reopenRes.statusCode, 200);

    const feedReopened = await app.inject({
      method: 'GET',
      url: '/feed',
      headers: { authorization: `Bearer ${follower.token}` },
    });
    assert.equal(feedReopened.statusCode, 200);
    const reopenedIds = (
      feedReopened.json().items as Array<{ id: string }>
    ).map((i) => i.id);
    assert.deepEqual(reopenedIds, [publicPost.id]);
    assert.ok(!reopenedIds.includes(privatePost.id));
  });
});
