import * as THREE from 'three'
import { CanvasTarget, NodeMaterial, QuadMesh } from 'three/webgpu'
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
import { fxNowMs } from '../../../utils/fx'

// =============================================================================
// PIP FEED — Stage 2 spike: ONE live 3D picture-in-picture for the dashboard.
//
// Technique: secondary camera + a second canvas (three's CanvasTarget) on the
// SAME WebGPU device. NOT drei <View> / <RenderTexture> (docs/systems/DASHBOARD.md
// "Stage 2" has the reasons), and no CPU readback:
//
//   after R3F has rendered the frame:
//     renderer.setRenderTarget(sceneRT)          // own 320×240 HalfFloat RT, linear
//     renderer.render(scene, pipCamera)
//     renderer.setCanvasTarget(pip)              // a second <canvas> in the panel
//     quad.render(renderer)                      // renderOutput(ACES, sRGB) → canvas
//     renderer.setCanvasTarget(main)             // always restored
//
// The panel stacks its 2D HUD canvas (transparent while the PiP is live) over
// this canvas, so the browser composites the two and nothing crosses to the CPU.
//
// Why an own render target + output quad instead of `renderer.render(scene, cam)`
// straight into the CanvasTarget: a canvas render that needs tone mapping or an
// sRGB conversion goes through three's ONE shared frame-buffer target, which is
// resized to the current canvas on every such render. The main view uses it too,
// so alternating canvases (1440×900 ↔ 320×240) reallocated a colour + MSAA +
// depth texture set for each size every frame (measured: ~6 textures/frame).
// Drawing into our own RT and converting in the quad's shader (the same trick
// as three's RenderPipeline: tone mapping off, working colour space) never
// touches the shared target.
// A render-target + mapAsync readback into the 2D canvas was built first and
// replaced (see the doc and git history): it adds a CPU round trip, and three
// 0.183.1's own readRenderTargetPixelsAsync never unmaps or destroys its
// staging buffer.
//
// This is a lazy chunk (components/operatorCabin/pipLoader.ts), imported only
// with `?dash3d=1`. It reaches the live scene through R3F's `_roots` and
// `addAfterEffect`, so no scene file has to mount it. Rendering happens *after*
// R3F's own render, so the main RenderPipeline (bloom + SSR) is never
// interleaved with it; the PiP is a plain tone-mapped scene render, without
// bloom/SSR. Anything unexpected throws into `fail()`: the feed goes dead,
// releases what it holds and the panel falls back to the 2D drawer.
// =============================================================================

const ROOT_TIMEOUT_MS = 8000
const CPU_SAMPLES = 256

/** What this module needs from the renderer (three's WebGPURenderer, typed loosely on purpose). */
interface PipRenderer {
  domElement?: HTMLCanvasElement
  render(scene: THREE.Object3D, camera: THREE.Camera): void
  getCanvasTarget(): CanvasTarget
  setCanvasTarget(target: CanvasTarget): void
  getRenderTarget(): THREE.RenderTarget | null
  setRenderTarget(target: THREE.RenderTarget | null): void
  toneMapping: THREE.ToneMapping
  outputColorSpace: string
  info: { render: { drawCalls: number; triangles: number } }
  backend?: { isWebGPUBackend?: boolean }
}

export interface PipFeedStats {
  /** PiP frames rendered. */
  frames: number
  /** Main-thread time to record + submit one PiP frame (not GPU time). */
  cpuMsAvg: number
  /** Median / 95th percentile over the last CPU_SAMPLES frames (the mean is skewed by one-off pipeline compiles). */
  cpuMsP50: number
  cpuMsP95: number
  cpuMsMax: number
  /** CPU time of the very first PiP frame (includes pipeline compilation). */
  firstFrameCpuMs: number
  /** Draw calls / triangles of the last PiP render (renderer.info delta). */
  drawCalls: number
  triangles: number
  /** Objects hidden from the last PiP pass because their draw would be invalid (see hideUndrawable). */
  hiddenLast: number
  width: number
  height: number
  active: boolean
  error: string | null
}

export interface PipFeed extends PipFeedHandle {
  stats(): PipFeedStats
}

export interface PipFeedOptions {
  /** The panel's PiP canvas. Must be a fresh element that never had a 2D context. */
  canvas: HTMLCanvasElement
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
  const start = fxNowMs()
  for (;;) {
    const root = resolveRoot()
    if (root) return root
    if (fxNowMs() - start > timeoutMs) throw new Error('dash3d: R3F root / live renderer not available')
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
}

function finiteVec(v: ArrayLike<number>): v is [number, number, number] {
  return v.length >= 3 && Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2])
}

export async function createPipFeed(options: PipFeedOptions): Promise<PipFeed> {
  const width = options.width ?? DASH3D_WIDTH
  const height = options.height ?? DASH3D_HEIGHT
  const maxFps = options.maxFps ?? DASH3D_MAX_FPS

  const { gl, scene } = await waitForRoot(options.rootTimeoutMs ?? ROOT_TIMEOUT_MS)
  if (!gl.backend?.isWebGPUBackend || typeof gl.setCanvasTarget !== 'function' || typeof gl.getCanvasTarget !== 'function') {
    throw new Error('dash3d: renderer is not a WebGPU renderer with canvas-target support')
  }

  const target = new CanvasTarget(options.canvas)
  target.setSize(width, height, false)
  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000)

  // Own linear HDR target for the scene pass + a full-screen quad that tone maps / converts to
  // sRGB in its shader and draws into the PiP canvas (see the header for why).
  const sceneRT = new THREE.RenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: true, samples: 4 })
  const quadMaterial = new NodeMaterial()
  quadMaterial.depthTest = false
  quadMaterial.depthWrite = false
  quadMaterial.fragmentNode = vec4(renderOutput(tslTexture(sceneRT.texture), gl.toneMapping, THREE.SRGBColorSpace).rgb, 1)
  const quad = new QuadMesh(quadMaterial)
  quad.name = 'dash3d PiP output'

  let pose: Pose | null = null
  let active = true
  let released = false
  let failure: Error | null = null
  let presented = false
  let lastRenderMs: number | null = null
  // Objects hidden for the duration of one PiP render (see hideUndrawable).
  const hiddenForPass: THREE.Object3D[] = []

  const cpuRing = new Float32Array(CPU_SAMPLES)
  const stats = { frames: 0, cpuMsTotal: 0, cpuMsMax: 0, firstFrameCpuMs: 0, drawCalls: 0, triangles: 0, hiddenLast: 0 }

  // Measurement hook: the PiP canvas is a WebGPU surface, which headless
  // screenshots cannot see. A same-task drawImage right after the render is the
  // one moment its pixels are readable, so `snapshot()` arms a capture of the
  // next rendered frame. Opt-in via `?dash3d=1` like the rest of this module.
  let snapshotArmed = false
  let snapshotUrl: string | null = null
  const debugHandle = {
    stats: () => feed.stats(),
    snapshot: () => { snapshotUrl = null; snapshotArmed = true },
    lastSnapshot: () => snapshotUrl,
    scene: () => scene,
  }

  function release(): void {
    if (released) return
    released = true
    removeEffect()
    try {
      sceneRT.dispose()
      quadMaterial.dispose()
      target.dispose()
    } catch { /* device already lost: nothing left to free */ }
    // After a failure the debug handle stays, so the reason remains readable (stats().error).
    if (!failure && typeof window !== 'undefined') {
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

  /**
   * The PiP draws objects the main camera may never have drawn yet, in whatever
   * state they were left. One real case in this scene: troika text (ship labels)
   * is an InstancedBufferGeometry whose `instanceCount` stays at three's default
   * `Infinity` until its first typeset finishes; WebGLRenderer clamps that,
   * WebGPURenderer passes it straight to `drawIndexed()`, which throws and aborts
   * the whole render pass. Hide such objects for this one pass and restore them
   * right after, so a not-yet-ready label cannot take the feed down.
   */
  function hideUndrawable(): void {
    scene.traverseVisible((o) => {
      const g = (o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry | undefined
      if (g !== undefined && g.isInstancedBufferGeometry === true && !Number.isFinite(g.instanceCount)) {
        o.visible = false
        hiddenForPass.push(o)
      }
    })
    stats.hiddenLast = hiddenForPass.length
  }

  function restoreHidden(): void {
    for (let i = 0; i < hiddenForPass.length; i++) hiddenForPass[i]!.visible = true
    hiddenForPass.length = 0
  }

  function renderOnce(): void {
    const cpuStart = fxNowMs()
    applyPose(pose as Pose)

    const info = gl.info.render
    const drawCallsBefore = info.drawCalls
    const trianglesBefore = info.triangles
    const mainCanvas = gl.getCanvasTarget()
    const previousRT = gl.getRenderTarget()
    const toneMapping = gl.toneMapping
    const outputColorSpace = gl.outputColorSpace
    try {
      // 1. Scene pass into our own linear target.
      hideUndrawable()
      gl.setRenderTarget(sceneRT)
      gl.render(scene, camera)
      restoreHidden()
      // 2. Output quad into the PiP canvas, conversion done in the shader: the renderer's own
      //    tone mapping / colour space are switched off for this draw so three's shared
      //    frame-buffer target is not involved (same as RenderPipeline.render()).
      gl.setRenderTarget(previousRT)
      gl.setCanvasTarget(target)
      gl.toneMapping = THREE.NoToneMapping
      gl.outputColorSpace = THREE.ColorManagement.workingColorSpace
      quad.render(gl as never)
    } finally {
      restoreHidden()
      gl.toneMapping = toneMapping
      gl.outputColorSpace = outputColorSpace
      gl.setRenderTarget(previousRT)
      gl.setCanvasTarget(mainCanvas)
    }
    stats.drawCalls = info.drawCalls - drawCallsBefore
    stats.triangles = info.triangles - trianglesBefore

    presented = true
    // CPU time to record + submit this frame (a snapshot below forces a GPU sync, so it is excluded).
    const cpu = fxNowMs() - cpuStart
    if (stats.frames === 0) stats.firstFrameCpuMs = cpu
    cpuRing[stats.frames % CPU_SAMPLES] = cpu
    stats.frames++
    stats.cpuMsTotal += cpu
    stats.cpuMsMax = Math.max(stats.cpuMsMax, cpu)

    if (snapshotArmed) {
      snapshotArmed = false
      const c = document.createElement('canvas')
      c.width = options.canvas.width
      c.height = options.canvas.height
      const ctx2d = c.getContext('2d')
      if (ctx2d) {
        ctx2d.drawImage(options.canvas, 0, 0)
        snapshotUrl = c.toDataURL('image/png')
      }
    }
  }

  const removeEffect = addAfterEffect(() => {
    if (released || !active || pose === null) return
    const now = fxNowMs()
    if (!pipFrameDue(now, lastRenderMs, false, maxFps)) return
    lastRenderMs = now
    try {
      renderOnce()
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
    ready() {
      return presented && !released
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
      const n = Math.min(stats.frames, CPU_SAMPLES)
      const sorted = Array.from(cpuRing.subarray(0, n)).sort((a, b) => a - b)
      const pct = (q: number) => (n ? sorted[Math.min(n - 1, Math.floor(q * n))]! : 0)
      return {
        frames: stats.frames,
        cpuMsAvg: stats.frames ? stats.cpuMsTotal / stats.frames : 0,
        cpuMsP50: pct(0.5),
        cpuMsP95: pct(0.95),
        cpuMsMax: stats.cpuMsMax,
        firstFrameCpuMs: stats.firstFrameCpuMs,
        drawCalls: stats.drawCalls,
        triangles: stats.triangles,
        hiddenLast: stats.hiddenLast,
        width,
        height,
        active,
        error: failure ? failure.message : null,
      }
    },
  }

  if (typeof window !== 'undefined') (window as unknown as { harborglowDash3d?: unknown }).harborglowDash3d = debugHandle

  return feed
}
