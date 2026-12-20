// =============================================================================
// dsp/convolver.ts — streaming FIR convolvers and procedural room impulses
// (WASM handle-backed when the reactor is bound, direct-form JS otherwise).
// =============================================================================

import type { DSPConvolver, RawWasmInstance } from './types'

export function createConvolver(raw: RawWasmInstance | null, impulse: Float32Array): DSPConvolver {
  if (impulse.length === 0) {
    throw new Error('createConvolver: impulse must not be empty')
  }

  if (raw) {
    const impulsePtr = raw.malloc(impulse.length * 4)
    new Float32Array(raw.memory.buffer, impulsePtr, impulse.length).set(impulse)
    const handle = raw.dsp_convolver_create(impulsePtr, impulse.length)
    raw.free(impulsePtr)
    if (!handle) throw new Error('createConvolver: WASM handle limit reached')
    let disposed = false
    return {
      process: (input, output = new Float32Array(input.length)) => {
        if (disposed) throw new Error('Convolver has been disposed')
        const inputPtr = raw.malloc(input.length * 4)
        const outputPtr = raw.malloc(input.length * 4)
        try {
          new Float32Array(raw.memory.buffer, inputPtr, input.length).set(input)
          raw.dsp_convolver_process(handle, inputPtr, outputPtr, input.length)
          output.set(new Float32Array(raw.memory.buffer, outputPtr, input.length))
          return output
        } finally {
          raw.free(inputPtr)
          raw.free(outputPtr)
        }
      },
      reset: () => {
        if (!disposed) raw.dsp_convolver_reset(handle)
      },
      dispose: () => {
        if (!disposed) raw.dsp_convolver_destroy(handle)
        disposed = true
      },
    }
  }

  const history = new Float32Array(impulse.length)
  let cursor = 0
  let disposed = false
  return {
    process: (input, output = new Float32Array(input.length)) => {
      if (disposed) throw new Error('Convolver has been disposed')
      for (let sample = 0; sample < input.length; sample++) {
        history[cursor] = input[sample]
        let sum = 0
        let historyIndex = cursor
        for (let tap = 0; tap < impulse.length; tap++) {
          sum += impulse[tap] * history[historyIndex]
          historyIndex = historyIndex === 0 ? impulse.length - 1 : historyIndex - 1
        }
        output[sample] = sum
        cursor = (cursor + 1) % impulse.length
      }
      return output
    },
    reset: () => {
      history.fill(0)
      cursor = 0
    },
    dispose: () => {
      history.fill(0)
      disposed = true
    },
  }
}

export function generateRoomIR(
  raw: RawWasmInstance | null,
  preset: number,
  sampleRate: number,
  capacity: number,
  seed: number,
): Float32Array {
  if (raw) {
    const ptr = raw.malloc(capacity * 4)
    try {
      const length = raw.dsp_generate_room_ir(ptr, capacity, preset, sampleRate, seed)
      return new Float32Array(new Float32Array(raw.memory.buffer, ptr, length))
    } finally {
      raw.free(ptr)
    }
  }

  const durations = [0.02, 0.48, 1.8, 3.4, 6]
  const length = Math.min(capacity, Math.max(1, Math.floor(durations[
    Math.min(Math.max(Math.round(preset), 0), durations.length - 1)
  ] * sampleRate)))
  const impulse = new Float32Array(length)
  impulse[0] = 1
  let state = seed >>> 0 || 0x9e3779b9
  for (let i = 1; i < length; i++) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    const noise = ((state | 0) / 0x80000000)
    impulse[i] = noise * Math.exp(-i / Math.max(1, length * 0.2)) * 0.08
  }
  return impulse
}
