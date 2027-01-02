// Classifies a trusted server-side fixture snapshot. No scheduling, storage or dispatch.
const scopeFields = ['organizationId', 'storeId', 'customerId'];
const validId = value => typeof value === 'string' && value.length > 0 && value === value.trim();
const timestamp = value => Number.isSafeInteger(value) && value >= 0;
const positiveWindow = value => Number.isSafeInteger(value) && value > 0;
const sameScope = (record, scope) => scopeFields.every(field => record?.[field] === scope[field]);

export function classifyOrderPresence({ scope, snapshot, now, activityWindowMs, snapshotWindowMs } = {}) {
  if (!scopeFields.every(field => validId(scope?.[field]))
    || !timestamp(now) || !positiveWindow(activityWindowMs) || !positiveWindow(snapshotWindowMs)
    || !sameScope(snapshot, scope) || snapshot.complete !== true || !Array.isArray(snapshot.sessions)
    || !timestamp(snapshot.capturedAt) || snapshot.capturedAt > now
    || now - snapshot.capturedAt >= snapshotWindowMs) {
    return 'unknown';
  }

  const sessionIds = new Set();
  let online = false;
  for (const session of snapshot.sessions) {
    if (!sameScope(session, scope) || !validId(session.sessionId) || sessionIds.has(session.sessionId)
      || !['authenticated', 'revoked', 'visible'].every(field => typeof session[field] === 'boolean')
      || !timestamp(session.activityAt) || session.activityAt > snapshot.capturedAt) {
      return 'unknown';
    }
    sessionIds.add(session.sessionId);
    if (session.authenticated && !session.revoked && session.visible && now - session.activityAt < activityWindowMs) {
      online = true;
    }
  }

  return online ? 'online' : 'offline';
}

/**
 * Evaluates a queued reference against fresh server-side state and presence.
 * Eligibility is advisory. This function neither claims the queue entry nor sends anything.
 */
export function evaluateOrderNotice(input) {
  const { candidate, dispatchState, snapshot, now, activityWindowMs, snapshotWindowMs, stateWindowMs } = input ?? {};
  if (!scopeFields.every(field => validId(candidate?.[field]))
    || !validId(candidate?.orderId) || !positiveWindow(candidate?.version)
    || !sameScope(dispatchState, candidate) || dispatchState.orderId !== candidate.orderId
    || dispatchState.complete !== true || !timestamp(now) || !positiveWindow(stateWindowMs)
    || !timestamp(dispatchState.capturedAt) || dispatchState.capturedAt > now
    || now - dispatchState.capturedAt >= stateWindowMs
    || !positiveWindow(dispatchState.version) || !timestamp(dispatchState.expiresAt)
    || !['read', 'channelEnabled', 'consented', 'recipientVerified'].every(field => typeof dispatchState[field] === 'boolean')) {
    return 'state-unverified';
  }

  if (candidate.version !== dispatchState.version || now >= dispatchState.expiresAt) return 'event-obsolete';
  if (dispatchState.read) return 'already-read';
  if (!dispatchState.channelEnabled || !dispatchState.consented || !dispatchState.recipientVerified) {
    return 'channel-ineligible';
  }

  const presence = classifyOrderPresence({ scope: candidate, snapshot, now, activityWindowMs, snapshotWindowMs });
  if (presence === 'online') return 'customer-online';
  return presence === 'offline' ? 'eligible' : 'presence-unverified';
}

// Call only after validating eligibility for this reference.
export function orderNoticeClaimKey({ organizationId, storeId, customerId, orderId, version }) {
  return JSON.stringify([organizationId, storeId, customerId, orderId, version]);
}

/**
 * Creates a single-instance synthetic claim ledger. No provider, persistence or retry scheduling.
 */
export function createOrderNoticeClaimFixture() {
  const reserved = new Set();

  return function reserveOrderNotice(input) {
    const eligibility = evaluateOrderNotice(input);
    if (eligibility !== 'eligible') return eligibility;

    const key = orderNoticeClaimKey(input.candidate);
    if (reserved.has(key)) return 'already-reserved';

    reserved.add(key);
    return 'reserved';
  };
}
