// Dedicated, local SQLite fixture. Pass only synthetic server-side records and clocks.
import { lstatSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { evaluateOrderNotice, orderNoticeClaimKey } from './order-presence.mjs';

const applicationId = 0x434e434c;

function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function openSyntheticNoticeClaims({ directory, clock = Date.now }) {
  if (typeof directory !== 'string' || !isAbsolute(directory)
    || typeof clock !== 'function' || !lstatSync(directory, { throwIfNoEntry:false })?.isDirectory()) {
    throw new Error('INVALID_FIXTURE_CONFIGURATION');
  }
  const file = join(directory, 'catalogo-notice-claims-fixture.sqlite');
  const info = lstatSync(file, { throwIfNoEntry:false });
  if (info && !info.isFile()) throw new Error('INVALID_FIXTURE_DATABASE_PATH');

  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA synchronous = FULL');
    transaction(db, () => {
      const id = db.prepare('PRAGMA application_id').get().application_id;
      const version = db.prepare('PRAGMA user_version').get().user_version;
      const objects = db.prepare("SELECT count(*) AS count FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'").get().count;
      if (id === 0 && version === 0 && objects === 0) {
        db.exec(`
          CREATE TABLE notice_claims (reference_key TEXT PRIMARY KEY NOT NULL) STRICT;
          PRAGMA application_id = ${applicationId};
          PRAGMA user_version = 1;
        `);
      } else if (id !== applicationId || version !== 1) {
        throw new Error('UNRECOGNIZED_FIXTURE_DATABASE');
      }
    });
    const insert = db.prepare('INSERT INTO notice_claims(reference_key) VALUES (?) ON CONFLICT(reference_key) DO NOTHING');

    return {
      reserve(input) {
        return transaction(db, () => {
          const eligibility = evaluateOrderNotice({ ...input, now:clock() });
          if (eligibility !== 'eligible') return eligibility;

          const change = insert.run(orderNoticeClaimKey(input.candidate));
          return change.changes === 1 ? 'reserved' : 'already-reserved';
        });
      },
      close: () => db.close(),
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
