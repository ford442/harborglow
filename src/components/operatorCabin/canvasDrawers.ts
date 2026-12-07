import { SHIP_COLORS } from '../DesignSystem';
import {
  projectToFeed,
  type DashboardSceneSnapshot,
  type FeedCamera,
  type ResolvedDashboardView,
  type Vec3,
} from '../../systems/dashboard/dashboardTargets';

// =============================================================================
// CANVAS DRAWERS — 2D operator-cabin feeds.
//
// Every feed draws the same schematic scene (water grid, ships, attachment
// points, spreader) through its own resolved + smoothed camera via
// projectToFeed, so the four panels genuinely look at different targets. Each
// drawer adds its own background and overlay on top.
// =============================================================================

interface FeedAudio {
  bass: number
  mid: number
  treble: number
}

export interface FeedFrame {
  camera: FeedCamera
  view: ResolvedDashboardView
  snapshot: DashboardSceneSnapshot
  /** `${shipId}:${partName}` of installed points. */
  installed: ReadonlySet<string>
  twistlockEngaged: boolean
  audio: FeedAudio
  accentColor: string
}

const HULL_HEIGHT = 6
const GRID_STEP = 20
const GRID_HALF = 100

function line(ctx: CanvasRenderingContext2D, frame: FeedFrame, w: number, h: number, a: Vec3, b: Vec3): void {
  const pa = projectToFeed(a, frame.camera, w, h)
  const pb = projectToFeed(b, frame.camera, w, h)
  if (!pa || !pb) return
  ctx.beginPath()
  ctx.moveTo(pa.x, pa.y)
  ctx.lineTo(pb.x, pb.y)
  ctx.stroke()
}

function drawWaterGrid(ctx: CanvasRenderingContext2D, w: number, h: number, frame: FeedFrame, color: string): void {
  const cx = Math.round(frame.view.anchor[0] / GRID_STEP) * GRID_STEP
  const cz = Math.round(frame.view.anchor[2] / GRID_STEP) * GRID_STEP
  ctx.strokeStyle = color
  ctx.lineWidth = 1
  for (let d = -GRID_HALF; d <= GRID_HALF; d += GRID_STEP) {
    line(ctx, frame, w, h, [cx + d, 0, cz - GRID_HALF], [cx + d, 0, cz + GRID_HALF])
    line(ctx, frame, w, h, [cx - GRID_HALF, 0, cz + d], [cx + GRID_HALF, 0, cz + d])
  }
}

function drawShips(ctx: CanvasRenderingContext2D, w: number, h: number, frame: FeedFrame): void {
  const pulse = 1 + frame.audio.bass * 0.5
  for (const ship of frame.snapshot.ships) {
    const [x, y, z] = ship.position
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue
    const half = Math.max(5, (Number.isFinite(ship.length) ? ship.length : 60) / 2)
    const corners: Vec3[] = [
      [x - half, y, z], [x + half, y, z], [x + half, y + HULL_HEIGHT, z], [x - half, y + HULL_HEIGHT, z],
    ]
    const pts = corners.map((c) => projectToFeed(c, frame.camera, w, h))
    const color = SHIP_COLORS[ship.type as keyof typeof SHIP_COLORS]?.primary || '#00d4aa'
    const tracked = ship.id === frame.view.shipId

    if (pts.every(Boolean)) {
      ctx.fillStyle = tracked ? '#1f3340' : '#16232d'
      ctx.strokeStyle = tracked ? color : `${color}66`
      ctx.lineWidth = tracked ? 2 : 1
      ctx.beginPath()
      ctx.moveTo(pts[0]!.x, pts[0]!.y)
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }

    const top = projectToFeed([x, y + HULL_HEIGHT, z], frame.camera, w, h)
    if (top) {
      ctx.fillStyle = color
      ctx.globalAlpha = Math.min(1, 0.5 * pulse)
      ctx.beginPath()
      ctx.arc(top.x, top.y, 3 * pulse, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
    }

    if (!tracked) continue
    for (const point of ship.attachmentPoints ?? []) {
      const world: Vec3 = [x + point.position[0], y + point.position[1], z + point.position[2]]
      const p = projectToFeed(world, frame.camera, w, h)
      if (!p) continue
      const done = frame.installed.has(`${ship.id}:${point.partName}`)
      ctx.fillStyle = done ? '#00ff88' : '#ffb000'
      ctx.beginPath()
      ctx.arc(p.x, p.y, done ? 3 : 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function drawSpreader(ctx: CanvasRenderingContext2D, w: number, h: number, frame: FeedFrame): void {
  const s = frame.snapshot.spreaderPos
  if (!Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z)) return
  const top: Vec3 = [s.x, Math.max(s.y + 2, frame.snapshot.craneHeight + 10), s.z]
  ctx.strokeStyle = '#555'
  ctx.lineWidth = 1
  line(ctx, frame, w, h, top, [s.x, s.y, s.z])
  const p = projectToFeed([s.x, s.y, s.z], frame.camera, w, h)
  if (!p) return
  const size = Math.max(4, Math.min(30, 120 / p.depth))
  ctx.strokeStyle = frame.twistlockEngaged ? '#00ff88' : '#00d4aa'
  ctx.lineWidth = 2
  ctx.strokeRect(p.x - size, p.y - size * 0.6, size * 2, size * 1.2)
}

function drawReticle(ctx: CanvasRenderingContext2D, w: number, h: number, frame: FeedFrame): void {
  const p = projectToFeed(frame.view.anchor, frame.camera, w, h)
  if (!p) return
  const r = 10
  ctx.strokeStyle = frame.view.fallback ? '#ffb000' : frame.accentColor
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(p.x - r, p.y - r + 4); ctx.lineTo(p.x - r, p.y - r); ctx.lineTo(p.x - r + 4, p.y - r)
  ctx.moveTo(p.x + r - 4, p.y - r); ctx.lineTo(p.x + r, p.y - r); ctx.lineTo(p.x + r, p.y - r + 4)
  ctx.moveTo(p.x + r, p.y + r - 4); ctx.lineTo(p.x + r, p.y + r); ctx.lineTo(p.x + r - 4, p.y + r)
  ctx.moveTo(p.x - r + 4, p.y + r); ctx.lineTo(p.x - r, p.y + r); ctx.lineTo(p.x - r, p.y + r - 4)
  ctx.stroke()
}

function drawTelemetry(ctx: CanvasRenderingContext2D, w: number, h: number, frame: FeedFrame): void {
  const c = frame.camera
  const a = frame.view.anchor
  const range = Math.hypot(c.position[0] - a[0], c.position[1] - a[1], c.position[2] - a[2])
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
  ctx.fillRect(0, h - 16, w, 16)
  ctx.font = '9px monospace'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = frame.view.fallback ? '#ffb000' : '#cfe8ff'
  ctx.fillText(`TRK ${frame.view.label}`, 4, h - 8)
  ctx.fillStyle = '#8fb3c9'
  const right = `RNG ${range.toFixed(0)}m  FOV ${c.fov.toFixed(0)}`
  ctx.fillText(right, w - 4 - ctx.measureText(right).width, h - 8)
}

function drawScene(ctx: CanvasRenderingContext2D, w: number, h: number, frame: FeedFrame, gridColor: string): void {
  drawWaterGrid(ctx, w, h, frame, gridColor)
  drawShips(ctx, w, h, frame)
  drawSpreader(ctx, w, h, frame)
  drawReticle(ctx, w, h, frame)
}

export function drawCraneCabView(ctx: CanvasRenderingContext2D, w: number, h: number, frame: FeedFrame) {
  const gradient = ctx.createLinearGradient(0, 0, 0, h)
  gradient.addColorStop(0, '#0d1a2e')
  gradient.addColorStop(0.5, '#1a2a40')
  gradient.addColorStop(1, '#0d1520')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)

  drawScene(ctx, w, h, frame, 'rgba(0, 212, 170, 0.08)')

  // Cab window struts
  ctx.strokeStyle = '#2a3a45'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(w * 0.04, h)
  ctx.lineTo(w * 0.08, 0)
  ctx.moveTo(w * 0.96, h)
  ctx.lineTo(w * 0.92, 0)
  ctx.stroke()

  drawTelemetry(ctx, w, h, frame)
}

/**
 * Hook-cam HUD drawn over either the schematic scene (2D) or a live 3D frame
 * (Stage 2 PiP): twistlock lamps, the music-reactive alignment guide, the
 * telemetry strip and, for 3D, a small LIVE 3D tag so the two are never confused.
 */
export function drawHookOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, frame: FeedFrame, live3d = false) {
  // Twistlock indicators
  ctx.fillStyle = frame.twistlockEngaged ? '#00ff00' : '#ff4757'
  ctx.fillRect(8, 8, 8, 12)
  ctx.fillRect(w - 16, 8, 8, 12)

  // Music reactivity - pulsing alignment guide
  const pulse = frame.audio.bass * 10
  ctx.strokeStyle = `rgba(0, 212, 170, ${0.3 + frame.audio.bass * 0.3})`
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(w * 0.5, h * 0.3 - pulse)
  ctx.lineTo(w * 0.5, h * 0.3 + pulse)
  ctx.stroke()

  if (live3d) {
    ctx.font = '9px monospace'
    ctx.textBaseline = 'top'
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
    ctx.fillRect(w / 2 - 24, 4, 48, 13)
    ctx.fillStyle = '#00ff88'
    ctx.fillText('LIVE 3D', w / 2 - ctx.measureText('LIVE 3D').width / 2, 7)
  }

  drawTelemetry(ctx, w, h, frame)
}

export function drawHookView(ctx: CanvasRenderingContext2D, w: number, h: number, frame: FeedFrame) {
  ctx.fillStyle = '#0a0a15'
  ctx.fillRect(0, 0, w, h)

  drawScene(ctx, w, h, frame, 'rgba(255, 215, 0, 0.08)')
  drawHookOverlay(ctx, w, h, frame)
}

export function drawDroneView(ctx: CanvasRenderingContext2D, w: number, h: number, frame: FeedFrame) {
  const gradient = ctx.createLinearGradient(0, 0, 0, h)
  gradient.addColorStop(0, '#0d1a2e')
  gradient.addColorStop(1, '#1a3a50')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)

  drawScene(ctx, w, h, frame, 'rgba(0, 191, 255, 0.12)')

  // Drone flight path indicator
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
  ctx.setLineDash([3, 3])
  ctx.beginPath()
  ctx.ellipse(w * 0.5, h * 0.5, w * 0.35, h * 0.3, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])

  drawTelemetry(ctx, w, h, frame)
}

export function drawUnderwaterView(ctx: CanvasRenderingContext2D, w: number, h: number, frame: FeedFrame, timeSeconds: number) {
  const gradient = ctx.createLinearGradient(0, 0, 0, h)
  gradient.addColorStop(0, '#051525')
  gradient.addColorStop(1, '#0a2040')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)

  // God rays from above
  for (let i = 0; i < 5; i++) {
    const rayGradient = ctx.createLinearGradient(w * (0.2 + i * 0.15), 0, w * (0.2 + i * 0.15), h * 0.6)
    rayGradient.addColorStop(0, 'rgba(0, 170, 255, 0.15)')
    rayGradient.addColorStop(1, 'transparent')
    ctx.fillStyle = rayGradient
    ctx.fillRect(w * (0.15 + i * 0.15), 0, w * 0.08, h * 0.7)
  }

  drawScene(ctx, w, h, frame, 'rgba(0, 170, 255, 0.1)')

  // Hull glow on the tracked target
  const p = projectToFeed(frame.view.anchor, frame.camera, w, h)
  if (p && frame.view.shipId) {
    const pulse = 1 + frame.audio.bass * 0.4
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, w * 0.3)
    glow.addColorStop(0, `rgba(0, 212, 170, ${0.3 * pulse})`)
    glow.addColorStop(1, 'transparent')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, w, h)
  }

  // Bubbles (UI clock, not Date.now)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)'
  for (let i = 0; i < 20; i++) {
    const x = (i * 37) % w
    const y = h - ((i * 23 + timeSeconds * 20) % h)
    ctx.beginPath()
    ctx.arc(x, y, 1 + (i % 3), 0, Math.PI * 2)
    ctx.fill()
  }

  drawTelemetry(ctx, w, h, frame)
}

export function drawScanlines(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.1)'
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 2)
  }
}
