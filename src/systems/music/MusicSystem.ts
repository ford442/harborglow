import { SHIPS, SHIP_TYPES, type ShipType } from '../../ships/registry'
import { getShipContent, loadShipContent } from '../../ships/content'
import type { BandInfo, LyricEntry, Song } from '../../ships/types'
import { createSynthChain, SynthChainConfig } from './musicSynthChains'
import { DEFAULT_DELAY_MIX, audioRuntime } from '../audio/AudioRuntime'
import { positionToBeats, scheduleLoop, scheduleSequence, transport } from '../audio/transport'
import { unlockAudio } from '../audio/voices'

// =============================================================================
// MUSIC SYSTEM - Main orchestrator
// Plays the upgraded ship's track on the shared beat transport, clocked by sim
// time, with lyrics keyed to transport beats.
// =============================================================================

/** Bus effects a track may set; cleared when music stops (the room is left to the scene). */
const DRY_MUSIC_BUS = {
    distortion: 0, bitDepth: 24, delaySeconds: 0, delayFeedback: 0, delayMix: DEFAULT_DELAY_MIX, chorusDepth: 0,
}

const CLIMAX_SECONDS = 5

// Every ship without its own song plays the cruise liner's ("Ocean Symphony"),
// on the cruise instruments, until per-ship songs land (#295).
const HARBOR_THEME_SHIP: ShipType = 'cruise'

class MusicSystem {
    private synthChains: Map<ShipType, SynthChainConfig> = new Map()
    private lyrics: Map<ShipType, readonly LyricEntry[]> = new Map()
    private currentLyricIndex: Map<ShipType, number> = new Map()
    private scheduledEvents: number[] = []
    private currentShip: ShipType | null = null
    private isInitialized: boolean = false

    constructor() {
        this.initializeLyrics()
    }

    private initializeLyrics() {
        SHIP_TYPES.forEach(shipType => {
            this.lyrics.set(shipType, SHIPS[shipType].audio.lyrics)
            this.currentLyricIndex.set(shipType, 0)
        })
    }

    private async initializeAudio() {
        if (this.isInitialized) return

        await unlockAudio()

        SHIP_TYPES.forEach(shipType => {
            this.synthChains.set(shipType, createSynthChain(shipType))
        })

        this.isInitialized = true
    }

    /** Schedule a song on the transport, on the harbor-theme instruments. Returns event ids for clearing. */
    private scheduleSong(song: Song | null): number[] {
        if (!song) return []
        const [lead, pad, bass] = this.synthChains.get(HARBOR_THEME_SHIP)?.instruments ?? []
        return [
            ...scheduleLoop(transport, song.chords, song.chordLoopBeats, (_beat, chord, time) => {
                lead?.play([...chord.notes], '1n', { at: time })
                pad?.play([...chord.notes], '2n', { velocity: 0.6, at: time })
            }),
            scheduleSequence(transport, song.bass, song.bassStepBeats, (_beat, note, time) => {
                bass?.play(note, '2n', { at: time })
            }),
        ]
    }

    private clearScheduled() {
        this.scheduledEvents.forEach(id => transport.clear(id))
        this.scheduledEvents = []
    }

    private applyBus(shipType: ShipType, bpm: number) {
        const { delayBeats = 0, roomMix = 0.35, ...bus } = this.synthChains.get(shipType)?.bus ?? {}
        audioRuntime.setEffects({
            ...DRY_MUSIC_BUS,
            ...bus,
            delaySeconds: delayBeats * (60 / bpm),
            room: SHIPS[shipType].audio.room,
            roomMix,
        })
    }

    // =========================================================================
    // PUBLIC API
    // =========================================================================

    getBandInfo(shipType: ShipType): BandInfo {
        return SHIPS[shipType].audio.band
    }

    /**
     * Start a ship's track. `offsetSeconds` is sim time into the song (the
     * multiplayer path passes simTime so every peer lands on the same beat).
     */
    async startMusic(shipType: ShipType, offsetSeconds = 0) {
        await Promise.all([this.initializeAudio(), loadShipContent()])
        const bpm = SHIPS[shipType].audio.bpm
        const song = getShipContent(shipType)?.song ?? getShipContent(HARBOR_THEME_SHIP)?.song ?? null

        this.clearScheduled()
        this.currentShip = shipType
        transport.bpm = bpm
        this.applyBus(shipType, bpm)
        this.scheduledEvents = this.scheduleSong(song)
        transport.start({ clock: 'sim', atBeat: Math.max(0, offsetSeconds) * (bpm / 60) })
    }

    stopMusic(shipType: ShipType) {
        if (this.currentShip === shipType) this.stopAllMusic()
    }

    stopAllMusic() {
        if (this.currentShip === null) return
        this.clearScheduled()
        transport.stop()
        this.synthChains.forEach(chain => chain.instruments.forEach(instrument => instrument.release()))
        audioRuntime.setEffects(DRY_MUSIC_BUS)
        this.currentShip = null
    }

    setBPM(bpm: number) {
        transport.bpm = bpm
    }

    getCurrentLyric(shipType: ShipType): string {
        if (!this.isPlaying(shipType)) return ''

        const lyrics = this.lyrics.get(shipType) || []
        if (lyrics.length === 0) return ''

        // What the player hears now, not what the engine is queueing.
        const beats = transport.audibleBeats
        for (let i = lyrics.length - 1; i >= 0; i--) {
            if (beats >= positionToBeats(lyrics[i].time)) {
                this.currentLyricIndex.set(shipType, i)
                return lyrics[i].text
            }
        }

        return ''
    }

    getLyrics(shipType: ShipType): readonly LyricEntry[] {
        return this.lyrics.get(shipType) || []
    }

    getTransportPosition(shipType: ShipType): string {
        return this.currentShip === shipType ? transport.position : '0:0'
    }

    isPlaying(shipType: ShipType): boolean {
        return this.currentShip === shipType && transport.state === 'started'
    }

    triggerClimax(shipType: ShipType) {
        console.log(`🎵 MUSIC CLIMAX for ${shipType}!`)

        if (this.currentShip !== shipType) return

        const originalBPM = transport.bpm
        transport.bpm = originalBPM * 1.2

        const instruments = this.synthChains.get(shipType)?.instruments ?? []
        instruments.forEach(instrument => { instrument.volumeDb += 3 })

        transport.scheduleIn(() => {
            transport.bpm = originalBPM
            instruments.forEach(instrument => { instrument.volumeDb -= 3 })
        }, CLIMAX_SECONDS * (transport.bpm / 60))
    }

    dispose() {
        this.stopAllMusic()
        this.synthChains.forEach(chain => chain.instruments.forEach(instrument => instrument.dispose()))
        this.synthChains.clear()
        this.isInitialized = false
    }
}

export const musicSystem = new MusicSystem()
export { MusicSystem }
