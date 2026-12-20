// =============================================================================
// dsp/types.ts — shapes shared by the wasmDSP facade and its modules
// =============================================================================

// ---------------------------------------------------------------------------
// Public interface — mirrors the exports of harborglow_dsp.wasm
// ---------------------------------------------------------------------------

export interface HarborGlowDSPExports {
  /** Linear interpolation: a + (b − a) × t */
  dsp_mix(a: number, b: number, t: number): number

  /** Clamp x to the closed interval [lo, hi]. */
  dsp_clamp(x: number, lo: number, hi: number): number

  /**
   * Remap v from input range [lo1, hi1] to output range [lo2, hi2].
   * Returns lo2 when |hi1 − lo1| is below 1e-20.
   */
  dsp_remap(v: number, lo1: number, hi1: number, lo2: number, hi2: number): number

  dsp_smooth_step(t: number): number
  dsp_smoother_step(t: number): number
  dsp_sin_approx(x: number): number
  dsp_sin_full(x: number): number

  dsp_wave_height(
    x: number, z: number, time: number,
    amp: number, freq: number, speed: number,
    dirX: number, dirZ: number,
  ): number

  dsp_wave_height_batch(
    xsPtr: number, zsPtr: number, time: number,
    amp: number, freq: number, speed: number, dirX: number, dirZ: number,
    outPtr: number, count: number,
  ): void

  dsp_additive_synth_sample(
    freq: number, time: number, harmonics: number, decay: number,
  ): number

  dsp_additive_block(
    outPtr: number, sampleCount: number,
    frequenciesPtr: number, amplitudesPtr: number, harmonicCount: number,
    sampleRate: number, phasesPtr: number,
  ): void

  dsp_audio_rms(dataPtr: number, count: number): number

  dsp_fft_r2c(inputPtr: number, outRealPtr: number, outImagPtr: number, log2N: number): void

  dsp_fft2d(rePtr: number, imPtr: number, n: number, inverse: number): void

  dsp_fft2d_r2c(
    realInPtr: number, rePtr: number, imPtr: number, n: number, inverse: number,
  ): void

  dsp_hull_sample_batch(
    xsPtr: number, zsPtr: number, count: number, time: number,
    layersPtr: number, nLayers: number,
    outHeightsPtr: number, outNormalsPtr: number,
  ): void

  dsp_heightfield_sample_batch(
    gridPtr: number, n: number, patchSize: number,
    xsPtr: number, zsPtr: number, count: number,
    outHeightsPtr: number, outNormalsPtr: number,
  ): void

  dsp_ocean_displace_batch(
    heightPtr: number, dispXPtr: number, dispZPtr: number,
    n: number, patchSize: number,
    xsPtr: number, zsPtr: number, count: number,
    outDxPtr: number, outHPtr: number, outDzPtr: number,
  ): void

  dsp_convolver_create(impulsePtr: number, impulseLength: number): number
  dsp_convolver_process(handle: number, inputPtr: number, outputPtr: number, count: number): void
  dsp_convolver_reset(handle: number): void
  dsp_convolver_destroy(handle: number): void
  dsp_generate_room_ir(
    outputPtr: number, capacity: number, preset: number, sampleRate: number, seed: number,
  ): number
}

export interface DSPConvolver {
  process(input: Float32Array, output?: Float32Array): Float32Array
  reset(): void
  dispose(): void
}

// ---------------------------------------------------------------------------
// Raw Emscripten STANDALONE_WASM exports (memory + allocators)
// ---------------------------------------------------------------------------

export interface RawWasmInstance {
  memory: WebAssembly.Memory
  malloc: (size: number) => number
  free: (ptr: number) => void
  _initialize?: () => void
  dsp_mix: (a: number, b: number, t: number) => number
  dsp_clamp: (x: number, lo: number, hi: number) => number
  dsp_remap: (v: number, lo1: number, hi1: number, lo2: number, hi2: number) => number
  dsp_smooth_step: (t: number) => number
  dsp_smoother_step: (t: number) => number
  dsp_sin_approx: (x: number) => number
  dsp_sin_full: (x: number) => number
  dsp_wave_height: HarborGlowDSPExports['dsp_wave_height']
  dsp_wave_height_batch: HarborGlowDSPExports['dsp_wave_height_batch']
  dsp_additive_synth_sample: HarborGlowDSPExports['dsp_additive_synth_sample']
  dsp_additive_block: HarborGlowDSPExports['dsp_additive_block']
  dsp_audio_rms: (dataPtr: number, count: number) => number
  dsp_fft_r2c: HarborGlowDSPExports['dsp_fft_r2c']
  dsp_fft2d: HarborGlowDSPExports['dsp_fft2d']
  dsp_fft2d_r2c: HarborGlowDSPExports['dsp_fft2d_r2c']
  dsp_hull_sample_batch: HarborGlowDSPExports['dsp_hull_sample_batch']
  dsp_heightfield_sample_batch: HarborGlowDSPExports['dsp_heightfield_sample_batch']
  dsp_ocean_displace_batch: HarborGlowDSPExports['dsp_ocean_displace_batch']
  dsp_convolver_create: HarborGlowDSPExports['dsp_convolver_create']
  dsp_convolver_process: HarborGlowDSPExports['dsp_convolver_process']
  dsp_convolver_reset: HarborGlowDSPExports['dsp_convolver_reset']
  dsp_convolver_destroy: HarborGlowDSPExports['dsp_convolver_destroy']
  dsp_generate_room_ir: HarborGlowDSPExports['dsp_generate_room_ir']
}

export type WasmStatus = 'idle' | 'loading' | 'ready' | 'unavailable'

/**
 * A bound WASM instance plus the facade's reusable heap scratch region.
 * Modules receive `null` when the JS fallback should run.
 */
export interface DspHeap {
  readonly raw: RawWasmInstance
  /** Pointer to at least `floats` × 4 bytes of reusable scratch heap. */
  scratch(floats: number): number
}
