import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { GameState, MapEntity, Target } from '../game/types';
import { isWorldPointRevealed } from '../game/worldDimensions';
import { getCalendar } from '../game/calendar';
import { isPaintedDryLand } from '../game/landNavigation';
import { createWildlifeTrackObserver } from './mapWildlifeTracks';
import { createAnimalAnimationObserver } from './animalAnimation';
import {
  animalUrl,
  bindAnimal,
  disposeAnimal,
  isSpecies,
  species,
  type Species,
} from './animalMotion';

type Animal = MapEntity & { kind: Species };
export function observableAnimal(state: GameState, e: MapEntity): e is Animal {
  if (!isSpecies(e.kind) || e.amount <= 0 || !isWorldPointRevealed(state, e.x, e.y)) return false;
  return (
    e.kind !== 'wolf' ||
    !!e.attacked ||
    getCalendar(state).isNight ||
    state.units.some((u) => u.hp > 0 && Math.hypot(u.x - e.x, u.y - e.y) < 20)
  );
}

// Only renderer-owned state is mutable. Never spawn simulation entities or consume its RNG.
export function createWildlife(
  scene: THREE.Scene,
  camera: THREE.Camera,
  ground: (x: number, z: number) => number,
  shadowGeometry: THREE.BufferGeometry,
  shadowMaterial: THREE.Material,
) {
  const loader = new GLTFLoader();
  const sources = new Map<Species, THREE.Group>();
  const loading = new Map<Species, Promise<void>>();
  const fallbackGeo = new THREE.IcosahedronGeometry(1, 1);
  const fallbackMat = new THREE.MeshStandardMaterial({ color: 0x795741 });
  const group = new THREE.Group();
  group.name = 'Wildlife';
  scene.add(group);
  let disposed = false;
  const observe = createAnimalAnimationObserver();
  const tracks = createWildlifeTrackObserver();
  const impressionGeo = new THREE.CircleGeometry(1, 12);
  impressionGeo.rotateX(-Math.PI / 2);
  const impressionMat = new THREE.MeshBasicMaterial({
    color: 0x392d20,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
  });
  const prints = new THREE.InstancedMesh(impressionGeo, impressionMat, 160);
  prints.count = 0;
  prints.frustumCulled = false;
  group.add(prints);
  const stamp = new THREE.Object3D();
  function leaveTracks(state: GameState, watched: Animal[]) {
    prints.count = 0;
    const marks = tracks(watched, state.time, state.paused, {
      visible: (point) => isWorldPointRevealed(state, point.x, point.y),
      dry: (point) => isPaintedDryLand(state, point),
    });
    for (const mark of marks) {
      // Convert the painterly map's unequal x/y scales back to world metres.
      const angle = Math.atan2(Math.sin(mark.bearing) / 1.6, Math.cos(mark.bearing) / 2.4);
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const size = mark.kind === 'mammoth' ? 2 : mark.kind === 'alpha' ? 1.24 : 1;
      const fade = THREE.MathUtils.smoothstep(12 - (state.time - mark.time), 0, 4);
      const put = (forward: number, side: number, w: number, h: number) => {
        const offset = side + 0.18 * mark.side;
        const x = mark.x + (forward * c - offset * s) * size,
          z = mark.y + (forward * s + offset * c) * size;
        if (!isWorldPointRevealed(state, x, z) || !isPaintedDryLand(state, { x, y: z })) return;
        stamp.position.set(x, ground(x, z) + 0.045, z);
        stamp.rotation.y = -angle;
        stamp.scale.set(w * fade * size, 1, h * fade * size);
        stamp.updateMatrix();
        prints.setMatrixAt(prints.count++, stamp.matrix);
      };
      if (mark.kind === 'mammoth') put(0, 0, 0.17, 0.14);
      else if (mark.kind === 'deer') {
        put(0, 0.047, 0.105, 0.035);
        put(0, -0.047, 0.105, 0.035);
      } else {
        put(-0.04, 0, 0.082, 0.073);
        for (const y of [-0.07, 0, 0.07]) put(0.082, y, 0.041, 0.029);
      }
    }
    if (prints.count) prints.instanceMatrix.needsUpdate = true;
  }
  function spawn(e: Animal) {
    const root = new THREE.Group(),
      body = new THREE.Group();
    const shape = species[e.kind];
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.position.y = 0.04;
    shadow.scale.set(shape.height * 0.52, 1, shape.length * 0.72);
    root.add(body, shadow);
    root.visible = false;
    root.name = 'Wildlife:' + e.id;
    root.position.set(e.x, ground(e.x, e.y), e.y);
    let hash = 17;
    for (const char of e.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    const seed = (hash % 997) / 997;
    const scale = 0.94 + 0.12 * ((Math.imul(hash, 2654435761) >>> 0) / 4294967296);
    root.scale.setScalar(scale);
    root.rotation.y = (hash % 241) * 2.39996;
    group.add(root);
    return {
      root,
      body,
      kind: e.kind,
      x: e.x,
      z: e.y,
      hp: e.hp,
      seed,
      clock: seed * 19,
      cycle: seed,
      pose: null as ReturnType<typeof bindAnimal> | null,
      model: null as THREE.Object3D | null,
      hit: 0,
      attacking: false,
      moving: false,
      running: false,
      alert: false,
      move: 0,
      run: 0,
      attention: 0,
      fall: e.hp <= 0 ? 1 : 0,
      yaw: root.rotation.y,
    };
  }
  type Actor = ReturnType<typeof spawn>;
  const actors = new Map<string, Actor>();
  function mount(actor: Actor, source: THREE.Group) {
    if (actor.model) return;
    const model = clone(source);
    const pose = bindAnimal(model, actor.kind);
    let skeleton: THREE.Skeleton | undefined;
    model.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      // Blender produces a single skin, split by material in GLTFLoader.
      // SkeletonUtils would otherwise allocate a bone texture for every primitive.
      if (!skeleton) skeleton = o.skeleton;
      else if (o.skeleton.bones.every((bone, i) => bone === skeleton!.bones[i]))
        o.skeleton = skeleton;
      o.castShadow = true;
      o.receiveShadow = true;
      // Each material is one primitive. Cull the complete actor, not moving limbs
      // against a stale primitive bind box. No per-frame vertex scan.
      o.frustumCulled = false;
    });
    actor.body.clear();
    actor.model = model;
    actor.pose = pose;
    actor.body.add(model);
  }
  function fallback(actor: Actor) {
    if (actor.model || actor.body.children.length) return;
    const { height, length } = species[actor.kind];
    const put = (x: number, y: number, z: number, w: number, h: number, d: number) => {
      const part = new THREE.Mesh(fallbackGeo, fallbackMat);
      part.position.set(x, y, z);
      part.scale.set(w, h, d);
      actor.body.add(part);
    };
    put(0, height * 0.49, 0, height * 0.15, height * 0.2, length * 0.34);
    put(0, height * 0.68, length * 0.32, height * 0.12, height * 0.16, length * 0.13);
    for (const s of [-1, 1])
      for (const end of [-1, 1])
        put(
          s * height * 0.08,
          0.21 * height,
          end * length * 0.19,
          height * 0.043,
          height * 0.24,
          height * 0.043,
        );
  }
  function request(kind: Species) {
    if (loading.has(kind)) return;
    loading.set(
      kind,
      loader
        .loadAsync(animalUrl(kind))
        .then(({ scene: source }) => {
          if (disposed) {
            disposeAnimal(source);
            return;
          }
          try {
            bindAnimal(source, kind);
          } catch (error) {
            disposeAnimal(source);
            throw error;
          }
          sources.set(kind, source);
          for (const actor of actors.values())
            if (actor.kind === kind && actor.root.visible) mount(actor, source);
        })
        .catch(() => {
          if (!disposed)
            for (const actor of actors.values()) if (actor.kind === kind) fallback(actor);
        }),
    );
  }
  function remove(actor: Actor) {
    if (actor.model) disposeAnimal(actor.model, false);
    group.remove(actor.root);
  }
  function update(state: GameState, selected?: string) {
    const seen = new Set<string>();
    const quarry = new Set<string>(),
      watched: Animal[] = [];
    const tracking = (state.words.O_04?.retention ?? 0) > 0;
    const context = {
      units: state.units,
      simulationTime: state.time,
      isNight: getCalendar(state).isNight,
      isUnitVisible: (u: { x: number; y: number }) => isWorldPointRevealed(state, u.x, u.y),
    };
    for (const u of state.units) {
      if (
        tracking &&
        u.hp > 0 &&
        u.targetId &&
        (u.action === 'hunting' || u.action === 'combat') &&
        u.command?.includes('V_03') &&
        (!u.factionId || u.factionId === 'player')
      )
        quarry.add(u.targetId);
    }
    const attacks = new Map<string, { x: number; y: number }>();
    for (const u of state.units) {
      const source = u.lastCombatSource;
      if (
        source?.id &&
        state.time - source.time < 0.55 &&
        isSpecies(source.kind) &&
        isWorldPointRevealed(state, u.x, u.y)
      )
        attacks.set(source.id, u);
    }
    for (const e of state.entities) {
      if (!observableAnimal(state, e)) continue;
      seen.add(e.id);
      if (tracking && e.hp > 0) {
        if (selected === e.id) watched.unshift(e);
        else if (quarry.has(e.id)) watched.push(e);
      }
      let actor = actors.get(e.id);
      if (!actor || actor.kind !== e.kind) {
        if (actor) remove(actor);
        actor = spawn(e);
        actors.set(e.id, actor);
        fallback(actor);
        request(e.kind);
      }
      const dx = e.x - actor.x,
        dz = e.y - actor.z;
      const victim = attacks.get(e.id);
      const motion = observe(e, state.time, context);
      actor.moving = motion.moving && !state.paused;
      actor.running = motion.running && !state.paused;
      actor.alert = motion.alert;
      actor.attacking = motion.attacking && !state.paused;
      if (actor.attacking && victim) actor.yaw = Math.atan2(victim.x - e.x, victim.y - e.y);
      else if (Math.hypot(dx, dz) > 0.0001) actor.yaw = Math.atan2(dx, dz);
      if (e.hp < actor.hp) actor.hit = 1;
      actor.hp = e.hp;
      actor.x = e.x;
      actor.z = e.y;
      if (
        Math.hypot(dx, dz) > 10 ||
        !isWorldPointRevealed(state, actor.root.position.x, actor.root.position.z)
      )
        actor.root.position.set(e.x, ground(e.x, e.y), e.y);
    }
    for (const [id, actor] of actors)
      if (!seen.has(id)) {
        remove(actor);
        actors.delete(id);
      }
    leaveTracks(state, watched);
    return Promise.all(loading.values());
  }
  const frustum = new THREE.Frustum(),
    projection = new THREE.Matrix4(),
    sphere = new THREE.Sphere();
  function animate(seconds: number) {
    const dt = Math.min(0.1, Math.max(0, seconds));
    const blend = 1 - Math.exp(-10 * dt);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const actor of actors.values()) {
      const { root, body, kind } = actor,
        p = root.position;
      const { height, length, cadence } = species[kind];
      const dx = actor.x - p.x,
        dz = actor.z - p.z;
      const travel = Math.hypot(dx, dz) * blend;
      if (travel > 0.00001) {
        p.x += dx * blend;
        p.z += dz * blend;
        p.y = ground(p.x, p.z);
      }
      const delta = actor.yaw - root.rotation.y;
      root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * blend;
      sphere.center.copy(p);
      sphere.center.y += height * 0.5;
      sphere.radius = length * 0.8;
      root.visible = frustum.intersectsSphere(sphere);
      if (!root.visible) continue;
      const source = sources.get(kind);
      if (!actor.model && source) mount(actor, source);
      const dead = actor.hp <= 0;
      actor.fall = dead ? Math.min(1, actor.fall + dt * 2.35) : 0;
      const roll = (THREE.MathUtils.smoothstep(actor.fall, 0, 1) * Math.PI) / 2;
      body.rotation.z = roll;
      body.position.set(
        Math.sin(roll) * height * 0.47,
        Math.sin(roll) * height * (kind === 'mammoth' ? 0.23 : 0.13),
        0,
      );
      if (!actor.pose) continue;
      if (dead) {
        actor.pose(actor.seed * 4, 0, 0, 0);
        continue;
      }
      actor.move = THREE.MathUtils.lerp(actor.move, actor.moving ? 1 : 0, blend);
      actor.run = THREE.MathUtils.lerp(actor.run, actor.running ? 1 : 0, blend);
      actor.attention = THREE.MathUtils.lerp(actor.attention, actor.alert ? 1 : 0, blend);
      actor.hit = Math.max(0, actor.hit - dt * 3.3);
      actor.clock += dt;
      actor.cycle = (actor.cycle + dt * cadence * actor.move * (0.68 + 1.35 * actor.run)) % 1;
      const bite = actor.attacking ? Math.pow(0.5 + 0.5 * Math.sin(actor.clock * 11), 3) : 0;
      actor.pose(
        actor.clock,
        actor.cycle,
        actor.move,
        actor.run,
        actor.attention,
        Math.sin(actor.hit * Math.PI),
        bite,
      );
    }
  }
  // A small forgiving hit volume also works on narrow legs and between frames.
  const inverse = new THREE.Matrix4(),
    ray = new THREE.Ray(),
    box = new THREE.Box3(),
    point = new THREE.Vector3();
  function pick(caster: THREE.Raycaster, state: GameState): Target | null {
    let best = Infinity,
      chosen: Target | null = null;
    for (const [id, actor] of actors) {
      if (!actor.root.visible) continue;
      const { height, length } = species[actor.kind],
        width = height * (actor.kind === 'mammoth' ? 0.29 : 0.22);
      actor.body.updateWorldMatrix(true, false);
      ray.copy(caster.ray).applyMatrix4(inverse.copy(actor.body.matrixWorld).invert());
      box.min.set(-width, 0.02, -length * 0.5);
      box.max.set(width, height * 0.97, length * 0.62);
      if (!ray.intersectBox(box, point)) continue;
      const distance = point.applyMatrix4(actor.body.matrixWorld).distanceTo(caster.ray.origin);
      const e = state.entities.find((entry) => entry.id === id);
      if (distance >= best || !e || !observableAnimal(state, e)) continue;
      best = distance;
      chosen = { type: 'entity', id, x: e.x, y: e.y };
    }
    return chosen;
  }
  return {
    update,
    animate,
    pick,
    position: (id: string) => actors.get(id)?.root.position,
    dispose() {
      disposed = true;
      for (const actor of actors.values()) remove(actor);
      actors.clear();
      for (const source of sources.values()) disposeAnimal(source);
      sources.clear();
      loading.clear();
      prints.dispose();
      impressionGeo.dispose();
      impressionMat.dispose();
      fallbackGeo.dispose();
      fallbackMat.dispose();
      scene.remove(group);
    },
  };
}
