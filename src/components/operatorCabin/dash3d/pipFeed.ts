import * as THREE from 'three'
import { NodeMaterial, QuadMesh } from 'three/webgpu'
import { renderOutput, texture as tslTexture, vec4 } from 'three/tsl'
import { _roots, addAfterEffect } from '@react-three/fiber'
import { getLiveRenderer } from '../../../rendering/liveRenderer'
import {
  DASH3D_HEIGHT,
  DASH3D_MAX_FPS,
  DASH3D_WIDTH,
  pipFrameDue,
  type PipFeedHandle,
} from '../../../systems/dashboard/dashboardFeed3d'

// =============================================================================
// PIP FEED — Stage 2 spike: ONE live 3D picture-in-picture for the dashboard.
//
// Technique: secondary camera + render target, NOT drei <View> / <RenderTexture>
// (see docs/systems/DASHBOARD.md "Stage 2" for why).
//
//   main scene ──render(pipCamera)──▶ HalfFloat RT (linear HDR, no tone map)
//   RT ──QuadMesh renderOutput(ACES, sRGB)──▶ RGBA8 RT (display-ready bytes)
//   RGBA8 RT ──copyTextureToBuffer──▶ staging ring ──mapAsync──▶ ImageData
//   ImageData ──putImageData──▶ the panel's existing 2D canvas (HUD drawn on top)
//
// Why not three's readRenderTargetPixelsAsync: in 0.183.1 it creates a MAP_READ
// buffer per call and never unmaps or destroys it. At 30 Hz that is a steady
// stream of leaked staging buffers, so this keeps a small persistent ring.
//
// This is a lazy chunk (components/operatorCabin/pipLoader.ts) and is only
// imported with `?dash3d=1`. It reaches the live scene through R3F's `_roots`
// and `addAfterEffect`, so no scene file has to mount it. Rendering happens
// *after* R3F's own render for the frame, so the main RenderPipeline (bloom +
// SSR) is never interleaved with it and the PiP stays independent of both.
// Anything unexpected throws into `fail()`: the feed goes dead, releases its GPU
// resources and the panel falls back to the 2D drawer.
// =============================================================================

const RING_SIZE = 2
const ROOT_TIMEOUT_MS = 8000

/** What this module needs from the renderer (three's WebGPURenderer, typed loosely on purpose). */
interface PipRenderer {
  domElement?: HTMLCanvasElement
  toneMapping: THREE.ToneMapping
  render(scene: THREE.Object3D, camera: THREE.Camera): void
  setRenderTarget(target: THREE.RenderTarget | null): void
  getRenderTarget(): THREE.RenderTarget | null
  info: { render: { drawCalls: number; triangles: number; calls: number } }
  backend?: {
    isWebGPUBackend?: boolean
    device?: GPUDevice
    get(object: unknown): { texture?: GPUTexture } | undefined
  }
}

export interface PipFeedStats {
  /** PiP frames rendered and submitted. */
  frames: number
  /** Frames whose readback completed and reached the ImageData. */
  painted: number
  /** Main-thread time to record + submit one PiP frame (not GPU time). */
  cpuMsAvg: number
  cpuMsMax: number
  /** CPU time of the very first PiP frame (includes pipeline compilation). */
  firstFrameCpuMs: number
  /** Submit → ImageData ready. */
  latencyMsAvg: number
  latencyMsMax: number
  /** Draw calls / triangles of the last PiP scene pass (renderer.info delta). */
  drawCalls: number
  triangles: number
  /** GPU buffers this feed has created (constant = no per-frame allocation). */
  buffersCreated: number
  width: number
  height: number
  active: boolean
  error: string | null
}

export interface PipFeed extends PipFeedHandle {
  stats(): PipFeedStats
}

export interface PipFeedOptions {
  width?: number
  height?: number
  maxFps?: number
  rootTimeoutMs?: number
}

interface Pose {
  position: [number, number, number]
  lookAt: [number, number, number]
  fov: number
}

interface Slot {
  buffer: GPUBuffer
  busy: boolean
}

function resolveRoot(): { gl: PipRenderer; scene: THREE.Scene } | null {
  const gl = getLiveRenderer() as unknown as PipRenderer | null
  const canvas = gl?.domElement
  if (!gl || !canvas) return null
  const state = _roots.get(canvas)?.store.getState()
  const scene = state?.scene
  return scene ? { gl, scene } : null
}

/** The cabin can mount before the Canvas has finished creating its renderer. */
async function waitForRoot(timeoutMs: number): Promise<{ gl: PipRenderer; scene: THREE.Scene }> {
  const start = performance.now()
  for (;;) {
    const root = resolveRoot()
    if (root) return root
    if (performance.now() - start > timeoutMs) throw new Error('dash3d: R3F root / live renderer not available')
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
}

function finiteVec(v: ArrayLike<number>): v is [number, number, number] {
  return v.length >= 3 && Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2])
}

export async function createPipFeed(options: PipFeedOptions = {}): Promise<PipFeed> {
  const width = options.width ?? DASH3D_WIDTH
  const height = options.height ?? DASH3D_HEIGHT
  const maxFps = options.maxFps ?? DASH3D_MAX_FPS

  const { gl, scene } = await waitForRoot(options.rootTimeoutMs ?? ROOT_TIMEOUT_MS)
  const backend = gl.backend
  const device = backend?.device
  if (!backend || !backend.isWebGPUBackend || !device || typeof backend.get !== 'function') {
    throw new Error('dash3d: renderer is not a WebGPU renderer with an accessible device')
  }

  const bytesPerRow = Math.ceil((width * 4) / 256) * 256
  const rowBytes = width * 4
  let buffersCreated = 0

  // Linear HDR scene target: the renderer applies no tone mapping or colour
  // conversion when rendering to a non-output target, so the next pass does it.
  const sceneRT = new THREE.RenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: true, samples: 0 })
  const outRT = new THREE.RenderTarget(width, height, { type: THREE.UnsignedByteType, depthBuffer: false, samples: 0 })
  const material = new NodeMaterial()
  material.depthTest = false
  material.depthWrite = false
  material.fragmentNode = vec4(renderOutput(tslTexture(sceneRT.texture), gl.toneMapping, THREE.SRGBColorSpace).rgb, 1)
  const quad = new QuadMesh(material)
  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000)

  const ring: Slot[] = []
  for (let i = 0; i < RING_SIZE; i++) {
    buffersCreated++
    ring.push({
      buffer: device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
      busy: false,
    })
  }

  const image = new ImageData(width, height)
  const debugHandle = { stats: () => feed.stats() }
  let scratch: CanvasRenderingContext2D | null = null

  let pose: Pose | null = null
  let active = true
  let released = false
  let failure: Error | null = null
  let hasFrame = false
  let lastRenderMs: number | null = null

  const stats = {
    frames: 0, painted: 0, cpuMsTotal: 0, cpuMsMax: 0, firstFrameCpuMs: 0,
    latencyMsTotal: 0, latencyMsMax: 0, drawCalls: 0, triangles: 0,
  }

  function release(): void {
    if (released) return
    released = true
    removeEffect()
    for (const slot of ring) {
      try { slot.buffer.destroy() } catch { /* already gone */ }
    }
    sceneRT.dispose()
    outRT.dispose()
    material.dispose()
    if (typeof window !== 'undefined') {
      const w = window as unknown as { harborglowDash3d?: unknown }
      if (w.harborglowDash3d === debugHandle) delete w.harborglowDash3d
    }
  }

  function fail(err: unknown): void {
    if (failure) return
    failure = err instanceof Error ? err : new Error(String(err))
    console.warn('🎥 dash3d: 3D hook feed failed, falling back to the 2D feed', failure)
    release()
  }

  function applyPose(p: Pose): void {
    camera.position.set(p.position[0], p.position[1], p.position[2])
    // Same pole handling as projectToFeed: looking (almost) straight down/up uses -Z as "up".
    const dx = p.lookAt[0] - p.position[0]
    const dy = p.lookAt[1] - p.position[1]
    const dz = p.lookAt[2] - p.position[2]
    const len = Math.hypot(dx, dy, dz)
    if (len > 1e-6 && Math.abs(dy / len) > 0.98) camera.up.set(0, 0, -1)
    else camera.up.set(0, 1, 0)
    camera.lookAt(p.lookAt[0], p.lookAt[1], p.lookAt[2])
    if (camera.fov !== p.fov) {
      camera.fov = p.fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }

  function renderOnce(slot: Slot): void {
    const cpuStart = performance.now()
    applyPose(pose as Pose)

    const info = gl.info.render
    const drawCallsBefore = info.drawCalls
    const trianglesBefore = info.triangles
    const previous = gl.getRenderTarget()
    try {
      gl.setRenderTarget(sceneRT)
      gl.render(scene, camera)
      stats.drawCalls = info.drawCalls - drawCallsBefore
      stats.triangles = info.triangles - trianglesBefore
      gl.setRenderTarget(outRT)
      quad.render(gl as never)
    } finally {
      gl.setRenderTarget(previous)
    }

    const gpuTexture = backend!.get(outRT.texture)?.texture
    if (!gpuTexture) throw new Error('dash3d: output target has no GPU texture')
    const encoder = device!.createCommandEncoder()
    encoder.copyTextureToBuffer({ texture: gpuTexture }, { buffer: slot.buffer, bytesPerRow }, { width, height })
    device!.queue.submit([encoder.finish()])

    const submittedAt = performance.now()
    const cpu = submittedAt - cpuStart
    if (stats.frames === 0) stats.firstFrameCpuMs = cpu
    stats.frames++
    stats.cpuMsTotal += cpu
    stats.cpuMsMax = Math.max(stats.cpuMsMax, cpu)

    slot.busy = true
    slot.buffer.mapAsync(GPUMapMode.READ).then(
      () => {
        if (released) return
        try {
          const src = new Uint8Array(slot.buffer.getMappedRange())
          if (bytesPerRow === rowBytes) {
            image.data.set(src.subarray(0, rowBytes * height))
          } else {
            for (let y = 0; y < height; y++) {
              image.data.set(src.subarray(y * bytesPerRow, y * bytesPerRow + rowBytes), y * rowBytes)
            }
          }
        } finally {
          slot.buffer.unmap()
          slot.busy = false
        }
        hasFrame = true
        const latency = performance.now() - submittedAt
        stats.painted++
        stats.latencyMsTotal += latency
        stats.latencyMsMax = Math.max(stats.latencyMsMax, latency)
      },
      (err) => {
        slot.busy = false
        // A buffer destroyed while its map was pending rejects; that is just teardown.
        if (!released) fail(err)
      },
    )
  }

  const removeEffect = addAfterEffect(() => {
    if (released || !active || pose === null) return
    const slot = ring.find((s) => !s.busy)
    const now = performance.now()
    if (!pipFrameDue(now, lastRenderMs, slot === undefined, maxFps)) return
    lastRenderMs = now
    try {
      renderOnce(slot as Slot)
    } catch (err) {
      fail(err)
    }
  })

  const feed: PipFeed = {
    setCamera(cam) {
      if (!finiteVec(cam.position) || !finiteVec(cam.lookAt) || !Number.isFinite(cam.fov)) return
      pose = {
        position: [cam.position[0], cam.position[1], cam.position[2]],
        lookAt: [cam.lookAt[0], cam.lookAt[1], cam.lookAt[2]],
        fov: Math.min(120, Math.max(10, cam.fov)),
      }
    },
    paint(ctx, w, h) {
      if (!hasFrame || released) return false
      if (w === width && h === height) {
        ctx.putImageData(image, 0, 0)
        return true
      }
      if (!scratch) {
        const c = document.createElement('canvas')
        c.width = width
        c.height = height
        scratch = c.getContext('2d')
      }
      if (!scratch) return false
      scratch.putImageData(image, 0, 0)
      ctx.drawImage(scratch.canvas, 0, 0, w, h)
      return true
    },
    setActive(next) {
      if (next && !active) lastRenderMs = null
      active = next
    },
    error() {
      return failure
    },
    dispose() {
      release()
    },
    stats() {
      return {
        frames: stats.frames,
        painted: stats.painted,
        cpuMsAvg: stats.frames ? stats.cpuMsTotal / stats.frames : 0,
        cpuMsMax: stats.cpuMsMax,
        firstFrameCpuMs: stats.firstFrameCpuMs,
        latencyMsAvg: stats.painted ? stats.latencyMsTotal / stats.painted : 0,
        latencyMsMax: stats.latencyMsMax,
        drawCalls: stats.drawCalls,
        triangles: stats.triangles,
        buffersCreated,
        width,
        height,
        active,
        error: failure ? failure.message : null,
      }
    },
  }

  // Opt-in flag only (`?dash3d=1`): lets the measurement harness read the feed's stats.
  if (typeof window !== 'undefined') (window as unknown as { harborglowDash3d?: unknown }).harborglowDash3d = debugHandle

  return feed
}
