import { beforeEach, describe, expect, it, vi } from 'vitest'

// The system is a module singleton, so each test loads a fresh copy.
const voices = vi.hoisted(() => ({
  constructed: [] as string[],
  loads: [] as string[],
  unlockAudio: vi.fn(async () => undefined),
  failLoad: false,
}))

vi.mock('../audio/voices', () => ({
  unlockAudio: voices.unlockAudio,
  Instrument: class {
    play() {}
    release() {}
    dispose() {}
  },
  SamplePlayer: class {
    loaded = false
    constructor(readonly url: string) {
      voices.constructed.push(url)
    }
    async load() {
      voices.loads.push(this.url)
      if (voices.failLoad) throw new Error('HTTP 404')
      this.loaded = true
    }
    start() {}
    stop() {}
    fadeTo() {}
    dispose() {}
  },
}))
vi.mock('../audio/transport', () => ({
  BeatTransport: class {
    bpm = 0
    start() {}
    stop() {}
    cancel() {}
    dispose() {}
  },
  scheduleLoop: vi.fn(),
  scheduleSequence: vi.fn(),
}))
vi.mock('../audioVisualSync', () => ({ audioVisualSync: { setBPM: vi.fn() } }))

async function freshSystem() {
  vi.resetModules()
  return (await import('../introMusicSystem')).introMusicSystem
}

beforeEach(() => {
  voices.constructed.length = 0
  voices.loads.length = 0
  voices.failLoad = false
  voices.unlockAudio.mockClear()
  voices.unlockAudio.mockImplementation(async () => undefined)
})

describe('introMusicSystem loading', () => {
  it('loads the track once for concurrent callers (App + MainMenu + LoadingScreen)', async () => {
    const system = await freshSystem()
    vi.useFakeTimers()
    try {
      const calls = [system.playTitle(), system.playTitle(), system.initialize()]
      await Promise.all(calls)
      const loading = system.playLoadingLoop()
      await vi.advanceTimersByTimeAsync(600)
      await loading
    } finally {
      vi.useRealTimers()
    }

    // One track file → one player, one fetch/decode — not one per caller per role.
    expect(voices.constructed).toEqual(['./audio/clear_harbor_glow_intro.mp3'])
    expect(voices.loads).toHaveLength(1)
    expect(voices.unlockAudio).toHaveBeenCalledTimes(1)
  })

  it('does not re-load after initialization finished', async () => {
    const system = await freshSystem()
    await system.initialize()
    await system.initialize()
    expect(voices.loads).toHaveLength(1)
  })

  it('falls back to the procedural synths when the asset cannot load', async () => {
    voices.failLoad = true
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const system = await freshSystem()
    await expect(system.playTitle()).resolves.toBeUndefined()
    expect(system.getMode()).toBe('title')
    warn.mockRestore()
  })

  it('retries after an initialization that threw', async () => {
    voices.unlockAudio.mockRejectedValueOnce(new Error('blocked'))
    const system = await freshSystem()
    await expect(system.initialize()).rejects.toThrow('blocked')
    await expect(system.initialize()).resolves.toBeUndefined()
    expect(voices.loads).toHaveLength(1)
  })
})
