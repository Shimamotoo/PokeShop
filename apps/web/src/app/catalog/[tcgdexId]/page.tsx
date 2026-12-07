'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, Camera, PackageOpen, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  ALLOWED_PHOTO_MIME_TYPES,
  CardCondition,
  CardConditionLabels,
  CardLanguage,
  CardLanguageLabels,
  ListingSaleTypeLabels,
  MAX_LISTING_PHOTOS,
  MAX_PHOTO_SIZE_BYTES,
  type AllowedPhotoMimeType,
  type CardConditionType,
  type CardLanguageType,
  type CatalogCard,
  type ListingSaleType,
  type ListingView,
  type ListListingsResponse,
  type PresignUploadResponse,
} from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import { formatBrlFromCents } from '@/lib/format';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/use-auth';
import { NegotiationsNavLink } from '@/features/chat/components/negotiations-nav-link';
import { RaritySymbol } from '@/features/catalog/components/rarity-symbol';
import { Badge, Button, Card, EmptyState, Input, Textarea, buttonVariants } from '@/components/ui';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';

type StagedPhoto = {
  s3Key: string;
  fileName: string;
  sizeBytes: number;
};

const CONDITION_DESCRIPTIONS: Record<CardConditionType, string> = {
  PERFEITO_ESTADO:
    'Sem dobras, riscos ou desgaste nas bordas (whitening); estado direto do booster.',
  POUCO_USADA: 'Levíssimas marcas quase imperceptíveis nas bordas ou cantos.',
  MARCAS_DE_USO: 'Desgaste visível de manuseio ou jogo, sem danos estruturais.',
  DANIFICADA: 'Vincos, dobras, manchas, marcas de umidade ou rasgos.',
};

const CONDITION_BADGE_VARIANT: Record<
  CardConditionType,
  'success' | 'info' | 'warning' | 'error'
> = {
  PERFEITO_ESTADO: 'success',
  POUCO_USADA: 'info',
  MARCAS_DE_USO: 'warning',
  DANIFICADA: 'error',
};

export default function CatalogCardPage() {
  const { tcgdexId } = useParams<{ tcgdexId: string }>();
  const { user } = useAuth();
  const [card, setCard] = useState<CatalogCard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [listings, setListings] = useState<ListingView[]>([]);
  const [, setIsLoadingListings] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [saleType, setSaleType] = useState<ListingSaleType>('PRECO_FIXO');
  const [priceInput, setPriceInput] = useState('');
  const [condition, setCondition] = useState<CardConditionType>(CardCondition.PERFEITO_ESTADO);
  const [language, setLanguage] = useState<CardLanguageType>(CardLanguage.PT_BR);
  const [edition, setEdition] = useState('');
  const [description, setDescription] = useState('');
  const [stagedPhotos, setStagedPhotos] = useState<StagedPhoto[]>([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const loadListings = useCallback(async (targetCardId: string) => {
    setIsLoadingListings(true);
    try {
      const response = await apiClient<ListListingsResponse>(
        `/listings?cardId=${encodeURIComponent(targetCardId)}`,
      );
      setListings(response.items);
    } catch {
      setListings([]);
    } finally {
      setIsLoadingListings(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    apiClient<CatalogCard>(`/catalog/cards/${encodeURIComponent(tcgdexId)}`, {
      signal: controller.signal,
    })
      .then((loadedCard) => {
        setCard(loadedCard);
        void loadListings(loadedCard.id);
      })
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error ? requestError.message : 'Carta não encontrada.',
          );
        }
      });
    return () => controller.abort();
  }, [tcgdexId, loadListings]);

  useEffect(() => {
    if (!isFormOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsFormOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFormOpen]);

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    setFormError(null);

    if (stagedPhotos.length + files.length > MAX_LISTING_PHOTOS) {
      setFormError(`Envie no máximo ${MAX_LISTING_PHOTOS} fotos por exemplar.`);
      event.target.value = '';
      return;
    }

    setIsUploadingPhoto(true);
    try {
      const uploadedBatch: StagedPhoto[] = [];

      for (const file of Array.from(files)) {
        if (!ALLOWED_PHOTO_MIME_TYPES.includes(file.type as AllowedPhotoMimeType)) {
          throw new Error(
            `O arquivo "${file.name}" não é suportado. Use apenas JPEG, PNG ou WebP.`,
          );
        }

        if (file.size > MAX_PHOTO_SIZE_BYTES) {
          throw new Error(
            `O arquivo "${file.name}" excede o limite máximo de 5 MB por foto.`,
          );
        }

        const presigned = await apiClient<PresignUploadResponse>(
          '/listings/media/presign-upload',
          {
            method: 'POST',
            body: JSON.stringify({
              fileName: file.name,
              contentType: file.type,
              fileSize: file.size,
            }),
          },
        );

        uploadedBatch.push({
          s3Key: presigned.s3Key,
          fileName: file.name,
          sizeBytes: file.size,
        });
      }

      setStagedPhotos((prev) => [...prev, ...uploadedBatch]);
    } catch (uploadErr) {
      setFormError(
        uploadErr instanceof Error
          ? uploadErr.message
          : 'Não foi possível preparar a foto para upload.',
      );
    } finally {
      setIsUploadingPhoto(false);
      event.target.value = '';
    }
  }

  function removeStagedPhoto(s3Key: string) {
    setStagedPhotos((prev) => prev.filter((item) => item.s3Key !== s3Key));
  }

  async function handlePublishListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!card) return;

    setFormError(null);
    setActionMessage(null);

    const normalizedPrice = Number(priceInput.replace(/\./g, '').replace(',', '.'));
    const priceInCents = Math.round(normalizedPrice * 100);

    if (!Number.isFinite(priceInCents) || priceInCents <= 0) {
      setFormError(
        saleType === 'PROPOSTAS'
          ? 'Informe um valor inicial mínimo válido maior que zero (ex: 120,00).'
          : 'Informe um preço válido maior que zero (ex: 149,90).',
      );
      return;
    }

    if (stagedPhotos.length < 1) {
      setFormError('Adicione pelo menos 1 foto real do exemplar físico.');
      return;
    }

    setIsSubmitting(true);
    try {
      const commonPayload = {
        cardId: card.id,
        condition,
        language: language.trim() || 'PT-BR',
        edition: edition.trim() || null,
        description: description.trim() || null,
        photoKeys: stagedPhotos.map((photo) => photo.s3Key),
      };

      const payload =
        saleType === 'PROPOSTAS'
          ? {
              ...commonPayload,
              saleType: 'PROPOSTAS' as const,
              startingPriceInCents: priceInCents,
            }
          : {
              ...commonPayload,
              saleType: 'PRECO_FIXO' as const,
              priceInCents,
            };

      await apiClient<ListingView>('/listings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setPriceInput('');
      setEdition('');
      setDescription('');
      setStagedPhotos([]);
      setIsFormOpen(false);
      setActionMessage(
        saleType === 'PROPOSTAS'
          ? 'Anúncio por propostas publicado com sucesso!'
          : 'Anúncio publicado com sucesso!',
      );
      await loadListings(card.id);
    } catch (submitErr) {
      setFormError(
        submitErr instanceof Error ? submitErr.message : 'Não foi possível publicar o anúncio.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCancelListing(listingId: string) {
    if (!card) return;
    setActionMessage(null);
    try {
      await apiClient<ListingView>(`/listings/${encodeURIComponent(listingId)}`, {
        method: 'DELETE',
      });
      setActionMessage('Anúncio cancelado e retirado da vitrine.');
      await loadListings(card.id);
    } catch (cancelErr) {
      setFormError(
        cancelErr instanceof Error ? cancelErr.message : 'Não foi possível cancelar o anúncio.',
      );
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-primary text-ink-on-dark">
      <SiteHeader
        rightSlot={
          <div className="flex items-center gap-3">
            <Link href="/" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Voltar</span>
            </Link>
            <NegotiationsNavLink />
          </div>
        }
      />

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-16 md:px-6">
        {card ? (
          <>
            <article className="mx-auto my-8 grid max-w-[1020px] items-start gap-8 md:my-12 md:grid-cols-[minmax(260px,380px)_minmax(0,1fr)] md:gap-12">
              <div className="mx-auto grid w-full max-w-[340px] place-items-center rounded-xl border border-border-dark bg-surface-recessed p-4 md:max-w-none">
                {card.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`${card.imageUrl}/high.png`}
                    alt={`Carta ${card.name}`}
                    className="block h-auto w-full"
                  />
                ) : (
                  <span className="py-12 text-center text-body-sm text-ink-on-dark-muted">
                    Imagem indisponível
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <h1 className="text-h2 font-extrabold tracking-tight text-ink-on-dark md:text-display">
                  {card.name}
                </h1>

                <dl className="mt-6 divide-y divide-border-dark rounded-lg border border-border-dark bg-surface-elevated px-5">
                  <div className="grid grid-cols-[130px_1fr] gap-4 py-3.5 text-body-sm md:grid-cols-[160px_1fr]">
                    <dt className="text-ink-on-dark-muted">Coleção</dt>
                    <dd className="font-semibold text-ink-on-dark">{card.setName}</dd>
                  </div>
                  <div className="grid grid-cols-[130px_1fr] gap-4 py-3.5 text-body-sm md:grid-cols-[160px_1fr]">
                    <dt className="text-ink-on-dark-muted">Número na coleção</dt>
                    <dd className="font-semibold text-ink-on-dark tabular-nums">
                      Nº {card.cardNumber}
                    </dd>
                  </div>
                  <div className="grid grid-cols-[130px_1fr] gap-4 py-3.5 text-body-sm md:grid-cols-[160px_1fr]">
                    <dt className="text-ink-on-dark-muted">Raridade</dt>
                    <dd className="inline-flex items-center gap-2 font-semibold text-ink-on-dark">
                      <RaritySymbol rarity={card.rarity} size="md" />
                      <span>{card.rarity}</span>
                    </dd>
                  </div>
                </dl>

                {user ? (
                  <div className="mt-6">
                    <Button variant="primary" size="md" onClick={() => setIsFormOpen(true)}>
                      Anunciar exemplar
                    </Button>
                  </div>
                ) : (
                  <div className="mt-6 rounded-lg border border-border-dark bg-surface-elevated p-4 text-body-sm leading-relaxed text-ink-on-dark-muted">
                    Visitantes podem consultar o catálogo e os anúncios públicos livremente. Para
                    anunciar um exemplar desta carta,{' '}
                    <Link
                      className="font-semibold text-ink-on-dark underline underline-offset-4 hover:text-accent"
                      href="/entrar"
                    >
                      entre na sua conta
                    </Link>{' '}
                    ou{' '}
                    <Link
                      className="font-semibold text-ink-on-dark underline underline-offset-4 hover:text-accent"
                      href="/cadastro"
                    >
                      crie um cadastro
                    </Link>
                    .
                  </div>
                )}
              </div>
            </article>

            {actionMessage && (
              <div
                role="status"
                className="mx-auto mb-6 max-w-[1020px] rounded-lg border border-semantic-success/40 bg-semantic-success/15 px-4 py-3 text-body-sm font-semibold text-semantic-success-soft"
              >
                {actionMessage}
              </div>
            )}

            {user && isFormOpen && (
              <div
                className="fixed inset-0 z-50 flex justify-end bg-black/75"
                onClick={() => setIsFormOpen(false)}
              >
                <aside
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="publish-listing-heading"
                  onClick={(event) => event.stopPropagation()}
                  className="flex h-[100dvh] w-full max-w-[560px] flex-col border-l border-border-dark-strong bg-surface-elevated text-ink-on-dark"
                >
                  <div className="flex items-start justify-between gap-4 border-b border-border-dark px-6 py-4">
                    <div className="min-w-0">
                      <h2
                        id="publish-listing-heading"
                        className="text-h4 font-bold tracking-tight text-ink-on-dark"
                      >
                        Anunciar exemplar — {card.name}
                      </h2>
                      <p className="mt-1 text-caption text-ink-on-dark-muted">
                        Cada anúncio corresponde a 1 exemplar físico real associado a esta carta do
                        catálogo.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsFormOpen(false)}
                      aria-label="Fechar formulário de anúncio"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-border-dark bg-surface-recessed text-ink-on-dark-muted transition-colors duration-150 hover:border-border-dark-strong hover:text-ink-on-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <X size={18} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto px-6 py-5">
                    {formError && (
                      <div
                        role="alert"
                        className="mb-4 rounded-lg border border-semantic-error/50 bg-semantic-error/15 px-4 py-3 text-body-sm text-semantic-error-soft"
                      >
                        {formError}
                      </div>
                    )}

                    <form className="flex flex-col gap-5" onSubmit={handlePublishListing}>
                      <fieldset className="border-0 p-0">
                        <legend className="mb-2.5 text-body-sm font-semibold text-ink-on-dark">
                          Modalidade de venda
                        </legend>
                        <div
                          className="grid gap-3 sm:grid-cols-2"
                          role="radiogroup"
                          aria-label="Modalidade de venda"
                        >
                          <label
                            className={cn(
                              'relative flex cursor-pointer flex-col gap-1.5 rounded-lg border p-3.5 transition-colors duration-150',
                              saleType === 'PRECO_FIXO'
                                ? 'border-accent bg-accent/10'
                                : 'border-border-dark bg-surface-recessed hover:border-border-dark-strong',
                            )}
                          >
                            <input
                              type="radio"
                              name="saleType"
                              value="PRECO_FIXO"
                              checked={saleType === 'PRECO_FIXO'}
                              onChange={() => setSaleType('PRECO_FIXO')}
                              className="sr-only"
                            />
                            <span className="text-body-sm font-bold text-ink-on-dark">
                              Preço Fixo
                            </span>
                            <span className="text-caption leading-relaxed text-ink-on-dark-muted">
                              Valor fechado à vista. O comprador reserva o exemplar aguardando sua
                              confirmação.
                            </span>
                          </label>

                          <label
                            className={cn(
                              'relative flex cursor-pointer flex-col gap-1.5 rounded-lg border p-3.5 transition-colors duration-150',
                              saleType === 'PROPOSTAS'
                                ? 'border-accent bg-accent/10'
                                : 'border-border-dark bg-surface-recessed hover:border-border-dark-strong',
                            )}
                          >
                            <input
                              type="radio"
                              name="saleType"
                              value="PROPOSTAS"
                              checked={saleType === 'PROPOSTAS'}
                              onChange={() => setSaleType('PROPOSTAS')}
                              className="sr-only"
                            />
                            <span className="text-body-sm font-bold text-ink-on-dark">
                              Por Propostas
                            </span>
                            <span className="text-caption leading-relaxed text-ink-on-dark-muted">
                              Defina um Valor inicial mínimo e receba propostas acima desse piso sem
                              prazo fixo de encerramento.
                            </span>
                          </label>
                        </div>
                      </fieldset>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <Input
                          id="listing-price"
                          label={
                            saleType === 'PROPOSTAS'
                              ? 'Valor inicial mínimo (R$)'
                              : 'Preço fixo (R$)'
                          }
                          type="text"
                          inputMode="decimal"
                          placeholder={saleType === 'PROPOSTAS' ? 'Ex: 120,00' : 'Ex: 149,90'}
                          value={priceInput}
                          onChange={(e) => setPriceInput(e.target.value)}
                          required
                        />

                        <div className="flex flex-col gap-1.5">
                          <label
                            htmlFor="listing-language"
                            className="text-body-sm font-semibold text-ink-on-dark"
                          >
                            Idioma do exemplar
                          </label>
                          <select
                            id="listing-language"
                            value={language}
                            onChange={(e) => setLanguage(e.target.value as CardLanguageType)}
                            required
                            className="h-10 w-full rounded-md border border-border-dark bg-surface-recessed px-3 text-body-sm text-ink-on-dark transition-colors duration-150 hover:border-border-dark-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                          >
                            {(Object.keys(CardLanguageLabels) as CardLanguageType[]).map(
                              (langCode) => (
                                <option key={langCode} value={langCode}>
                                  {CardLanguageLabels[langCode]}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                      </div>

                      <Input
                        id="listing-edition"
                        label="Edição / Acabamento (opcional)"
                        type="text"
                        placeholder="Ex: Foil, Reverse Foil, Promo"
                        value={edition}
                        onChange={(e) => setEdition(e.target.value)}
                      />

                      <fieldset className="border-0 p-0">
                        <legend className="mb-2.5 text-body-sm font-semibold text-ink-on-dark">
                          Condição física padronizada do exemplar
                        </legend>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {(Object.keys(CardConditionLabels) as CardConditionType[]).map(
                            (condKey) => (
                              <label
                                key={condKey}
                                className={cn(
                                  'relative flex cursor-pointer flex-col gap-1 rounded-lg border p-3 transition-colors duration-150',
                                  condition === condKey
                                    ? 'border-accent bg-accent/10'
                                    : 'border-border-dark bg-surface-recessed hover:border-border-dark-strong',
                                )}
                              >
                                <input
                                  type="radio"
                                  name="condition"
                                  value={condKey}
                                  checked={condition === condKey}
                                  onChange={() => setCondition(condKey)}
                                  className="sr-only"
                                />
                                <span className="text-body-sm font-bold text-ink-on-dark">
                                  {CardConditionLabels[condKey]}
                                </span>
                                <span className="text-caption leading-relaxed text-ink-on-dark-muted">
                                  {CONDITION_DESCRIPTIONS[condKey]}
                                </span>
                              </label>
                            ),
                          )}
                        </div>
                      </fieldset>

                      <Textarea
                        id="listing-description"
                        label="Observações sobre o exemplar (opcional)"
                        rows={3}
                        maxLength={2000}
                        placeholder="Descreva centralização, estado das bordas, superfície ou detalhes relevantes…"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                      />

                      <div className="flex flex-col gap-2">
                        <label
                          htmlFor="listing-photos-input"
                          className="text-body-sm font-semibold text-ink-on-dark"
                        >
                          Fotos reais do exemplar (1 a 5 fotos • JPEG, PNG ou WebP até 5 MB)
                        </label>
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border-dark-strong bg-surface-recessed p-3.5">
                          <label
                            htmlFor="listing-photos-input"
                            className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border-dark bg-surface-elevated px-3 py-2 text-body-sm font-semibold text-ink-on-dark transition-colors duration-150 hover:border-border-dark-strong"
                          >
                            <Camera size={16} aria-hidden="true" />
                            <span>
                              {isUploadingPhoto
                                ? 'Validando e assinando upload no S3…'
                                : 'Selecionar fotos do exemplar'}
                            </span>
                          </label>
                          <input
                            id="listing-photos-input"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            className="sr-only"
                            onChange={handleFileSelect}
                            disabled={isUploadingPhoto || stagedPhotos.length >= MAX_LISTING_PHOTOS}
                          />
                          <span className="text-caption text-ink-on-dark-muted tabular-nums">
                            {stagedPhotos.length} de {MAX_LISTING_PHOTOS} fotos anexadas
                          </span>
                        </div>

                        {stagedPhotos.length > 0 && (
                          <ul className="mt-1 flex flex-col gap-2">
                            {stagedPhotos.map((photo, index) => (
                              <li
                                key={photo.s3Key}
                                className="flex items-center gap-2 rounded-md border border-border-dark bg-surface-recessed px-3 py-2 text-caption"
                              >
                                <ShieldCheck
                                  size={14}
                                  aria-hidden="true"
                                  className="shrink-0 text-semantic-success-soft"
                                />
                                <span className="truncate font-medium text-ink-on-dark">
                                  #{index + 1} {photo.fileName}
                                </span>
                                <span className="shrink-0 text-ink-on-dark-subtle tabular-nums">
                                  ({Math.ceil(photo.sizeBytes / 1024)} KB • S3 privado)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeStagedPhoto(photo.s3Key)}
                                  aria-label={`Remover foto ${photo.fileName}`}
                                  className="ml-auto text-caption font-semibold text-semantic-error-soft hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                >
                                  Remover
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="pt-2">
                        <Button
                          type="submit"
                          variant="primary"
                          size="lg"
                          disabled={isSubmitting || isUploadingPhoto}
                          className="w-full"
                        >
                          Publicar anúncio
                        </Button>
                      </div>
                    </form>
                  </div>
                </aside>
              </div>
            )}

            <section
              aria-labelledby="available-listings-heading"
              className="mx-auto mt-8 max-w-[1020px] border-t border-border-dark pt-8"
            >
              <div className="mb-5 flex items-center justify-between gap-4">
                <h2
                  id="available-listings-heading"
                  className="text-h3 font-bold tracking-tight text-ink-on-dark"
                >
                  Exemplares anunciados
                </h2>
              </div>

              {listings.length === 0 ? (
                <EmptyState
                  icon={<PackageOpen size={28} />}
                  title="Nenhum exemplar anunciado no momento"
                  description={`Seja o primeiro colecionador a anunciar um exemplar físico de ${card.name} por preço fixo ou propostas.`}
                />
              ) : (
                <div className="flex flex-col gap-4">
                  {listings.map((item) => {
                    const isSellerOwner = user?.id === item.sellerId;
                    const displayPrice =
                      item.saleType === 'PROPOSTAS'
                        ? (item.startingPriceInCents ?? item.priceInCents)
                        : item.priceInCents;

                    return (
                      <Card
                        key={item.id}
                        surface="dark"
                        padding="md"
                        className="flex flex-col justify-between gap-5 md:flex-row md:items-center"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={CONDITION_BADGE_VARIANT[item.condition]}>
                              {CardConditionLabels[item.condition]}
                            </Badge>
                            {item.saleType === 'PROPOSTAS' && (
                              <Badge variant="accent">
                                {ListingSaleTypeLabels[item.saleType]}
                              </Badge>
                            )}
                            <Badge variant="neutral">{item.language}</Badge>
                            {item.edition && <Badge variant="neutral">{item.edition}</Badge>}
                            <Badge variant="neutral">
                              {item.photos.length}{' '}
                              {item.photos.length === 1 ? 'foto real' : 'fotos reais'}
                            </Badge>
                          </div>

                          <p className="mt-3 text-body-sm text-ink-on-dark-muted">
                            Anunciado por{' '}
                            <strong className="text-ink-on-dark">{item.seller.name}</strong>
                          </p>

                          {item.description && (
                            <p className="mt-1.5 max-w-[65ch] text-body-sm text-ink-on-dark-subtle">
                              {item.description}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col items-start gap-3 md:items-end">
                          <div className="md:text-right">
                            <span className="block text-caption text-ink-on-dark-muted">
                              {item.saleType === 'PROPOSTAS'
                                ? 'Propostas a partir de'
                                : ListingSaleTypeLabels[item.saleType]}
                            </span>
                            <strong className="text-h3 font-extrabold text-ink-on-dark tabular-nums">
                              {formatBrlFromCents(displayPrice)}
                            </strong>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <Link
                              href={`/listings/${encodeURIComponent(item.id)}`}
                              className={buttonVariants({ variant: 'outline', size: 'sm' })}
                            >
                              Ver anúncio e fotos
                            </Link>

                            {isSellerOwner && item.status === 'DISPONIVEL' && (
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => handleCancelListing(item.id)}
                              >
                                <Trash2 size={14} aria-hidden="true" />
                                <span>Cancelar anúncio</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : (
          <div className="mx-auto my-12 max-w-[1020px]">
            <EmptyState
              variant={error ? 'error' : 'default'}
              icon={error ? <AlertCircle size={28} /> : undefined}
              title={error ? 'Carta não encontrada' : 'Carregando detalhes da carta…'}
              description={error ?? undefined}
            />
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
