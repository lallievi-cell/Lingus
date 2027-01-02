import { Bone, Euler, MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import type { UnitAnimationKind } from './unitAnimation';

const { clamp, smoothstep } = MathUtils;
const tau = 2 * Math.PI;
const vec = () => new Vector3();
const quat = () => new Quaternion();
const ease = (v: number, a: number, b: number) => smoothstep(v, a, b);
const pulse = (p: number, a: number, b: number, c: number, d: number) =>
  ease(p, a, b) * (1 - ease(p, c, d));

export interface Gesture {
  kind: UnitAnimationKind;
  /** Travel in unscaled model metres since last frame. */
  distance?: number;
  /** Head bearing relative to the torso. */
  look?: number;
  loaded?: boolean;
  /** Negative while picking up, positive while setting down. */
  transfer?: number;
  elder?: boolean;
}

/** Bind once, before the scene adds a world transform. All targets are specified
 * in model space, facing +Z. Blender's bone rolls are baked into the rest frames. */
export function bindPerson(surface: Object3D, seed = 0) {
  surface.updateMatrixWorld(true);
  const inverse = quat(),
    euler = new Euler();
  function joint(name: string) {
    const bone = surface.getObjectByName(name);
    if (!(bone instanceof Bone)) throw new Error('Missing villager bone ' + name);
    const rest = bone.getWorldQuaternion(quat());
    const undoParent = bone.parent!.getWorldQuaternion(quat()).invert();
    const origin = bone.getWorldPosition(vec());
    const position = origin.clone(),
      delta = quat();
    return {
      bone,
      origin,
      position,
      delta,
      apply(parent?: Joint) {
        if (parent) {
          position
            .subVectors(origin, parent.origin)
            .applyQuaternion(parent.delta)
            .add(parent.position);
          bone.quaternion
            .copy(undoParent)
            .multiply(inverse.copy(parent.delta).invert())
            .multiply(delta)
            .multiply(rest);
        } else bone.quaternion.copy(undoParent).multiply(delta).multiply(rest);
      },
      turn(parent: Joint, pitch: number, yaw = 0, roll = 0) {
        delta.setFromEuler(euler.set(pitch, yaw, roll, 'YXZ')).premultiply(parent.delta);
        this.apply(parent);
      },
    };
  }
  type Joint = { origin: Vector3; position: Vector3; delta: Quaternion };
  const root = joint('Root'),
    pelvis = joint('Pelvis'),
    spine = joint('Spine'),
    chest = joint('Chest'),
    neck = joint('Neck'),
    head = joint('Head'),
    blink = joint('Blink');
  const neutral = root.bone.position.clone();
  const axis = vec(),
    hinge = vec(),
    tangent = vec();
  // Two rigid links. Constrain unreachable targets before solving the hinge so
  // a long stride never stretches a calf and a close grip cannot invert an arm.
  function chain(parent: Joint, arm: boolean, side: number) {
    const suffix = side < 0 ? '_L' : '_R';
    const a = joint((arm ? 'Shoulder' : 'Hip') + suffix),
      b = joint((arm ? 'Elbow' : 'Knee') + suffix),
      end = joint((arm ? 'Hand' : 'Foot') + suffix);
    const first = b.origin.clone().sub(a.origin),
      second = end.origin.clone().sub(b.origin);
    const u = first.length(),
      v = second.length();
    first.normalize();
    second.normalize();
    const goal = vec(),
      filtered = vec();
    const pole = arm ? new Vector3(0.65 * side, -0.88, -0.76) : new Vector3(0.075 * side, 0, 1);
    return {
      goal,
      end,
      solve(blend: number, pitch = 0) {
        filtered.lerp(goal, blend);
        a.position
          .subVectors(a.origin, parent.origin)
          .applyQuaternion(parent.delta)
          .add(parent.position);
        axis.subVectors(filtered, a.position);
        const length = clamp(axis.length(), Math.abs(u - v) + 0.001, u + v - 0.0001);
        if (axis.lengthSq() < 1e-9) axis.set(0, -1, 0);
        axis.normalize();
        const along = (u * u + length * length - v * v) / (2 * length);
        tangent.copy(pole).addScaledVector(axis, -pole.dot(axis));
        if (tangent.lengthSq() < 0.0001) tangent.set(0, 1, 0).cross(axis);
        hinge
          .copy(axis)
          .multiplyScalar(along)
          .addScaledVector(tangent.normalize(), Math.sqrt(Math.max(0, u * u - along * along)));
        a.delta.setFromUnitVectors(first, hinge.normalize());
        a.apply(parent);
        b.delta.setFromUnitVectors(
          second,
          axis.multiplyScalar(length).addScaledVector(hinge, -u).normalize(),
        );
        b.apply(a);
        if (arm) end.delta.copy(b.delta);
        else end.delta.setFromEuler(euler.set(pitch, side * 0.08, 0));
        end.apply(b);
      },
    };
  }
  const limbs = [-1, 1].map((side) => ({
    side,
    leg: chain(pelvis, false, side),
    arm: chain(chest, true, side),
  }));
  const left = limbs[0].arm.goal,
    right = limbs[1].arm.goal;
  let impact = -1;
  let first = true,
    clock = seed * 5,
    gait = seed * tau,
    weight = 0,
    sleep = 0,
    previous: UnitAnimationKind = 'idle',
    beat = seed;
  let pitch = 0,
    twist = 0,
    tilt = 0,
    drop = 0,
    look = 0,
    nod = 0,
    offset = 0;
  function pose(dt: number, g: Gesture) {
    const { kind } = g;
    const run = kind === 'run',
      load = g.loaded || kind === 'carry',
      walking = kind === 'walk' || run || !!g.distance;
    const blend = first ? 1 : 1 - Math.exp(-dt * 16);
    const release = first ? 1 : 1 - Math.exp(-dt * 7);
    if (kind !== previous) beat = first ? seed : 0;
    previous = kind;
    clock += dt;
    const stride = run ? 0.29 : load ? 0.16 : 0.203;
    gait += ((g.distance ?? 0) * tau) / (stride * 4);
    weight += ((walking ? 1 : 0) - weight) * release;
    sleep += ((kind === 'sleep' ? 1 : 0) - sleep) * (first ? 1 : 1 - Math.exp(-dt * 4.5));
    const breath = Math.sin(clock * 2.52);
    const pace = Math.sin(gait) * weight;
    const wave = Math.sin(clock * 3.6);
    let lean = (g.elder ? 0.16 : 0.022) + 0.013 * breath + weight * (run ? 0.27 : 0.07);
    let turn = -pace * 0.15,
      bend = 0.016 * breath;
    let lower = 0.017 + weight * (0.028 + 0.011 * Math.cos(2 * gait)) + (g.elder ? 0.027 : 0);
    let gaze = g.look ?? 0.32 * Math.sin(clock * 1.14) * Math.cos(clock * 0.57);
    let down = 0.025 * breath;
    let shift = 0.022 * Math.sin(clock * 1.25) * (1 - weight);
    beat +=
      dt *
      (kind === 'chop'
        ? 0.86
        : kind === 'mine'
          ? 1.06
          : kind === 'forge'
            ? 1.34
            : kind === 'build'
              ? 1.14
              : kind === 'gather'
                ? 0.52
                : 0.68);
    const p = beat % 1,
      cycle = Math.sin(p * tau);
    impact = -1;
    for (const { side, arm } of limbs) {
      const swing = pace * side;
      arm.goal.set(
        side * (0.342 + 0.01 * breath),
        0.83 + 0.075 * Math.abs(swing) + (run ? 0.16 * weight : 0),
        0.067 + 0.017 * wave - swing * (run ? 0.335 : 0.245),
      );
    }
    if (load || kind === 'deposit') {
      const place =
        g.transfer !== undefined
          ? Math.abs(g.transfer)
          : kind === 'deposit'
            ? pulse(p, 0.03, 0.45, 0.58, 0.99)
            : 0;
      lean += 0.095 + place * 0.64;
      lower += place * 0.305;
      down = 0.11;
      turn *= 0.36;
      for (const { side, arm } of limbs)
        arm.goal.set(
          side * 0.187,
          0.982 - lower - 0.25 * place + 0.017 * breath,
          0.395 + 0.165 * place + side * 0.018 * pace,
        );
    } else
      switch (kind) {
        case 'chop':
        case 'mine':
        case 'build':
        case 'forge':
        case 'strike': {
          const low = kind === 'mine' || kind === 'build';
          const peak = kind === 'chop' ? 0.51 : 0.39;
          const raise = pulse(p, 0, peak, peak, peak + 0.185);
          const hit = pulse(p, peak, peak + 0.18, peak + 0.231, 0.98);
          // Time since contact belongs to this stroke. Chips can be sampled
          // analytically even if a slow frame skipped the exact impact.
          if (kind === 'mine' || kind === 'chop')
            impact = (p - peak - 0.18) / (kind === 'mine' ? 1.06 : 0.86);
          const height = kind === 'forge' ? 0.46 : kind === 'build' ? 0.54 : 0.695;
          lean += 0.12 - 0.19 * raise + (low ? 0.58 : 0.24) * hit;
          lower += (low ? 0.11 : 0.015) + (low ? 0.19 : 0.047) * hit;
          turn = 0.44 * raise - 0.39 * hit;
          bend = -0.09 * raise + 0.077 * hit;
          down = 0.13 + 0.27 * raise;
          right.set(
            0.29 + 0.12 * raise - 0.19 * hit,
            1.018 - lower + height * raise - (low ? 0.28 : 0.025) * hit,
            0.37 - 0.325 * raise + 0.27 * hit,
          );
          left.set(
            -0.288 - 0.13 * hit,
            0.986 - lower + 0.24 * raise + 0.103 * hit,
            0.283 + 0.15 * raise - 0.18 * hit,
          );
          break;
        }
        case 'sow':
        case 'gather':
        case 'tame':
        case 'fish': {
          const reach = pulse(p, 0.02, 0.45, 0.57, 0.95);
          const low = kind === 'tame' ? 0.52 : 1;
          lower += 0.11 + 0.257 * reach * low;
          lean += 0.18 + 0.59 * reach * low;
          turn = -0.21 * reach;
          down = 0.21;
          left.set(-0.218, 0.812 - lower * 0.8, 0.19 + 0.17 * reach);
          right.set(
            0.17 + (kind === 'sow' ? 0.29 * cycle : 0.09 * cycle),
            1.063 - lower - 0.395 * reach * low,
            0.33 + 0.25 * reach,
          );
          if (kind === 'fish') left.copy(right).x = -0.19;
          break;
        }
        case 'craft':
        case 'write':
        case 'cook': {
          const tap = pulse(p, 0.04, 0.46, 0.46, 0.63);
          lean += 0.29;
          lower += 0.12;
          down = 0.31;
          turn = -0.074 * cycle;
          left.set(-0.127, 0.841, 0.407);
          right.set(
            0.097 + 0.07 * cycle,
            0.879 + (kind === 'craft' ? 0.252 * tap : 0.03 * cycle),
            0.45 + 0.091 * Math.cos(tau * p),
          );
          break;
        }
        case 'thrust':
        case 'guard': {
          const extend = kind === 'guard' ? 0.12 : pulse(p, 0.29, 0.49, 0.55, 0.954);
          lean += 0.13 + 0.25 * extend;
          lower += 0.093 * extend;
          turn = 0.15 - 0.53 * extend;
          left.set(-0.104, 0.995 + 0.113 * extend, 0.398 + 0.156 * extend);
          right.set(0.268, 1 + 0.17 * extend, 0.046 + 0.235 * extend);
          if (kind === 'guard') gaze = 0.65 * Math.sin(clock * 1.14);
          break;
        }
        case 'eat': {
          const bite = pulse(p, 0.09, 0.45, 0.66, 0.97);
          down = 0.16 - 0.113 * bite + 0.024 * Math.sin(14 * clock);
          right.set(0.181 - 0.138 * bite, 1.035 + 0.47 * bite, 0.32 - 0.095 * bite);
          left.set(-0.147, 1, 0.352);
          break;
        }
        case 'teach': {
          right.set(0.365 + 0.117 * wave, 1.443 + 0.176 * cycle, 0.29);
          left.set(-0.382, 0.964 - 0.102 * cycle, 0.222);
          turn = 0.15 * wave;
          down = 0.103 * cycle;
          break;
        }
        case 'pray': {
          lean += 0.19 + 0.145 * cycle;
          lower += 0.125;
          down = 0.32;
          left.set(-0.046, 1.245, 0.381);
          right.set(0.046, 1.245, 0.381);
          break;
        }
        case 'sleep':
          lean = 0.015 + 0.009 * breath;
          lower = 0.011;
          gaze = 0.3;
          down = 0.083;
          left.set(-0.344, 0.84, 0.126);
          right.set(0.108, 1.03 + 0.009 * breath, 0.222);
          break;
        case 'idle': {
          // Occasional shift of weight and a glance, with independent timing per actor.
          const adjust = pulse((clock / 6 + seed) % 1, 0.49, 0.6, 0.75, 0.86);
          shift += 0.037 * adjust;
          turn = 0.112 * wave;
          down += 0.096 * adjust;
          right.set(0.338 - 0.179 * adjust, 0.846 + 0.41 * adjust, 0.085 + 0.165 * adjust);
          break;
        }
      }
    pitch += (lean - pitch) * blend;
    twist += (turn - twist) * blend;
    tilt += (bend - tilt) * blend;
    drop += (lower - drop) * blend;
    offset += (shift - offset) * release;
    nod += (down - nod) * blend;
    look += (gaze - look) * release;
    root.delta.setFromEuler(euler.set(0, 0, 0));
    root.bone.position.copy(neutral);
    root.bone.position.x += offset;
    root.bone.position.y -= drop + 0.018 + weight * (run ? 0.014 : 0);
    root.bone.position.z -= Math.max(0, drop - 0.07) * 0.36;
    root.position.copy(root.bone.position);
    root.apply();
    pelvis.turn(root, pitch * 0.23, pace * 0.117, tilt * 0.28);
    spine.turn(pelvis, pitch * 0.36, twist * 0.43, tilt * 0.37);
    chest.turn(spine, pitch * 0.41, twist * 0.57, tilt * 0.35);
    neck.turn(chest, nod * 0.5 - pitch * 0.26, look * 0.34 - twist * 0.26);
    head.turn(neck, nod * 0.5 - pitch * 0.29, look * 0.66 - twist * 0.34, -tilt * 0.35);
    const shut = pulse((clock + seed) % 3.73, 0, 0.063, 0.084, 0.167);
    blink.bone.scale.y = 1 - 0.96 * Math.max(shut, sleep);
    for (const { side, leg, arm } of limbs) {
      const swing = Math.max(0, side * Math.cos(gait)) * weight;
      const stance = kind === 'thrust' || kind === 'chop' || kind === 'strike' || kind === 'mine';
      leg.goal.set(
        side * (0.135 + (stance ? 0.052 : 0)),
        0.112 + (run ? 0.185 : 0.094) * swing,
        side * pace * stride + (stance ? -side * 0.115 : 0),
      );
      leg.solve(first ? 1 : 1 - Math.exp(-dt * 39), -swing * side * pace * 0.34);
      arm.solve(blend);
    }
    // Rotate around the centre of the mat rather than around the feet.
    const angle = -Math.PI * 0.5 * sleep;
    surface.rotation.x = angle;
    surface.position.set(0, 0.198 * sleep, -0.9 * Math.sin(angle));
    first = false;
  }
  return {
    pose,
    left: limbs[0].arm.end.position,
    right: limbs[1].arm.end.position,
    get impact() {
      return impact;
    },
    feet: limbs.map((l) => l.leg.end.position),
    chest,
    head,
    get sleep() {
      return sleep;
    },
  };
}
