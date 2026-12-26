export type Tile = [x: number, y: number, width: number, height: number];
export type Spawn = [unit: number, x: number, y: number];
export type Level = [name: string, walls: Tile[], enemies: Spawn[]];
export interface Mission {
  name: string;
  brief: string;
  chapter: number;
  cols: number;
  rows: number;
  walls: Tile[];
  pits: Tile[];
  terrain: Tile[];
  enemies: Spawn[];
  spawns: Spawn[];
}
