import type {
  CollectorProfileView,
  FollowActionResponse,
  PostView,
  ProfileVisibility,
} from '@pokeshop/shared';
import type { S3StorageProvider } from '../listings/s3-storage.provider.js';
import type { StoredPostRecord } from './posts.repository.js';
import { toPostView } from './posts.service.js';
import type {
  SocialRepository,
  StoredCollectorProfile,
} from './social.repository.js';

export class SocialError extends Error {
  constructor(
    message: string,
    public readonly statusCode: 400 | 401 | 403 | 404
  ) {
    super(message);
    this.name = 'SocialError';
  }
}

function toCollectorProfileView(
  profile: StoredCollectorProfile,
  requesterUserId: string | null,
  isFollowing: boolean
): CollectorProfileView {
  return {
    id: profile.id,
    name: profile.name,
    profileVisibility: profile.profileVisibility,
    followersCount: profile.followersCount,
    followingCount: profile.followingCount,
    isFollowing,
    isOwnProfile: requesterUserId !== null && requesterUserId === profile.id,
  };
}

export async function updateMyProfileVisibility(
  userId: string,
  visibility: ProfileVisibility,
  repository: SocialRepository
): Promise<CollectorProfileView> {
  const updated = await repository.updateProfileVisibility(userId, visibility);
  if (!updated) {
    throw new SocialError('Perfil não encontrado.', 404);
  }

  return toCollectorProfileView(updated, userId, false);
}

export async function getCollectorProfile(
  targetUserId: string,
  requesterUserId: string | null,
  repository: SocialRepository
): Promise<CollectorProfileView> {
  const profile = await repository.findProfileById(targetUserId);
  if (!profile || profile.isBanned) {
    throw new SocialError('Colecionador não encontrado.', 404);
  }

  const isFollowing =
    requesterUserId !== null && requesterUserId !== targetUserId
      ? await repository.isFollowing(requesterUserId, targetUserId)
      : false;

  return toCollectorProfileView(profile, requesterUserId, isFollowing);
}

export async function listCollectors(
  requesterUserId: string | null,
  repository: SocialRepository
): Promise<CollectorProfileView[]> {
  const profiles = await repository.listActiveProfiles();
  const followingSet = requesterUserId
    ? new Set(await repository.findFollowingIds(requesterUserId))
    : new Set<string>();

  return profiles.map((profile) =>
    toCollectorProfileView(
      profile,
      requesterUserId,
      followingSet.has(profile.id)
    )
  );
}

export async function followCollector(
  followerId: string,
  targetUserId: string,
  repository: SocialRepository
): Promise<FollowActionResponse> {

  const target = await repository.findProfileById(targetUserId);
  if(!target || target.isBanned){
    throw new SocialError('Não foi possível encontrar o perfil ou está banido.', 404);
  }
  if(targetUserId === followerId){
    throw new SocialError('Não é possível seguir a si mesmo.', 400);
  }

  await repository.createFollow(followerId, targetUserId);

  const followersCount = await repository.countFollowers(targetUserId);

  return {
    followingId: targetUserId,
    isFollowing: true,
    followersCount,
  };
}

export async function unfollowCollector(
  followerId: string,
  targetUserId: string,
  repository: SocialRepository
): Promise<FollowActionResponse> {
  const target = await repository.findProfileById(targetUserId);
  if (!target) {
    throw new SocialError('Colecionador não encontrado.', 404);
  }

  await repository.deleteFollow(followerId, targetUserId);
  const followersCount = await repository.countFollowers(targetUserId);

  return {
    followingId: targetUserId,
    isFollowing: false,
    followersCount,
  };
}

export function filterAndOrderFeedPosts(
  posts: readonly StoredPostRecord[],
  followedUserIds: ReadonlySet<string>
): StoredPostRecord[] {
  return posts
    .filter((post) => {
      const isFollowed = followedUserIds.has(post.authorId);
      const isPublicPost = post.visibility === 'PUBLIC';
      const isPublicProfile = post.author.profileVisibility === 'PUBLIC';

      return isFollowed && isPublicPost && isPublicProfile;
    })
    .sort((a, b) => {
      if (a.createdAt > b.createdAt) return -1;
      if (a.createdAt < b.createdAt) return 1;
      return b.id.localeCompare(a.id);
    });
}

export async function getFollowingFeed(
  requesterUserId: string,
  repository: SocialRepository,
  s3Storage: S3StorageProvider
): Promise<PostView[]> {
  const followedIds = await repository.findFollowingIds(requesterUserId);
  if (followedIds.length === 0) {
    return [];
  }

  const candidatePosts = await repository.findFeedCandidatePosts(followedIds);
  const orderedAuthorizedPosts = filterAndOrderFeedPosts(
    candidatePosts,
    new Set(followedIds)
  );

  const likedPostIds =
    orderedAuthorizedPosts.length > 0
      ? new Set(
          await repository.findLikedPostIds(
            requesterUserId,
            orderedAuthorizedPosts.map((post) => post.id)
          )
        )
      : new Set<string>();

  return Promise.all(
    orderedAuthorizedPosts.map((post) =>
      toPostView(post, s3Storage, likedPostIds.has(post.id))
    )
  );
}
