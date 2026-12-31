import { createHash } from 'node:crypto';

function require(condition, code) {
  if (!condition) throw new Error(code);
}

const identifier = value =>
  typeof value === 'string' && value.length > 0 && value.trim() === value;
const count = value => Number.isSafeInteger(value) && value >= 0;

function sameStore(order, record) {
  return record?.organizationId === order.organizationId && record?.storeId === order.storeId;
}

function cents(value) {
  require(value <= BigInt(Number.MAX_SAFE_INTEGER), 'UNSAFE_ORDER_TOTAL');
  return Number(value);
}

// Inputs are trusted server-side fixtures. No inventory or payment operation is performed.
export function createShortageProposal({ order, proposalVersion, resolutions, alternatives }) {
  require(order && [order.organizationId, order.storeId, order.orderId, order.orderVersion,
    order.customerId, proposalVersion].every(identifier) && order.currency === 'BRL', 'INVALID_ORDER');
  require(order.status === 'preparing', 'ORDER_NOT_IN_PREPARATION');
  require(Array.isArray(order.lines) && order.lines.length > 0 && Array.isArray(resolutions)
    && Array.isArray(alternatives), 'INVALID_PREPARATION');

  const byLine = new Map();
  for (const resolution of resolutions) {
    require(identifier(resolution?.lineId) && count(resolution.removeQuantity)
      && !byLine.has(resolution.lineId), 'INVALID_RESOLUTION');
    byLine.set(resolution.lineId, resolution);
  }
  const byVariant = new Map();
  for (const alternative of alternatives) {
    require(sameStore(order, alternative), 'ALTERNATIVE_SCOPE_MISMATCH');
    require(identifier(alternative.variantId) && count(alternative.unitCents)
      && !byVariant.has(alternative.variantId), 'INVALID_ALTERNATIVE');
    byVariant.set(alternative.variantId, alternative.unitCents);
  }

  const seen = new Set();
  let originalTotal = 0n;
  let proposedTotal = 0n;
  let foundShortage = false;
  const lines = order.lines.map(line => {
    require(identifier(line?.lineId) && identifier(line.variantId) && !seen.has(line.lineId)
      && count(line.requestedQuantity) && line.requestedQuantity > 0 && count(line.foundQuantity)
      && line.foundQuantity <= line.requestedQuantity && count(line.unitCents), 'INVALID_PREPARATION_LINE');
    seen.add(line.lineId);
    const missing = line.requestedQuantity - line.foundQuantity;
    const resolution = byLine.get(line.lineId);
    require(missing > 0 ? resolution : !resolution, 'UNEXPECTED_OR_UNRESOLVED_SHORTAGE');
    const removed = resolution?.removeQuantity ?? 0;
    const replacement = resolution?.replacement;
    let substitute = null;
    if (replacement != null) {
      require(identifier(replacement.variantId) && replacement.variantId !== line.variantId
        && byVariant.has(replacement.variantId) && count(replacement.quantity)
        && replacement.quantity > 0, 'INVALID_REPLACEMENT');
      substitute = Object.freeze({ variantId: replacement.variantId, quantity: replacement.quantity,
        unitCents: byVariant.get(replacement.variantId) });
    }
    require(removed <= missing && (substitute?.quantity ?? 0) === missing - removed,
      'UNEXPECTED_OR_UNRESOLVED_SHORTAGE');
    foundShortage ||= missing > 0;
    originalTotal += BigInt(line.requestedQuantity) * BigInt(line.unitCents);
    proposedTotal += BigInt(line.foundQuantity) * BigInt(line.unitCents);
    if (substitute) proposedTotal += BigInt(substitute.quantity) * BigInt(substitute.unitCents);
    return Object.freeze({ lineId: line.lineId, variantId: line.variantId, unitCents: line.unitCents,
      requestedQuantity: line.requestedQuantity, keptQuantity: line.foundQuantity,
      removedQuantity: removed, substitute });
  });
  require([...byLine.keys()].every(lineId => seen.has(lineId)), 'UNKNOWN_RESOLUTION_LINE');
  require(foundShortage, 'NO_SHORTAGE');
  const proposal = {
    organizationId: order.organizationId, storeId: order.storeId, orderId: order.orderId,
    orderVersion: order.orderVersion, proposalVersion, currency: order.currency,
    originalCents: cents(originalTotal), proposedCents: cents(proposedTotal),
    lines: Object.freeze(lines),
  };
  // Binds the confirmation to the displayed terms. This digest is not a credential.
  const contentId = createHash('sha256').update(JSON.stringify(proposal)).digest('hex');
  return Object.freeze({ ...proposal, contentId });
}

// Context and current order are supplied by the server. Approval comes from the customer.
export function approveShortageProposal({ context, approval, nextOrderVersion, ...current }) {
  const { order } = current;
  require(context?.authenticated === true && identifier(context.customerId)
    && context.customerId === order?.customerId && sameStore(order, context), 'APPROVAL_ACCESS_DENIED');
  require(approval?.decision === 'approve', 'APPROVAL_REQUIRED');
  const proposal = createShortageProposal(current);
  require(approval.orderId === proposal.orderId && approval.orderVersion === proposal.orderVersion
    && approval.proposalVersion === proposal.proposalVersion && approval.contentId === proposal.contentId,
    'PROPOSAL_CHANGED');
  require(identifier(nextOrderVersion) && nextOrderVersion !== order.orderVersion, 'INVALID_NEXT_VERSION');
  const hasPieces = proposal.lines.some(line => line.keptQuantity > 0 || line.substitute !== null);
  require(!hasPieces || proposal.proposedCents > 0, 'INVALID_FINAL_AMOUNT');
  return Object.freeze({
    organizationId: proposal.organizationId, storeId: proposal.storeId, orderId: proposal.orderId,
    orderVersion: nextOrderVersion, currency: proposal.currency, baseCents: proposal.proposedCents,
    status: hasPieces ? 'finalized' : 'cancelled',
    approvedProposalContentId: proposal.contentId,
    lines: proposal.lines,
  });
}
