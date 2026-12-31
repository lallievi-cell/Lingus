import { describe, expect, it } from 'vitest';
import { createInitialState } from '../game/state';
import { projectTerrain, projectWorldPoint, unprojectWorldPoint } from './renderer3dProjection';

describe('3D terrain projection', () => {
  it('round trips simulation coordinates without changing distance or height', () => {
    const point = { x: 123.5, y: 456.25 };
    expect(projectWorldPoint(point)).toEqual({ x: 123.5, y: 0, z: 456.25 });
    expect(unprojectWorldPoint(projectWorldPoint(point))).toEqual(point);
  });

  it('preserves both world sizes and does not mutate the source state', () => {
    for (const size of [500, 1000] as const) {
      const state = createInitialState(42, 'classic', 'random', size);
      const before = JSON.stringify(state);
      const terrain = projectTerrain(state);
      expect(terrain.size).toBe(size);
      expect(terrain.home).toEqual(projectWorldPoint(state.home));
      expect(terrain.sectors).toHaveLength((size / 100) ** 2);
      expect(JSON.stringify(state)).toBe(before);
    }
  });

  it('conceals unexplored biomes until the existing visibility rules reveal them', () => {
    const state = createInitialState();
    state.tier = 0;
    state.sectors.forEach((sector) => (sector.explored = false));
    expect(projectTerrain(state).sectors.every((sector) => sector.biome === null)).toBe(true);
    state.sectors[0].explored = true;
    expect(projectTerrain(state).sectors[0].biome).toBe(state.sectors[0].biome);
    state.tier = 4;
    expect(projectTerrain(state).sectors.every((sector) => sector.biome !== null)).toBe(true);
  });
});
