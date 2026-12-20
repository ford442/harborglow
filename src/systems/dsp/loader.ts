// =============================================================================
// dsp/loader.ts — fetch + instantiate harborglow_dsp(_simd).wasm and verify
// that every export the facade binds is present.
// =============================================================================

import { wasmAssetBase } from '../wasmBase'
import type { RawWasmInstance } from './types'

/** Tiny WASM module that returns v128; used to feature-detect SIMD. */
const WASM_SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8,
  0, 65, 0, 253, 15, 253, 98, 11,
])

export function wasmSimdSupported(): boolean {
  try {
    return WebAssembly.validate(WASM_SIMD_PROBE)
  } catch {
    return false
  }
}

export function isDev(): boolean {
  return typeof import.meta !== 'undefined' &&
    Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV)
}

/** Throw if the instance lacks an export; run the reactor's `_initialize`. */
export function validateInstance(
  exp: RawWasmInstance, required: ReadonlyArray<keyof RawWasmInstance>,
): RawWasmInstance {
  for (const fn of required) {
    if (exp[fn] === undefined) {
      throw new Error(`WASM export missing: ${fn}`)
    }
  }
  if (exp._initialize) exp._initialize()
  return exp
}

/**
 * Try the SIMD artifact (when the engine validates v128) then the scalar one.
 * `bind` runs on each instantiated candidate; a throw moves on to the next.
 * Rejects with the last error when no variant binds.
 */
export async function loadDspWasm(
  imports: WebAssembly.Imports,
  bind: (exp: RawWasmInstance, simd: boolean) => void,
): Promise<void> {
  const base = wasmAssetBase()
  const candidates: Array<{ url: string; simd: boolean }> = []
  if (wasmSimdSupported()) {
    candidates.push({ url: `${base}harborglow_dsp_simd.wasm`, simd: true })
  }
  candidates.push({ url: `${base}harborglow_dsp.wasm`, simd: false })

  let lastError: unknown
  for (const candidate of candidates) {
    try {
      const response = await fetch(candidate.url)
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} fetching ${candidate.url}`)
      }
      const buffer = await response.arrayBuffer()
      const { instance } = await WebAssembly.instantiate(buffer, imports)
      bind(instance.exports as unknown as RawWasmInstance, candidate.simd)
      return
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('No DSP WASM variant available')
}
