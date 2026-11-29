import { describe, expect, it } from 'vitest';
import { createGame } from '../game/engine';
import { updateAnimals } from '../game/simulation';
import type { MapEntity } from '../game/types';
import { createAnimalAnimationObserver } from './animalAnimation';

const animal = (kind: MapEntity['kind'] = 'deer'): MapEntity => ({
  id: 'animal-1',
  kind,
  x: 252,
  y: 250,
  originX: 252,
  originY: 250,
  hp: 100,
  maxHp: 100,
  amount: 2,
});

describe('animal action presentation', () => {
  it('shows the real deer escape as running, freezes in pause and does not edit the world', () => {
    const state = createGame(6842);
    state.units = state.units.slice(0, 1);
    Object.assign(state.units[0], { x: 250, y: 250 });
    const deer = { ...animal(), attacked: true };
    state.entities = [deer];
    const observe = createAnimalAnimationObserver();
    const context = () => ({ units: state.units, simulationTime: state.time });
    expect(observe(deer, state.time, context()).moving).toBe(false);
    state.time += 0.1;
    updateAnimals(state, 0.1);
    const before = structuredClone(state);
    const moving = observe(deer, state.time, context());
    expect(moving).toMatchObject({
      mode: 'fleeing',
      moving: true,
      running: true,
      fleeing: true,
      attacking: false,
      facing: 1,
    });
    expect(observe(deer, state.time, context())).toEqual(moving);
    expect(state).toEqual(before);
  });

  it('requires an actual fresh bite rather than the durable attacked flag', () => {
    const state = createGame(6842);
    state.time = 65;
    state.units = state.units.slice(0, 1);
    Object.assign(state.units[0], { x: 250, y: 250, isolation: 0 });
    const wolf = { ...animal('wolf'), x: 251, attacked: true };
    state.entities = [wolf];
    const observe = createAnimalAnimationObserver();
    const context = () => ({ units: state.units, simulationTime: state.time });
    expect(observe(wolf, state.time, context()).attacking).toBe(false);
    updateAnimals(state, 0.1);
    expect(state.units[0].lastCombatSource?.id).toBe(wolf.id);
    expect(observe(wolf, state.time, context())).toMatchObject({ attacking: true, facing: -1 });
    state.time += 1;
    expect(observe(wolf, state.time, context()).attacking).toBe(false);
    expect(wolf.attacked).toBe(true);
  });

  it('shows the actual approach before a wolf can bite and respects visibility of the person', () => {
    const state = createGame(6842);
    state.time = 65;
    state.units = state.units.slice(0, 1);
    Object.assign(state.units[0], { x: 250, y: 250, isolation: 0 });
    const wolf = { ...animal('wolf'), x: 258 };
    state.entities = [wolf];
    const observe = createAnimalAnimationObserver();
    const context = () => ({ units: state.units, simulationTime: state.time, isNight: true });
    expect(observe(wolf, state.time, context()).mode).toBe('idle');
    state.time += 0.1;
    updateAnimals(state, 0.1);
    expect(wolf.x).toBeLessThan(258);
    expect(observe(wolf, state.time, context())).toMatchObject({
      mode: 'stalking',
      attacking: false,
      facing: -1,
    });
    expect(observe(wolf, state.time, { ...context(), isUnitVisible: () => false })).toMatchObject({
      mode: 'walking',
      alert: false,
      attacking: false,
    });
  });

  it('drives limb phases from the path drawn between actual movement samples', () => {
    const observe = createAnimalAnimationObserver();
    const deer = animal();
    const position = { x: deer.x, y: deer.y };
    const context = { units: [], simulationTime: 0, positionOf: () => position };
    expect(observe(deer, 0, context).moving).toBe(false);
    position.x += 0.5;
    context.simulationTime = 0.25;
    const start = observe(deer, 0.25, context);
    expect(start).toMatchObject({ mode: 'walking', speed: 2 });
    deer.x += 0.2;
    const next = observe(deer, 0.35, context);
    expect(next).toMatchObject({ mode: 'walking', speed: 2 });
    expect(next.legs).not.toEqual(start.legs);
    expect(
      next.legs.every(({ reach, lift }) => Math.abs(reach) <= 1 && lift >= 0 && lift <= 1),
    ).toBe(true);

    const reduced = { ...context, reducedMotion: true };
    const still = observe(deer, 0.35, reduced);
    deer.x += 0.15;
    expect(observe(deer, 0.4, reduced)).toEqual(still);
    expect(still).toMatchObject({ mode: 'walking', bodyLift: 0, idle: 0 });
    expect(still.legs).toEqual(Array(4).fill({ reach: 0, lift: 0 }));
  });

  it('lets a quiet herbivore browse without treating motionless animals as walking', () => {
    const observe = createAnimalAnimationObserver();
    const deer = animal();
    const original = structuredClone(deer);
    const poses = Array.from({ length: 33 }, (_, sample) => observe(deer, sample / 4));
    expect(poses.some((pose) => pose.mode === 'grazing' && pose.browse > 0.8)).toBe(true);
    expect(poses.every((pose) => !pose.moving && pose.bodyLift === 0)).toBe(true);
    expect(deer).toEqual(original);
  });

  it('does not reuse motion and recoil after a new game or time rewind', () => {
    const observe = createAnimalAnimationObserver();
    const deer = animal();
    const session = {};
    observe(deer, 10, { units: [], simulationTime: 10, sessionKey: session });
    deer.x += 1;
    deer.hp -= 10;
    expect(
      observe(deer, 10.1, { units: [], simulationTime: 10.1, sessionKey: session }).moving,
    ).toBe(true);
    expect(observe(deer, 10.1, { units: [], simulationTime: 10.1, sessionKey: {} })).toMatchObject({
      moving: false,
      hurt: 0,
    });
    expect(observe(deer, 0, { units: [], simulationTime: 0, sessionKey: session })).toMatchObject({
      moving: false,
      hurt: 0,
    });
  });

  it('keeps a real carcass still even if movement and combat were observed immediately before', () => {
    const observe = createAnimalAnimationObserver();
    const wolf = animal('wolf');
    observe(wolf, 0);
    wolf.x++;
    observe(wolf, 0.1);
    wolf.hp = 0;
    expect(observe(wolf, 0.2)).toMatchObject({
      dead: true,
      moving: false,
      attacking: false,
      bodyLift: 0,
      hurt: 0,
    });
  });
});
