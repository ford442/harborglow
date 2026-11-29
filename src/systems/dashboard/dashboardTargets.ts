// =============================================================================
// DASHBOARD TARGETS — pure target resolvers for the operator-cabin feeds.
//
// Each dashboard viewport combines a CameraPreset (offset, look offset, fov)
// with a DashboardViewEntry naming a resolver. A resolver turns a read-only
// snapshot of crane + ship state into a concrete camera (position, look-at,
// fov). Resolvers never return null: a missing or stale target falls back to
// the next-best anchor and sets `fallback`, so a feed never receives NaN or a
// dangling ship id. No React, no Three, no store access: callers build the
// snapshot. `timeSeconds` is supplied by the caller (UI clock), so nothing here
// reads wall-clock time.
// =============================================================================

import type {
  CameraPreset,
  CameraPresetMode,
  DashboardTargetResolverId,
  DashboardViewEntry,
} from '../../types/CameraPreset'

export type Vec3 = [number, number, number]

interface DashboardShipSnapshot {
  id: string
  type: string
  name?: string
  position: Vec3
  length: number
  attachmentPoints?: ReadonlyArray<{ partName: string; position: Vec3 }>
}

export interface DashboardSceneSnapshot {
  spreaderPos: { x: number; y: number; z: number }
  craneHeight: number
  /** Radians about +Y. */
  craneRotation: number
  ships: ReadonlyArray<DashboardShipSnapshot>
  currentShipId: string | null
  /** Seconds on the caller's clock; drives the orbit resolver only. */
  timeSeconds: number
}

export interface ResolvedDashboardView {
  /** Resolver the entry asked for. */
  requested: DashboardTargetResolverId
  /** Resolver that produced the output (differs when a fallback kicked in). */
  source: DashboardTargetResolverId
  fallback: boolean
  /** World point the view is tracking. */
  anchor: Vec3
  position: Vec3
  lookAt: Vec3
  fov: number
  /** Ship the view resolved to, if any. */
  shipId: string | null
  /** Short HUD label, e.g. "HOOK", "SHIP · AURORA", "INSTALL · bow_light". */
  label: string
}

const DASHBOARD_FOV_MIN = 10
const DASHBOARD_FOV_MAX = 120
/** Orbit radius used when a preset's horizontal offset is ~0 (drone-chase). */
const DASHBOARD_ORBIT_RADIUS = 30
/** Orbit angular speed, rad/s. */
const DASHBOARD_ORBIT_SPEED = 0.15
export const HARBOR_CENTER: Vec3 = [0, 0, 0]
/** Spreader home pose, used when the live pose is non-finite. */
const SPREADER_FALLBACK: Vec3 = [0, 10, 0]

const PRESET_MODE_RESOLVER: Record<CameraPresetMode, DashboardTargetResolverId> = {
  'spreader-relative': 'hook',
  'crane-relative': 'crane',
  'ship-relative': 'ship',
  'drone-orbit': 'orbit',
  'world-static': 'free',
  // Tug presets are not used on the crane dashboard; treat as world-static.
  'tug-relative': 'free',
}

export function resolverForPresetMode(mode: CameraPresetMode): DashboardTargetResolverId {
  return PRESET_MODE_RESOLVER[mode] ?? 'free'
}

function finite(n: unknown, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback
}

function finiteVec(v: ReadonlyArray<number> | null | undefined, fallback: Vec3): Vec3 {
  if (!v || v.length < 3) return [fallback[0], fallback[1], fallback[2]]
  return [finite(v[0], fallback[0]), finite(v[1], fallback[1]), finite(v[2], fallback[2])]
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

function rotateY(v: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]
}

function findShip(snapshot: DashboardSceneSnapshot, shipId: string | null): DashboardShipSnapshot | null {
  const id = shipId ?? snapshot.currentShipId
  if (!id) return null
  const ship = snapshot.ships.find((s) => s.id === id)
  if (!ship) return null
  // A ship whose own position is non-finite is as good as missing.
  const p = ship.position
  if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(p[2])) return null
  return ship
}

function shipLabel(ship: DashboardShipSnapshot): string {
  return `SHIP · ${(ship.name ?? ship.type).toUpperCase()}`
}

/** World position of an attachment point (same formula as attachmentSystem.findBindCandidate). */
function attachmentPointWorldPosition(
  ship: DashboardShipSnapshot,
  partName: string,
): Vec3 | null {
  const point = ship.attachmentPoints?.find((p) => p.partName === partName)
  if (!point) return null
  const world = add(ship.position, finiteVec(point.position, [0, 0, 0]))
  return world
}

interface Anchor {
  source: DashboardTargetResolverId
  anchor: Vec3
  /** Applied to the preset offset before adding it to the anchor. */
  yaw: number
  shipId: string | null
  label: string
  fallback: boolean
}

function spreaderAnchor(snapshot: DashboardSceneSnapshot): Vec3 {
  const p = snapshot.spreaderPos
  return finiteVec(p ? [p.x, p.y, p.z] : null, SPREADER_FALLBACK)
}

function harborAnchor(fallback: boolean): Anchor {
  return {
    source: 'free',
    anchor: [HARBOR_CENTER[0], HARBOR_CENTER[1], HARBOR_CENTER[2]],
    yaw: 0,
    shipId: null,
    label: fallback ? 'NO TARGET · HARBOR' : 'HARBOR',
    fallback,
  }
}

function resolveAnchor(
  resolver: DashboardTargetResolverId,
  entry: DashboardViewEntry,
  snapshot: DashboardSceneSnapshot,
): Anchor {
  switch (resolver) {
    case 'hook':
      return { source: 'hook', anchor: spreaderAnchor(snapshot), yaw: 0, shipId: null, label: 'HOOK', fallback: false }

    case 'crane': {
      const s = spreaderAnchor(snapshot)
      return {
        source: 'crane',
        anchor: [s[0], 0, s[2]],
        yaw: finite(snapshot.craneRotation, 0),
        shipId: null,
        label: 'CRANE',
        fallback: false,
      }
    }

    case 'ship': {
      const ship = findShip(snapshot, entry.shipId)
      if (!ship) return harborAnchor(true)
      return { source: 'ship', anchor: finiteVec(ship.position, HARBOR_CENTER), yaw: 0, shipId: ship.id, label: shipLabel(ship), fallback: false }
    }

    case 'install-point': {
      const ship = findShip(snapshot, entry.shipId)
      if (!ship) {
        // No ship: watch the hook, which is where the next install will happen.
        return { ...resolveAnchor('hook', entry, snapshot), fallback: true }
      }
      const point = entry.partName ? attachmentPointWorldPosition(ship, entry.partName) : null
      if (!point) {
        return { source: 'ship', anchor: finiteVec(ship.position, HARBOR_CENTER), yaw: 0, shipId: ship.id, label: shipLabel(ship), fallback: true }
      }
      return {
        source: 'install-point',
        anchor: point,
        yaw: 0,
        shipId: ship.id,
        label: `INSTALL · ${entry.partName}`,
        fallback: false,
      }
    }

    case 'orbit': {
      const ship = findShip(snapshot, entry.shipId)
      const yaw = finite(snapshot.timeSeconds, 0) * DASHBOARD_ORBIT_SPEED
      if (!ship) {
        // Orbiting the harbor is a valid view in its own right, unless the
        // entry named a specific ship that is now gone.
        return { ...harborAnchor(entry.shipId !== null), source: 'orbit', yaw, label: entry.shipId !== null ? 'NO TARGET · ORBIT' : 'ORBIT · HARBOR' }
      }
      return { source: 'orbit', anchor: finiteVec(ship.position, HARBOR_CENTER), yaw, shipId: ship.id, label: `ORBIT · ${(ship.name ?? ship.type).toUpperCase()}`, fallback: false }
    }

    case 'free':
    default:
      return harborAnchor(false)
  }
}

/**
 * Resolve a dashboard feed's camera for the given snapshot. Always returns
 * finite vectors and a clamped fov.
 */
export function resolveDashboardView(
  preset: CameraPreset,
  entry: DashboardViewEntry,
  snapshot: DashboardSceneSnapshot,
): ResolvedDashboardView {
  const requested = entry.resolver ?? resolverForPresetMode(preset.mode)
  const a = resolveAnchor(requested, entry, snapshot)

  let offset = finiteVec(entry.offset ?? preset.position, [0, 10, 20])
  // An install point is the subject itself: frame it, not the preset's look offset.
  const lookOffset: Vec3 = a.source === 'install-point' ? [0, 0, 0] : finiteVec(preset.target, [0, 0, 0])

  if (a.source === 'orbit') {
    // Push a vertical-only offset (drone-chase) out to a real orbit radius.
    const horizontal = Math.hypot(offset[0], offset[2])
    if (horizontal < 1) offset = [DASHBOARD_ORBIT_RADIUS, offset[1], 0]
  }

  const position = add(a.anchor, rotateY(offset, a.yaw))
  const lookAt = add(a.anchor, rotateY(lookOffset, a.yaw))
  const fov = Math.min(DASHBOARD_FOV_MAX, Math.max(DASHBOARD_FOV_MIN, finite(entry.fov ?? preset.fov, 60)))

  return {
    requested,
    source: a.source,
    fallback: a.fallback,
    anchor: a.anchor,
    position,
    lookAt,
    fov,
    shipId: a.shipId,
    label: a.label,
  }
}

// =============================================================================
// PROJECTION — a pinhole camera for the 2D feeds
// =============================================================================

export interface FeedCamera {
  position: Vec3
  lookAt: Vec3
  fov: number
}

export interface FeedProjection {
  x: number
  y: number
  /** Distance along the view axis (world units); > 0 means in front. */
  depth: number
}

const NEAR = 0.1

/**
 * Project a world point into a w×h feed. Returns null for points behind the
 * camera or when the camera itself is degenerate. Looking straight up/down is
 * handled by switching the up reference to +Z.
 */
export function projectToFeed(point: Vec3, cam: FeedCamera, w: number, h: number): FeedProjection | null {
  let fx = cam.lookAt[0] - cam.position[0]
  let fy = cam.lookAt[1] - cam.position[1]
  let fz = cam.lookAt[2] - cam.position[2]
  const fl = Math.hypot(fx, fy, fz)
  if (!(fl > 1e-6)) return null
  fx /= fl; fy /= fl; fz /= fl

  // right = forward × up; up reference flips to +Z near the poles.
  let ux = 0, uy = 1, uz = 0
  if (Math.abs(fy) > 0.98) { ux = 0; uy = 0; uz = -1 }
  let rx = fy * uz - fz * uy
  let ry = fz * ux - fx * uz
  let rz = fx * uy - fy * ux
  const rl = Math.hypot(rx, ry, rz)
  if (!(rl > 1e-6)) return null
  rx /= rl; ry /= rl; rz /= rl
  // true up = right × forward
  const tx = ry * fz - rz * fy
  const ty = rz * fx - rx * fz
  const tz = rx * fy - ry * fx

  const dx = point[0] - cam.position[0]
  const dy = point[1] - cam.position[1]
  const dz = point[2] - cam.position[2]
  const depth = dx * fx + dy * fy + dz * fz
  if (!(depth > NEAR)) return null

  const fov = Math.min(DASHBOARD_FOV_MAX, Math.max(DASHBOARD_FOV_MIN, cam.fov))
  const focal = (h / 2) / Math.tan((fov * Math.PI) / 360)
  const sx = (dx * rx + dy * ry + dz * rz) / depth
  const sy = (dx * tx + dy * ty + dz * tz) / depth
  const x = w / 2 + sx * focal
  const y = h / 2 - sy * focal
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { x, y, depth }
}
