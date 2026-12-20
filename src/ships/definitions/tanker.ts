import { defineShip } from '../defineShip'

export const tanker = defineShip({
    type: 'tanker',
    display: {
        name: 'VLCC Oil Tanker',
        colors: {
            primary: '#ff9500',
            secondary: '#ffb84d',
            glow: '#ff950080',
            gradient: 'linear-gradient(135deg, #ff9500, #ffb84d)',
        },
        rigColor: '#ff4444',
        menu: {
            shortLabel: 'Tanker',
            description: 'Industrial dubstep and metal',
            musicStyle: '"Flame Runner"',
            icon: '⛽',
        },
        statusCategories: [
            { name: 'Hull', icon: '🛢️', parts: ['flare_stack', 'rail_lights'] },
            { name: 'Bridge', icon: '🧭', parts: ['bridge'] },
        ],
    },
    spawn: {
        names: [
            'Flame Runner', 'Black Gold', 'Oil Titan', 'Energy Giant', 'Petro King', 'Liquid Power',
            'Oil Horizon', 'Energy Voyager', 'Black Pearl', 'Liquid Giant', 'Oil Master',
            'Petro Legend',
        ],
        traffic: {
            turnaroundMinutes: 240,
            namePrefixes: ['Oil', 'Petro', 'Marine', 'Atlantic', 'Global'],
            numberedNames: true,
            ports: ['Valdez', 'Houston', 'Rotterdam', 'Singapore', 'Vladivostok'],
            cargos: ['Crude Oil', 'Refined Products', 'Chemicals'],
            reputationValue: 12,
        },
    },
    audio: {
        bpm: 140,
        room: 'tanker-hold',
        bus: { roomMix: 0.25, bitDepth: 8 },
        instruments: [
            { waveform: 'metal', envelope: { attack: 0.001, decay: 0.3, sustain: 0, release: 0.2 }, volumeDb: -8 },
            { waveform: 'noise', envelope: { attack: 0.05, decay: 0.2, sustain: 0.1, release: 0.2 }, volumeDb: -18 },
            { waveform: 'sawtooth', envelope: { attack: 0.01, decay: 0.3, sustain: 0.8, release: 0.5 }, volumeDb: -2 },  // sub
        ],
        song: null,
        // VLCC Oil Tanker - "Flame Runner" - Gritty industrial / dubstep
        lyrics: [
            { time: '0:0', text: 'Black gold flows…' },
            { time: '0:2', text: 'fire glows…' },
            { time: '1:0', text: 'we own these glowing seas!' },
            { time: '1:2', text: 'FLAME RUNNER!' },
            { time: '2:0', text: 'Industrial might!' },
            { time: '2:2', text: 'Burning through the night!' },
            { time: '3:0', text: 'We are the fire!' },
            { time: '3:2', text: 'HarborGlow!' },
            { time: '4:0', text: 'Oil and flame!' },
            { time: '4:2', text: 'Know our name!' },
        ],
        band: { name: 'Industrial Flames', genre: 'Dubstep / Industrial' },
    },
    show: {
        cues: () => import('../content/tanker').then((m) => m.show),
        emitters: [],
        cutaway: () => import('../content/tanker').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'flare', label: 'Flare Stack Projector', description: 'Flame-effect light show' },
        { partName: 'rail1', label: 'Fore Deck Rails', description: 'Safety rail lighting' },
        { partName: 'rail2', label: 'Mid Deck Rails', description: 'Walkway illumination' },
        { partName: 'rail3', label: 'Aft Deck Rails', description: 'Perimeter floodlights' },
        { partName: 'rail4', label: 'Bridge Wing Rails', description: 'Navigation rail lights' },
        { partName: 'hull1', label: 'Bow Hull Wash', description: 'Underwater projection' },
        { partName: 'hull2', label: 'Stern Hull Wash', description: 'Wake illumination' },
        { partName: 'hull3', label: 'Port Hull Array', description: 'Side floodlighting' },
    ],
    upgradeTarget: 8,
    camera: {
        spectator: { label: 'Flame Runner', color: '#ff9500' },
    },
    model: {
        glb: 'oil_tanker.glb',
        length: 26,
        beam: 7.2,
        bob: 0.03,
        impostorSize: [8, 2, 2.5],
        silhouette: { day: '#4a453a', night: '#1a150a', length: 40, width: 7, height: 5 },
        waterLightColor: '#ff9c4f',
    },
    ops: {
        tugTons: 145,
        rescueReward: 1500,
    },
})
