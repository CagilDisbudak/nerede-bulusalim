import { Pool } from "pg";

/** pg ve PGlite'ın ortak yüzü: sorgular ikisinde de aynı. */
export type Db = { query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }> };

// Kilit, aynı anda açılan sunucuların tabloları birlikte kurmaya çalışmasını önler.
export const SCHEMA = `
  SELECT pg_advisory_xact_lock(72110);
  CREATE TABLE IF NOT EXISTS meetings (
    id text PRIMARY KEY,
    expires_at timestamptz NOT NULL,
    ranked_for text,
    ranked jsonb
  );
  ALTER TABLE meetings ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'all';
  ALTER TABLE meetings ADD COLUMN IF NOT EXISTS city text NOT NULL DEFAULT 'istanbul';
  ALTER TABLE meetings ADD COLUMN IF NOT EXISTS day text NOT NULL DEFAULT 'weekday';
  CREATE TABLE IF NOT EXISTS people (
    meeting_id text NOT NULL REFERENCES meetings ON DELETE CASCADE,
    slot smallint NOT NULL,
    key_hash text NOT NULL,
    owner boolean NOT NULL,
    name text NOT NULL,
    lat double precision NOT NULL,
    lon double precision NOT NULL,
    vote text,
    PRIMARY KEY (meeting_id, slot),
    UNIQUE (meeting_id, key_hash)
  );
  ALTER TABLE people ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'car';
  ALTER TABLE people DROP CONSTRAINT IF EXISTS people_slot_check; -- eski sınır 5 kişiydi; sınırı artık ekleme sorgusu koyar
  -- Bir zaman, ona "uyar" diyen en az bir kişi oldukça öneridir; ayrı bir öneri tablosu yok.
  CREATE TABLE IF NOT EXISTS time_votes (
    meeting_id text NOT NULL,
    slot smallint NOT NULL,
    at timestamptz NOT NULL,
    PRIMARY KEY (meeting_id, at, slot),
    FOREIGN KEY (meeting_id, slot) REFERENCES people ON DELETE CASCADE
  );
`;

export class NoDatabase extends Error {}

const shared = globalThis as { bulusalimDb?: Promise<Db> };

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 8000 });
    pool.on("error", (error) => console.error("db:", error.message));
    await pool.query(SCHEMA);
    return pool as unknown as Db;
  }
  // Bilgisayarda kurulum gerektirmeyen Postgres; yayın derlemesine girmez.
  if (process.env.NODE_ENV !== "production") {
    const { PGlite } = await import("@electric-sql/pglite");
    const lite = new PGlite(".data");
    await lite.exec(SCHEMA);
    return lite as unknown as Db;
  }
  throw new NoDatabase("DATABASE_URL tanımlı değil");
}

export function db(): Promise<Db> {
  shared.bulusalimDb ??= connect().catch((error) => {
    shared.bulusalimDb = undefined; // bir sonraki istek yeniden denesin
    throw error;
  });
  return shared.bulusalimDb;
}
