import assert from 'node:assert/strict';
import test from 'node:test';
import { collectSyntheticBlingSnapshot, reconcileBlingSnapshot, refreshBlingStock } from '../domain/bling-sync.mjs';

const scope = {
  organizationId:'org-fixture', storeId:'shop-fixture', connectionId:'connection-fixture',
  companyId:'company-fixture', depositId:'deposit-fixture',
};
const stock = [
  { blingVariantId:'variant-a', sku:'SYN-A', physical:8, virtual:6 },
  { blingVariantId:'variant-b', sku:'SYN-B', physical:2, virtual:0 },
  { blingVariantId:'variant-c', sku:'SYN-C', physical:3, virtual:1 },
];
const links = stock.map(({ blingVariantId, sku }) => ({ localVariantId:sku, blingVariantId, sku }));

function fixture({ items = stock, capturedAt = 1000, transform = page => page } = {}) {
  const requests = [];
  const readPage = async request => {
    requests.push(request);
    const { page, pageSize, captureId } = request;
    assert.equal(captureId, page === 1 ? null : 'capture-fixture');
    for (const [field, value] of Object.entries(scope)) assert.equal(request[field], value);
    const rows = items.slice((page - 1) * pageSize, page * pageSize)
      .map(item => ({ ...scope, ...item, ignoredFixtureField: true }));
    return transform({ ...scope, page, pageSize, captureId:'capture-fixture', capturedAt, total:items.length, rows });
  };
  return { readPage, requests };
}

function collect(reader, options = {}) {
  return collectSyntheticBlingSnapshot({ binding:scope, readPage:reader.readPage, pageSize:2, ...options });
}

test('collects a pinned capture and returns only normalized stock fields', async () => {
  const reader = fixture();
  assert.deepEqual(await collect(reader), { ...scope, capturedAt:1000, complete:true, items:stock });
  assert.deepEqual(reader.requests.map(({page}) => page), [1, 2]);
});

test('accepts an explicit empty capture without clearing linked variants', async () => {
  const reader = fixture({ items:[] });
  const snapshot = await collect(reader);
  assert.deepEqual(snapshot.items, []);
  assert.equal(reader.requests.length, 1);
  assert.throws(() => reconcileBlingSnapshot({ binding:scope, links, snapshot }), /LINKED_VARIANT_MISSING/);
});

test('bounds pagination before fetching another page', async () => {
  const reader = fixture();
  await assert.rejects(collect(reader, { maxPages:1 }), /PAGE_LIMIT_EXCEEDED/);
  assert.equal(reader.requests.length, 1);
  await assert.rejects(collect(reader, { pageSize:0 }), /INVALID_PAGE_LIMIT/);
  assert.equal(reader.requests.length, 1);
});

test('rejects missing rows, repeated page numbers, and changes to capture metadata', async () => {
  for (const [patch, error] of [
    [{ rows:[] }, /INCOMPLETE_PAGE/], [{ page:1 }, /UNEXPECTED_PAGE/],
    [{ total:4 }, /PAGE_CAPTURE_CHANGED/], [{ capturedAt:1001 }, /PAGE_CAPTURE_CHANGED/],
    [{ captureId:'different-fixture' }, /PAGE_CAPTURE_CHANGED/],
  ]) {
    const reader = fixture({ transform:page => page.page === 2 ? { ...page, ...patch } : page });
    await assert.rejects(collect(reader), error);
  }
});

test('rejects every different page and row scope', async () => {
  for (const field of Object.keys(scope)) {
    const foreign = { [field]:'different-fixture' };
    const wrongPage = fixture({ transform:p => p.page === 2 ? { ...p, ...foreign } : p });
    const wrongRow = fixture({ transform:p => p.page === 2 ? { ...p, rows:[{ ...p.rows[0], ...foreign }] } : p });
    await assert.rejects(collect(wrongPage), /SCOPE_MISMATCH/);
    await assert.rejects(collect(wrongRow), /SCOPE_MISMATCH/);
  }
});

test('rejects duplicated IDs or SKU across pages and invalid quantities', async () => {
  for (const [patch, error] of [
    [{ blingVariantId:stock[0].blingVariantId }, /DUPLICATE_VARIANT/],
    [{ sku:stock[0].sku }, /DUPLICATE_VARIANT/], [{ virtual:1.5 }, /INVALID_QUANTITY/],
  ]) {
    const reader = fixture({ transform:p => p.page === 2 ? { ...p, rows:[{ ...p.rows[0], ...patch }] } : p });
    await assert.rejects(collect(reader), error);
  }
});

test('a read failure leaves the previous view intact and a retry applies the full capture', async () => {
  const snapshot = await collect(fixture());
  const previous = reconcileBlingSnapshot({ binding:scope, links, snapshot }).view;
  const original = structuredClone(previous);
  const items = stock.map((item, i) => i === 0 ? { ...item, physical:7, virtual:4 } : item);
  const broken = fixture({ items, capturedAt:2000, transform:p => {
    if (p.page === 2) throw new Error('FIXTURE_UNAVAILABLE');
    return p;
  }});
  const refresh = reader => refreshBlingStock({ binding:scope, links, previous,
    readSnapshot:binding => collect(reader, { binding }) });
  await assert.rejects(refresh(broken), /FIXTURE_UNAVAILABLE/);
  assert.deepEqual(previous, original);
  const result = await refresh(fixture({ items, capturedAt:2000 }));
  assert.equal(result.status, 'applied');
  assert.equal(result.view.rows[0].externalAvailable, 4);
  assert.deepEqual(previous, original);
});
