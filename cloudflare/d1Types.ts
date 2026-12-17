/**
 * Minimal D1-compatible interfaces shared across Cloudflare Workers and local SQLite tests.
 */
export interface D1MetaLike {
  changes?: number;
  last_row_id?: number;
}

export interface D1ResultLike<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: D1MetaLike;
}

export interface D1PreparedLike {
  bind(...values: unknown[]): D1PreparedLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1ResultLike<T>>;
  run(): Promise<D1ResultLike>;
}

export interface D1Like {
  prepare(query: string): D1PreparedLike;
  batch<T = Record<string, unknown>>(statements: readonly D1PreparedLike[]): Promise<D1ResultLike<T>[]>;
}
