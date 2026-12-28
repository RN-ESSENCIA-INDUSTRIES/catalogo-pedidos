import { createHmac } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileBlingSnapshot, refreshBlingStock, verifiedBlingRefreshEvent } from '../domain/bling-sync.mjs';

const binding = { organizationId:'org-test', storeId:'store-test', connectionId:'connection-test',
  companyId:'company-test', depositId:'deposit-test' };
const links = [
  { localVariantId:'dress-test-a-m', blingVariantId:'variant-test-1', sku:'SYN-A-M' },
  { localVariantId:'dress-test-a-p', blingVariantId:'variant-test-2', sku:'SYN-A-P' },
];
function snapshot(overrides = {}) {
  return { ...binding, capturedAt:1000, complete:true, items:[
    { blingVariantId:'variant-test-1', sku:'SYN-A-M', physical:8, virtual:6 },
    { blingVariantId:'variant-test-2', sku:'SYN-A-P', physical:2, virtual:0 },
    { blingVariantId:'variant-test-new', sku:'SYN-NEW', physical:3, virtual:3 },
  ], ...overrides };
}
function reconcile(candidate, previous = null, map = links) {
  return reconcileBlingSnapshot({ binding, links:map, snapshot:candidate, previous });
}

test('preserves physical and virtual quantities and flags unmapped variants without auto-creation', () => {
  const result = reconcile(snapshot());
  assert.equal(result.status, 'applied');
  assert.deepEqual(result.view.rows.map(r=>[r.localVariantId,r.physical,r.virtual,r.externalAvailable]),
    [['dress-test-a-m',8,6,6],['dress-test-a-p',2,0,0]]);
  assert.deepEqual(result.view.unmappedBlingVariantIds,['variant-test-new']);
});

test('automatic refresh via a synthetic read adapter replaces the previous complete snapshot', async () => {
  const previous = reconcile(snapshot()).view;
  const changed = snapshot({ capturedAt:2000 });
  changed.items[0].physical=7; changed.items[0].virtual=4;
  const result = await refreshBlingStock({ binding,links,previous,
    readSnapshot:async request => { assert.deepEqual(request,binding); return changed; } });
  assert.equal(result.status,'applied');
  assert.equal(result.view.rows[0].externalAvailable,4);
  assert.equal(previous.rows[0].externalAvailable,6);
});

test('rejects every scope mismatch, including account, company, store and deposit', () => {
  for(const field of Object.keys(binding)){
    assert.throws(()=>reconcile(snapshot({ [field]:'different-test' })),/SCOPE_MISMATCH/);
  }
});

test('missing or incomplete records never clear stock', () => {
  const previous = reconcile(snapshot()).view;
  assert.throws(()=>reconcile(snapshot({complete:false,capturedAt:2000}),previous),/INCOMPLETE_SNAPSHOT/);
  assert.throws(()=>reconcile(snapshot({capturedAt:2000,items:snapshot().items.slice(0,1)}),previous),/LINKED_VARIANT_MISSING/);
  assert.equal(previous.rows[1].physical,2);
});

test('rejects SKU conflicts, duplicate mappings and duplicate snapshots of the same variant', () => {
  const changed=snapshot(); changed.items[0].sku='OTHER-TEST';
  assert.throws(()=>reconcile(changed),/SKU_MISMATCH/);
  assert.throws(()=>reconcile(snapshot(),null,[...links,links[0]]),/DUPLICATE_LINK/);
  const duplicate=snapshot(); duplicate.items.push(duplicate.items[0]);
  assert.throws(()=>reconcile(duplicate),/DUPLICATE_VARIANT/);
});

test('negative quantities remain visible as discrepancies rather than availability', () => {
  const changed=snapshot(); changed.items[0].physical=-2; changed.items[0].virtual=-3;
  const row=reconcile(changed).view.rows[0];
  assert.equal(row.physical,-2); assert.equal(row.virtual,-3);
  assert.equal(row.externalAvailable,0); assert.equal(row.discrepancy,true);
  changed.items[0].physical=1.5;
  assert.throws(()=>reconcile(changed),/INVALID_QUANTITY/);
});

test('duplicate snapshots are idempotent; stale updates and timestamp collisions cannot overwrite', () => {
  const previous=reconcile(snapshot()).view;
  assert.equal(reconcile(snapshot(),previous).status,'unchanged');
  assert.equal(reconcile(snapshot({capturedAt:999}),previous).status,'stale');
  const collision=snapshot(); collision.items[0].virtual=1;
  assert.throws(()=>reconcile(collision,previous),/SNAPSHOT_VERSION_COLLISION/);
});

test('adapter failure does not manufacture stock or mutate the last view', async () => {
  const previous=reconcile(snapshot()).view;
  await assert.rejects(refreshBlingStock({binding,links,previous,
    readSnapshot:async()=>{throw new Error('SYNTHETIC_RATE_LIMIT');}}),/SYNTHETIC_RATE_LIMIT/);
  assert.equal(previous.rows[0].externalAvailable,6);
});

const secret='fixture-only-not-a-real-secret';
function webhook(eventOverrides = {}){
  const rawBody=JSON.stringify({eventId:'event-test',companyId:binding.companyId,event:'virtual_stock.updated',...eventOverrides});
  const signature='sha256='+createHmac('sha256',secret).update(rawBody).digest('hex');
  return {rawBody,signature,secret,binding};
}

test('authenticated stock/product notifications request a read; order and payment operations are excluded', () => {
  for(const event of ['stock.updated','virtual_stock.updated','product.updated','product.deleted']){
    assert.deepEqual(verifiedBlingRefreshEvent(webhook({event})),{eventId:'event-test',refreshRequired:true});
  }
  assert.equal(verifiedBlingRefreshEvent(webhook({event:'order.updated'})).refreshRequired,false);
});

test('rejects tampered signatures and authenticated events for another company', () => {
  const message=webhook();
  assert.throws(()=>verifiedBlingRefreshEvent({...message,rawBody:message.rawBody+' '}),/INVALID_SIGNATURE/);
  assert.throws(()=>verifiedBlingRefreshEvent({...message,signature:'sha256='+ '0'.repeat(64)}),/INVALID_SIGNATURE/);
  assert.throws(()=>verifiedBlingRefreshEvent(webhook({companyId:'other-company-test'})),/COMPANY_MISMATCH/);
});
