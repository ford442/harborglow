// =============================================================================
// INSTALLED RIG VISUAL — physical housing for attachment-point light rigs
// =============================================================================

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { RigType } from '../../systems/attachmentSystem'
import { lightingSystem } from '../../systems/lightingSystem'
import { rigGroupForAttachmentPoint } from '../../systems/lightShows/rigGroups'
import {
  computeRigMusicDrive,
  rigVariationSeed,
  type RigMusicState,
} from './rigPolish'
import { RigFlareAnchor, RigHousingShell, RigMicroGlint } from './RigPolishComponents'
import { removeRigLight, submitRigLight } from './rigLightPool'

const lightWorldPos = new THREE.Vector3()

/** True when the object and every ancestor are visible (a sailed-away ship is hidden). */
function isShown(object: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false
  return true
}

interface InstalledRigVisualProps {
  rigType: RigType
  shipColor: string
  shipId: string
  partName: string
  baseIntensity: number
}

// During this ship's show, a rig follows its group's cue: covered → level-scaled
// power tinted toward the cue colour; uncovered → idles dim; blackout → near dark.
const CUE_TINT = 0.65
const CUE_POWER_FLOOR = 0.3
const CUE_POWER_RANGE = 0.9
const UNCOVERED_POWER = 0.2
const BLACKOUT_POWER = 0.06

const HOUSING: Record<RigType, { w: number; h: number; d: number }> = {
  led_strip: { w: 1.4, h: 0.28, d: 0.42 },
  projector: { w: 0.7, h: 0.55, d: 0.7 },
  rgb_matrix: { w: 0.9, h: 0.35, d: 0.35 },
  emergency_strobe: { w: 0.55, h: 0.45, d: 0.55 },
  searchlight: { w: 0.5, h: 0.65, d: 0.5 },
}

export function InstalledRigVisual({
  rigType,
  shipColor,
  shipId,
  partName,
  baseIntensity,
}: InstalledRigVisualProps) {
  const powerRef = useRef(1)
  const lensRef = useRef<THREE.MeshStandardMaterial>(null)
  // Where this rig's light sits; the light itself comes from RigLightPool.
  const lightAnchorRef = useRef<THREE.Group>(null)
  const musicStateRef = useRef<RigMusicState>({ afterglow: 0, prevBeat: false })
  const colorRef = useRef(new THREE.Color())
  const cueColorRef = useRef(new THREE.Color())
  const seed = rigVariationSeed(shipId, partName, rigType)
  const housing = HOUSING[rigType]
  const flareId = `rig-${shipId}-${partName}`
  const rigGroup = rigGroupForAttachmentPoint(partName)

  useEffect(() => () => removeRigLight(flareId), [flareId])

  useFrame((_, delta) => {
    const cue = lightingSystem.getRigGroupState(shipId, rigGroup)
    const cuePower = !cue
      ? 1
      : !cue.active
        ? UNCOVERED_POWER
        : cue.pattern === 'blackout'
          ? BLACKOUT_POWER
          : CUE_POWER_FLOOR + cue.level * CUE_POWER_RANGE
    const drive = computeRigMusicDrive((baseIntensity / 3) * cuePower, musicStateRef.current, delta, cue?.pulse)
    musicStateRef.current = drive.state
    powerRef.current = drive.emissive

    const c = colorRef.current.set(shipColor)
    if (cue?.active && cue.pattern !== 'blackout') c.lerp(cueColorRef.current.set(cue.color), CUE_TINT)
    c.offsetHSL(drive.hueShift + (seed - 0.5) * 0.04, 0, 0)

    if (lensRef.current) {
      lensRef.current.emissive.copy(c)
      lensRef.current.emissiveIntensity = drive.emissive * (0.85 + seed * 0.25)
    }
    const anchor = lightAnchorRef.current
    if (anchor) {
      anchor.getWorldPosition(lightWorldPos)
      submitRigLight(flareId, lightWorldPos, c, isShown(anchor) ? baseIntensity * drive.light : 0)
    }
  })

  return (
    <group position={[0, 0.12, 0]}>
      <RigHousingShell
        width={housing.w}
        height={housing.h}
        depth={housing.d}
        rimColor={shipColor}
        powerRef={powerRef}
        bodyColor={`hsl(${220 + seed * 20}, 8%, ${12 + seed * 8}%)`}
      />

      {/* Lens / emitter face */}
      <mesh position={[0, housing.h * 0.15, housing.d * 0.42]}>
        {rigType === 'searchlight' ? (
          <circleGeometry args={[0.22 + seed * 0.04, 16]} />
        ) : (
          <planeGeometry args={[housing.w * 0.72, housing.h * 0.55]} />
        )}
        <meshStandardMaterial
          ref={lensRef}
          color={shipColor}
          emissive={shipColor}
          emissiveIntensity={0.5}
          toneMapped={false}
          roughness={0.15}
          metalness={0.1}
        />
      </mesh>

      {/* RGB matrix grid hint */}
      {rigType === 'rgb_matrix' && (
        <group position={[0, housing.h * 0.12, housing.d * 0.44]}>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh
              key={i}
              position={[((i % 3) - 1) * 0.18, (Math.floor(i / 3) - 1) * 0.12, 0]}
            >
              <circleGeometry args={[0.04, 8]} />
              <meshBasicMaterial color={shipColor} toneMapped={false} />
            </mesh>
          ))}
        </group>
      )}

      <group ref={lightAnchorRef} position={[0, 0.2, 0.15]} />

      <mesh position={[0, 0.15, 0]}>
        <sphereGeometry args={[0.32 + seed * 0.08, 12, 12]} />
        <meshBasicMaterial color={shipColor} transparent opacity={0.1} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>

      <RigMicroGlint color="#ffffff" powerRef={powerRef} seed={seed} />
      <RigFlareAnchor id={flareId} color={shipColor} powerRef={powerRef} priority={62} />
    </group>
  )
}
