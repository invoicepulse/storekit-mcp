import Stripe from 'stripe';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toMinorUnits } from '../../money';
import type { CreateCheckoutParams } from './provider';
import { createStripeProvider } from './stripe';

const WEBHOOK_SECRET = 'whsec_test';

const checkout = (params: Partial<CreateCheckoutParams>): CreateCheckoutParams => ({
  lineItems: [],
  successUrl: 'https://shop.example/order/t',
  cancelUrl: 'https://shop.example/cart',
  ...params,
});

/** Run a checkout against a stubbed Stripe API. */
async function createCheckout(params: Partial<CreateCheckoutParams>) {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ id: 'cs_test_1', object: 'checkout.session', url: 'https://checkout.stripe.com/c/1' }),
  );
  vi.stubGlobal('fetch', fetchMock);
  // The SDK takes its fetch when the client is built, so build it after the stub.
  const result = createStripeProvider('sk_test_1', WEBHOOK_SECRET).createCheckout(checkout(params));
  return { result, fetchMock };
}

afterEach(() => vi.unstubAllGlobals());

describe('Stripe provider: createCheckout', () => {
  // Expected amounts are Stripe's own rules (https://docs.stripe.com/currencies), written
  // out rather than computed, so a wrong scale in money.ts fails here.
  it.each([
    // [currency, typed price, unit_amount, typed shipping, shipping amount]
    ['usd', 19.99, '1999', 5, '500'],
    ['jpy', 1000, '1000', 500, '500'],
    ['kwd', 5.12, '5120', 1.5, '1500'],
    ['idr', 50_000, '5000000', 15_000, '1500000'],
    ['isk', 500, '50000', 1200, '120000'],
  ])('sends %s in the units Stripe expects', async (currency, price, unitAmount, shipping, shippingAmount) => {
    const { result, fetchMock } = await createCheckout({
      lineItems: [
        { name: 'Mug', amountCents: toMinorUnits(price, currency), currency, quantity: 1 },
        { name: 'Two mugs', amountCents: toMinorUnits(price * 2, currency), currency, quantity: 3 },
      ],
      shipping: {
        addressCountries: ['JP'],
        options: [
          { label: 'Standard', amountCents: toMinorUnits(shipping, currency) },
          { label: 'Local pickup', amountCents: 0, pickup: true },
        ],
      },
    });
    expect((await result).url).toBe('https://checkout.stripe.com/c/1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.stripe.com/v1/checkout/sessions');
    const sent = Object.fromEntries(new URLSearchParams(String(init.body)));
    expect(sent).toMatchObject({
      'line_items[0][price_data][currency]': currency,
      'line_items[0][price_data][unit_amount]': unitAmount,
      'line_items[0][quantity]': '1',
      'line_items[1][price_data][currency]': currency,
      'line_items[1][price_data][unit_amount]': String(Number(unitAmount) * 2),
      'line_items[1][quantity]': '3',
      'shipping_options[0][shipping_rate_data][fixed_amount][currency]': currency,
      'shipping_options[0][shipping_rate_data][fixed_amount][amount]': shippingAmount,
      'shipping_options[1][shipping_rate_data][fixed_amount][currency]': currency,
      'shipping_options[1][shipping_rate_data][fixed_amount][amount]': '0',
    });
  });

  it.each([
    ['5124 fils', 'kwd', 5124],
    ['half a króna', 'isk', 50],
    ['a price that was never scaled', 'usd', 19.99],
    ['a negative price', 'jpy', -100],
  ])('refuses %s and names the item, without calling Stripe', async (_case, currency, amountCents) => {
    const { result, fetchMock } = await createCheckout({
      lineItems: [
        { name: 'Fine', amountCents: 1000, currency, quantity: 1 },
        { name: 'Bad mug', amountCents, currency, quantity: 1 },
      ],
    });
    await expect(result).rejects.toThrow(/"Bad mug".*(KWD|ISK|USD|JPY)/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a shipping rate Stripe cannot charge, by its label', async () => {
    const { result, fetchMock } = await createCheckout({
      lineItems: [{ name: 'Mug', amountCents: 5120, currency: 'kwd', quantity: 1 }],
      shipping: { addressCountries: ['KW'], options: [{ label: 'Express', amountCents: 1505 }] },
    });
    await expect(result).rejects.toThrow(/"Express"/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a checkout with no lines rather than assuming dollars', async () => {
    const { result, fetchMock } = await createCheckout({ lineItems: [] });
    await expect(result).rejects.toThrow(/line item/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Stripe provider: verifyWebhook', () => {
  /** Deliver an event signed the way Stripe signs it. */
  async function deliver(type: string, object: Record<string, unknown>) {
    const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object } });
    const signature = await new Stripe('sk_test_1').webhooks.generateTestHeaderStringAsync({
      payload,
      secret: WEBHOOK_SECRET,
    });
    return createStripeProvider('sk_test_1', WEBHOOK_SECRET).verifyWebhook(
      payload,
      new Headers({ 'stripe-signature': signature }),
    );
  }

  const paidSession = {
    id: 'cs_test_1',
    object: 'checkout.session',
    mode: 'payment',
    payment_status: 'paid',
    payment_intent: 'pi_1',
    metadata: { public_id: 'ord_1', reservation_id: 'ord_1' },
  };

  it.each([
    { currency: 'jpy', total: 2400, shipping: 500, tax: 200, discount: 300 },
    { currency: 'kwd', total: 11_310, shipping: 1500, tax: 590, discount: 1020 },
  ])('records a paid $currency session exactly as Stripe reports it', async (paid) => {
    const { order } = await deliver('checkout.session.completed', {
      ...paidSession,
      currency: paid.currency,
      amount_total: paid.total,
      total_details: {
        amount_shipping: paid.shipping,
        amount_tax: paid.tax,
        amount_discount: paid.discount,
      },
    });
    expect(order).toMatchObject({
      providerSessionId: 'cs_test_1',
      providerPaymentId: 'pi_1',
      currency: paid.currency,
      amountTotalCents: paid.total,
      shippingCents: paid.shipping,
      taxCents: paid.tax,
      discountCents: paid.discount,
    });
  });

  it('fails a paid session without a currency, so Stripe sends it again', async () => {
    await expect(
      deliver('checkout.session.completed', { ...paidSession, currency: null, amount_total: 1000 }),
    ).rejects.toThrow(/cs_test_1 without a currency/);
  });

  it('ignores a session that only saved a card', async () => {
    const result = await deliver('checkout.session.completed', {
      ...paidSession,
      mode: 'setup',
      payment_status: 'no_payment_required',
      payment_intent: null,
      currency: null,
      amount_total: null,
    });
    expect(result).toEqual({ type: 'checkout.session.completed' });
  });

  it.each([
    ['jpy', 1000],
    ['kwd', 5120],
  ])('reports a %s refund in the currency of the charge', async (currency, amount) => {
    const { refundSync } = await deliver('charge.refunded', {
      id: 'ch_1',
      object: 'charge',
      payment_intent: 'pi_1',
      amount_refunded: amount,
      currency,
    });
    expect(refundSync).toEqual({
      eventId: 'evt_1',
      providerPaymentId: 'pi_1',
      providerChargeId: 'ch_1',
      cumulativeRefundedCents: amount,
      currency,
    });
  });
});
