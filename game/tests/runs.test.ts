import { Database } from 'bun:sqlite'
import { expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runService } from '../server/api.ts'
import { harvestRules } from '../src/simulation/harvest.ts'
import { currentSpeedrun, fullSpeedrun } from './bangkok-route.ts'
import { fieldRun } from './route.ts'

async function open(path: string) {
  const runs = runService(path)
  const server = createServer(runs.request)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No test port')
  const base = `http://127.0.0.1:${address.port}/api/`
  return {
    get: (route: string) => fetch(base + route),
    post: (data: unknown) =>
      fetch(`${base}replays`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
    close: async () => {
      server.closeAllConnections()
      await new Promise<void>((resolve) => server.close(() => resolve()))
      runs.close()
    },
  }
}

test('Connected runs verify all three jobs and keep earlier public times and unlisted links playable', async () => {
  const api = await open(':memory:')
  try {
    const current = currentSpeedrun()
    const archived = fullSpeedrun()
    for (const replay of [archived, current]) {
      const saved = await api.post({ replay: { ...replay, mode: 'campaign' } })
      expect(saved.status).toBe(201)
      const link: unknown = await saved.json()
      if (!link || typeof link !== 'object' || !('id' in link) || typeof link.id !== 'string')
        throw new Error('Missing unlisted replay link')
      expect(await (await api.get(`replays/${link.id}`)).json()).toEqual(replay)
      expect((await api.post({ name: 'Woot', replay })).status).toBe(201)
    }
    for (const change of [
      { rules: 14 },
      { rules: 15 },
      { fieldTicks: 1 },
      { stops: archived.stops },
      { districts: archived.districts },
      { passes: 0 },
    ]) {
      const response = await api.post({ name: 'Invalid', replay: { ...current, ...change } })
      expect(response.status).toBe(422)
    }
    const ranking: unknown = await (await api.get('leaderboard/speedrun')).json()
    expect(ranking).toMatchObject([
      { name: 'Woot', rules: 16, ticks: current.ticks, playable: true },
      { name: 'Woot', rules: 13, ticks: archived.ticks, playable: true },
    ])
    for (const mode of ['practice', 'bus', 'bangkok'])
      expect(await (await api.get(`leaderboard/${mode}`)).json()).toEqual([])
  } finally {
    await api.close()
  }
}, 30000)

test('Shared links survive restart. Public times rank separately and reject altered or duplicate runs.', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'woot-runs-'))
  const file = join(folder, 'board.sqlite')
  const record = fieldRun(true, harvestRules)
  let api = await open(file)
  try {
    const { id } = await (await api.post({ replay: record })).json()
    expect(typeof id).toBe('string')
    expect(await (await api.get('leaderboard/practice')).json()).toEqual([])
    expect((await api.post({ replay: { ...record, ticks: record.ticks - 1 }, name: 'Test' })).status).toBe(
      422,
    )
    expect((await api.post({ replay: { ...record, seed: 'a'.repeat(32) }, name: 'Test' })).status).toBe(422)
    expect((await api.post({ replay: record, name: '<x>' })).status).toBe(400)
    const slower = {
      ...record,
      commands: [0, 65536, ...record.commands.map((v, i) => (i % 2 ? v : v + 120))],
      ticks: record.ticks + 120,
      targetTick: record.targetTick + 120,
    }
    expect((await api.post({ replay: slower, name: 'Slow' })).status).toBe(201)
    const publicRun = await (await api.post({ replay: record, name: 'Fast' })).json()
    expect(publicRun.id).not.toBe(id)
    expect(await (await api.post({ replay: record, name: 'Fast' })).json()).toEqual(publicRun)
    expect((await api.post({ replay: record, name: 'Other' })).status).toBe(409)
    await api.close()
    const db = new Database(file)
    db.exec(
      "INSERT INTO runs (id,digest,name,mode,rules,ticks,format) VALUES ('00000000-0000-0000-0000-000000000001','archive','Archive','practice',1,12,0)",
    )
    db.close()
    api = await open(file)
    expect(await (await api.get(`replays/${id}`)).json()).toEqual(record)
    const ranking = await (await api.get('leaderboard/practice')).json()
    expect(ranking).toMatchObject([
      { name: 'Fast', playable: true },
      { name: 'Slow', playable: true },
      { name: 'Archive', playable: false },
    ])
    expect((await api.get('replays/00000000-0000-0000-0000-000000000001')).status).toBe(410)
  } finally {
    await api.close()
    rmSync(folder, { recursive: true, force: true })
  }
})
