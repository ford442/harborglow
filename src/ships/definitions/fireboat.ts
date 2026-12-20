import { defineShip } from '../defineShip'

export const fireboat = defineShip({
    type: 'fireboat',
    display: {
        name: 'Harbor Fireboat',
        colors: {
            primary: '#ff3333',
            secondary: '#ff6666',
            glow: '#ff333380',
            gradient: 'linear-gradient(135deg, #ff3333, #3366ff)',
        },
        rigColor: '#ff4444',
        menu: {
            shortLabel: 'Fireboat',
            description: 'Emergency siren techno with water-cannon lights',
            musicStyle: '"Rescue Pulse"',
            icon: '🚒',
        },
        statusCategories: [
            { name: 'Monitors', icon: '💧', parts: ['waterCannonPort', 'waterCannonStbd'] },
            { name: 'Emergency', icon: '🚒', parts: ['bridge', 'sirenMast', 'hullWash', 'foamDeck'] },
        ],
    },
    spawn: {
        names: [
            'Rescue Pulse', 'Harbor Guardian', 'Flame Breaker', 'Aqua Shield', 'Red Alert',
            'Foam Commander', 'Bay Responder', 'Crisis Runner', 'Fire Watch', 'Spray Force',
            'Emergency One', 'Port Defender',
        ],
        traffic: {
            turnaroundMinutes: 20,
            namePrefixes: ['Rescue', 'Guardian', 'Shield', 'Alert', 'Spray'],
            numberedNames: false,
            ports: ['Harbor Station', 'Fire Dock', 'Emergency Pier', 'Rescue Berth', 'Port Authority'],
            cargos: ['Emergency Crew', 'Fire Suppression Gear', 'Rescue Equipment', 'Foam Supply'],
            reputationValue: 22,
        },
    },
    audio: {
        bpm: 152,
        room: 'crane-cab',
        bus: { roomMix: 0.2 },
        instruments: [
            { waveform: 'sawtooth', envelope: { attack: 0.001, decay: 0.1, sustain: 0.8, release: 0.15 }, volumeDb: -8 }, // siren
            { waveform: 'square', envelope: { attack: 0.001, decay: 0.15, sustain: 0.3, release: 0.2 }, volumeDb: -10 },  // pulse bass
            { waveform: 'pulse', envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.1 }, volumeDb: -14 },     // strobe
        ],
        song: null,
        // Harbor Fireboat - "Rescue Pulse" - Emergency Siren Techno
        lyrics: [
            { time: '0:0', text: 'All units respond — fire on the water!' },
            { time: '0:2', text: 'Monitors up, lights blazing…' },
            { time: '1:0', text: 'HarborGlow!' },
            { time: '2:0', text: 'Foam and fury, we hold the line!' },
            { time: '3:0', text: 'Rescue Pulse — never fade!' },
        ],
        band: { name: 'Emergency Pulse', genre: 'Industrial / Siren Techno' },
    },
    show: {
        title: 'Fireboat Water-Cannon Show',
        cues: () => import('../content/fireboat').then((m) => m.show),
        emitters: [
            { kind: 'mist', attachmentPoint: 'waterCannonPort', beat: 0, lengthBeats: 30, density: 0.4, color: '#cfefff' },
            { kind: 'mist', attachmentPoint: 'waterCannonStbd', beat: 0, lengthBeats: 30, density: 0.4, color: '#cfefff' },
            { kind: 'mist', attachmentPoint: 'foamDeck', beat: 16, lengthBeats: 8, density: 0.2, color: '#ffffff' },
        ],
        cutaway: () => import('../content/fireboat').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'waterCannonPort', label: 'Port Monitor', description: 'Port water cannon LED ring' },
        { partName: 'waterCannonStbd', label: 'Starboard Monitor', description: 'Stbd water cannon LED ring' },
        { partName: 'bridge', label: 'Bridge Nav Lights', description: 'Wheelhouse emergency nav array' },
        { partName: 'sirenMast', label: 'Siren Mast', description: 'Rotating red/blue beacon rig' },
        { partName: 'hullWash', label: 'Hull Wash', description: 'Red hull underwater wash lights' },
        { partName: 'foamDeck', label: 'Foam Deck', description: 'Deck flood + foam system illumination' },
    ],
    upgradeTarget: 6,
    camera: {
        spectator: { label: 'Harbor Guardian', color: '#ff4422' },
    },
    model: {
        glb: 'fireboat.glb',
        length: 7, // Harbor fireboat ~35m
        beam: 3.2,
        bob: 0.08,
        impostorSize: [3.5, 1.8, 1.4],
        silhouette: { day: '#4a3030', night: '#1a0808', length: 12, width: 4, height: 4 },
        waterLightColor: null,
    },
    ops: {
        tugTons: 30,
        rescueReward: 1000,
    },
})
