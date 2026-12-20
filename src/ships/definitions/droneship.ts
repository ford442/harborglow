import { defineShip } from '../defineShip'

export const droneship = defineShip({
    type: 'droneship',
    display: {
        name: 'Space Recovery Drone Ship',
        colors: {
            primary: '#34495e',
            secondary: '#5d6d7e',
            glow: '#34495e80',
            gradient: 'linear-gradient(135deg, #34495e, #5d6d7e)',
        },
        rigColor: '#ffff88',
        menu: {
            shortLabel: 'Drone',
            description: 'Space ambient electronic',
            musicStyle: '"OCISLY"',
            icon: '🚀',
        },
        statusCategories: [
            { name: 'Deck', icon: '🚀', parts: ['landing_platform'] },
            { name: 'Sys', icon: '⚡', parts: ['thruster_bays'] },
        ],
    },
    spawn: {
        names: [
            'Of Course I Still Love You', 'Just Read The Instructions', 'A Shortfall of Gravitas',
            'Of Course We Still Love You', 'Please Read The Instructions', 'Gravitys Rainbow',
            'Landing Platform', 'Rocket Recovery', 'Booster Base', 'Falcon Finder',
        ],
        traffic: {
            turnaroundMinutes: 45,
            namePrefixes: ['SpaceX', 'Blue', 'Rocket', 'Launch', 'Orbit'],
            numberedNames: false,
            ports: ['Cape Canaveral', 'Vandenberg', 'Kennedy', 'Canaveral', 'Kwajalein'],
            cargos: ['Rocket Booster', 'Fairing Recovery', 'Satellite'],
            reputationValue: 25,
        },
    },
    audio: {
        bpm: 105,
        room: 'ship-hall',
        bus: { roomMix: 0.7, delayBeats: 2, delayFeedback: 0.5 },
        instruments: [
            { waveform: 'supersaw', envelope: { attack: 2, decay: 1, sustain: 0.8, release: 8 }, volumeDb: -16 }, // pad
            { waveform: 'square', envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.2 }, volumeDb: -20 }, // blip
            { waveform: 'fm', envelope: { attack: 3, decay: 1, sustain: 1, release: 10 }, volumeDb: -20 },         // drone
        ],
        song: null,
        // Drone Ship
        lyrics: [],
        band: { name: 'Orbital Mechanics', genre: 'Space Ambient / Electronic' },
    },
    show: {
        cues: () => import('../content/droneship').then((m) => m.show),
        emitters: [],
        cutaway: () => import('../content/droneship').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'thruster1', label: 'Port-Aft Thruster', description: 'Azimuth thruster bay light' },
        { partName: 'thruster2', label: 'Stbd-Aft Thruster', description: 'Azimuth thruster bay light' },
        { partName: 'thruster3', label: 'Port-Fwd Thruster', description: 'Azimuth thruster bay light' },
        { partName: 'thruster4', label: 'Stbd-Fwd Thruster', description: 'Azimuth thruster bay light' },
        { partName: 'equipmentContainer', label: 'Equipment Bay', description: 'Generator room lighting' },
        { partName: 'starlinkDish', label: 'Comm Array', description: 'Starlink and antenna lighting' },
        { partName: 'cameras', label: 'Camera System', description: 'Landing camera floodlights' },
        { partName: 'octagrabber', label: 'Octagrabber', description: 'Robot securing system lights' },
    ],
    upgradeTarget: 6,
    camera: {
        spectator: { label: 'Of Course I Still Love You', color: '#ffffff' },
    },
    model: {
        glb: 'droneship.glb',
        length: 9, // ASDS ~90m
        beam: 4,
        bob: 0.1,
        impostorSize: [4.6, 1, 3],
        silhouette: { day: '#3a3a3a', night: '#0a0a0a', length: 15, width: 8, height: 2 },
        waterLightColor: '#a3d8ff',
    },
    ops: {
        tugTons: 70,
        rescueReward: 600,
    },
})
