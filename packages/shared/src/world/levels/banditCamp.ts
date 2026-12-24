import { alongLine, arc, portalGate } from '../builders';
import type { LevelDefinition, Point } from '../types';

export const CAMP_PORTAL: Point = [0, 30];

/** Лагерь в горном котле: вход с юга, главарь у дальней стены. */
export const BANDIT_CAMP: LevelDefinition = {
  bounds: { min: [-50, -50], max: [50, 50] },
  terrain: {
    seed: 31,
    roughness: 1.4,
    rim: 62,
    waterLevel: -20,
    roads: [
      {
        points: [
          [0, 44],
          [1, 26],
          [-1, 8],
          [0, -18],
        ],
        width: 7,
      },
    ],
    clearings: [
      { center: [0, 0], radius: [15, 12], surface: 'dirt' },
      { center: [0, -22], radius: [10, 8], surface: 'sand' },
    ],
    mountains: [],
  },
  objects: [
    ...portalGate(CAMP_PORTAL, [0, 14]),
    { model: 'gateWood', at: [0, 14], scale: 0.8 },
    { model: 'yurt', at: [-19, 3], yaw: 1.4 },
    { model: 'yurt', at: [20, -3], yaw: -1.6 },
    { model: 'yurt', at: [-17, -17], yaw: 0.9, scale: 0.9 },
    { model: 'yurt', at: [0, -36], scale: 1.3 },
    { model: 'crates', at: [9, 8], yaw: 0.5 },
    { model: 'barrels', at: [-10, 9], yaw: 1.4 },
    { model: 'cart', at: [15, 13], yaw: 2.2 },
    { model: 'haystack', at: [18, -17] },
    { model: 'totem', at: [-9, -30] },
    { model: 'totem', at: [9, -30] },
    ...alongLine('fence', 5, arc([0, 0], 30, 38, 6, 0.5)),
  ],
  scatter: [
    {
      models: ['cedar', 'cedar', 'oak'],
      count: 120,
      from: [-60, -60],
      to: [60, 60],
      except: { center: [0, 0], radius: 33 },
      clearance: 3,
      scale: [0.7, 1.15],
    },
    {
      models: ['boulder', 'crag'],
      count: 40,
      from: [-55, -55],
      to: [55, 55],
      except: { center: [0, 0], radius: 33 },
      clearance: 4,
      scale: [0.6, 1.3],
    },
    {
      models: ['bush'],
      count: 70,
      from: [-48, -48],
      to: [48, 48],
      except: { center: [0, 0], radius: 14 },
      clearance: 2,
      scale: [0.6, 1.1],
    },
  ],
};
