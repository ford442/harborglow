import { defineShip } from '../defineShip'

export const lng = defineShip({
    type: 'lng',
    display: {
        name: 'Q-Max LNG Carrier',
        colors: {
            primary: '#00bfff',
            secondary: '#87ceeb',
            glow: '#00bfff80',
            gradient: 'linear-gradient(135deg, #00bfff, #87ceeb)',
        },
        rigColor: '#4488ff',
        menu: {
            shortLabel: 'LNG',
            description: 'Cryogenic ambient techno',
            musicStyle: '"Cryo Titan"',
            icon: '❄️',
        },
        statusCategories: [
            { name: 'Tanks', icon: '❄️', parts: ['membrane_tanks'] },
            { name: 'Super', icon: '🏭', parts: ['superstructure'] },
        ],
    },
    spawn: {
        names: [
            'Cryo Titan', 'Frozen Flame', 'LNG Legend', 'Arctic Arrow', 'Gas Giant', 'Cryo Queen',
            'Polar Pioneer', 'LNG Voyager', 'Frost Carrier', 'Gas Guardian', 'Arctic Express',
            'Cryo Master',
        ],
        traffic: {
            turnaroundMinutes: 300,
            namePrefixes: ['Gas', 'LNG', 'Cryo', 'Arctic', 'Energy'],
            numberedNames: false,
            ports: ['Qatar', 'Australia', 'Malaysia', 'Nigeria', 'Norway'],
            cargos: ['Liquefied Natural Gas', 'LNG'],
            reputationValue: 14,
        },
    },
    audio: {
        bpm: 118,
        room: 'ship-hall',
        bus: { roomMix: 0.6, chorusDepth: 0.7 },
        instruments: [
            { waveform: 'sine', envelope: { attack: 2, decay: 1, sustain: 0.8, release: 4 }, volumeDb: -14 },     // pad
            { waveform: 'fm', envelope: { attack: 0.5, decay: 0.5, sustain: 0.5, release: 2 }, volumeDb: -16 },
            { waveform: 'sine', envelope: { attack: 1, decay: 0.5, sustain: 0.9, release: 3 }, volumeDb: -8 },    // sub
        ],
        song: null,
        // LNG Carrier
        lyrics: [],
        band: { name: 'Cryogenic Pulse', genre: 'Ambient / Cryogenic Techno' },
    },
    show: {
        cues: () => import('../content/lng').then((m) => m.show),
        emitters: [],
        cutaway: () => import('../content/lng').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'membraneTank1', label: 'Tank 1 Cryo-Lights', description: 'Forward membrane tank glow' },
        { partName: 'membraneTank2', label: 'Tank 2 Cryo-Lights', description: 'Forward-mid tank illumination' },
        { partName: 'membraneTank3', label: 'Tank 3 Cryo-Lights', description: 'Aft-mid tank glow system' },
        { partName: 'membraneTank4', label: 'Tank 4 Cryo-Lights', description: 'Aft membrane tank illumination' },
        { partName: 'superstructure', label: 'Accommodation Lights', description: 'Living quarters accent lighting' },
        { partName: 'mast', label: 'Navigation Mast', description: 'Combined lantern array' },
        { partName: 'loadingArm1', label: 'Stbd Loading Arm', description: 'Cryogenic arm floodlight' },
        { partName: 'loadingArm2', label: 'Port Loading Arm', description: 'Cryogenic arm floodlight' },
        { partName: 'reliquefaction', label: 'Process Plant', description: 'Reliquefaction unit lighting' },
        { partName: 'tankBarrier1', label: 'Tank Barrier LEDs', description: 'Inter-barrier illumination' },
    ],
    upgradeTarget: 10,
    camera: {
        spectator: { label: 'Cryo Titan', color: '#00ffff' },
    },
    model: {
        glb: 'lng_carrier.glb',
        length: 35, // Q-Max ~345m
        beam: 9.5,
        bob: 0.035,
        impostorSize: [14, 3.5, 2.2],
        silhouette: { day: '#3a454a', night: '#0a151a', length: 42, width: 6, height: 6 },
        waterLightColor: '#7bd6ff',
    },
    ops: {
        tugTons: 140,
        rescueReward: 1400,
    },
})
