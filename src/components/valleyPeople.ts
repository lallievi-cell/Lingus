import * as THREE from 'three';
import type { GameState, Target, Unit } from '../game/types';
import { isLandPoint } from '../game/landNavigation';
import { isWorldPointRevealed } from '../game/worldDimensions';
import { unitActivity } from './unitActivity';
import { getUnitAnimation } from './unitAnimation';
import { bodyOf, createPeopleLibrary, type Cargo } from './personModel';

export function observablePerson(state: GameState, u: Unit) {
  return u.hp > 0 && !u.boatId && isWorldPointRevealed(state, u.x, u.y);
}

// The 2D map spreads workers across an arc to avoid overlapping sprites.
// During active extraction, keep the approach bearing and bring only the
// rendered feet within reach. Selection still resolves to the original unit.
function workPlace(state: GameState, u: Unit, activity: ReturnType<typeof unitActivity>) {
  const { target, ready, equipment } = activity;
  if (
    !ready ||
    u.action !== 'gathering' ||
    !target ||
    !('amount' in target) ||
    target.amount <= 0 ||
    !isWorldPointRevealed(state, target.x, target.y)
  )
    return u;
  const radius =
    target.kind === 'tree'
      ? equipment.held === 'flint'
        ? 1.036
        : 0.922
      : target.kind === 'stone' || target.kind === 'ore'
        ? 1.91
        : target.kind === 'berries'
          ? 1.096
          : 0;
  if (!radius) return u;
  const dx = u.x - target.x,
    dz = u.y - target.y;
  const angle = Math.atan2(dz, dx);
  // Keep separate standing room around a shared trunk even for adjacent
  // approach slots in the same arc.
  const shared =
    target.kind === 'tree' &&
    state.units.some(
      (o) =>
        o !== u &&
        o.targetId === target.id &&
        o.action === 'gathering' &&
        observablePerson(state, o),
    );
  const bearing =
    shared && angle > -0.04 && angle < Math.PI + 0.04
      ? (angle - Math.PI / 2) * 1.39 + Math.PI / 2
      : angle;
  const place = {
    x: target.x + radius * Math.cos(bearing),
    y: target.y + radius * Math.sin(bearing),
  };
  if (
    !isWorldPointRevealed(state, place.x, place.y) ||
    (state.mapGeneration?.landNavigation === 1 && !isLandPoint(state, place))
  )
    return u;
  return place;
}

export function createValleyPeople(
  scene: THREE.Scene,
  camera: THREE.Camera,
  ground: (x: number, z: number) => number,
  shadowGeometry: THREE.BufferGeometry,
  shadowMaterial: THREE.Material,
) {
  const library = createPeopleLibrary();
  const fallbackGeo = new THREE.CapsuleGeometry(0.255, 1.02, 4, 8);
  const fallbackMat = new THREE.MeshStandardMaterial({ color: 0x977048 });
  const crowd = new THREE.Group();
  crowd.name = 'Villagers';
  scene.add(crowd);
  type Model = ReturnType<typeof library.instantiate>;
  let disposed = false,
    paused = false;
  const actors = new Map<string, ReturnType<typeof spawn>>();
  function spawn(unit: Unit, activity: ReturnType<typeof unitActivity>) {
    const root = new THREE.Group(),
      body = bodyOf(unit);
    root.name = 'Person ' + unit.id;
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.position.y = 0.033;
    const fallback = new THREE.Mesh(fallbackGeo, fallbackMat);
    fallback.position.y = 0.79;
    root.position.set(unit.x, ground(unit.x, unit.y), unit.y);
    root.add(shadow, fallback);
    crowd.add(root);
    const actor = {
      root,
      body,
      shadow,
      activity,
      unit,
      model: undefined as Model | undefined,
      work: getUnitAnimation(unit, 0, { ...activity.context, moving: false }).kind,
      step: getUnitAnimation(unit, 0, { ...activity.context, moving: true }).kind,
      target: root.position.clone(),
      yaw: 0,
      look: undefined as number | undefined,
      span: 0.23,
      elapsed: 0,
      sinceMove: 0,
      travel: 0,
      skip: 0,
      load: undefined as Cargo | undefined,
      previous: undefined as Cargo | undefined,
      transfer: 0,
      delivery: unit.lastEventAt?.DELIVERY,
      ready: Promise.resolve(),
    };
    actor.ready = library
      .load(body)
      .then((source) => {
        if (disposed || actors.get(unit.id) !== actor) return;
        const person = library.instantiate(source, body, unit.id);
        actor.model = person;
        root.remove(fallback);
        root.add(person.group);
        person.group.scale.x = 0.925 + 0.15 * person.seed;
        root.rotation.y = actor.yaw = person.seed * 2 * Math.PI;
        size(actor);
        person.animate(
          0,
          { kind: actor.unit.age < 1 ? 'sleep' : actor.work },
          { cargo: actor.load, equipment: actor.activity.equipment },
        );
      })
      .catch((error) => {
        if (!disposed) console.warn('Villager model unavailable', body, error);
      });
    return actor;
  }
  type Actor = ReturnType<typeof spawn>;
  function size(a: Actor) {
    const h =
      a.body === 'child'
        ? 0.51 + 0.083 * Math.min(3, Math.floor(a.unit.age))
        : 0.939 + 0.122 * (a.model?.seed ?? 0.5);
    a.root.scale.setScalar(h);
  }
  function remove(a: Actor) {
    a.root.removeFromParent();
    a.model?.dispose();
  }
  function update(state: GameState) {
    paused = state.paused;
    const present = new Set<string>(),
      tasks: Promise<void>[] = [];
    for (const unit of state.units) {
      if (!observablePerson(state, unit)) continue;
      present.add(unit.id);
      const activity = unitActivity(state, unit);
      let a = actors.get(unit.id);
      if (!a || a.body !== bodyOf(unit)) {
        if (a) remove(a);
        a = spawn(unit, activity);
        actors.set(unit.id, a);
        tasks.push(a.ready);
      }
      const place = workPlace(state, unit, activity);
      const step = Math.hypot(place.x - a.target.x, place.y - a.target.z);
      if (step > 0.00001) {
        const teleport = step > 9;
        a.target.set(place.x, ground(place.x, place.y), place.y);
        if (teleport || !a.model) {
          a.root.position.copy(a.target);
          a.sinceMove = 0;
        }
        a.span = THREE.MathUtils.clamp(Math.max(a.elapsed, step / 4.6), 0.07, 0.45);
        a.elapsed = 0;
      }
      const cargo =
        unit.carry && unit.carry.amount > 0
          ? activity.carryRecognized
            ? unit.carry.resource
            : 'unknown'
          : undefined;
      const delivered = unit.lastEventAt?.DELIVERY;
      if (!cargo && a.load && delivered !== undefined && delivered !== a.delivery) {
        a.previous = a.load;
        a.transfer = 0.73;
      } else if (cargo && !a.load && a.model) {
        a.transfer = -0.57;
      }
      a.work = getUnitAnimation(unit, 0, { ...activity.context, moving: false }).kind;
      a.step = getUnitAnimation(unit, 0, { ...activity.context, moving: true }).kind;
      a.delivery = delivered;
      a.load = cargo;
      a.unit = unit;
      a.activity = activity;
      size(a);
    }
    for (const [id, a] of actors)
      if (!present.has(id)) {
        remove(a);
        actors.delete(id);
      }
    for (const a of actors.values()) {
      // A nearby companion may attract a glance. No simulated task changes.
      a.look = undefined;
      if (a.unit.action !== 'idle') continue;
      let nearest = 4.5;
      for (const b of actors.values()) {
        if (b === a || b.unit.action === 'sleeping') continue;
        const dx = b.target.x - a.target.x,
          dz = b.target.z - a.target.z,
          d = Math.hypot(dx, dz);
        if (d > 0.18 && d < nearest) {
          const side = Math.atan2(dx, dz) - a.root.rotation.y;
          const relative = Math.atan2(Math.sin(side), Math.cos(side));
          if (Math.abs(relative) < 1.52) {
            a.look = relative * 0.53;
            nearest = d;
          }
        }
      }
    }
    return Promise.all(tasks);
  }
  const frustum = new THREE.Frustum(),
    projection = new THREE.Matrix4(),
    sphere = new THREE.Sphere();
  function animate(dt: number) {
    let changed = false;
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const a of actors.values()) {
      const { root, unit, model, activity } = a;
      const pos = root.position;
      const dx = a.target.x - pos.x,
        dz = a.target.z - pos.z;
      const fraction = Math.min(1, dt / Math.max(dt, 0.00001, a.span - a.elapsed));
      const travelled = Math.hypot(dx, dz) * fraction;
      a.elapsed += dt;
      if (travelled > 1e-6) {
        pos.lerp(a.target, fraction);
        pos.y = ground(pos.x, pos.z);
        changed = true;
        a.yaw = Math.atan2(dx, dz);
        a.sinceMove = 0.073;
      } else a.sinceMove = Math.max(0, a.sinceMove - dt);
      const moving = a.sinceMove > 0 && !paused;
      if (!moving && activity.target && unit.action !== 'idle') {
        const x = activity.target.x - pos.x,
          z = activity.target.y - pos.z;
        if (Math.hypot(x, z) > 0.1) a.yaw = Math.atan2(x, z);
      }
      const diff = a.yaw - root.rotation.y;
      root.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-dt * 11));
      a.travel += travelled / root.scale.y;
      if (!model) continue;
      sphere.center.copy(pos);
      sphere.center.y += 0.9;
      sphere.radius = 1.72;
      root.visible = frustum.intersectsSphere(sphere);
      if (!root.visible) {
        a.travel = 0;
        continue;
      }
      const distance = camera.position.distanceToSquared(pos);
      // Sample distant inhabitants less often but preserve their step phase.
      a.skip += dt;
      if (distance > 1600 && a.skip < (distance > 14400 ? 0.16 : 0.063)) continue;
      const delta = a.skip;
      a.skip = 0;
      const kind = moving ? a.step : a.work;
      const sleeping = kind === 'sleep' || unit.age < 1;
      const time = paused ? 0 : delta;
      if (moving || sleeping) a.transfer = 0;
      const handover = a.transfer > 0;
      const transfer = handover
        ? Math.sin(Math.PI * (1 - a.transfer / 0.73) * 0.5)
        : a.transfer / 0.57;
      model.animate(
        time,
        {
          kind: sleeping ? 'sleep' : handover ? 'deposit' : kind,
          distance: paused ? 0 : a.travel,
          look: moving ? 0 : a.look,
          transfer,
        },
        {
          cargo: sleeping ? undefined : handover ? a.previous : a.load,
          equipment: activity.equipment,
        },
      );
      a.transfer = Math.sign(a.transfer) * Math.max(0, Math.abs(a.transfer) - time);
      a.travel = 0;
      a.shadow.scale.set(0.96, 1, 0.78 + 1.79 * model.rig.sleep);
      changed ||= !paused;
    }
    return changed;
  }
  const box = new THREE.Box3(),
    point = new THREE.Vector3(),
    ray = new THREE.Ray(),
    inverse = new THREE.Matrix4();
  function pick(caster: THREE.Raycaster, next: GameState): Target | null {
    let best = Infinity,
      result: Target | null = null;
    for (const [id, a] of actors) {
      if (!a.root.visible) continue;
      a.root.updateWorldMatrix(true, false);
      ray.copy(caster.ray).applyMatrix4(inverse.copy(a.root.matrixWorld).invert());
      const sleeping = (a.model?.rig.sleep ?? 0) > 0.5;
      box.min.set(-0.39, 0, sleeping ? -1 : -0.25);
      box.max.set(0.39, sleeping ? 0.5 : 1.885, sleeping ? 1 : 0.38);
      if (!ray.intersectBox(box, point)) continue;
      const distance = point.applyMatrix4(a.root.matrixWorld).distanceTo(caster.ray.origin);
      const unit = next.units.find((u) => u.id === id);
      if (distance < best && unit && observablePerson(next, unit)) {
        best = distance;
        result = { type: 'unit', id, x: unit.x, y: unit.y };
      }
    }
    return result;
  }
  return {
    update,
    animate,
    pick,
    position: (id: string) => actors.get(id)?.root.position,
    dispose() {
      disposed = true;
      for (const a of actors.values()) remove(a);
      actors.clear();
      crowd.removeFromParent();
      library.dispose();
      fallbackGeo.dispose();
      fallbackMat.dispose();
    },
  };
}
