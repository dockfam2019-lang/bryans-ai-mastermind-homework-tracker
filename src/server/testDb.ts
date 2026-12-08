// A D1 stand-in over Node's built-in SQLite, so the API is tested against real SQL.
// Test-only: never imported by the app or the Pages Function.
import academy from '../../migrations/0001_academy.sql?raw'
import push from '../../migrations/0002_push.sql?raw'
import type { D1Like, D1Stmt } from './api'

interface SqliteStatement { get(...p: unknown[]): unknown; all(...p: unknown[]): unknown[]; run(...p: unknown[]): unknown }
interface SqliteDb { exec(sql: string): void; prepare(sql: string): SqliteStatement }

export async function createTestDb(): Promise<D1Like> {
  // loaded by name so the app's TypeScript setup does not need Node's type definitions
  const mod = 'node:sqlite'
  const { DatabaseSync } = (await import(/* @vite-ignore */ mod)) as { DatabaseSync: new (path: string) => SqliteDb }
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(academy)
  db.exec(push)
  const stmt = (sql: string, params: unknown[] = []): D1Stmt & { exec(): void } => ({
    bind: (...v: unknown[]) => stmt(sql, v),
    first: async <T,>() => ((db.prepare(sql).get(...params) as T | undefined) ?? null),
    all: async <T,>() => ({ results: db.prepare(sql).all(...params) as T[] }),
    run: async () => db.prepare(sql).run(...params),
    exec: () => { db.prepare(sql).run(...params) },
  })
  return {
    prepare: (sql) => stmt(sql),
    batch: async (stmts) => {
      db.exec('BEGIN')
      try { for (const s of stmts) (s as ReturnType<typeof stmt>).exec(); db.exec('COMMIT') } catch (e) { db.exec('ROLLBACK'); throw e }
      return []
    },
  }
}
