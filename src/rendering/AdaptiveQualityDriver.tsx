/**
 * Feeds frame and GPU times into AdaptiveQualityController and applies its
 * rung through the store. Only acts while the player's quality mode is
 * 'auto'; `applyAdaptiveQuality` ignores it otherwise, so an explicit choice
 * always wins. Not mounted in screenshot mode (visual specs need a fixed tier).
 */

import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGameStore } from '../store/useGameStore'
import { AdaptiveQualityController } from './adaptiveQuality'
import { getGpuTiming } from './gpuTiming'

export default function AdaptiveQualityDriver() {
  const qualityMode = useGameStore((s) => s.qualityMode)
  const controllerRef = useRef<AdaptiveQualityController | null>(null)

  useEffect(() => {
    if (qualityMode !== 'auto') {
      controllerRef.current = null
      return
    }
    // Auto always climbs from the top of the `high` ladder.
    controllerRef.current = new AdaptiveQualityController('high')
    return () => {
      controllerRef.current = null
    }
  }, [qualityMode])

  useFrame((_, delta) => {
    const controller = controllerRef.current
    if (!controller) return
    const gpu = getGpuTiming()
    const next = controller.update({ dtMs: delta * 1000, gpuMs: gpu.available ? gpu.smoothedMs : null })
    if (next) {
      console.log(`🎨 Adaptive quality → ${next.preset} @ ${Math.round(next.renderScale * 100)}%`)
      useGameStore.getState().applyAdaptiveQuality(next.preset, next.renderScale)
    }
  })

  return null
}
