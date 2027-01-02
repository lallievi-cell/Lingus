import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BUILD_INFO } from '../buildInfo';
import type { Resource, Unit } from '../game/types';
import { getLifeStage, resolveUnitSex } from '../game/demography';
import type { VisibleUnitEquipment } from '../game/unitEquipment';
import { bindPerson, type Gesture } from './personMotion';
import { disposeAnimal as releaseModel } from './animalMotion';

export const peopleNames = {
  prototype: 'Uomo',
  female: 'Donna',
  child: 'Piccolo',
  elder: 'Anziano',
  'elder-female': 'Anziana',
};
export type Body = keyof typeof peopleNames;
export function bodyOf(unit: Unit): Body {
  const stage = getLifeStage(unit);
  if (stage === 'child' || stage === 'newborn') return 'child';
  const female = resolveUnitSex(unit) === 'F';
  if (stage === 'elder') return female ? 'elder-female' : 'elder';
  return female ? 'female' : 'prototype';
}

type Prop =
  | 'chips'
  | 'grit'
  | 'logs'
  | 'rocks'
  | 'sack'
  | 'basket'
  | 'spear'
  | 'flint'
  | 'metal-blade'
  | 'workpiece'
  | 'metal'
  | 'pelt'
  | 'mat'
  | 'meal';
export type Cargo = Resource | 'unknown';
type Outfit = { equipment?: VisibleUnitEquipment; cargo?: Cargo };
function cargoProp(resource: Cargo): Prop {
  switch (resource) {
    case 'wood':
      return 'logs';
    case 'ore':
    case 'stone':
      return 'rocks';
    case 'food':
    case 'fish':
    case 'meat':
    case 'cooked':
    case 'cookedFish':
      return 'basket';
    case 'spear':
      return 'spear';
    default:
      return 'sack';
  }
}
function makeProp(name: Prop) {
  const group = new THREE.Group();
  group.name = name;
  const wood = 0x85502f,
    light = 0xd5ac6b,
    stone = 0x6d7878,
    leather = 0x563626;
  const colors = new Map<number, THREE.MeshStandardMaterial>();
  function add(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0) {
    let mat = colors.get(color);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color, roughness: color === 0xbccac8 ? 0.43 : 0.87 });
      colors.set(color, mat);
    }
    const part = new THREE.Mesh(geo, mat);
    part.position.set(x, y, z);
    part.castShadow = true;
    group.add(part);
    return part;
  }
  function oval(c: number, x: number, y: number, z: number, a: number, b: number, d: number) {
    const item = add(new THREE.IcosahedronGeometry(1, 1), c, x, y, z);
    item.scale.set(a, b, d);
    return item;
  }
  function rod(c: number, r: number, len: number, x = 0, y = 0, z = 0) {
    const part = add(new THREE.CylinderGeometry(r, r * 1.04, len, 9), c, x, y, z);
    part.rotation.z = Math.PI / 2;
    return part;
  }
  if (name === 'grit' || name === 'chips') {
    for (let i = 0; i < 6; i++) {
      const size = 0.019 + (i % 3) * 0.005;
      oval(
        name === 'chips' ? (i % 2 ? light : wood) : i % 2 ? stone : 0xbab2a2,
        0,
        0,
        0,
        size * 1.57,
        size * 0.58,
        size,
      );
    }
  } else if (name === 'logs') {
    for (const [y, z, len] of [
      [0.022, -0.057, 0.775],
      [0.017, 0.062, 0.857],
      [0.12, 0.014, 0.71],
    ]) {
      rod(wood, 0.061, len, 0, y, z);
      for (const side of [-1, 1]) rod(light, 0.048, 0.007, (side * len) / 2, y, z);
    }
    for (const s of [-1, 1])
      add(new THREE.TorusGeometry(0.133, 0.012, 5, 14), leather, s * 0.122, 0.053, 0).rotation.y =
        Math.PI * 0.5;
  } else if (name === 'basket') {
    add(new THREE.CylinderGeometry(0.209, 0.154, 0.19, 14), 0xb4793e, 0, 0.034);
    for (let i = 0; i < 4; i++)
      add(
        new THREE.TorusGeometry(0.166 + i * 0.014, 0.012, 5, 16),
        light,
        0,
        -0.027 + i * 0.049,
      ).rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i++)
      oval(
        [0x924527, 0x88974c, 0xd0a144][i % 3],
        0.113 * Math.cos(i * 1.047),
        0.112,
        0.108 * Math.sin(i * 1.047),
        0.068,
        0.068,
        0.073,
      );
  } else if (name === 'rocks') {
    oval(stone, 0, 0.027, 0, 0.218, 0.145, 0.15);
    oval(0x89948f, 0.04, 0.128, 0.022, 0.126, 0.079, 0.11);
  } else if (name === 'sack') {
    oval(0xb88652, 0, 0.065, 0, 0.203, 0.168, 0.151);
    add(new THREE.CylinderGeometry(0.1, 0.05, 0.066, 9), light, 0, 0.233);
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.022, 9), leather, 0, 0.202);
  } else if (name === 'spear') {
    rod(wood, 0.021, 1.62, 0.137);
    rod(light, 0.028, 0.101, 0.887);
    const tip = add(new THREE.OctahedronGeometry(1), stone, 1.01);
    tip.scale.set(0.141, 0.062, 0.036);
  } else if (name === 'metal-blade') {
    rod(leather, 0.028, 0.171);
    add(new THREE.BoxGeometry(0.041, 0.169, 0.047), light, 0.084);
    add(new THREE.OctahedronGeometry(1), 0xbccac8, 0.342).scale.set(0.334, 0.071, 0.022);
  } else if (name === 'flint' || name === 'workpiece') {
    add(new THREE.OctahedronGeometry(1), stone, 0.057).scale.set(0.152, 0.071, 0.042);
    oval(0x929d9b, -0.003, 0, 0, 0.094, 0.057, 0.038);
  } else if (name === 'metal' || name === 'pelt') {
    oval(name === 'metal' ? 0xbccac8 : 0x795235, 0, 0, 0, 0.284, 0.215, 0.17);
    oval(0xc59752, 0, 0.049, 0.168, 0.037, 0.037, 0.012);
  } else if (name === 'meal') {
    oval(0xd3984a, 0, 0.024, 0.023, 0.05, 0.06, 0.057);
  } else {
    add(new THREE.BoxGeometry(0.854, 0.028, 2.03), 0x856344, 0, 0.018);
    for (const z of [-0.92, -0.86, 0.86, 0.92])
      add(new THREE.BoxGeometry(0.856, 0.006, 0.035), light, 0, 0.034, z);
    rod(0xbc8d57, 0.072, 0.618, 0, 0.086, -0.751);
  }
  return group;
}

// Cache only immutable geometry and materials. Each villager owns its bones
// and the few materials whose tint or visibility varies with identity.
export function createPeopleLibrary() {
  const loader = new GLTFLoader();
  const models = new Map<Body, Promise<THREE.Group>>();
  const props = new Map<Prop, THREE.Group>();
  function load(body: Body) {
    let task = models.get(body);
    if (!task) {
      const url = new URL(
        'art/3d/person-' + body + '.glb?v=' + BUILD_INFO.commit,
        document.baseURI,
      );
      task = loader
        .loadAsync(url.href)
        .then((g) => g.scene)
        .catch((e) => {
          models.delete(body);
          throw e;
        });
      models.set(body, task);
    }
    return task;
  }
  function instantiate(source: THREE.Object3D, body: Body, id: string) {
    let hash = 2166136261;
    for (const c of id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
    const elder = body.startsWith('elder');
    const model = clone(source),
      group = new THREE.Group();
    group.name = 'Villager ' + id;
    const personal = new Map<THREE.Material, THREE.Material>();
    const colors: Record<string, number> = {
      Skin: [0xba845b, 0x965e41, 0xc18b60, 0x815338][hash % 4],
      'Tanned hide': [0x9c553b, 0x577872, 0xb6803f, 0x776548, 0x995e47, 0x53666f][(hash >>> 6) % 6],
      'Dark hair': elder ? 0x989285 : [0x34241c, 0x5a3622, 0x251d1c][(hash >>> 12) % 3],
    };
    let skeleton: THREE.Skeleton | undefined;
    model.traverse((part) => {
      if (!(part instanceof THREE.SkinnedMesh)) return;
      if (!skeleton) skeleton = part.skeleton;
      else if (part.skeleton !== skeleton) {
        part.skeleton.dispose();
        part.skeleton = skeleton;
      }
      part.castShadow = true;
      // glTF exports one primitive per material. Recomputing a skinned
      // bounding sphere on mobile is expensive and freezes the first pose.
      part.frustumCulled = false;
      const material = part.material as THREE.MeshStandardMaterial;
      if (material.name === 'VariantKnot') part.visible = !!(hash & 256);
      if (material.name === 'VariantBeard') part.visible = !!(hash & 512);
      const tint = material.name.startsWith('Variant')
        ? colors['Dark hair']
        : colors[material.name];
      if (tint !== undefined) {
        if (!personal.has(material)) {
          const copy = material.clone();
          copy.color.setHex(tint);
          personal.set(material, copy);
        }
        part.material = personal.get(material)!;
      }
    });
    const rig = bindPerson(model, (hash % 991) / 991);
    group.add(model);
    const equipped = new Map<Prop, THREE.Group>();
    const grain = new THREE.Vector3(1.57, 0.58, 1),
      axis = new THREE.Vector3(1, 0, 0),
      direction = new THREE.Vector3();
    function show(name: Prop) {
      let obj = equipped.get(name);
      if (!obj) {
        if (!props.has(name)) props.set(name, makeProp(name));
        obj = props.get(name)!.clone();
        group.add(obj);
        equipped.set(name, obj);
      }
      obj.visible = true;
      return obj;
    }
    let lastHit = Infinity;
    function animate(dt: number, g: Gesture, outfit: Outfit) {
      const { equipment, cargo } = outfit;
      rig.pose(dt, { ...g, loaded: !!cargo, elder });
      equipped.forEach((o) => (o.visible = false));
      const t = rig.impact;
      if (t >= 0 && t < 0.31 && !cargo) {
        const bits = show(g.kind === 'chop' ? 'chips' : 'grit');
        if (lastHit < 0 || t < lastHit) {
          bits.position.copy(rig.right);
          bits.position.z += equipment?.held ? 0.12 : 0.054;
        }
        bits.children.forEach((part, i) => {
          const k = i * 2.4;
          part.position.set(
            Math.cos(k) * t * 1.26,
            t * (0.7 + 0.19 * i - 4.91 * t),
            -t * (0.48 + 0.45 * Math.sin(k)),
          );
          part.rotation.set(i + t * 12, k, i - t * 9);
          part.visible = bits.position.y + part.position.y > 0.025;
          part.scale.setScalar((0.019 + (i % 3) * 0.005) * (1 - t / 0.31)).multiply(grain);
        });
      }
      lastHit = t;
      if (rig.sleep > 0.23) show('mat');
      if (g.kind === 'sleep' || rig.sleep > 0.34) return;
      if (cargo) {
        const prop = show(cargoProp(cargo));
        prop.position.lerpVectors(rig.left, rig.right, 0.5);
        prop.quaternion.setFromUnitVectors(
          axis,
          direction.subVectors(rig.right, rig.left).normalize(),
        );
      } else if (g.kind === 'eat') {
        show('meal').position.copy(rig.right);
      } else if (equipment?.held) {
        const tool = show(equipment.held);
        tool.position.copy(rig.right);
        if (equipment.held === 'spear') {
          if (g.kind === 'thrust' || g.kind === 'guard') direction.subVectors(rig.left, rig.right);
          else direction.set(0.1, 0.93, 0.44);
        } else direction.copy(rig.right).sub(rig.chest.position).setX(0.06);
        tool.quaternion.setFromUnitVectors(axis, direction.normalize());
      }
      if (equipment?.armor) {
        const vest = show(equipment.armor);
        vest.position.copy(rig.chest.position);
        vest.quaternion.copy(rig.chest.delta);
      }
    }
    return {
      group,
      rig,
      model,
      animate,
      seed: hash / 4294967296,
      dispose() {
        group.removeFromParent();
        releaseModel(model, false);
        personal.forEach((m) => m.dispose());
      },
    };
  }
  return {
    load,
    instantiate,
    dispose() {
      for (const task of models.values())
        void task.then(
          (m) => releaseModel(m),
          () => {},
        );
      props.forEach((p) => releaseModel(p));
      props.clear();
      models.clear();
    },
  };
}
