import type { GameState } from '../game/types';
import { getWorldSize, WORLD_SECTOR_SIZE } from '../game/worldDimensions';

/** Three.js uses Y for height; simulation coordinates remain unchanged. */
export function projectWorldPoint(point: { x: number; y: number }) {
  return { x: point.x, y: 0, z: point.y };
}

export function unprojectWorldPoint(point: { x: number; z: number }) {
  return { x: point.x, y: point.z };
}

/** The prototype receives only revealed terrain, never hidden biome metadata. */
export function projectTerrain(state: GameState) {
  return {
    size: getWorldSize(state),
    home: projectWorldPoint(state.home),
    sectors: state.sectors.map((sector) => ({
      id: sector.id,
      center: projectWorldPoint({
        x: (sector.x + 0.5) * WORLD_SECTOR_SIZE,
        y: (sector.y + 0.5) * WORLD_SECTOR_SIZE,
      }),
      size: WORLD_SECTOR_SIZE,
      biome: state.tier >= 4 || sector.explored ? sector.biome : null,
    })),
  };
}
