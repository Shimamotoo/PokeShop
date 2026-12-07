'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock,
  Inbox,
  MessageSquare,
  XCircle,
} from 'lucide-react';
import {
  OrderStatusLabels,
  type ListOrdersResponse,
  type OrderView,
} from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import { formatBrlFromCents, formatDatePtBr } from '@/lib/format';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/use-auth';
import { NegotiationsNavLink } from '@/features/chat/components/negotiations-nav-link';
import { useChatIndicators } from '@/features/chat/hooks/use-chat-indicators';
import { Badge, Button, Card, EmptyState, buttonVariants } from '@/components/ui';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';

type NegotiationsTab = 'seller' | 'buyer';

const ORDER_STATUS_BADGE: Record<
  OrderView['status'],
  'success' | 'warning' | 'info' | 'neutral' | 'error'
> = {
  DISPONIVEL: 'success',
  AGUARDANDO_CONFIRMACAO: 'warning',
  NEGOCIACAO_ABERTA: 'info',
  VENDIDO: 'neutral',
  CANCELADO: 'error',
};

export default function NegotiationsPage() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const {
    indicators,
    refresh: refreshIndicators,
    markAlertAsRead,
    markAllAlertsAsRead,
  } = useChatIndicators(Boolean(user));
  const [activeTab, setActiveTab] = useState<NegotiationsTab>('seller');
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [confirmingAction, setConfirmingAction] = useState<{
    orderId: string;
    action: 'sell' | 'cancel';
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadOrders = useCallback(async (signal?: AbortSignal) => {
    setIsLoadingOrders(true);
    setError(null);
    try {
      const response = await apiClient<ListOrdersResponse>('/orders?role=all', {
        signal,
      });
      setOrders(response.items);
    } catch (loadErr) {
      if (!signal?.aborted) {
        setError(
          loadErr instanceof Error
            ? loadErr.message
            : 'Não foi possível carregar suas negociações.',
        );
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoadingOrders(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    void loadOrders(controller.signal);
    return () => controller.abort();
  }, [user, loadOrders]);

  async function handleSellerDecision(
    orderId: string,
    decision: 'confirm' | 'decline' | 'sell' | 'cancel',
  ) {
    setBusyOrderId(orderId);
    setError(null);
    setFeedback(null);
    try {
      await apiClient<OrderView>(`/orders/${encodeURIComponent(orderId)}/${decision}`, {
        method: 'POST',
      });
      setConfirmingAction(null);
      setFeedback(
        decision === 'confirm'
          ? 'Disponibilidade confirmada! A negociação foi aberta.'
          : decision === 'decline'
            ? 'Solicitação recusada. O exemplar voltou a ficar disponível na loja.'
            : decision === 'sell'
              ? 'Venda concluída! O exemplar foi marcado como vendido e retirado da loja.'
              : 'Negociação cancelada. O exemplar voltou a ficar disponível na loja.',
      );
      await loadOrders();
      await refreshIndicators();
    } catch (decisionErr) {
      setError(
        decisionErr instanceof Error
          ? decisionErr.message
          : 'Não foi possível atualizar a negociação.',
      );
    } finally {
      setBusyOrderId(null);
    }
  }

  const sellerOrders = user ? orders.filter((order) => order.sellerId === user.id) : [];
  const buyerOrders = user ? orders.filter((order) => order.buyerId === user.id) : [];
  const visibleOrders = activeTab === 'seller' ? sellerOrders : buyerOrders;
  const unreadAlerts = (indicators?.alerts ?? []).filter((alert) => alert.readAt === null);
  const unreadByOrderMap = new Map(
    (indicators?.unreadByOrder ?? []).map((item) => [item.orderId, item.unreadCount]),
  );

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

      <main className="mx-auto w-full max-w-[1020px] flex-1 px-4 py-8 pb-16 md:px-6 md:py-10">
        <section>
          <div className="mb-6">
            <h1 className="text-h2 font-extrabold tracking-tight text-ink-on-dark md:text-h1">
              Minhas negociações
            </h1>
            <p className="mt-2 text-body-sm text-ink-on-dark-muted">
              Acompanhe solicitações recebidas nos seus anúncios e reservas.
            </p>
          </div>

          {!isAuthLoading && !user ? (
            <EmptyState
              title="Entre para acompanhar suas negociações"
              description="Faça login ou crie um cadastro para visualizar suas reservas e solicitações de compra."
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  <Link href="/entrar" className={buttonVariants({ variant: 'primary', size: 'md' })}>
                    Entrar na conta
                  </Link>
                  <Link href="/cadastro" className={buttonVariants({ variant: 'outline', size: 'md' })}>
                    Criar cadastro
                  </Link>
                </div>
              }
            />
          ) : (
            <>
              <div
                className="mb-6 flex flex-wrap gap-2.5 border-b border-border-dark pb-4"
                role="tablist"
                aria-label="Filtrar negociações por papel"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'seller'}
                  onClick={() => setActiveTab('seller')}
                  className={cn(
                    'min-h-[38px] rounded-full border px-4 text-body-sm font-semibold transition-colors duration-150 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    activeTab === 'seller'
                      ? 'border-accent bg-accent text-ink-on-accent'
                      : 'border-border-dark bg-surface-elevated text-ink-on-dark-muted hover:border-border-dark-strong hover:text-ink-on-dark',
                  )}
                >
                  Solicitações recebidas ({sellerOrders.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'buyer'}
                  onClick={() => setActiveTab('buyer')}
                  className={cn(
                    'min-h-[38px] rounded-full border px-4 text-body-sm font-semibold transition-colors duration-150 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    activeTab === 'buyer'
                      ? 'border-accent bg-accent text-ink-on-accent'
                      : 'border-border-dark bg-surface-elevated text-ink-on-dark-muted hover:border-border-dark-strong hover:text-ink-on-dark',
                  )}
                >
                  Minhas reservas ({buyerOrders.length})
                </button>
              </div>

              {unreadAlerts.length > 0 && (
                <section
                  aria-label="Atualizações recentes"
                  className="mb-6 rounded-lg border border-accent/40 bg-accent/10 p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2 text-body-sm font-bold text-accent">
                      <Bell size={15} aria-hidden="true" />
                      <span className="tabular-nums">
                        Atualizações de estado ({unreadAlerts.length})
                      </span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void markAllAlertsAsRead()}
                      className="h-8 px-3"
                    >
                      Marcar todos como lidos
                    </Button>
                  </div>
                  <ul className="divide-y divide-border-dark">
                    {unreadAlerts.map((alert) => (
                      <li
                        key={alert.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-body-sm text-ink-on-dark first:pt-0 last:pb-0"
                      >
                        <span>{alert.message}</span>
                        <div className="flex items-center gap-3">
                          {alert.orderId && (
                            <Link
                              href={`/negociacoes/${encodeURIComponent(alert.orderId)}`}
                              className="text-caption font-semibold text-ink-on-dark underline underline-offset-4 hover:text-accent"
                            >
                              Ver chat
                            </Link>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void markAlertAsRead(alert.id)}
                            className="h-7 px-2.5"
                          >
                            Marcar como lido
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {feedback && (
                <div
                  role="status"
                  className="mb-5 rounded-lg border border-semantic-success/40 bg-semantic-success/15 px-4 py-3 text-body-sm font-semibold text-semantic-success-soft"
                >
                  {feedback}
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mb-5 rounded-lg border border-semantic-error/50 bg-semantic-error/15 px-4 py-3 text-body-sm text-semantic-error-soft"
                >
                  {error}
                </div>
              )}

              {isLoadingOrders && orders.length === 0 ? (
                <EmptyState title="Carregando negociações…" />
              ) : visibleOrders.length === 0 ? (
                <EmptyState
                  icon={<Inbox size={28} />}
                  title={
                    activeTab === 'seller'
                      ? 'Nenhuma solicitação recebida até o momento'
                      : 'Você ainda não reservou nenhum exemplar'
                  }
                  description={
                    activeTab === 'seller'
                      ? 'Quando um comprador reservar um anúncio, ele aparecerá aqui para confirmação.'
                      : 'Explore o catálogo para encontrar exemplares disponíveis.'
                  }
                />
              ) : (
                <div className="flex flex-col gap-4">
                  {visibleOrders.map((order) => {
                    const unreadCount = unreadByOrderMap.get(order.id) ?? 0;
                    const canOpenChat =
                      order.status === 'NEGOCIACAO_ABERTA' ||
                      order.status === 'VENDIDO' ||
                      (order.status === 'CANCELADO' && Boolean(order.chatRoomId));

                    return (
                      <Card
                        key={order.id}
                        surface="dark"
                        padding="md"
                        className="flex flex-col justify-between gap-5 md:flex-row md:items-center"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={ORDER_STATUS_BADGE[order.status]}>
                              {OrderStatusLabels[order.status]}
                            </Badge>
                            <Badge variant="neutral" className="tabular-nums">
                              {order.listing.card.setName} • Nº {order.listing.card.cardNumber}
                            </Badge>
                            {unreadCount > 0 && (
                              <Badge variant="accent" className="tabular-nums">
                                {unreadCount}{' '}
                                {unreadCount === 1
                                  ? 'mensagem não lida'
                                  : 'mensagens não lidas'}
                              </Badge>
                            )}
                          </div>

                          <h2 className="mt-3 text-h4 font-bold tracking-tight text-ink-on-dark">
                            {order.listing.card.name}
                          </h2>

                          <p className="mt-1 text-body-sm text-ink-on-dark-muted">
                            {activeTab === 'seller' ? (
                              <>
                                Comprador:{' '}
                                <strong className="text-ink-on-dark">{order.buyer.name}</strong>
                              </>
                            ) : (
                              <>
                                Vendedor:{' '}
                                <strong className="text-ink-on-dark">{order.seller.name}</strong>
                              </>
                            )}
                          </p>

                          {order.status === 'AGUARDANDO_CONFIRMACAO' && (
                            <p className="mt-2 inline-flex items-center gap-1.5 text-caption font-medium text-accent">
                              <Clock size={14} aria-hidden="true" />
                              <span>
                                {activeTab === 'seller'
                                  ? `Aguardando sua confirmação${
                                      order.expiresAt
                                        ? ` até ${formatDatePtBr(order.expiresAt)}`
                                        : ''
                                    }`
                                  : `Aguardando confirmação do vendedor${
                                      order.expiresAt
                                        ? ` até ${formatDatePtBr(order.expiresAt)}`
                                        : ''
                                    } • sem cancelamento pelo comprador`}
                              </span>
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col items-start gap-3 md:items-end">
                          <strong className="text-h3 font-extrabold text-ink-on-dark tabular-nums">
                            {formatBrlFromCents(order.listing.priceInCents)}
                          </strong>

                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/listings/${encodeURIComponent(order.listingId)}`}
                              className={buttonVariants({ variant: 'outline', size: 'sm' })}
                            >
                              Ver anúncio
                            </Link>

                            {canOpenChat && (
                              <Link
                                href={`/negociacoes/${encodeURIComponent(order.id)}`}
                                className={buttonVariants({ variant: 'primary', size: 'sm' })}
                              >
                                <MessageSquare size={14} aria-hidden="true" />
                                <span>
                                  {order.status === 'NEGOCIACAO_ABERTA'
                                    ? 'Abrir chat'
                                    : 'Ver histórico'}
                                </span>
                              </Link>
                            )}

                            {activeTab === 'seller' &&
                              order.status === 'NEGOCIACAO_ABERTA' &&
                              (confirmingAction?.orderId === order.id ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <Button
                                    variant={
                                      confirmingAction.action === 'sell'
                                        ? 'primary'
                                        : 'destructive'
                                    }
                                    size="sm"
                                    onClick={() =>
                                      handleSellerDecision(order.id, confirmingAction.action)
                                    }
                                    disabled={busyOrderId === order.id}
                                  >
                                    {busyOrderId === order.id
                                      ? 'Processando…'
                                      : confirmingAction.action === 'sell'
                                        ? 'Confirmar venda'
                                        : 'Confirmar cancelamento'}
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setConfirmingAction(null)}
                                    disabled={busyOrderId === order.id}
                                  >
                                    Voltar
                                  </Button>
                                </div>
                              ) : (
                                <>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() =>
                                      setConfirmingAction({ orderId: order.id, action: 'sell' })
                                    }
                                    disabled={busyOrderId === order.id}
                                  >
                                    <CheckCircle2 size={14} aria-hidden="true" />
                                    <span>Marcar como vendido</span>
                                  </Button>
                                  <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() =>
                                      setConfirmingAction({ orderId: order.id, action: 'cancel' })
                                    }
                                    disabled={busyOrderId === order.id}
                                  >
                                    <XCircle size={14} aria-hidden="true" />
                                    <span>Cancelar</span>
                                  </Button>
                                </>
                              ))}

                            {activeTab === 'seller' &&
                              order.status === 'AGUARDANDO_CONFIRMACAO' && (
                                <>
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => handleSellerDecision(order.id, 'confirm')}
                                    disabled={busyOrderId === order.id}
                                  >
                                    <CheckCircle2 size={14} aria-hidden="true" />
                                    <span>Confirmar</span>
                                  </Button>
                                  <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => handleSellerDecision(order.id, 'decline')}
                                    disabled={busyOrderId === order.id}
                                  >
                                    <XCircle size={14} aria-hidden="true" />
                                    <span>Recusar</span>
                                  </Button>
                                </>
                              )}
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
