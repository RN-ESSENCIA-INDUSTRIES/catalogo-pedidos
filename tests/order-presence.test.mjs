import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openSyntheticNoticeClaims } from '../domain/order-notice-claim-fixture.mjs';
import { classifyOrderPresence, createOrderNoticeClaimFixture, evaluateOrderNotice } from '../domain/order-presence.mjs';

const scope = { organizationId:'org-test', storeId:'store-test', customerId:'owner-test' };
const session = (patch = {}) => ({
  ...scope, sessionId:'device-test', authenticated:true, revoked:false, visible:true, activityAt:950, ...patch,
});
const read = (sessions, patch = {}, options = {}) => classifyOrderPresence({
  scope, snapshot:{ ...scope, complete:true, capturedAt:990, sessions, ...patch },
  now:1000, activityWindowMs:100, snapshotWindowMs:25, ...options,
});

test('one visible authenticated device suffices regardless of other inactive devices', () => {
  const devices = [session({visible:false}), session({sessionId:'device-2-test'})];
  const before = structuredClone(devices);
  assert.equal(read(devices), 'online');
  assert.equal(read([...devices].reverse()), 'online');
  assert.deepEqual(devices, before);
});

test('fresh complete inventory of sessions can prove absence including the activity boundary', () => {
  assert.equal(read([]), 'offline');
  for (const patch of [{activityAt:900}, {visible:false}, {authenticated:false}, {revoked:true}]) {
    assert.equal(read([session(patch)]), 'offline');
  }
  assert.equal(read([session({activityAt:901})]), 'online');
});

test('incomplete, invalid or out-of-date observations cannot prove absence', () => {
  for (const patch of [{complete:false}, {complete:undefined}, {capturedAt:975}, {capturedAt:1001},
    {capturedAt:'990'}, {sessions:null}]) {
    assert.equal(read([],patch), 'unknown');
  }
  assert.equal(read([session()],{complete:false}), 'unknown');
  assert.equal(read([],{capturedAt:976}), 'offline');
  assert.equal(read([],{}, {now:NaN}), 'unknown');
  assert.equal(read([],{}, {activityWindowMs:0}), 'unknown');
  assert.equal(read([],{}, {snapshotWindowMs:1.5}), 'unknown');
});

test('foreign snapshots and sessions are rejected even after a valid active device', () => {
  for (const field of Object.keys(scope)) {
    const foreign = {[field]:'other-test'};
    assert.equal(read([],foreign), 'unknown');
    assert.equal(read([session(),session({sessionId:'device-2-test',...foreign})]), 'unknown');
  }
});

test('duplicate or malformed sessions cannot be used to infer presence', () => {
  assert.equal(read([session(),session({visible:false})]), 'unknown');
  for (const patch of [{activityAt:991}, {activityAt:-1}, {revoked:undefined}, {visible:'false'}, {sessionId:''}]) {
    assert.equal(read([session(patch)]), 'unknown');
  }
  assert.equal(read([null]), 'unknown');
});

const queuedNotice = { ...scope, orderId: 'order-test', version: 2 };
const currentState = {
  ...queuedNotice, complete: true, capturedAt: 995, expiresAt: 1100,
  read: false, channelEnabled: true, consented: true, recipientVerified: true,
};
const presenceSnapshot = { ...scope, complete: true, capturedAt: 995, sessions: [] };
const dispatchInput = (patch = {}) => ({
  candidate: queuedNotice, dispatchState: currentState, snapshot: presenceSnapshot,
  now: 1000, activityWindowMs: 100, snapshotWindowMs: 25, stateWindowMs: 20,
  ...patch,
});

const dispatch = patch => evaluateOrderNotice(dispatchInput(patch));

test('a fresh, scoped, unread notice for an offline verified customer is eligible in simulation', () => {
  const state = structuredClone(currentState);
  assert.equal(dispatch({ dispatchState: state }), 'eligible');
  assert.deepEqual(state, currentState);
  assert.equal(dispatch({ dispatchState: { ...state, capturedAt: 981, expiresAt: 1001 } }), 'eligible');
});

test('reevaluation blocks reconnection on any device, reading and consent revocation', () => {
  assert.equal(dispatch(), 'eligible');
  const active = session({ sessionId: 'device-2-test' });
  const snapshot = { ...presenceSnapshot, sessions: [session({ visible: false }), active] };
  assert.equal(dispatch({ snapshot }), 'customer-online');
  assert.equal(dispatch({ dispatchState: { ...currentState, read: true } }), 'already-read');
  assert.equal(dispatch({ dispatchState: { ...currentState, consented: false } }), 'channel-ineligible');
  assert.equal(dispatch({ dispatchState: { ...currentState, channelEnabled: false } }), 'channel-ineligible');
  assert.equal(dispatch({ dispatchState: { ...currentState, recipientVerified: false } }), 'channel-ineligible');
});

test('newer or mismatched event versions and expiry at the exact boundary block dispatch', () => {
  for (const version of [1, 3]) {
    assert.equal(dispatch({ dispatchState: { ...currentState, version } }), 'event-obsolete');
  }
  for (const expiresAt of [999, 1000]) {
    assert.equal(dispatch({ dispatchState: { ...currentState, expiresAt } }), 'event-obsolete');
  }
});

test('different organization, store, owner or order cannot supply dispatch state', () => {
  for (const field of [...Object.keys(scope), 'orderId']) {
    assert.equal(dispatch({ dispatchState: { ...currentState, [field]: 'other-test' } }), 'state-unverified');
  }
  assert.equal(dispatch({ candidate: { ...queuedNotice, orderId: '' } }), 'state-unverified');
});

test('missing, stale, foreign or invalid presence cannot authorize dispatch', () => {
  for (const patch of [{ complete: false }, { capturedAt: 975 }, { capturedAt: 1001 },
    { sessions: null }, { customerId: 'other-test' }]) {
    assert.equal(dispatch({ snapshot: { ...presenceSnapshot, ...patch } }), 'presence-unverified');
  }
  assert.equal(dispatch({ snapshot: null }), 'presence-unverified');
});

test('malformed, incomplete, stale or future dispatch state fails closed', () => {
  for (const patch of [{ complete: false }, { capturedAt: 980 }, { capturedAt: 1001 },
    { read: null }, { channelEnabled: 'true' }, { consented: undefined },
    { recipientVerified: 'true' }, { version: 0 }, { expiresAt: '1100' }]) {
    assert.equal(dispatch({ dispatchState: { ...currentState, ...patch } }), 'state-unverified');
  }
  for (const patch of [{ dispatchState: null }, { candidate: null }, { stateWindowMs: 0 }, { now: NaN }]) {
    assert.equal(dispatch(patch), 'state-unverified');
  }
  assert.equal(evaluateOrderNotice(null), 'state-unverified');
});

test('a synthetic claim is recorded once per instance and returns no payload', async () => {
  const reserve = createOrderNoticeClaimFixture();
  const input = dispatchInput();
  const before = structuredClone(input);
  const outcomes = await Promise.all(Array.from({ length: 4 }, () => Promise.resolve().then(() => reserve(input))));
  assert.deepEqual(outcomes, ['reserved', 'already-reserved', 'already-reserved', 'already-reserved']);
  assert.deepEqual(input, before);
  assert.equal(createOrderNoticeClaimFixture()(input), 'reserved');
});

test('negative evaluations never consume the reference and take precedence over duplicate status', () => {
  const reserve = createOrderNoticeClaimFixture();
  const cases = [
    [dispatchInput({ snapshot: null }), 'presence-unverified'],
    [dispatchInput({ snapshot: { ...presenceSnapshot, sessions: [session()] } }), 'customer-online'],
    [dispatchInput({ dispatchState: { ...currentState, read: true } }), 'already-read'],
    [dispatchInput({ dispatchState: { ...currentState, consented: false } }), 'channel-ineligible'],
    [dispatchInput({ dispatchState: { ...currentState, version: 3 } }), 'event-obsolete'],
    [dispatchInput({ dispatchState: { ...currentState, storeId: 'foreign-test' } }), 'state-unverified'],
  ];
  for (const [input, status] of cases) assert.equal(reserve(input), status);
  assert.equal(reserve(dispatchInput()), 'reserved');
  for (const [input, status] of cases) assert.equal(reserve(input), status);
  assert.equal(reserve(dispatchInput()), 'already-reserved');
});

test('unique keys retain all scope dimensions and version without delimiter collisions', () => {
  const reserve = createOrderNoticeClaimFixture();
  const variants = [queuedNotice, ...Object.keys(queuedNotice).map(field => ({
    ...queuedNotice, [field]: field === 'version' ? 3 : 'different-test',
  })), { ...queuedNotice, organizationId: 'org|store', storeId: 'test' },
  { ...queuedNotice, organizationId: 'org', storeId: 'store|test' }];
  for (const candidate of variants) {
    const input = dispatchInput({
      candidate, dispatchState: { ...currentState, ...candidate },
      snapshot: { ...presenceSnapshot, ...candidate },
    });
    assert.equal(reserve(input), 'reserved');
    assert.equal(reserve(input), 'already-reserved');
  }
});

function claimDirectory(t) {
  const directory = mkdtempSync(join(tmpdir(), 'notice-claims-test-'));
  t.after(() => rmSync(directory, { recursive:true, force:true }));
  return directory;
}

test('durable reservation survives reopening and is shared between independent connections', t => {
  const directory = claimDirectory(t);
  const open = () => openSyntheticNoticeClaims({ directory, clock:() => 1000 });
  const first = open();
  const second = open();
  try {
    assert.equal(first.reserve(dispatchInput()), 'reserved');
    assert.equal(second.reserve(dispatchInput()), 'already-reserved');
    const candidate = { ...queuedNotice, version:3 };
    assert.equal(second.reserve(dispatchInput({ candidate, dispatchState:{ ...currentState, ...candidate } })), 'reserved');
  } finally {
    second.close();
    first.close();
  }
  const reopened = open();
  try {
    assert.equal(reopened.reserve(dispatchInput()), 'already-reserved');
  } finally {
    reopened.close();
  }
});

test('durable reservation reevaluates from the fixture clock before exposing duplicate status', t => {
  let now = 1020;
  const db = openSyntheticNoticeClaims({ directory:claimDirectory(t), clock:() => now });
  try {
    assert.equal(db.reserve(dispatchInput()), 'state-unverified');
    now = 1000;
    assert.equal(db.reserve(dispatchInput()), 'reserved');
    assert.equal(db.reserve(dispatchInput({ dispatchState:{ ...currentState, consented:false } })), 'channel-ineligible');
    assert.equal(db.reserve(dispatchInput({ snapshot:{ ...presenceSnapshot, sessions:[session()] } })), 'customer-online');
  } finally {
    db.close();
  }
});

test('insertion failure rolls back and leaves the synthetic reference free for retry', t => {
  const directory = claimDirectory(t);
  const ledger = openSyntheticNoticeClaims({ directory, clock:() => 1000 });
  const db = new DatabaseSync(join(directory, 'catalogo-notice-claims-fixture.sqlite'));
  try {
    db.exec("CREATE TRIGGER test_fail BEFORE INSERT ON notice_claims BEGIN SELECT RAISE(ABORT,'TEST_FAILURE'); END");
    assert.throws(() => ledger.reserve(dispatchInput()), /TEST_FAILURE/);
    assert.equal(db.prepare('SELECT count(*) AS count FROM notice_claims').get().count, 0);
    db.exec('DROP TRIGGER test_fail');
    assert.equal(ledger.reserve(dispatchInput()), 'reserved');
  } finally {
    db.close();
    ledger.close();
  }
});

test('existing foreign SQLite files and symlinks are rejected', t => {
  const directory = claimDirectory(t);
  const path = join(directory, 'catalogo-notice-claims-fixture.sqlite');
  const db = new DatabaseSync(path);
  db.exec('CREATE TABLE foreign_table (id INTEGER)');
  db.close();
  assert.throws(() => openSyntheticNoticeClaims({ directory }), /UNRECOGNIZED_FIXTURE_DATABASE/);
  rmSync(path);
  symlinkSync(join(directory, 'missing.sqlite'), path);
  assert.throws(() => openSyntheticNoticeClaims({ directory }), /INVALID_FIXTURE_DATABASE_PATH/);
});

test('independent processes racing for a notice store one claim and suppress it for stale evidence', { timeout:15000 }, async t => {
  const directory = claimDirectory(t);
  openSyntheticNoticeClaims({ directory }).close();
  const moduleUrl = new URL('../domain/order-notice-claim-fixture.mjs', import.meta.url).href;
  const workerScript = `
    import { openSyntheticNoticeClaims } from ${JSON.stringify(moduleUrl)};
    const { directory, now, input } = JSON.parse(process.argv[1]);
    const claims = openSyntheticNoticeClaims({ directory, clock:() => now });
    process.once('message', () => {
      try {
        console.log(JSON.stringify(claims.reserve(input)));
      } finally {
        claims.close();
        process.disconnect();
      }
    });
    process.send('ready');
  `;

  const workers = [1000, 1000, 1020].map(now => {
    const payload = JSON.stringify({ directory, now, input:dispatchInput() });
    const child = spawn(process.execPath, ['--input-type=module', '-e', workerScript, payload], {
      stdio:['ignore', 'pipe', 'pipe', 'ipc'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    const closed = once(child, 'close');
    const ready = Promise.race([
      once(child, 'message').then(([message]) => assert.equal(message, 'ready')),
      closed.then(() => assert.fail(`Worker closed before the reservation barrier: ${stderr}`)),
    ]);
    return { child, ready, closed, output:() => JSON.parse(stdout), error:() => stderr };
  });

  try {
    await Promise.all(workers.map(worker => worker.ready));
    assert.equal(new Set(workers.map(worker => worker.child.pid)).size, 3);
    await Promise.all(workers.map(({ child }) => new Promise((resolve, reject) => {
      child.send('reserve', error => error ? reject(error) : resolve());
    })));
    const exits = await Promise.all(workers.map(worker => worker.closed));
    exits.forEach(([code, signal], index) => {
      assert.equal(signal, null);
      assert.equal(code, 0, workers[index].error());
    });
    const [first, second, stale] = workers.map(worker => worker.output());
    assert.deepEqual([first, second].sort(), ['already-reserved', 'reserved']);
    assert.equal(stale, 'state-unverified');
  } finally {
    for (const { child } of workers) if (child.exitCode === null) child.kill();
    await Promise.allSettled(workers.map(worker => worker.closed));
  }

  const db = new DatabaseSync(join(directory, 'catalogo-notice-claims-fixture.sqlite'), { readOnly:true });
  try {
    assert.equal(db.prepare('SELECT count(*) AS count FROM notice_claims').get().count, 1);
  } finally {
    db.close();
  }
});
