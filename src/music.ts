// Music theory helpers and keyboard range.
export const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = (m: number) => NAMES[m % 12];
/** letter + octave number (C3, C4, E4): tells apart the same note in different octaves */
export const noteLabel = (m: number) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
const BLACK_PCS = [1, 3, 6, 8, 10];
export const isBlack = (m: number) => BLACK_PCS.includes(m % 12);
export const isSharp = isBlack;

// Real-piano-like keyboard: 61 keys (C2..C7) on wide screens, 27 white keys (A2..F6, 45 keys) on phones. Lessons live around middle C (C4 = 60).
const WIDE = innerWidth >= 1000;
export const LOW = WIDE ? 36 : 45;
export const HIGH = WIDE ? 96 : 89;

// staff step of each pitch class (C..B) on the white-key ladder
const STEP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
export const diatonic = (m: number) => 7 * (Math.floor(m / 12) - 1) + STEP[m % 12];

export const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
