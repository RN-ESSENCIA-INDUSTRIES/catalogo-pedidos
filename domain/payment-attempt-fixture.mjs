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
  const attemptsById = new Map();
  const pendingByOrder = new Map();
  const consumedReviews = new Set();

  function requestAttempt({ context, order, ownership, quote, approval, retryKey }) {
    const review = reviewPaymentQuote({ context, order, ownership, quote });
    require(approval?.decision === 'approve' && id(retryKey), 'PAYMENT_APPROVAL_REQUIRED');
    require(approval.contentId === review.contentId, 'PAYMENT_QUOTE_CHANGED');
    const scope = [order.organizationId, order.storeId];
    const key = JSON.stringify([...scope, retryKey]);
    const orderKey = JSON.stringify([...scope, order.orderId]);
    const prior = attemptsByKey.get(key);
    if (prior) {
      require(prior.attempt.contentId === review.contentId && prior.customerId === ownership.customerId,
        'PAYMENT_KEY_CONFLICT');
      return prior.attempt;
    }
    require(!pendingByOrder.has(orderKey), 'PAYMENT_ATTEMPT_PENDING');
    require(!consumedReviews.has(review.contentId), 'PAYMENT_QUOTE_CONSUMED');

    const attempt = Object.freeze({ ...review, attemptId: 'attempt-test-' + (attemptsById.size + 1),
      status: 'pending-simulation' });
    const record = { attempt, orderKey, customerId: ownership.customerId,
      consentVersion: ownership.consentVersion };
    attemptsByKey.set(key, record);
    attemptsById.set(attempt.attemptId, record);
    pendingByOrder.set(orderKey, record);
    consumedReviews.add(review.contentId);
    return attempt;
  }

  function cancelAttempt({ context, order, ownership, attemptId, decision }) {
    checkOwner(context, order, ownership);
    const record = attemptsById.get(attemptId);
    require(record && matches(record.attempt, order, orderFields)
      && record.customerId === ownership.customerId && record.consentVersion === ownership.consentVersion,
      'PAYMENT_ACCESS_DENIED');
    require(decision?.action === 'cancel', 'PAYMENT_CANCELLATION_REQUIRED');
    require(decision.contentId === record.attempt.contentId, 'PAYMENT_QUOTE_CHANGED');
    if (record.attempt.status === 'cancelled-simulation') return record.attempt;

    require(pendingByOrder.get(record.orderKey) === record, 'PAYMENT_ATTEMPT_NOT_PENDING');
    record.attempt = Object.freeze({ ...record.attempt, status: 'cancelled-simulation' });
    pendingByOrder.delete(record.orderKey);
    return record.attempt;
  }

  return Object.assign(requestAttempt, { cancelAttempt });
}
