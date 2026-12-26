export const tileSize = 50
export const tileCenter = tileSize / 2
export const simulationHz = 120
export const simulationStep = 1 / simulationHz
export const coopBossMultiplier = 1.5
export const trackLifetime = 12
export const cardinalSteps = [
  [tileSize, 0],
  [-tileSize, 0],
  [0, tileSize],
  [0, -tileSize],
] as const
export function snapToTile(position: number) {
  return Math.floor(position / tileSize) * tileSize + tileCenter
}
