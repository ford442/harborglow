import { SHIPS, type ShipType } from '../../ships/registry'
import type { EffectsOptions } from '../audio/AudioRuntime'
import { Instrument, InstrumentOptions } from '../audio/voices'

// =============================================================================
// SYNTH CREATION AND BUS EFFECTS PER SHIP
// Each ship's definition (src/ships/definitions) lists its instruments
// (waveform + envelope + level) and the bus effects its track wants while it
// plays. The WASM engine has one effects bus, so these are applied by
// MusicSystem when that ship's music starts.
// =============================================================================

/** Bus effects for a track. Delay is in beats so it follows the ship's BPM. */
export interface MusicBusEffects extends Omit<EffectsOptions, 'delaySeconds' | 'room'> {
    delayBeats?: number
}

export interface SynthChainConfig {
    instruments: Instrument[]
    bus: MusicBusEffects
}

const chain = (bus: MusicBusEffects, ...instruments: InstrumentOptions[]): SynthChainConfig => ({
    bus,
    instruments: instruments.map((options) => new Instrument(options)),
})

/** A ship's instruments and bus, from its definition (src/ships/definitions). */
export const createSynthChain = (shipType: ShipType): SynthChainConfig => {
    const audio = SHIPS[shipType]?.audio
    return audio ? chain(audio.bus, ...audio.instruments) : { instruments: [], bus: {} }
}
