import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcileBlingReservations, reconcileBlingSnapshot } from '../domain/bling-sync.mjs';

const binding = {
  organizationId: 'org-test', storeId: 'store-test', connectionId: 'connection-test',
  companyId: 'company-test', depositId: 'deposit-test',
};
const capturedAt = 1_000;
const now = 1_050;
const links = [
  { localVariantId: 'dress-test-m', blingVariantId: 'variant-test-m', sku: 'SYN-M' },
  { localVariantId: 'dress-test-p', blingVariantId: 'variant-test-p', sku: 'SYN-P' },
];

function fixture() {
  const view = reconcileBlingSnapshot({
    binding, links,
    snapshot: { ...binding, capturedAt, complete: true, items: links.map(link => ({
      blingVariantId: link.blingVariantId, sku: link.sku, physical: 12, virtual: 10,
    })) },
  }).view;
  return {
    binding, view, now, maxAgeMs: 100,
    reservations: { ...binding, asOf: now, complete: true, rows: [
      { reservationId: 'res-test-a', localVariantId: 'dress-test-m', quantity: 3 },
      { reservationId: 'res-test-b', localVariantId: 'dress-test-p', quantity: 2 },
    ] },
    coverage: { ...binding, capturedAt, complete: true, rows: [
      { reservationId: 'res-test-a', blingVariantId: 'variant-test-m', reflectedQuantity: 2, evidenceId: 'coverage-test-a' },
      { reservationId: 'res-test-b', blingVariantId: 'variant-test-p', reflectedQuantity: 0, evidenceId: null },
    ] },
  };
}

test('subtracts only the unreflected portion and preserves input stock across retries', () => {
  const input = fixture();
  const before = structuredClone(input);
  const result = reconcileBlingReservations(input);
  assert.deepEqual(result.rows.map(row => [
    row.localVariantId, row.physical, row.virtual, row.reflected, row.pending,
    row.diagnosticAvailable, row.shortfall, row.status,
  ]), [
    ['dress-test-m', 12, 10, 2, 1, 9, 0, 'reconciled'],
    ['dress-test-p', 12, 10, 0, 2, 8, 0, 'reconciled'],
  ]);
  assert.deepEqual(reconcileBlingReservations(input), result);
  assert.deepEqual(input, before);
});

test('does not deduct a fully reflected reservation and includes verified empty ledgers', () => {
  const input = fixture();
  input.coverage.rows[0].reflectedQuantity = 3;
  input.reservations.rows.pop();
  input.coverage.rows.pop();
  const { rows } = reconcileBlingReservations(input);
  assert.deepEqual(rows.map(row => [row.reflected, row.pending, row.diagnosticAvailable]), [[3, 0, 10], [0, 0, 10]]);
});

test('combines reservations by variant and reports a shortfall without negative availability', () => {
  const input = fixture();
  input.reservations.rows.push({ reservationId: 'res-test-c', localVariantId: 'dress-test-m', quantity: 12 });
  input.coverage.rows.push({ reservationId: 'res-test-c', blingVariantId: 'variant-test-m', reflectedQuantity: 0, evidenceId: null });
  const [row] = reconcileBlingReservations(input).rows;
  assert.deepEqual([row.pending, row.diagnosticAvailable, row.shortfall], [13, 0, 3]);
});

test('missing evidence is unknown for the affected variant, not confirmed zero coverage', () => {
  const input = fixture();
  input.coverage.rows.shift();
  const [unknown, clear] = reconcileBlingReservations(input).rows;
  assert.deepEqual([unknown.status, unknown.diagnosticAvailable, unknown.pending, unknown.shortfall],
    ['coverage-unknown', null, null, null]);
  assert.equal(clear.diagnosticAvailable, 8);
});

test('partial sources, old or future captures and negative stock cannot give confirmed availability', () => {
  for (const key of ['reservations', 'coverage']) {
    const input = fixture();
    input[key].complete = false;
    assert.ok(reconcileBlingReservations(input).rows.every(row =>
      row.diagnosticAvailable === null && row.status === 'incomplete'));
  }
  const stale = fixture();
  stale.maxAgeMs = 49;
  assert.equal(reconcileBlingReservations(stale).rows[0].status, 'stale');
  assert.equal(reconcileBlingReservations(stale).rows[0].diagnosticAvailable, null);
  stale.coverage.capturedAt = stale.view.capturedAt = stale.now + 1;
  assert.throws(() => reconcileBlingReservations(stale), /INVALID_CAPTURE_TIME/);
  for (const balance of ['physical', 'virtual']) {
    const input = fixture();
    input.view.rows[0][balance] = -1;
    const [row] = reconcileBlingReservations(input).rows;
    assert.deepEqual([row[balance], row.status, row.diagnosticAvailable], [-1, 'stock-discrepancy', null]);
  }
});

test('rejects every cross-scope variant view, reservation ledger and coverage read', () => {
  for (const key of ['view', 'reservations', 'coverage']) {
    for (const field of Object.keys(binding)) {
      const input = fixture();
      input[key][field] = 'other-test';
      assert.throws(() => reconcileBlingReservations(input), /SCOPE_MISMATCH/);
    }
  }
});

test('rejects coverage from other captures, outdated ledgers and contradictory quantities or linkage', () => {
  for (const [modify, error] of [
    [input => { input.coverage.capturedAt--; }, /COVERAGE_CAPTURE_MISMATCH/],
    [input => { input.reservations.asOf--; }, /RESERVATION_TIME_MISMATCH/],
    [input => { input.coverage.rows[0].reflectedQuantity = 4; }, /INVALID_COVERAGE_QUANTITY/],
    [input => { input.coverage.rows[0].blingVariantId = 'variant-test-p'; }, /COVERAGE_VARIANT_MISMATCH/],
    [input => { input.coverage.rows[0].reservationId = 'res-other'; }, /UNKNOWN_RESERVATION/],
    [input => { input.reservations.rows[0].localVariantId = 'dress-other'; }, /UNKNOWN_VARIANT/],
    [input => { input.reservations.rows[0].quantity = 1.5; }, /INVALID_RESERVATION/],
    [input => { input.coverage.rows[0].evidenceId = null; }, /INVALID_COVERAGE_EVIDENCE/],
  ]) {
    const input = fixture();
    modify(input);
    assert.throws(() => reconcileBlingReservations(input), error);
  }
});

test('rejects duplicate claims and unsafe integer totals', () => {
  for (const [modify, error] of [
    [input => input.reservations.rows.push(input.reservations.rows[0]), /DUPLICATE_RESERVATION/],
    [input => input.coverage.rows.push(input.coverage.rows[0]), /DUPLICATE_COVERAGE/],
    [input => Object.assign(input.coverage.rows[1], { reflectedQuantity: 1, evidenceId: 'coverage-test-a' }), /DUPLICATE_COVERAGE_EVIDENCE/],
    [input => input.view.rows.push(input.view.rows[0]), /DUPLICATE_VIEW_VARIANT/],
    [input => {
      input.reservations.rows[0].quantity = Number.MAX_SAFE_INTEGER;
      input.reservations.rows[1].quantity = 5;
      input.reservations.rows[1].localVariantId = 'dress-test-m';
      input.coverage.rows[1].blingVariantId = 'variant-test-m';
    }, /RESERVATION_TOTAL_OVERFLOW/],
  ]) {
    const input = fixture();
    modify(input);
    assert.throws(() => reconcileBlingReservations(input), error);
  }
});
