import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyOrderPresence } from '../domain/order-presence.mjs';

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
