import * as THREE from 'three';
import { disposeAnimal as releaseModel } from './animalMotion';
import { createPeopleLibrary, type Body } from './personModel';
import { createModelStage } from './modelStage';
import type { UnitAnimationKind } from './unitAnimation';
import type { VisibleUnitEquipment } from '../game/unitEquipment';

export const gestures = {
  carry: 'Trasporto',
  chop: 'Taglio del legno',
  mine: 'Estrazione',
  gather: 'Raccolta',
  sow: 'Semina',
  build: 'Costruzione',
  craft: 'Lavoro della selce',
  write: 'Scrittura',
  forge: 'Forgiatura',
  cook: 'Cucina',
  fish: 'Pesca',
  deposit: 'Consegna',
  eat: 'Pasto',
  sleep: 'Sonno',
  idle: 'In attesa',
  walk: 'Cammino',
  run: 'Corsa',
  teach: 'Insegnamento',
  tame: 'Addomesticamento',
  pray: 'Preghiera',
  guard: 'Guardia',
  thrust: 'Affondo',
  strike: 'Colpo',
} satisfies Record<UnitAnimationKind, string>;
export type PersonOptions = {
  body: Body;
  kind: UnitAnimationKind;
  paused: boolean;
  slow: boolean;
  bones: boolean;
};
export const initialPerson: PersonOptions = {
  body: 'female',
  kind: 'carry',
  paused: false,
  slow: false,
  bones: false,
};

function gear(kind: UnitAnimationKind): VisibleUnitEquipment {
  if (kind === 'chop' || kind === 'mine') return { held: 'flint' };
  if (kind === 'craft') return { held: 'workpiece' };
  if (kind === 'strike') return { held: 'metal-blade', armor: 'metal' };
  if (kind === 'guard' || kind === 'thrust') return { held: 'spear', armor: 'pelt' };
  return {};
}

// The studio supplies fixed demonstration targets. A live game gets its
// working surfaces exclusively from the real map.
function workSamples() {
  const samples = new THREE.Group();
  function sample(kind: UnitAnimationKind) {
    const group = new THREE.Group();
    group.name = kind;
    samples.add(group);
    return group;
  }
  function piece(
    g: THREE.Group,
    geo: THREE.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
  ) {
    const obj = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.92 }));
    obj.castShadow = obj.receiveShadow = true;
    obj.position.set(x, y, z);
    g.add(obj);
    return obj;
  }
  const wood = sample('chop');
  piece(wood, new THREE.CylinderGeometry(0.19, 0.245, 1.12, 11), 0x77482c, 0, 0.56, 0.931);
  piece(wood, new THREE.CylinderGeometry(0.165, 0.167, 0.012, 11), 0xc9945c, 0, 1.121, 0.931);
  for (const r of [0.06, 0.114, 0.151]) {
    piece(wood, new THREE.TorusGeometry(r, 0.004, 4, 18), 0x98603c, 0, 1.128, 0.931).rotation.x =
      Math.PI / 2;
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.399;
    const shard = piece(
      wood,
      new THREE.OctahedronGeometry(0.037),
      i % 2 ? 0xd9b585 : 0xaa8358,
      0.32 * Math.cos(a),
      0.014,
      0.9 + 0.208 * Math.sin(a),
    );
    shard.scale.set(1.6, 0.39, 0.7);
    shard.rotation.y = a;
  }
  const stone = sample('mine');
  piece(stone, new THREE.DodecahedronGeometry(0.39, 0), 0x738484, 0.01, 0.225, 0.929).scale.set(
    1.21,
    1,
    0.92,
  );
  for (const k of ['gather', 'sow'] as const) {
    const plants = sample(k);
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      const leaf = piece(
        plants,
        new THREE.OctahedronGeometry(0.12),
        i % 2 ? 0x93ae59 : 0x547049,
        0.17 + 0.19 * Math.cos(a),
        0.11,
        0.572 + 0.11 * Math.sin(a),
      );
      leaf.scale.set(0.53, k === 'sow' ? 1 : 1.71, 0.37);
      leaf.rotation.z = Math.cos(a) * 0.53;
      if (k === 'gather')
        piece(
          plants,
          new THREE.IcosahedronGeometry(0.04, 1),
          0xb14135,
          leaf.position.x,
          0.283,
          leaf.position.z,
        );
    }
  }
  for (const k of ['forge', 'craft', 'write', 'build'] as const) {
    const bench = sample(k);
    const h = k === 'build' ? 0.335 : k === 'forge' ? 0.85 : 0.731;
    const z = k === 'build' ? 0.65 : 0.495;
    for (const side of [-1, 1])
      piece(
        bench,
        new THREE.CylinderGeometry(0.056, 0.072, h, 8),
        0x70432c,
        0.266 * side,
        h / 2,
        z,
      );
    piece(
      bench,
      new THREE.BoxGeometry(0.717, 0.083, 0.355),
      k === 'forge' ? 0x554e49 : 0x96603d,
      0,
      h,
      z,
    );
    if (k === 'write')
      piece(bench, new THREE.BoxGeometry(0.35, 0.029, 0.222), 0xb8986e, 0, h + 0.05, z);
    if (k === 'forge')
      piece(bench, new THREE.BoxGeometry(0.268, 0.041, 0.095), 0xdc7532, 0.103, h + 0.05, z);
  }
  return samples;
}

export function createPersonStage(
  el: HTMLElement,
  initial: PersonOptions,
  report: (status: string) => void,
) {
  const { camera, scene, controls, sun, renderer, plinth } = createModelStage(el);
  const library = createPeopleLibrary();
  const samples = workSamples();
  samples.visible = false;
  scene.add(samples);
  let options = initial,
    actor: ReturnType<typeof library.instantiate> | undefined,
    helper: THREE.SkeletonHelper | undefined,
    disposed = false,
    revision = 0,
    dirty = true,
    frame = 0;
  let last = performance.now(),
    timer = 0;
  plinth.scale.set(1.29, 1, 1.29);
  Object.assign(sun.shadow.camera, { left: -1.85, right: 1.85, top: 1.85, bottom: -1.85 });
  sun.shadow.camera.updateProjectionMatrix();
  function frameSize() {
    const { clientWidth: w, clientHeight: h } = el;
    if (!w || !h) return;
    renderer.setSize(w, h);
    const wide = options.kind === 'sleep' || options.kind === 'thrust' || options.kind === 'guard';
    const half = Math.max(1.175, ((wide ? 1.225 : 0.814) * h) / w);
    camera.top = half;
    camera.bottom = -half;
    camera.right = (half * w) / h;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  function reset() {
    camera.zoom = 1;
    const sleep = options.kind === 'sleep';
    controls.target.set(0, sleep ? 0.29 : 0.914, 0);
    camera.position.set(sleep ? 9 : 5, sleep ? 10 : 3.3, sleep ? 3 : 9);
    controls.update();
    frameSize();
  }
  function release() {
    if (helper) {
      helper.removeFromParent();
      helper.dispose();
      helper = undefined;
    }
    actor?.dispose();
    actor = undefined;
  }
  function load() {
    const ticket = ++revision;
    const body = options.body;
    report('Caricamento…');
    library
      .load(body)
      .then((source) => {
        if (disposed || ticket !== revision) return;
        release();
        actor = library.instantiate(source, body, 'studio-' + body);
        scene.add(actor.group);
        helper = new THREE.SkeletonHelper(actor.model);
        const mat = helper.material as THREE.LineBasicMaterial;
        mat.depthTest = false;
        mat.transparent = true;
        mat.opacity = 0.88;
        mat.vertexColors = false;
        mat.color.setHex(0xffdf7a);
        mat.toneMapped = false;
        helper.renderOrder = 10;
        scene.add(helper);
        dirty = true;
        report('');
      })
      .catch(() => {
        if (!disposed && ticket === revision) report('Modello non disponibile');
      });
  }
  function render(now: number) {
    const dt = options.paused
      ? 0
      : Math.min(0.08, Math.max(0, (now - last) / 1000)) * (options.slow ? 0.29 : 1);
    last = now;
    timer += dt;
    if (controls.update() || dt || dirty) {
      if (actor) {
        const { kind } = options;
        const speed =
          kind === 'run' ? 2.13 : kind === 'walk' ? 1.072 : kind === 'carry' ? 0.682 : 0;
        const cargo = kind === 'carry' ? 'wood' : kind === 'deposit' ? 'food' : undefined;
        actor.animate(dt, { kind, distance: dt * speed }, { cargo, equipment: gear(kind) });
        if (helper) helper.visible = options.bones;
        const station = samples.getObjectByName(kind);
        samples.visible = !!station;
        for (const sample of samples.children) sample.visible = sample === station;
        actor.group.rotation.y =
          kind === 'sleep' ? 0 : station ? -0.53 : -0.22 + 0.06 * Math.sin(timer * 0.74);
        samples.rotation.y = actor.group.rotation.y;
        actor.group.position.z = samples.position.z = station ? -0.211 : 0;
        actor.group.position.x = samples.position.x = station ? 0.112 : 0;
      }
      renderer.render(scene, camera);
      dirty = false;
    }
    frame = requestAnimationFrame(render);
  }
  controls.addEventListener('change', () => {
    dirty = true;
  });
  const observer = new ResizeObserver(frameSize);
  observer.observe(el);
  reset();
  load();
  frame = requestAnimationFrame(render);
  return {
    reset,
    retry: load,
    change(next: PersonOptions) {
      const prev = options;
      options = next;
      if (prev.body !== options.body) load();
      if (prev.kind !== options.kind) {
        if (prev.kind === 'sleep' || next.kind === 'sleep') reset();
        else frameSize();
      }
      dirty = true;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      release();
      library.dispose();
      releaseModel(samples);
      releaseModel(plinth);
      sun.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
