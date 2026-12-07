'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, HandCoins, MessageSquare } from 'lucide-react';
import type {
  ListListingsResponse,
  ListOrdersResponse,
  OrderView,
  ProposalView,
} from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import { formatBrlFromCents, formatDatePtBr } from '@/lib/format';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/use-auth';
import { useChatIndicators } from '../hooks/use-chat-indicators';

type PendingProposalNotification = {
  id: string;
  listingId: string;
  cardName: string;
  buyerName: string;
  amountInCents: number;
  createdAt: string;
};

export function NegotiationsNavLink() {
  const { user } = useAuth();
  const { indicators, markAlertAsRead, markAllAlertsAsRead, refresh } = useChatIndicators(
    Boolean(user),
  );

  const [isOpen, setIsOpen] = useState(false);
  const [pendingProposals, setPendingProposals] = useState<PendingProposalNotification[]>([]);
  const [ordersById, setOrdersById] = useState<Record<string, OrderView>>({});
  const [isLoadingExtras, setIsLoadingExtras] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotificationDetails = useCallback(async () => {
    if (!user) return;
    setIsLoadingExtras(true);
    try {
      const [listingsRes, ordersRes] = await Promise.all([
        apiClient<ListListingsResponse>(
          `/listings?sellerId=${encodeURIComponent(user.id)}&saleType=PROPOSTAS&status=DISPONIVEL`,
        ).catch(() => ({ items: [] })),
        apiClient<ListOrdersResponse>('/orders?role=all').catch(() => ({ items: [] })),
      ]);

      const orderMap: Record<string, OrderView> = {};
      for (const order of ordersRes.items) {
        orderMap[order.id] = order;
      }
      setOrdersById(orderMap);

      const proposalBatches = await Promise.all(
        listingsRes.items.map(async (listing) => {
          try {
            const response = await apiClient<{ items: ProposalView[] }>(
              `/listings/${encodeURIComponent(listing.id)}/proposals`,
            );
            return response.items
              .filter((proposal) => proposal.status === 'PENDENTE')
              .map<PendingProposalNotification>((proposal) => ({
                id: proposal.id,
                listingId: listing.id,
                cardName: listing.card.name,
                buyerName: proposal.buyer.name,
                amountInCents: proposal.amountInCents,
                createdAt: proposal.createdAt,
              }));
          } catch {
            return [];
          }
        }),
      );

      const mergedProposals = proposalBatches
        .flat()
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setPendingProposals(mergedProposals);
    } finally {
      setIsLoadingExtras(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setPendingProposals([]);
      setOrdersById({});
      setIsOpen(false);
      return;
    }
    void loadNotificationDetails();
  }, [user, loadNotificationDetails]);

  useEffect(() => {
    if (!isOpen) return;

    function handleMouseDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (!user) {
    return null;
  }

  const unreadMessages = indicators?.unreadByOrder ?? [];
  const alerts = indicators?.alerts ?? [];
  const unreadAlertsCount = indicators?.unreadStatusAlertsCount ?? 0;
  const totalUnread = (indicators?.totalBadgeCount ?? 0) + pendingProposals.length;
  const hasAnyNotification =
    pendingProposals.length > 0 || unreadMessages.length > 0 || alerts.length > 0;

  function handleToggle() {
    const next = !isOpen;
    setIsOpen(next);
    if (next) {
      void refresh();
      void loadNotificationDetails();
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={
          totalUnread > 0
            ? `Notificações (${totalUnread} ${totalUnread === 1 ? 'não lida' : 'não lidas'})`
            : 'Notificações'
        }
        title="Notificações"
        className={cn(
          'relative inline-flex h-9 w-9 items-center justify-center rounded-md text-ink-on-dark-muted transition-colors duration-150',
          'hover:bg-surface-elevated hover:text-ink-on-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-primary',
          isOpen && 'bg-surface-elevated text-ink-on-dark',
        )}
      >
        <Bell size={18} aria-hidden="true" />
        {totalUnread > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent ring-2 ring-primary"
          />
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Notificações"
          className="absolute right-0 top-full z-50 mt-2 w-[380px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-border-dark-strong bg-surface-elevated text-ink-on-dark"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border-dark px-4 py-3">
            <h2 className="text-body-sm font-bold text-ink-on-dark">Notificações</h2>
            {unreadAlertsCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllAlertsAsRead()}
                className="text-caption font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
              >
                Marcar como lidas
              </button>
            )}
          </div>

          <div className="max-h-[420px] overflow-y-auto divide-y divide-border-dark">
            {!hasAnyNotification ? (
              <p className="px-4 py-8 text-center text-body-sm text-ink-on-dark-muted">
                {isLoadingExtras
                  ? 'Carregando notificações…'
                  : 'Nenhuma notificação por enquanto.'}
              </p>
            ) : (
              <>
                {pendingProposals.map((proposal) => (
                  <Link
                    key={`proposal-${proposal.id}`}
                    href={`/listings/${encodeURIComponent(proposal.listingId)}`}
                    onClick={() => setIsOpen(false)}
                    className="flex items-start gap-3 px-4 py-3.5 text-inherit no-underline transition-colors duration-150 hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent"
                    />
                    <span
                      aria-hidden="true"
                      className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border-dark bg-surface-recessed text-accent"
                    >
                      <HandCoins size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-body-sm leading-snug text-ink-on-dark">
                        Você recebeu uma proposta de{' '}
                        <strong className="font-semibold">{proposal.buyerName}</strong> para sua
                        carta <strong className="font-semibold">{proposal.cardName}</strong> no
                        valor de{' '}
                        <strong className="font-semibold tabular-nums">
                          {formatBrlFromCents(proposal.amountInCents)}
                        </strong>
                        .
                      </span>
                      <span className="mt-1 block text-caption text-ink-on-dark-subtle">
                        {formatDatePtBr(proposal.createdAt)}
                      </span>
                    </span>
                  </Link>
                ))}

                {unreadMessages.map((item) => {
                  const order = ordersById[item.orderId];
                  const counterpartyName = order
                    ? order.buyerId === user.id
                      ? order.seller.name
                      : order.buyer.name
                    : null;
                  const cardName = order?.listing.card.name ?? null;

                  return (
                    <Link
                      key={`msg-${item.orderId}`}
                      href={`/negociacoes/${encodeURIComponent(item.orderId)}`}
                      onClick={() => setIsOpen(false)}
                      className="flex items-start gap-3 px-4 py-3.5 text-inherit no-underline transition-colors duration-150 hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent"
                      />
                      <span
                        aria-hidden="true"
                        className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border-dark bg-surface-recessed text-ink-on-dark"
                      >
                        <MessageSquare size={15} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-body-sm leading-snug text-ink-on-dark">
                          Você tem{' '}
                          <strong className="font-semibold tabular-nums">
                            {item.unreadCount}{' '}
                            {item.unreadCount === 1 ? 'nova mensagem' : 'novas mensagens'}
                          </strong>
                          {counterpartyName ? (
                            <>
                              {' '}
                              de <strong className="font-semibold">{counterpartyName}</strong>
                            </>
                          ) : null}
                          {cardName ? (
                            <>
                              {' '}
                              sobre <strong className="font-semibold">{cardName}</strong>
                            </>
                          ) : (
                            ' em uma negociação'
                          )}
                          .
                        </span>
                      </span>
                    </Link>
                  );
                })}

                {alerts.map((alert) => {
                  const isUnread = alert.readAt === null;
                  const href =
                    alert.orderId &&
                    (alert.type === 'ORDER_CONFIRMED' ||
                      alert.type === 'PROPOSAL_ACCEPTED' ||
                      alert.type === 'NEGOTIATION_INACTIVITY_WARNING')
                      ? `/negociacoes/${encodeURIComponent(alert.orderId)}`
                      : '/negociacoes';

                  return (
                    <Link
                      key={`alert-${alert.id}`}
                      href={href}
                      onClick={() => {
                        if (isUnread) {
                          void markAlertAsRead(alert.id);
                        }
                        setIsOpen(false);
                      }}
                      className={cn(
                        'flex items-start gap-3 px-4 py-3.5 text-inherit no-underline transition-colors duration-150 hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none',
                        !isUnread && 'opacity-70',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                          isUnread ? 'bg-accent' : 'bg-transparent',
                        )}
                      />
                      <span
                        aria-hidden="true"
                        className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border-dark bg-surface-recessed text-ink-on-dark-muted"
                      >
                        <Bell size={15} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-body-sm leading-snug text-ink-on-dark">
                          {alert.message}
                        </span>
                        <span className="mt-1 block text-caption text-ink-on-dark-subtle">
                          {formatDatePtBr(alert.createdAt)}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </>
            )}
          </div>

          <div className="border-t border-border-dark bg-surface-recessed px-4 py-2.5 text-center">
            <Link
              href="/negociacoes"
              onClick={() => setIsOpen(false)}
              className="text-caption font-semibold text-ink-on-dark-muted transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
            >
              Ver todas as negociações
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
