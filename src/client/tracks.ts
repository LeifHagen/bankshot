import canopy from '../../assets/audio/canopy-run.wav'
import ember from '../../assets/audio/ember-rift.wav'
import garden from '../../assets/audio/garden-patrol.wav'
import parade from '../../assets/audio/wooden-parade.wav'
import type { chapters } from '../campaign/chapters.ts'
export const tracks = {
  'wooden-parade': parade,
  'garden-patrol': garden,
  'canopy-run': canopy,
  'ember-rift': ember,
} satisfies Record<(typeof chapters)[number]['track'], string>
