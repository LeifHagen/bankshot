import type { Motion } from '../multiplayer/session.ts'
import type { State } from '../render/types.ts'
import type { Arena, Emit, Input } from '../simulation/model.ts'

export type Game = Arena & {
  discovery?: boolean
  lossShown?: boolean
  wingmanLost?: boolean
  motion?: Motion | null
}
export interface Runtime {
  readonly game: Game
  readonly state: State
  readonly held: boolean
  readonly muted: boolean
  readonly audio: AudioContext | undefined
  readonly input: Input
  readonly keys: Set<string>
  readonly chapterMenu: HTMLSelectElement
  readonly stageMenu: HTMLSelectElement
  load(index: number): void
  change(next: State): void
  releaseFire(): void
  pause(): void
  emit: Emit
  mute(): void
  unlock(): void
  tone(
    start: number,
    end: number,
    duration: number,
    volume: number,
    wave?: OscillatorType,
    delay?: number,
    level?: number,
  ): void
}
