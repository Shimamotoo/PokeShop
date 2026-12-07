'use client';

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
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
import { useAuth } from '@/features/auth/use-auth';
import { NegotiationsNavLink } from '@/features/chat/components/negotiations-nav-link';
import { useChatIndicators } from '@/features/chat/hooks/use-chat-indicators';
import { useChatPolling } from '@/features/chat/hooks/use-chat-polling';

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

  const lastMessageId =
    messages.length > 0 ? messages[messages.length - 1].id : null;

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
  const counterpartyName = room
    ? isBuyer
      ? room.seller.name
      : room.buyer.name
    : '';
  const isChatOpen = room?.status === 'NEGOCIACAO_ABERTA';
  const inactivityWarningAlert = room
    ? (indicators?.alerts ?? []).find(
        (alert) =>
          alert.orderId === room.orderId &&
          alert.type === 'NEGOTIATION_INACTIVITY_WARNING' &&
          alert.readAt === null
      ) ?? null
    : null;

  async function handleSellerAction(action: 'sell' | 'cancel') {
    if (!room || isSubmittingAction) return;
    setActionError(null);
    setActionFeedback(null);
    setIsSubmittingAction(true);

    try {
      await apiClient<OrderView>(
        `/orders/${encodeURIComponent(room.orderId)}/${action}`,
        { method: 'POST' }
      );
      setPendingAction(null);
      setActionFeedback(
        action === 'sell'
          ? 'Venda concluída! O exemplar foi marcado como vendido e retirado da loja.'
          : 'Negociação cancelada. O exemplar retornou para a loja como disponível.'
      );
      await Promise.all([reload(), refreshIndicators()]);
    } catch (actionErr) {
      setActionError(
        actionErr instanceof Error
          ? actionErr.message
          : 'Não foi possível atualizar o estado da negociação.'
      );
    } finally {
      setIsSubmittingAction(false);
    }
  }

  return (
    <div className="detail-shell">
      <header className="store-topbar">
        <div className="store-topbar-inner">
          <Link className="wordmark" href="/" aria-label="PokeShop, início">
            <span className="wordmark-mark" aria-hidden="true">
              P
            </span>
            <span>PokeShop</span>
          </Link>
          <div className="topbar-actions">
            <NegotiationsNavLink />
            <Link className="back-link" href="/negociacoes">
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Voltar para negociações</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="catalog-shell">
        {!isAuthLoading && !user ? (
          <div className="catalog-message" style={{ marginTop: '36px' }}>
            <h1>Entre para acessar o chat da negociação</h1>
            <p>
              <Link className="auth-inline-link" href="/entrar">
                Entre na sua conta
              </Link>{' '}
              ou{' '}
              <Link className="auth-inline-link" href="/cadastro">
                crie um cadastro
              </Link>{' '}
              para conversar com segurança com a outra parte.
            </p>
          </div>
        ) : isLoading && !room ? (
          <div className="catalog-message" style={{ marginTop: '36px' }} role="status">
            <h1>Carregando sala de chat…</h1>
          </div>
        ) : error && !room ? (
          <div
            className="catalog-message catalog-error"
            style={{ marginTop: '36px' }}
            role="alert"
          >
            <h1>Sala indisponível</h1>
            <p>{error}</p>
          </div>
        ) : room ? (
          <section className="chat-workspace" aria-label="Chat privado da negociação">
            <aside className="chat-context-pane">
              <div className="chat-context-header">
                <span
                  className={`listing-status-chip status-chip-${room.status.toLowerCase()}`}
                >
                  {OrderStatusLabels[room.status]}
                </span>
                <h1>{room.listing.card.name}</h1>
                <p className="chat-context-subtitle">
                  {room.listing.card.setName}, Nº {room.listing.card.cardNumber}
                </p>
              </div>

              <dl className="chat-context-facts">
                <div>
                  <dt>Valor</dt>
                  <dd>{formatBrlFromCents(room.listing.priceInCents)}</dd>
                </div>
                <div>
                  <dt>Modalidade</dt>
                  <dd>{ListingSaleTypeLabels[room.listing.saleType]}</dd>
                </div>
                <div>
                  <dt>Condição</dt>
                  <dd>{CardConditionLabels[room.listing.condition]}</dd>
                </div>
                <div>
                  <dt>Seu papel</dt>
                  <dd>{isBuyer ? 'Comprador' : 'Vendedor'}</dd>
                </div>
                <div>
                  <dt>{isBuyer ? 'Vendedor' : 'Comprador'}</dt>
                  <dd>{counterpartyName}</dd>
                </div>
              </dl>

              <p className="chat-context-note">
                Combine frete, embalagem e pagamento externo diretamente neste chat.
              </p>

              {!isBuyer && isChatOpen && (
                <div className="chat-seller-actions">
                  {pendingAction === null ? (
                    <>
                      <button
                        type="button"
                        className="order-accept-btn"
                        onClick={() => {
                          setActionError(null);
                          setPendingAction('sell');
                        }}
                        disabled={isSubmittingAction}
                      >
                        <CheckCircle2 size={15} aria-hidden="true" />
                        <span>Marcar como vendido</span>
                      </button>
                      <button
                        type="button"
                        className="listing-cancel-btn"
                        onClick={() => {
                          setActionError(null);
                          setPendingAction('cancel');
                        }}
                        disabled={isSubmittingAction}
                      >
                        <XCircle size={15} aria-hidden="true" />
                        <span>Cancelar negociação</span>
                      </button>
                    </>
                  ) : (
                    <div className="chat-confirm-box" role="region" aria-label="Confirmação da ação">
                      <p>
                        {pendingAction === 'sell'
                          ? 'Confirma que pagamento e entrega externos foram concluídos? Esta ação marca o anúncio como VENDIDO em definitivo.'
                          : 'Confirma o cancelamento da negociação? O chat será encerrado e o anúncio voltará a ficar DISPONÍVEL na loja.'}
                      </p>
                      <div className="order-confirm-actions">
                        <button
                          type="button"
                          className={
                            pendingAction === 'sell'
                              ? 'order-accept-btn'
                              : 'listing-cancel-btn'
                          }
                          onClick={() => void handleSellerAction(pendingAction)}
                          disabled={isSubmittingAction}
                        >
                          {isSubmittingAction
                            ? 'Processando…'
                            : pendingAction === 'sell'
                              ? 'Confirmar venda'
                              : 'Confirmar cancelamento'}
                        </button>
                        <button
                          type="button"
                          className="order-secondary-btn"
                          onClick={() => setPendingAction(null)}
                          disabled={isSubmittingAction}
                        >
                          Voltar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {actionFeedback && (
                <div className="listing-feedback-banner chat-action-feedback" role="status">
                  <span>{actionFeedback}</span>
                </div>
              )}

              {actionError && (
                <div className="auth-alert chat-action-feedback" role="alert">
                  {actionError}
                </div>
              )}

              <Link
                className="listing-view-link chat-context-link"
                href={`/listings/${encodeURIComponent(room.listing.id)}`}
              >
                Ver anúncio
              </Link>
            </aside>

            <div className="chat-thread-pane">
              <header className="chat-thread-header">
                <div>
                  <h2>Conversa com {counterpartyName}</h2>
                  <p className="chat-polling-caption">
                    Atualização automática a cada 4 segundos
                  </p>
                </div>
              </header>

              {isChatOpen && inactivityWarningAlert && (
                <div className="chat-inactivity-banner" role="alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>{inactivityWarningAlert.message}</span>
                </div>
              )}

              <div
                className="chat-messages-list"
                aria-live="polite"
                aria-label="Mensagens da negociação"
              >
                {messages.length === 0 ? (
                  <div className="chat-empty-state">
                    <MessageSquare size={22} aria-hidden="true" />
                    <p>
                      Nenhuma mensagem enviada ainda. Comece combinando os detalhes de
                      envio e pagamento externo.
                    </p>
                  </div>
                ) : (
                  messages.map((message) => {
                    const isMine = message.senderId === user?.id;
                    return (
                      <article
                        key={message.id}
                        className={`chat-bubble ${isMine ? 'is-mine' : 'is-theirs'}`}
                      >
                        <header className="chat-bubble-meta">
                          <strong>{isMine ? 'Você' : message.senderName}</strong>
                          <time dateTime={message.createdAt}>
                            {formatDatePtBr(message.createdAt)}
                          </time>
                        </header>
                        <p className="chat-bubble-body">{message.content}</p>
                      </article>
                    );
                  })
                )}
                <div ref={threadEndRef} />
              </div>

              {isChatOpen ? (
                <form className="chat-composer" onSubmit={handleFormSubmit}>
                  {sendError && (
                    <div className="auth-alert chat-send-error" role="alert">
                      {sendError}
                    </div>
                  )}
                  <label className="visually-hidden" htmlFor="chat-message-input">
                    Escreva sua mensagem
                  </label>
                  <textarea
                    id="chat-message-input"
                    rows={3}
                    maxLength={MAX_CHAT_MESSAGE_LENGTH}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={handleTextareaKeyDown}
                    placeholder="Escreva sua mensagem..."
                    disabled={isSending}
                  />
                  <div className="chat-composer-footer">
                    <span className="chat-char-count">
                      {draft.length}/{MAX_CHAT_MESSAGE_LENGTH}
                    </span>
                    <button
                      type="submit"
                      className="order-primary-btn"
                      disabled={isSending || !draft.trim()}
                    >
                      <Send size={15} aria-hidden="true" />
                      <span>{isSending ? 'Enviando…' : 'Enviar mensagem'}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="chat-closed-notice" role="status">
                  <Lock size={16} aria-hidden="true" />
                  <span>
                    {room.status === 'VENDIDO'
                      ? 'Venda concluída — exemplar marcado como vendido. O histórico permanece disponível para consulta.'
                      : 'Esta negociação foi encerrada. O histórico permanece disponível para consulta.'}
                  </span>
                </div>
              )}
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
