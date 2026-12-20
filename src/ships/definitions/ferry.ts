import { defineShip } from '../defineShip'

export const ferry = defineShip({
    type: 'ferry',
    display: {
        name: 'Island Hopper Ferry',
        colors: {
            primary: '#00cc88',
            secondary: '#33ddaa',
            glow: '#00cc8880',
            gradient: 'linear-gradient(135deg, #00cc88, #33ddaa)',
        },
        rigColor: '#00ffcc',
        menu: null,
        statusCategories: [
            { name: 'Passenger', icon: '🚢', parts: ['passengerDeck', 'bridge'] },
            { name: 'Vehicle', icon: '🚗', parts: ['bowRamp', 'funnel'] },
        ],
    },
    spawn: {
        names: [
            'Island Hopper', 'Harbour Spirit', 'Bay Crosser', 'Channel Runner', 'Island Breeze',
            'Coastal Star', 'Ferry Queen', 'Sea Bridge', 'Island Express', 'Harbour Light',
            'Bay Star', 'Passage Queen',
        ],
        traffic: {
            turnaroundMinutes: 30,
            namePrefixes: ['Island', 'Harbour', 'Bay', 'Channel', 'Coastal'],
            numberedNames: false,
            ports: ['Victoria', 'Vancouver Island', 'Nanaimo', 'Horseshoe Bay', 'Swartz Bay'],
            cargos: ['Passengers', 'Vehicles', 'Day Tourists'],
            reputationValue: 8,
        },
    },
    audio: {
        bpm: 115,
        room: 'cargo-hold',
        bus: { roomMix: 0.25 },
        instruments: [
            { waveform: 'triangle', envelope: { attack: 0.05, decay: 0.3, sustain: 0.6, release: 1.5 }, volumeDb: -12 }, // pad
            { waveform: 'sawtooth', envelope: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.8 }, volumeDb: -10 }, // bass
        ],
        song: null,
        // Island Hopper Ferry - "Harbour Light" - Reggae / Calypso
        lyrics: [
            { time: '0:0', text: 'Island to island we ride…' },
            { time: '0:2', text: 'lights on the tide…' },
            { time: '1:0', text: 'HarborGlow!' },
            { time: '2:0', text: 'Every crossing glows bright!' },
            { time: '3:0', text: 'Home on the water tonight!' },
        ],
        band: { name: 'Island Crossings', genre: 'Reggae / Calypso Fusion' },
    },
    show: {
        cues: () => import('../content/ferry').then((m) => m.show),
        emitters: [],
        cutaway: () => import('../content/ferry').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'bowRamp', label: 'Bow Ramp Lights', description: 'Vehicle ramp approach lighting' },
        { partName: 'passengerDeck', label: 'Passenger Deck Strip', description: 'Cabin window accent lighting' },
        { partName: 'bridge', label: 'Bridge Nav Lights', description: 'Navigation and signal lights' },
        { partName: 'funnel', label: 'Funnel Array', description: 'Stack top illumination' },
    ],
    upgradeTarget: 4,
    camera: {
        spectator: { label: 'Harbour Light', color: '#00cc88' },
    },
    model: {
        glb: 'ferry.glb',
        length: 11, // Island ferry ~55m
        beam: 4.2,
        bob: 0.07,
        impostorSize: [5.5, 1.8, 1.6],
        silhouette: { day: '#3a4a40', night: '#0a1a15', length: 22, width: 5, height: 6 },
        waterLightColor: '#9dd9ff',
    },
    ops: {
        tugTons: 65,
        rescueReward: 1000,
    },
})
