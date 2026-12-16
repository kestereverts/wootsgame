export type Tile = [number, number, number, number]
export const size = 1024
export const tiles = {
  cross: [8, 8, 1008, 144],
  arm: [8, 168, 1008, 64],
  tip: [8, 248, 1008, 64],
  mast: [8, 328, 1008, 108],
  cabinet: [8, 452, 292, 436],
  lens: [316, 452, 256, 256],
  train: [588, 452, 316, 280],
  panel: [316, 748, 296, 260],
  steel: [628, 748, 384, 260],
  marker: [920, 452, 96, 96],
  collar: [8, 904, 292, 104],
} satisfies Record<string, Tile>
