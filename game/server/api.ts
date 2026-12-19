import { Database } from 'bun:sqlite'
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { Worker } from 'node:worker_threads'
import { isMode, type Replay, supportsReplay } from '../src/simulation/replay.ts'

const limit = 4 * 1024 * 1024

function verify(input: unknown) {
  return new Promise<Replay | null>((accept, reject) => {
    const worker = new Worker(resolve('server/verify.ts'), { workerData: input })
    const timeout = setTimeout(() => {
      void worker.terminate()
      reject(new Error('Verification timed out'))
    }, 15000)
    worker.once('message', (run: Replay | null) => {
      clearTimeout(timeout)
      accept(run)
    })
    worker.once('error', (e) => {
      clearTimeout(timeout)
      reject(e)
    })
    worker.once('exit', () => {
      clearTimeout(timeout)
      reject(new Error('Verifier stopped'))
    })
  })
}

type Score = { id: string; name: string; ticks: number; rules: number; format: number; available: number }

export function runService(
  path = process.env.WOOT_DB || resolve(homedir(), '.local/share/wootsgame/runs.sqlite'),
) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new Database(path, { create: true, strict: true })
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY, digest TEXT NOT NULL, name TEXT, mode TEXT NOT NULL,
      rules INTEGER NOT NULL, ticks INTEGER NOT NULL, format INTEGER NOT NULL, replay TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS submission ON runs(digest, name IS NULL);
    CREATE INDEX IF NOT EXISTS by_time ON runs(mode,rules,ticks) WHERE name IS NOT NULL;`)
  const list = db.query<Score, [string]>(`SELECT * FROM (
    SELECT id,name,rules,ticks,format,replay IS NOT NULL AS available,
      row_number() OVER (PARTITION BY rules ORDER BY ticks,rowid) AS position
    FROM runs WHERE mode=? AND name IS NOT NULL
  ) WHERE position<=50 ORDER BY rules DESC,position`)
  const get = db.query<{ replay: string | null }, [string]>('SELECT replay FROM runs WHERE id=?')
  const prior = db.query<{ id: string; name: string | null }, [string, number]>(
    'SELECT id,name FROM runs WHERE digest=? AND (name IS NULL)=?',
  )
  const insert = db.prepare(
    'INSERT INTO runs (id,digest,name,mode,rules,ticks,format,replay) VALUES (?,?,?,?,?,?,?,?)',
  )
  let pending = 0
  async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    function reply(status: number, body: unknown = null) {
      res.statusCode = status
      res.end(JSON.stringify(body))
    }
    const route = req.url?.split('?')[0] ?? ''
    if (req.method === 'GET') {
      const mode = /^\/api\/leaderboard\/(\w+)$/.exec(route)?.[1]
      if (isMode(mode))
        return reply(
          200,
          list.all(mode).map(({ format, available, ...score }) => ({
            ...score,
            playable: !!available && format === 1 && supportsReplay(mode, score.rules),
          })),
        )
      const id = /^\/api\/replays\/([a-f0-9-]{36})$/.exec(route)?.[1]
      const entry = id && get.get(id)
      if (!entry) return reply(404)
      if (!entry.replay) return reply(410)
      res.end(entry.replay)
      return
    }
    if (req.method !== 'POST' || route !== '/api/replays') return reply(404)
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(415)
    if (req.headers['sec-fetch-site'] === 'cross-site') return reply(403)
    if (Number(req.headers['content-length']) > limit) return reply(413)
    if (pending >= 2) return reply(429)
    pending++
    try {
      const parts: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        const bytes = Buffer.from(chunk)
        size += bytes.length
        if (size > limit) return reply(413)
        parts.push(bytes)
      }
      let input: unknown
      try {
        input = JSON.parse(Buffer.concat(parts).toString())
      } catch {
        return reply(400)
      }
      if (!input || typeof input !== 'object' || !('replay' in input)) return reply(400)
      const name = 'name' in input ? input.name : null
      if (
        name !== null &&
        (typeof name !== 'string' ||
          !/^([\p{L}\p{N}][\p{L}\p{N}\p{M} ._'-]{0,23})$/u.test(name) ||
          name !== name.trim())
      )
        return reply(400)
      const run = await verify(input.replay)
      if (!run) return reply(422)
      const data = JSON.stringify(run)
      const digest = createHash('sha256').update(data).digest('hex')
      const existing = prior.get(digest, Number(name === null))
      if (existing) return existing.name === name ? reply(200, { id: existing.id }) : reply(409)
      const id = randomUUID()
      insert.run(id, digest, name, run.mode, run.rules, run.ticks, run.format, data)
      reply(201, { id })
    } finally {
      pending--
    }
  }
  return {
    request(req: IncomingMessage, res: ServerResponse) {
      void handle(req, res).catch((error: unknown) => {
        console.error('Run service failed', error instanceof Error ? error.message : 'Unknown error')
        if (!res.headersSent) res.writeHead(500)
        res.end()
      })
    },
    close() {
      db.close()
    },
  }
}
