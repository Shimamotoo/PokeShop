import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  NEGOTIATION_INACTIVITY_WARNING_MESSAGE,
  type NotificationTypeValue,
  type OrderStatusType,
} from '@pokeshop/shared';
import {
  evaluateNegotiationInactivity,
  processInactiveNegotiations,
  type NegotiationInactivityRepository,
} from './negotiation-inactivity.job.js';
import type { OrdersRepository } from '../orders/orders.repository.js';
import { markOrderAsSold } from '../orders/orders.service.js';

type InMemoryNotification = {
  id: string;
  userId: string;
  orderId: string;
  type: NotificationTypeValue;
  message: string;
  createdAt: Date;
};

type InMemoryListing = {
  id: string;
  sellerId: string;
  status: OrderStatusType;
  updatedAt: Date;
};

type InMemoryOrder = {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  status: OrderStatusType;
  confirmedAt: Date | null;
  soldAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type InMemoryChatRoom = {
  id: string;
  orderId: string;
  lastMessageAt: Date;
};

function createInMemoryNegotiationStore() {
  const listings: InMemoryListing[] = [];
  const orders: InMemoryOrder[] = [];
  const chatRooms: InMemoryChatRoom[] = [];
  const notifications: InMemoryNotification[] = [];

  function seedOpenNegotiation(params: {
    buyerId: string;
    sellerId: string;
    openedAt: Date;
  }) {
    const listingId = randomUUID();
    const orderId = randomUUID();
    const chatRoomId = randomUUID();

    listings.push({
      id: listingId,
      sellerId: params.sellerId,
      status: 'NEGOCIACAO_ABERTA',
      updatedAt: params.openedAt,
    });

    orders.push({
      id: orderId,
      listingId,
      buyerId: params.buyerId,
      sellerId: params.sellerId,
      status: 'NEGOCIACAO_ABERTA',
      confirmedAt: params.openedAt,
      soldAt: null,
      cancelledAt: null,
      createdAt: params.openedAt,
      updatedAt: params.openedAt,
    });

    chatRooms.push({
      id: chatRoomId,
      orderId,
      lastMessageAt: params.openedAt,
    });

    return { listingId, orderId, chatRoomId };
  }

  function simulateChatMessage(orderId: string, sentAt: Date) {
    const room = chatRooms.find((item) => item.orderId === orderId);
    if (!room) throw new Error('ChatRoom not found');
    room.lastMessageAt = sentAt;
  }

  const inactivityRepo: NegotiationInactivityRepository = {
    async findOpenNegotiationsForInactivityCheck() {
      return orders
        .filter((order) => order.status === 'NEGOCIACAO_ABERTA')
        .map((order) => {
          const room = chatRooms.find((item) => item.orderId === order.id);
          if (!room) return null;

          const latestWarning = notifications
            .filter(
              (item) =>
                item.orderId === order.id &&
                item.type === 'NEGOTIATION_INACTIVITY_WARNING'
            )
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];

          return {
            orderId: order.id,
            listingId: order.listingId,
            buyerId: order.buyerId,
            sellerId: order.sellerId,
            lastMessageAt: room.lastMessageAt,
            lastWarningSentAt: latestWarning?.createdAt ?? null,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
    },

    async sendInactivityWarningAtomically(input) {
      const order = orders.find((item) => item.id === input.orderId);
      const room = chatRooms.find((item) => item.orderId === input.orderId);
      if (!order || order.status !== 'NEGOCIACAO_ABERTA' || !room) {
        return false;
      }

      const lastActivityMs = room.lastMessageAt.getTime();
      if (
        lastActivityMs > input.warningCutoffDate.getTime() ||
        lastActivityMs <= input.timeoutCutoffDate.getTime()
      ) {
        return false;
      }

      const alreadyWarned = new Set(
        notifications
          .filter(
            (item) =>
              item.orderId === order.id &&
              item.type === 'NEGOTIATION_INACTIVITY_WARNING' &&
              item.createdAt.getTime() >= room.lastMessageAt.getTime()
          )
          .map((item) => item.userId)
      );

      const missingUserIds = [order.buyerId, order.sellerId].filter(
        (userId) => !alreadyWarned.has(userId)
      );

      if (missingUserIds.length === 0) {
        return false;
      }

      for (const userId of missingUserIds) {
        notifications.push({
          id: randomUUID(),
          userId,
          orderId: order.id,
          type: 'NEGOTIATION_INACTIVITY_WARNING',
          message: input.message,
          createdAt: input.now,
        });
      }

      return true;
    },

    async expireInactiveNegotiationAtomically(input) {
      const order = orders.find((item) => item.id === input.orderId);
      const listing = order
        ? listings.find((item) => item.id === order.listingId)
        : undefined;
      const room = chatRooms.find((item) => item.orderId === input.orderId);
      if (
        !order ||
        !listing ||
        !room ||
        order.status !== 'NEGOCIACAO_ABERTA' ||
        listing.status !== 'NEGOCIACAO_ABERTA'
      ) {
        return false;
      }

      if (room.lastMessageAt.getTime() > input.timeoutCutoffDate.getTime()) {
        return false;
      }

      order.status = 'CANCELADO';
      order.cancelledAt = input.now;
      order.updatedAt = input.now;
      listing.status = 'DISPONIVEL';
      listing.updatedAt = input.now;
      return true;
    },
  };

  const ordersRepo: OrdersRepository = {
    async findListingForReservation() {
      return null;
    },
    async reserveListingAtomically() {
      return null;
    },
    async findOrderById(orderId) {
      const order = orders.find((item) => item.id === orderId);
      const listing = order
        ? listings.find((item) => item.id === order.listingId)
        : undefined;
      const room = order
        ? chatRooms.find((item) => item.orderId === order.id)
        : undefined;
      if (!order || !listing) return null;

      return {
        ...order,
        buyer: { id: order.buyerId, name: 'Comprador' },
        seller: { id: order.sellerId, name: 'Vendedor' },
        chatRoom: room ? { id: room.id } : null,
        listing: {
          id: listing.id,
          saleType: 'PRECO_FIXO',
          priceInCents: 10000,
          condition: 'PERFEITO_ESTADO',
          language: 'PT-BR',
          edition: null,
          status: listing.status,
          card: {
            id: randomUUID(),
            tcgdexId: 'sv01-1',
            name: 'Sprigatito',
            setName: 'Escarlate e Violeta',
            cardNumber: '1',
            rarity: 'Common',
            imageUrl: null,
          },
        },
      };
    },
    async findOrdersByUser() {
      return [];
    },
    async confirmOrderAtomically() {
      return null;
    },
    async declineOrderAtomically() {
      return null;
    },
    async markOrderSoldAtomically(orderId, now) {
      const order = orders.find((item) => item.id === orderId);
      const listing = order
        ? listings.find((item) => item.id === order.listingId)
        : undefined;
      if (
        !order ||
        !listing ||
        order.status !== 'NEGOCIACAO_ABERTA' ||
        listing.status !== 'NEGOCIACAO_ABERTA'
      ) {
        return null;
      }

      order.status = 'VENDIDO';
      order.soldAt = now;
      order.updatedAt = now;
      listing.status = 'VENDIDO';
      listing.updatedAt = now;

      return this.findOrderById(orderId);
    },
    async cancelOpenNegotiationAtomically() {
      return null;
    },
    async findExpiredPendingOrderIds() {
      return [];
    },
    async expireOrderAtomically() {
      return false;
    },
  };

  return {
    listings,
    orders,
    chatRooms,
    notifications,
    inactivityRepo,
    ordersRepo,
    seedOpenNegotiation,
    simulateChatMessage,
  };
}

describe('evaluateNegotiationInactivity (regra pura de decisão)', () => {
  const baseTime = new Date('2026-11-01T12:00:00.000Z');

  it('retorna NONE antes de 25 dias de inatividade', () => {
    const action = evaluateNegotiationInactivity({
      lastMessageAt: baseTime,
      lastWarningSentAt: null,
      now: new Date('2026-11-26T11:59:59.000Z'),
    });
    assert.equal(action, 'NONE');
  });

  it('retorna WARN aos 25 dias quando não houve alerta no ciclo atual', () => {
    const action = evaluateNegotiationInactivity({
      lastMessageAt: baseTime,
      lastWarningSentAt: null,
      now: new Date('2026-11-26T12:00:00.000Z'),
    });
    assert.equal(action, 'WARN');
  });

  it('retorna NONE se o alerta do ciclo atual já foi enviado (lastWarningSentAt >= lastMessageAt)', () => {
    const action = evaluateNegotiationInactivity({
      lastMessageAt: baseTime,
      lastWarningSentAt: new Date('2026-11-26T12:00:00.000Z'),
      now: new Date('2026-11-28T12:00:00.000Z'),
    });
    assert.equal(action, 'NONE');
  });

  it('retorna WARN novamente se uma nova mensagem reiniciou o ciclo e passaram mais 25 dias', () => {
    const firstWarningAt = new Date('2026-11-26T12:00:00.000Z');
    const newMessageAt = new Date('2026-11-27T12:00:00.000Z');

    const action = evaluateNegotiationInactivity({
      lastMessageAt: newMessageAt,
      lastWarningSentAt: firstWarningAt,
      now: new Date('2026-12-22T12:00:00.000Z'),
    });
    assert.equal(action, 'WARN');
  });

  it('retorna EXPIRE aos 30 dias com ou sem alerta prévio (precedência sobre WARN)', () => {
    const withoutWarning = evaluateNegotiationInactivity({
      lastMessageAt: baseTime,
      lastWarningSentAt: null,
      now: new Date('2026-12-01T12:00:00.000Z'),
    });
    assert.equal(withoutWarning, 'EXPIRE');

    const withWarning = evaluateNegotiationInactivity({
      lastMessageAt: baseTime,
      lastWarningSentAt: new Date('2026-11-26T12:00:00.000Z'),
      now: new Date('2026-12-01T12:00:00.000Z'),
    });
    assert.equal(withWarning, 'EXPIRE');
  });
});

describe('Job de inatividade em NEGOCIACAO_ABERTA (relógio controlado)', () => {
  const sellerId = randomUUID();
  const buyerId = randomUUID();

  it('emite alerta único aos 25 dias para comprador e vendedor, reinicia com nova mensagem e expira aos 30 dias voltando a DISPONIVEL', async () => {
    let currentTime = new Date('2026-11-01T12:00:00.000Z');
    const clock = () => new Date(currentTime.getTime());

    const store = createInMemoryNegotiationStore();
    const seeded = store.seedOpenNegotiation({
      buyerId,
      sellerId,
      openedAt: currentTime,
    });

    // 24 dias, 23 horas e 59 minutos -> nenhum alerta nem expiração
    currentTime = new Date('2026-11-26T11:59:00.000Z');
    const day24 = await processInactiveNegotiations(store.inactivityRepo, clock);
    assert.equal(day24.warnedCount, 0);
    assert.equal(day24.expiredCount, 0);
    assert.equal(store.notifications.length, 0);

    // Exatamente 25 dias -> alerta enviado para ambas as partes com a mensagem do SPEC
    currentTime = new Date('2026-11-26T12:00:00.000Z');
    const day25 = await processInactiveNegotiations(store.inactivityRepo, clock);
    assert.equal(day25.warnedCount, 1);
    assert.deepEqual(day25.warnedOrderIds, [seeded.orderId]);
    assert.equal(day25.expiredCount, 0);
    assert.equal(store.notifications.length, 2);
    assert.deepEqual(
      store.notifications.map((n) => n.userId).sort(),
      [buyerId, sellerId].sort()
    );
    assert.ok(
      store.notifications.every(
        (n) =>
          n.type === 'NEGOTIATION_INACTIVITY_WARNING' &&
          n.message === NEGOTIATION_INACTIVITY_WARNING_MESSAGE
      )
    );

    // Reexecução no mesmo dia e no dia 26 -> idempotente (sem alertas duplicados)
    const day25Repeat = await processInactiveNegotiations(store.inactivityRepo, clock);
    assert.equal(day25Repeat.warnedCount, 0);
    assert.equal(store.notifications.length, 2);

    currentTime = new Date('2026-11-27T10:00:00.000Z');
    const day26 = await processInactiveNegotiations(store.inactivityRepo, clock);
    assert.equal(day26.warnedCount, 0);
    assert.equal(store.notifications.length, 2);

    // Nova mensagem no chat no dia 27 reinicia o contador de inatividade
    currentTime = new Date('2026-11-28T12:00:00.000Z');
    store.simulateChatMessage(seeded.orderId, currentTime);

    // No dia 1º de dezembro (30 dias desde abertura, mas apenas 3 dias desde a mensagem) -> NÃO expira
    currentTime = new Date('2026-12-01T12:00:00.000Z');
    const afterResetDay30 = await processInactiveNegotiations(store.inactivityRepo, clock);
    assert.equal(afterResetDay30.warnedCount, 0);
    assert.equal(afterResetDay30.expiredCount, 0);
    assert.equal(store.orders[0].status, 'NEGOCIACAO_ABERTA');
    assert.equal(store.listings[0].status, 'NEGOCIACAO_ABERTA');

    // 25 dias após a última mensagem (23/12) -> novo par de alertas emitido
    currentTime = new Date('2026-12-23T12:00:00.000Z');
    const secondCycleDay25 = await processInactiveNegotiations(store.inactivityRepo, clock);
    assert.equal(secondCycleDay25.warnedCount, 1);
    assert.equal(store.notifications.length, 4);

    // 30 dias após a última mensagem (28/12) -> negociação cancelada e anúncio volta a DISPONIVEL
    currentTime = new Date('2026-12-28T12:00:00.000Z');
    const secondCycleDay30 = await processInactiveNegotiations(store.inactivityRepo, clock);
    assert.equal(secondCycleDay30.expiredCount, 1);
    assert.deepEqual(secondCycleDay30.expiredOrderIds, [seeded.orderId]);
    assert.equal(store.orders[0].status, 'CANCELADO');
    assert.equal(
      store.orders[0].cancelledAt?.toISOString(),
      '2026-12-28T12:00:00.000Z'
    );
    assert.equal(store.listings[0].status, 'DISPONIVEL');

    // Reexecução após expiração -> idempotente
    const repeatAfterExpire = await processInactiveNegotiations(
      store.inactivityRepo,
      clock
    );
    assert.equal(repeatAfterExpire.warnedCount, 0);
    assert.equal(repeatAfterExpire.expiredCount, 0);
  });

  it('nunca reabre ou alerta um anúncio já marcado como VENDIDO', async () => {
    let currentTime = new Date('2026-11-01T12:00:00.000Z');
    const clock = () => new Date(currentTime.getTime());

    const store = createInMemoryNegotiationStore();
    const seeded = store.seedOpenNegotiation({
      buyerId,
      sellerId,
      openedAt: currentTime,
    });

    currentTime = new Date('2026-11-10T12:00:00.000Z');
    await markOrderAsSold(seeded.orderId, sellerId, store.ordersRepo, clock);

    // 40 dias depois: job não envia alerta nem reabre o anúncio vendido
    currentTime = new Date('2026-12-11T12:00:00.000Z');
    const result = await processInactiveNegotiations(store.inactivityRepo, clock);

    assert.equal(result.warnedCount, 0);
    assert.equal(result.expiredCount, 0);
    assert.equal(store.notifications.length, 0);
    assert.equal(store.orders[0].status, 'VENDIDO');
    assert.equal(store.listings[0].status, 'VENDIDO');
  });

  it('não contabiliza IDs quando operações atômicas retornam false por corrida concorrente', async () => {
    const orderToWarn = randomUUID();
    const orderToExpire = randomUUID();
    const now = new Date('2026-12-10T12:00:00.000Z');

    const racingRepo: NegotiationInactivityRepository = {
      async findOpenNegotiationsForInactivityCheck() {
        return [
          {
            orderId: orderToWarn,
            listingId: randomUUID(),
            buyerId,
            sellerId,
            lastMessageAt: new Date('2026-11-14T12:00:00.000Z'), // 26 dias
            lastWarningSentAt: null,
          },
          {
            orderId: orderToExpire,
            listingId: randomUUID(),
            buyerId,
            sellerId,
            lastMessageAt: new Date('2026-11-09T12:00:00.000Z'), // 31 dias
            lastWarningSentAt: null,
          },
        ];
      },
      async sendInactivityWarningAtomically() {
        // Simula nova mensagem enviada no chat milissegundos antes
        return false;
      },
      async expireInactiveNegotiationAtomically() {
        // Simula vendedor marcando como VENDIDO milissegundos antes
        return false;
      },
    };

    const result = await processInactiveNegotiations(racingRepo, () => now);
    assert.equal(result.warnedCount, 0);
    assert.deepEqual(result.warnedOrderIds, []);
    assert.equal(result.expiredCount, 0);
    assert.deepEqual(result.expiredOrderIds, []);
  });
});
