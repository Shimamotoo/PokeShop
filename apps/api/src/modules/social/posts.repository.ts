import type { PrismaClient } from '@pokeshop/database';
import type {
  ListingSaleType,
  OrderStatusType,
  PostVisibility,
} from '@pokeshop/shared';

export type StoredPostPhoto = {
  id: string;
  s3Key: string;
  orderIndex: number;
};

export type StoredPostAuthor = {
  id: string;
  name: string;
  profileVisibility: PostVisibility;
};

export type StoredPostLinkedListing = {
  id: string;
  sellerId: string;
  sellerProfileVisibility: PostVisibility;
  saleType: ListingSaleType;
  priceInCents: number;
  startingPriceInCents: number | null;
  status: OrderStatusType;
  card: {
    name: string;
    setName: string;
  };
};

export type StoredPostRecord = {
  id: string;
  authorId: string;
  content: string;
  visibility: PostVisibility;
  linkedListingId: string | null;
  createdAt: Date;
  updatedAt: Date;
  author: StoredPostAuthor;
  photos: StoredPostPhoto[];
  linkedListing: StoredPostLinkedListing | null;
};

export type CreatePostRecordInput = {
  authorId: string;
  content: string;
  visibility: PostVisibility;
  linkedListingId: string | null;
  photoKeys: string[];
};

export type FindPostsFilter = {
  authorId?: string;
  onlyPublic?: boolean;
};

export type PostMediaAccessContext = {
  s3Key: string;
  postId: string;
  authorId: string;
  visibility: PostVisibility;
  authorProfileVisibility: PostVisibility;
};

export interface PostsRepository {
  create(data: CreatePostRecordInput): Promise<StoredPostRecord>;
  findById(postId: string): Promise<StoredPostRecord | null>;
  findMany(filter: FindPostsFilter): Promise<StoredPostRecord[]>;
  findListingById(listingId: string): Promise<StoredPostLinkedListing | null>;
  findPostMediaAccessContext(s3Key: string): Promise<PostMediaAccessContext | null>;
}

export const postInclude = {
  author: {
    select: {
      id: true,
      name: true,
      profileVisibility: true,
    },
  },
  photos: {
    orderBy: {
      orderIndex: 'asc' as const,
    },
    select: {
      id: true,
      s3Key: true,
      orderIndex: true,
    },
  },
  linkedListing: {
    select: {
      id: true,
      sellerId: true,
      saleType: true,
      priceInCents: true,
      startingPriceInCents: true,
      status: true,
      seller: {
        select: {
          profileVisibility: true,
        },
      },
      card: {
        select: {
          name: true,
          setName: true,
        },
      },
    },
  },
};

export type RawPrismaPostRow = Omit<StoredPostRecord, 'linkedListing'> & {
  linkedListing: {
    id: string;
    sellerId: string;
    saleType: ListingSaleType;
    priceInCents: number;
    startingPriceInCents: number | null;
    status: OrderStatusType;
    seller: {
      profileVisibility: PostVisibility;
    };
    card: {
      name: string;
      setName: string;
    };
  } | null;
};

export function mapPrismaPost(row: RawPrismaPostRow): StoredPostRecord {
  return {
    id: row.id,
    authorId: row.authorId,
    content: row.content,
    visibility: row.visibility,
    linkedListingId: row.linkedListingId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    author: row.author,
    photos: row.photos,
    linkedListing: row.linkedListing
      ? {
          id: row.linkedListing.id,
          sellerId: row.linkedListing.sellerId,
          sellerProfileVisibility: row.linkedListing.seller.profileVisibility,
          saleType: row.linkedListing.saleType,
          priceInCents: row.linkedListing.priceInCents,
          startingPriceInCents: row.linkedListing.startingPriceInCents,
          status: row.linkedListing.status,
          card: row.linkedListing.card,
        }
      : null,
  };
}

export function createPrismaPostsRepository(prisma: PrismaClient): PostsRepository {
  return {
    async create(data: CreatePostRecordInput): Promise<StoredPostRecord> {
      const created = await prisma.post.create({
        data: {
          authorId: data.authorId,
          content: data.content,
          visibility: data.visibility,
          linkedListingId: data.linkedListingId,
          photos: {
            create: data.photoKeys.map((s3Key, index) => ({
              s3Key,
              orderIndex: index,
            })),
          },
        },
        include: postInclude,
      });

      return mapPrismaPost(created);
    },

    async findById(postId: string): Promise<StoredPostRecord | null> {
      const found = await prisma.post.findUnique({
        where: { id: postId },
        include: postInclude,
      });

      return found ? mapPrismaPost(found) : null;
    },

    async findMany(filter: FindPostsFilter): Promise<StoredPostRecord[]> {
      const rows = await prisma.post.findMany({
        where: {
          ...(filter.authorId ? { authorId: filter.authorId } : {}),
          ...(filter.onlyPublic
            ? {
                visibility: 'PUBLIC',
                author: { profileVisibility: 'PUBLIC' },
              }
            : {}),
        },
        orderBy: [{ createdAt: 'desc' }],
        include: postInclude,
      });

      return rows.map(mapPrismaPost);
    },

    async findListingById(listingId: string): Promise<StoredPostLinkedListing | null> {
      const listing = await prisma.listing.findUnique({
        where: { id: listingId },
        select: {
          id: true,
          sellerId: true,
          saleType: true,
          priceInCents: true,
          startingPriceInCents: true,
          status: true,
          seller: {
            select: {
              profileVisibility: true,
            },
          },
          card: {
            select: {
              name: true,
              setName: true,
            },
          },
        },
      });

      if (!listing) {
        return null;
      }

      return {
        id: listing.id,
        sellerId: listing.sellerId,
        sellerProfileVisibility: listing.seller.profileVisibility,
        saleType: listing.saleType,
        priceInCents: listing.priceInCents,
        startingPriceInCents: listing.startingPriceInCents,
        status: listing.status,
        card: listing.card,
      };
    },

    async findPostMediaAccessContext(
      s3Key: string
    ): Promise<PostMediaAccessContext | null> {
      const postPhoto = await prisma.postPhoto.findFirst({
        where: { s3Key },
        include: {
          post: {
            select: {
              id: true,
              authorId: true,
              visibility: true,
              author: {
                select: {
                  profileVisibility: true,
                },
              },
            },
          },
        },
      });

      if (!postPhoto) {
        return null;
      }

      return {
        s3Key: postPhoto.s3Key,
        postId: postPhoto.post.id,
        authorId: postPhoto.post.authorId,
        visibility: postPhoto.post.visibility,
        authorProfileVisibility: postPhoto.post.author.profileVisibility,
      };
    },
  };
}
