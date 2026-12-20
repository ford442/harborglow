import { readFileSync, readdirSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  OLDEST_SAVE_VERSION,
  SAVE_BACKUP_PREFIX,
  SAVE_VERSION,
  clearSave,
  describeSaveProblem,
  listSaveBackups,
  loadGameState,
  migrateSave,
  migrations,
  parseSaveVersion,
  readSave,
  resetSaveSessionForTests,
  saveGameState,
} from '../storage_manager'
import type { GameState } from '../storage_manager'

const KEY = 'harborglow-save-v4'
const LEGACY_KEY_BY_VERSION: Record<number, string> = { 3: 'harborglow-save-v3', 4: KEY }
const FIXTURE_DIR = new URL('./fixtures/', import.meta.url)

function fixture(version: number): string {
  return readFileSync(new URL(`save-v${version}.json`, FIXTURE_DIR), 'utf8')
}

/** localStorage stand-in; `refuse` makes setItem throw for matching keys (quota). */
function installLocalStorage(refuse: (key: string) => boolean = () => false) {
  const store = new Map<string, string>()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (refuse(k)) throw new Error('QuotaExceededError')
      store.set(k, v)
    },
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size
    },
  }
  return store
}

beforeEach(() => {
  installLocalStorage()
  resetSaveSessionForTests()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('save fixtures', () => {
  it('has one fixture per supported version and no others', () => {
    const files = readdirSync(FIXTURE_DIR).filter((f) => /^save-v\d+\.json$/.test(f)).sort()
    const expected: string[] = []
    for (let v = OLDEST_SAVE_VERSION; v <= SAVE_VERSION; v++) expected.push(`save-v${v}.json`)
    expect(files).toEqual(expected.sort())
  })

  for (let version = OLDEST_SAVE_VERSION; version <= SAVE_VERSION; version++) {
    it(`v${version} fixture loads through the ladder`, () => {
      localStorage.setItem(LEGACY_KEY_BY_VERSION[version] ?? KEY, fixture(version))
      const result = readSave()
      expect(result.status).toBe('loaded')
      if (result.status !== 'loaded') return
      expect(result.fromVersion).toBe(version)
      expect(result.state.ships.length).toBeGreaterThan(0)
      expect(typeof result.state.harborCredits).toBe('number')
    })
  }

  it('v3: both ledgers become one wallet, the rest survives', () => {
    localStorage.setItem('harborglow-save-v3', fixture(3))
    const state = loadGameState()!
    expect(state.harborCredits).toBe(750)
    expect(state.money).toBeUndefined()
    expect(state.ships[0].id).toBe('ship-1')
    expect(state.boothTier).toBe(2)
    expect(state.season).toBe('fall')
  })

  it('v4 loads unchanged', () => {
    localStorage.setItem(KEY, fixture(4))
    const state = loadGameState()!
    expect(state.harborCredits).toBe(1234)
    expect(state.unlockedShopItems).toEqual(['neonPack'])
    expect(state.tugboatUpgrades?.heavy_tow_winch).toBe(true)
  })

  it('a migrated save is backed up before the first write replaces it', () => {
    localStorage.setItem('harborglow-save-v3', fixture(3))
    loadGameState()
    saveGameState({ ships: [], craneUpgrades: [], musicEnabled: true })
    const backups = listSaveBackups()
    expect(backups).toHaveLength(1)
    expect(localStorage.getItem(backups[0])).toBe(fixture(3))
  })
})

describe('migration ladder', () => {
  it('has a step for every version below the current one', () => {
    for (let v = OLDEST_SAVE_VERSION; v < SAVE_VERSION; v++) {
      expect(typeof migrations[v]).toBe('function')
    }
  })

  it('applies steps in order', () => {
    const order: number[] = []
    const ladder = {
      1: (s: GameState) => (order.push(1), { ...s, bpm: 1 }),
      2: (s: GameState) => (order.push(2), { ...s, bpm: (s.bpm ?? 0) + 1 }),
      3: (s: GameState) => (order.push(3), { ...s, bpm: (s.bpm ?? 0) * 10 }),
    }
    const out = migrateSave({ ships: [], craneUpgrades: [], musicEnabled: true }, 1, ladder, 4)
    expect(order).toEqual([1, 2, 3])
    expect(out.bpm).toBe(20)
  })

  it('throws on a gap rather than guessing', () => {
    expect(() => migrateSave({} as GameState, 1, { 1: (s) => s }, 3)).toThrow(/v2/)
  })

  it('parses version strings', () => {
    expect(parseSaveVersion('4.0')).toBe(4)
    expect(parseSaveVersion('12')).toBe(12)
    expect(parseSaveVersion(5)).toBe(5)
    expect(parseSaveVersion('four')).toBeNull()
    expect(parseSaveVersion(undefined)).toBeNull()
  })
})

describe('a save that fails to load is never destroyed', () => {
  const cases: Array<[string, string, string]> = [
    ['corrupt JSON', '{"ships": [', 'corrupt'],
    ['a newer version', JSON.stringify({ ships: [], _meta: { version: `${SAVE_VERSION + 1}.0` } }), 'future-version'],
    ['no version', JSON.stringify({ ships: [] }), 'unknown-version'],
    ['a version older than the ladder', JSON.stringify({ ships: [], _meta: { version: '1.0' } }), 'migration-failed'],
    ['the wrong shape', JSON.stringify({ ships: 'many', _meta: { version: '4.0' } }), 'invalid-shape'],
  ]

  for (const [label, raw, reason] of cases) {
    it(`${label}: backed up, reported, and kept through later saves`, () => {
      localStorage.setItem(KEY, raw)

      expect(loadGameState()).toBeNull()
      const result = readSave()
      expect(result.status).toBe('failed')
      if (result.status !== 'failed') return
      expect(result.reason).toBe(reason)
      expect(result.backupKey?.startsWith(SAVE_BACKUP_PREFIX)).toBe(true)
      expect(localStorage.getItem(result.backupKey!)).toBe(raw)
      expect(describeSaveProblem(result)).toContain(result.backupKey!)

      // Repeated reads (App re-renders) do not pile up copies.
      readSave()
      expect(listSaveBackups()).toHaveLength(1)

      // Autosave and New Game may now replace the primary; the copy stays.
      saveGameState({ ships: [], craneUpgrades: [], musicEnabled: true, harborCredits: 5 })
      clearSave()
      expect(localStorage.getItem(result.backupKey!)).toBe(raw)
    })
  }

  it('when no backup can be made, autosave and New Game leave the save alone', () => {
    installLocalStorage((key) => key.startsWith(SAVE_BACKUP_PREFIX))
    const raw = JSON.stringify({ ships: [], _meta: { version: '99.0' } })
    localStorage.setItem(KEY, raw)

    const result = readSave()
    expect(result.status === 'failed' && result.backupKey).toBeNull()
    expect(describeSaveProblem(result)).toMatch(/left untouched/)

    saveGameState({ ships: [], craneUpgrades: [], musicEnabled: true })
    clearSave()
    expect(localStorage.getItem(KEY)).toBe(raw)
  })

  it('a backup made in an earlier session is reused', () => {
    const raw = '{oops'
    localStorage.setItem(KEY, raw)
    readSave()
    resetSaveSessionForTests()
    readSave()
    expect(listSaveBackups()).toHaveLength(1)
  })

  it('a healthy current save is overwritten without a backup', () => {
    saveGameState({ ships: [], craneUpgrades: [], musicEnabled: true, harborCredits: 1 })
    resetSaveSessionForTests()
    saveGameState({ ships: [], craneUpgrades: [], musicEnabled: true, harborCredits: 2 })
    expect(listSaveBackups()).toHaveLength(0)
    expect(loadGameState()?.harborCredits).toBe(2)
  })
})
