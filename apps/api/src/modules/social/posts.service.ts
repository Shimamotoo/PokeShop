import {
  ALLOWED_PHOTO_MIME_TYPES,
  MAX_PHOTO_SIZE_BYTES,
  MAX_POST_COMMENT_LENGTH,
  MAX_POST_CONTENT_LENGTH,
  MAX_POST_PHOTOS,
  type AllowedPhotoMimeType,
  type CreatePostCommentInput,
  type CreatePostInput,
  type ListPostsQuery,
  type PostCommentView,
  type PostLikeResponse,
  type PostView,
  type PostVisibility,
  type PresignUploadRequest,
} from '@pokeshop/shared';
import type {
  PresignedDownloadResult,
  PresignedUploadResult,
  S3StorageProvider,
} from '../listings/s3-storage.provider.js';
import type {
  PostsRepository,
  StoredPostComment,
  StoredPostRecord,
} from './posts.repository.js';
import { assert } from 'node:console';

export class PostError extends Error {
  constructor(
    message: string,
    public readonly statusCode: 400 | 401 | 403 | 404
  ) {
    super(message);
    this.name = 'PostError';
  }
}

export const DEFAULT_ALLOWED_INTERNAL_ORIGINS: readonly string[] = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
  'https://pokeshop.com.br',
  'https://www.pokeshop.com.br',
  ...(process.env.WEB_APP_URL ? [process.env.WEB_APP_URL] : []),
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ABSOLUTE_URL_REGEX = /(?:https?:\/\/|www\.)[^\s]+/gi;
const RELATIVE_LISTING_REGEX = /(?:^|\s)\/listings\/([^\s]+)/gi;
const TRAILING_PUNCTUATION_REGEX = /[.,;!?)}\]]+$/;

function extractListingUuidFromPathname(pathname: string): string | null {
  const normalizedPath = pathname.replace(/\/+$/, '');
  const match = /^\/listings\/([^/]+)$/.exec(normalizedPath);
  if (!match) {
    return null;
  }

  const candidateId = match[1];
  return UUID_REGEX.test(candidateId) ? candidateId : null;
}

export function validateAndExtractPostLinks(
  content: string,
  linkedListingId: string | null | undefined,
  allowedOrigins: readonly string[] = DEFAULT_ALLOWED_INTERNAL_ORIGINS
): string[] {
  const listingIds = new Set<string>();

  if (linkedListingId) {
    listingIds.add(linkedListingId);
  }

  const normalizedAllowedOrigins = new Set(
    allowedOrigins.map((origin) => origin.replace(/\/+$/, '').toLowerCase())
  );

  const absoluteMatches = content.match(ABSOLUTE_URL_REGEX) ?? [];

  for (const rawMatch of absoluteMatches) {
    const cleaned = rawMatch.replace(TRAILING_PUNCTUATION_REGEX, '');
    const urlToParse = cleaned.toLowerCase().startsWith('www.')
      ? `https://${cleaned}`
      : cleaned;

    let parsed: URL;
    try {
      parsed = new URL(urlToParse);
    } catch {
      throw new PostError('Link inválido no conteúdo do post.', 400);
    }

    if (!normalizedAllowedOrigins.has(parsed.origin.toLowerCase())) {
      throw new PostError(
        'Links externos não são permitidos. Vincule apenas anúncios internos do PokeShop.',
        400
      );
    }

    const extractedId = extractListingUuidFromPathname(parsed.pathname);
    if (!extractedId) {
      throw new PostError(
        'Apenas links diretos para anúncios internos válidos (/listings/<id>) são permitidos.',
        400
      );
    }

    listingIds.add(extractedId);
  }

  for (const match of content.matchAll(RELATIVE_LISTING_REGEX)) {
    const rawCandidate = match[1].replace(TRAILING_PUNCTUATION_REGEX, '');
    if (!UUID_REGEX.test(rawCandidate)) {
      throw new PostError(
        'Link de anúncio interno inválido no conteúdo do post.',
        400
      );
    }
    listingIds.add(rawCandidate);
  }

  return Array.from(listingIds);
}

export function assertCanAccessPost(
  post: {
    authorId: string;
    visibility: PostVisibility;
    authorProfileVisibility?: PostVisibility;
  },
  requesterUserId: string | null
): void {
  if (requesterUserId !== null && requesterUserId === post.authorId) {
    return;
  }

  const authorVisibility = post.authorProfileVisibility ?? 'PUBLIC';
  if (post.visibility === 'PUBLIC' && authorVisibility === 'PUBLIC') {
    return;
  }

  throw new PostError(
    'Você não tem permissão para acessar este conteúdo privado.',
    403
  );
}

export async function requestPostPhotoUploadPresign(
  authorId: string,
  input: PresignUploadRequest,
  s3Storage: S3StorageProvider
): Promise<PresignedUploadResult> {
  if (!ALLOWED_PHOTO_MIME_TYPES.includes(input.contentType as AllowedPhotoMimeType)) {
    throw new PostError(
      'Formato de imagem inválido. Utilize apenas JPEG, PNG ou WebP.',
      400
    );
  }

  if (input.fileSize <= 0 || input.fileSize > MAX_PHOTO_SIZE_BYTES) {
    throw new PostError('Cada foto deve ter no máximo 5 MB.', 400);
  }

  return s3Storage.createPresignedUploadUrl({
    sellerId: authorId,
    prefix: 'posts',
    fileName: input.fileName.trim(),
    contentType: input.contentType,
    fileSize: input.fileSize,
  });
}

export async function toPostView(
  post: StoredPostRecord,
  s3Storage: S3StorageProvider,
  likedByMe = false
): Promise<PostView> {
  const photos = await Promise.all(
    post.photos.map(async (photo) => {
      const signed = await s3Storage.createPresignedDownloadUrl(photo.s3Key);
      return {
        id: photo.id,
        s3Key: photo.s3Key,
        url: signed.downloadUrl,
        orderIndex: photo.orderIndex,
      };
    })
  );

  return {
    id: post.id,
    authorId: post.authorId,
    content: post.content,
    visibility: post.visibility,
    linkedListingId: post.linkedListingId,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
    author: {
      id: post.author.id,
      name: post.author.name,
    },
    photos,
    linkedListing: post.linkedListing
      ? {
        id: post.linkedListing.id,
        cardName: post.linkedListing.card.name,
        setName: post.linkedListing.card.setName,
        saleType: post.linkedListing.saleType,
        priceInCents: post.linkedListing.priceInCents,
        startingPriceInCents: post.linkedListing.startingPriceInCents,
        status: post.linkedListing.status,
      }
      : null,
    likesCount: post.likesCount,
    commentsCount: post.commentsCount,
    likedByMe,
  };
}

export async function publishPost(
  authorId: string,
  input: CreatePostInput,
  repository: PostsRepository,
  s3Storage: S3StorageProvider
): Promise<PostView> {
  const normalizedContent = input.content.trim();
  if (!normalizedContent || normalizedContent.length > MAX_POST_CONTENT_LENGTH) {
    throw new PostError(
      'O conteúdo do post é obrigatório e deve ter no máximo 2000 caracteres.',
      400
    );
  }

  const normalizedPhotoKeys = (input.photoKeys ?? []).map((key) => key.trim());
  if (
    normalizedPhotoKeys.length > MAX_POST_PHOTOS ||
    normalizedPhotoKeys.some((key) => key.length === 0)
  ) {
    throw new PostError('O post pode conter no máximo 4 fotos válidas.', 400);
  }

  // Anti-IDOR: impede que o autor associe chaves S3 pertencentes a outro usuário ou a outro módulo.
  const expectedPrefix = `posts/${authorId}/`;
  if (normalizedPhotoKeys.some((key) => !key.startsWith(expectedPrefix))) {
    throw new PostError('Chave de mídia inválida para este usuário.', 400);
  }

  const referencedListingIds = validateAndExtractPostLinks(
    normalizedContent,
    input.linkedListingId
  );

  for (const listingId of referencedListingIds) {
    const listing = await repository.findListingById(listingId);
    if (!listing) {
      throw new PostError('Anúncio interno vinculado não encontrado.', 404);
    }
    if (listing.status === 'CANCELADO') {
      throw new PostError('Não é possível vincular um anúncio cancelado.', 400);
    }
    if (
      listing.sellerProfileVisibility === 'PRIVATE' &&
      listing.sellerId !== authorId
    ) {
      throw new PostError('Anúncio interno vinculado não está disponível.', 403);
    }
  }

  const effectiveLinkedListingId =
    input.linkedListingId ?? referencedListingIds[0] ?? null;

  const created = await repository.create({
    authorId,
    content: normalizedContent,
    visibility: input.visibility ?? 'PUBLIC',
    linkedListingId: effectiveLinkedListingId,
    photoKeys: normalizedPhotoKeys,
  });

  return toPostView(created, s3Storage, false);
}

export async function listPosts(
  query: ListPostsQuery,
  requesterUserId: string | null,
  repository: PostsRepository,
  s3Storage: S3StorageProvider
): Promise<PostView[]> {
  const wantsMine = query.mine === 'true';

  if (wantsMine && !requesterUserId) {
    throw new PostError(
      'Autenticação necessária para consultar seus posts.',
      401
    );
  }

  const isOwnQuery =
    wantsMine ||
    (Boolean(query.authorId) &&
      requesterUserId !== null &&
      query.authorId === requesterUserId);

  const records = await repository.findMany({
    authorId: wantsMine ? (requesterUserId ?? undefined) : query.authorId,
    onlyPublic: !isOwnQuery,
  });

  const visibleRecords = isOwnQuery
    ? records
    : records.filter(
        (record) =>
          record.visibility === 'PUBLIC' &&
          record.author.profileVisibility === 'PUBLIC'
      );

  const likedPostIds =
    requesterUserId !== null && visibleRecords.length > 0
      ? new Set(
          await repository.findLikedPostIds(
            requesterUserId,
            visibleRecords.map((record) => record.id)
          )
        )
      : new Set<string>();

  return Promise.all(
    visibleRecords.map((record) =>
      toPostView(record, s3Storage, likedPostIds.has(record.id))
    )
  );
}

export async function getPostDetails(
  postId: string,
  requesterUserId: string | null,
  repository: PostsRepository,
  s3Storage: S3StorageProvider
): Promise<PostView> {
  const post = await repository.findById(postId);
  if (!post) {
    throw new PostError('Post não encontrado.', 404);
  }

  assertCanAccessPost(
    {
      authorId: post.authorId,
      visibility: post.visibility,
      authorProfileVisibility: post.author.profileVisibility,
    },
    requesterUserId
  );

  const likedIds =
    requesterUserId !== null
      ? await repository.findLikedPostIds(requesterUserId, [post.id])
      : [];

  return toPostView(post, s3Storage, likedIds.includes(post.id));
}

function toPostCommentView(comment: StoredPostComment): PostCommentView {
  return {
    id: comment.id,
    postId: comment.postId,
    authorId: comment.authorId,
    content: comment.content,
    createdAt: comment.createdAt.toISOString(),
    updatedAt: comment.updatedAt.toISOString(),
    author: {
      id: comment.author.id,
      name: comment.author.name,
    },
  };
}

async function applyPostLikeAction(
  postId: string,
  requesterUserId: string,
  action: 'like' | 'unlike',
  repository: PostsRepository
): Promise<PostLikeResponse> {
  const post = await repository.findById(postId);
  if(!post){
    throw new PostError("Post não encontrado", 404)
  }

  assertCanAccessPost(
    {
      authorId: post.authorId,
      visibility: post.visibility,
      authorProfileVisibility: post.author.profileVisibility,
    },
    requesterUserId
  );  
  
  if(action === "like"){ 
    await repository.likePost(postId, requesterUserId)
  } else {
    await repository.unlikePost(postId, requesterUserId) 
  }

  const likesCount = await repository.countLikes(postId);

  return{
    postId,
    likedByMe: action === "like",
    likesCount
  }
}

export async function likePost(
  postId: string,
  requesterUserId: string,
  repository: PostsRepository
): Promise<PostLikeResponse> {
  return applyPostLikeAction(postId, requesterUserId, 'like', repository);
}

export async function unlikePost(
  postId: string,
  requesterUserId: string,
  repository: PostsRepository
): Promise<PostLikeResponse> {
  return applyPostLikeAction(postId, requesterUserId, 'unlike', repository);
}

export async function createPostComment(
  postId: string,
  requesterUserId: string,
  input: CreatePostCommentInput,
  repository: PostsRepository
): Promise<PostCommentView> {
  const normalizedContent = input.content.trim();
  if (!normalizedContent || normalizedContent.length > MAX_POST_COMMENT_LENGTH) {
    throw new PostError(
      'O comentário é obrigatório e deve ter no máximo 1000 caracteres.',
      400
    );
  }

  const post = await repository.findById(postId);
  if (!post) {
    throw new PostError('Post não encontrado.', 404);
  }

  assertCanAccessPost(
    {
      authorId: post.authorId,
      visibility: post.visibility,
      authorProfileVisibility: post.author.profileVisibility,
    },
    requesterUserId
  );

  const created = await repository.createComment({
    postId,
    authorId: requesterUserId,
    content: normalizedContent,
  });

  return toPostCommentView(created);
}

export async function listPostComments(
  postId: string,
  requesterUserId: string | null,
  repository: PostsRepository
): Promise<PostCommentView[]> {
  const post = await repository.findById(postId);
  if (!post) {
    throw new PostError('Post não encontrado.', 404);
  }

  assertCanAccessPost(
    {
      authorId: post.authorId,
      visibility: post.visibility,
      authorProfileVisibility: post.author.profileVisibility,
    },
    requesterUserId
  );

  const comments = await repository.findCommentsByPostId(postId);
  return comments.map(toPostCommentView);
}

export async function authorizeAndSignPostMediaRead(
  s3Key: string,
  requesterUserId: string | null,
  repository: PostsRepository,
  s3Storage: S3StorageProvider
): Promise<PresignedDownloadResult> {
  const context = await repository.findPostMediaAccessContext(s3Key);
  if (!context) {
    throw new PostError('Mídia não encontrada.', 404);
  }

  // Policy Gate (ADR-003): valida visibilidade combinada (perfil + post) e autoria antes de assinar a Presigned GET URL
  assertCanAccessPost(
    {
      authorId: context.authorId,
      visibility: context.visibility,
      authorProfileVisibility: context.authorProfileVisibility,
    },
    requesterUserId
  );

  return s3Storage.createPresignedDownloadUrl(context.s3Key);
}
