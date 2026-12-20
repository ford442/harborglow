// =============================================================================
// wasmDSP.ts — HarborGlow WebAssembly DSP System (facade)
//
// Loads harborglow_dsp.wasm (Emscripten STANDALONE_WASM reactor) and exposes
// near-native math helpers for:
//   • Audio / DSP    (additive synthesis, RMS, convolution)  → dsp/math, dsp/convolver
//   • Ocean physics  (Gerstner / FFT ocean queries)          → dsp/ocean
//   • Utility math   (clamp, remap, smoothstep, fast trig)   → dsp/math
// Fetch / instantiate / export validation lives in dsp/loader.
//
// Every method falls back to an equivalent pure TypeScript implementation
// when the WASM binary is unavailable (Node.js test environments, first load
// before async init completes, etc.).
//
// Usage:
//   import { wasmDSP } from './wasmDSP'
//   await wasmDSP.init()
//   const h = wasmDSP.waveHeight(x, z, t, amp, freq, speed, dx, dz)
// =============================================================================

import { createConvolver, generateRoomIR } from './dsp/convolver'
import { isDev, loadDspWasm, validateInstance } from './dsp/loader'
import { additiveBlock, audioRms, fftR2C, jsExports } from './dsp/math'
import {
  OceanHeightfield,
  fft2d, fft2dC2R, fft2dR2C,
  hullSampleBatch, oceanDisplaceBatch, waveHeightBatch,
} from './dsp/ocean'
import type {
  DSPConvolver, DspHeap, HarborGlowDSPExports, RawWasmInstance, WasmStatus,
} from './dsp/types'

export { wasmSimdSupported } from './dsp/loader'

// Every export bindInstance() needs. scripts/wasm-exports.mjs --check parses
// this literal (keep the `const required: Array<…> = [` shape) and compares it
// with cpp/harborglow_dsp.h.
const required: Array<keyof RawWasmInstance> = [
  'memory', 'malloc', 'free',
  'dsp_mix', 'dsp_clamp', 'dsp_remap',
  'dsp_smooth_step', 'dsp_smoother_step',
  'dsp_sin_approx', 'dsp_sin_full',
  'dsp_wave_height', 'dsp_wave_height_batch',
  'dsp_additive_synth_sample', 'dsp_additive_block',
  'dsp_audio_rms', 'dsp_fft_r2c', 'dsp_fft2d', 'dsp_fft2d_r2c',
  'dsp_hull_sample_batch', 'dsp_heightfield_sample_batch',
  'dsp_ocean_displace_batch',
  'dsp_convolver_create', 'dsp_convolver_process',
  'dsp_convolver_reset', 'dsp_convolver_destroy',
  'dsp_generate_room_ir',
]

// ---------------------------------------------------------------------------
// WasmDSPSystem — singleton managing WASM lifecycle
// ---------------------------------------------------------------------------

class WasmDSPSystem {
  private _exports: HarborGlowDSPExports = jsExports
  private _heap: DspHeap | null = null
  private _status: WasmStatus = 'idle'
  private _loadPromise: Promise<void> | null = null

  // Reusable scratch buffer for single-layer batch (foam grid = 64 points max typical)
  private _batchScratch: Float32Array | null = null
  private _heapScratchPtr = 0
  private _heapScratchFloats = 0
  private readonly _heightfield = new OceanHeightfield()
  private _simd = false

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  /**
   * Attempt to load the WASM module from `public/wasm/harborglow_dsp.wasm`.
   * Safe to call multiple times — subsequent calls return the same promise.
   * The system is immediately usable via JS fallbacks even before init().
   */
  init(): Promise<void> {
    if (this._loadPromise) return this._loadPromise
    this._loadPromise = this._load()
    return this._loadPromise
  }

  /** Whether the WASM binary is currently in use. */
  get isWasmActive(): boolean {
    return this._status === 'ready'
  }

  /** Whether the loaded reactor was the SIMD artifact. */
  get isSimdActive(): boolean {
    return this._status === 'ready' && this._simd
  }

  /** Current load status. */
  get status(): WasmStatus {
    return this._status
  }

  // -------------------------------------------------------------------------
  // Scalar math — delegates to WASM or JS fallback
  // -------------------------------------------------------------------------

  mix(a: number, b: number, t: number): number {
    return this._exports.dsp_mix(a, b, t)
  }

  clamp(x: number, lo: number, hi: number): number {
    return this._exports.dsp_clamp(x, lo, hi)
  }

  remap(v: number, lo1: number, hi1: number, lo2: number, hi2: number): number {
    return this._exports.dsp_remap(v, lo1, hi1, lo2, hi2)
  }

  smoothStep(t: number): number {
    return this._exports.dsp_smooth_step(t)
  }

  smootherStep(t: number): number {
    return this._exports.dsp_smoother_step(t)
  }

  sinApprox(x: number): number {
    return this._exports.dsp_sin_approx(x)
  }

  sinFull(x: number): number {
    return this._exports.dsp_sin_full(x)
  }

  waveHeight(
    x: number, z: number, time: number,
    amp: number, freq: number, speed: number,
    dirX: number, dirZ: number,
  ): number {
    return this._exports.dsp_wave_height(x, z, time, amp, freq, speed, dirX, dirZ)
  }

  // -------------------------------------------------------------------------
  // Audio
  // -------------------------------------------------------------------------

  additiveSynthSample(
    freq: number, time: number, harmonics: number, decay: number,
  ): number {
    return this._exports.dsp_additive_synth_sample(freq, time, harmonics, decay)
  }

  additiveBlock(
    frequencies: Float32Array,
    amplitudes: Float32Array,
    sampleCount: number,
    sampleRate: number,
    phases: Float32Array,
    output = new Float32Array(sampleCount),
  ): Float32Array {
    return additiveBlock(
      this._heap, frequencies, amplitudes, sampleCount, sampleRate, phases, output,
    )
  }

  createConvolver(impulse: Float32Array): DSPConvolver {
    return createConvolver(this._heap?.raw ?? null, impulse)
  }

  generateRoomIR(
    preset: number,
    sampleRate = 48000,
    capacity = Math.ceil(sampleRate * 6),
    seed = 0x4847,
  ): Float32Array {
    return generateRoomIR(this._heap?.raw ?? null, preset, sampleRate, capacity, seed)
  }

  /** Real-input radix-2 FFT of length 2^log2N (full spectrum). */
  fftR2C(input: Float32Array, log2N: number): { real: Float32Array, imag: Float32Array } {
    return fftR2C(this._heap, input, log2N)
  }

  /** RMS of a Float32Array. Uses WASM heap when active. */
  audioRms(data: Float32Array): number {
    return audioRms(this._heap, data)
  }

  // -------------------------------------------------------------------------
  // Ocean
  // -------------------------------------------------------------------------

  /**
   * Evaluate one Gerstner layer for many (x,z) positions.
   * Writes heights into `out` (reused or newly allocated).
   */
  waveHeightBatch(
    xs: Float32Array | number[],
    zs: Float32Array | number[],
    time: number,
    amp: number,
    freq: number,
    speed: number,
    dirX: number,
    dirZ: number,
    out?: Float32Array,
  ): Float32Array {
    if (xs.length !== zs.length) {
      throw new Error('waveHeightBatch: xs and zs must have equal length')
    }
    const heights = out ?? new Float32Array(xs.length)
    return waveHeightBatch(this._heap, xs, zs, time, amp, freq, speed, dirX, dirZ, heights)
  }

  /** In-place complex 2-D FFT matching `src/systems/ocean/fft2d.ts`. */
  fft2d(re: Float32Array, im: Float32Array, n: number, inverse: boolean): void {
    fft2d(this._heap, re, im, n, inverse)
  }

  /** 2-D real-to-complex matching `fft2dR2C` in fft2d.ts (full N×N layout). */
  fft2dR2C(realIn: Float32Array, re: Float32Array, im: Float32Array, n: number): void {
    fft2dR2C(this._heap, realIn, re, im, n)
  }

  /** 2-D complex-to-real inverse matching `fft2dC2R`. */
  fft2dC2R(re: Float32Array, im: Float32Array, n: number): void {
    fft2dC2R(this._heap, re, im, n)
  }

  oceanDisplaceBatch(
    height: Float32Array,
    dispX: Float32Array,
    dispZ: Float32Array,
    n: number,
    patchSize: number,
    xs: Float32Array | ArrayLike<number>,
    zs: Float32Array | ArrayLike<number>,
    outDx: Float32Array,
    outH: Float32Array,
    outDz: Float32Array,
  ): void {
    oceanDisplaceBatch(
      this._heap, height, dispX, dispZ, n, patchSize, xs, zs, outDx, outH, outDz,
    )
  }

  hullSampleBatch(
    xs: Float32Array | ArrayLike<number>,
    zs: Float32Array | ArrayLike<number>,
    time: number,
    layers: Float32Array | ArrayLike<number>,
    nLayers: number,
    outHeights: Float32Array,
    outNormals: Float32Array,
  ): void {
    hullSampleBatch(this._heap, xs, zs, time, layers, nLayers, outHeights, outNormals)
  }

  uploadHeightfield(grid: Float32Array, n: number, patchSize: number): void {
    this._heightfield.upload(this._heap, grid, n, patchSize)
  }

  heightfieldSampleBatch(
    xs: Float32Array | ArrayLike<number>,
    zs: Float32Array | ArrayLike<number>,
    outHeights: Float32Array,
    outNormals: Float32Array,
  ): void {
    this._heightfield.sampleBatch(this._heap, xs, zs, outHeights, outNormals)
  }

  /**
   * Scratch buffer for accumulating multi-layer batch results without
   * allocating each frame (WaveSystem uses this).
   */
  getBatchScratch(count: number): Float32Array {
    if (!this._batchScratch || this._batchScratch.length < count) {
      this._batchScratch = new Float32Array(count)
    }
    return this._batchScratch
  }

  // -------------------------------------------------------------------------
  // Private
  // -------------------------------------------------------------------------

  private ensureHeapScratch(raw: RawWasmInstance, floats: number): number {
    if (this._heapScratchFloats < floats) {
      if (this._heapScratchPtr) raw.free(this._heapScratchPtr)
      this._heapScratchPtr = raw.malloc(floats * 4)
      this._heapScratchFloats = floats
    }
    return this._heapScratchPtr
  }

  private wasmImports(): WebAssembly.Imports {
    return {
      env: {
        emscripten_notify_memory_growth: (_index: number) => {
          if (isDev() && this._heap) {
            console.warn(
              '[wasmDSP] WASM memory grew; heap is now',
              this._heap.raw.memory.buffer.byteLength,
              'bytes',
            )
          }
        },
      },
    }
  }

  private bindInstance(exp: RawWasmInstance, simd: boolean): void {
    const raw = validateInstance(exp, required)
    this._heap = { raw, scratch: (floats) => this.ensureHeapScratch(raw, floats) }
    this._exports = raw
    this._simd = simd
    this._heapScratchPtr = 0
    this._heapScratchFloats = 0
    this._heightfield.resetHeap()
    this._status = 'ready'
  }

  private async _load(): Promise<void> {
    this._status = 'loading'
    try {
      await loadDspWasm(this.wasmImports(), (exp, simd) => this.bindInstance(exp, simd))
    } catch (err) {
      this._status = 'unavailable'
      this._simd = false
      if (isDev()) {
        console.warn('[wasmDSP] Falling back to JS implementation:', err)
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Singleton export
// ---------------------------------------------------------------------------

/** Singleton WASM DSP system. Call wasmDSP.init() once at app start. */
export const wasmDSP = new WasmDSPSystem()

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).wasmDSP = wasmDSP
}
