import { vi } from 'vitest'
import { createAudioRuntimeMock } from './audioRuntimeMock'

// Replace the audioRuntime singleton with a recording fake so no suite touches
// a real AudioContext / AudioWorklet. The AudioRuntime class and protocol
// helpers stay real — AudioRuntime.test.ts constructs its own instances.
vi.mock('../systems/audio/AudioRuntime', async (importActual) => ({
  ...(await importActual<typeof import('../systems/audio/AudioRuntime')>()),
  audioRuntime: createAudioRuntimeMock(),
}))

// Ship light shows, cutaways and songs load lazily (src/ships/content.ts); the
// app loads them before the game shell renders, so every suite starts loaded too.
const { loadShipContent } = await import('../ships/content')
await loadShipContent()
