// Local reference for synthetic tests. The caller supplies an isolated fixture directory.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { refreshBlingStock, verifiedBlingRefreshEvent } from './bling-sync.mjs';

const scopeFields = ['organizationId', 'storeId', 'connectionId', 'companyId', 'depositId'];
const linkFields = ['localVariantId', 'blingVariantId', 'sku'];

function check(condition, code) {
  if (!condition) throw new Error(code);
}

function validId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 256 && value.trim() === value;
}

function normalized(value, fields) {
  check(fields.every(field => validId(value?.[field])), 'INVALID_FIXTURE_CONFIGURATION');
  return Object.freeze(Object.fromEntries(fields.map(field => [field, value[field]])));
}

export function openSyntheticBlingQueue({
  directory, binding, links, readSnapshot, clock = Date.now,
  leaseMs = 30_000, retryMs = 1_000, staleMs = 60_000,
}) {
  const scope = normalized(binding, scopeFields);
  check(Array.isArray(links) && typeof directory === 'string' && directory.length > 0 &&
    typeof readSnapshot === 'function' && typeof clock === 'function', 'INVALID_FIXTURE_CONFIGURATION');
  check([leaseMs, retryMs, staleMs].every(ms => Number.isSafeInteger(ms) && ms > 0),
    'INVALID_FIXTURE_CONFIGURATION');
  const mapping = links.map(link => normalized(link, linkFields))
    .sort((a, b) => a.localVariantId < b.localVariantId ? -1 : a.localVariantId > b.localVariantId ? 1 : 0);
  check(linkFields.every(field => new Set(mapping.map(link => link[field])).size === mapping.length),
    'INVALID_FIXTURE_CONFIGURATION');
  const key = JSON.stringify(scope);
  const mappingJson = JSON.stringify(mapping);
  const db = new DatabaseSync(join(directory, 'catalogo-bling-fixture.sqlite'));
  const state = () => db.prepare('SELECT * FROM fixture_scopes WHERE scope = ?').get(key);

  function transaction(operation) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function now() {
    const time = clock();
    check(Number.isSafeInteger(time) && time >= 0 &&
      Number.isSafeInteger(time + Math.max(leaseMs, retryMs)), 'INVALID_FIXTURE_CLOCK');
    return time;
  }

  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = FULL');
    transaction(() => {
      const { user_version:version } = db.prepare('PRAGMA user_version').get();
      const tables = db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all();
      if (version === 0 && tables.length === 0) {
        db.exec(`
          CREATE TABLE fixture_scopes (
            scope TEXT PRIMARY KEY, mapping TEXT NOT NULL, view_json TEXT,
            lease TEXT, lease_until INTEGER, attempted_at INTEGER, succeeded_at INTEGER, last_error TEXT
          );
          CREATE TABLE fixture_events (
            seq INTEGER PRIMARY KEY, scope TEXT NOT NULL REFERENCES fixture_scopes(scope),
            event_id TEXT NOT NULL, available_at INTEGER NOT NULL, completed_at INTEGER,
            UNIQUE(scope, event_id)
          );
          CREATE INDEX fixture_pending ON fixture_events(scope, completed_at, available_at, seq);
          PRAGMA user_version = 1;
        `);
      } else {
        check(version === 1 && tables.map(row => row.name).join(',') === 'fixture_events,fixture_scopes',
          'UNRECOGNIZED_FIXTURE_DATABASE');
      }
      db.prepare('INSERT INTO fixture_scopes(scope, mapping) VALUES (?, ?) ON CONFLICT(scope) DO NOTHING')
        .run(key, mappingJson);
      check(state().mapping === mappingJson, 'FIXTURE_MAPPING_CHANGED');
    });
  } catch (error) {
    db.close();
    throw error;
  }

  function enqueueSignedEvent({ rawBody, signature, secret }) {
    const event = verifiedBlingRefreshEvent({ rawBody, signature, secret, binding:scope });
    if (!event.refreshRequired) return { status:'ignored' };
    check(validId(event.eventId), 'INVALID_EVENT_ID');
    const result = db.prepare(`
      INSERT INTO fixture_events(scope, event_id, available_at) VALUES (?, ?, ?)
      ON CONFLICT(scope, event_id) DO NOTHING
    `).run(key, event.eventId, now());
    return { status:result.changes === 1 ? 'queued' : 'duplicate' };
  }

  function claim() {
    return transaction(() => {
      const time = now();
      const current = state();
      if (current.lease !== null && current.lease_until > time) return { status:'busy' };
      const event = db.prepare(`
        SELECT seq FROM fixture_events WHERE scope = ? AND completed_at IS NULL AND available_at <= ?
        ORDER BY seq LIMIT 1
      `).get(key, time);
      if (!event) return { status:'idle' };
      const token = randomUUID();
      db.prepare('UPDATE fixture_scopes SET lease=?, lease_until=?, attempted_at=? WHERE scope=?')
        .run(token, time + leaseMs, time, key);
      return { status:'claimed', seq:event.seq, token, previous:JSON.parse(current.view_json) };
    });
  }

  async function processNext() {
    const job = claim();
    if (job.status !== 'claimed') return job;
    let result;
    let error = null;
    try {
      result = await refreshBlingStock({ binding:scope, links:mapping, previous:job.previous, readSnapshot });
      if (result.status === 'stale') error = 'STALE_CAPTURE';
    } catch {
      // The diagnostic code never includes an adapter exception or its payload.
      error = 'READ_FAILED';
    }
    return transaction(() => {
      const time = now();
      const current = state();
      if (current.lease !== job.token || current.lease_until <= time) return { status:'lease_lost' };
      if (!error && result.view.capturedAt > time) error = 'FUTURE_CAPTURE';
      if (error) {
        db.prepare('UPDATE fixture_events SET available_at=? WHERE seq=? AND scope=?')
          .run(time + retryMs, job.seq, key);
        db.prepare('UPDATE fixture_scopes SET lease=NULL, lease_until=NULL, last_error=? WHERE scope=?')
          .run(error, key);
        return { status:'retry', error };
      }
      const completed = db.prepare(`
        UPDATE fixture_events SET completed_at=? WHERE seq=? AND scope=? AND completed_at IS NULL
      `).run(time, job.seq, key);
      check(completed.changes === 1, 'FIXTURE_EVENT_NOT_PENDING');
      db.prepare(`
        UPDATE fixture_scopes SET view_json=?, succeeded_at=?, last_error=NULL, lease=NULL, lease_until=NULL
        WHERE scope=?
      `).run(JSON.stringify(result.view), time, key);
      return { status:'completed', reconciliation:result.status };
    });
  }

  function status() {
    const time = now();
    const current = db.prepare(`
      SELECT s.*, (SELECT COUNT(*) FROM fixture_events e WHERE e.scope=s.scope AND e.completed_at IS NULL) AS pending
      FROM fixture_scopes s WHERE s.scope=?
    `).get(key);
    const view = JSON.parse(current.view_json);
    let phase = 'never_synced';
    if (current.lease !== null && current.lease_until > time) phase = 'syncing';
    else if (current.last_error !== null) phase = 'error';
    else if (current.pending > 0) phase = 'pending';
    else if (view) phase = time >= view.capturedAt && time - view.capturedAt < staleMs ? 'updated' : 'stale';
    return {
      phase, pendingCount:current.pending, capturedAt:view?.capturedAt ?? null,
      lastAttemptAt:current.attempted_at, lastSuccessAt:current.succeeded_at,
      lastError:current.last_error, diagnosticView:view,
    };
  }
  return { enqueueSignedEvent, processNext, status, close:() => db.close() };
}
