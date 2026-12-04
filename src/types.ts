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
  | { type: 'quiz'; text: string; pool: number[]; count: number }   // note name shown -> press the key
  | { type: 'read'; text: string; pool: number[]; count: number }   // note drawn on the staff -> press the key
  | { type: 'ear'; text: string; pool: number[]; len: number; count: number }; // listen to a short tune -> play it back

export interface Unit { id: string; title: string; blurb: string }

export type ItemKind = 'lesson' | 'exercise' | 'quiz' | 'concert';

interface ItemBase { id: string; title: string; unit: Unit | null }
export interface Guided extends ItemBase { kind: 'lesson' | 'exercise' | 'quiz'; steps: Step[] }
export interface Concert extends ItemBase { kind: 'concert'; bpm: number; notes: NoteLen[]; hand?: HandSpec; fingers?: number[] }
export type Item = Guided | Concert;

/** A skill = a unit and everything below it: lesson -> exercises -> quiz -> concerts. */
export interface Skill extends Unit { items: Item[] }

export interface Parsed { skills: Skill[]; errors: string[] }
