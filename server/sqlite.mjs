// Local D1-compatible adapter for dev and tests. Migrate at startup only.
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
export function database(filename = ':memory:') {
  const db = new DatabaseSync(filename)
  db.exec('CREATE TABLE IF NOT EXISTS migrations(version TEXT PRIMARY KEY)')
  const dir = new URL('../drizzle/', import.meta.url)
  for (const file of readdirSync(dir)
    .filter((n) => n.endsWith('.sql'))
    .sort()) {
    if (db.prepare('SELECT 1 FROM migrations WHERE version=?').get(file)) continue
    const sql = readFileSync(new URL(file, dir), 'utf8')
    db.exec('BEGIN')
    try {
      db.exec(sql)
      db.prepare('INSERT INTO migrations VALUES(?)').run(file)
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  return {
    prepare(sql) {
      const q = db.prepare(sql)
      let args = []
      return {
        bind(...a) {
          args = a
          return this
        },
        first() {
          return q.get(...args) || null
        },
        run() {
          return q.run(...args)
        },
        all() {
          return { results: q.all(...args) }
        },
      }
    },
    batch(stmts) {
      db.exec('BEGIN')
      try {
        const res = stmts.map((q) => q.run())
        db.exec('COMMIT')
        return res
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
    close: () => db.close(),
  }
}
