import { getCalendar } from '../game/calendar';
import { terrainBiomeAt } from '../game/biomes';
import { coastEdges, createCoastGeometry, isSeaPoint } from '../game/coastGeometry';
import { createRiverArtGeometry } from '../game/riverGeometry';
import type { EntityKind, GameState, Sector, Unit } from '../game/types';
import { isWorldPointRevealed } from '../game/worldDimensions';

export type WorldAudioKind = 'wood' | 'stone' | 'fishing' | 'meal' | 'delivery' | 'step' | 'animal';
export type WorldAudioCue = { kind: WorldAudioKind; volume: number; pan?: number };
export type AudioListener = { x: number; y: number; radius?: number };
type Point = Pick<AudioListener, 'x' | 'y'>;
type WaterSound = { kind: 'river' | 'shore'; level: number; pan: number };
export type SoundscapeFrame = {
  night: boolean;
  season: number;
  weather: 'clear' | 'storm' | 'blizzard' | 'drought';
  fire: number;
  firePan?: number;
  terrain?: Sector['biome'];
  water?: WaterSound;
  tense: boolean;
};

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const revealed = (state: GameState, point: Point) => isWorldPointRevealed(state, point.x, point.y);
const panFrom = (point: Point, anchor: Point, radius: number) =>
  Math.max(-0.8, Math.min(0.8, (2 * (point.x - anchor.x)) / radius));
const hearingRadius = (listener: AudioListener) =>
  listener.radius && Number.isFinite(listener.radius) && listener.radius > 0 ? listener.radius : 60;

function heard(state: GameState, point: Point, anchor: Point, radius: number) {
  const level = 1 - distance(point, anchor) / radius;
  return level > 0 && revealed(state, point) ? level : 0;
}

function closestPoint(a: Point, b: Point, anchor: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length
    ? Math.max(0, Math.min(1, ((anchor.x - a.x) * dx + (anchor.y - a.y) * dy) / length))
    : 0;
  return { x: a.x + dx * t, y: a.y + dy * t };
}

function nearestWater(state: GameState, anchor: Point): WaterSound | undefined {
  let water: WaterSound | undefined;
  const coast = createCoastGeometry(state);
  const sample = (point: Point, kind: WaterSound['kind'], radius: number) => {
    const level = heard(state, point, anchor, radius);
    if (level <= Math.max(0.03, water?.level ?? 0)) return;
    if (kind === 'river' && coast && isSeaPoint(state, point)) return;
    water = { kind, level, pan: panFrom(point, anchor, radius) };
  };
  if (coast) {
    for (const edge of coastEdges(coast)) sample(closestPoint(edge.a, edge.b, anchor), 'shore', 80);
  }
  const river = createRiverArtGeometry(state);
  for (let i = 1; i < river.points.length; i++)
    sample(closestPoint(river.points[i - 1], river.points[i], anchor), 'river', 48);
  return water;
}

export function nearbyFire(state: GameState, listener: Point = state.home) {
  let level = 0;
  let balance = 0;
  for (const building of state.buildings) {
    if (
      building.kind !== 'campfire' ||
      !building.active ||
      building.hp <= 0 ||
      building.completed === false
    )
      continue;
    const volume = heard(state, building, listener, 30);
    level += volume;
    balance += volume * panFrom(building, listener, 30);
  }
  return { fire: Math.min(1, level), firePan: level ? balance / level : 0 };
}

/** Ambience uses the same shore, river and fog geometry as the map. */
export function soundscapeFrame(
  state: GameState,
  listener: AudioListener = state.home,
): SoundscapeFrame {
  const calendar = getCalendar(state);
  return {
    night: calendar.isNight,
    season: calendar.season,
    weather: state.disasters.blizzard
      ? 'blizzard'
      : state.disasters.storm
        ? 'storm'
        : state.disasters.drought
          ? 'drought'
          : 'clear',
    ...nearbyFire(state, listener),
    terrain: revealed(state, listener) ? terrainBiomeAt(state, listener) : undefined,
    water: nearestWater(state, listener),
    tense: state.units.some(
      (unit) =>
        unit.hp > 0 &&
        (!unit.factionId || unit.factionId === 'player') &&
        (unit.hp <= 30 || unit.hunger >= 95 || unit.temp <= 20) &&
        heard(state, unit, listener, hearingRadius(listener)) > 0.3,
    ),
  };
}

type ActorSample = Point & {
  markers: Unit['lastEventAt'];
  targetKind?: EntityKind;
};
type Observation = {
  time: number;
  session: string | number;
  units: Map<string, ActorSample>;
  animals: Map<string, Point & { hp: number }>;
};
const intervals: Record<WorldAudioKind, number> = {
  wood: 0.4,
  stone: 0.4,
  fishing: 0.7,
  delivery: 0.8,
  meal: 2,
  step: 1.1,
  animal: 5,
};
const priorities: WorldAudioKind[] = [
  'delivery',
  'stone',
  'wood',
  'fishing',
  'meal',
  'animal',
  'step',
];

/** Actual completed work and observed movement, never an invented per-unit timer. */
export class GameWorldAudioEvents {
  private previous?: Observation;
  private playedAt = new Map<WorldAudioKind, number>();

  observe(
    state: GameState,
    audible: boolean,
    session: string | number = 0,
    listener: AudioListener = state.home,
  ): WorldAudioCue[] {
    if (!audible || !state.started || state.paused) {
      this.previous = undefined;
      this.playedAt.clear();
      return [];
    }
    const radius = hearingRadius(listener);
    const units = state.units.filter(
      (unit) => unit.hp > 0 && heard(state, unit, listener, radius) > 0.05,
    );
    const targets = new Set(units.map((unit) => unit.targetId));
    const targetKinds = new Map<string, EntityKind>();
    const current: Observation = {
      time: state.time,
      session,
      units: new Map(),
      animals: new Map(),
    };
    for (const entity of state.entities) {
      if (targets.has(entity.id)) targetKinds.set(entity.id, entity.kind);
      if (
        (entity.kind === 'deer' ||
          entity.kind === 'wolf' ||
          entity.kind === 'alpha' ||
          entity.kind === 'mammoth') &&
        entity.hp > 0 &&
        heard(state, entity, listener, radius) > 0.05
      )
        current.animals.set(entity.id, { x: entity.x, y: entity.y, hp: entity.hp });
    }
    for (const unit of units)
      current.units.set(unit.id, {
        x: unit.x,
        y: unit.y,
        targetKind: unit.targetId ? targetKinds.get(unit.targetId) : undefined,
        markers: Object.fromEntries(
          Object.entries(unit.lastEventAt ?? {}).filter(
            ([key]) => key === 'DELIVERY' || key === 'MEAL' || key.startsWith('WORK:'),
          ),
        ),
      });
    const previous = this.previous;
    this.previous = current;
    if (
      !previous ||
      session !== previous.session ||
      state.time < previous.time ||
      state.time - previous.time > 8
    ) {
      this.playedAt.clear();
      return [];
    }
    const pending = new Map<WorldAudioKind, WorldAudioCue>();
    const add = (kind: WorldAudioKind, volume: number, point: Point) => {
      if (volume > Math.max(0.05, pending.get(kind)?.volume ?? 0))
        pending.set(kind, { kind, volume, pan: panFrom(point, listener, radius) });
    };
    for (const unit of units) {
      const before = previous.units.get(unit.id),
        after = current.units.get(unit.id);
      if (!before || !after) continue;
      if (
        state.urbanized &&
        (!unit.factionId || unit.factionId === 'player') &&
        !unit.isKing &&
        !['delegating', 'frontline', 'frontline-returning'].includes(unit.action)
      )
        continue;
      const volume = 1 - distance(unit, listener) / radius;
      for (const [key, at] of Object.entries(after.markers ?? {})) {
        if (
          before.markers?.[key] === at ||
          at < previous.time ||
          at > state.time ||
          state.time - at > 1.25
        )
          continue;
        if (key === 'DELIVERY') add('delivery', volume, unit);
        else if (key === 'MEAL') add('meal', volume * 0.65, unit);
        else if (key === 'WORK:V_06') add('stone', volume, unit);
        else if (key === 'WORK:V_08') add('wood', volume * 0.75, unit);
        else if (key === 'WORK:V_03' || key === 'WORK:V_04') {
          const targetKind = after.targetKind ?? before.targetKind;
          if (targetKind === 'tree') add('wood', volume, unit);
          else if (targetKind === 'stone' || targetKind === 'ore') add('stone', volume, unit);
          else if (targetKind === 'fishery' && unit.carry?.resource === 'fish')
            add('fishing', volume, unit);
        }
      }
      if (!unit.boatId && unit.age >= 1 && distance(before, after) >= 0.12)
        add('step', volume * 0.4, unit);
    }
    for (const animal of state.entities) {
      const before = previous.animals.get(animal.id);
      if (!before) continue;
      const moved = distance(before, animal);
      if (
        animal.hp < before.hp ||
        (['wolf', 'alpha'].includes(animal.kind) &&
          moved > 0.3 &&
          units.some((unit) => distance(unit, animal) < 12))
      )
        add('animal', heard(state, animal, listener, radius) * 0.65, animal);
    }
    return priorities
      .filter(
        (kind) =>
          pending.has(kind) &&
          state.time - (this.playedAt.get(kind) ?? -Infinity) >= intervals[kind],
      )
      .slice(0, 2)
      .map((kind) => {
        this.playedAt.set(kind, state.time);
        return pending.get(kind)!;
      });
  }
}
