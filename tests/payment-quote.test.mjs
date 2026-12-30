import assert from 'node:assert/strict';
import test from 'node:test';
import { assertQuoteMatchesOrder, createPaymentQuote } from '../domain/payment-quote.mjs';

function fixture(method = 'credit-link', installments = 2, adjustmentBps = 500, baseCents = 20_000) {
  const scope = { organizationId: 'org-test', storeId: 'store-test' };
  return {
    quoteId: 'quote-test', method, installments,
    order: { ...scope, orderId: 'order-test', orderVersion: 'order-v2', currency: 'BRL',
      status: 'finalized', baseCents },
    policy: { ...scope, version: 'policy-v1', plans: [{ method, installments, adjustmentBps }] },
    capability: { ...scope, version: 'capability-v1', providerId: 'provider-test',
      plans: [{ method, installments }] },
  };
}

test('applies five percent once to a BRL 200 order split in two', () => {
  const input = fixture();
  const quote = createPaymentQuote(input);
  assert.deepEqual([quote.baseCents, quote.adjustmentBps, quote.adjustmentCents, quote.totalCents],
    [20_000, 500, 1_000, 21_000]);
  assert.deepEqual(quote.installmentCents, [10_500, 10_500]);
  assert.equal(quote.orderVersion, 'order-v2');
  assert.equal(quote.policyVersion, 'policy-v1');
  assert.equal(quote.capabilityVersion, 'capability-v1');
  assertQuoteMatchesOrder(quote, input.order);
});

test('quotes one installment for each explicitly enabled single-payment method', () => {
  for (const method of ['pix','debit-link','boleto']) {
    const quote = createPaymentQuote(fixture(method, 1, 0));
    assert.equal(quote.method, method);
    assert.deepEqual(quote.installmentCents, [20_000]);
    assert.throws(() => createPaymentQuote(fixture(method, 2, 0)), /INVALID_PAYMENT_PLAN/);
  }
});

test('rounds signed half cents and assigns remainder to earliest installments', () => {
  for (const [bps, adjustment, expected] of [
    [50, 1, [34,34,33]], [-50, -1, [33,33,33]], [0, 0, [34,33,33]],
  ]) {
    const quote = createPaymentQuote(fixture('credit-link', 3, bps, 100));
    assert.equal(quote.adjustmentCents, adjustment);
    assert.deepEqual(quote.installmentCents, expected);
    assert.equal(expected.reduce((a,b) => a+b, 0), quote.totalCents);
  }
});

test('freezes the quote across policy and provider changes', () => {
  const input = fixture();
  const quote = createPaymentQuote(input);
  input.policy.plans[0].adjustmentBps = 0;
  input.policy.version = 'policy-v2';
  input.capability.version = 'capability-v2';
  assert.deepEqual(createPaymentQuote(input).installmentCents, [10_000, 10_000]);
  assert.deepEqual(quote.installmentCents, [10_500, 10_500]);
  assert.throws(() => { quote.totalCents = 1; }, TypeError);
  assert.throws(() => { quote.installmentCents[0] = 1; }, TypeError);
});

test('requires a matching store and organization for both configurations', () => {
  for (const source of ['policy','capability']) {
    for (const field of ['organizationId','storeId']) {
      const input = fixture();
      input[source][field] = 'foreign-test';
      assert.throws(() => createPaymentQuote(input), /PAYMENT_SCOPE_MISMATCH/);
    }
  }
});

test('rejects disabled, unsupported, duplicate and malformed plans', () => {
  for (const [mutate, code] of [
    [p => { p.policy.plans = []; }, /PAYMENT_PLAN_DISABLED/],
    [p => { p.capability.plans = []; }, /PAYMENT_PLAN_UNSUPPORTED/],
    [p => p.policy.plans.push(p.policy.plans[0]), /DUPLICATE_PAYMENT_PLAN/],
    [p => p.capability.plans.push(p.capability.plans[0]), /DUPLICATE_PAYMENT_PLAN/],
    [p => { p.installments = 121; }, /INVALID_PAYMENT_PLAN/],
    [p => { p.policy.plans[0].adjustmentBps = 0.5; }, /INVALID_ADJUSTMENT/],
  ]) {
    const input = fixture();
    mutate(input);
    assert.throws(() => createPaymentQuote(input), code);
  }
});

test('rejects invalid order amounts, overflow, and plans with zero-value installments', () => {
  for (const base of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => createPaymentQuote(fixture('credit-link', 2, 0, base)), /INVALID_BASE_AMOUNT/);
  }
  assert.throws(() => createPaymentQuote(fixture('credit-link', 2, 500, Number.MAX_SAFE_INTEGER)), /INVALID_QUOTE_TOTAL/);
  assert.throws(() => createPaymentQuote(fixture('credit-link', 2, 0, 1)), /INVALID_QUOTE_TOTAL/);
  assert.throws(() => createPaymentQuote(fixture('credit-link', 2, -10_000)), /INVALID_QUOTE_TOTAL/);
});

test('requires a definitive order and rejects later changes and other orders', () => {
  const input = fixture();
  const quote = createPaymentQuote(input);
  for (const delta of [{orderVersion:'order-v3'},{baseCents:19_000}]) {
    assert.throws(() => assertQuoteMatchesOrder(quote,{...input.order,...delta}), /QUOTE_ORDER_CHANGED/);
  }
  for (const delta of [{orderId:'other-test'},{storeId:'other-test'}]) {
    assert.throws(() => assertQuoteMatchesOrder(quote,{...input.order,...delta}), /QUOTE_ORDER_MISMATCH/);
  }
  input.order.status = 'awaiting-substitution';
  assert.throws(() => createPaymentQuote(input), /ORDER_NOT_FINALIZED/);
  assert.throws(() => assertQuoteMatchesOrder(quote,input.order), /ORDER_NOT_FINALIZED/);
});
