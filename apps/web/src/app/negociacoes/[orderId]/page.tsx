'use client';

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Lock,
  MessageSquare,
  Send,
  XCircle,
} from 'lucide-react';
import {
  CardConditionLabels,
  ListingSaleTypeLabels,
  MAX_CHAT_MESSAGE_LENGTH,
  OrderStatusLabels,
  type OrderView,
} from '@pokeshop/shared';
import { apiClient } from '@/lib/api-client';
import { formatBrlFromCents, formatDatePtBr } from '@/lib/format';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/use-auth';
import { NegotiationsNavLink } from '@/features/chat/components/negotiations-nav-link';
import { useChatIndicators } from '@/features/chat/hooks/use-chat-indicators';
import { useChatPolling } from '@/features/chat/hooks/use-chat-polling';
import { Badge, Button, Card, EmptyState, buttonVariants } from '@/components/ui';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';

const CHAT_STATUS_BADGE: Record<
  OrderView['status'],
  'success' | 'warning' | 'info' | 'neutral' | 'error'
> = {
  DISPONIVEL: 'success',
  AGUARDANDO_CONFIRMACAO: 'warning',
  NEGOCIACAO_ABERTA: 'info',
  VENDIDO: 'neutral',
  CANCELADO: 'error',
};

export default function NegotiationChatPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [draft, setDraft] = useState('');
  const [pendingAction, setPendingAction] = useState<'sell' | 'cancel' | null>(null);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const { indicators, refresh: refreshIndicators } = useChatIndicators(Boolean(user));
  const { room, messages, isLoading, isSending, error, sendError, sendMessage, reload } =
    useChatPolling(orderId, Boolean(user));

  const lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : null;

  useEffect(() => {
    if (!lastMessageId) return;
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [lastMessageId]);

  async function submitDraft() {
    if (!draft.trim() || isSending) return;
    const sent = await sendMessage(draft);
    if (sent) {
      setDraft('');
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitDraft();
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitDraft();
    }
  }

  const isBuyer = Boolean(user && room && user.id === room.buyerId);
  const counterpartyName = room ? (isBuyer ? room.seller.name : room.buyer.name) : '';
  const isChatOpen = room?.status === 'NEGOCIACAO_ABERTA';
  const inactivityWarningAlert = room
    ? ((indicators?.alerts ?? []).find(
        (alert) =>
          alert.orderId === room.orderId &&
          alert.type === 'NEGOTIATION_INACTIVITY_WARNING' &&
          alert.readAt === null,
      ) ?? null)
    : null;

  async function handleSellerAction(action: 'sell' | 'cancel') {
    if (!room || isSubmittingAction) return;
    setActionError(null);
    setActionFeedback(null);
    setIsSubmittingAction(true);

    try {
      await apiClient<OrderView>(`/orders/${encodeURIComponent(room.orderId)}/${action}`, {
        method: 'POST',
      });
      setPendingAction(null);
      setActionFeedback(
        action === 'sell'
          ? 'Venda concluída! O exemplar foi marcado como vendido e retirado da loja.'
          : 'Negociação cancelada. O exemplar retornou para a loja como disponível.',
      );
      await Promise.all([reload(), refreshIndicators()]);
    } catch (actionErr) {
      setActionError(
        actionErr instanceof Error
          ? actionErr.message
          : 'Não foi possível atualizar o estado da negociação.',
      );
    } finally {
      setIsSubmittingAction(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-primary text-ink-on-dark">
      <SiteHeader
        rightSlot={
          <div className="flex items-center gap-3">
            <Link href="/negociacoes" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Voltar para negociações</span>
            </Link>
            <NegotiationsNavLink />
          </div>
        }
      />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 pb-16 md:px-6 md:py-8">
        {!isAuthLoading && !user ? (
          <EmptyState
            title="Entre para acessar o chat da negociação"
            description="Faça login ou crie um cadastro para conversar com segurança com a outra parte."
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
        ) : isLoading && !room ? (
          <EmptyState title="Carregando sala de chat…" />
        ) : error && !room ? (
          <EmptyState
            variant="error"
            icon={<AlertCircle size={28} />}
            title="Sala indisponível"
            description={error}
          />
        ) : room ? (
          <section
            aria-label="Chat privado da negociação"
            className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]"
          >
            <Card surface="dark" padding="md" className="flex flex-col gap-4">
              <div>
                <Badge variant={CHAT_STATUS_BADGE[room.status]}>
                  {OrderStatusLabels[room.status]}
                </Badge>
                <h1 className="mt-3 text-h3 font-extrabold tracking-tight text-ink-on-dark">
                  {room.listing.card.name}
                </h1>
                <p className="mt-1 text-caption text-ink-on-dark-muted tabular-nums">
                  {room.listing.card.setName}, Nº {room.listing.card.cardNumber}
                </p>
              </div>

              <dl className="divide-y divide-border-dark border-y border-border-dark text-body-sm">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-ink-on-dark-muted">Valor</dt>
                  <dd className="font-bold text-ink-on-dark tabular-nums">
                    {formatBrlFromCents(room.listing.priceInCents)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-ink-on-dark-muted">Modalidade</dt>
                  <dd className="font-semibold text-ink-on-dark">
                    {ListingSaleTypeLabels[room.listing.saleType]}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-ink-on-dark-muted">Condição</dt>
                  <dd className="font-semibold text-ink-on-dark">
                    {CardConditionLabels[room.listing.condition]}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-ink-on-dark-muted">Seu papel</dt>
                  <dd className="font-semibold text-ink-on-dark">
                    {isBuyer ? 'Comprador' : 'Vendedor'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-ink-on-dark-muted">
                    {isBuyer ? 'Vendedor' : 'Comprador'}
                  </dt>
                  <dd className="font-semibold text-ink-on-dark">{counterpartyName}</dd>
                </div>
              </dl>

              <p className="text-caption leading-relaxed text-ink-on-dark-muted">
                Combine frete, embalagem e pagamento externo diretamente neste chat.
              </p>

              {!isBuyer && isChatOpen && (
                <div className="flex flex-col gap-2.5">
                  {pendingAction === null ? (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setActionError(null);
                          setPendingAction('sell');
                        }}
                        disabled={isSubmittingAction}
                        className="w-full"
                      >
                        <CheckCircle2 size={15} aria-hidden="true" />
                        <span>Marcar como vendido</span>
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          setActionError(null);
                          setPendingAction('cancel');
                        }}
                        disabled={isSubmittingAction}
                        className="w-full"
                      >
                        <XCircle size={15} aria-hidden="true" />
                        <span>Cancelar negociação</span>
                      </Button>
                    </>
                  ) : (
                    <div
                      role="region"
                      aria-label="Confirmação da ação"
                      className="rounded-lg border border-border-dark-strong bg-surface-recessed p-3.5"
                    >
                      <p className="text-caption leading-relaxed text-ink-on-dark-muted">
                        {pendingAction === 'sell'
                          ? 'Confirma que pagamento e entrega externos foram concluídos? Esta ação marca o anúncio como VENDIDO em definitivo.'
                          : 'Confirma o cancelamento da negociação? O chat será encerrado e o anúncio voltará a ficar DISPONÍVEL na loja.'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          variant={pendingAction === 'sell' ? 'primary' : 'destructive'}
                          size="sm"
                          onClick={() => void handleSellerAction(pendingAction)}
                          disabled={isSubmittingAction}
                        >
                          {isSubmittingAction
                            ? 'Processando…'
                            : pendingAction === 'sell'
                              ? 'Confirmar venda'
                              : 'Confirmar cancelamento'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPendingAction(null)}
                          disabled={isSubmittingAction}
                        >
                          Voltar
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {actionFeedback && (
                <div
                  role="status"
                  className="rounded-lg border border-semantic-success/40 bg-semantic-success/15 px-3 py-2.5 text-caption font-semibold text-semantic-success-soft"
                >
                  {actionFeedback}
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="rounded-lg border border-semantic-error/50 bg-semantic-error/15 px-3 py-2.5 text-caption text-semantic-error-soft"
                >
                  {actionError}
                </div>
              )}

              <Link
                href={`/listings/${encodeURIComponent(room.listing.id)}`}
                className={buttonVariants({ variant: 'outline', size: 'sm', className: 'w-full' })}
              >
                Ver anúncio
              </Link>
            </Card>

            <Card
              surface="dark"
              padding="none"
              className="flex min-w-0 flex-col overflow-hidden"
            >
              <header className="border-b border-border-dark px-5 py-4">
                <h2 className="text-h4 font-bold text-ink-on-dark">
                  Conversa com {counterpartyName}
                </h2>
                <p className="mt-0.5 text-caption text-ink-on-dark-subtle">
                  Atualização automática a cada 4 segundos
                </p>
              </header>

              {isChatOpen && inactivityWarningAlert && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 border-b border-accent/40 bg-accent/10 px-5 py-3 text-body-sm text-ink-on-dark"
                >
                  <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                  <span>{inactivityWarningAlert.message}</span>
                </div>
              )}

              <div
                aria-live="polite"
                aria-label="Mensagens da negociação"
                className="flex min-h-[360px] max-h-[520px] flex-col gap-3 overflow-y-auto bg-surface-recessed p-5"
              >
                {messages.length === 0 ? (
                  <div className="my-auto flex flex-col items-center gap-2 py-8 text-center text-body-sm text-ink-on-dark-muted">
                    <MessageSquare size={22} aria-hidden="true" className="text-ink-on-dark-subtle" />
                    <p className="max-w-md leading-relaxed">
                      Nenhuma mensagem enviada ainda. Comece combinando os detalhes de envio e
                      pagamento externo.
                    </p>
                  </div>
                ) : (
                  messages.map((message) => {
                    const isMine = message.senderId === user?.id;
                    return (
                      <article
                        key={message.id}
                        className={cn(
                          'max-w-[85%] rounded-xl border px-4 py-3 md:max-w-[75%]',
                          isMine
                            ? 'self-end border-border-paper bg-surface-paper text-ink-on-light'
                            : 'self-start border-border-dark bg-surface-elevated text-ink-on-dark',
                        )}
                      >
                        <header className="mb-1 flex items-baseline justify-between gap-4 text-caption">
                          <strong className="font-bold">
                            {isMine ? 'Você' : message.senderName}
                          </strong>
                          <time
                            dateTime={message.createdAt}
                            className={cn(
                              'tabular-nums',
                              isMine ? 'text-ink-on-light-muted' : 'text-ink-on-dark-subtle',
                            )}
                          >
                            {formatDatePtBr(message.createdAt)}
                          </time>
                        </header>
                        <p className="whitespace-pre-wrap break-words text-body-sm leading-relaxed">
                          {message.content}
                        </p>
                      </article>
                    );
                  })
                )}
                <div ref={threadEndRef} />
              </div>

              {isChatOpen ? (
                <form
                  onSubmit={handleFormSubmit}
                  className="flex flex-col gap-3 border-t border-border-dark bg-surface-elevated p-4"
                >
                  {sendError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-semantic-error/50 bg-semantic-error/15 px-3 py-2 text-caption text-semantic-error-soft"
                    >
                      {sendError}
                    </div>
                  )}
                  <label className="sr-only" htmlFor="chat-message-input">
                    Escreva sua mensagem
                  </label>
                  <textarea
                    id="chat-message-input"
                    rows={3}
                    maxLength={MAX_CHAT_MESSAGE_LENGTH}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={handleTextareaKeyDown}
                    placeholder="Escreva sua mensagem…"
                    disabled={isSending}
                    className="w-full resize-y rounded-md border border-border-dark bg-surface-recessed px-3 py-2.5 text-body-sm text-ink-on-dark placeholder:text-ink-on-dark-subtle transition-colors duration-150 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent disabled:opacity-50"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-caption text-ink-on-dark-subtle tabular-nums">
                      {draft.length}/{MAX_CHAT_MESSAGE_LENGTH}
                    </span>
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      disabled={isSending || !draft.trim()}
                    >
                      <Send size={15} aria-hidden="true" />
                      <span>{isSending ? 'Enviando…' : 'Enviar mensagem'}</span>
                    </Button>
                  </div>
                </form>
              ) : (
                <div
                  role="status"
                  className="flex items-center gap-2.5 border-t border-border-dark bg-surface-elevated px-5 py-4 text-body-sm text-ink-on-dark-muted"
                >
                  <Lock size={16} aria-hidden="true" className="shrink-0" />
                  <span>
                    {room.status === 'VENDIDO'
                      ? 'Venda concluída — exemplar marcado como vendido. O histórico permanece disponível para consulta.'
                      : 'Esta negociação foi encerrada. O histórico permanece disponível para consulta.'}
                  </span>
                </div>
              )}
            </Card>
          </section>
        ) : null}
      </main>

      <SiteFooter />
    </div>
  );
}
