import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// drei pulls in the whole R3F stack; the preload only needs `useGLTF.preload`.
const preload = vi.hoisted(() => vi.fn())
vi.mock('@react-three/drei', () => ({ useGLTF: { preload } }))

import { clearShipModelCache, getShipModelCacheEntry } from '../shipModelCache'
import { preloadShipModel, preloadShipModels } from '../preloadShipModels'
import { listGlbContracts } from '../shipModelRegistry'
import type { ShipModelPreloadProgress } from '../shipModelContract'

const gpuWithAdapter = () => ({ requestAdapter: vi.fn(async () => ({ requestDevice: vi.fn() })) })
const gpuWithoutAdapter = () => ({ requestAdapter: vi.fn(async () => null) })

/** A fetch that answers every URL 404, so the preload never reaches GLTFLoader. */
function stubFetch404() {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({ ok: false, status: 404 }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  clearShipModelCache()
  preload.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('preloadShipModels without WebGPU', () => {
  it('makes no requests when navigator.gpu is missing', async () => {
    vi.stubGlobal('navigator', {})
    const fetchMock = stubFetch404()
    const progress: ShipModelPreloadProgress[] = []

    await preloadShipModels({ onProgress: (p) => progress.push(p) })

    expect(fetchMock).not.toHaveBeenCalled()
    expect(preload).not.toHaveBeenCalled()
    expect(progress.at(-1)).toMatchObject({ percent: 100, label: expect.stringMatching(/WebGPU unavailable/) })
  })

  it('makes no requests when the adapter is null, and caches no verdict on the files', async () => {
    const gpu = gpuWithoutAdapter()
    vi.stubGlobal('navigator', { gpu })
    const fetchMock = stubFetch404()

    await preloadShipModels()

    expect(gpu.requestAdapter).toHaveBeenCalledTimes(1)
    expect(fetchMock).not.toHaveBeenCalled()
    for (const contract of listGlbContracts()) {
      // Not "unavailable": the file was never probed, so a later WebGPU run still loads it.
      expect(getShipModelCacheEntry(contract.shipType)).toBeUndefined()
    }
  })

  it('preloadShipModel (single) is also gated and does not cache a verdict', async () => {
    vi.stubGlobal('navigator', { gpu: gpuWithoutAdapter() })
    const fetchMock = stubFetch404()
    const [first] = listGlbContracts()

    await expect(preloadShipModel(first.shipType)).resolves.toBe(false)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(getShipModelCacheEntry(first.shipType)).toBeUndefined()
  })
})

describe('preloadShipModels with a WebGPU adapter', () => {
  it('probes each model with one HEAD and marks a 404 as procedural', async () => {
    vi.stubGlobal('navigator', { gpu: gpuWithAdapter() })
    const fetchMock = stubFetch404()
    const contracts = listGlbContracts()

    await preloadShipModels()

    expect(fetchMock).toHaveBeenCalledTimes(contracts.length)
    for (const [, init] of fetchMock.mock.calls) expect(init?.method).toBe('HEAD')
    for (const contract of contracts) {
      expect(getShipModelCacheEntry(contract.shipType)?.available).toBe(false)
    }
  })
})

describe('preloadShipModels cancellation', () => {
  it('does nothing when the signal is already aborted', async () => {
    const gpu = gpuWithAdapter()
    vi.stubGlobal('navigator', { gpu })
    const fetchMock = stubFetch404()
    const controller = new AbortController()
    controller.abort()

    await preloadShipModels({ signal: controller.signal })

    expect(gpu.requestAdapter).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('aborting mid-probe stops further requests and caches nothing as unavailable', async () => {
    vi.stubGlobal('navigator', { gpu: gpuWithAdapter() })
    const controller = new AbortController()
    // The first probe is cancelled the way a real fetch is: it rejects once the signal fires.
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const done = preloadShipModels({ signal: controller.signal })
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    controller.abort()
    await done

    expect(fetchMock).toHaveBeenCalledTimes(1)
    for (const contract of listGlbContracts()) {
      expect(getShipModelCacheEntry(contract.shipType)).toBeUndefined()
    }
  })
})
