import { defineShip } from '../defineShip'

export const roro = defineShip({
    type: 'roro',
    display: {
        name: 'Roll-on/Roll-off Ferry',
        colors: {
            primary: '#9b59b6',
            secondary: '#bb8fce',
            glow: '#9b59b680',
            gradient: 'linear-gradient(135deg, #9b59b6, #bb8fce)',
        },
        rigColor: '#ff88ff',
        menu: {
            shortLabel: 'Ro-Ro',
            description: 'Synthwave driving rock',
            musicStyle: '"Vehicle Voyager"',
            icon: '🚗',
        },
        statusCategories: [
            { name: 'Ramps', icon: '🚗', parts: ['vehicle_ramps'] },
            { name: 'Decks', icon: '💡', parts: ['deck_lighting'] },
        ],
    },
    spawn: {
        names: [
            'Vehicle Voyager', 'Auto Ark', 'Car Carrier', 'Wheels of Fortune', 'Rolling Thunder',
            'Auto Express', 'Vehicle Venture', 'Caravan Seas', 'Auto Atlantic', 'Rolling Stock',
            'Drive-On Dream', 'Vehicle Victory',
        ],
        traffic: {
            turnaroundMinutes: 90,
            namePrefixes: ['Auto', 'Wheel', 'Drive', 'Ferry', 'Carrier'],
            numberedNames: false,
            ports: ['Japan', 'Korea', 'Germany', 'Belgium', 'California'],
            cargos: ['Vehicles', 'Heavy Equipment', 'Trailers'],
            reputationValue: 8,
        },
    },
    audio: {
        bpm: 125,
        room: 'cargo-hold',
        bus: { chorusDepth: 0.5, delayBeats: 0.5, delayFeedback: 0.3 },
        instruments: [
            { waveform: 'sawtooth', envelope: { attack: 0.01, decay: 0.2, sustain: 0.4, release: 0.5 }, volumeDb: -10 }, // lead
            { waveform: 'pulse', envelope: { attack: 0.01, decay: 0.2, sustain: 0.8, release: 0.3 }, volumeDb: -8 },     // bass
            { waveform: 'membrane', envelope: { attack: 0.001, decay: 0.4, sustain: 0.01, release: 1.4 }, volumeDb: -10 },
        ],
        song: null,
        // RO-RO Ferry
        lyrics: [],
        band: { name: 'Highway Star', genre: 'Synthwave / Driving Rock' },
    },
    show: {
        cues: () => import('../content/roro').then((m) => m.show),
        emitters: [],
        cutaway: () => import('../content/roro').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'sternRamp', label: 'Stern Ramp System', description: 'Vehicle ramp lighting' },
        { partName: 'bowVisor', label: 'Bow Visor Lights', description: 'Forward loading door illumination' },
        { partName: 'superstructure', label: 'Passenger Deck', description: 'Superstructure accent lighting' },
        { partName: 'lifeboat1', label: 'Port Lifeboat', description: 'Survival craft lighting' },
        { partName: 'lifeboat2', label: 'Starboard Lifeboat', description: 'Survival craft lighting' },
        { partName: 'sideDoorL', label: 'Port Side Door', description: 'Port side loading door lights' },
        { partName: 'sideDoorR', label: 'Starboard Side Door', description: 'Stbd side loading door lights' },
        { partName: 'mast', label: 'Mast Head Lights', description: 'Navigation and signal lights' },
    ],
    upgradeTarget: 8,
    camera: {
        spectator: { label: 'Vehicle Voyager', color: '#ff6b35' },
    },
    model: {
        glb: 'roro.glb',
        length: 19, // Typical Ro-Ro ~190m
        beam: 6.2,
        bob: 0.06,
        impostorSize: [7, 2.5, 1.8],
        silhouette: { day: '#4a3a45', night: '#1a0a15', length: 28, width: 6, height: 7 },
        waterLightColor: '#ff9e6e',
    },
    ops: {
        tugTons: 95,
        rescueReward: 900,
    },
})
