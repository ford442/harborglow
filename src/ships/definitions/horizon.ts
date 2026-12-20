import { defineShip } from '../defineShip'

export const horizon = defineShip({
    type: 'horizon',
    display: {
        name: 'Horizon Deep Research Vessel',
        colors: {
            primary: '#3388cc',
            secondary: '#55aaee',
            glow: '#3388cc80',
            gradient: 'linear-gradient(135deg, #3388cc, #55aaee)',
        },
        rigColor: '#44aaff',
        menu: null,
        statusCategories: [
            { name: 'Science', icon: '🔬', parts: ['labModule', 'sonarDome'] },
            { name: 'Ops', icon: '🚁', parts: ['aFrame', 'mastArray'] },
        ],
    },
    spawn: {
        names: [
            'Horizon Deep', 'Abyss Pioneer', 'Meridian Quest', 'Deep Meridian', 'Ocean Frontier',
            'Depth Seeker', 'Blue Horizon', 'Silent Deep', 'Trench Walker', 'Pressure Wave',
            'Deepsea Atlas', 'Dark Water',
        ],
        traffic: {
            turnaroundMinutes: 90,
            namePrefixes: ['Horizon', 'Abyss', 'Deep', 'Ocean', 'Trench'],
            numberedNames: false,
            ports: ['Woods Hole', 'Scripps', 'Monterey Bay', 'Hawaii', 'South Pacific'],
            cargos: ['Scientific Equipment', 'Research Team', 'Core Samples', 'ROV Systems'],
            reputationValue: 18,
        },
    },
    audio: {
        bpm: 100,
        room: 'ship-hall',
        bus: { roomMix: 0.55, delayBeats: 1, delayFeedback: 0.15 },
        instruments: [
            { waveform: 'sine', envelope: { attack: 1.5, decay: 1, sustain: 0.7, release: 6 }, volumeDb: -14 },   // pad
            { waveform: 'sine', envelope: { attack: 0.001, decay: 0.6, sustain: 0, release: 1.5 }, volumeDb: -20 }, // blip
        ],
        song: null,
        // Horizon Deep - "Meridian" - Oceanic Ambient
        lyrics: [
            { time: '0:0', text: 'Beneath the deep we find…' },
            { time: '1:0', text: 'the light we left behind…' },
            { time: '2:0', text: 'HarborGlow…' },
            { time: '4:0', text: 'Horizon calling…' },
        ],
        band: { name: 'Deep Meridian', genre: 'Oceanic Ambient / Post-Rock' },
    },
    show: {
        cues: () => import('../content/horizon').then((m) => m.show),
        emitters: [],
        cutaway: () => import('../content/horizon').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'sonarDome', label: 'Sonar Array', description: 'Multibeam sonar dome lighting' },
        { partName: 'aFrame', label: 'A-Frame Crane', description: 'Deployment crane floodlights' },
        { partName: 'labModule', label: 'Lab Module', description: 'Research lab accent lighting' },
        { partName: 'mastArray', label: 'Mast Array', description: 'Science mast navigation lights' },
    ],
    upgradeTarget: 4,
    camera: {
        spectator: { label: 'Meridian', color: '#3388cc' },
    },
    model: {
        glb: 'horizon.glb',
        length: 14, // Deep-ocean research vessel ~70m
        beam: 4.6,
        bob: 0.06,
        impostorSize: [6, 2, 1.5],
        silhouette: { day: '#3a4045', night: '#0a1015', length: 20, width: 5, height: 5 },
        waterLightColor: '#95beff',
    },
    ops: {
        tugTons: 90,
        rescueReward: 1000,
    },
})
