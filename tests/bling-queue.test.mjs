import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openSyntheticBlingQueue } from '../domain/bling-queue-fixture.mjs';
import { collectSyntheticBlingSnapshot } from '../domain/bling-sync.mjs';

const scope = { organizationId:'org-fixture', storeId:'store-fixture', connectionId:'connection-fixture',
  companyId:'company-fixture', depositId:'deposit-fixture' };
const variants = [
  { blingVariantId:'variant-a', sku:'SYN-A', physical:8, virtual:5 },
  { blingVariantId:'variant-b', sku:'SYN-B', physical:3, virtual:2 },
];
const links = variants.map(({ blingVariantId, sku }) => ({ localVariantId:sku, blingVariantId, sku }));
const secret = 'fixture-signature-key-no-real-credentials';

function signed(eventId, binding = scope, event = 'stock.updated') {
  const rawBody = JSON.stringify({ eventId, companyId:binding.companyId, event, marker:'fixture-body-not-stored' });
  const signature = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
  return { rawBody, signature, secret };
}

function capture(binding, capturedAt, { virtual = 5, failSecond = false } = {}) {
  return collectSyntheticBlingSnapshot({ binding, pageSize:1, readPage:async ({page,pageSize}) => {
    if (failSecond && page === 2) throw new Error('fixture-adapter-detail');
    return { ...binding, page, pageSize, captureId:'capture-fixture', capturedAt, total:variants.length,
      rows:[{ ...binding, ...variants[page - 1], virtual }] };
  } });
}

function setup(t) {
  const directory = mkdtempSync(join(tmpdir(),'catalogo-queue-fixture-'));
  const handles = new Set();
  let time = 1000;
  function open(overrides = {}) {
    const queue = openSyntheticBlingQueue({ directory, binding:scope, links, clock:() => time,
      leaseMs:100, retryMs:50, staleMs:200, readSnapshot:binding => capture(binding,time), ...overrides });
    handles.add(queue);
    return queue;
  }
  function close(queue) { queue.close(); handles.delete(queue); }
  t.after(() => {
    for (const queue of handles) queue.close();
    rmSync(directory, {recursive:true,force:true});
  });
  return { open, close, directory, time:() => time, tick(value) { time = value; } };
}

test('pending and completed events survive reopening; a duplicate never triggers another read', async t => {
  const {open,close,directory}=setup(t);
  let reads=0;
  const readSnapshot=binding=>{ reads++; return capture(binding,1000); };
  const event=signed('durable-fixture-1');
  let q=open({readSnapshot});
  assert.equal(q.status().phase,'never_synced');
  assert.equal(q.enqueueSignedEvent(event).status,'queued');
  assert.equal(q.enqueueSignedEvent(event).status,'duplicate');
  close(q);
  q=open({readSnapshot});
  assert.equal(q.status().pendingCount,1);
  assert.equal((await q.processNext()).status,'completed');
  close(q);
  q=open({readSnapshot});
  assert.equal(q.status().phase,'updated');
  assert.equal(q.enqueueSignedEvent(event).status,'duplicate');
  assert.equal((await q.processNext()).status,'idle');
  assert.equal(reads,1);
  close(q);
  const bytes=readFileSync(join(directory,'catalogo-bling-fixture.sqlite'));
  assert.equal(bytes.includes(secret),false);
  assert.equal(bytes.includes('fixture-body-not-stored'),false);
});

test('verifies signature and company and ignores events unrelated to stock refresh', t => {
  const q=setup(t).open();
  const event=signed('rejected-fixture');
  assert.throws(()=>q.enqueueSignedEvent({...event,rawBody:event.rawBody+' '}),/INVALID_SIGNATURE/);
  assert.throws(()=>q.enqueueSignedEvent(signed('foreign-fixture',{...scope,companyId:'foreign-company'})),/COMPANY_MISMATCH/);
  assert.equal(q.enqueueSignedEvent(signed('order-fixture',scope,'order.updated')).status,'ignored');
  assert.equal(q.status().pendingCount,0);
});

test('scope separation applies to the inbox and view in each of the five dimensions', async t => {
  const {open}=setup(t);
  const first=open();
  first.enqueueSignedEvent(signed('same-event'));
  await first.processNext();
  for (const field of Object.keys(scope)) {
    const binding={...scope,[field]:'separate-'+field};
    const second=open({binding,readSnapshot:received=>{
      assert.deepEqual(received,binding);
      return capture(received,1000,{virtual:2});
    }});
    assert.equal(second.status().diagnosticView,null);
    assert.equal(second.enqueueSignedEvent(signed('same-event',binding)).status,'queued');
    assert.equal((await second.processNext()).status,'completed');
    assert.equal(second.status().diagnosticView[field],binding[field]);
    assert.equal(second.status().diagnosticView.rows[0].virtual,2);
    assert.equal(first.status().diagnosticView.rows[0].virtual,5);
  }
});

test('wrong scope from the read adapter is rejected without publishing a view', async t => {
  const q=setup(t).open({readSnapshot:()=>capture({...scope,depositId:'foreign-deposit'},1000)});
  q.enqueueSignedEvent(signed('foreign-capture'));
  assert.deepEqual(await q.processNext(),{status:'retry',error:'READ_FAILED'});
  assert.equal(q.status().diagnosticView,null);
  assert.equal(q.status().pendingCount,1);
});

test('intermediate page failure preserves the view and persisted delay; successful retry clears the error', async t => {
  const {open,close,tick,time}=setup(t);
  let failSecond=false;
  const readSnapshot=binding=>capture(binding,time(),{failSecond,virtual:time()===1000?5:2});
  let q=open({readSnapshot});
  q.enqueueSignedEvent(signed('initial-fixture'));
  await q.processNext();
  const previous=q.status().diagnosticView;
  tick(1100); failSecond=true;
  q.enqueueSignedEvent(signed('retry-fixture'));
  assert.deepEqual(await q.processNext(),{status:'retry',error:'READ_FAILED'});
  assert.deepEqual(q.status().diagnosticView,previous);
  assert.equal(q.status().lastSuccessAt,1000);
  assert.equal(q.status().lastAttemptAt,1100);
  close(q);
  q=open({readSnapshot}); failSecond=false;
  assert.equal(q.status().phase,'error');
  tick(1149);
  assert.equal((await q.processNext()).status,'idle');
  tick(1150);
  assert.equal((await q.processNext()).status,'completed');
  assert.equal(q.status().lastError,null);
  assert.equal(q.status().diagnosticView.rows[0].virtual,2);
});

test('older and future captures cannot acknowledge an event or replace the last success', async t => {
  const {open,tick}=setup(t);
  let capturedAt=1000;
  const q=open({readSnapshot:binding=>capture(binding,capturedAt)});
  q.enqueueSignedEvent(signed('initial-fixture'));
  await q.processNext();
  const previous=q.status().diagnosticView;
  tick(1100); capturedAt=999;
  q.enqueueSignedEvent(signed('date-fixture'));
  assert.deepEqual(await q.processNext(),{status:'retry',error:'STALE_CAPTURE'});
  tick(1150); capturedAt=1151;
  assert.deepEqual(await q.processNext(),{status:'retry',error:'FUTURE_CAPTURE'});
  assert.deepEqual(q.status().diagnosticView,previous);
  assert.equal(q.status().pendingCount,1);
});

test('a second worker waits for a live lease and fences a late result after expiry', async t => {
  const {open,tick}=setup(t);
  let release;
  const ready=new Promise(resolve=>{release=resolve;});
  const first=open({readSnapshot:async binding=>{await ready; return capture(binding,1000);}});
  const second=open({readSnapshot:binding=>capture(binding,1100,{virtual:1})});
  first.enqueueSignedEvent(signed('lease-fixture'));
  const running=first.processNext();
  assert.equal(second.status().phase,'syncing');
  assert.equal((await second.processNext()).status,'busy');
  tick(1100);
  assert.equal((await second.processNext()).status,'completed');
  release();
  assert.equal((await running).status,'lease_lost');
  assert.equal(first.status().capturedAt,1100);
  assert.equal(first.status().diagnosticView.rows[0].virtual,1);
  assert.equal(first.status().pendingCount,0);
});

test('a later event remains pending during a separate refresh and capture age drives staleness', async t => {
  const {open,tick}=setup(t);
  let release;
  const ready=new Promise(resolve=>{release=resolve;});
  const q=open({readSnapshot:async binding=>{await ready; return capture(binding,950);}});
  q.enqueueSignedEvent(signed('first-fixture'));
  const running=q.processNext();
  q.enqueueSignedEvent(signed('second-fixture'));
  release();
  await running;
  assert.equal(q.status().phase,'pending');
  assert.equal(q.status().pendingCount,1);
  assert.deepEqual(await q.processNext(),{status:'completed',reconciliation:'unchanged'});
  assert.equal(q.status().capturedAt,950);
  assert.equal(q.status().lastSuccessAt,1000);
  assert.equal(q.status().phase,'updated');
  tick(1150);
  assert.equal(q.status().phase,'stale');
});

test('reopening the same scope with different fixture variant links fails closed', t => {
  const {open}=setup(t);
  open();
  assert.throws(()=>open({links:links.slice(1)}),/FIXTURE_MAPPING_CHANGED/);
});
