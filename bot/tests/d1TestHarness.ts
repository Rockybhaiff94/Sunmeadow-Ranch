import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { D1Like, D1PreparedLike, D1ResultLike } from '../../cloudflare/d1Types';
import { inspectV2Components } from '../src/ui/v2';
import type { V2MessageComponent } from '../src/types';

function toSqlInputs(values: unknown[]): SQLInputValue[] {
  return values.map((v) => {
    if (v === undefined || v === null) return null;
    if (v instanceof Uint8Array || v instanceof ArrayBuffer) {
      return v instanceof Uint8Array ? v : new Uint8Array(v);
    }
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'bigint') return v;
    return String(v);
  });
}

class SqliteD1Prepared implements D1PreparedLike {
  private readonly rawDb: DatabaseSync;
  private readonly sql: string;
  private readonly params: unknown[];

  constructor(rawDb: DatabaseSync, sql: string, params: unknown[] = []) {
    this.rawDb = rawDb;
    this.sql = sql;
    this.params = params;
  }

  bind(...values: unknown[]): D1PreparedLike {
    return new SqliteD1Prepared(this.rawDb, this.sql, values);
  }

  private execQuery<T>(mode: 'first' | 'all' | 'run'): T | D1ResultLike<T> | null {
    const stmt = this.rawDb.prepare(this.sql);
    const args = toSqlInputs(this.params);
    if (mode === 'first') {
      const row = stmt.get(...args) as T | undefined;
      return row ? ({ ...row } as T) : null;
    }
    if (mode === 'all') {
      const rows = (stmt.all(...args) as T[]).map((r) => ({ ...r }));
      return {
        results: rows,
        success: true,
        meta: { changes: 0, duration: 0 },
      };
    }
    const res = stmt.run(...args);
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(res.changes ?? 0),
        duration: 0,
        last_row_id: Number(res.lastInsertRowid ?? 0),
      },
    };
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const row = this.execQuery<Record<string, unknown>>('first') as Record<string, unknown> | null;
    if (!row) return null;
    if (column) return (row[column] as T) ?? null;
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
    return this.execQuery<T>('all') as D1ResultLike<T>;
  }

  async run<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
    const trimmed = this.sql.trim();
    if (/^SELECT\b/i.test(trimmed) || /\bRETURNING\b/i.test(trimmed)) {
      const stmt = this.rawDb.prepare(this.sql);
      const rows = (stmt.all(...toSqlInputs(this.params)) as T[]).map((r) => ({ ...r }));
      return {
        results: rows,
        success: true,
        meta: { changes: rows.length, duration: 0 },
      };
    }
    return this.execQuery<T>('run') as D1ResultLike<T>;
  }

  /** Internal helper called inside batch() */
  _executeSync(): D1ResultLike<Record<string, unknown>> {
    const trimmed = this.sql.trim();
    const stmt = this.rawDb.prepare(this.sql);
    const args = toSqlInputs(this.params);
    if (/^SELECT\b/i.test(trimmed) || /\bRETURNING\b/i.test(trimmed)) {
      const rows = (stmt.all(...args) as Record<string, unknown>[]).map((r) => ({ ...r }));
      return { results: rows, success: true, meta: { changes: rows.length, duration: 0 } };
    }
    const res = stmt.run(...args);
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(res.changes ?? 0),
        duration: 0,
        last_row_id: Number(res.lastInsertRowid ?? 0),
      },
    };
  }
}

export class TestD1Database implements D1Like {
  public readonly raw: DatabaseSync;

  constructor() {
    this.raw = new DatabaseSync(':memory:');
    this.raw.exec('PRAGMA foreign_keys = ON;');
  }

  prepare(sql: string): D1PreparedLike {
    return new SqliteD1Prepared(this.raw, sql);
  }

  async batch<T = unknown>(statements: D1PreparedLike[]): Promise<D1ResultLike<T>[]> {
    this.raw.exec('BEGIN IMMEDIATE');
    try {
      const out: D1ResultLike<T>[] = [];
      for (const s of statements) {
        out.push((s as SqliteD1Prepared)._executeSync() as D1ResultLike<T>);
      }
      this.raw.exec('COMMIT');
      return out;
    } catch (err) {
      this.raw.exec('ROLLBACK');
      throw err;
    }
  }

  exec(sql: string): void {
    this.raw.exec(sql);
  }

  close(): void {
    this.raw.close();
  }
}

const MIGRATIONS_DIR = resolve(process.cwd(), 'cloudflare/migrations');

export function applyMigrationFiles(db: TestD1Database, filenames: string[]): void {
  for (const name of filenames) {
    const sql = readFileSync(resolve(MIGRATIONS_DIR, name), 'utf8');
    db.exec(sql);
  }
}

export function createTestDb(withAllMigrations = true): TestD1Database {
  const db = new TestD1Database();
  if (withAllMigrations) {
    applyMigrationFiles(db, [
      '0000_base.sql',
      '0001_bot_core.sql',
      '0002_workers_gambling_auctions.sql',
      '0003_audit_and_servers.sql',
    ]);
  }
  return db;
}

export function assertV2ResponseShape(payload: Record<string, unknown>): void {
  const data = (payload.data as Record<string, unknown> | undefined) ?? payload;
  if (Number(data.type) === 9) {
    // Modal response
    return;
  }
  if ('content' in data || 'embeds' in data) {
    throw new Error('Components V2 payload must not include legacy content or embeds');
  }
  const flags = Number(data.flags ?? 0);
  if ((flags & (1 << 15)) === 0) {
    throw new Error(`Expected IS_COMPONENTS_V2 (32768) flag, got ${flags}`);
  }
  const components = (data.components as V2MessageComponent[] | undefined) ?? [];
  const stats = inspectV2Components(components);
  if (stats.nestedContainerFound) throw new Error('Nested Container violation in V2 payload');
  if (stats.totalComponents > 40) throw new Error(`Component limit exceeded: ${stats.totalComponents}`);
  if (stats.totalTextChars > 4000) throw new Error(`Text length exceeded: ${stats.totalTextChars}`);
}
