import { defineShip } from '../defineShip'

export const research = defineShip({
    type: 'research',
    display: {
        name: 'Research Vessel',
        colors: {
            primary: '#2ecc71',
            secondary: '#58d68d',
            glow: '#2ecc7180',
            gradient: 'linear-gradient(135deg, #2ecc71, #58d68d)',
        },
        rigColor: '#88ffff',
        menu: {
            shortLabel: 'Research',
            description: 'Scientific ambient soundscape',
            musicStyle: '"Deep Discoverer"',
            icon: '🔬',
        },
        statusCategories: [
            { name: 'Lab', icon: '🔬', parts: ['lab_lights'] },
            { name: 'Gear', icon: '📡', parts: ['sonar', 'crane'] },
        ],
    },
    spawn: {
        names: [
            'Deep Discoverer', 'Ocean Explorer', 'Research Pioneer', 'Sea Scholar', 'Marine Maven',
            'Abyss Seeker', 'Science Sentinel', 'Knowledge Navigator', 'Discovery Dawn',
            'Research Quest', 'Ocean Oracle', 'Science Sovereign',
        ],
        traffic: {
            turnaroundMinutes: 60,
            namePrefixes: ['Research', 'Survey', 'Ocean', 'Marine', 'Polar'],
            numberedNames: false,
            ports: ['Scripps', 'Woods Hole', 'Monterey', 'Hawaii', 'Antarctica'],
            cargos: ['Scientific Equipment', 'Research Team', 'Samples'],
            reputationValue: 20,
        },
    },
    audio: {
        bpm: 110,
        room: 'ship-hall',
        bus: { roomMix: 0.5, delayBeats: 1, delayFeedback: 0.2 },
        instruments: [
            { waveform: 'sine', envelope: { attack: 0.001, decay: 0.5, sustain: 0, release: 1 }, volumeDb: -12 },  // sonar
            { waveform: 'triangle', envelope: { attack: 1, decay: 1, sustain: 0.7, release: 5 }, volumeDb: -18 },  // pad
            { waveform: 'sine', envelope: { attack: 0.5, decay: 0.5, sustain: 0.8, release: 3 }, volumeDb: -14 },  // bass
        ],
        song: null,
        // Research Vessel
        lyrics: [],
        band: { name: 'Sonar Collective', genre: 'Ambient / Scientific' },
    },
    show: {
        cues: () => import('../content/research').then((m) => m.show),
        emitters: [],
        cutaway: () => import('../content/research').then((m) => m.cutaway),
    },
    upgrades: [
        { partName: 'aFrame', label: 'A-Frame Crane', description: 'Deployment crane lighting' },
        { partName: 'sonarDome', label: 'Sonar Array', description: 'Multibeam sonar illumination' },
        { partName: 'radarDish', label: 'Radar Mast', description: 'Scientific radar lighting' },
        { partName: 'crane', label: 'Deck Crane', description: 'Work crane floodlights' },
        { partName: 'laboratory', label: 'Lab Module', description: 'Research lab accent lights' },
        { partName: 'heliDeck', label: 'Helicopter Deck', description: 'Flight deck lighting system' },
        { partName: 'moonPool', label: 'Moon Pool', description: 'Submersible launch bay lights' },
    ],
    upgradeTarget: 7,
    camera: {
        spectator: { label: 'Deep Discoverer', color: '#4169e1' },
    },
    model: {
        glb: 'research.glb',
        length: 15, // Research vessel ~75m
        beam: 4.8,
        bob: 0.05,
        impostorSize: [5, 2, 1.5],
        silhouette: { day: '#3a4a3a', night: '#0a1a0a', length: 18, width: 4, height: 5 },
        waterLightColor: '#87bbff',
    },
    ops: {
        tugTons: 80,
        rescueReward: 700,
    },
})
