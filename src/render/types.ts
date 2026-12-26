import type { Point } from '../simulation/model.ts'
export type State = 'menu' | 'ready' | 'playing' | 'paused' | 'won' | 'lost'
export interface Particle extends Point {
  dx: number
  dy: number
  life: number
  size: number
  color: string
}
