// =============================================================================
// SHIP MODEL PRELOAD — probe, fetch, and cache priority GLB hulls
// =============================================================================

import { useGLTF } from '@react-three/drei'
import { LoadingManager } from 'three'
import { hasWebgpuAdapter } from '../rendering/webgpuProbe'
import type { ShipType } from '../store/gameStoreTypes'
import { configureDreiGltf, createConfiguredGltfLoader } from './configureGltfLoader'
import { extractAttachmentPoints } from './extractAttachmentPoints'
import {
  getShipModelCacheEntry,
  setShipModelCacheEntry,
} from './shipModelCache'
import {
  getShipGlbContract,
  getShipModelUrl,
  listGlbContracts,
} from './shipModelRegistry'
import type { ShipModelPreloadProgress } from './shipModelContract'

export type PreloadShipModelsOptions = {
  /** Defaults to all priority GLB contracts (cruise, container, tanker). */
  shipTypes?: ShipType[]
  onProgress?: (progress: ShipModelPreloadProgress) => void
  /**
   * Cancels the preload on purpose: in-flight requests are aborted, no further
   * ones start, and nothing is cached as unavailable (an aborted load says
   * nothing about the file, so it must not demote the hull to procedural).
   */
  signal?: AbortSignal
}

async function probeModelUrl(url: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(url, { method: 'HEAD', cache: 'no-cache', signal })
    if (response.ok) return true
    // Some static hosts don't support HEAD — fall back to a tiny ranged GET.
    if (response.status === 405 || response.status === 501) {
      const getResponse = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-15' },
        cache: 'no-cache',
        signal,
      })
      return getResponse.ok
    }
    return false
  } catch {
    // Also reached on abort; callers check `signal.aborted` before trusting `false`.
    return false
  }
}

async function loadAndCacheShipModel(
  shipType: ShipType,
  url: string,
  signal?: AbortSignal,
): Promise<void> {
  const contract = getShipGlbContract(shipType)
  // A private manager scopes cancellation to this one load.
  const manager = new LoadingManager()
  const abort = () => manager.abort()
  signal?.addEventListener('abort', abort, { once: true })
  try {
    signal?.throwIfAborted()
    const gltf = await createConfiguredGltfLoader(manager).loadAsync(url)
    // Don't start drei's warm-up fetch (below) for a preload that was cancelled.
    signal?.throwIfAborted()
    const attachments = extractAttachmentPoints(
      gltf.scene,
      contract.attachmentNodeIds,
      contract.attachmentSocketMap,
    )

    setShipModelCacheEntry(shipType, {
      available: true,
      url,
      attachments,
    })
  } finally {
    signal?.removeEventListener('abort', abort)
  }

  // Warm drei cache so in-scene useGLTF hits the same asset.
  await useGLTF.preload(url, false, true)
}

function markUnavailable(shipType: ShipType, url: string): void {
  setShipModelCacheEntry(shipType, {
    available: false,
    url,
    attachments: {},
  })
}

/**
 * Probe and preload every GLB-capable ship (heroes + stretch fleet). Missing
 * files are cached as unavailable so runtime never throws on 404 —
 * ProceduralShip keeps rendering.
 */
export async function preloadShipModels(options: PreloadShipModelsOptions = {}): Promise<void> {
  configureDreiGltf()

  const contracts = options.shipTypes
    ? listGlbContracts().filter((c) => options.shipTypes!.includes(c.shipType))
    : listGlbContracts()

  const total = contracts.length
  let loaded = 0

  const report = (label: string) => {
    options.onProgress?.({
      loaded,
      total,
      label,
      percent: total === 0 ? 100 : Math.round((loaded / total) * 100),
    })
  }

  const { signal } = options
  if (signal?.aborted) return

  // WebGPU is required (no WebGL scene), so on a machine with no adapter the
  // harbor never renders and every byte below would be wasted. Check before the
  // first request; skipped models are simply never cached (GameShell shows the
  // WebGPU-required overlay either way).
  if (!(await hasWebgpuAdapter())) {
    loaded = total
    report('WebGPU unavailable — skipping ship models')
    return
  }
  if (signal?.aborted) return

  for (const contract of contracts) {
    if (signal?.aborted) return

    const url = getShipModelUrl(contract.shipType)
    if (!url) {
      loaded += 1
      report(`Skipped ${contract.shipType} (no registry URL)`)
      continue
    }

    report(`Checking ${contract.filename}…`)

    const exists = await probeModelUrl(url, signal)
    if (signal?.aborted) return
    if (!exists) {
      markUnavailable(contract.shipType, url)
      loaded += 1
      report(`${contract.filename} not found — procedural fallback`)
      continue
    }

    try {
      report(`Loading ${contract.filename}…`)
      await loadAndCacheShipModel(contract.shipType, url, signal)
      loaded += 1
      report(`Loaded ${contract.filename}`)
    } catch (error) {
      if (signal?.aborted) return
      console.warn(`[shipModels] Failed to load ${url}`, error)
      markUnavailable(contract.shipType, url)
      loaded += 1
      report(`${contract.filename} failed — procedural fallback`)
    }
  }

  report('Ship models ready')
}

/** Preload a single ship type (lazy chunk entry point). */
export async function preloadShipModel(shipType: ShipType): Promise<boolean> {
  const existing = getShipModelCacheEntry(shipType)
  if (existing) return existing.available

  const url = getShipModelUrl(shipType)
  if (!url) {
    markUnavailable(shipType, '')
    return false
  }

  // No adapter, no harbor: don't fetch, and don't cache a verdict on the file.
  if (!(await hasWebgpuAdapter())) return false

  configureDreiGltf()
  const exists = await probeModelUrl(url)
  if (!exists) {
    markUnavailable(shipType, url)
    return false
  }

  try {
    await loadAndCacheShipModel(shipType, url)
    return true
  } catch {
    markUnavailable(shipType, url)
    return false
  }
}

export function preloadPriorityShipModels(): void {
  for (const contract of listGlbContracts()) {
    const url = getShipModelUrl(contract.shipType)
    if (!url || !getShipModelCacheEntry(contract.shipType)?.available) continue
    useGLTF.preload(url, false, true)
  }
}
