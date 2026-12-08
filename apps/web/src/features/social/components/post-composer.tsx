'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  Globe,
  ImagePlus,
  Lock,
  Tag,
  X,
} from 'lucide-react';
import {
  ALLOWED_PHOTO_MIME_TYPES,
  ListingSaleTypeLabels,
  MAX_PHOTO_SIZE_BYTES,
  MAX_POST_CONTENT_LENGTH,
  MAX_POST_PHOTOS,
  type AllowedPhotoMimeType,
  type ListListingsResponse,
  type ListingView,
  type PostView,
  type PostVisibility,
  type PresignUploadResponse,
} from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatBrlFromCents } from '@/lib/format';
import { Button, Card, Modal, Textarea } from '@/components/ui';
import { UserAvatar } from './user-avatar';

type StagedPostPhoto = {
  s3Key: string;
  fileName: string;
  previewUrl: string;
};

type ComposerIntent = 'text' | 'photo' | 'listing';

export interface PostComposerProps {
  userId: string;
  userName: string;
  onPostCreated: (post: PostView) => void;
}

/** Caixa estilo LinkedIn ("Começar publicação") com modal completo de criação de post. */
export function PostComposer({
  userId,
  userName,
  onPostCreated,
}: PostComposerProps) {
  const formId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [intent, setIntent] = useState<ComposerIntent>('text');

  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<PostVisibility>('PUBLIC');
  const [linkedListingId, setLinkedListingId] = useState('');
  const [availableListings, setAvailableListings] = useState<ListingView[]>([]);
  const [stagedPhotos, setStagedPhotos] = useState<StagedPostPhoto[]>([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewUrlsRef = useRef<string[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const listingSelectRef = useRef<HTMLSelectElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!userId) {
      setAvailableListings([]);
      return;
    }

    const controller = new AbortController();
    apiClient<ListListingsResponse>(
      `/listings?status=DISPONIVEL&sellerId=${encodeURIComponent(userId)}`,
      {
        signal: controller.signal,
      },
    )
      .then((response) => {
        setAvailableListings(response.items);
      })
      .catch(() => {
        // Se não carregar a lista de anúncios, o campo permanece opcional sem bloquear o post.
      });

    return () => controller.abort();
  }, [userId, isOpen]);

  useEffect(() => {
    return () => {
      for (const url of previewUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      if (intent === 'listing') {
        listingSelectRef.current?.focus();
      } else if (intent === 'photo') {
        fileInputRef.current?.click();
      } else {
        textareaRef.current?.focus();
      }
    }, 60);

    return () => window.clearTimeout(timer);
  }, [isOpen, intent]);

  function openComposer(nextIntent: ComposerIntent) {
    setError(null);
    setIntent(nextIntent);
    setIsOpen(true);
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setError(null);

    if (stagedPhotos.length + files.length > MAX_POST_PHOTOS) {
      setError(`Envie no máximo ${MAX_POST_PHOTOS} fotos por post.`);
      event.target.value = '';
      return;
    }

    setIsUploadingPhoto(true);
    try {
      const uploadedBatch: StagedPostPhoto[] = [];

      for (const file of Array.from(files)) {
        if (!ALLOWED_PHOTO_MIME_TYPES.includes(file.type as AllowedPhotoMimeType)) {
          throw new Error(
            `O arquivo "${file.name}" não é suportado. Use apenas JPEG, PNG ou WebP.`
          );
        }

        if (file.size > MAX_PHOTO_SIZE_BYTES) {
          throw new Error(
            `O arquivo "${file.name}" excede o limite máximo de 5 MB por foto.`
          );
        }

        const presigned = await apiClient<PresignUploadResponse>(
          '/posts/media/presign-upload',
          {
            method: 'POST',
            body: JSON.stringify({
              fileName: file.name,
              contentType: file.type,
              fileSize: file.size,
            }),
          }
        );

        const previewUrl = URL.createObjectURL(file);
        previewUrlsRef.current.push(previewUrl);

        uploadedBatch.push({
          s3Key: presigned.s3Key,
          fileName: file.name,
          previewUrl,
        });
      }

      setStagedPhotos((prev) => [...prev, ...uploadedBatch]);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : 'Não foi possível preparar a foto para upload.'
      );
    } finally {
      setIsUploadingPhoto(false);
      event.target.value = '';
    }
  }

  function handleRemovePhoto(s3Key: string) {
    setStagedPhotos((prev) => {
      const target = prev.find((item) => item.s3Key === s3Key);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current = previewUrlsRef.current.filter(
          (url) => url !== target.previewUrl
        );
      }
      return prev.filter((item) => item.s3Key !== s3Key);
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmed = content.trim();
    if (!trimmed) {
      setError('Escreva uma mensagem antes de publicar.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await apiClient<PostView>('/posts', {
        method: 'POST',
        body: JSON.stringify({
          content: trimmed,
          visibility,
          linkedListingId: linkedListingId || null,
          photoKeys: stagedPhotos.map((item) => item.s3Key),
        }),
      });

      for (const photo of stagedPhotos) {
        URL.revokeObjectURL(photo.previewUrl);
      }
      previewUrlsRef.current = [];
      setContent('');
      setVisibility('PUBLIC');
      setLinkedListingId('');
      setStagedPhotos([]);
      setIsOpen(false);
      onPostCreated(created);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Não foi possível publicar o post.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <Card surface="dark" padding="sm" className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <UserAvatar name={userName} size="md" />
          <button
            type="button"
            onClick={() => openComposer('text')}
            className="h-11 flex-1 rounded-full border border-border-dark-strong bg-surface-recessed px-4 text-left text-body-sm font-medium text-ink-on-dark-muted transition-colors duration-150 hover:border-ink-on-dark-subtle hover:bg-surface-hover hover:text-ink-on-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Começar publicação
          </button>
        </div>

        <div className="flex items-center justify-around border-t border-border-dark pt-2">
          <button
            type="button"
            onClick={() => openComposer('photo')}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-body-sm font-semibold text-ink-on-dark-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink-on-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ImagePlus className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Foto</span>
          </button>

          <button
            type="button"
            onClick={() => openComposer('listing')}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-body-sm font-semibold text-ink-on-dark-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink-on-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Tag className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Vincular anúncio</span>
          </button>
        </div>
      </Card>

      <Modal
        open={isOpen}
        onClose={() => {
          if (!isSubmitting) setIsOpen(false);
        }}
        title="Criar publicação"
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={isSubmitting}
              onClick={() => setIsOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="primary"
              disabled={isSubmitting || isUploadingPhoto}
            >
              {isSubmitting ? 'Publicando...' : 'Publicar'}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <UserAvatar name={userName} size="sm" />
              <div className="flex flex-col">
                <span className="text-body-sm font-bold text-ink-on-dark">
                  {userName}
                </span>
                <span className="text-caption text-ink-on-dark-subtle">
                  {visibility === 'PUBLIC'
                    ? 'Visível para toda a comunidade'
                    : 'Visível apenas para você'}
                </span>
              </div>
            </div>

            <div
              role="group"
              aria-label="Visibilidade do post"
              className="inline-flex rounded-md border border-border-dark bg-surface-recessed p-1"
            >
              <button
                type="button"
                onClick={() => setVisibility('PUBLIC')}
                aria-pressed={visibility === 'PUBLIC'}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-caption font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  visibility === 'PUBLIC'
                    ? 'bg-accent text-ink-on-accent'
                    : 'text-ink-on-dark-muted hover:text-ink-on-dark'
                )}
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                Público
              </button>
              <button
                type="button"
                onClick={() => setVisibility('PRIVATE')}
                aria-pressed={visibility === 'PRIVATE'}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-caption font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  visibility === 'PRIVATE'
                    ? 'bg-accent text-ink-on-accent'
                    : 'text-ink-on-dark-muted hover:text-ink-on-dark'
                )}
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Privado
              </button>
            </div>
          </div>

          <Textarea
            ref={textareaRef}
            label="Sobre o que você quer falar?"
            placeholder="Mostre cartas da sua coleção, aberturas ou trocas. Links externos não são permitidos."
            value={content}
            onChange={(event) => setContent(event.target.value)}
            maxLength={MAX_POST_CONTENT_LENGTH}
            rows={5}
            hint={`${content.length} / ${MAX_POST_CONTENT_LENGTH} caracteres · Somente links internos de anúncios são permitidos.`}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="post-linked-listing"
                className="text-body-sm font-semibold text-ink-on-dark"
              >
                Vincular meu anúncio (opcional)
              </label>
              <select
                ref={listingSelectRef}
                id="post-linked-listing"
                value={linkedListingId}
                onChange={(event) => setLinkedListingId(event.target.value)}
                disabled={availableListings.length === 0}
                className="h-10 w-full rounded-md border border-border-dark bg-surface-recessed px-3 text-body-sm text-ink-on-dark transition-colors hover:border-border-dark-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="">
                  {availableListings.length === 0
                    ? 'Você não possui anúncios disponíveis'
                    : 'Nenhum anúncio vinculado'}
                </option>
                {availableListings.map((listing) => (
                  <option key={listing.id} value={listing.id}>
                    {listing.card.name} ({ListingSaleTypeLabels[listing.saleType]} ·{' '}
                    {formatBrlFromCents(listing.priceInCents)})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-body-sm font-semibold text-ink-on-dark">
                Fotos ({stagedPhotos.length}/{MAX_POST_PHOTOS})
              </span>
              <label
                className={cn(
                  'inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-border-dark bg-surface-recessed px-3 text-body-sm font-semibold text-ink-on-dark transition-colors hover:border-border-dark-strong',
                  (isUploadingPhoto || stagedPhotos.length >= MAX_POST_PHOTOS) &&
                    'pointer-events-none opacity-50'
                )}
              >
                <ImagePlus className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>
                  {isUploadingPhoto ? 'Preparando...' : 'Adicionar fotos (JPEG/PNG/WebP)'}
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={isUploadingPhoto || stagedPhotos.length >= MAX_POST_PHOTOS}
                  onChange={handleFileSelect}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {stagedPhotos.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stagedPhotos.map((photo) => (
                <div
                  key={photo.s3Key}
                  className="relative overflow-hidden rounded-md border border-border-dark bg-surface-recessed"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.previewUrl}
                    alt={`Prévia de ${photo.fileName}`}
                    className="h-24 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(photo.s3Key)}
                    aria-label={`Remover foto ${photo.fileName}`}
                    className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-primary/90 text-ink-on-dark hover:bg-semantic-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-semantic-error/40 bg-semantic-error/15 px-3 py-2.5 text-body-sm text-semantic-error-soft"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </form>
      </Modal>
    </>
  );
}
