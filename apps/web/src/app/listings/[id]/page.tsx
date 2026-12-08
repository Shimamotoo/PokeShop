'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  HandCoins,
  Lock,
  MessageSquare,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  CardConditionLabels,
  OrderStatusLabels,
  type CardConditionType,
  type ListingView,
  type OrderView,
  type ProposalView,
} from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import { formatBrlFromCents, formatDatePtBr } from '@/lib/format';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/use-auth';
import { Badge, Button, Card, EmptyState, Input, buttonVariants } from '@/components/ui';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';

const CONDITION_BADGE_VARIANT: Record<
  CardConditionType,
  'success' | 'info' | 'warning' | 'error'
> = {
  PERFEITO_ESTADO: 'success',
  POUCO_USADA: 'info',
  MARCAS_DE_USO: 'warning',
  DANIFICADA: 'error',
};

const LISTING_STATUS_BADGE: Record<
  ListingView['status'],
  'success' | 'warning' | 'info' | 'neutral' | 'error'
> = {
  DISPONIVEL: 'success',
  AGUARDANDO_CONFIRMACAO: 'warning',
  NEGOCIACAO_ABERTA: 'info',
  VENDIDO: 'neutral',
  CANCELADO: 'error',
};

export default function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [listing, setListing] = useState<ListingView | null>(null);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [isConfirmingReserveStep, setIsConfirmingReserveStep] = useState(false);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [proposalAmount, setProposalAmount] = useState('');
  const [proposals, setProposals] = useState<ProposalView[]>([]);

  const loadListing = useCallback(
    async (signal?: AbortSignal) => {
      const data = await apiClient<ListingView>(`/listings/${encodeURIComponent(id)}`, {
        signal,
      });
      setListing(data);
      setSelectedPhotoIndex(0);
    },
    [id],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadListing(controller.signal).catch((requestError: unknown) => {
      if (!controller.signal.aborted) {
        setError(
          requestError instanceof Error ? requestError.message : 'Anúncio não encontrado.',
        );
      }
    });

    return () => controller.abort();
  }, [loadListing]);

  const loadSellerProposals = useCallback(async () => {
    if (!listing || !user || user.id !== listing.sellerId || listing.saleType !== 'PROPOSTAS') {
      return;
    }
    try {
      const response = await apiClient<{ items: ProposalView[] }>(
        `/listings/${encodeURIComponent(listing.id)}/proposals`,
      );
      setProposals(response.items);
    } catch (proposalError) {
      setActionError(
        proposalError instanceof Error
          ? proposalError.message
          : 'Não foi possível carregar as propostas.',
      );
    }
  }, [listing, user]);

  useEffect(() => {
    loadSellerProposals();
  }, [loadSellerProposals]);

  async function handleReservePurchase() {
    if (!listing) return;
    setActionError(null);
    setActionFeedback(null);
    setIsSubmittingAction(true);

    try {
      await apiClient<OrderView>('/orders', {
        method: 'POST',
        body: JSON.stringify({ listingId: listing.id }),
      });
      setIsConfirmingReserveStep(false);
      await loadListing();
      setActionFeedback(
        'Reserva confirmada! O exemplar foi bloqueado e aguarda confirmação do vendedor.',
      );
    } catch (reserveErr) {
      setActionError(
        reserveErr instanceof Error
          ? reserveErr.message
          : 'Não foi possível iniciar a reserva deste exemplar.',
      );
    } finally {
      setIsSubmittingAction(false);
    }
  }

  async function handleSellerDecision(decision: 'confirm' | 'decline') {
    if (!listing?.activeOrder) return;
    setActionError(null);
    setActionFeedback(null);
    setIsSubmittingAction(true);

    try {
      await apiClient<OrderView>(
        `/orders/${encodeURIComponent(listing.activeOrder.id)}/${decision}`,
        {
          method: 'POST',
        },
      );
      await loadListing();
      setActionFeedback(
        decision === 'confirm'
          ? 'Disponibilidade confirmada! A negociação está aberta.'
          : 'Solicitação recusada. O exemplar retornou para a vitrine como disponível.',
      );
    } catch (decisionErr) {
      setActionError(
        decisionErr instanceof Error
          ? decisionErr.message
          : 'Não foi possível processar a resposta da reserva.',
      );
    } finally {
      setIsSubmittingAction(false);
    }
  }

  async function handleCancel() {
    if (!listing) return;
    setActionError(null);
    setIsSubmittingAction(true);
    try {
      const updated = await apiClient<ListingView>(`/listings/${encodeURIComponent(listing.id)}`, {
        method: 'DELETE',
      });
      setListing(updated);
      router.push(`/catalog/${encodeURIComponent(updated.card.tcgdexId)}`);
    } catch (cancelErr) {
      setActionError(
        cancelErr instanceof Error ? cancelErr.message : 'Não foi possível cancelar o anúncio.',
      );
    } finally {
      setIsSubmittingAction(false);
    }
  }

  async function handleProposalDecision(proposalId: string, decision: 'accept' | 'decline') {
    setActionError(null);
    setActionFeedback(null);
    setIsSubmittingAction(true);
    try {
      if (decision === 'accept') {
        await apiClient<OrderView>(`/proposals/${encodeURIComponent(proposalId)}/accept`, {
          method: 'POST',
        });
        await loadListing();
        setActionFeedback('Proposta aceita. A negociação foi aberta.');
      } else {
        await apiClient<ProposalView>(`/proposals/${encodeURIComponent(proposalId)}/decline`, {
          method: 'POST',
        });
        await loadSellerProposals();
        setActionFeedback('Proposta recusada.');
      }
    } catch (decisionError) {
      setActionError(
        decisionError instanceof Error
          ? decisionError.message
          : 'Não foi possível processar a proposta.',
      );
    } finally {
      setIsSubmittingAction(false);
    }
  }

  async function handleSubmitProposal() {
    if (!listing) return;

    setActionError(null);
    setActionFeedback(null);

    const rawAmount = proposalAmount.trim();
    const normalizeAmount = rawAmount.includes(',')
      ? rawAmount.replace(/\./g, '').replace(',', '.')
      : rawAmount;
    const amountInCents = Math.round(Number(normalizeAmount) * 100);

    if (!normalizeAmount || !Number.isFinite(amountInCents) || amountInCents <= 0) {
      setActionError('Informe um valor válido para a proposta.');
      return;
    }

    const startingPrice = listing.startingPriceInCents ?? listing.priceInCents;
    if (amountInCents <= startingPrice) {
      setActionError(`A proposta precisa ser maior que ${formatBrlFromCents(startingPrice)}.`);
      return;
    }

    setIsSubmittingAction(true);
    try {
      await apiClient<ProposalView>(`/listings/${encodeURIComponent(listing.id)}/proposals`, {
        method: 'POST',
        body: JSON.stringify({ amountInCents }),
      });
      setProposalAmount('');
      setActionFeedback('Proposta enviada. O vendedor poderá analisá-la no anúncio.');
    } catch (submitError) {
      setActionError(
        submitError instanceof Error
          ? submitError.message
          : 'Não foi possível enviar sua proposta.',
      );
    } finally {
      setIsSubmittingAction(false);
    }
  }

  const activePhoto = listing?.photos[selectedPhotoIndex] ?? listing?.photos[0];
  const isOwner = Boolean(user && listing && user.id === listing.sellerId);
  const isActiveBuyer = Boolean(
    user && listing?.activeOrder && user.id === listing.activeOrder.buyerId,
  );

  function handleGoBack() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
      return;
    }
    router.push('/');
  }

  return (
    <div className="flex min-h-screen flex-col bg-primary text-ink-on-dark">
      <SiteHeader />

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-16 md:px-6">
        <div className="mx-auto mt-6 flex max-w-[1020px] flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleGoBack}
            className={buttonVariants({ variant: 'ghost', size: 'sm', className: '-ml-3' })}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Voltar</span>
          </button>

          {listing && (
            <Link
              href={`/catalog/${encodeURIComponent(listing.card.tcgdexId)}`}
              className="text-body-sm font-medium text-ink-on-dark-muted underline underline-offset-4 transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
            >
              Ver carta no catálogo
            </Link>
          )}
        </div>

        {listing ? (
          <article className="mx-auto mb-8 mt-6 grid max-w-[1020px] items-start gap-8 md:mb-12 md:grid-cols-[minmax(260px,380px)_minmax(0,1fr)] md:gap-12">
            <div className="mx-auto w-full max-w-[360px] md:max-w-none">
              <div className="grid place-items-center rounded-xl border border-border-dark bg-surface-recessed p-4">
                {activePhoto ? (
                  <div className="flex w-full flex-col items-center gap-3">
                    {listing.card.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`${listing.card.imageUrl}/high.png`}
                        alt={`Exemplar de ${listing.card.name} anunciado por ${listing.seller.name}`}
                        className="block h-auto w-full"
                      />
                    ) : null}
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-border-dark bg-surface-elevated px-3 py-1 text-caption font-medium text-ink-on-dark-muted">
                      <ShieldCheck size={14} aria-hidden="true" />
                      <span>
                        Foto real #{selectedPhotoIndex + 1} • URL S3 pré-assinada ativa
                      </span>
                    </div>
                  </div>
                ) : (
                  <span className="py-12 text-center text-body-sm text-ink-on-dark-muted">
                    Sem foto
                  </span>
                )}
              </div>

              {listing.photos.length > 1 && (
                <div
                  className="mt-3 flex flex-wrap gap-2"
                  role="tablist"
                  aria-label="Fotos reais do exemplar"
                >
                  {listing.photos.map((photo, index) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setSelectedPhotoIndex(index)}
                      className={cn(
                        'rounded-md border px-3 py-1.5 text-caption font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                        index === selectedPhotoIndex
                          ? 'border-accent bg-accent text-ink-on-accent'
                          : 'border-border-dark bg-surface-elevated text-ink-on-dark-muted hover:border-border-dark-strong hover:text-ink-on-dark',
                      )}
                    >
                      Foto #{index + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2.5">
                <p className="text-body-sm font-semibold text-ink-on-dark-muted">
                  {listing.card.setName} • Nº {listing.card.cardNumber}
                </p>
                <Badge variant={CONDITION_BADGE_VARIANT[listing.condition]}>
                  {CardConditionLabels[listing.condition]}
                </Badge>
              </div>

              <h1 className="text-h2 font-extrabold tracking-tight text-ink-on-dark md:text-display">
                {listing.card.name}
              </h1>

              <Card
                surface="paper"
                padding="md"
                className="mt-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <span className="block text-caption font-semibold text-ink-on-light-muted">
                    {listing.saleType === 'PROPOSTAS'
                      ? 'Modalidade por Propostas • Valor inicial mínimo'
                      : 'Modalidade Preço Fixo'}
                  </span>
                  <strong className="mt-1 block text-h2 font-extrabold text-ink-on-light tabular-nums">
                    {formatBrlFromCents(
                      listing.saleType === 'PROPOSTAS'
                        ? (listing.startingPriceInCents ?? listing.priceInCents)
                        : listing.priceInCents,
                    )}
                  </strong>
                </div>
                <Badge variant={LISTING_STATUS_BADGE[listing.status]} className="bg-primary border-border-dark">
                  {OrderStatusLabels[listing.status]}
                </Badge>
              </Card>

              {actionFeedback && (
                <div
                  role="status"
                  className="mt-4 rounded-lg border border-semantic-success/40 bg-semantic-success/15 px-4 py-3 text-body-sm font-semibold text-semantic-success-soft"
                >
                  {actionFeedback}
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-semantic-error/50 bg-semantic-error/15 px-4 py-3 text-body-sm text-semantic-error-soft"
                >
                  {actionError}
                </div>
              )}

              {listing.status === 'DISPONIVEL' && listing.saleType === 'PRECO_FIXO' && (
                <div className="mt-5">
                  {!user ? (
                    <p className="rounded-lg border border-border-dark bg-surface-elevated p-4 text-body-sm leading-relaxed text-ink-on-dark-muted">
                      <Link
                        className="font-semibold text-ink-on-dark underline underline-offset-4 hover:text-accent"
                        href="/entrar"
                      >
                        Entre na sua conta
                      </Link>{' '}
                      ou{' '}
                      <Link
                        className="font-semibold text-ink-on-dark underline underline-offset-4 hover:text-accent"
                        href="/cadastro"
                      >
                        cadastre-se
                      </Link>{' '}
                      para reservar este exemplar por preço fixo.
                    </p>
                  ) : isOwner ? (
                    <Button
                      variant="destructive"
                      size="md"
                      onClick={handleCancel}
                      disabled={isSubmittingAction}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      <span>
                        {isSubmittingAction
                          ? 'Cancelando anúncio…'
                          : 'Excluir / Cancelar anúncio'}
                      </span>
                    </Button>
                  ) : !isConfirmingReserveStep ? (
                    <div className="flex flex-col gap-2.5">
                      <Button
                        variant="primary"
                        size="lg"
                        onClick={() => {
                          setActionError(null);
                          setIsConfirmingReserveStep(true);
                        }}
                        className="w-full sm:w-auto sm:self-start"
                      >
                        <ShoppingBag size={16} aria-hidden="true" />
                        <span>Comprar</span>
                      </Button>
                      <p className="text-caption leading-relaxed text-ink-on-dark-muted">
                        Reserva o exemplar com exclusividade por até 30 dias aguardando a
                        confirmação do vendedor.
                      </p>
                    </div>
                  ) : (
                    <Card surface="dark" padding="md">
                      <h3 className="text-body font-bold text-ink-on-dark">
                        Confirmar solicitação de compra
                      </h3>
                      <div className="mt-4 flex flex-wrap gap-3">
                        <Button
                          variant="primary"
                          size="md"
                          onClick={handleReservePurchase}
                          disabled={isSubmittingAction}
                        >
                          {isSubmittingAction ? 'Reservando exemplar…' : 'Confirmar reserva'}
                        </Button>
                        <Button
                          variant="outline"
                          size="md"
                          onClick={() => setIsConfirmingReserveStep(false)}
                          disabled={isSubmittingAction}
                        >
                          Voltar
                        </Button>
                      </div>
                    </Card>
                  )}
                </div>
              )}

              {listing.status === 'DISPONIVEL' && listing.saleType === 'PROPOSTAS' && (
                <div className="mt-5 flex flex-col gap-5">
                  {isOwner ? (
                    <div className="flex flex-col gap-2.5">
                      <Button
                        variant="destructive"
                        size="md"
                        onClick={handleCancel}
                        disabled={isSubmittingAction}
                        className="self-start"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        <span>
                          {isSubmittingAction
                            ? 'Cancelando anúncio…'
                            : 'Excluir / Cancelar anúncio'}
                        </span>
                      </Button>
                      <p className="text-caption leading-relaxed text-ink-on-dark-muted">
                        Ao excluir o anúncio disponível, o status passa para{' '}
                        <strong className="text-ink-on-dark">Cancelado</strong> e todas as propostas
                        pendentes são descartadas.
                      </p>
                    </div>
                  ) : !user ? (
                    <p className="rounded-lg border border-border-dark bg-surface-elevated p-4 text-body-sm leading-relaxed text-ink-on-dark-muted">
                      Este exemplar está aberto para{' '}
                      <strong className="text-ink-on-dark">Propostas</strong> acima de{' '}
                      <strong className="text-ink-on-dark tabular-nums">
                        {formatBrlFromCents(
                          listing.startingPriceInCents ?? listing.priceInCents,
                        )}
                      </strong>
                      , sem prazo fixo de encerramento. Visitantes podem consultar os detalhes
                      livremente;{' '}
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
                        cadastre-se
                      </Link>{' '}
                      para participar de negociações.
                    </p>
                  ) : (
                    <Card surface="dark" padding="md" className="flex flex-col gap-4">
                      <p className="text-body-sm text-ink-on-dark-muted">
                        Envie uma proposta acima de{' '}
                        <strong className="text-ink-on-dark tabular-nums">
                          {formatBrlFromCents(
                            listing.startingPriceInCents ?? listing.priceInCents,
                          )}
                        </strong>
                        .
                      </p>
                      <Input
                        label="Sua proposta (R$)"
                        inputMode="decimal"
                        value={proposalAmount ? `R$ ${proposalAmount}` : ''}
                        onChange={(event) => {
                          const cleaned = event.target.value
                            .replace(/^R\$\s*/i, '')
                            .replace(/[^\d.,]/g, '');
                          setProposalAmount(cleaned);
                        }}
                        placeholder="Ex.: R$ 125,00"
                        aria-label="Valor da proposta em reais"
                      />
                      <Button
                        variant="primary"
                        size="md"
                        onClick={handleSubmitProposal}
                        disabled={isSubmittingAction}
                        className="self-start"
                      >
                        <HandCoins size={16} aria-hidden="true" />
                        <span>Enviar proposta</span>
                      </Button>
                    </Card>
                  )}

                  {isOwner && (
                    <section
                      aria-labelledby="proposal-list-title"
                      className="rounded-lg border border-border-dark bg-surface-elevated p-5"
                    >
                      <div className="mb-3 flex items-center justify-between gap-4">
                        <h3 id="proposal-list-title" className="text-body font-bold text-ink-on-dark">
                          Propostas recebidas
                        </h3>
                        <span className="text-caption font-semibold text-ink-on-dark-muted tabular-nums">
                          {proposals.filter((proposal) => proposal.status === 'PENDENTE').length}{' '}
                          pendentes
                        </span>
                      </div>

                      {proposals.length === 0 ? (
                        <p className="text-body-sm text-ink-on-dark-muted">
                          Ainda não há propostas para este exemplar.
                        </p>
                      ) : (
                        <div className="divide-y divide-border-dark">
                          {proposals.map((proposal) => (
                            <article
                              key={proposal.id}
                              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                            >
                              <div>
                                <strong className="block text-body font-bold text-ink-on-dark tabular-nums">
                                  {formatBrlFromCents(proposal.amountInCents)}
                                </strong>
                                <span className="text-caption text-ink-on-dark-muted">
                                  {proposal.buyer.name} ·{' '}
                                  {proposal.status === 'PENDENTE'
                                    ? 'Pendente'
                                    : proposal.status === 'ACEITA'
                                      ? 'Aceita'
                                      : 'Recusada'}
                                </span>
                              </div>
                              {proposal.status === 'PENDENTE' && (
                                <div className="flex flex-wrap gap-2">
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => handleProposalDecision(proposal.id, 'accept')}
                                    disabled={isSubmittingAction}
                                  >
                                    Aceitar
                                  </Button>
                                  <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => handleProposalDecision(proposal.id, 'decline')}
                                    disabled={isSubmittingAction}
                                  >
                                    Recusar
                                  </Button>
                                </div>
                              )}
                            </article>
                          ))}
                        </div>
                      )}
                    </section>
                  )}
                </div>
              )}

              {listing.status === 'AGUARDANDO_CONFIRMACAO' && (
                <Card surface="dark" padding="md" className="mt-5 border-accent/50 bg-accent/10">
                  {isOwner && listing.activeOrder ? (
                    <>
                      <div className="flex items-center gap-2 text-body-sm font-bold text-ink-on-dark">
                        <Clock size={16} aria-hidden="true" className="text-accent" />
                        <span>Solicitação de compra recebida</span>
                      </div>
                      <p className="mt-2 text-body-sm text-ink-on-dark-muted">
                        Comprador:{' '}
                        <strong className="text-ink-on-dark">
                          {listing.activeOrder.buyerName}
                        </strong>
                        .
                        {listing.activeOrder.expiresAt
                          ? ` Responda até ${formatDatePtBr(listing.activeOrder.expiresAt)} para não expirar automaticamente.`
                          : ''}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-3">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleSellerDecision('confirm')}
                          disabled={isSubmittingAction}
                        >
                          <CheckCircle2 size={15} aria-hidden="true" />
                          <span>{isSubmittingAction ? 'Processando…' : 'Confirmar'}</span>
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleSellerDecision('decline')}
                          disabled={isSubmittingAction}
                        >
                          <XCircle size={15} aria-hidden="true" />
                          <span>Recusar solicitação</span>
                        </Button>
                      </div>
                    </>
                  ) : isActiveBuyer && listing.activeOrder ? (
                    <>
                      <div className="flex items-center gap-2 text-body-sm font-bold text-ink-on-dark">
                        <Clock size={16} aria-hidden="true" className="text-accent" />
                        <span>Você reservou este exemplar</span>
                      </div>
                      <p className="mt-2 text-body-sm text-ink-on-dark-muted">
                        Aguardando o vendedor confirmar a disponibilidade
                        {listing.activeOrder.expiresAt
                          ? ` (prazo limite: ${formatDatePtBr(listing.activeOrder.expiresAt)})`
                          : ''}
                        .
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 text-body-sm font-bold text-ink-on-dark">
                        <Lock size={16} aria-hidden="true" className="text-accent" />
                        <span>Exemplar reservado no momento</span>
                      </div>
                      <p className="mt-2 text-body-sm text-ink-on-dark-muted">
                        Outro colecionador iniciou a compra por preço fixo e aguarda a confirmação do
                        vendedor.
                      </p>
                    </>
                  )}
                </Card>
              )}

              {listing.status === 'NEGOCIACAO_ABERTA' && (
                <Card
                  surface="dark"
                  padding="md"
                  className={cn(
                    'mt-5',
                    (isOwner || isActiveBuyer) && 'border-semantic-success/40 bg-semantic-success/10',
                  )}
                >
                  {isOwner || isActiveBuyer ? (
                    <>
                      <div className="flex items-center gap-2 text-body-sm font-bold text-ink-on-dark">
                        <CheckCircle2
                          size={16}
                          aria-hidden="true"
                          className="text-semantic-success-soft"
                        />
                        <span>Disponibilidade confirmada • Negociação aberta</span>
                      </div>
                      <p className="mt-2 text-body-sm text-ink-on-dark-muted">
                        Acompanhe o status desta negociação em{' '}
                        <Link
                          className="font-semibold text-ink-on-dark underline underline-offset-4 hover:text-accent"
                          href="/negociacoes"
                        >
                          Minhas negociações
                        </Link>
                        .
                      </p>
                      {listing.activeOrder && (
                        <div className="mt-4">
                          <Link
                            href={`/negociacoes/${encodeURIComponent(listing.activeOrder.id)}`}
                            className={buttonVariants({ variant: 'primary', size: 'sm' })}
                          >
                            <MessageSquare size={14} aria-hidden="true" />
                            <span>Abrir chat da negociação</span>
                          </Link>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 text-body-sm font-bold text-ink-on-dark">
                        <Lock size={16} aria-hidden="true" className="text-ink-on-dark-muted" />
                        <span>Exemplar em negociação</span>
                      </div>
                      <p className="mt-2 text-body-sm text-ink-on-dark-muted">
                        Este exemplar já está em negociação entre comprador e vendedor.
                      </p>
                    </>
                  )}
                </Card>
              )}

              {listing.status === 'VENDIDO' && (
                <Card surface="dark" padding="md" className="mt-5">
                  <div className="flex items-center gap-2 text-body-sm font-bold text-ink-on-dark">
                    <CheckCircle2 size={16} aria-hidden="true" className="text-ink-on-dark-muted" />
                    <span>Exemplar vendido</span>
                  </div>
                  <p className="mt-2 text-body-sm text-ink-on-dark-muted">
                    Esta negociação foi concluída e o anúncio foi removido da loja.
                  </p>
                  {(isOwner || isActiveBuyer) && listing.activeOrder && (
                    <div className="mt-4">
                      <Link
                        href={`/negociacoes/${encodeURIComponent(listing.activeOrder.id)}`}
                        className={buttonVariants({ variant: 'primary', size: 'sm' })}
                      >
                        <MessageSquare size={14} aria-hidden="true" />
                        <span>Ver histórico do chat</span>
                      </Link>
                    </div>
                  )}
                </Card>
              )}

              <dl className="mt-6 divide-y divide-border-dark rounded-lg border border-border-dark bg-surface-elevated px-5">
                <div className="grid grid-cols-[130px_1fr] gap-4 py-3.5 text-body-sm md:grid-cols-[160px_1fr]">
                  <dt className="text-ink-on-dark-muted">Vendedor</dt>
                  <dd className="font-semibold text-ink-on-dark">{listing.seller.name}</dd>
                </div>
                <div className="grid grid-cols-[130px_1fr] gap-4 py-3.5 text-body-sm md:grid-cols-[160px_1fr]">
                  <dt className="text-ink-on-dark-muted">Condição física</dt>
                  <dd className="font-semibold text-ink-on-dark">
                    {CardConditionLabels[listing.condition]}
                  </dd>
                </div>
                <div className="grid grid-cols-[130px_1fr] gap-4 py-3.5 text-body-sm md:grid-cols-[160px_1fr]">
                  <dt className="text-ink-on-dark-muted">Idioma</dt>
                  <dd className="font-semibold text-ink-on-dark">{listing.language}</dd>
                </div>
                {listing.edition && (
                  <div className="grid grid-cols-[130px_1fr] gap-4 py-3.5 text-body-sm md:grid-cols-[160px_1fr]">
                    <dt className="text-ink-on-dark-muted">Edição</dt>
                    <dd className="font-semibold text-ink-on-dark">{listing.edition}</dd>
                  </div>
                )}
              </dl>

              {listing.description && (
                <div className="mt-4 rounded-lg border border-border-dark bg-surface-elevated p-4 text-body-sm text-ink-on-dark-muted">
                  <strong className="text-ink-on-dark">Observações do vendedor:</strong>
                  <p className="mt-1.5 leading-relaxed">{listing.description}</p>
                </div>
              )}
            </div>
          </article>
        ) : (
          <div className="mx-auto my-12 max-w-[1020px]">
            <EmptyState
              variant={error ? 'error' : 'default'}
              icon={error ? <AlertCircle size={28} /> : undefined}
              title={error ? 'Anúncio indisponível' : 'Carregando exemplar…'}
              description={error ?? undefined}
            />
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
