// =============================================================================
// RIG LIGHT POOL — installed rigs share a fixed set of point lights.
//
// A rig used to mount its own <pointLight>. In three's WebGPU renderer the
// light list is part of every lit material's cache key, so each install (and
// each ship sailing out of view) changed the light count and recompiled
// materials, and forward shading cost grew with every rig in the harbor.
//
// Now a rig only *submits* its light (world position, colour, intensity) each
// frame. RigLightPool owns a fixed number of point lights and hands them to
// the strongest nearby rigs. Installing a rig changes data, never the scene
// graph. The pool's capacity follows the player's chosen tier; the adaptive
// controller only changes how many slots are lit, never how many exist.
// =============================================================================

export interface RigLightEntry {
  x: number
  y: number
  z: number
  r: number
  g: number
  b: number
  intensity: number
  /** Pool frame counter at the last submit; entries not refreshed go stale. */
  frame: number
}

export interface Vec3Like {
  x: number
  y: number
  z: number
}

export interface ColorLike {
  r: number
  g: number
  b: number
}

/** Range and falloff every pooled light uses (the old per-rig light's values). */
export const RIG_LIGHT_DISTANCE = 14
export const RIG_LIGHT_DECAY = 2
/** Entries not refreshed for this many pool frames are ignored (rig hidden or gone). */
export const RIG_LIGHT_STALE_FRAMES = 3
/** Score bonus for a rig that already holds a slot, so near-ties do not swap lights every frame. */
const RIG_LIGHT_STICKINESS = 1.3
/** Distance (m) inside which camera distance does not reduce a rig's score. */
const SCORE_NEAR_M = 20

const entries = new Map<string, RigLightEntry>()
let poolFrame = 0

/** Publishes (or refreshes) one rig's light for this frame. */
export function submitRigLight(key: string, position: Vec3Like, color: ColorLike, intensity: number): void {
  let entry = entries.get(key)
  if (!entry) {
    entry = { x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, intensity: 0, frame: 0 }
    entries.set(key, entry)
  }
  entry.x = position.x
  entry.y = position.y
  entry.z = position.z
  entry.r = color.r
  entry.g = color.g
  entry.b = color.b
  entry.intensity = Number.isFinite(intensity) ? Math.max(0, intensity) : 0
  entry.frame = poolFrame
}

export function removeRigLight(key: string): void {
  entries.delete(key)
}

export function getRigLight(key: string): Readonly<RigLightEntry> | undefined {
  return entries.get(key)
}

/** Advances the pool frame; called once per frame by RigLightPool before it assigns slots. */
export function advanceRigLightFrame(): number {
  poolFrame += 1
  return poolFrame
}

export function rigLightCount(): number {
  return entries.size
}

/** Test hook. */
export function resetRigLights(): void {
  entries.clear()
  poolFrame = 0
}

function score(entry: RigLightEntry, camera: Vec3Like): number {
  const dx = entry.x - camera.x
  const dy = entry.y - camera.y
  const dz = entry.z - camera.z
  const d2 = dx * dx + dy * dy + dz * dz
  return entry.intensity / Math.max(1, d2 / (SCORE_NEAR_M * SCORE_NEAR_M))
}

/**
 * Chooses which rigs hold the first `active` of `slots.length` lights and
 * returns the new slot → rig key table (null = dark). A rig that keeps its
 * light keeps its slot, so a light only moves when its rig loses the light.
 *
 * Pure apart from reading the registry; `slots` is not mutated.
 */
export function assignRigLightSlots(
  slots: readonly (string | null)[],
  active: number,
  camera: Vec3Like,
  frame: number = poolFrame,
): (string | null)[] {
  const capacity = slots.length
  const lit = Math.max(0, Math.min(capacity, Math.floor(active)))
  const held = new Set<string>()
  for (let i = 0; i < lit; i++) {
    const key = slots[i]
    if (key) held.add(key)
  }

  const ranked: { key: string; score: number }[] = []
  entries.forEach((entry, key) => {
    if (frame - entry.frame > RIG_LIGHT_STALE_FRAMES || entry.intensity <= 0) return
    const s = score(entry, camera) * (held.has(key) ? RIG_LIGHT_STICKINESS : 1)
    if (s > 0) ranked.push({ key, score: s })
  })
  // Ties break on key so the result does not depend on Map insertion order.
  ranked.sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const chosen = new Set(ranked.slice(0, lit).map((r) => r.key))

  const next: (string | null)[] = new Array(capacity).fill(null)
  for (let i = 0; i < lit; i++) {
    const key = slots[i]
    if (key && chosen.has(key)) {
      next[i] = key
      chosen.delete(key)
    }
  }
  const incoming = ranked.filter((r) => chosen.has(r.key))
  let cursor = 0
  for (let i = 0; i < lit && cursor < incoming.length; i++) {
    if (next[i] === null) next[i] = incoming[cursor++].key
  }
  return next
}
