import { describe, expect, it } from 'vitest'
import {
  MAX_RIG_LIGHT_POOL,
  MIN_RENDER_SCALE,
  QUALITY_PRESETS_ASCENDING,
  QUALITY_TIERS,
  resolveCanvasDpr,
} from '../qualityTiers'
import { LASER_BUDGET, PARTICLE_BUDGET } from '../particles/particleBudget'
import { OCEAN_FFT_SIZE_BY_QUALITY } from '../../systems/ocean'
import { shadowQualityForPreset } from '../rendererDefaults'

describe('QUALITY_TIERS', () => {
  it('is the one source for the per-preset budgets', () => {
    for (const preset of QUALITY_PRESETS_ASCENDING) {
      const tier = QUALITY_TIERS[preset]
      expect(PARTICLE_BUDGET[preset]).toBe(tier.particleBudget)
      expect(LASER_BUDGET[preset]).toBe(tier.laserBudget)
      expect(OCEAN_FFT_SIZE_BY_QUALITY[preset]).toBe(tier.oceanFftSize)
      expect(shadowQualityForPreset(preset)).toBe(tier.shadows)
    }
  })

  it('never gets cheaper as the preset rises', () => {
    const numeric = ['dprCap', 'msaaSamples', 'godRaysSamples', 'particleBudget', 'laserBudget', 'oceanFftSize', 'waterSegments', 'maxDynamicLights'] as const
    for (let i = 1; i < QUALITY_PRESETS_ASCENDING.length; i++) {
      const lower = QUALITY_TIERS[QUALITY_PRESETS_ASCENDING[i - 1]]
      const higher = QUALITY_TIERS[QUALITY_PRESETS_ASCENDING[i]]
      for (const key of numeric) expect(higher[key]).toBeGreaterThanOrEqual(lower[key])
    }
  })

  it('sizes the rig light pool for the richest tier', () => {
    expect(MAX_RIG_LIGHT_POOL).toBe(QUALITY_TIERS.high.maxDynamicLights)
  })
})

describe('resolveCanvasDpr', () => {
  it('caps low at 1 on any display', () => {
    for (const device of [1, 1.25, 2, 3]) expect(resolveCanvasDpr(device, 'low')).toBeLessThanOrEqual(1)
  })

  it('clamps to the tier cap and never raises a low-dpi display', () => {
    expect(resolveCanvasDpr(3, 'high')).toBe(2)
    expect(resolveCanvasDpr(3, 'medium')).toBe(1.5)
    expect(resolveCanvasDpr(1, 'high')).toBe(1)
  })

  it('applies the adaptive render scale within bounds', () => {
    expect(resolveCanvasDpr(2, 'high', 0.85)).toBe(1.7)
    expect(resolveCanvasDpr(1, 'low', 0.1)).toBe(MIN_RENDER_SCALE)
    expect(resolveCanvasDpr(2, 'high', 4)).toBe(2)
    expect(resolveCanvasDpr(Number.NaN, 'high', Number.NaN)).toBe(1)
  })
})
