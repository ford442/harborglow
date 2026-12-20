// =============================================================================
// HARBOR EVENT SYSTEM CLASS - HarborGlow Bay
// Main event management logic, business patterns, and event triggers
// =============================================================================

import { useGameStore, WildlifeEntity, Ship, ShipType } from '../../store/useGameStore'
import { musicSystem } from '../musicSystem'
import { weatherSystem } from '../weatherSystem'
import { ShipSpawner } from '../shipSpawner'
import { HarborEvent, HarborEventType, BusinessPattern, BusinessPatternType, PortOperations } from './types'
import { EVENT_CONFIGS } from './eventConfigs'
import { simRandom, simNowMs } from '../sim/SimContext'
import { timeSystem } from '../timeSystem'
import { HarborFestival, FESTIVAL_SETLIST } from './harborFestival'

/** Safety cap on a festival event; the player can also stop it. */
const FESTIVAL_EVENT_MAX_S = 3600

/** Stable value in [-0.5, 0.5) from an ETA, for layout jitter that must not touch the RNG. */
function etaJitter(eta: number): number {
    let h = Math.imul(Math.round(eta) | 0, 0x9e3779b1) >>> 0
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296 - 0.5
}

export class HarborEventSystem {
    private activeEvents: Map<string, HarborEvent> = new Map()
    private eventTimers: Map<HarborEventType, number> = new Map()
    private lastEventTime: Map<HarborEventType, number> = new Map()
    private fireboatPositions: [number, number, number][] = [
        [-40, 0, -20],  // Fireboat 1
        [-30, 0, -15],  // Fireboat 2
        [-20, 0, -10],  // Fireboat 3
        [-10, 0, -5],   // Fireboat 4
        [0, 0, 0]       // Fireboat 5 (lead)
    ]
    private levaEnabled: Record<HarborEventType, boolean> = {
        whale_migration: true,
        dolphin_pod: true,
        porpoise_sighting: true,
        shark_patrol: true,
        sea_lion_haulout: true,
        plankton_bloom: true,
        ship_fire: true,
        fireboat_response: true,
        navy_fleet_week: true,
        navy_resupply: true,
        atmospheric_river: true,
        cruise_arrival: true,
        cruise_departure: true,
        suspicious_vessel: true,
        harbor_festival: true,
        clear: true
    }
    
    private activeBusinessPatterns: Map<BusinessPatternType, BusinessPattern> = new Map()
    private operations: PortOperations = {
        craneSwayFactor: 0.1,
        loadingSpeedModifier: 1.0,
        queueLength: 0,
        railActivity: 0.5
    }
    private businessPatternTimer: number = 0
    private distantShipQueue: { type: ShipType; eta: number }[] = []
    readonly festival = new HarborFestival()
    private festivalEventId: string | null = null

    constructor() {
        Object.keys(EVENT_CONFIGS).forEach(type => {
            this.eventTimers.set(type as HarborEventType, 0)
            this.lastEventTime.set(type as HarborEventType, 0)
        })
        this.initSeasonalPattern()
    }
    
    private initSeasonalPattern() {
        this.updateSeasonalPattern()
    }

    // ========================================================================
    // BUSINESS PATTERNS
    // ========================================================================
    
    private updateSeasonalPattern() {
        const month = (Math.floor(timeSystem.getState().dayNumber / 30) % 12) + 1
        
        let containerModifier = 1.0
        if (month >= 8 && month <= 10) containerModifier = 1.4
        else if (month === 1 || month === 2) containerModifier = 0.6
        
        if (month >= 11 || month <= 3)        
        this.operations.loadingSpeedModifier = containerModifier
        this.operations.railActivity = 0.4 + (containerModifier - 0.6) * 0.5
    }
    
    triggerGeopoliticalEvent(region: 'red_sea' | 'hormuz' | 'panama'): BusinessPattern {
        const pattern: BusinessPattern = {
            type: 'tanker_geopolitical',
            active: true,
            intensity: 0.7 + simRandom() * 0.3,
            startTime: simNowMs(),
            duration: 600 + simRandom() * 1200,
            affectedShipTypes: ['tanker', 'lng'],
            arrivalModifier: 1.5 + simRandom() * 0.5,
            description: `Tanker traffic surge due to ${region.replace('_', ' ')} disruption`
        }
        
        this.activeBusinessPatterns.set('tanker_geopolitical', pattern)
        console.log(`📈 GEOPOLITICAL EVENT: ${region.replace('_', ' ')} disruption`)
        console.log(`   Tanker arrivals increased ${(pattern.arrivalModifier * 100).toFixed(0)}%`)
        
        return pattern
    }
    
    triggerTariffEvent(): BusinessPattern {
        const pattern: BusinessPattern = {
            type: 'tariff_event',
            active: true,
            intensity: 0.5 + simRandom() * 0.3,
            startTime: simNowMs(),
            duration: 900 + simRandom() * 900,
            affectedShipTypes: ['container'],
            arrivalModifier: 0.4 + simRandom() * 0.3,
            description: 'Container traffic reduced due to tariff uncertainty'
        }
        
        this.activeBusinessPatterns.set('tariff_event', pattern)
        console.log(`📉 TARIFF EVENT: Container shipping slowdown`)
        
        return pattern
    }
    
    triggerLaborAction(): BusinessPattern {
        const pattern: BusinessPattern = {
            type: 'labor_action',
            active: true,
            intensity: 0.6 + simRandom() * 0.4,
            startTime: simNowMs(),
            duration: 300 + simRandom() * 600,
            affectedShipTypes: ['container', 'bulk'],
            arrivalModifier: 0.3,
            description: 'Port worker slowdown - operations affected'
        }
        
        this.operations.loadingSpeedModifier = 0.3
        this.activeBusinessPatterns.set('labor_action', pattern)
        console.log(`⚠️ LABOR ACTION: Port operations slowed`)
        
        return pattern
    }
    
    triggerPeakSeason(): BusinessPattern {
        const pattern: BusinessPattern = {
            type: 'peak_season',
            active: true,
            intensity: 0.8,
            startTime: simNowMs(),
            duration: 1200,
            affectedShipTypes: ['container'],
            arrivalModifier: 1.5,
            description: 'Holiday peak season - maximum throughput'
        }
        
        this.operations.loadingSpeedModifier = 1.3
        this.operations.railActivity = 0.9
        this.activeBusinessPatterns.set('peak_season', pattern)
        console.log(`🎄 PEAK SEASON: Holiday shipping rush`)
        
        return pattern
    }
    
    getArrivalModifier(shipType: ShipType): number {
        let modifier = 1.0
        const month = (Math.floor(timeSystem.getState().dayNumber / 30) % 12) + 1
        
        if (shipType === 'container') {
            if (month >= 8 && month <= 10) modifier *= 1.4
            else if (month === 1 || month === 2) modifier *= 0.6
        } else if (shipType === 'tanker' || shipType === 'lng') {
            if (month >= 11 || month <= 3) modifier *= 1.2
        }
        
        this.activeBusinessPatterns.forEach(pattern => {
            if (pattern.affectedShipTypes.includes(shipType)) {
                modifier *= pattern.arrivalModifier
            }
        })
        
        const weather = useGameStore.getState().weather
        if (weather === 'storm') modifier *= 0.2
        else if (weather === 'rain') modifier *= 0.7
        else if (weather === 'fog') modifier *= 0.5
        
        return modifier
    }
    
    getOperations(): PortOperations {
        return { ...this.operations }
    }
    
    updateOperationsFromWeather(windSpeed: number, weather: string) {
        this.operations.craneSwayFactor = Math.min(1, windSpeed / 50)
        
        if (weather === 'storm') {
            this.operations.loadingSpeedModifier = 0.3
        } else if (weather === 'rain') {
            this.operations.loadingSpeedModifier = Math.max(0.5, this.operations.loadingSpeedModifier * 0.8)
        } else if (weather === 'clear') {
            this.updateSeasonalPattern()
        }
    }
    
    /**
     * Pure read: scenes call it during render, so it must not draw from the sim
     * RNG (that made the RNG stream depend on the render count). The lateral
     * jitter is a hash of the ship's ETA instead.
     */
    getDistantShipQueue(): { type: ShipType; eta: number; position: [number, number, number] }[] {
        return this.distantShipQueue.map((ship, i) => ({
            ...ship,
            position: [150 + i * 30, 0, -100 + etaJitter(ship.eta) * 50]
        }))
    }
    
    addToQueue(shipType: ShipType) {
        this.distantShipQueue.push({
            type: shipType,
            eta: simNowMs() + 300000 + simRandom() * 600000
        })
        this.operations.queueLength = this.distantShipQueue.length
    }

    // ========================================================================
    // LEVA CONTROLS
    // ========================================================================
    
    setEventEnabled(type: HarborEventType, enabled: boolean) {
        this.levaEnabled[type] = enabled
        console.log(`🎛️ Event ${type} ${enabled ? 'enabled' : 'disabled'}`)
    }

    isEventEnabled(type: HarborEventType): boolean {
        return this.levaEnabled[type] && EVENT_CONFIGS[type].enabled
    }

    getEnabledEvents(): HarborEventType[] {
        return (Object.keys(this.levaEnabled) as HarborEventType[])
            .filter(type => this.levaEnabled[type])
    }

    // ========================================================================
    // EVENT TRIGGERS
    // ========================================================================

    triggerWhaleMigration(whaleType: 'gray' | 'humpback' = 'humpback'): HarborEvent {
        const event: HarborEvent = {
            id: `whale-${simNowMs()}`,
            type: 'whale_migration',
            startTime: simNowMs(),
            duration: 600 + simRandom() * 600,
            intensity: 0.7 + simRandom() * 0.3,
            position: [80 + simRandom() * 40, 0, -50 + simRandom() * 100]
        }

        const whaleCount = whaleType === 'gray' ? 1 + Math.floor(simRandom() * 2) : 1
        
        for (let i = 0; i < whaleCount; i++) {
            const whale: WildlifeEntity = {
                id: `migration-whale-${simNowMs()}-${i}`,
                type: 'humpback_whale',
                position: [
                    event.position[0] + (simRandom() - 0.5) * 30,
                    -2,
                    event.position[2] + (simRandom() - 0.5) * 50
                ],
                velocity: [-3, 0, (simRandom() - 0.5) * 2],
                behaviorState: 'migrating',
                createdAt: simNowMs()
            }
            useGameStore.getState().addWildlife(whale)
        }

        this.triggerWhaleDuet()
        this.activeEvents.set(event.id, event)
        console.log(`🐋 ${whaleType === 'gray' ? 'Gray' : 'Humpback'} whale migration event started`)
        
        return event
    }

    triggerDolphinPod(): HarborEvent {
        const event: HarborEvent = {
            id: `dolphin-${simNowMs()}`,
            type: 'dolphin_pod',
            startTime: simNowMs(),
            duration: 180 + simRandom() * 300,
            intensity: 0.5 + simRandom() * 0.5,
            position: [0, 0, 0]
        }

        const ships = useGameStore.getState().ships
        const targetShip = ships.find(s => s.type === 'cruise' || s.type === 'container')
        
        if (targetShip) {
            event.affectedShipId = targetShip.id
            event.position = targetShip.position

            const podSize = 3 + Math.floor(simRandom() * 10)
            for (let i = 0; i < podSize; i++) {
                const dolphin: WildlifeEntity = {
                    id: `dolphin-${simNowMs()}-${i}`,
                    type: 'bottlenose_dolphin',
                    position: [
                        targetShip.position[0] + 15 + (simRandom() - 0.5) * 10,
                        0.5 + simRandom() * 0.5,
                        targetShip.position[2] + (simRandom() - 0.5) * 15
                    ],
                    velocity: [8, 0, (simRandom() - 0.5) * 3],
                    behaviorState: 'playing',
                    targetShipId: targetShip.id,
                    createdAt: simNowMs()
                }
                useGameStore.getState().addWildlife(dolphin)
            }
            console.log(`🐬 Bottlenose dolphin pod bow-riding ${targetShip.type} ship`)
        }

        this.activeEvents.set(event.id, event)
        return event
    }

    triggerSeaLionHaulout(): HarborEvent {
        const hauloutSites: [number, number, number][] = [
            [-60, 0.5, -30],  // North breakwater
            [60, 0.5, -25],   // South breakwater
            [-40, 0.5, 40],   // Pier area
        ]
        
        const site = hauloutSites[Math.floor(simRandom() * hauloutSites.length)]
        
        const event: HarborEvent = {
            id: `sealions-${simNowMs()}`,
            type: 'sea_lion_haulout',
            startTime: simNowMs(),
            duration: 600 + simRandom() * 1200,
            intensity: 0.4 + simRandom() * 0.4,
            position: site,
            metadata: {
                count: 10 + Math.floor(simRandom() * 50),
                vocalizing: simRandom() > 0.3
            }
        }

        this.activeEvents.set(event.id, event)
        console.log(`🦭 Sea lion haulout: ${event.metadata?.count} animals at breakwater`)
        
        return event
    }

    triggerPlanktonBloom(): HarborEvent {
        const event: HarborEvent = {
            id: `plankton-${simNowMs()}`,
            type: 'plankton_bloom',
            startTime: simNowMs(),
            duration: 300 + simRandom() * 300,
            intensity: 0.6 + simRandom() * 0.4,
            position: [
                (simRandom() - 0.5) * 100,
                -2,
                (simRandom() - 0.5) * 60
            ],
            metadata: {
                species: 'Lingulodinium polyedrum',
                triggerDistance: 20
            }
        }

        this.activeEvents.set(event.id, event)
        console.log(`✨ Bioluminescent plankton bloom - disturb water to see glow`)
        
        return event
    }

    triggerShipFire(shipId?: string): HarborEvent | null {
        const state = useGameStore.getState()
        const ships = state.ships
        
        let targetShip: Ship | undefined
        if (shipId) {
            targetShip = ships.find(s => s.id === shipId)
        } else {
            const flammableShips = ships.filter(s => 
                s.type === 'container' || s.type === 'tanker' || s.type === 'cruise'
            )
            if (flammableShips.length === 0) return null
            targetShip = flammableShips[Math.floor(simRandom() * flammableShips.length)]
        }

        if (!targetShip) return null

        // Store ship ID locally since targetShip may become undefined in async callbacks
        const targetShipId = targetShip.id
        const targetShipPosition = targetShip.position

        const event: HarborEvent = {
            id: `fire-${simNowMs()}`,
            type: 'ship_fire',
            startTime: simNowMs(),
            duration: 240 + simRandom() * 300,
            intensity: 0.7 + simRandom() * 0.3,
            affectedShipId: targetShipId,
            position: targetShipPosition,
            metadata: {
                deck: simRandom() > 0.5 ? 'cargo' : 'engine',
                spreading: false,
                contained: false
            }
        }

        this.activeEvents.set(event.id, event)
        
        setTimeout(() => {
            if (useGameStore.getState().ships.find(s => s.id === targetShipId)) {
                this.triggerFireboatResponse(targetShipId)
            }
        }, 5000)

        this.triggerEmergencyMusic()
        
        return event
    }

    triggerFireboatResponse(shipId: string): HarborEvent {
        const ship = useGameStore.getState().ships.find(s => s.id === shipId)
        if (!ship) throw new Error('Ship not found')

        const spawnedIds: string[] = []
        const responseCount = Math.min(this.fireboatPositions.length, 3)
        for (let i = 0; i < responseCount; i++) {
            const offset = this.fireboatPositions[i]
            const position: [number, number, number] = [
                ship.position[0] + offset[0] * 0.25,
                0,
                ship.position[2] + offset[2] * 0.25,
            ]
            try {
                const fireboat = ShipSpawner.spawnShip('fireboat', { position })
                spawnedIds.push(fireboat.id)
            } catch (err) {
                console.warn('[HarborEventSystem] Failed to spawn response fireboat:', err)
            }
        }

        const event: HarborEvent = {
            id: `fireboats-${simNowMs()}`,
            type: 'fireboat_response',
            startTime: simNowMs(),
            duration: 300,
            intensity: 1.0,
            affectedShipId: shipId,
            position: ship.position,
            metadata: {
                fireboatCount: 5,
                spawnedFireboatIds: spawnedIds,
                waterPressure: 'high',
                foamDeployed: simRandom() > 0.5
            }
        }

        this.activeEvents.set(event.id, event)
        console.log(`🚒 Fireboat response: ${spawnedIds.length} vessels deployed (${spawnedIds.join(', ')})`)
        
        return event
    }

    triggerNavyFleetWeek(): HarborEvent {
        const event: HarborEvent = {
            id: `fleetweek-${simNowMs()}`,
            type: 'navy_fleet_week',
            startTime: simNowMs(),
            duration: 900 + simRandom() * 900,
            intensity: 0.8,
            position: [100, 0, -50],
            metadata: {
                vesselType: ['destroyer', 'cruiser', 'carrier_escort'][Math.floor(simRandom() * 3)],
                hasAirShow: simRandom() > 0.5,
                libertyPending: true
            }
        }

        this.activeEvents.set(event.id, event)
        console.log(`⚓ Fleet Week visit: ${event.metadata?.vesselType}`)
        
        return event
    }

    triggerNavyResupply(): HarborEvent {
        const event: HarborEvent = {
            id: `navy-${simNowMs()}`,
            type: 'navy_resupply',
            startTime: simNowMs(),
            duration: 600,
            intensity: 0.5,
            position: [80, 0, 0],
            metadata: {
                vesselType: 'supply_ship',
                daysAtSea: 60 + Math.floor(simRandom() * 60)
            }
        }

        this.activeEvents.set(event.id, event)
        console.log(`⚓ Naval resupply ship arriving after ${event.metadata?.daysAtSea} days at sea`)
        
        return event
    }

    triggerAtmosphericRiver(): HarborEvent {
        const event: HarborEvent = {
            id: `storm-${simNowMs()}`,
            type: 'atmospheric_river',
            startTime: simNowMs(),
            duration: 480 + simRandom() * 720,
            intensity: 0.4 + simRandom() * 0.6,
            position: [0, 0, 0],
            metadata: {
                windSpeed: 40 + Math.floor(simRandom() * 40),
                rainfall: 'heavy',
                origin: 'Hawaii',
                waveHeight: 3 + simRandom() * 4
            }
        }

        weatherSystem.forceWeather('storm')
        useGameStore.getState().setWeather('storm')

        this.activeEvents.set(event.id, event)
        console.log(`⛈️ Atmospheric River (Pineapple Express) approaching`)
        
        return event
    }

    triggerCruiseArrival(): HarborEvent {
        const event: HarborEvent = {
            id: `cruise-arr-${simNowMs()}`,
            type: 'cruise_arrival',
            startTime: simNowMs(),
            duration: 300,
            intensity: 0.6,
            position: [0, 0, 50],
            metadata: {
                passengers: 2000 + Math.floor(simRandom() * 2000),
                destination: ['Mexico', 'Alaska', 'Hawaii'][Math.floor(simRandom() * 3)],
                pier: ['27', '35'][Math.floor(simRandom() * 2)]
            }
        }

        this.activeEvents.set(event.id, event)
        console.log(`🛳️ Cruise ship arriving Pier ${event.metadata?.pier}`)
        
        return event
    }

    triggerShipArrival(ship: { name: string; type: string }): HarborEvent {
        const event: HarborEvent = {
            id: `ship-arr-${simNowMs()}`,
            type: 'clear',
            startTime: simNowMs(),
            duration: 60,
            intensity: 0.3,
            position: [0, 0, 0],
            metadata: {
                shipName: ship.name,
                shipType: ship.type
            }
        }

        this.activeEvents.set(event.id, event)
        console.log(`⚓ Ship arrival: ${ship.name}`)
        
        return event
    }

    triggerCruiseDeparture(): HarborEvent {
        const event: HarborEvent = {
            id: `cruise-dep-${simNowMs()}`,
            type: 'cruise_departure',
            startTime: simNowMs(),
            duration: 180,
            intensity: 0.5,
            position: [0, 0, 50],
            metadata: {
                hornBlast: true,
                tugboats: 2
            }
        }

        this.activeEvents.set(event.id, event)
        console.log(`🛳️ Cruise ship departing - bon voyage!`)
        
        return event
    }

    triggerSuspiciousVessel(): HarborEvent {
        const event: HarborEvent = {
            id: `suspicious-${simNowMs()}`,
            type: 'suspicious_vessel',
            startTime: simNowMs(),
            duration: 120 + simRandom() * 180,
            intensity: 0.3,
            position: [
                40 + simRandom() * 40,
                0,
                -40 + simRandom() * 80
            ],
            metadata: {
                vesselType: 'small_craft',
                behavior: 'loitering',
                coastGuardNotified: true
            }
        }

        this.activeEvents.set(event.id, event)
        console.log(`⚠️ Suspicious small vessel detected`)
        
        return event
    }

    // ========================================================================
    // HARBOR FESTIVAL
    // ========================================================================

    /** Start a festival setlist. Sim input: call via recordHostInput('event.festival.start'). */
    startHarborFestival(setlist: readonly ShipType[] = FESTIVAL_SETLIST): HarborEvent | null {
        if (!this.isEventEnabled('harbor_festival')) return null
        if (!this.festival.start(setlist)) return null

        const event: HarborEvent = {
            id: `festival-${simNowMs()}`,
            type: 'harbor_festival',
            startTime: simNowMs(),
            duration: FESTIVAL_EVENT_MAX_S,
            intensity: 1,
            position: [0, 0, 0],
            metadata: { setlist: [...setlist] }
        }
        this.festivalEventId = event.id
        this.activeEvents.set(event.id, event)
        return event
    }

    stopHarborFestival() {
        if (this.festivalEventId) this.endEvent(this.festivalEventId)
    }

    // ========================================================================
    // MUSIC INTEGRATION
    // ========================================================================

    private triggerWhaleDuet() {
        const store = useGameStore.getState()
        const cruiseShip = store.ships.find(s => s.type === 'cruise')
        
        if (cruiseShip && store.musicPlaying.get(cruiseShip.id)) {
            console.log(`🎵 Whale song duet with cruise ship music`)
        }
    }

    private triggerEmergencyMusic() {
        musicSystem.setBPM(useGameStore.getState().bpm * 1.3)
        console.log(`🎵 Emergency tempo increase`)
        
        setTimeout(() => {
            musicSystem.setBPM(useGameStore.getState().bpm / 1.3)
        }, 30000)
    }

    // ========================================================================
    // EVENT UPDATE LOOP
    // ========================================================================

    update(delta: number) {
        const now = simNowMs()
        const state = useGameStore.getState()
        const month = (Math.floor(timeSystem.getState().dayNumber / 30) % 12) + 1
        const isNight = state.isNight

        this.businessPatternTimer += delta
        if (this.businessPatternTimer >= 60) {
            this.businessPatternTimer = 0
            this.updateSeasonalPattern()
            
            this.activeBusinessPatterns.forEach((pattern, type) => {
                const elapsed = (now - pattern.startTime) / 1000
                if (elapsed >= pattern.duration) {
                    this.activeBusinessPatterns.delete(type)
                    console.log(`📊 Business pattern ended: ${type}`)
                }
            })
        }
        
        if (state.weather === 'storm' || state.weather === 'rain') {
            const windSpeed = state.weather === 'storm' ? 60 : 25
            this.updateOperationsFromWeather(windSpeed, state.weather)
        }
        
        this.distantShipQueue = this.distantShipQueue.filter(ship => ship.eta > now)
        this.operations.queueLength = this.distantShipQueue.length

        this.activeEvents.forEach((event, id) => {
            const elapsed = (now - event.startTime) / 1000
            
            if (elapsed >= event.duration) {
                this.endEvent(id)
            } else {
                this.updateEvent(event, delta)
            }
        })

        this.festival.update(delta)
        if (this.festivalEventId && !this.festival.isActive()) {
            this.activeEvents.delete(this.festivalEventId)
            this.festivalEventId = null
        }

        this.eventTimers.forEach((timer, type) => {
            if (type === 'clear') return
            
            const newTimer = timer + delta
            this.eventTimers.set(type, newTimer)

            const config = EVENT_CONFIGS[type]
            const lastTime = this.lastEventTime.get(type) || 0
            const timeSinceLast = (now - lastTime) / 1000

            if (newTimer >= config.minInterval && timeSinceLast >= config.minInterval) {
                if (this.canSpawnEvent(type, config, month, isNight, state)) {
                    if (simRandom() < config.probability * delta) {
                        const event = this.spawnEvent(type)
                        if (event) {
                            this.eventTimers.set(type, 0)
                            this.lastEventTime.set(type, now)
                        }
                    }
                }
            }
        })
    }

    private canSpawnEvent(
        type: HarborEventType, 
        config: typeof EVENT_CONFIGS[HarborEventType], 
        month: number, 
        isNight: boolean,
        state: ReturnType<typeof useGameStore.getState>
    ): boolean {
        if (!this.isEventEnabled(type)) return false
        if (config.seasonality && !config.seasonality.includes(month)) return false
        if (config.timeOfDay === 'night' && !isNight) return false
        if (config.timeOfDay === 'day' && isNight) return false
        if (config.requiresShip && state.ships.length === 0) return false

        const currentCount = Array.from(this.activeEvents.values())
            .filter(e => e.type === type).length
        if (currentCount >= config.maxConcurrent) return false

        if (type === 'atmospheric_river' && state.weather === 'storm') return false
        if (type === 'ship_fire') {
            const flammableShips = state.ships.filter(s => 
                s.type === 'container' || s.type === 'tanker' || s.type === 'cruise'
            )
            if (flammableShips.length === 0) return false
        }

        return true
    }

    private spawnEvent(type: HarborEventType): HarborEvent | null {
        switch (type) {
            case 'whale_migration':
                return this.triggerWhaleMigration()
            case 'dolphin_pod':
                return this.triggerDolphinPod()
            case 'porpoise_sighting':
                return this.triggerPorpoiseSighting()
            case 'shark_patrol':
                return this.triggerSharkPatrol()
            case 'sea_lion_haulout':
                return this.triggerSeaLionHaulout()
            case 'plankton_bloom':
                return this.triggerPlanktonBloom()
            case 'ship_fire':
                return this.triggerShipFire()
            case 'navy_fleet_week':
                return this.triggerNavyFleetWeek()
            case 'navy_resupply':
                return this.triggerNavyResupply()
            case 'atmospheric_river':
                return this.triggerAtmosphericRiver()
            case 'cruise_arrival':
                return this.triggerCruiseArrival()
            case 'cruise_departure':
                return this.triggerCruiseDeparture()
            case 'suspicious_vessel':
                return this.triggerSuspiciousVessel()
            default:
                return null
        }
    }

    private updateEvent(event: HarborEvent, _delta: number) {
        switch (event.type) {
            case 'ship_fire':
                event.intensity = 0.6 + simRandom() * 0.4
                break
            case 'atmospheric_river':
                event.intensity = 0.4 + Math.sin(simNowMs() / 5000) * 0.3
                break
        }
    }

    private endEvent(id: string) {
        const event = this.activeEvents.get(id)
        if (!event) return

        switch (event.type) {
            case 'atmospheric_river':
                weatherSystem.forceWeather('clear')
                useGameStore.getState().setWeather('clear')
                console.log(`⛈️ Atmospheric River passed - resuming normal operations`)
                break
            case 'ship_fire':
                console.log(`✅ Fire extinguished on vessel`)
                break
            case 'whale_migration':
                console.log(`🐋 Whales continued migration`)
                break
            case 'harbor_festival':
                this.festival.stop()
                this.festivalEventId = null
                break
        }

        this.activeEvents.delete(id)
    }

    // ========================================================================
    // WILDLIFE SPAWNING HELPERS
    // ========================================================================

    private triggerPorpoiseSighting(): HarborEvent {
        const event: HarborEvent = {
            id: `porpoise-${simNowMs()}`,
            type: 'porpoise_sighting',
            startTime: simNowMs(),
            duration: 60 + simRandom() * 120,
            intensity: 0.3,
            position: [
                (simRandom() - 0.5) * 40,
                -0.5,
                (simRandom() - 0.5) * 40
            ]
        }

        console.log(`🐬 Harbor porpoise sighting (rare!)`)
        this.activeEvents.set(event.id, event)
        return event
    }

    private triggerSharkPatrol(): HarborEvent {
        const event: HarborEvent = {
            id: `shark-${simNowMs()}`,
            type: 'shark_patrol',
            startTime: simNowMs(),
            duration: 180 + simRandom() * 240,
            intensity: 0.5,
            position: [90, -5, (simRandom() - 0.5) * 60]
        }

        const shark: WildlifeEntity = {
            id: `shark-${simNowMs()}`,
            type: 'great_white_shark',
            position: [...event.position],
            velocity: [-5, 0, (simRandom() - 0.5) * 2],
            behaviorState: 'hunting',
            createdAt: simNowMs()
        }
        useGameStore.getState().addWildlife(shark)

        console.log(`🦈 Great white shark patrolling near harbor entrance`)
        this.activeEvents.set(event.id, event)
        return event
    }

    // ========================================================================
    // PUBLIC API
    // ========================================================================

    getActiveEvents(): HarborEvent[] {
        return Array.from(this.activeEvents.values())
    }

    getEventsByType(type: HarborEventType): HarborEvent[] {
        return this.getActiveEvents().filter(e => e.type === type)
    }

    hasActiveEvent(type: HarborEventType): boolean {
        for (const event of this.activeEvents.values()) {
            if (event.type === type) return true
        }
        return false
    }

    forceEvent(type: HarborEventType, shipId?: string): HarborEvent | null {
        this.eventTimers.set(type, EVENT_CONFIGS[type].minInterval + 1)
        
        switch (type) {
            case 'whale_migration':
                return this.triggerWhaleMigration()
            case 'ship_fire':
                return this.triggerShipFire(shipId)
            case 'atmospheric_river':
                return this.triggerAtmosphericRiver()
            case 'harbor_festival':
                return this.startHarborFestival()
            default:
                return this.spawnEvent(type)
        }
    }

    endAllEvents() {
        this.activeEvents.forEach((_, id) => this.endEvent(id))
    }

    reset() {
        this.festival.reset()
        this.festivalEventId = null
        this.activeEvents.clear()
        this.activeBusinessPatterns.clear()
        this.distantShipQueue = []
        this.businessPatternTimer = 0
        Object.keys(EVENT_CONFIGS).forEach((type) => {
            this.eventTimers.set(type as HarborEventType, 0)
            this.lastEventTime.set(type as HarborEventType, 0)
        })
    }

    snapshotIds(): string[] {
        return [...this.activeEvents.keys()].sort()
    }

    getFireboatPositions(): [number, number, number][] {
        return this.fireboatPositions
    }

    isShipOnFire(shipId: string): boolean {
        return Array.from(this.activeEvents.values())
            .some(e => e.type === 'ship_fire' && e.affectedShipId === shipId)
    }

    getShipFireIntensity(shipId: string): number {
        const fireEvent = Array.from(this.activeEvents.values())
            .find(e => e.type === 'ship_fire' && e.affectedShipId === shipId)
        return fireEvent?.intensity || 0
    }
    
    getActiveBusinessPatterns(): BusinessPattern[] {
        return Array.from(this.activeBusinessPatterns.values())
    }
    
    forceBusinessPattern(type: BusinessPatternType): BusinessPattern | null {
        switch (type) {
            case 'tanker_geopolitical':
                return this.triggerGeopoliticalEvent(['red_sea', 'hormuz', 'panama'][Math.floor(simRandom() * 3)] as 'red_sea' | 'hormuz' | 'panama')
            case 'tariff_event':
                return this.triggerTariffEvent()
            case 'labor_action':
                return this.triggerLaborAction()
            case 'peak_season':
                return this.triggerPeakSeason()
            default:
                return null
        }
    }
}

export const harborEventSystem = new HarborEventSystem()
