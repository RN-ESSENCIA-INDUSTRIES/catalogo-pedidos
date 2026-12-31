import { createHash } from 'node:crypto';
import { assertQuoteMatchesOrder } from './payment-quote.mjs';

const fields = [
  'organizationId', 'storeId', 'orderId', 'orderVersion', 'quoteId', 'currency', 'baseCents',
  'method', 'installments', 'installmentCents', 'adjustmentBps', 'adjustmentCents',
  'totalCents', 'policyVersion', 'providerId', 'capabilityVersion',
];
const id = value => typeof value === 'string' && value.length > 0 && value === value.trim();
const matches = (a, b, keys) => keys.every(key => a?.[key] === b?.[key]);
const storeFields = ['organizationId', 'storeId'];
const orderFields = [...storeFields, 'orderId', 'orderVersion'];

function require(condition, code) {
  if (!condition) throw new Error(code);
}

// Quote and ownership are server-side fixture records. Only the decision and retry key are client inputs.
function checkOwner(context, order, ownership) {
  require(context?.authenticated === true && id(context.customerId)
    && id(ownership?.consentVersion) && ownership.customerId === context.customerId && matches(context, order, storeFields)
    && matches(ownership, order, orderFields), 'PAYMENT_ACCESS_DENIED');
}

export function reviewPaymentQuote({ context, order, ownership, quote }) {
  checkOwner(context, order, ownership);
  assertQuoteMatchesOrder(quote, order);
  const terms = Object.fromEntries(fields.map(field => [field, quote[field]]));
  terms.installmentCents = Object.freeze([...quote.installmentCents]);
  const contentId = createHash('sha256').update(JSON.stringify([
    ownership.consentVersion, terms,
  ])).digest('hex');
  return Object.freeze({ ...terms, contentId });
}

export function createPaymentAttemptFixture() {
  const attemptsByKey = new Map();
  const attemptsByOrder = new Map();

  return function requestAttempt({ context, order, ownership, quote, approval, retryKey }) {
    const review = reviewPaymentQuote({ context, order, ownership, quote });
    require(approval?.decision === 'approve' && id(retryKey), 'PAYMENT_APPROVAL_REQUIRED');
    require(approval.contentId === review.contentId, 'PAYMENT_QUOTE_CHANGED');
    const scope = [order.organizationId, order.storeId];
    const key = JSON.stringify([...scope, retryKey]);
    const orderKey = JSON.stringify([...scope, order.orderId]);
    const prior = attemptsByKey.get(key);
    if (prior) {
      require(prior.contentId === review.contentId, 'PAYMENT_KEY_CONFLICT');
      return prior;
    }
    require(!attemptsByOrder.has(orderKey), 'PAYMENT_ATTEMPT_PENDING');

    const attempt = Object.freeze({ ...review, attemptId: 'attempt-test-' + (attemptsByKey.size + 1),
      status: 'pending-simulation' });
    attemptsByKey.set(key, attempt);
    attemptsByOrder.set(orderKey, attempt);
    return attempt;
  };
}
