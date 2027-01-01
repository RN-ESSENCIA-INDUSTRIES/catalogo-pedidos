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
