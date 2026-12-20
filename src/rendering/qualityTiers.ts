// =============================================================================
// QUALITY TIERS — one table from quality preset to every render budget.
//
// Pure TS (type-only imports): safe in the eager chunk, like particleBudget.ts.
// Consumers read their number from here instead of keeping a per-file
// Record<QualityPreset, …>; see docs/RENDERER.md "Quality tiers".
// =============================================================================

import type { QualityPreset } from '../store/gameStoreDomainTypes'
import type { ShadowQuality } from './types'

export interface QualityTier {
  /** Upper bound on the canvas device-pixel ratio (the largest fill-rate lever). */
  dprCap: number
  /**
   * MSAA sample count for the swapchain. 0 or 4: three r183's WebGPURenderer
   * only honours those (`samples || antialias ? 4 : 0`). Read at renderer
   * creation, so it follows the chosen preset, never an adaptive step.
   */
  msaaSamples: 0 | 4
  shadows: ShadowQuality
  /** The TSL post pipeline: bloom + god rays + colour grade. Off ⇒ direct render, no bloom. */
  postProcessing: boolean
  /** Screen-space reflections (also needs WebGPU compute; see PostProcessing). */
  ssr: boolean
  godRaysSamples: number
  /** GPU particle ring capacity (issue #236). */
  particleBudget: number
  /** Laser beam instances. */
  laserBudget: number
  /** Ocean FFT grid; 0 keeps the Gerstner sum. */
  oceanFftSize: number
  /** Water plane segments per side. */
  waterSegments: number
  /** Rig point lights evaluated at once (the rig light pool's active slots). */
  maxDynamicLights: number
}

export const QUALITY_TIERS: Readonly<Record<QualityPreset, Readonly<QualityTier>>> = {
  low: {
    dprCap: 1,
    msaaSamples: 0,
    shadows: 'basic',
    postProcessing: false,
    ssr: false,
    godRaysSamples: 0,
    particleBudget: 30_000,
    laserBudget: 8,
    oceanFftSize: 0,
    waterSegments: 128,
    maxDynamicLights: 4,
  },
  medium: {
    dprCap: 1.5,
    msaaSamples: 4,
    shadows: 'pcf',
    postProcessing: true,
    ssr: false,
    godRaysSamples: 32,
    particleBudget: 100_000,
    laserBudget: 16,
    oceanFftSize: 0,
    waterSegments: 256,
    maxDynamicLights: 8,
  },
  high: {
    dprCap: 2,
    msaaSamples: 4,
    shadows: 'soft',
    postProcessing: true,
    ssr: true,
    godRaysSamples: 64,
    particleBudget: 250_000,
    laserBudget: 24,
    oceanFftSize: 128,
    waterSegments: 512,
    maxDynamicLights: 16,
  },
}

/** Presets from cheapest to richest. */
export const QUALITY_PRESETS_ASCENDING: readonly QualityPreset[] = ['low', 'medium', 'high']

/** Largest light pool any tier asks for: the pool's fixed capacity. */
export const MAX_RIG_LIGHT_POOL = Math.max(
  ...QUALITY_PRESETS_ASCENDING.map((p) => QUALITY_TIERS[p].maxDynamicLights),
)

export function qualityTier(preset: QualityPreset): Readonly<QualityTier> {
  return QUALITY_TIERS[preset] ?? QUALITY_TIERS.high
}

export function isQualityPreset(value: unknown): value is QualityPreset {
  return value === 'low' || value === 'medium' || value === 'high'
}

/** Lowest render scale the adaptive controller may apply on top of a tier's dpr cap. */
export const MIN_RENDER_SCALE = 0.5

/**
 * Canvas dpr for a preset: the device ratio clamped to the tier cap, then
 * multiplied by the adaptive render scale. Never above the cap, never below
 * `MIN_RENDER_SCALE` (a quarter of the pixels at cap 1).
 */
export function resolveCanvasDpr(deviceDpr: number, preset: QualityPreset, renderScale = 1): number {
  const device = Number.isFinite(deviceDpr) && deviceDpr > 0 ? deviceDpr : 1
  const scale = Number.isFinite(renderScale) ? Math.min(1, Math.max(MIN_RENDER_SCALE, renderScale)) : 1
  const capped = Math.min(device, qualityTier(preset).dprCap)
  return Math.max(MIN_RENDER_SCALE, Math.round(capped * scale * 100) / 100)
}
