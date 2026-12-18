import type { PrismaClient } from '@pokeshop/database';
import type { ProfileVisibility } from '@pokeshop/shared';
import {
  mapPrismaPost,
  postInclude,
  type RawPrismaPostRow,
  type StoredPostRecord,
} from './posts.repository.js';

export type StoredCollectorProfile = {
  id: string;
  name: string;
  profileVisibility: ProfileVisibility;
  isBanned: boolean;
  followersCount: number;
  followingCount: number;
};

export interface SocialRepository {
  findProfileById(userId: string): Promise<StoredCollectorProfile | null>;
  listActiveProfiles(): Promise<StoredCollectorProfile[]>;
  updateProfileVisibility(
    userId: string,
    visibility: ProfileVisibility
  ): Promise<StoredCollectorProfile | null>;
  isFollowing(followerId: string, followingId: string): Promise<boolean>;
  findFollowingIds(followerId: string): Promise<string[]>;
  createFollow(followerId: string, followingId: string): Promise<void>;
  deleteFollow(followerId: string, followingId: string): Promise<void>;
  countFollowers(userId: string): Promise<number>;
  findFeedCandidatePosts(authorIds: string[]): Promise<StoredPostRecord[]>;
  findLikedPostIds(userId: string, postIds: string[]): Promise<string[]>;
}

const profileSelect = {
  id: true,
  name: true,
  profileVisibility: true,
  isBanned: true,
  _count: {
    select: {
      followers: true,
      following: true,
    },
  },
} as const;

type RawPrismaProfileRow = {
  id: string;
  name: string;
  profileVisibility: ProfileVisibility;
  isBanned: boolean;
  _count: {
    followers: number;
    following: number;
  };
};

function mapPrismaProfile(row: RawPrismaProfileRow): StoredCollectorProfile {
  return {
    id: row.id,
    name: row.name,
    profileVisibility: row.profileVisibility,
    isBanned: row.isBanned,
    followersCount: row._count.followers,
    followingCount: row._count.following,
  };
}

export function createPrismaSocialRepository(
  prisma: PrismaClient
): SocialRepository {
  return {
    async findProfileById(userId: string): Promise<StoredCollectorProfile | null> {
      const row = await prisma.user.findUnique({
        where: { id: userId },
        select: profileSelect,
      });

      return row ? mapPrismaProfile(row) : null;
    },

    async listActiveProfiles(): Promise<StoredCollectorProfile[]> {
      const rows = await prisma.user.findMany({
        where: { isBanned: false },
        orderBy: [{ name: 'asc' }],
        select: profileSelect,
      });

      return rows.map(mapPrismaProfile);
    },

    async updateProfileVisibility(
      userId: string,
      visibility: ProfileVisibility
    ): Promise<StoredCollectorProfile | null> {
      const existing = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!existing) {
        return null;
      }

      const updated = await prisma.user.update({
        where: { id: userId },
        data: { profileVisibility: visibility },
        select: profileSelect,
      });

      return mapPrismaProfile(updated);
    },

    async isFollowing(followerId: string, followingId: string): Promise<boolean> {
      const follow = await prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId,
            followingId,
          },
        },
        select: { id: true },
      });

      return Boolean(follow);
    },

    async findFollowingIds(followerId: string): Promise<string[]> {
      const rows = await prisma.follow.findMany({
        where: { followerId },
        select: { followingId: true },
      });

      return rows.map((row) => row.followingId);
    },

    async createFollow(followerId: string, followingId: string): Promise<void> {
      await prisma.follow.upsert({
        where: {
          followerId_followingId: {
            followerId,
            followingId,
          },
        },
        create: {
          followerId,
          followingId,
        },
        update: {},
      });
    },

    async deleteFollow(followerId: string, followingId: string): Promise<void> {
      await prisma.follow.deleteMany({
        where: {
          followerId,
          followingId,
        },
      });
    },

    async countFollowers(userId: string): Promise<number> {
      return prisma.follow.count({
        where: { followingId: userId },
      });
    },

    async findFeedCandidatePosts(authorIds: string[]): Promise<StoredPostRecord[]> {
      if (authorIds.length === 0) {
        return [];
      }

      const rows = (await prisma.post.findMany({
        where: {
          authorId: { in: authorIds },
        },
        orderBy: [{ createdAt: 'desc' }],
        include: postInclude,
      })) as unknown as RawPrismaPostRow[];

      return rows.map(mapPrismaPost);
    },

    async findLikedPostIds(userId: string, postIds: string[]): Promise<string[]> {
      if (postIds.length === 0) {
        return [];
      }

      const rows = await prisma.postLike.findMany({
        where: {
          userId,
          postId: { in: postIds },
        },
        select: { postId: true },
      });

      return rows.map((row) => row.postId);
    },
  };
}
