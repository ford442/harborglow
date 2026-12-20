// =============================================================================
// dsp/math.ts — scalar/audio math: JS fallbacks for every WASM export plus
// the heap-marshalling helpers for additive synthesis, 1-D FFT and RMS.
// =============================================================================

import type { DspHeap, HarborGlowDSPExports } from './types'

function jsFftR2C(
  input: ArrayLike<number>,
  outReal: Float32Array,
  outImag: Float32Array,
  log2N: number,
): void {
  if (log2N < 1 || log2N > 12) return
  const N = 1 << log2N
  if (log2N === 1) {
    outReal[0] = input[0] + input[1]
    outImag[0] = 0
    outReal[1] = input[0] - input[1]
    outImag[1] = 0
    return
  }

  const M = N / 2
  const log2M = log2N - 1
  const bitrev = new Int32Array(M)
  for (let i = 0; i < M; i++) {
    let rev = 0
    for (let bit = 0; bit < log2M; bit++) {
      if ((i >> bit) & 1) rev |= 1 << (log2M - 1 - bit)
    }
    bitrev[i] = rev
  }

  const workRe = new Float32Array(M)
  const workIm = new Float32Array(M)
  for (let i = 0; i < M; i++) {
    workRe[bitrev[i]] = input[2 * i]
    workIm[bitrev[i]] = input[2 * i + 1]
  }

  const twRe = new Float32Array(M)
  const twIm = new Float32Array(M)
  for (let i = 0; i < M; i++) {
    const theta = -2 * Math.PI * i / M
    twRe[i] = Math.cos(theta)
    twIm[i] = Math.sin(theta)
  }

  for (let s = 1; s <= log2M; s++) {
    const m = 1 << s
    const half = m / 2
    const stride = M / m
    for (let k = 0; k < M; k += m) {
      for (let j = 0; j < half; j++) {
        const tw = j * stride
        const wr = twRe[tw]
        const wi = twIm[tw]
        const hi = k + j + half
        const lo = k + j
        const tReal = wr * workRe[hi] - wi * workIm[hi]
        const tImag = wr * workIm[hi] + wi * workRe[hi]
        const uReal = workRe[lo]
        const uImag = workIm[lo]
        workRe[lo] = uReal + tReal
        workIm[lo] = uImag + tImag
        workRe[hi] = uReal - tReal
        workIm[hi] = uImag - tImag
      }
    }
  }

  outReal[0] = workRe[0] + workIm[0]
  outImag[0] = 0
  outReal[M] = workRe[0] - workIm[0]
  outImag[M] = 0
  for (let k = 1; k < M; k++) {
    const zr = workRe[k]
    const zi = workIm[k]
    const znr = workRe[M - k]
    const zni = workIm[M - k]
    const xr = 0.5 * (zr + znr)
    const xi = 0.5 * (zi - zni)
    const yr = 0.5 * (zi + zni)
    const yi = 0.5 * (znr - zr)
    const theta = -2 * Math.PI * k / N
    const wr = Math.cos(theta)
    const wi = Math.sin(theta)
    const re = xr + wr * yr - wi * yi
    const im = xi + wr * yi + wi * yr
    outReal[k] = re
    outImag[k] = im
    outReal[N - k] = re
    outImag[N - k] = -im
  }
}

/** Pure-TypeScript implementations used until (or instead of) the WASM reactor. */
export const jsExports: HarborGlowDSPExports = {
  dsp_mix:   (a, b, t)                    => a + (b - a) * t,
  dsp_clamp: (x, lo, hi)                  => Math.min(Math.max(x, lo), hi),
  dsp_remap: (v, lo1, hi1, lo2, hi2) => {
    if (Math.abs(hi1 - lo1) < 1e-20) return lo2
    return lo2 + (v - lo1) / (hi1 - lo1) * (hi2 - lo2)
  },
  dsp_smooth_step: (t) => {
    const tc = Math.min(Math.max(t, 0), 1)
    return tc * tc * (3 - 2 * tc)
  },
  dsp_smoother_step: (t) => {
    const tc = Math.min(Math.max(t, 0), 1)
    return tc * tc * tc * (tc * (tc * 6 - 15) + 10)
  },
  dsp_sin_approx: (x) => {
    const xpix = x * (Math.PI - x)
    return (16 * xpix) / (5 * Math.PI * Math.PI - 4 * xpix)
  },
  dsp_sin_full: (x) => {
    const TWO_PI = 2 * Math.PI
    x = x - TWO_PI * Math.floor(x / TWO_PI)
    return x < Math.PI ? jsExports.dsp_sin_approx(x) : -jsExports.dsp_sin_approx(x - Math.PI)
  },
  dsp_wave_height: (x, z, time, amp, freq, speed, dirX, dirZ) => {
    const dot = x * dirX + z * dirZ
    const phase = dot * freq + speed * time
    return amp * Math.sin(phase)
  },
  dsp_wave_height_batch: (xsPtr, zsPtr, time, amp, freq, speed, dirX, dirZ, outPtr, count) => {
    // Unused in JS path — waveHeightBatch implements the batch loop directly.
    void xsPtr; void zsPtr; void outPtr
    for (let i = 0; i < count; i++) {
      // no-op — callers use waveHeightBatch helper on WasmDSPSystem
    }
    void time; void amp; void freq; void speed; void dirX; void dirZ
  },
  dsp_additive_synth_sample: (freq, time, harmonics, decay) => {
    const n = Math.min(Math.max(Math.round(harmonics), 1), 64)
    const TWO_PI = 2 * Math.PI
    let sample = 0
    let norm = 0
    for (let k = 1; k <= n; k++) {
      const weight = 1 / Math.pow(k, decay)
      sample += Math.sin(TWO_PI * freq * k * time) * weight
      norm += weight
    }
    return norm > 0 ? sample / norm : 0
  },
  dsp_additive_block: () => {},
  dsp_audio_rms: (_dataPtr, count) => {
    void _dataPtr
    return count <= 0 ? 0 : 0
  },
  dsp_fft_r2c: (_inputPtr, _outRealPtr, _outImagPtr, _log2N) => {
    void _inputPtr; void _outRealPtr; void _outImagPtr; void _log2N
  },
  dsp_fft2d: () => {},
  dsp_fft2d_r2c: () => {},
  dsp_hull_sample_batch: () => {},
  dsp_heightfield_sample_batch: () => {},
  dsp_ocean_displace_batch: () => {},
  dsp_convolver_create: () => 0,
  dsp_convolver_process: () => {},
  dsp_convolver_reset: () => {},
  dsp_convolver_destroy: () => {},
  dsp_generate_room_ir: () => 0,
}

export function additiveBlock(
  wasm: DspHeap | null,
  frequencies: Float32Array,
  amplitudes: Float32Array,
  sampleCount: number,
  sampleRate: number,
  phases: Float32Array,
  output: Float32Array,
): Float32Array {
  const harmonicCount = Math.min(frequencies.length, amplitudes.length, phases.length, 256)
  if (sampleCount <= 0 || harmonicCount <= 0 || sampleRate <= 0) return output

  if (wasm) {
    const raw = wasm.raw
    const outPtr = raw.malloc(sampleCount * 4)
    const frequenciesPtr = raw.malloc(harmonicCount * 4)
    const amplitudesPtr = raw.malloc(harmonicCount * 4)
    const phasesPtr = raw.malloc(harmonicCount * 4)
    try {
      new Float32Array(raw.memory.buffer, frequenciesPtr, harmonicCount)
        .set(frequencies.subarray(0, harmonicCount))
      new Float32Array(raw.memory.buffer, amplitudesPtr, harmonicCount)
        .set(amplitudes.subarray(0, harmonicCount))
      new Float32Array(raw.memory.buffer, phasesPtr, harmonicCount)
        .set(phases.subarray(0, harmonicCount))
      raw.dsp_additive_block(
        outPtr, sampleCount, frequenciesPtr, amplitudesPtr, harmonicCount,
        sampleRate, phasesPtr,
      )
      output.set(new Float32Array(raw.memory.buffer, outPtr, sampleCount))
      phases.set(new Float32Array(raw.memory.buffer, phasesPtr, harmonicCount), 0)
    } finally {
      raw.free(outPtr)
      raw.free(frequenciesPtr)
      raw.free(amplitudesPtr)
      raw.free(phasesPtr)
    }
    return output
  }

  const twoPi = Math.PI * 2
  for (let sample = 0; sample < sampleCount; sample++) {
    let value = 0
    for (let harmonic = 0; harmonic < harmonicCount; harmonic++) {
      value += Math.sin(phases[harmonic]) * amplitudes[harmonic]
      phases[harmonic] = (
        phases[harmonic] + twoPi * frequencies[harmonic] / sampleRate
      ) % twoPi
    }
    output[sample] = value
  }
  return output
}

export function fftR2C(
  wasm: DspHeap | null, input: Float32Array, log2N: number,
): { real: Float32Array, imag: Float32Array } {
  const N = 1 << log2N
  const real = new Float32Array(N)
  const imag = new Float32Array(N)
  if (wasm) {
    const raw = wasm.raw
    const ptr = wasm.scratch(N * 3)
    const inputPtr = ptr
    const outRealPtr = ptr + N * 4
    const outImagPtr = ptr + N * 8
    new Float32Array(raw.memory.buffer, inputPtr, N).set(input.subarray(0, N))
    raw.dsp_fft_r2c(inputPtr, outRealPtr, outImagPtr, log2N)
    real.set(new Float32Array(raw.memory.buffer, outRealPtr, N))
    imag.set(new Float32Array(raw.memory.buffer, outImagPtr, N))
    return { real, imag }
  }
  jsFftR2C(input, real, imag, log2N)
  return { real, imag }
}

export function audioRms(wasm: DspHeap | null, data: Float32Array): number {
  if (data.length === 0) return 0
  if (wasm) {
    const raw = wasm.raw
    const ptr = wasm.scratch(data.length)
    new Float32Array(raw.memory.buffer, ptr, data.length).set(data)
    return raw.dsp_audio_rms(ptr, data.length)
  }
  let sum = 0
  for (let i = 0; i < data.length; i++) sum += data[i] * data[i]
  return Math.sqrt(sum / data.length)
}
