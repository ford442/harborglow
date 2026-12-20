import { useGameStore, Ship, AttachmentPoint } from '../store/useGameStore'
import { SHIPS, SHIP_TYPES, type ShipType } from '../ships/registry'
import { getBlueprint } from '../types/ShipBlueprint'
import { getShipModelAttachmentPose, isShipModelAvailable } from '../ships/shipModelCache'
import { isGlbAllowedForQuality } from '../ships/shipModelContract'
import { simRandom, simNowMs } from './sim/SimContext'

// Name pools and hull lengths live on each ship's definition (src/ships/definitions).

const zeroCounters = (): Record<ShipType, number> =>
    Object.fromEntries(SHIP_TYPES.map((type) => [type, 0])) as Record<ShipType, number>

export interface SpawnShipOptions {
    position?: [number, number, number]
    name?: string
}

export class ShipSpawner {
    private static nameCounters: Record<ShipType, number> = zeroCounters()

    static spawnShip(type: ShipType, options?: SpawnShipOptions): Ship {
        const addShip = useGameStore.getState().addShip
        const blueprint = getBlueprint(type)
        
        if (!blueprint) {
            throw new Error(`Blueprint not found for ship type: ${type}`)
        }

        const name = options?.name ?? this.generateShipName(type)
        const id = `${type}-${simNowMs()}-${simRandom().toString(36).substr(2, 5)}`

        // Generate attachment points from GLB nodes when cached, else blueprint parts.
        // Gated on the same quality rule the renderer uses: at 'low' the hull is
        // procedural, so GLB socket poses would place rigs off the visible geometry.
        const useGlbAttachments =
            isShipModelAvailable(type) &&
            isGlbAllowedForQuality(useGameStore.getState().qualityPreset)
        const attachmentPoints: AttachmentPoint[] = blueprint.attachmentPoints.map((pointId) => {
            const part = blueprint.parts.find(p => p.id === pointId)
            const glbPose = useGlbAttachments ? getShipModelAttachmentPose(type, pointId) : undefined
            return {
                position: glbPose?.position ?? part?.position ?? [0, 0, 0],
                rotation: glbPose?.rotation ?? part?.rotation ?? [0, 0, 0],
                partName: pointId,
            }
        })

        // Find valid position with spacing based on ship type
        const existingShips = useGameStore.getState().ships
        const shipLength = this.getShipLength(type)
        const position = options?.position ?? this.findValidPosition(existingShips, shipLength)

        const ship: Ship = {
            id,
            type,
            modelName: blueprint.id,
            position,
            length: shipLength,
            attachmentPoints,
            name
        }

        addShip(ship)
        console.log(`[ShipSpawner] 🚢 Spawned ${type}: "${name}" using blueprint`)
        
        return ship
    }
    
    private static getShipLength(type: ShipType): number {
        return SHIPS[type].model.length
    }

    private static findValidPosition(
        existingShips: Ship[], 
        shipLength: number
    ): [number, number, number] {
        const minDistance = shipLength * 0.8
        const maxAttempts = 50
        
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            const x = (simRandom() - 0.5) * 40
            const z = (simRandom() - 0.5) * 20
            const position: [number, number, number] = [x, 0, z]
            
            let valid = true
            for (const ship of existingShips) {
                const dx = ship.position[0] - x
                const dz = ship.position[2] - z
                const distance = Math.sqrt(dx * dx + dz * dz)
                
                if (distance < minDistance) {
                    valid = false
                    break
                }
            }
            
            if (valid) return position
        }
        
        const index = existingShips.length
        const gridX = (index % 4) * 15 - 22.5
        const gridZ = Math.floor(index / 4) * 15 - 15
        return [gridX, 0, gridZ]
    }

    private static generateShipName(type: ShipType): string {
        const typeNames = SHIPS[type].spawn.names
        const index = this.nameCounters[type] % typeNames.length
        const baseName = typeNames[index]
        this.nameCounters[type]++
        
        const count = Math.floor(this.nameCounters[type] / typeNames.length)
        return count > 0 ? `${baseName} ${count + 1}` : baseName
    }

    /** Per-type name counters, for the determinism hash. */
    static snapshotCounters(): Record<string, number> {
        return { ...this.nameCounters }
    }

    static resetCounters() {
        this.nameCounters = zeroCounters()
    }
}
