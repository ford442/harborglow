import { defineShip } from '../defineShip'

export const icebreaker = defineShip({
    type: 'icebreaker',
    aliases: ['icebreaker-yamal'],
    display: {
        name: 'Nuclear Icebreaker Yamal',
        colors: {
            primary: '#c41e3a',
            secondary: '#e65c00',
            glow: '#7ec8e380',
            gradient: 'linear-gradient(135deg, #c41e3a, #7ec8e3)',
        },
        rigColor: '#7ec8e3',
        menu: {
            shortLabel: 'Icebreaker',
            description: 'Industrial arctic convoy with ice-cyan rigs',
            musicStyle: '"Polar Steel"',
            icon: '🧊',
        },
        statusCategories: [
            { name: 'Ice', icon: '🧊', parts: ['spoonBow', 'towingNotch', 'heliDeck'] },
            { name: 'Convoy', icon: '⚓', parts: ['funnelMain', 'bridge', 'mastArray', 'secondaryCrane', 'secondaryStack'] },
        ],
    },
    spawn: {
        names: [
            'Yamal', 'Arktika', 'Sibir', '50 Let Pobedy', 'Taymyr', 'Vaygach', 'Ural',
            'Polar Vanguard', 'Northern Star', 'Rosatomflot Pride',
        ],
        traffic: {
            turnaroundMinutes: 180,
            namePrefixes: ['Arctic', 'Polar', 'Northern', 'Frost', 'Vaygach'],
            numberedNames: false,
            ports: ['Murmansk', 'Sabetta', 'Dudinka', 'Pevek', 'Dikson'],
            cargos: ['Ice Escort', 'Convoy Lead', 'Channel Breaking', 'NSR Escort'],
            reputationValue: 24,
        },
    },
    audio: {
        bpm: 108,
        room: 'tanker-hold',
        bus: { roomMix: 0.45 },
        instruments: [
            { waveform: 'sawtooth', envelope: { attack: 0.08, decay: 0.4, sustain: 0.5, release: 1.2 }, volumeDb: -10 }, // ice lead
            { waveform: 'square', envelope: { attack: 0.05, decay: 0.3, sustain: 0.7, release: 0.8 }, volumeDb: -12 },   // reactor bass
            { waveform: 'sine', envelope: { attack: 0.001, decay: 1.2, sustain: 0, release: 2.5 }, volumeDb: -16 },      // ice ping
        ],
        song: null,
        // Nuclear Icebreaker Yamal - "Polar Steel" - Industrial Arctic
        lyrics: [
            { time: '0:0', text: 'Steel through the ice…' },
            { time: '0:2', text: 'reactors hum…' },
            { time: '1:0', text: 'Polar Steel!' },
            { time: '2:0', text: 'Convoy lights on the pack!' },
            { time: '3:0', text: 'HarborGlow — hold the channel!' },
        ],
        band: { name: 'Polar Steel', genre: 'Industrial Arctic / Polar Convoy' },
    },
    show: {
        title: 'Icebreaker Aurora',
        cues: () => import('../content/icebreaker').then((m) => m.show),
        emitters: [
            { kind: 'glitter', attachmentPoint: 'funnelMain', beat: 16, lengthBeats: 14, density: 0.35, color: '#e8f4ff' },
            { kind: 'glitter', attachmentPoint: 'mastArray', beat: 16, lengthBeats: 14, density: 0.35, color: '#ffffff' },
            { kind: 'glitter', attachmentPoint: 'heliDeck', beat: 20, lengthBeats: 10, density: 0.3, color: '#a8d8ea' },
        ],
        cutaway: () => import('../content/icebreaker').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'funnelMain', label: 'Main Funnel Array', description: 'Nuclear stack polar flood' },
        { partName: 'heliDeck', label: 'Helideck Lights', description: 'Flight-deck ice approach ring' },
        { partName: 'towingNotch', label: 'Towing Notch', description: 'Stern notch convoy lights' },
        { partName: 'bridge', label: 'Ice Bridge', description: 'Wheelhouse arctic nav array' },
        { partName: 'secondaryCrane', label: 'Escort Crane', description: 'Support-hull crane flood' },
        { partName: 'secondaryStack', label: 'Escort Stack', description: 'Orange escort funnel glow' },
        { partName: 'mastArray', label: 'Mast Array', description: 'Radar mast ice-cyan beacons' },
        { partName: 'spoonBow', label: 'Spoon Bow Wash', description: 'Shark-mouth bow hull wash' },
    ],
    upgradeTarget: 8,
    camera: {
        spectator: { label: 'Polar Steel', color: '#c41e3a' },
    },
    model: {
        glb: null,
        length: 30, // Nuclear icebreaker ~150m
        beam: 8.8,
        bob: 0.04,
        impostorSize: [12, 2.4, 3.2],
        silhouette: { day: '#5a3038', night: '#1a080c', length: 44, width: 8, height: 7 },
        waterLightColor: null,
    },
    ops: {
        tugTons: 155,
        rescueReward: 1000,
    },
})
