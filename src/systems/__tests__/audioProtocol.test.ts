import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as protocol from '../audio/audioProtocol'
import {
  AudioCommandType,
  COMMAND_BYTES,
  RingLayout,
  SharedRingReader,
  SharedRingWriter,
  encodeCommand,
} from '../audio/audioProtocol'

const layout: RingLayout = {
  readOffset: 0,
  writeOffset: 4,
  overflowOffset: 8,
  dataOffset: 16,
}

describe('shared audio SPSC protocol', () => {
  it('preserves FIFO order across wraparound and rejects overflow', () => {
    const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true })
    const writer = new SharedRingWriter(memory, 0, 4, 4, layout)
    const reader = new SharedRingReader(memory, 0, 4, 4, layout)
    const push = (value: number) => writer.push((view) => view.setInt32(0, value, true))
    const pop = () => {
      let value: number | undefined
      const success = reader.pop((view) => { value = view.getInt32(0, true) })
      return success ? value : undefined
    }

    expect([push(0), push(1), push(2), push(3)]).toEqual([true, true, true, true])
    expect(push(99)).toBe(false)
    expect(pop()).toBe(0)
    expect(pop()).toBe(1)
    expect(push(4)).toBe(true)
    expect(push(5)).toBe(true)
    expect([pop(), pop(), pop(), pop()]).toEqual([2, 3, 4, 5])
    expect(pop()).toBeUndefined()
    expect(Atomics.load(new Int32Array(memory.buffer), 2)).toBe(1)
  })

  it('matches a seeded operation stream against a reference queue', () => {
    const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true })
    const writer = new SharedRingWriter(memory, 128, 8, 4, layout)
    const reader = new SharedRingReader(memory, 128, 8, 4, layout)
    const reference: number[] = []
    let seed = 0x12345678
    for (let step = 0; step < 2000; step++) {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      if ((seed >>> 0) % 3 !== 0) {
        const success = writer.push((view) => view.setInt32(0, step, true))
        if (reference.length < 8) {
          expect(success).toBe(true)
          reference.push(step)
        } else {
          expect(success).toBe(false)
        }
      } else {
        let value: number | undefined
        const success = reader.pop((view) => { value = view.getInt32(0, true) })
        expect(success).toBe(reference.length > 0)
        if (success) expect(value).toBe(reference.shift())
      }
    }
  })
})

describe('command record v3', () => {
  it('encodes the scheduling frame and note id after the v1 fields', () => {
    const view = new DataView(new ArrayBuffer(COMMAND_BYTES))
    encodeCommand(view, {
      type: AudioCommandType.NoteOn,
      voiceId: 5,
      frequency: 440,
      frame: 2 ** 40 + 3,
      noteId: 0xfffffffe,
    })
    expect(COMMAND_BYTES).toBe(80)
    expect(view.getInt32(0, true)).toBe(AudioCommandType.NoteOn)
    expect(view.getInt32(4, true)).toBe(5)
    expect(view.getFloat32(8, true)).toBe(440)
    expect(view.getFloat64(64, true)).toBe(2 ** 40 + 3)
    expect(view.getUint32(72, true)).toBe(0xfffffffe)
  })

  it('encodes delay_mix as a byte after room_mix', () => {
    const view = new DataView(new ArrayBuffer(COMMAND_BYTES))
    encodeCommand(view, { type: AudioCommandType.SetEffects, roomMix: 1, delayMix: 0.5 })
    expect(view.getUint8(61)).toBe(255)
    expect(view.getUint8(62)).toBe(128)
    expect(view.getUint8(63)).toBe(0)
    encodeCommand(view, { type: AudioCommandType.SetEffects, delayMix: 3 })
    expect(view.getUint8(62)).toBe(255)
    encodeCommand(view, { type: AudioCommandType.SetEffects })
    expect(view.getUint8(62)).toBe(0)
  })

  it('defaults to "apply now" (frame 0)', () => {
    const view = new DataView(new ArrayBuffer(COMMAND_BYTES))
    encodeCommand(view, { type: AudioCommandType.NoteOff, voiceId: 1 })
    expect(view.getFloat64(64, true)).toBe(0)
    expect(view.getUint32(72, true)).toBe(0)
  })

  it('matches the constants duplicated in the AudioWorklet module', () => {
    // The worklet is plain JS loaded by addModule, so it cannot import these.
    const worklet = readFileSync(
      join(__dirname, '../audio/worklet/harborglowAudioProcessor.js'), 'utf8')
    const shared = [
      'PROTOCOL_VERSION', 'COMMAND_RING_PTR', 'ANALYSIS_RING_PTR', 'COMMAND_CAPACITY',
      'COMMAND_BYTES', 'ANALYSIS_CAPACITY', 'ANALYSIS_BYTES', 'OUTPUT_LEFT_PTR',
    ] as const
    for (const name of shared) {
      const match = new RegExp(`^const ${name} = (.+)$`, 'm').exec(worklet)
      expect(match, name).not.toBeNull()
      expect(Function(`return (${match![1]})`)(), name).toBe(protocol[name])
    }
  })
})
