import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { firstDivergingSystem, hashSimState, type SimHash } from '../hashState'
import { runHeadlessReplay } from '../headless'
import { parseReplay, serializeReplay, type ReplayFile } from '../replay'
import { GOLDEN_SCENARIOS, recordScenario } from './golden/scenarios'

// =============================================================================
// GOLDEN REPLAYS — committed input logs + expected per-system hashes, replayed
// headlessly in gate-test. A failure names the first system that moved.
// Intentional sim change: `npm run test:golden:update`, review the diff of
// src/systems/sim/__tests__/golden/*.golden.json, commit it.
// =============================================================================

interface GoldenFile {
  name: string
  ticks: number
  resumeGroups?: string[]
  replay: ReplayFile
  hash: SimHash
}

const UPDATE = process.env.UPDATE_GOLDEN === '1'

function goldenPath(name: string): URL {
  return new URL(`./golden/${name}.golden.json`, import.meta.url)
}

beforeAll(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('golden replays', () => {
  for (const scenario of GOLDEN_SCENARIOS) {
    it(scenario.name, () => {
      const opts = { resumeGroups: scenario.resumeGroups }

      if (UPDATE) {
        const replay = recordScenario(scenario)
        runHeadlessReplay(replay, scenario.ticks, opts)
        const file: GoldenFile = {
          name: scenario.name,
          ticks: scenario.ticks,
          ...(scenario.resumeGroups ? { resumeGroups: scenario.resumeGroups } : {}),
          replay: parseReplay(serializeReplay(replay)),
          hash: hashSimState(),
        }
        writeFileSync(goldenPath(scenario.name), `${JSON.stringify(file, null, 2)}\n`)
      }

      const path = goldenPath(scenario.name)
      expect(existsSync(path), `missing ${path.pathname}; run npm run test:golden:update`).toBe(true)
      const golden = JSON.parse(readFileSync(path, 'utf8')) as GoldenFile
      const replay = parseReplay(JSON.stringify(golden.replay))
      expect(replay.inputs.length).toBeGreaterThan(0)

      runHeadlessReplay(replay, golden.ticks, opts)
      const actual = hashSimState()
      const moved = firstDivergingSystem(actual.bySystem, golden.hash.bySystem)
      expect(
        { total: actual.total, firstDivergingSystem: moved },
        `${scenario.name}: sim state changed (first diverging system: ${moved}). ` +
          'If intended, run npm run test:golden:update and commit the golden files.',
      ).toEqual({ total: golden.hash.total, firstDivergingSystem: null })

      // The scenario script still records the committed log, and a live run
      // lands on the same state as its replay.
      const live = recordScenario(scenario)
      const liveHash = hashSimState()
      expect(live.inputs).toEqual(replay.inputs)
      expect(liveHash.total).toBe(golden.hash.total)
    }, 60_000)
  }
})
