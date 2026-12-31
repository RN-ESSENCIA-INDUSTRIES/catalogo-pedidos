import assert from 'node:assert/strict';
import test from 'node:test';
import { createPaymentQuote } from '../domain/payment-quote.mjs';
import { createPaymentAttemptFixture, reviewPaymentQuote } from '../domain/payment-attempt-fixture.mjs';

function fixture({ storeId = 'store-test', organizationId = 'org-test', orderId = 'order-test',
  orderVersion = 'v1', customerId = 'customer-test', adjustmentBps = 500, quoteId = 'quote-test' } = {}) {
  const scope = { organizationId, storeId };
  const order = { ...scope, orderId, orderVersion, status: 'finalized', currency: 'BRL', baseCents: 20000 };
  const context = { ...scope, customerId, authenticated: true };
  const consentVersion = customerId === 'customer-test' ? 'consent-test-a' : 'consent-test-b';
  const ownership = { ...scope, orderId, orderVersion, customerId, consentVersion };
  const plan = { method: 'credit-link', installments: 2 };
  const quote = createPaymentQuote({ quoteId, order, ...plan,
    policy: { ...scope, version: 'policy-v1', plans: [{ ...plan, adjustmentBps }] },
    capability: { ...scope, version: 'cap-v1', providerId: 'provider-test', plans: [plan] },
  });
  const bundle = { context, ownership, order, quote };
  const contentId = reviewPaymentQuote(bundle).contentId;
  return { ...bundle, retryKey: 'retry-test', approval: { decision: 'approve', contentId } };
}

test('freezes an explicitly approved quote and replays an identical pending attempt', () => {
  const request = createPaymentAttemptFixture();
  const data = fixture();
  const attempt = request(data);
  assert.equal(attempt.totalCents, 21000);
  assert.deepEqual(attempt.installmentCents, [10500, 10500]);
  assert.equal(attempt.status, 'pending-simulation');
  assert(Object.isFrozen(attempt.installmentCents));
  assert.equal(request(structuredClone(data)), attempt);
  assert(!JSON.stringify(attempt).includes('customer-test'));
});

test('rejects a pending duplicate with a new retry key, revision or quote', () => {
  const request = createPaymentAttemptFixture();
  const first = fixture();
  request(first);
  assert.throws(() => request({ ...first, retryKey: 'other' }), /PAYMENT_ATTEMPT_PENDING/);
  assert.throws(() => request({ ...fixture({ orderVersion: 'v2' }), retryKey: 'new' }), /PAYMENT_ATTEMPT_PENDING/);
  assert.throws(() => request(fixture({ quoteId: 'other-quote' })), /PAYMENT_KEY_CONFLICT/);
  assert.throws(() => request(fixture({ orderId: 'other-order' })), /PAYMENT_KEY_CONFLICT/);
});

test('requires explicit approval for current terms and current owner', () => {
  const request = createPaymentAttemptFixture();
  const first = fixture();
  for (const approval of [null, { ...first.approval, decision: 'decline' }]) {
    assert.throws(() => request({ ...first, approval }), /PAYMENT_APPROVAL_REQUIRED/);
  }
  for (const change of [{ adjustmentBps: 100 }, { orderVersion: 'v2' }, { customerId: 'other-customer' }]) {
    assert.throws(() => request({ ...fixture(change), approval: first.approval }), /PAYMENT_QUOTE_CHANGED/);
  }
  assert.equal(request(first).attemptId, 'attempt-test-1');
});

test('checks authenticated ownership and finalized order before looking up a retry', () => {
  const request = createPaymentAttemptFixture();
  const first = fixture();
  request(first);
  for (const patch of [{ authenticated: false }, { organizationId: 'other' },
    { storeId: 'other' }, { customerId: 'other' }]) {
    assert.throws(() => request({ ...first, context: { ...first.context, ...patch } }), /PAYMENT_ACCESS_DENIED/);
  }
  assert.throws(() => request({ ...first, ownership: { ...first.ownership, orderVersion: 'old' } }), /PAYMENT_ACCESS_DENIED/);
  assert.throws(() => request({ ...first, order: { ...first.order, status: 'cancelled' } }), /ORDER_NOT_FINALIZED/);
  assert.throws(() => request({ ...first, order: { ...first.order, baseCents: 19000 } }), /QUOTE_ORDER_CHANGED/);
});

test('retry keys are independent across stores and organizations', () => {
  const request = createPaymentAttemptFixture();
  const first = request(fixture());
  const otherStore = request(fixture({ storeId: 'store-b' }));
  const otherOrg = request(fixture({ organizationId: 'org-b' }));
  assert.equal(new Set([first.attemptId, otherStore.attemptId, otherOrg.attemptId]).size, 3);
});
