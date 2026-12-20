// =============================================================================
// dsp/ocean.ts — Gerstner / FFT-ocean queries: batch wave heights, 2-D FFTs
// (matching ../ocean/fft2d.ts), displacement and hull samplers, and the
// uploaded heightfield used by Rapier buoyancy.
// =============================================================================

import { fft2d as jsFft2d, fft2dR2C as jsFft2dR2C, fft2dC2R as jsFft2dC2R } from '../ocean/fft2d'
import { jsExports } from './math'
import type { DspHeap } from './types'

const HULL_NORMAL_DELTA = 0.3
const HULL_MAX_COUNT = 256
const HULL_MAX_LAYERS = 16

function wrapGridIndex(value: number, n: number): number {
  const wrapped = value % n
  return wrapped < 0 ? wrapped + n : wrapped
}

function sampleHeightfieldJs(
  grid: ArrayLike<number>, n: number, patchSize: number, x: number, z: number,
): number {
  const cellsPerMetre = n / patchSize
  const gx = x * cellsPerMetre
  const gz = z * cellsPerMetre
  const x0 = Math.floor(gx)
  const z0 = Math.floor(gz)
  const tx = gx - x0
  const tz = gz - z0
  const col0 = wrapGridIndex(x0, n)
  const col1 = wrapGridIndex(x0 + 1, n)
  const row0 = wrapGridIndex(z0, n)
  const row1 = wrapGridIndex(z0 + 1, n)
  const h00 = grid[row0 * n + col0]
  const h10 = grid[row0 * n + col1]
  const h01 = grid[row1 * n + col0]
  const h11 = grid[row1 * n + col1]
  const top = h00 + (h10 - h00) * tx
  const bottom = h01 + (h11 - h01) * tx
  return top + (bottom - top) * tz
}

function writeNormal(hL: number, hR: number, hD: number, hU: number, out: Float32Array, i: number) {
  let nx = hL - hR
  let ny = 2 * HULL_NORMAL_DELTA
  let nz = hD - hU
  const len = Math.hypot(nx, ny, nz)
  if (len > 1e-12) {
    nx /= len
    ny /= len
    nz /= len
  } else {
    nx = 0
    ny = 1
    nz = 0
  }
  out[i * 3] = nx
  out[i * 3 + 1] = ny
  out[i * 3 + 2] = nz
}

function gerstnerSumJs(
  x: number, z: number, time: number, layers: ArrayLike<number>, nLayers: number,
): number {
  let height = 0
  for (let layer = 0; layer < nLayers; layer++) {
    const o = layer * 5
    height += jsExports.dsp_wave_height(
      x, z, time, layers[o], layers[o + 1], layers[o + 2], layers[o + 3], layers[o + 4],
    )
  }
  return height
}

/**
 * Evaluate one Gerstner layer for many (x,z) positions.
 * Writes heights into `heights`.
 */
export function waveHeightBatch(
  wasm: DspHeap | null,
  xs: Float32Array | number[],
  zs: Float32Array | number[],
  time: number,
  amp: number,
  freq: number,
  speed: number,
  dirX: number,
  dirZ: number,
  heights: Float32Array,
): Float32Array {
  const count = xs.length
  if (wasm) {
    const raw = wasm.raw
    const ptr = wasm.scratch(count * 3)
    const xsPtr = ptr
    const zsPtr = ptr + count * 4
    const outPtr = ptr + count * 8
    const heap = new Float32Array(raw.memory.buffer)
    const xsOff = xsPtr / 4
    const zsOff = zsPtr / 4
    const outOff = outPtr / 4
    for (let i = 0; i < count; i++) {
      heap[xsOff + i] = xs[i]
      heap[zsOff + i] = zs[i]
    }
    raw.dsp_wave_height_batch(xsPtr, zsPtr, time, amp, freq, speed, dirX, dirZ, outPtr, count)
    heights.set(heap.subarray(outOff, outOff + count))
    return heights
  }

  for (let i = 0; i < count; i++) {
    heights[i] = jsExports.dsp_wave_height(xs[i], zs[i], time, amp, freq, speed, dirX, dirZ)
  }
  return heights
}

/** In-place complex 2-D FFT matching `src/systems/ocean/fft2d.ts`. */
export function fft2d(
  wasm: DspHeap | null, re: Float32Array, im: Float32Array, n: number, inverse: boolean,
): void {
  if (wasm) {
    const raw = wasm.raw
    const cells = n * n
    const ptr = wasm.scratch(cells * 2)
    const rePtr = ptr
    const imPtr = ptr + cells * 4
    new Float32Array(raw.memory.buffer, rePtr, cells).set(re.subarray(0, cells))
    new Float32Array(raw.memory.buffer, imPtr, cells).set(im.subarray(0, cells))
    raw.dsp_fft2d(rePtr, imPtr, n, inverse ? 1 : 0)
    re.set(new Float32Array(raw.memory.buffer, rePtr, cells))
    im.set(new Float32Array(raw.memory.buffer, imPtr, cells))
    return
  }
  jsFft2d(re, im, n, inverse)
}

/** 2-D real-to-complex matching `fft2dR2C` in fft2d.ts (full N×N layout). */
export function fft2dR2C(
  wasm: DspHeap | null, realIn: Float32Array, re: Float32Array, im: Float32Array, n: number,
): void {
  if (wasm) {
    const raw = wasm.raw
    const cells = n * n
    const ptr = wasm.scratch(cells * 3)
    const inPtr = ptr
    const rePtr = ptr + cells * 4
    const imPtr = ptr + cells * 8
    new Float32Array(raw.memory.buffer, inPtr, cells).set(realIn.subarray(0, cells))
    raw.dsp_fft2d_r2c(inPtr, rePtr, imPtr, n, 0)
    re.set(new Float32Array(raw.memory.buffer, rePtr, cells))
    im.set(new Float32Array(raw.memory.buffer, imPtr, cells))
    return
  }
  jsFft2dR2C(realIn, re, im, n)
}

/** 2-D complex-to-real inverse matching `fft2dC2R`. */
export function fft2dC2R(wasm: DspHeap | null, re: Float32Array, im: Float32Array, n: number): void {
  if (wasm) {
    const raw = wasm.raw
    const cells = n * n
    const ptr = wasm.scratch(cells * 2)
    const rePtr = ptr
    const imPtr = ptr + cells * 4
    new Float32Array(raw.memory.buffer, rePtr, cells).set(re.subarray(0, cells))
    new Float32Array(raw.memory.buffer, imPtr, cells).set(im.subarray(0, cells))
    raw.dsp_fft2d_r2c(0, rePtr, imPtr, n, 1)
    re.set(new Float32Array(raw.memory.buffer, rePtr, cells))
    im.set(new Float32Array(raw.memory.buffer, imPtr, cells))
    return
  }
  jsFft2dC2R(re, im, n)
}

export function oceanDisplaceBatch(
  wasm: DspHeap | null,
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
  const count = xs.length
  if (count !== zs.length) {
    throw new Error('oceanDisplaceBatch: xs and zs must have equal length')
  }
  if (count < 1 || count > HULL_MAX_COUNT) return
  if (n < 2 || patchSize <= 0) return

  if (wasm) {
    const raw = wasm.raw
    const cells = n * n
    const ptr = wasm.scratch(cells * 3 + count * 5)
    const hPtr = ptr
    const dxPtr = ptr + cells * 4
    const dzPtr = dxPtr + cells * 4
    const xsPtr = dzPtr + cells * 4
    const zsPtr = xsPtr + count * 4
    const outDxPtr = zsPtr + count * 4
    const outHPtr = outDxPtr + count * 4
    const outDzPtr = outHPtr + count * 4
    new Float32Array(raw.memory.buffer, hPtr, cells).set(height.subarray(0, cells))
    new Float32Array(raw.memory.buffer, dxPtr, cells).set(dispX.subarray(0, cells))
    new Float32Array(raw.memory.buffer, dzPtr, cells).set(dispZ.subarray(0, cells))
    const heap = new Float32Array(raw.memory.buffer)
    const xsOff = xsPtr / 4
    const zsOff = zsPtr / 4
    for (let i = 0; i < count; i++) {
      heap[xsOff + i] = xs[i]
      heap[zsOff + i] = zs[i]
    }
    raw.dsp_ocean_displace_batch(
      hPtr, dxPtr, dzPtr, n, patchSize, xsPtr, zsPtr, count,
      outDxPtr, outHPtr, outDzPtr,
    )
    outDx.set(heap.subarray(outDxPtr / 4, outDxPtr / 4 + count))
    outH.set(heap.subarray(outHPtr / 4, outHPtr / 4 + count))
    outDz.set(heap.subarray(outDzPtr / 4, outDzPtr / 4 + count))
    return
  }

  for (let i = 0; i < count; i++) {
    outDx[i] = sampleHeightfieldJs(dispX, n, patchSize, xs[i], zs[i])
    outH[i] = sampleHeightfieldJs(height, n, patchSize, xs[i], zs[i])
    outDz[i] = sampleHeightfieldJs(dispZ, n, patchSize, xs[i], zs[i])
  }
}

export function hullSampleBatch(
  wasm: DspHeap | null,
  xs: Float32Array | ArrayLike<number>,
  zs: Float32Array | ArrayLike<number>,
  time: number,
  layers: Float32Array | ArrayLike<number>,
  nLayers: number,
  outHeights: Float32Array,
  outNormals: Float32Array,
): void {
  const count = xs.length
  if (count !== zs.length) {
    throw new Error('hullSampleBatch: xs and zs must have equal length')
  }
  if (count < 1 || count > HULL_MAX_COUNT) return
  if (nLayers < 1 || nLayers > HULL_MAX_LAYERS) return

  if (wasm) {
    const raw = wasm.raw
    const layerFloats = nLayers * 5
    const ptr = wasm.scratch(count * 2 + layerFloats + count + count * 3)
    const xsPtr = ptr
    const zsPtr = ptr + count * 4
    const layersPtr = zsPtr + count * 4
    const hPtr = layersPtr + layerFloats * 4
    const nPtr = hPtr + count * 4
    const heap = new Float32Array(raw.memory.buffer)
    const xsOff = xsPtr / 4
    const zsOff = zsPtr / 4
    const layOff = layersPtr / 4
    for (let i = 0; i < count; i++) {
      heap[xsOff + i] = xs[i]
      heap[zsOff + i] = zs[i]
    }
    for (let i = 0; i < layerFloats; i++) heap[layOff + i] = layers[i]
    raw.dsp_hull_sample_batch(xsPtr, zsPtr, count, time, layersPtr, nLayers, hPtr, nPtr)
    outHeights.set(heap.subarray(hPtr / 4, hPtr / 4 + count))
    outNormals.set(heap.subarray(nPtr / 4, nPtr / 4 + count * 3))
    return
  }

  for (let i = 0; i < count; i++) {
    const x = xs[i]
    const z = zs[i]
    outHeights[i] = gerstnerSumJs(x, z, time, layers, nLayers)
    writeNormal(
      gerstnerSumJs(x - HULL_NORMAL_DELTA, z, time, layers, nLayers),
      gerstnerSumJs(x + HULL_NORMAL_DELTA, z, time, layers, nLayers),
      gerstnerSumJs(x, z - HULL_NORMAL_DELTA, time, layers, nLayers),
      gerstnerSumJs(x, z + HULL_NORMAL_DELTA, time, layers, nLayers),
      outNormals, i,
    )
  }
}

/**
 * The last uploaded ocean heightfield, mirrored onto the WASM heap when the
 * reactor is bound so batch samples avoid re-copying the grid every call.
 */
export class OceanHeightfield {
  private _ptr = 0
  private _floats = 0
  private _n = 0
  private _patch = 0
  private _js: Float32Array | null = null

  /** Forget heap pointers after a (re)bind: the new instance owns a fresh heap. */
  resetHeap(): void {
    this._ptr = 0
    this._floats = 0
  }

  upload(wasm: DspHeap | null, grid: Float32Array, n: number, patchSize: number): void {
    this._n = n
    this._patch = patchSize
    this._js = grid
    if (!wasm) return
    const raw = wasm.raw
    const floats = n * n
    if (this._floats < floats) {
      if (this._ptr) raw.free(this._ptr)
      this._ptr = raw.malloc(floats * 4)
      this._floats = floats
    }
    new Float32Array(raw.memory.buffer, this._ptr, floats).set(grid)
  }

  sampleBatch(
    wasm: DspHeap | null,
    xs: Float32Array | ArrayLike<number>,
    zs: Float32Array | ArrayLike<number>,
    outHeights: Float32Array,
    outNormals: Float32Array,
  ): void {
    const count = xs.length
    const n = this._n
    const patch = this._patch
    if (count !== zs.length || n < 2 || patch <= 0) return
    if (count < 1 || count > HULL_MAX_COUNT) return

    if (wasm && this._ptr) {
      const raw = wasm.raw
      const ptr = wasm.scratch(count * 2 + count + count * 3)
      const xsPtr = ptr
      const zsPtr = ptr + count * 4
      const hPtr = zsPtr + count * 4
      const nPtr = hPtr + count * 4
      const heap = new Float32Array(raw.memory.buffer)
      const xsOff = xsPtr / 4
      const zsOff = zsPtr / 4
      for (let i = 0; i < count; i++) {
        heap[xsOff + i] = xs[i]
        heap[zsOff + i] = zs[i]
      }
      raw.dsp_heightfield_sample_batch(
        this._ptr, n, patch, xsPtr, zsPtr, count, hPtr, nPtr,
      )
      outHeights.set(heap.subarray(hPtr / 4, hPtr / 4 + count))
      outNormals.set(heap.subarray(nPtr / 4, nPtr / 4 + count * 3))
      return
    }

    const grid = this._js
    if (!grid) return
    for (let i = 0; i < count; i++) {
      const x = xs[i]
      const z = zs[i]
      outHeights[i] = sampleHeightfieldJs(grid, n, patch, x, z)
      writeNormal(
        sampleHeightfieldJs(grid, n, patch, x - HULL_NORMAL_DELTA, z),
        sampleHeightfieldJs(grid, n, patch, x + HULL_NORMAL_DELTA, z),
        sampleHeightfieldJs(grid, n, patch, x, z - HULL_NORMAL_DELTA),
        sampleHeightfieldJs(grid, n, patch, x, z + HULL_NORMAL_DELTA),
        outNormals, i,
      )
    }
  }
}
