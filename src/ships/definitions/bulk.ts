import { defineShip } from '../defineShip'

export const bulk = defineShip({
    type: 'bulk',
    display: {
        name: 'Capesize Bulk Carrier',
        colors: {
            primary: '#8b4513',
            secondary: '#a0522d',
            glow: '#8b451380',
            gradient: 'linear-gradient(135deg, #8b4513, #a0522d)',
        },
        rigColor: '#88ff88',
        menu: {
            shortLabel: 'Bulk',
            description: 'Industrial metal and hard rock',
            musicStyle: '"Iron Mountain"',
            icon: '⛰️',
        },
        statusCategories: [
            { name: 'Holds', icon: '🌾', parts: ['hatch_lights'] },
            { name: 'Gear', icon: '🏗️', parts: ['deck_cranes'] },
        ],
    },
    spawn: {
        names: [
            'Iron Mountain', 'Coal Colossus', 'Grain Guardian', 'Ore Odyssey', 'Mineral Majesty',
            'Bulk Behemoth', 'Cargo Mountain', 'Rock Runner', 'Earth Mover', 'Raw Power',
            'Mineral King', 'Ore Titan',
        ],
        traffic: {
            turnaroundMinutes: 200,
            namePrefixes: ['Iron', 'Coal', 'Grain', 'Mineral', 'Bulk'],
            numberedNames: false,
            ports: ['Port Hedland', 'Santos', 'Cape Town', 'Qingdao', 'Norfolk'],
            cargos: ['Iron Ore', 'Coal', 'Grain', 'Bauxite'],
            reputationValue: 8,
        },
    },
    audio: {
        bpm: 135,
        room: 'cargo-hold',
        bus: { roomMix: 0.25, distortion: 0.12 },
        instruments: [
            { waveform: 'sawtooth', envelope: { attack: 0.01, decay: 0.3, sustain: 0.5, release: 0.8 }, volumeDb: -10 }, // guitar
            { waveform: 'square', envelope: { attack: 0.01, decay: 0.2, sustain: 0.8, release: 0.4 }, volumeDb: -6 },    // bass
            { waveform: 'metal', envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.01 }, volumeDb: -12 },
        ],
        song: null,
        // Bulk Carrier
        lyrics: [],
        band: { name: 'Iron Ore Orchestra', genre: 'Industrial Metal / Hard Rock' },
    },
    show: {
        cues: () => import('../content/bulk').then((m) => m.show),
        emitters: [],
        cutaway: () => import('../content/bulk').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'hatch1', label: 'Hold 1-2 Lighting', description: 'Fore cargo hold floodlights' },
        { partName: 'hatch2', label: 'Hold 3-4 Lighting', description: 'Mid-forward hold illumination' },
        { partName: 'hatch3', label: 'Hold 5-6 Lighting', description: 'Mid-aft hold floodlights' },
        { partName: 'hatch4', label: 'Hold 7-9 Lighting', description: 'Aft cargo hold illumination' },
        { partName: 'crane1', label: 'Port Fore Crane', description: 'Gantry crane LED array' },
        { partName: 'crane2', label: 'Stbd Fore Crane', description: 'Gantry crane LED array' },
        { partName: 'crane3', label: 'Port Aft Crane', description: 'Gantry crane LED array' },
        { partName: 'crane4', label: 'Stbd Aft Crane', description: 'Gantry crane LED array' },
        { partName: 'funnel', label: 'Exhaust Funnel', description: 'Stack light projection system' },
    ],
    upgradeTarget: 9,
    camera: {
        spectator: { label: 'Iron Mountain', color: '#8b4513' },
    },
    model: {
        glb: 'bulk.glb',
        length: 29, // Capesize ~290m
        beam: 8.5,
        bob: 0.04,
        impostorSize: [12, 3, 2],
        silhouette: { day: '#453a35', night: '#15100a', length: 38, width: 6, height: 6 },
        waterLightColor: '#e6b87f',
    },
    ops: {
        tugTons: 135,
        rescueReward: 1000,
    },
})
