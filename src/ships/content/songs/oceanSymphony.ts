import type { Song } from '../../types'

// "Ocean Symphony" — the cruise liner's song, and the harbor theme every ship
// without its own song still plays (#295).
export const oceanSymphony: Song = {
    title: 'Ocean Symphony',
    chords: [
        { beat: 0, notes: ['C4', 'E4', 'G4', 'B4'] },
        { beat: 4, notes: ['F4', 'A4', 'C5', 'E5'] },
        { beat: 8, notes: ['G4', 'B4', 'D5', 'F5'] },
        { beat: 12, notes: ['C4', 'E4', 'G4', 'C5'] },
    ],
    chordLoopBeats: 16,
    bass: ['C2', 'C2', 'F2', 'G2'],
    bassStepBeats: 1,
}
