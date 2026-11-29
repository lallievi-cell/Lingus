import type { MapEntity, Unit } from '../game/types';

type Position = { x: number; y: number };
export type AnimalHitPart = Position & { rx: number; ry: number };

export interface AnimalAnimationContext {
  units: readonly Unit[];
  simulationTime: number;
  /** One identity per mounted world prevents an old animal lending its pose to a new game. */
  sessionKey?: object | string;
  reducedMotion?: boolean;
  isNight?: boolean;
  positionOf?: (id: string) => Position | undefined;
  isUnitVisible?: (unit: Unit) => boolean;
  recordHitParts?: (id: string, parts: AnimalHitPart[]) => void;
}

type Motion = Position & {
  originX?: number;
  originY?: number;
  simulationTime: number;
  displayX: number;
  displayY: number;
  dx: number;
  dy: number;
  facing: -1 | 1;
  stride: number;
  phase: number;
  speed: number;
  hp: number;
  hurtAt: number;
};

type LegPose = { reach: number; lift: number };
type Legs = readonly [LegPose, LegPose, LegPose, LegPose];

export interface AnimalPose {
  mode: 'dead' | 'idle' | 'grazing' | 'walking' | 'fleeing' | 'stalking' | 'striking';
  dead: boolean;
  moving: boolean;
  running: boolean;
  fleeing: boolean;
  attacking: boolean;
  attack: number;
  hurt: number;
  facing: -1 | 1;
  speed: number;
  alert: boolean;
  legs: Legs;
  bodyLift: number;
  browse: number;
  idle: number;
}

const TAU = Math.PI * 2;
const restingLeg = { reach: 0, lift: 0 };
const restingLegs: Legs = [restingLeg, restingLeg, restingLeg, restingLeg];

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
function smoothStep(start: number, end: number, value: number) {
  const t = clamp((value - start) / (end - start), 0, 1);
  return t * t * (3 - 2 * t);
}

function idPhase(id: string) {
  let hash = 2166136261;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return ((hash >>> 0) / 4294967296) * TAU;
}

function legPose(stride: number, offset: number): LegPose {
  const angle = stride + offset * TAU;
  return { reach: Math.cos(angle), lift: Math.max(0, -Math.sin(angle)) ** 1.3 };
}

/** Observe the actual simulation samples. Only the stride follows the interpolated sprite. */
export function createAnimalAnimationObserver() {
  const sessions = new Map<object | string, Map<string, Motion>>();
  return (entity: MapEntity, time: number, context?: AnimalAnimationContext): AnimalPose => {
    const key = context?.sessionKey ?? 'default';
    let session = sessions.get(key);
    if (!session) {
      session = new Map();
      if (sessions.size >= 8) sessions.delete(sessions.keys().next().value!);
      sessions.set(key, session);
    }
    const position = context?.positionOf?.(entity.id) ?? entity;
    const simulationTime = context?.simulationTime ?? time;
    let sample = session.get(entity.id);
    const elapsed = sample ? simulationTime - sample.simulationTime : 0;
    const dx = sample ? position.x - sample.x : 0;
    const dy = sample ? position.y - sample.y : 0;
    const distance = Math.hypot(dx, dy);
    if (
      !sample ||
      elapsed < 0 ||
      elapsed > 4 ||
      distance > Math.max(12, elapsed * 16) ||
      (elapsed === 0 && distance > 0.001) ||
      sample.originX !== entity.originX ||
      sample.originY !== entity.originY
    ) {
      const phase = idPhase(entity.id);
      sample = {
        x: position.x,
        y: position.y,
        originX: entity.originX,
        originY: entity.originY,
        simulationTime,
        displayX: entity.x,
        displayY: entity.y,
        dx: 0,
        dy: 0,
        facing: phase > Math.PI ? -1 : 1,
        stride: phase,
        phase,
        speed: 0,
        hp: entity.hp,
        hurtAt: -Infinity,
      };
    } else if (elapsed > 0) {
      sample.dx = dx;
      sample.dy = dy;
      sample.speed = clamp(distance / elapsed, 0, 8);
      if (Math.abs(dx) > 0.02) sample.facing = dx < 0 ? -1 : 1;
    }

    const dead = entity.hp <= 0;
    const deer = entity.kind === 'deer';
    const mammoth = entity.kind === 'mammoth';
    const predator = entity.kind === 'wolf' || entity.kind === 'alpha';
    const moving = !dead && !entity.domesticated && sample.speed >= 0.18;
    // Idle wandering advances roughly 0.10 m/s. It does not need a whole step
    // for each small change of position.
    let closest: Unit | undefined;
    let nearest = Infinity;
    let hunted = false;
    let victim: Unit | undefined;
    let biteAt = -Infinity;
    if (!dead && !entity.domesticated) {
      for (const unit of context?.units ?? []) {
        if (unit.factionId !== undefined && unit.factionId !== 'player') continue;
        const wound = unit.lastCombatSource;
        const witness =
          wound?.id === entity.id &&
          wound.kind === entity.kind &&
          simulationTime >= wound.time &&
          simulationTime - wound.time <= 0.4;
        if (unit.hp <= 0 && !witness) continue;
        const range = Math.hypot(unit.x - position.x, unit.y - position.y);
        if (range > 20 || context?.isUnitVisible?.(unit) === false) continue;
        if (
          unit.hp > 0 &&
          unit.targetId === entity.id &&
          (unit.action === 'hunting' || unit.action === 'combat') &&
          unit.command?.includes('V_03')
        )
          hunted = true;
        if (unit.hp > 0 && range < nearest) {
          nearest = range;
          closest = unit;
        }
        if (witness && range <= 4 && wound.time >= biteAt) {
          victim = unit;
          biteAt = wound.time;
        }
      }
    }

    const approach = closest
      ? sample.dx * (closest.x - position.x) + sample.dy * (closest.y - position.y)
      : 0;
    const fleeing = moving && deer && !hunted && nearest <= 15 && approach < -1e-4;
    const stalking =
      moving &&
      predator &&
      closest &&
      (context?.isNight || closest.isolation >= 30 || entity.kind === 'alpha') &&
      approach > 1e-4;
    const attacking = victim !== undefined;
    const running = moving && !mammoth && (fleeing || sample.speed > 2.2);
    const alert = !!closest;
    const lookAt = victim ?? (!moving && nearest < 12 ? closest : undefined);
    if (lookAt && Math.abs(lookAt.x - position.x) > 0.05)
      sample.facing = lookAt.x < position.x ? -1 : 1;
    if (entity.hp < sample.hp && !dead) sample.hurtAt = simulationTime;
    const reducedMotion = context?.reducedMotion === true;
    const hurtAge = Math.max(0, (reducedMotion ? simulationTime : time) - sample.hurtAt);
    const hurt = dead || hurtAge >= 0.32 ? 0 : reducedMotion ? 0.45 : (1 - hurtAge / 0.32) ** 2;
    const biteAge = Math.max(0, time - biteAt);
    const attack = attacking ? (reducedMotion ? 0.55 : 1 - smoothStep(0.045, 0.31, biteAge)) : 0;

    const displayStep = Math.hypot(entity.x - sample.displayX, entity.y - sample.displayY);
    if (moving && !reducedMotion) {
      const strideLength = mammoth ? 4.1 : fleeing ? 2.55 : running ? 2.1 : deer ? 1.55 : 1.35;
      sample.stride = (sample.stride + (Math.min(displayStep, 4) / strideLength) * TAU) % TAU;
    }
    const stride = sample.stride;
    const legs: Legs =
      moving && !reducedMotion
        ? [
            legPose(stride, 0),
            legPose(stride, running ? 0.14 : 0.5),
            legPose(stride, running ? 0.52 : 0.76),
            legPose(stride, running ? 0.65 : 0.26),
          ]
        : restingLegs;
    const calmPhase = (sample.phase + (reducedMotion ? 0 : time * 0.76)) % TAU;
    // Quiet browsing is a pose for the herbivores, with no effect on resources.
    const browse =
      !dead && (deer || mammoth) && !moving && !alert && hurt === 0
        ? smoothStep(0.28, 1.32, calmPhase) * (1 - smoothStep(2.55, 3.83, calmPhase))
        : 0;
    let mode: AnimalPose['mode'] = 'idle';
    if (dead) mode = 'dead';
    else if (attacking) mode = 'striking';
    else if (fleeing) mode = 'fleeing';
    else if (stalking) mode = 'stalking';
    else if (moving) mode = 'walking';
    else if (browse > 0.04) mode = 'grazing';
    Object.assign(sample, {
      x: position.x,
      y: position.y,
      displayX: entity.x,
      displayY: entity.y,
      hp: entity.hp,
      simulationTime,
    });
    session.delete(entity.id);
    if (session.size >= 1024) session.delete(session.keys().next().value!);
    session.set(entity.id, sample);
    return {
      mode,
      dead,
      moving,
      running,
      fleeing,
      attacking,
      attack,
      hurt,
      facing: sample.facing,
      speed: moving ? sample.speed : 0,
      alert,
      legs,
      bodyLift: moving && !reducedMotion ? Math.sin(stride) ** 2 : 0,
      browse,
      idle: dead || reducedMotion ? 0 : Math.sin(time * 1.65 + sample.phase),
    };
  };
}

export const observeAnimalAnimation = createAnimalAnimationObserver();
