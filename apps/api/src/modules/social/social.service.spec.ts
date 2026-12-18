import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { ProfileVisibility } from '@pokeshop/shared';
import type { StoredPostRecord } from './posts.repository.js';
import type {
  SocialRepository,
  StoredCollectorProfile,
} from './social.repository.js';
import {
  filterAndOrderFeedPosts,
  followCollector,
  SocialError,
} from './social.service.js';

function createStubSocialRepository(
  initialProfiles: StoredCollectorProfile[]
): SocialRepository {
  const profiles = new Map(initialProfiles.map((p) => [p.id, { ...p }]));
  const follows = new Set<string>();

  const keyFor = (followerId: string, followingId: string) =>
    `${followerId}::${followingId}`;

  return {
    async findProfileById(userId) {
      return profiles.get(userId) ?? null;
    },
    async listActiveProfiles() {
      return Array.from(profiles.values()).filter((p) => !p.isBanned);
    },
    async updateProfileVisibility(userId, visibility) {
      const profile = profiles.get(userId);
      if (!profile) return null;
      profile.profileVisibility = visibility;
      return { ...profile };
    },
    async isFollowing(followerId, followingId) {
      return follows.has(keyFor(followerId, followingId));
    },
    async findFollowingIds(followerId) {
      const result: string[] = [];
      for (const entry of follows) {
        const [fId, targetId] = entry.split('::');
        if (fId === followerId) result.push(targetId);
      }
      return result;
    },
    async createFollow(followerId, followingId) {
      follows.add(keyFor(followerId, followingId));
    },
    async deleteFollow(followerId, followingId) {
      follows.delete(keyFor(followerId, followingId));
    },
    async countFollowers(userId) {
      let count = 0;
      for (const entry of follows) {
        const [, targetId] = entry.split('::');
        if (targetId === userId) count += 1;
      }
      return count;
    },
    async findFeedCandidatePosts() {
      return [];
    },
    async findLikedPostIds() {
      return [];
    },
  };
}

function makePost(params: {
  id: string;
  authorId: string;
  visibility?: ProfileVisibility;
  authorProfileVisibility?: ProfileVisibility;
  createdAt: Date;
}): StoredPostRecord {
  return {
    id: params.id,
    authorId: params.authorId,
    content: `Post ${params.id}`,
    visibility: params.visibility ?? 'PUBLIC',
    linkedListingId: null,
    createdAt: params.createdAt,
    updatedAt: params.createdAt,
    author: {
      id: params.authorId,
      name: 'Colecionador',
      profileVisibility: params.authorProfileVisibility ?? 'PUBLIC',
    },
    photos: [],
    linkedListing: null,
    likesCount: 0,
    commentsCount: 0,
  };
}

describe('Serviço social (followCollector e filterAndOrderFeedPosts)', () => {
  describe('followCollector', () => {
    it('segue um perfil público existente e retorna isFollowing=true com followersCount=1', async () => {
      const followerId = randomUUID();
      const targetId = randomUUID();
      const repo = createStubSocialRepository([
        {
          id: followerId,
          name: 'Red',
          profileVisibility: 'PUBLIC',
          isBanned: false,
          followersCount: 0,
          followingCount: 0,
        },
        {
          id: targetId,
          name: 'Misty',
          profileVisibility: 'PUBLIC',
          isBanned: false,
          followersCount: 0,
          followingCount: 0,
        },
      ]);

      const result = await followCollector(followerId, targetId, repo);

      assert.deepEqual(result, {
        followingId: targetId,
        isFollowing: true,
        followersCount: 1,
      });
    });

    it('é idempotente ao seguir o mesmo perfil duas vezes (followersCount permanece 1)', async () => {
      const followerId = randomUUID();
      const targetId = randomUUID();
      const repo = createStubSocialRepository([
        {
          id: followerId,
          name: 'Red',
          profileVisibility: 'PUBLIC',
          isBanned: false,
          followersCount: 0,
          followingCount: 0,
        },
        {
          id: targetId,
          name: 'Misty',
          profileVisibility: 'PUBLIC',
          isBanned: false,
          followersCount: 0,
          followingCount: 0,
        },
      ]);

      await followCollector(followerId, targetId, repo);
      const second = await followCollector(followerId, targetId, repo);

      assert.deepEqual(second, {
        followingId: targetId,
        isFollowing: true,
        followersCount: 1,
      });
    });

    it('rejeita auto-follow com SocialError 400', async () => {
      const userId = randomUUID();
      const repo = createStubSocialRepository([
        {
          id: userId,
          name: 'Red',
          profileVisibility: 'PUBLIC',
          isBanned: false,
          followersCount: 0,
          followingCount: 0,
        },
      ]);

      await assert.rejects(
        () => followCollector(userId, userId, repo),
        (error: unknown) =>
          error instanceof SocialError && error.statusCode === 400
      );
    });

    it('rejeita perfil inexistente ou banido com SocialError 404', async () => {
      const followerId = randomUUID();
      const bannedId = randomUUID();
      const missingId = randomUUID();

      const repo = createStubSocialRepository([
        {
          id: followerId,
          name: 'Red',
          profileVisibility: 'PUBLIC',
          isBanned: false,
          followersCount: 0,
          followingCount: 0,
        },
        {
          id: bannedId,
          name: 'Giovanni',
          profileVisibility: 'PUBLIC',
          isBanned: true,
          followersCount: 0,
          followingCount: 0,
        },
      ]);

      await assert.rejects(
        () => followCollector(followerId, missingId, repo),
        (error: unknown) =>
          error instanceof SocialError && error.statusCode === 404
      );

      await assert.rejects(
        () => followCollector(followerId, bannedId, repo),
        (error: unknown) =>
          error instanceof SocialError && error.statusCode === 404
      );
    });
  });

  describe('filterAndOrderFeedPosts', () => {
    it('filtra por perfis seguidos e visibilidade combinada (perfil + post)', () => {
      const followedPublic = randomUUID();
      const followedPrivateProfile = randomUUID();
      const notFollowedPublic = randomUUID();

      const p1 = makePost({
        id: '00000000-0000-0000-0000-000000000001',
        authorId: followedPublic,
        visibility: 'PUBLIC',
        authorProfileVisibility: 'PUBLIC',
        createdAt: new Date('2026-12-10T10:00:00Z'),
      });
      const pPrivatePost = makePost({
        id: '00000000-0000-0000-0000-000000000002',
        authorId: followedPublic,
        visibility: 'PRIVATE',
        authorProfileVisibility: 'PUBLIC',
        createdAt: new Date('2026-12-11T10:00:00Z'),
      });
      const pPrivateProfile = makePost({
        id: '00000000-0000-0000-0000-000000000003',
        authorId: followedPrivateProfile,
        visibility: 'PUBLIC',
        authorProfileVisibility: 'PRIVATE',
        createdAt: new Date('2026-12-12T10:00:00Z'),
      });
      const pUnfollowed = makePost({
        id: '00000000-0000-0000-0000-000000000004',
        authorId: notFollowedPublic,
        visibility: 'PUBLIC',
        authorProfileVisibility: 'PUBLIC',
        createdAt: new Date('2026-12-13T10:00:00Z'),
      });

      const result = filterAndOrderFeedPosts(
        [p1, pPrivatePost, pPrivateProfile, pUnfollowed],
        new Set([followedPublic, followedPrivateProfile])
      );

      assert.deepEqual(
        result.map((p) => p.id),
        [p1.id]
      );
    });

    it('ordena em ordem cronológica decrescente com desempate por id decrescente e sem mutar entrada', () => {
      const followedA = randomUUID();
      const followedB = randomUUID();
      const sameTimestamp = new Date('2026-12-15T12:00:00Z');

      const older = makePost({
        id: '00000000-0000-0000-0000-000000000001',
        authorId: followedA,
        createdAt: new Date('2026-12-14T08:00:00Z'),
      });
      const tieLowId = makePost({
        id: '00000000-0000-0000-0000-000000000002',
        authorId: followedA,
        createdAt: sameTimestamp,
      });
      const tieHighId = makePost({
        id: '00000000-0000-0000-0000-000000000009',
        authorId: followedB,
        createdAt: sameTimestamp,
      });
      const newest = makePost({
        id: '00000000-0000-0000-0000-000000000003',
        authorId: followedB,
        createdAt: new Date('2026-12-16T09:00:00Z'),
      });

      const originalInput = [older, tieLowId, newest, tieHighId];
      const snapshotIds = originalInput.map((p) => p.id);

      const ordered = filterAndOrderFeedPosts(
        originalInput,
        new Set([followedA, followedB])
      );

      assert.deepEqual(
        ordered.map((p) => p.id),
        [newest.id, tieHighId.id, tieLowId.id, older.id]
      );
      assert.deepEqual(
        originalInput.map((p) => p.id),
        snapshotIds
      );
    });
  });
});
