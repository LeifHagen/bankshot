export const Chapter = {
  ToyBox: 0,
  Yard: 1,
  WildRuins: 2,
  EmberRift: 3,
} as const
export const chapterLength = 15
export const chapters = [
  {
    track: 'wooden-parade',
    name: 'Toy Box',
    cols: 20,
    rows: 11,
    tip: 'Mine the crates to open a path',
  },
  {
    track: 'garden-patrol',
    name: 'The Yard',
    cols: 24,
    rows: 13,
    tip: 'Tall grass slows all tanks',
  },
  {
    track: 'canopy-run',
    name: 'Wild Ruins',
    cols: 28,
    rows: 15,
    tip: 'Golden chevrons boost all tanks',
  },
  {
    track: 'ember-rift',
    name: 'Ember Rift',
    cols: 32,
    rows: 17,
    tip: 'Cross vents while dark. Red means danger. Shoot over lava.',
  },
] as const
