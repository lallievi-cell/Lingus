/** Run after build_people.py. Exercises the actual glTF, pose solver and game bridge. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import {
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  SkinnedMesh,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const moduleOf = (name) => server.ssrLoadModule('/src/components/' + name + '.ts');
  const { createPeopleLibrary, peopleNames, bodyOf } = await moduleOf('personModel');
  const { gestures } = await moduleOf('personStage');
  const { createValleyPeople } = await moduleOf('valleyPeople');
  const { disposeAnimal: release } = await moduleOf('animalMotion');
  const { unitActivity } = await moduleOf('unitActivity');
  const { getUnitAnimation } = await moduleOf('unitAnimation');
  const library = createPeopleLibrary();
  const pos = new Vector3(),
    target = new Vector3();
  for (const body of Object.keys(peopleNames)) {
    const bytes = await readFile('public/art/3d/person-' + body + '.glb');
    const { scene } = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
    const actor = library.instantiate(scene, body, 'test');
    actor.group.updateMatrixWorld(true);
    const soles = [];
    let vertices = 0;
    actor.model.traverse((mesh) => {
      if (!(mesh instanceof SkinnedMesh)) return;
      assert.equal(mesh.skeleton.bones.length, 19);
      const { skinWeight, position } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const sum =
          skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i);
        assert(Math.abs(1 - sum) < 0.0001);
        mesh.getVertexPosition(i, pos);
        assert(
          pos.distanceTo(target.fromBufferAttribute(position, i)) < 0.0002,
          'non-identity bind',
        );
        if (pos.y < 0.012) soles.push([mesh, i]);
        vertices++;
      }
    });
    assert(vertices > 4000 && soles.length > 16);
    let min = Infinity,
      max = -Infinity;
    const original = scene.getObjectByName('Head').quaternion.clone();
    for (const kind of Object.keys(gestures)) {
      const distance =
        kind === 'run' ? 0.067 : kind === 'walk' ? 0.035 : kind === 'carry' ? 0.023 : 0;
      const outfit =
        kind === 'carry'
          ? { cargo: 'wood' }
          : kind === 'thrust'
            ? { equipment: { held: 'spear' } }
            : {};
      const left = actor.model.getObjectByName('Hand_L'),
        right = actor.model.getObjectByName('Hand_R');
      for (let f = 0; f < 64; f++) {
        actor.animate(1 / 30, { kind, distance }, outfit);
        actor.group.updateMatrixWorld(true);
        if (kind === 'sleep' || actor.rig.sleep > 0.00001) continue;
        for (const [bone, grip] of [
          [left, actor.rig.left],
          [right, actor.rig.right],
        ]) {
          assert(bone.getWorldPosition(pos).distanceTo(grip) < 0.0001, body + ' grip ' + kind);
        }
        if (kind === 'carry') {
          target.lerpVectors(actor.rig.left, actor.rig.right, 0.5);
          assert(actor.group.getObjectByName('logs').position.distanceTo(target) < 0.0001);
        }
        if (f > 15) {
          let ground = Infinity;
          for (const [mesh, i] of soles)
            ground = Math.min(ground, mesh.getVertexPosition(i, pos).y);
          min = Math.min(min, ground);
          max = Math.max(max, ground);
          assert(Number.isFinite(ground), kind);
        }
      }
    }
    assert(scene.getObjectByName('Head').quaternion.equals(original), 'shared original skeleton');
    console.log(
      body,
      vertices,
      'vertices,',
      Object.keys(gestures).length,
      'gestures, sole range (m)',
      min.toFixed(4),
      max.toFixed(4),
    );
    assert(min > -0.03 && max < 0.045, 'ground contact');
    actor.dispose();
    release(scene);
  }
  library.dispose();
  const { createGame } = await server.ssrLoadModule('/src/game/engine.ts');
  const game = createGame(6842, 'guided');
  const person = { ...game.units[0], x: 250, y: 250, age: 5, sex: 'M', action: 'idle', hp: 80 };
  game.units = [person];
  game.paused = false;
  const scene = new Scene(),
    camera = new PerspectiveCamera(40, 1, 0.1, 90);
  camera.position.set(250, 4, 258);
  camera.lookAt(250, 1, 250);
  camera.updateMatrixWorld();
  const geo = new PlaneGeometry(),
    mat = new MeshBasicMaterial();
  const people = createValleyPeople(scene, camera, () => 0, geo, mat);
  const originalFetch = globalThis.fetch;
  globalThis.document = { baseURI: 'https://local.invalid/Lingus/' };
  globalThis.ProgressEvent ??= class {
    constructor(type) {
      this.type = type;
    }
  };
  globalThis.fetch = async (request) => {
    const url = new URL(request.url ?? request);
    if (url.protocol === 'blob:') return originalFetch(request);
    assert.equal(url.hostname, 'local.invalid');
    return new Response(await readFile('public/art/3d/' + url.pathname.split('/').at(-1)));
  };
  try {
    const ray = new Raycaster(new Vector3(250, 8, 250), new Vector3(0, -1, 0));
    const step = async () => {
      const snapshot = JSON.stringify(game);
      await people.update(game);
      for (let i = 0; i < 12; i++) people.animate(0.05);
      assert.equal(JSON.stringify(game), snapshot, 'renderer mutated game');
    };
    await step();
    assert(scene.getObjectByName('Blink')?.isBone);
    assert.equal(people.pick(ray, game)?.id, person.id);
    person.x = 251;
    person.action = 'returning';
    person.carry = { resource: 'wood', amount: 2 };
    game.words.O_03 = { retention: 0 };
    await step();
    assert.equal(people.position(person.id).x, 251);
    assert(scene.getObjectByName('sack')?.visible, 'undiscovered cargo should be anonymous');
    game.words.O_03.retention = 50;
    await step();
    assert(scene.getObjectByName('logs')?.visible);
    delete person.carry;
    person.lastEventAt = { DELIVERY: game.time };
    await step();
    assert(scene.getObjectByName('logs')?.visible);
    for (let i = 0; i < 10; i++) people.animate(0.05);
    assert(!scene.getObjectByName('logs')?.visible);
    game.time += 3;
    game.entities = [{ id: 'wood', x: 259, y: 250, amount: 20, hp: 20, kind: 'tree' }];
    person.action = 'gathering';
    person.targetId = 'wood';
    person.progress = 1;
    const animation = () =>
      getUnitAnimation(person, 0, { ...unitActivity(game, person).context, moving: false }).kind;
    assert.equal(animation(), 'idle');
    game.entities[0].x = 252;
    assert.equal(animation(), 'chop');
    game.resources.tool = 0;
    await step();
    assert(!scene.getObjectByName('flint')?.visible);
    game.resources.tool = 1;
    await step();
    assert(scene.getObjectByName('flint')?.visible);
    const feet = people.position(person.id);
    assert(
      Math.abs(Math.hypot(feet.x - game.entities[0].x, feet.z - game.entities[0].y) - 1.036) < 0.01,
    );
    let sawChips = false;
    for (let i = 0; i < 48; i++) {
      people.animate(1 / 30);
      if (scene.getObjectByName('chips')?.visible) sawChips = true;
    }
    assert(sawChips, 'working stroke produced no chips');
    game.paused = true;
    const resting = scene.getObjectByName('Hand_R').getWorldPosition(new Vector3());
    await step();
    assert(
      resting.distanceTo(scene.getObjectByName('Hand_R').getWorldPosition(new Vector3())) < 1e-6,
    );
    game.paused = false;
    const before = scene.getObjectByName('Head');
    person.age = 14;
    person.sex = 'F';
    await step();
    assert.equal(bodyOf(person), 'elder-female');
    assert.notEqual(scene.getObjectByName('Head'), before);
    person.action = 'sleeping';
    await step();
    assert(scene.getObjectByName('mat')?.visible);
    person.hp = 0;
    await step();
    assert.equal(people.position(person.id), undefined);
    person.hp = 10;
    person.age = 3;
    await step();
    assert.equal(bodyOf(person), 'child');
    person.age = 4;
    await step();
    assert.equal(bodyOf(person), 'female');
    person.boatId = 'boat';
    await step();
    assert.equal(people.position(person.id), undefined);
    delete person.boatId;
    person.x = 301;
    await step();
    assert.equal(people.position(person.id), undefined);
  } finally {
    people.dispose();
    geo.dispose();
    mat.dispose();
    globalThis.fetch = originalFetch;
    delete globalThis.document;
  }
  assert.equal(scene.children.length, 0);
  console.log(
    'Villager selection, cargo, equipment, activity range, age, sleep, visibility and teardown OK',
  );
} finally {
  await server.close();
}
