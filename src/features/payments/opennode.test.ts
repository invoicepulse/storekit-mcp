import { afterEach, describe, it, expect, vi } from 'vitest';
import type { D1Database } from '@cloudflare/workers-types';
import { createOpenNodeProvider } from './opennode';

const KEY = 'opennode-api-key';
const CHARGE_ID = 'charge-123';

async function hmacHex(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const pendingRow = {
  id: 1,
  public_id: 'pub-1',
  payment_hash: CHARGE_ID,
  backend: 'opennode',
  bolt11: null,
  amount_sat: null,
  amount_total_cents: 4200,
  currency: 'usd',
  email: null,
  items: JSON.stringify([{ id: 7, q: 2, n: 'Mug', p: 2100 }]),
  reservation_id: null,
  status: 'pending',
  expires_at: null,
  created_at: '2026-06-17 00:00:00',
};

// Minimal D1 stand-in: SELECT returns the pending row, a write only notes its values.
function fakeDb(row: unknown, written: unknown[] = []): D1Database {
  return {
    prepare(sql: string) {
      return {
        bind(...values: unknown[]) {
          written.push(...values);
          return {
            first: async () => (sql.trimStart().toUpperCase().startsWith('SELECT') ? row : null),
            run: async () => ({}),
          };
        },
      };
    },
  } as unknown as D1Database;
}

function webhookBody(fields: Record<string, string>): string {
  return new URLSearchParams(fields).toString();
}

describe('OpenNode provider — verifyWebhook', () => {
  it('accepts a correctly-signed paid webhook and returns the order from pending', async () => {
    const provider = createOpenNodeProvider(fakeDb(pendingRow), KEY);
    const payload = webhookBody({
      id: CHARGE_ID,
      status: 'paid',
      hashed_order: await hmacHex(KEY, CHARGE_ID),
    });
    const result = await provider.verifyWebhook(payload, new Headers());
    expect(result.type).toBe('opennode.paid');
    expect(result.order?.providerSessionId).toBe(CHARGE_ID);
    expect(result.order?.amountTotalCents).toBe(4200);
    expect(result.order?.reservationId).toBeUndefined();
    expect(result.order?.items).toEqual([
      { productId: 7, variantId: null, name: 'Mug', priceCents: 2100, quantity: 2 },
    ]);
  });

  it('links only new pending payments to an explicit inventory reservation', async () => {
    const provider = createOpenNodeProvider(
      fakeDb({ ...pendingRow, reservation_id: 'reservation-1' }),
      KEY,
    );
    const payload = webhookBody({
      id: CHARGE_ID,
      status: 'paid',
      hashed_order: await hmacHex(KEY, CHARGE_ID),
    });
    const result = await provider.verifyWebhook(payload, new Headers());
    expect(result.order?.reservationId).toBe('reservation-1');
  });

  it('rejects a forged signature', async () => {
    const provider = createOpenNodeProvider(fakeDb(pendingRow), KEY);
    const payload = webhookBody({ id: CHARGE_ID, status: 'paid', hashed_order: 'deadbeef' });
    await expect(provider.verifyWebhook(payload, new Headers())).rejects.toThrow();
  });

  it('does not produce an order for a non-paid status', async () => {
    const provider = createOpenNodeProvider(fakeDb(pendingRow), KEY);
    const payload = webhookBody({
      id: CHARGE_ID,
      status: 'processing',
      hashed_order: await hmacHex(KEY, CHARGE_ID),
    });
    const result = await provider.verifyWebhook(payload, new Headers());
    expect(result.order).toBeUndefined();
    expect(result.type).toBe('opennode.processing');
  });
});

describe('OpenNode provider — createCheckout', () => {
  afterEach(() => vi.unstubAllGlobals());

  // The one rail that takes major units, so the amount is rescaled exactly once.
  it.each([
    // [currency, unit price, shipping, amount OpenNode gets for two units plus shipping]
    ['usd', 1999, 500, 44.98],
    ['jpy', 1000, 500, 2500],
    ['kwd', 5120, 1500, 11.74],
    ['idr', 5_000_000, 1_500_000, 115_000],
  ])('sends %s in major units and stores it in minor units', async (currency, price, shipping, major) => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ data: { id: CHARGE_ID, hosted_checkout_url: 'https://pay.example/1' } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const written: unknown[] = [];

    await createOpenNodeProvider(fakeDb(null, written), KEY).createCheckout({
      lineItems: [{ name: 'Mug', amountCents: price, currency, quantity: 2 }],
      successUrl: 'https://shop.example/order/t',
      cancelUrl: 'https://shop.example/cart',
      selectedShipping: {
        label: 'Standard',
        amountCents: shipping,
        weightGrams: null,
        deliveryMethod: 'shipping',
        address: { name: null, line1: null, line2: null, city: null, state: null, postal: null, country: null },
        email: null,
      },
    });

    const sent = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(sent).toMatchObject({ amount: major, currency: currency.toUpperCase() });
    expect(written).toEqual(expect.arrayContaining([price * 2 + shipping, currency]));
  });
});
