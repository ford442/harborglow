import { test } from './helpers'

/**
 * GLB hull pipeline resilience.
 *
 * Hero models are preloaded during the loading screen only when a WebGPU
 * adapter exists (see `preloadShipModels`); CI SwiftShader has none, so the
 * "nothing is fetched without WebGPU" assertion lives in
 * network-hygiene.spec.ts. Canvas-dependent fallback shots are deferred with
 * WebGL restore.
 */
test.describe('Ship GLB pipeline', () => {
  test.skip('missing GLBs (404) fall back to procedural hulls', () => {
    // Needs a live WebGPU canvas — deferred with WebGL restore.
  })

  test.skip('corrupt GLB payloads do not blank the harbor', () => {
    // Needs a live WebGPU canvas — deferred with WebGL restore.
  })
})
