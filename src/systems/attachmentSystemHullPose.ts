// =============================================================================
// ATTACHMENT HULL POSE — live pose of a hull, and the one attach-point resolver
//
// `ship.position` in the store is the hull's berth. The hull the player sees
// moves off it: crane-mode heave, a departing ship sliding away, a Rapier hull
// rolling and drifting in tugboat mode. None of that is written to the store
// (and must not be, per frame), so anything that aims at an attachment point
// must ask *here* for where the point is NOW.
//
//   - Publishers (scene code that owns the visual hull) call setHullPose() once
//     per frame. Entries are mutated in place: zero allocation, no Zustand,
//     like scenes/particles/emitterAnchors.
//   - Consumers call getAttachPointWorldPosition(). With no pose published it
//     is exactly `ship.position + point.position` (bit-identical to the old
//     inline sums), so a ship nobody publishes for behaves as before.
//
// A pose REPLACES ship.position (absolute hull-origin position) and adds an
// orientation; the attach point's local offset is rotated by it.
// =============================================================================

import type { Ship, AttachmentPoint } from '../store/useGameStore'

export interface HullPose {
  x: number
  y: number
  z: number
  /** Hull orientation (unit quaternion). Identity = upright. */
  qx: number
  qy: number
  qz: number
  qw: number
}

export type Vec3 = [number, number, number]

const poses = new Map<string, HullPose>()

/** Publish (or update, in place) a hull's live pose. Omitted rotation = identity. */
export function setHullPose(
  shipId: string,
  x: number,
  y: number,
  z: number,
  qx = 0,
  qy = 0,
  qz = 0,
  qw = 1,
): void {
  const p = poses.get(shipId)
  if (p) {
    p.x = x; p.y = y; p.z = z
    p.qx = qx; p.qy = qy; p.qz = qz; p.qw = qw
  } else {
    poses.set(shipId, { x, y, z, qx, qy, qz, qw })
  }
}

/** Stop overriding a hull (publisher unmounted): consumers fall back to the store berth. */
export function clearHullPose(shipId: string): void {
  poses.delete(shipId)
}

export function getHullPose(shipId: string): HullPose | undefined {
  return poses.get(shipId)
}

export function resetHullPoses(): void {
  poses.clear()
}

/**
 * World position of `point` on `ship` right now.
 * No published pose ⇒ `ship.position + point.position`, same arithmetic as before.
 * Pass `out` to avoid an allocation in a hot loop.
 */
export function getAttachPointWorldPosition(
  ship: Pick<Ship, 'id' | 'position'>,
  point: Pick<AttachmentPoint, 'position'>,
  out: Vec3 = [0, 0, 0],
): Vec3 {
  const pose = poses.get(ship.id)
  const l = point.position
  if (!pose) {
    out[0] = ship.position[0] + l[0]
    out[1] = ship.position[1] + l[1]
    out[2] = ship.position[2] + l[2]
    return out
  }

  // v' = v + 2w(q × v) + 2 q × (q × v)
  const { qx, qy, qz, qw } = pose
  const tx = 2 * (qy * l[2] - qz * l[1])
  const ty = 2 * (qz * l[0] - qx * l[2])
  const tz = 2 * (qx * l[1] - qy * l[0])
  out[0] = pose.x + l[0] + qw * tx + (qy * tz - qz * ty)
  out[1] = pose.y + l[1] + qw * ty + (qz * tx - qx * tz)
  out[2] = pose.z + l[2] + qw * tz + (qx * ty - qy * tx)
  return out
}
