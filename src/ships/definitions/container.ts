import { defineShip } from '../defineShip'

export const container = defineShip({
    type: 'container',
    display: {
        name: 'Ultra Container Vessel',
        colors: {
            primary: '#00d4aa',
            secondary: '#00ffb8',
            glow: '#00d4aa80',
            gradient: 'linear-gradient(135deg, #00d4aa, #00ffb8)',
        },
        rigColor: '#ffaa00',
        menu: {
            shortLabel: 'Container',
            description: 'Future bass and techno beats',
            musicStyle: '"Neon Stack"',
            icon: '⬛',
        },
        statusCategories: [
            { name: 'Stacks', icon: '📦', parts: ['stack_lights', 'crane_lights'] },
            { name: 'Bridge', icon: '🧭', parts: ['bridge_wings', 'mast'] },
        ],
    },
    spawn: {
        names: [
            'Neon Stack', 'Freight Giant', 'Cargo Titan', 'Global Express', 'Trade Master',
            'Container King', 'Logistics Star', 'Cargo Galaxy', 'Trade Horizon', 'Freight Voyager',
            'Container Force', 'Cargo Legend',
        ],
        traffic: {
            turnaroundMinutes: 180,
            namePrefixes: ['MSC', 'Maersk', 'Ever', 'COSCO', 'Hapag'],
            numberedNames: true,
            ports: ['Shanghai', 'Singapore', 'Busan', 'Tokyo', 'Long Beach'],
            cargos: ['Electronics', 'Automotive', 'Consumer Goods', 'Machinery'],
            reputationValue: 10,
        },
    },
    audio: {
        bpm: 128,
        room: 'cargo-hold',
        bus: { delayBeats: 0.5, delayFeedback: 0.4 },
        instruments: [
            { waveform: 'fm', envelope: { attack: 0.01, decay: 0.2, sustain: 0.2, release: 0.2 }, volumeDb: -10 },
            { waveform: 'membrane', envelope: { attack: 0.001, decay: 0.4, sustain: 0.01, release: 1.4 }, volumeDb: -4 },
            { waveform: 'metal', envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.01 }, volumeDb: -15 },
        ],
        song: null,
        // Ultra Large Container Vessel - "Neon Stack" - Heavy techno / future bass
        lyrics: [
            { time: '0:0', text: 'Stack it high…' },
            { time: '0:1', text: 'touch the sky…' },
            { time: '0:2', text: 'light the sky…' },
            { time: '0:3', text: 'NEON STACK!' },
            { time: '1:0', text: 'Move that freight all night!' },
            { time: '1:2', text: 'Beat so tight!' },
            { time: '2:0', text: 'Containers glowing bright!' },
            { time: '2:2', text: 'HarborGlow!' },
            { time: '3:0', text: 'Stack it higher!' },
            { time: '3:2', text: 'Set it on fire!' },
        ],
        band: { name: 'Neon Freight Crew', genre: 'Future Bass / Techno' },
    },
    show: {
        cues: () => import('../content/container').then((m) => m.show),
        emitters: [],
        cutaway: () => import('../content/container').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'stack1', label: 'Forward Stack Array', description: 'Container top floodlights' },
        { partName: 'stack2', label: 'Forward-Mid Stack', description: 'Stack accent lighting' },
        { partName: 'stack3', label: 'Center Stack Array', description: 'Main mast beacons' },
        { partName: 'stack4', label: 'Aft-Mid Stack', description: 'Cargo bay illumination' },
        { partName: 'stack5', label: 'Aft Stack Array', description: 'Stern cargo lights' },
        { partName: 'top1', label: 'Fore Mast Array', description: 'Rotating searchlight' },
        { partName: 'top2', label: 'Center Mast Array', description: 'LED billboard array' },
        { partName: 'top3', label: 'Aft Mast Array', description: 'Navigation beacon' },
        { partName: 'side1', label: 'Port Hull LED Wall', description: 'Full side LED billboard' },
        { partName: 'side2', label: 'Starboard Hull LED Wall', description: 'Full side LED billboard' },
    ],
    upgradeTarget: 10,
    camera: {
        spectator: { label: 'Neon Stack', color: '#00d4aa' },
    },
    model: {
        glb: 'container_vessel.glb',
        length: 22,
        beam: 7.5,
        bob: 0.05,
        impostorSize: [10, 1.5, 2],
        silhouette: { day: '#3a4a45', night: '#0a1a15', length: 35, width: 5, height: 6 },
        waterLightColor: '#66d7ff',
    },
    ops: {
        tugTons: 125,
        rescueReward: 1200,
    },
})
