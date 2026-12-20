// =============================================================================
// RIG LIGHT POOL — the fixed set of point lights installed rigs share.
// See rigLightPool.ts for why rigs no longer own lights.
// =============================================================================

import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGameStore } from '../../store/useGameStore'
import { qualityTier } from '../../rendering/qualityTiers'
import {
  RIG_LIGHT_DECAY,
  RIG_LIGHT_DISTANCE,
  advanceRigLightFrame,
  assignRigLightSlots,
  getRigLight,
} from './rigLightPool'

/** Time constant for a slot's intensity, s: hides the swap when a light changes rig. */
const SLOT_FADE_S = 0.08

export default function RigLightPool() {
  const qualityMode = useGameStore((s) => s.qualityMode)
  const qualityPreset = useGameStore((s) => s.qualityPreset)
  // Capacity follows the player's ceiling ('auto' → high) so adaptive steps
  // never change the light count (which would recompile every lit material).
  const capacity = qualityTier(qualityMode === 'auto' ? 'high' : qualityMode).maxDynamicLights
  const active = Math.min(capacity, qualityTier(qualityPreset).maxDynamicLights)

  const lights = useMemo(
    () =>
      Array.from({ length: capacity }, (_, i) => {
        const light = new THREE.PointLight(0xffffff, 0, RIG_LIGHT_DISTANCE, RIG_LIGHT_DECAY)
        light.name = `rig-light-pool-${i}`
        light.castShadow = false
        return light
      }),
    [capacity],
  )
  const slotsRef = useRef<(string | null)[]>([])
  if (slotsRef.current.length !== capacity) slotsRef.current = new Array(capacity).fill(null)

  useFrame(({ camera }, delta) => {
    const frame = advanceRigLightFrame()
    const prev = slotsRef.current
    const next = assignRigLightSlots(prev, active, camera.position, frame)
    const k = 1 - Math.exp(-Math.min(delta, 0.1) / SLOT_FADE_S)
    for (let i = 0; i < lights.length; i++) {
      const light = lights[i]
      const key = next[i]
      const entry = key ? getRigLight(key) : undefined
      if (!entry) {
        light.intensity += (0 - light.intensity) * k
        continue
      }
      if (key !== prev[i]) light.intensity = 0
      light.position.set(entry.x, entry.y, entry.z)
      light.color.setRGB(entry.r, entry.g, entry.b)
      light.intensity += (entry.intensity - light.intensity) * k
    }
    slotsRef.current = next
  })

  return (
    <group name="rig-light-pool">
      {lights.map((light) => (
        <primitive key={light.uuid} object={light} />
      ))}
    </group>
  )
}
