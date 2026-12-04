// Shared types: the content model produced by the parser (dsl.ts) and consumed by the views.

export type Side = 'left' | 'right';
export interface HandSpec { side: Side; pos: number | null }

export interface HandOpts { hand?: HandSpec; fingers?: number[] }

/** [midi note or null for a rest, length in beats] */
export type NoteLen = [number | null, number];

export type Step =
  | ({ type: 'info'; text: string; show?: number[] } & HandOpts)
  | ({ type: 'play'; text: string; title?: string; notes: number[] } & HandOpts)
  | ({ type: 'chord'; text: string; title?: string; notes: number[] } & HandOpts)
  | { type: 'finger'; text: string; side: Side; pos: number; count: number }   // a finger number is shown -> press the key under it
  | { type: 'octave'; text: string; pool: number[]; count: number; dir: 'up' | 'down' | 'both' } // a note is shown -> play the same note one octave higher / lower
  | ({ type: 'beat'; text: string; title?: string; notes: number[]; bpm: number } & HandOpts) // press each note exactly on the metronome beat
  | { type: 'near'; text: string; pool: number[]; count: number; dir: 'up' | 'down' | 'both'; steps: number } // a note is shown -> play the white key 1 or 2 steps above / below it
  | ({ type: 'walk'; text: string; title?: string; notes: number[]; caps: string[] } & HandOpts) // a tour of notes on the staff, one by one, with the key lighting up
  | { type: 'slide'; text: string; title?: string; side: Side; stops: number[]; caps: string[] } // animated hand moving between positions
  | { type: 'quiz'; text: string; pool: number[]; count: number }   // note name shown -> press the key
  | { type: 'read'; text: string; pool: number[]; count: number }   // note drawn on the staff -> press the key
  | { type: 'ear'; text: string; pool: number[]; len: number; count: number }; // listen to a short tune -> play it back

export interface Unit { id: string; title: string; blurb: string }

export type ItemKind = 'lesson' | 'exercise' | 'quiz' | 'concert';

/** optional = a bonus: extra practice that can be skipped (never blocks anything) */
interface ItemBase { id: string; title: string; unit: Unit | null; optional?: boolean }
export interface Guided extends ItemBase { kind: 'lesson' | 'exercise' | 'quiz'; steps: Step[]; /** set on the generated warm-up: ids of the items it repeats */ reviewOf?: string[] }
export interface Concert extends ItemBase { kind: 'concert'; bpm: number; notes: NoteLen[]; hand?: HandSpec; fingers?: number[] }
export type Item = Guided | Concert;

/** A skill = a unit and everything below it: lesson -> exercises -> quiz -> concerts. */
export interface Skill extends Unit { items: Item[] }

export interface Parsed { skills: Skill[]; errors: string[] }
