// Reference contract. Order, policy, capability and quote IDs come from trusted fixtures.
const methods = new Set(['pix', 'credit-link', 'debit-link', 'boleto']);
const maxInstallments = 120;

function require(condition, code) {
  if (!condition) throw new Error(code);
}

function id(value) {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function sameStore(reference, candidate) {
  return id(reference?.organizationId) && id(reference?.storeId)
    && candidate?.organizationId === reference.organizationId && candidate?.storeId === reference.storeId;
}

function planKey({ method, installments }) {
  require(methods.has(method) && Number.isSafeInteger(installments)
    && installments >= 1 && installments <= maxInstallments
    && (method === 'credit-link' || installments === 1), 'INVALID_PAYMENT_PLAN');
  return method + ':' + installments;
}

function indexPlans(plans) {
  require(Array.isArray(plans), 'INVALID_PAYMENT_PLANS');
  const indexed = new Map();
  for (const plan of plans) {
    require(plan, 'INVALID_PAYMENT_PLAN');
    const key = planKey(plan);
    require(!indexed.has(key), 'DUPLICATE_PAYMENT_PLAN');
    indexed.set(key, plan);
  }
  return indexed;
}

function validateOrder(order) {
  require(id(order?.organizationId) && id(order.storeId) && id(order.orderId)
    && id(order.orderVersion) && order.currency === 'BRL', 'INVALID_ORDER');
  require(order.status === 'finalized', 'ORDER_NOT_FINALIZED');
  require(Number.isSafeInteger(order.baseCents) && order.baseCents > 0, 'INVALID_BASE_AMOUNT');
}

export function createPaymentQuote({ quoteId, order, policy, capability, method, installments }) {
  validateOrder(order);
  require(sameStore(order, policy) && sameStore(order, capability), 'PAYMENT_SCOPE_MISMATCH');
  require(id(quoteId) && id(policy.version) && id(capability.version)
    && id(capability.providerId), 'INVALID_QUOTE_IDENTITY');
  const key = planKey({ method, installments });
  const rule = indexPlans(policy.plans).get(key);
  require(rule, 'PAYMENT_PLAN_DISABLED');
  require(indexPlans(capability.plans).has(key), 'PAYMENT_PLAN_UNSUPPORTED');
  require(Number.isSafeInteger(rule.adjustmentBps), 'INVALID_ADJUSTMENT');

  const base = BigInt(order.baseCents);
  const product = base * BigInt(rule.adjustmentBps);
  const adjustment = product < 0n ? -((-product + 5000n) / 10000n) : (product + 5000n) / 10000n;
  const total = base + adjustment;
  const count = BigInt(installments);
  require(total >= count && total <= BigInt(Number.MAX_SAFE_INTEGER), 'INVALID_QUOTE_TOTAL');
  const share = Number(total / count);
  const remainder = Number(total % count);
  const installmentCents = Object.freeze(Array.from({ length: installments }, (_, index) =>
    share + (index < remainder ? 1 : 0)));

  return Object.freeze({
    quoteId, organizationId: order.organizationId, storeId: order.storeId, orderId: order.orderId,
    orderVersion: order.orderVersion, currency: order.currency, baseCents: order.baseCents, method,
    installments, installmentCents, adjustmentBps: rule.adjustmentBps, adjustmentCents: Number(adjustment),
    totalCents: Number(total), policyVersion: policy.version, providerId: capability.providerId,
    capabilityVersion: capability.version,
  });
}

export function assertQuoteMatchesOrder(quote, order) {
  validateOrder(order);
  require(sameStore(order, quote) && quote.orderId === order.orderId, 'QUOTE_ORDER_MISMATCH');
  require(quote.orderVersion === order.orderVersion && quote.baseCents === order.baseCents
    && quote.currency === order.currency, 'QUOTE_ORDER_CHANGED');
}
