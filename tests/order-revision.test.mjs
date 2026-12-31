import assert from 'node:assert/strict';
import test from 'node:test';
import { createShortageProposal, approveShortageProposal } from '../domain/order-revision.mjs';
import { createPaymentQuote } from '../domain/payment-quote.mjs';

const scope = { organizationId: 'org-test', storeId: 'store-test' };

function fixture() {
  return {
    order: { ...scope, orderId: 'order-test', orderVersion: 'order-v1', currency: 'BRL',
      customerId: 'customer-test', status: 'preparing', lines: [
        { lineId: 'line-a', variantId: 'variant-a', requestedQuantity: 4, foundQuantity: 2, unitCents: 4000 },
        { lineId: 'line-b', variantId: 'variant-b', requestedQuantity: 1, foundQuantity: 1, unitCents: 3000 },
      ] },
    proposalVersion: 'proposal-v1',
    resolutions: [{ lineId: 'line-a', removeQuantity: 1, replacement: { variantId: 'variant-c', quantity: 1 } }],
    alternatives: [{ ...scope, variantId: 'variant-c', unitCents: 4500 }],
  };
}

function approvedInput(current) {
  const proposal = createShortageProposal(current);
  return { ...current, nextOrderVersion: 'order-v2',
    context: { ...scope, customerId: 'customer-test', authenticated: true },
    approval: { orderId: proposal.orderId, orderVersion: proposal.orderVersion,
      proposalVersion: proposal.proposalVersion, contentId: proposal.contentId, decision: 'approve' } };
}

function quote(order) {
  return createPaymentQuote({ quoteId: 'quote-test', order, method: 'credit-link', installments: 2,
    policy: { ...scope, version: 'policy-v1',
      plans: [{ method: 'credit-link', installments: 2, adjustmentBps: 500 }] },
    capability: { ...scope, version: 'capability-v1', providerId: 'provider-test',
      plans: [{ method: 'credit-link', installments: 2 }] } });
}

test('proposes partial replacement and removal without altering the original order or leaking customer identity', () => {
  const input = fixture();
  const before = structuredClone(input);
  const proposal = createShortageProposal(input);
  assert.equal(proposal.originalCents, 19_000);
  assert.equal(proposal.proposedCents, 15_500);
  assert.deepEqual(proposal.lines[0], {
    lineId: 'line-a', variantId: 'variant-a', requestedQuantity: 4, keptQuantity: 2,
    removedQuantity: 1, unitCents: 4000,
    substitute: { variantId: 'variant-c', quantity: 1, unitCents: 4500 },
  });
  assert.equal(proposal.lines[1].substitute, null);
  assert(!JSON.stringify(proposal).includes('customer-test'));
  assert.throws(() => { proposal.lines[0].substitute.quantity = 5; }, TypeError);
  assert.throws(() => quote(input.order), /ORDER_NOT_FINALIZED/);
  assert.deepEqual(input,before);
});

test('consent produces a new test order and preserves its price through the quote', () => {
  const input = approvedInput(fixture());
  const before = structuredClone(input);
  const result = approveShortageProposal(input);
  assert.equal(result.status, 'finalized');
  assert.equal(result.orderVersion, 'order-v2');
  assert.equal(result.baseCents, 15_500);
  assert.equal(result.approvedProposalContentId, input.approval.contentId);
  assert.deepEqual(quote(result).installmentCents, [8138, 8137]);
  assert.deepEqual(approveShortageProposal(input), result);
  assert.deepEqual(input,before);
});

test('decline, missing consent, stale versions, and changed quantities or prices invalidate approval', () => {
  for (const change of [
    x => { x.approval = null; },
    x => { x.approval.decision = 'decline'; },
    x => { x.approval.orderId = 'other'; },
    x => { x.order.orderVersion = 'different'; },
    x => { x.proposalVersion = 'new-proposal'; },
    x => { x.alternatives[0].unitCents++; },
    x => { x.order.lines[1].unitCents++; },
    x => { x.resolutions[0].removeQuantity = 0; x.resolutions[0].replacement.quantity = 2; },
    x => { x.order.status = 'paid'; },
    x => { x.nextOrderVersion = x.order.orderVersion; },
  ]) {
    const input = approvedInput(fixture());
    change(input);
    assert.throws(() => approveShortageProposal(input), /APPROVAL_REQUIRED|PROPOSAL_CHANGED|ORDER_NOT_IN_PREPARATION|INVALID_NEXT_VERSION/);
  }
});

test('foreign organization, store, customer and unauthenticated context cannot approve', () => {
  for (const field of ['organizationId','storeId','customerId','authenticated']) {
    const input = approvedInput(fixture());
    input.context[field] = 'other-test';
    assert.throws(() => approveShortageProposal(input), /APPROVAL_ACCESS_DENIED/);
  }
});

test('rejects shortages with unresolved or excessive quantities, unknown links or duplicate identities', () => {
  for (const change of [
    x => { x.order.lines[0].foundQuantity = null; },
    x => { x.order.lines[0].foundQuantity = 5; },
    x => { x.order.lines.push(x.order.lines[0]); },
    x => { x.resolutions = []; },
    x => { x.resolutions.push(x.resolutions[0]); },
    x => { x.resolutions[0].removeQuantity = -1; },
    x => { x.resolutions[0].removeQuantity = 2; },
    x => { x.resolutions[0].replacement.quantity = 0; },
    x => { x.resolutions[0].replacement.quantity = 0.5; },
    x => { x.resolutions[0].replacement.variantId = 'variant-a'; },
    x => { x.resolutions[0].replacement.variantId = 'unknown'; },
    x => { x.resolutions.push({lineId:'unknown',removeQuantity:1}); },
    x => { x.resolutions.push({lineId:'line-b',removeQuantity:1}); },
    x => { x.alternatives.push(x.alternatives[0]); },
    x => { x.order.lines[0].unitCents = Number.MAX_SAFE_INTEGER; },
  ]) {
    const input = fixture();
    change(input);
    assert.throws(() => createShortageProposal(input),
      /INVALID_|UNEXPECTED_OR_UNRESOLVED_SHORTAGE|UNKNOWN_RESOLUTION_LINE|UNSAFE_ORDER_TOTAL/);
  }
});

test('foreign store and organization prices are rejected', () => {
  for (const field of ['organizationId','storeId']) {
    const input = fixture();
    input.alternatives[0][field] = 'other-test';
    assert.throws(() => createShortageProposal(input), /ALTERNATIVE_SCOPE_MISMATCH/);
  }
});

test('removing every line yields a cancellation result that cannot be quoted', () => {
  const input = fixture();
  input.order.lines = [{ ...input.order.lines[0], foundQuantity: 0 }];
  input.resolutions = [{ lineId: 'line-a', removeQuantity: 4 }];
  const result = approveShortageProposal(approvedInput(input));
  assert.equal(result.status, 'cancelled');
  assert.equal(result.baseCents, 0);
  assert.throws(() => quote(result), /ORDER_NOT_FINALIZED/);
});
