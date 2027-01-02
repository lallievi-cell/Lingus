import * as THREE from 'three';
import { BUILD_INFO } from '../buildInfo';

export const species = {
  deer: { name: 'Cervo', file: 'deer-prototype', height: 2.4, length: 2.1, cadence: 1.12 },
  wolf: { name: 'Lupo', file: 'wolf-prototype', height: 1.3, length: 2.06, cadence: 1.42 },
  alpha: { name: 'Lupo alfa', file: 'wolf-alpha', height: 1.46, length: 2.31, cadence: 1.28 },
  mammoth: { name: 'Mammut', file: 'mammoth-prototype', height: 3.49, length: 5.2, cadence: 0.72 },
} as const;
export type Species = keyof typeof species;
export const isSpecies = (kind: string): kind is Species => Object.hasOwn(species, kind);
export const animalUrl = (kind: Species) =>
  new URL('art/3d/' + species[kind].file + '.glb?v=' + BUILD_INFO.commit, document.baseURI).href;

// SkeletonUtils clones own bone textures but share surfaces with the source asset.
export function disposeAnimal(model: THREE.Object3D, surfaces = true) {
  const materials = new Set<THREE.Material>(),
    textures = new Set<THREE.Texture>();
  const skeletons = new Set<THREE.Skeleton>();
  model.traverse((part) => {
    if (part instanceof THREE.SkinnedMesh) skeletons.add(part.skeleton);
    if (!(part instanceof THREE.Mesh) || !surfaces) return;
    part.geometry.dispose();
    for (const m of Array.isArray(part.material) ? part.material : [part.material])
      materials.add(m);
  });
  for (const skeleton of skeletons) skeleton.dispose();
  for (const material of materials) {
    for (const value of Object.values(material))
      if (value instanceof THREE.Texture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
}

const tau = Math.PI * 2;
const angle = (a: number, b: number, c: number) =>
  Math.acos(THREE.MathUtils.clamp((a * a + b * b - c * c) / (2 * a * b), -1, 1));

/** Bind at identity, before orienting or scaling the instance. Blender bones have
 * different rolls. Convert the model axes into each joint's bind frame once. */
export function bindAnimal(model: THREE.Object3D, kind: Species) {
  model.updateMatrixWorld(true);
  const temp = new THREE.Quaternion();
  function joint(name: string) {
    const bone = model.getObjectByName(name);
    if (!(bone instanceof THREE.Bone)) throw new Error('Missing animal joint ' + name);
    const rest = bone.quaternion.clone();
    const inverse = bone.getWorldQuaternion(new THREE.Quaternion()).invert();
    const x = new THREE.Vector3(1, 0, 0).applyQuaternion(inverse);
    const y = new THREE.Vector3(0, 1, 0).applyQuaternion(inverse);
    const z = new THREE.Vector3(0, 0, 1).applyQuaternion(inverse);
    return {
      bone,
      origin: bone.getWorldPosition(new THREE.Vector3()),
      turn(pitch: number, yaw = 0, roll = 0) {
        bone.quaternion.copy(rest).multiply(temp.setFromAxisAngle(x, pitch));
        if (yaw) bone.quaternion.multiply(temp.setFromAxisAngle(y, yaw));
        if (roll) bone.quaternion.multiply(temp.setFromAxisAngle(z, roll));
      },
    };
  }
  const root = joint('Root'),
    spine = joint('Spine'),
    neck = joint('Neck'),
    head = joint('Head'),
    tail = joint('Tail');
  const rootRest = root.bone.position.clone();
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
    root.bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert(),
  );
  const left = joint('Ear_L'),
    right = joint('Ear_R');
  const heavy = kind === 'mammoth',
    deer = kind === 'deer';
  const trunk = Array.from({ length: heavy ? 5 : 0 }, (_, i) => joint('Trunk_' + i));
  const legs = ['Front', 'Hind'].flatMap((pair) =>
    ['L', 'R'].map((side) => {
      const hip = joint(pair + 'Hip_' + side),
        knee = joint(pair + 'Knee_' + side),
        foot = joint(pair + 'Hock_' + side);
      const a = hip.origin,
        b = knee.origin,
        c = foot.origin;
      const upper = Math.hypot(a.y - b.y, a.z - b.z),
        lower = Math.hypot(b.y - c.y, b.z - c.z);
      const reach = upper + lower,
        down = a.y - c.y,
        forward = c.z - a.z;
      const hipRest = Math.atan2(b.z - a.z, a.y - b.y),
        shinRest = Math.atan2(c.z - b.z, b.y - c.y);
      const rear = pair === 'Hind',
        sign = rear ? 1 : -1;
      return (cycle: number, move: number, run: number, lift: number) => {
        // Four beats at walking pace. Opposite diagonal pairs converge into a trot.
        const phase =
          (cycle + (side === 'R' ? 0.5 : 0) + (rear ? (heavy ? 0.23 : 0.3 + 0.2 * run) : 0)) % 1;
        const contact = heavy ? 0.68 : 0.62 - 0.2 * run;
        const swing = Math.max(0, (phase - contact) / (1 - contact));
        const progress = phase < contact ? 1 - (2 * phase) / contact : -Math.cos(swing * Math.PI);
        const raise = Math.sin(swing * Math.PI) ** 2;
        const stride = reach * (heavy ? 0.17 : 0.205 + run * 0.115) * move;
        const dz = forward + stride * progress;
        const dy = down + lift - reach * raise * (heavy ? 0.08 : 0.14 + run * 0.1) * move;
        const d = THREE.MathUtils.clamp(
          Math.hypot(dy, dz),
          Math.abs(upper - lower) + 0.00001,
          reach - 0.00001,
        );
        const line = Math.atan2(dz, dy);
        const thigh = hipRest - line - sign * angle(upper, d, lower);
        const shin = shinRest - line + sign * angle(lower, d, upper);
        hip.turn(thigh);
        knee.turn(shin - thigh);
        foot.turn(-shin + raise * move * (heavy ? 0.07 : 0.25) * Math.cos(swing * Math.PI));
      };
    }),
  );
  const size = kind === 'alpha' ? 1.12 : 1;
  // Always derive absolute rotations from bind pose. A paused or skipped frame
  // can be sampled again without accumulating drift.
  return (time: number, cycle: number, move: number, run: number, alert = 0, hit = 0, bite = 0) => {
    const beat = cycle * tau;
    const breath = Math.sin(time * (heavy ? 1.23 : deer ? 2.03 : 2.61));
    const rest = 1 - move;
    const lift =
      move *
      (heavy ? 0.06 : deer ? 0.059 : 0.038) *
      size *
      (0.34 * Math.cos(2 * beat) - 1 - 0.32 * run);
    root.bone.position.copy(rootRest).addScaledVector(up, lift);
    for (const solve of legs) solve(cycle, move, run, lift);
    const look = Math.sin(time * 0.91) * Math.cos(time * 0.37);
    const dip = Math.pow(0.5 + 0.5 * Math.sin(time * 0.94), 4) * rest * (1 - alert);
    const twitch = Math.pow(0.5 + 0.5 * Math.sin(time * 3.1), 10);
    spine.turn(
      breath * 0.014 + 0.025 * move * Math.cos(2 * beat) + hit * 0.09,
      0.028 * move * Math.sin(beat),
    );
    neck.turn(
      (deer ? 1.06 : heavy ? 0.105 : 0.48) * dip +
        (heavy ? 0.035 : 0.085) * move * Math.cos(beat * 2 + 0.45) +
        (heavy ? 0.018 : 0.044) * breath -
        alert * 0.17 -
        hit * 0.24 +
        bite * 0.25,
      (heavy ? 0.13 : 0.32) * look * rest,
      0.025 * breath,
    );
    head.turn(
      (deer ? -0.22 : heavy ? 0.08 : 0.18) * dip -
        0.04 * breath +
        0.048 * move * Math.sin(2 * beat) +
        bite * 0.17,
      0.13 * look * rest,
      rest * 0.063 * Math.sin(time * 1.66),
    );
    left.turn(0.07 * breath, 0.14 * Math.sin(time * 1.5), 0.35 * twitch + 0.09 * alert);
    right.turn(
      -0.05 * breath,
      -0.09 * Math.sin(time * 1.9),
      -0.32 * Math.pow(0.5 + 0.5 * Math.cos(time * 2.7), 9) - 0.09 * alert,
    );
    tail.turn(
      (deer ? 0.28 : 0.11) * Math.sin(time * 2.2) - 0.16 * move,
      (deer ? 0.28 : heavy ? 0.24 : 0.48) *
        Math.sin(time * (deer ? 4 : 2.7) + 0.6 * move * Math.cos(beat)),
    );
    for (let i = 0; i < trunk.length; i++) {
      trunk[i].turn(
        0.115 * Math.sin(time * 1.48 - i * 0.55) +
          0.14 * Math.cos(beat - i * 0.2) * move -
          0.1 * dip,
        0,
        0.088 * Math.cos(time * 1.36 - i * 0.45),
      );
    }
  };
}
