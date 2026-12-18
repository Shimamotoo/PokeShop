import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type {
  AuthUserRepository,
  CreateUserRecordInput,
  StoredUserRecord,
} from '../auth/auth.service.js';
import type {
  ListingsRepository,
  MediaAccessContext,
  StoredCardSummary,
  StoredListingRecord,
} from '../listings/listings.repository.js';
import type { S3StorageProvider } from '../listings/s3-storage.provider.js';
import type { ProfileVisibility } from '@pokeshop/shared';
import type {
  PostMediaAccessContext,
  PostsRepository,
  StoredPostComment,
  StoredPostLinkedListing,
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

describe('Rotas HTTP de posts sociais (/posts)', () => {
  let app: FastifyInstance;
  let signedUploads: string[];
  let signedDownloads: string[];
  let cardId: string;
  let usePostgresTestDb = false;

  type InMemoryUser = StoredUserRecord & {
    profileVisibility: ProfileVisibility;
  };

  const testUsers: InMemoryUser[] = [];
  const testCards: StoredCardSummary[] = [];
  const testListings: StoredListingRecord[] = [];
  const testPosts: StoredPostRecord[] = [];
  const testLikes = new Set<string>();
  const testComments: StoredPostComment[] = [];
  const testMediaContexts: Record<string, MediaAccessContext> = {};

  const likeKey = (postId: string, userId: string) => `${postId}::${userId}`;

  const fakeS3Storage: S3StorageProvider = {
    async createPresignedUploadUrl(input) {
      const prefix = input.prefix ?? 'listings';
      const s3Key = `${prefix}/${input.sellerId}/${randomUUID()}-${input.fileName}`;
      signedUploads.push(s3Key);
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

  const fallbackListingsRepo: ListingsRepository = {
    async findCardById(id) {
      return testCards.find((c) => c.id === id) ?? null;
    },
    async create(data) {
      const card = testCards.find((c) => c.id === data.cardId);
      const seller = testUsers.find((u) => u.id === data.sellerId);
      if (!card || !seller) throw new Error('Card or seller not found');
      const now = new Date();
      const record: StoredListingRecord = {
        id: randomUUID(),
        cardId: data.cardId,
        sellerId: data.sellerId,
        saleType: data.saleType,
        priceInCents: data.priceInCents,
        startingPriceInCents: data.startingPriceInCents ?? null,
        condition: data.condition,
        language: data.language,
        edition: data.edition,
        description: data.description,
        status: 'DISPONIVEL',
        createdAt: now,
        updatedAt: now,
        card,
        seller: {
          id: seller.id,
          name: seller.name,
          profileVisibility: 'PUBLIC',
        },
        photos: data.photoKeys.map((s3Key, index) => {
          testMediaContexts[s3Key] = {
            s3Key,
            ownerId: seller.id,
            visibility: 'PUBLIC',
          };
          return {
            id: randomUUID(),
            s3Key,
            orderIndex: index,
          };
        }),
      };
      testListings.push(record);
      return record;
    },
    async findById(id) {
      return testListings.find((l) => l.id === id) ?? null;
    },
    async findMany(filter) {
      return testListings.filter((l) => {
        if (filter.cardId && l.cardId !== filter.cardId) return false;
        if (filter.tcgdexId && l.card.tcgdexId !== filter.tcgdexId) return false;
        if (filter.sellerId && l.sellerId !== filter.sellerId) return false;
        if (filter.saleType && l.saleType !== filter.saleType) return false;
        if (filter.status && l.status !== filter.status) return false;
        return true;
      });
    },
    async cancelListing(id) {
      const listing = testListings.find((l) => l.id === id);
      if (!listing || listing.status !== 'DISPONIVEL') return null;
      listing.status = 'CANCELADO';
      listing.updatedAt = new Date();
      return listing;
    },
    async findMediaAccessContext(s3Key) {
      return testMediaContexts[s3Key] ?? null;
    },
  };

  function toLinkedListingSummary(
    listing: StoredListingRecord
  ): StoredPostLinkedListing {
    return {
      id: listing.id,
      sellerId: listing.sellerId,
      sellerProfileVisibility: listing.seller.profileVisibility,
      saleType: listing.saleType,
      priceInCents: listing.priceInCents,
      startingPriceInCents: listing.startingPriceInCents,
      status: listing.status,
      card: {
        name: listing.card.name,
        setName: listing.card.setName,
      },
    };
  }

  function enrichPostRecord(post: StoredPostRecord): StoredPostRecord {
    const author = testUsers.find((u) => u.id === post.authorId);
    const likesCount = Array.from(testLikes).filter((entry) =>
      entry.startsWith(`${post.id}::`)
    ).length;
    const commentsCount = testComments.filter((c) => c.postId === post.id).length;

    return {
      ...post,
      author: {
        ...post.author,
        profileVisibility:
          author?.profileVisibility ?? post.author.profileVisibility,
      },
      likesCount,
      commentsCount,
    };
  }

  const fallbackPostsRepo: PostsRepository = {
    async create(data) {
      const author = testUsers.find((u) => u.id === data.authorId);
      if (!author) throw new Error('Author not found');

      const linkedListingRow = data.linkedListingId
        ? testListings.find((l) => l.id === data.linkedListingId) ?? null
        : null;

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
        linkedListing: linkedListingRow
          ? toLinkedListingSummary(linkedListingRow)
          : null,
        likesCount: 0,
        commentsCount: 0,
      };
      testPosts.unshift(record);
      return record;
    },
    async findById(postId) {
      const found = testPosts.find((p) => p.id === postId);
      return found ? enrichPostRecord(found) : null;
    },
    async findMany(filter) {
      return testPosts
        .map(enrichPostRecord)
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
    async findListingById(listingId) {
      const listing = testListings.find((l) => l.id === listingId);
      return listing ? toLinkedListingSummary(listing) : null;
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
    async likePost(postId, userId) {
      testLikes.add(likeKey(postId, userId));
    },
    async unlikePost(postId, userId) {
      testLikes.delete(likeKey(postId, userId));
    },
    async countLikes(postId) {
      return Array.from(testLikes).filter((entry) =>
        entry.startsWith(`${postId}::`)
      ).length;
    },
    async findLikedPostIds(userId, postIds) {
      const requested = new Set(postIds);
      const liked: string[] = [];
      for (const entry of testLikes) {
        const [postId, likerId] = entry.split('::');
        if (likerId === userId && requested.has(postId)) {
          liked.push(postId);
        }
      }
      return liked;
    },
    async createComment(data) {
      const author = testUsers.find((u) => u.id === data.authorId);
      if (!author) throw new Error('Comment author not found');
      const now = new Date();
      const created: StoredPostComment = {
        id: randomUUID(),
        postId: data.postId,
        authorId: data.authorId,
        content: data.content,
        createdAt: now,
        updatedAt: now,
        author: {
          id: author.id,
          name: author.name,
        },
      };
      testComments.push(created);
      return created;
    },
    async findCommentsByPostId(postId) {
      return testComments
        .filter((c) => c.postId === postId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    },
  };

  function toCollectorProfile(user: InMemoryUser): StoredCollectorProfile {
    return {
      id: user.id,
      name: user.name,
      profileVisibility: user.profileVisibility,
      isBanned: user.isBanned,
      followersCount: 0,
      followingCount: 0,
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
    async isFollowing() {
      return false;
    },
    async findFollowingIds() {
      return [];
    },
    async createFollow() {},
    async deleteFollow() {},
    async countFollowers() {
      return 0;
    },
    async findFeedCandidatePosts() {
      return [];
    },
    async findLikedPostIds() {
      return [];
    },
  };

  before(async () => {
    signedUploads = [];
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
            listings: {
              s3Storage: fakeS3Storage,
            },
            posts: {
              s3Storage: fakeS3Storage,
            },
          }
        : {
            auth: {
              authRepository: fallbackAuthRepo,
            },
            listings: {
              listingsRepository: fallbackListingsRepo,
              s3Storage: fakeS3Storage,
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
    signedUploads.length = 0;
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

      const card = await prisma.card.create({
        data: {
          tcgdexId: 'sv02-10',
          name: 'Charizard ex',
          setName: 'Evoluções em Paldea',
          cardNumber: '10',
          rarity: 'Double Rare',
          imageUrl: 'https://assets.tcgdex.net/pt/sv/sv02/10',
        },
      });

      cardId = card.id;
    } else {
      testUsers.length = 0;
      testCards.length = 0;
      testListings.length = 0;
      testPosts.length = 0;
      testLikes.clear();
      testComments.length = 0;
      for (const key of Object.keys(testMediaContexts)) {
        delete testMediaContexts[key];
      }

      cardId = randomUUID();
      testCards.push({
        id: cardId,
        tcgdexId: 'sv02-10',
        name: 'Charizard ex',
        setName: 'Evoluções em Paldea',
        cardNumber: '10',
        rarity: 'Double Rare',
        imageUrl: 'https://assets.tcgdex.net/pt/sv/sv02/10',
      });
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

  async function createListingForUser(token: string, userId: string) {
    const res = await app.inject({
      method: 'POST',
      url: '/listings',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        cardId,
        saleType: 'PRECO_FIXO',
        priceInCents: 19900,
        condition: 'PERFEITO_ESTADO',
        language: 'PT-BR',
        photoKeys: [`listings/${userId}/charizard.jpg`],
      },
    });
    assert.equal(res.statusCode, 201);
    return res.json() as { id: string };
  }

  it('POST /posts/media/presign-upload exige autenticação e valida formato/tamanho', async () => {
    const unauthRes = await app.inject({
      method: 'POST',
      url: '/posts/media/presign-upload',
      payload: {
        fileName: 'binder.jpg',
        contentType: 'image/jpeg',
        fileSize: 1024,
      },
    });
    assert.equal(unauthRes.statusCode, 401);

    const author = await registerAndLogin('Red Pallet', 'red@pokeshop.br');

    for (const [fileName, contentType] of [
      ['binder-1.jpg', 'image/jpeg'],
      ['binder-2.png', 'image/png'],
      ['binder-3.webp', 'image/webp'],
    ] as const) {
      const okRes = await app.inject({
        method: 'POST',
        url: '/posts/media/presign-upload',
        headers: { authorization: `Bearer ${author.token}` },
        payload: {
          fileName,
          contentType,
          fileSize: 5 * 1024 * 1024,
        },
      });
      assert.equal(okRes.statusCode, 201);
      const body = okRes.json();
      assert.ok(body.s3Key.startsWith(`posts/${author.user.id}/`));
      assert.ok(body.uploadUrl.includes('https://s3-fake.pokeshop.test/upload/'));
    }

    const badMimeRes = await app.inject({
      method: 'POST',
      url: '/posts/media/presign-upload',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        fileName: 'anim.gif',
        contentType: 'image/gif',
        fileSize: 2048,
      },
    });
    assert.equal(badMimeRes.statusCode, 400);

    const tooLargeRes = await app.inject({
      method: 'POST',
      url: '/posts/media/presign-upload',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        fileName: 'pesada.webp',
        contentType: 'image/webp',
        fileSize: 5 * 1024 * 1024 + 1,
      },
    });
    assert.equal(tooLargeRes.statusCode, 400);
  });

  it('Publica post PÚBLICO com fotos e anúncio interno válido; visitante consulta post e mídia pública', async () => {
    const author = await registerAndLogin('Misty Cerulean', 'misty@pokeshop.br');
    const listing = await createListingForUser(author.token, author.user.id);

    const presignRes = await app.inject({
      method: 'POST',
      url: '/posts/media/presign-upload',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        fileName: 'pasta-agua.jpg',
        contentType: 'image/jpeg',
        fileSize: 320_000,
      },
    });
    assert.equal(presignRes.statusCode, 201);
    const photoKey = presignRes.json().s3Key as string;

    const createRes = await app.inject({
      method: 'POST',
      url: '/posts',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        content: `Meu fichário atualizado! Veja meu anúncio /listings/${listing.id}`,
        visibility: 'PUBLIC',
        linkedListingId: listing.id,
        photoKeys: [photoKey],
      },
    });

    assert.equal(createRes.statusCode, 201);
    const created = createRes.json();
    assert.equal(created.visibility, 'PUBLIC');
    assert.equal(created.linkedListingId, listing.id);
    assert.equal(created.linkedListing.cardName, 'Charizard ex');
    assert.equal(created.photos.length, 1);

    // Visitante sem login vê o post público na listagem e no detalhe
    const listRes = await app.inject({ method: 'GET', url: '/posts' });
    assert.equal(listRes.statusCode, 200);
    assert.equal(listRes.json().items.length, 1);

    const detailRes = await app.inject({
      method: 'GET',
      url: `/posts/${created.id}`,
    });
    assert.equal(detailRes.statusCode, 200);
    assert.equal(detailRes.json().id, created.id);

    // Visitante obtém presigned download da mídia pública
    const mediaRes = await app.inject({
      method: 'GET',
      url: `/posts/media/presign-download?s3Key=${encodeURIComponent(photoKey)}`,
    });
    assert.equal(mediaRes.statusCode, 200);
    assert.ok(
      mediaRes.json().downloadUrl.includes('https://s3-fake.pokeshop.test/download/')
    );
  });

  it('Rejeita link externo, anúncio inexistente, anúncio CANCELADO e chave S3 de outro usuário', async () => {
    const author = await registerAndLogin('Brock Pewter', 'brock@pokeshop.br');
    const other = await registerAndLogin('Gary Oak', 'gary@pokeshop.br');

    // 1. Link externo no texto -> 400
    const externalLinkRes = await app.inject({
      method: 'POST',
      url: '/posts',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        content: 'Compre barato em https://loja-externa.com/carta',
        visibility: 'PUBLIC',
        photoKeys: [],
      },
    });
    assert.equal(externalLinkRes.statusCode, 400);

    // 2. Anúncio inexistente -> 404
    const missingListingRes = await app.inject({
      method: 'POST',
      url: '/posts',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        content: 'Anúncio fantasma',
        visibility: 'PUBLIC',
        linkedListingId: randomUUID(),
        photoKeys: [],
      },
    });
    assert.equal(missingListingRes.statusCode, 404);

    // 3. Anúncio CANCELADO -> 400
    const listing = await createListingForUser(author.token, author.user.id);
    const cancelRes = await app.inject({
      method: 'DELETE',
      url: `/listings/${listing.id}`,
      headers: { authorization: `Bearer ${author.token}` },
    });
    assert.equal(cancelRes.statusCode, 200);

    const cancelledLinkRes = await app.inject({
      method: 'POST',
      url: '/posts',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        content: 'Tentando vincular anúncio cancelado',
        visibility: 'PUBLIC',
        linkedListingId: listing.id,
        photoKeys: [],
      },
    });
    assert.equal(cancelledLinkRes.statusCode, 400);

    // 4. Chave S3 de outro usuário (anti-IDOR) -> 400
    const idorPhotoRes = await app.inject({
      method: 'POST',
      url: '/posts',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        content: 'Tentando usar foto de outro usuário',
        visibility: 'PUBLIC',
        photoKeys: [`posts/${other.user.id}/foto-alheia.jpg`],
      },
    });
    assert.equal(idorPhotoRes.statusCode, 400);
  });

  it('Privacidade e Policy Gate S3: nega acesso a posts e mídias PRIVATE para visitantes e terceiros sem assinar URL', async () => {
    const author = await registerAndLogin('Sabrina Saffron', 'sabrina@pokeshop.br');
    const intruder = await registerAndLogin('Jessie Rocket', 'jessie@pokeshop.br');

    const presignRes = await app.inject({
      method: 'POST',
      url: '/posts/media/presign-upload',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        fileName: 'mewtwo-secreto.webp',
        contentType: 'image/webp',
        fileSize: 410_000,
      },
    });
    assert.equal(presignRes.statusCode, 201);
    const privateKey = presignRes.json().s3Key as string;

    const createRes = await app.inject({
      method: 'POST',
      url: '/posts',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        content: 'Registro privado da minha coleção de Mewtwo.',
        visibility: 'PRIVATE',
        photoKeys: [privateKey],
      },
    });
    assert.equal(createRes.statusCode, 201);
    const privatePost = createRes.json();

    signedDownloads.length = 0;

    // 1. Listagem pública não expõe post PRIVATE nem para visitante nem para outro usuário
    const anonList = await app.inject({ method: 'GET', url: '/posts' });
    assert.equal(anonList.statusCode, 200);
    assert.equal(anonList.json().items.length, 0);

    const intruderList = await app.inject({
      method: 'GET',
      url: `/posts?authorId=${author.user.id}`,
      headers: { authorization: `Bearer ${intruder.token}` },
    });
    assert.equal(intruderList.statusCode, 200);
    assert.equal(intruderList.json().items.length, 0);

    // 2. GET /posts/:id nega visitante e terceiro (403) sem assinar mídia
    const anonDetail = await app.inject({
      method: 'GET',
      url: `/posts/${privatePost.id}`,
    });
    assert.equal(anonDetail.statusCode, 403);

    const intruderDetail = await app.inject({
      method: 'GET',
      url: `/posts/${privatePost.id}`,
      headers: { authorization: `Bearer ${intruder.token}` },
    });
    assert.equal(intruderDetail.statusCode, 403);
    assert.equal(signedDownloads.length, 0);

    // 3. GET /posts/media/presign-download nega visitante e terceiro (403) sem assinar URL
    const anonMedia = await app.inject({
      method: 'GET',
      url: `/posts/media/presign-download?s3Key=${encodeURIComponent(privateKey)}`,
    });
    assert.equal(anonMedia.statusCode, 403);

    const intruderMedia = await app.inject({
      method: 'GET',
      url: `/posts/media/presign-download?s3Key=${encodeURIComponent(privateKey)}`,
      headers: { authorization: `Bearer ${intruder.token}` },
    });
    assert.equal(intruderMedia.statusCode, 403);
    assert.equal(signedDownloads.length, 0);

    // 4. Autor acessa seus próprios posts privados e mídia privada -> 200 OK
    const myPostsRes = await app.inject({
      method: 'GET',
      url: '/posts?mine=true',
      headers: { authorization: `Bearer ${author.token}` },
    });
    assert.equal(myPostsRes.statusCode, 200);
    assert.equal(myPostsRes.json().items.length, 1);

    const authorDetail = await app.inject({
      method: 'GET',
      url: `/posts/${privatePost.id}`,
      headers: { authorization: `Bearer ${author.token}` },
    });
    assert.equal(authorDetail.statusCode, 200);

    const authorMedia = await app.inject({
      method: 'GET',
      url: `/posts/media/presign-download?s3Key=${encodeURIComponent(privateKey)}`,
      headers: { authorization: `Bearer ${author.token}` },
    });
    assert.equal(authorMedia.statusCode, 200);
    assert.ok(signedDownloads.includes(privateKey));
  });

  it('Curtidas em posts (POST/DELETE /posts/:id/likes): exige auth, respeita visibilidade e reflete em GET /posts/:id', async () => {
    const author = await registerAndLogin('Erika Celadon', 'erika@pokeshop.br');
    const other = await registerAndLogin('Koga Fuchsia', 'koga@pokeshop.br');

    const publicRes = await app.inject({
      method: 'POST',
      url: '/posts',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        content: 'Post público de coleção de plantas',
        visibility: 'PUBLIC',
        photoKeys: [],
      },
    });
    assert.equal(publicRes.statusCode, 201);
    const publicPost = publicRes.json();

    const privateRes = await app.inject({
      method: 'POST',
      url: '/posts',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        content: 'Post privado de anotações',
        visibility: 'PRIVATE',
        photoKeys: [],
      },
    });
    assert.equal(privateRes.statusCode, 201);
    const privatePost = privateRes.json();

    // Visitante sem login -> 401
    const unauthLike = await app.inject({
      method: 'POST',
      url: `/posts/${publicPost.id}/likes`,
    });
    assert.equal(unauthLike.statusCode, 401);

    // Terceiro curte post público (e repetição é idempotente)
    const likeRes = await app.inject({
      method: 'POST',
      url: `/posts/${publicPost.id}/likes`,
      headers: { authorization: `Bearer ${other.token}` },
    });
    assert.equal(likeRes.statusCode, 200);
    assert.deepEqual(likeRes.json(), {
      postId: publicPost.id,
      likedByMe: true,
      likesCount: 1,
    });

    const repeatLikeRes = await app.inject({
      method: 'POST',
      url: `/posts/${publicPost.id}/likes`,
      headers: { authorization: `Bearer ${other.token}` },
    });
    assert.equal(repeatLikeRes.statusCode, 200);
    assert.equal(repeatLikeRes.json().likesCount, 1);

    // GET /posts/:id reflete contagem para visitante e likedByMe para quem curtiu
    const anonDetail = await app.inject({
      method: 'GET',
      url: `/posts/${publicPost.id}`,
    });
    assert.equal(anonDetail.statusCode, 200);
    assert.equal(anonDetail.json().likesCount, 1);
    assert.equal(anonDetail.json().likedByMe, false);

    const otherDetail = await app.inject({
      method: 'GET',
      url: `/posts/${publicPost.id}`,
      headers: { authorization: `Bearer ${other.token}` },
    });
    assert.equal(otherDetail.statusCode, 200);
    assert.equal(otherDetail.json().likesCount, 1);
    assert.equal(otherDetail.json().likedByMe, true);

    // Remover curtida
    const unlikeRes = await app.inject({
      method: 'DELETE',
      url: `/posts/${publicPost.id}/likes`,
      headers: { authorization: `Bearer ${other.token}` },
    });
    assert.equal(unlikeRes.statusCode, 200);
    assert.deepEqual(unlikeRes.json(), {
      postId: publicPost.id,
      likedByMe: false,
      likesCount: 0,
    });

    // Terceiro não pode curtir nem descurtir post PRIVATE -> 403
    const forbiddenLike = await app.inject({
      method: 'POST',
      url: `/posts/${privatePost.id}/likes`,
      headers: { authorization: `Bearer ${other.token}` },
    });
    assert.equal(forbiddenLike.statusCode, 403);

    const forbiddenUnlike = await app.inject({
      method: 'DELETE',
      url: `/posts/${privatePost.id}/likes`,
      headers: { authorization: `Bearer ${other.token}` },
    });
    assert.equal(forbiddenUnlike.statusCode, 403);

    // Autor pode curtir o próprio post PRIVATE
    const authorLikePrivate = await app.inject({
      method: 'POST',
      url: `/posts/${privatePost.id}/likes`,
      headers: { authorization: `Bearer ${author.token}` },
    });
    assert.equal(authorLikePrivate.statusCode, 200);
    assert.equal(authorLikePrivate.json().likesCount, 1);
  });

  it('Comentários e links compartilhados: leitura pública sem login e proteção em posts/perfis privados', async () => {
    const author = await registerAndLogin('Blaine Cinnabar', 'blaine@pokeshop.br');
    const reader = await registerAndLogin('Lt Surge', 'surge@pokeshop.br');

    const publicRes = await app.inject({
      method: 'POST',
      url: '/posts',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        content: 'Post público para comentários',
        visibility: 'PUBLIC',
        photoKeys: [],
      },
    });
    assert.equal(publicRes.statusCode, 201);
    const publicPost = publicRes.json();

    const privateRes = await app.inject({
      method: 'POST',
      url: '/posts',
      headers: { authorization: `Bearer ${author.token}` },
      payload: {
        content: 'Post privado protegido',
        visibility: 'PRIVATE',
        photoKeys: [],
      },
    });
    assert.equal(privateRes.statusCode, 201);
    const privatePost = privateRes.json();

    // Escrita exige login -> 401
    const unauthComment = await app.inject({
      method: 'POST',
      url: `/posts/${publicPost.id}/comments`,
      payload: { content: 'Sem login' },
    });
    assert.equal(unauthComment.statusCode, 401);

    // Terceiro comenta no post público -> 201
    const createCommentRes = await app.inject({
      method: 'POST',
      url: `/posts/${publicPost.id}/comments`,
      headers: { authorization: `Bearer ${reader.token}` },
      payload: { content: 'Excelente carta, parabéns!' },
    });
    assert.equal(createCommentRes.statusCode, 201);
    assert.equal(createCommentRes.json().content, 'Excelente carta, parabéns!');
    assert.equal(createCommentRes.json().author.name, 'Lt Surge');

    // Visitante sem login lê post público e comentários visíveis
    const anonPostRes = await app.inject({
      method: 'GET',
      url: `/posts/${publicPost.id}`,
    });
    assert.equal(anonPostRes.statusCode, 200);
    assert.equal(anonPostRes.json().commentsCount, 1);

    const anonCommentsRes = await app.inject({
      method: 'GET',
      url: `/posts/${publicPost.id}/comments`,
    });
    assert.equal(anonCommentsRes.statusCode, 200);
    assert.equal(anonCommentsRes.json().items.length, 1);
    assert.equal(
      anonCommentsRes.json().items[0].content,
      'Excelente carta, parabéns!'
    );

    // Post PRIVATE nega leitura e escrita de comentários para visitante e terceiro -> 403
    const anonPrivateComments = await app.inject({
      method: 'GET',
      url: `/posts/${privatePost.id}/comments`,
    });
    assert.equal(anonPrivateComments.statusCode, 403);

    const readerPrivateComment = await app.inject({
      method: 'POST',
      url: `/posts/${privatePost.id}/comments`,
      headers: { authorization: `Bearer ${reader.token}` },
      payload: { content: 'Intruso' },
    });
    assert.equal(readerPrivateComment.statusCode, 403);

    // Autor lê e comenta no próprio post PRIVATE -> 200 / 201
    const authorPrivateComment = await app.inject({
      method: 'POST',
      url: `/posts/${privatePost.id}/comments`,
      headers: { authorization: `Bearer ${author.token}` },
      payload: { content: 'Nota pessoal no meu post' },
    });
    assert.equal(authorPrivateComment.statusCode, 201);

    // Quando o autor muda o perfil para PRIVATE, o post público também fica protegido para terceiros e visitantes
    const visibilityRes = await app.inject({
      method: 'PATCH',
      url: '/profiles/me/visibility',
      headers: { authorization: `Bearer ${author.token}` },
      payload: { profileVisibility: 'PRIVATE' },
    });
    assert.equal(visibilityRes.statusCode, 200);

    const anonAfterPrivateProfile = await app.inject({
      method: 'GET',
      url: `/posts/${publicPost.id}`,
    });
    assert.equal(anonAfterPrivateProfile.statusCode, 403);

    const readerCommentsAfterPrivateProfile = await app.inject({
      method: 'GET',
      url: `/posts/${publicPost.id}/comments`,
      headers: { authorization: `Bearer ${reader.token}` },
    });
    assert.equal(readerCommentsAfterPrivateProfile.statusCode, 403);

    const readerLikeAfterPrivateProfile = await app.inject({
      method: 'POST',
      url: `/posts/${publicPost.id}/likes`,
      headers: { authorization: `Bearer ${reader.token}` },
    });
    assert.equal(readerLikeAfterPrivateProfile.statusCode, 403);
  });
});
