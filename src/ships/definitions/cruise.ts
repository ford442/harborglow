import { defineShip } from '../defineShip'

export const cruise = defineShip({
    type: 'cruise',
    display: {
        name: 'Mega Cruise Liner',
        colors: {
            primary: '#ff6b9d',
            secondary: '#ff8fb3',
            glow: '#ff6b9d80',
            gradient: 'linear-gradient(135deg, #ff6b9d, #ff8fb3)',
        },
        rigColor: '#00d4ff',
        menu: {
            shortLabel: 'Cruise',
            description: 'Orchestral music with choir synth',
            musicStyle: '"Ocean Symphony"',
            icon: '🚢',
        },
        statusCategories: [
            { name: 'Exterior', icon: '🚢', parts: ['bow_lights', 'stern_lights', 'funnel'] },
            { name: 'Decks', icon: '🏨', parts: ['balcony_railing', 'pool_area'] },
            { name: 'Bridge', icon: '🧭', parts: ['mast'] },
        ],
    },
    spawn: {
        names: [
            'Ocean Symphony', 'Sea Princess', 'Star Voyager', 'Royal Horizon', 'Pacific Dream',
            'Atlantic Majesty', 'Crystal Wave', 'Golden Sunset', 'Silver Moon', 'Diamond Seas',
            'Eternal Horizon', 'Paradise Crown',
        ],
        traffic: {
            turnaroundMinutes: 120,
            namePrefixes: ['Pacific', 'Golden', 'Star', 'Majestic', 'Royal'],
            numberedNames: false,
            ports: ['Vancouver', 'Seattle', 'Los Angeles', 'Mexico', 'Alaska'],
            cargos: ['Tourists', 'Cruise Passengers', 'Expedition'],
            reputationValue: 15,
        },
    },
    audio: {
        bpm: 120,
        room: 'ship-hall',
        bus: { roomMix: 0.4, chorusDepth: 0.5 },
        instruments: [
            { waveform: 'sawtooth', envelope: { attack: 0.3, decay: 0.2, sustain: 0.6, release: 1.5 }, volumeDb: -8 },  // lead
            { waveform: 'triangle', envelope: { attack: 0.8, decay: 0.5, sustain: 0.7, release: 2 }, volumeDb: -12 },   // pad
            { waveform: 'sine', envelope: { attack: 0.1, decay: 0.3, sustain: 0.8, release: 0.8 }, volumeDb: -6 },      // bass
        ],
        song: () => import('../content/songs/oceanSymphony').then((m) => m.oceanSymphony),
        // Mega Cruise Liner - "Ocean Symphony" - Orchestral + choir
        lyrics: [
            { time: '0:0', text: 'We sail through the night…' },
            { time: '0:2', text: 'stars shining bright…' },
            { time: '1:0', text: 'lights ignite…' },
            { time: '1:2', text: 'HarborGlow!' },
            { time: '2:0', text: 'Ocean Symphony!' },
            { time: '2:2', text: 'Dancing on the waves!' },
            { time: '3:0', text: 'We are the light…' },
            { time: '3:2', text: 'through the night…' },
            { time: '4:0', text: 'HarborGlow!' },
        ],
        band: { name: 'The Deck Dancers', genre: 'Orchestral Pop Symphony' },
    },
    show: {
        title: 'Cruise Liner Finale',
        cues: () => import('../content/cruise').then((m) => m.show),
        emitters: [
            { kind: 'fireworks', attachmentPoint: 'funnel1', beat: 24, lengthBeats: 7, density: 0.25, color: '#ffd700' },
            { kind: 'fireworks', attachmentPoint: 'funnel2', beat: 24, lengthBeats: 7, density: 0.25, color: '#ffd700' },
            { kind: 'fireworks', attachmentPoint: 'balcony5', beat: 28, lengthBeats: 3, density: 0.15, color: '#ffffff' },
            { kind: 'fireworks', attachmentPoint: 'balcony6', beat: 28, lengthBeats: 3, density: 0.15, color: '#ffffff' },
        ],
        cutaway: () => import('../content/cruise').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'balcony1', label: 'Port Fore Balcony', description: 'LED rail lighting' },
        { partName: 'balcony2', label: 'Starboard Fore Balcony', description: 'LED rail lighting' },
        { partName: 'balcony3', label: 'Port Mid Balcony', description: 'Ambient deck lights' },
        { partName: 'balcony4', label: 'Starboard Mid Balcony', description: 'Ambient deck lights' },
        { partName: 'balcony5', label: 'Port Aft Balcony', description: 'Sunset accent lights' },
        { partName: 'balcony6', label: 'Starboard Aft Balcony', description: 'Sunset accent lights' },
        { partName: 'funnel', label: 'Giant Funnel Array', description: 'Smokestack light show' },
        { partName: 'stern', label: 'Stern Water-Curtain', description: 'Aqua light projection' },
    ],
    upgradeTarget: 8,
    camera: {
        spectator: { label: 'Ocean Symphony', color: '#ff6b9d' },
    },
    model: {
        glb: 'cruise_liner.glb',
        length: 20,
        beam: 6,
        bob: 0.08,
        impostorSize: [6, 2, 1.5],
        silhouette: { day: '#4a3a40', night: '#1a0a10', length: 30, width: 6, height: 8 },
        waterLightColor: '#ffc27d',
    },
    ops: {
        tugTons: 160,
        rescueReward: 800,
    },
})
