// Server-side reference contract. All inputs are normalized synthetic fixtures until a real
// read-only connector is approved. This module does not contain URLs, credentials or network I/O.
import { createHmac, timingSafeEqual } from 'node:crypto';

const scopeFields = ['organizationId', 'storeId', 'connectionId', 'companyId', 'depositId'];
const refreshEvents = new Set([
  'product.created', 'product.updated', 'product.deleted',
  'stock.created', 'stock.updated', 'stock.deleted', 'virtual_stock.updated',
]);

function require(condition, message) {
  if (!condition) throw new Error(message);
}

function validId(value) {
  return typeof value === 'string' && value.length > 0 && value === value.trim();
}

function requireScope(binding, candidate) {
  require(binding && candidate, 'MISSING_SCOPE');
  for (const field of scopeFields) {
    require(validId(binding[field]) && candidate[field] === binding[field], 'SCOPE_MISMATCH');
  }
}

function validQuantity(value) {
  // Negative stock is retained as a discrepancy. Garment pieces must be integers.
  return Number.isSafeInteger(value);
}

function validTime(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function reconcileBlingSnapshot({ binding, links, previous = null, snapshot }) {
  requireScope(binding, snapshot);
  require(snapshot.complete === true && Array.isArray(snapshot.items), 'INCOMPLETE_SNAPSHOT');
  require(validTime(snapshot.capturedAt), 'INVALID_CAPTURE_TIME');
  require(Array.isArray(links), 'INVALID_LINKS');

  if (previous !== null) {
    requireScope(binding, previous);
    require(validTime(previous.capturedAt) && Array.isArray(previous.rows), 'INVALID_PREVIOUS');
    // A delayed event or older read cannot overwrite a newer complete snapshot.
    if (snapshot.capturedAt < previous.capturedAt) {
      return { status: 'stale', view: previous };
    }
  }

  const byBlingId = new Map();
  const observedSkus = new Set();
  for (const item of snapshot.items) {
    require(validId(item?.blingVariantId) && validId(item.sku), 'INVALID_VARIANT');
    require(validQuantity(item.physical) && validQuantity(item.virtual), 'INVALID_QUANTITY');
    require(!byBlingId.has(item.blingVariantId) && !observedSkus.has(item.sku), 'DUPLICATE_VARIANT');
    byBlingId.set(item.blingVariantId, item);
    observedSkus.add(item.sku);
  }

  const linkedIds = new Set(), localIds = new Set();
  const rows = links.map(link => {
    require(validId(link?.localVariantId) && validId(link.blingVariantId) && validId(link.sku), 'INVALID_LINK');
    require(!linkedIds.has(link.blingVariantId) && !localIds.has(link.localVariantId), 'DUPLICATE_LINK');
    linkedIds.add(link.blingVariantId);
    localIds.add(link.localVariantId);
    const item = byBlingId.get(link.blingVariantId);
    // A missing variant is never interpreted as zero or removed.
    require(item, 'LINKED_VARIANT_MISSING');
    require(item.sku === link.sku, 'SKU_MISMATCH');
    return {
      localVariantId: link.localVariantId, blingVariantId: link.blingVariantId, sku: link.sku,
      physical: item.physical, virtual: item.virtual,
      externalAvailable: Math.max(0, item.virtual),
      discrepancy: item.physical < 0 || item.virtual < 0,
    };
  }).sort((a,b) => a.localVariantId < b.localVariantId ? -1 : a.localVariantId > b.localVariantId ? 1 : 0);
  const unmappedBlingVariantIds = [...byBlingId.keys()].filter(id => !linkedIds.has(id)).sort();
  const view = {
    ...Object.fromEntries(scopeFields.map(field => [field,binding[field]])),
    capturedAt: snapshot.capturedAt,
    rows,
    unmappedBlingVariantIds,
  };
  if (previous && previous.capturedAt === view.capturedAt) {
    require(JSON.stringify(previous) === JSON.stringify(view), 'SNAPSHOT_VERSION_COLLISION');
    return { status: 'unchanged', view: previous };
  }
  return { status: 'applied', view };
}

// A future server supplies a scoped read adapter. No Bling access is performed here.
export async function refreshBlingStock({ binding, links, previous = null, readSnapshot }) {
  requireScope(binding, binding);
  require(typeof readSnapshot === 'function', 'MISSING_READ_ADAPTER');
  const scopedRequest = Object.fromEntries(scopeFields.map(field => [field, binding[field]]));
  const snapshot = await readSnapshot(scopedRequest);
  return reconcileBlingSnapshot({ binding, links, previous, snapshot });
}

// Authenticate the exact bytes; an event is only a signal to reread a complete stock snapshot.
// The production secret must be selected by trusted server routing and kept outside this module.
export function verifiedBlingRefreshEvent({ rawBody, signature, secret, binding }) {
  requireScope(binding, binding);
  require((typeof rawBody === 'string' || Buffer.isBuffer(rawBody)) &&
    typeof secret === 'string' && secret.length > 0, 'INVALID_WEBHOOK_CONTEXT');
  require(typeof signature === 'string' && /^sha256=[a-f0-9]{64}$/.test(signature), 'INVALID_SIGNATURE');
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const received = Buffer.from(signature.slice(7), 'hex');
  require(timingSafeEqual(expected, received), 'INVALID_SIGNATURE');
  const event = JSON.parse(rawBody.toString());
  require(event && String(event.companyId) === binding.companyId, 'COMPANY_MISMATCH');
  require(validId(event.eventId), 'INVALID_EVENT_ID');
  return {
    eventId: event.eventId,
    refreshRequired: refreshEvents.has(event.event),
  };
}

// The page reader serves a pinned synthetic fixture. Page metadata is a local contract.
export async function collectSyntheticBlingSnapshot({ binding, readPage, pageSize = 100, maxPages = 100 }) {
  requireScope(binding, binding);
  require(typeof readPage === 'function', 'MISSING_PAGE_READER');
  require([pageSize, maxPages].every(value => Number.isSafeInteger(value) && value >= 1 && value <= 100),
    'INVALID_PAGE_LIMIT');
  const scope = Object.fromEntries(scopeFields.map(field => [field, binding[field]]));
  const items = [], ids = new Set(), skus = new Set();
  let capture;
  let pageCount = 1;

  for (let page = 1; page <= pageCount; page++) {
    const result = await readPage({ ...scope, page, pageSize, captureId: capture?.captureId ?? null });
    requireScope(scope, result);
    const { captureId, capturedAt, total, rows } = result;
    require(result.page === page && result.pageSize === pageSize, 'UNEXPECTED_PAGE');
    require(validId(captureId) && validTime(capturedAt) && validTime(total), 'INVALID_PAGE_METADATA');
    if (!capture) {
      capture = { captureId, capturedAt, total };
      pageCount = Math.max(1, Math.ceil(total / pageSize));
      require(pageCount <= maxPages, 'PAGE_LIMIT_EXCEEDED');
    }
    require(captureId === capture.captureId && capturedAt === capture.capturedAt && total === capture.total,
      'PAGE_CAPTURE_CHANGED');
    const expected = Math.min(pageSize, total - (page - 1) * pageSize);
    require(Array.isArray(rows) && rows.length === expected, 'INCOMPLETE_PAGE');

    for (const row of rows) {
      requireScope(scope, row);
      const { blingVariantId, sku, physical, virtual } = row;
      require(validId(blingVariantId) && validId(sku), 'INVALID_VARIANT');
      require(validQuantity(physical) && validQuantity(virtual), 'INVALID_QUANTITY');
      require(!ids.has(blingVariantId) && !skus.has(sku), 'DUPLICATE_VARIANT');
      ids.add(blingVariantId);
      skus.add(sku);
      items.push({ blingVariantId, sku, physical, virtual });
    }
  }
  return { ...scope, capturedAt: capture.capturedAt, complete: true, items };
}
