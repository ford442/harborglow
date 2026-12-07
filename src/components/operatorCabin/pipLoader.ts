import type { PipFeedHandle } from '../../systems/dashboard/dashboardFeed3d'

// =============================================================================
// PIP LOADER — the only path to the 3D feed chunk.
//
// `import()` keeps Three's WebGPU/TSL feed code out of the GameShell chunk (it
// is fetched only with `?dash3d=1`), and gives tests one module to mock instead
// of the Three-dependent controller.
// =============================================================================

export async function loadPipFeed(canvas: HTMLCanvasElement): Promise<PipFeedHandle> {
  const mod = await import('./dash3d/pipFeed')
  return mod.createPipFeed({ canvas })
}
