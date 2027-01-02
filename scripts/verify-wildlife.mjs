/** Run after the Blender exports with node scripts/verify-wildlife.mjs.
 * No GPU is required. Test real skin weights, bind transforms and joint motion. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import { Box3, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

globalThis.self = globalThis;
// Image pixels do not participate in skinning. Keep geometry and glTF parsing real.
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { bindAnimal, species, disposeAnimal } = await server.ssrLoadModule(
    '/src/components/animalMotion.ts',
  );
  const { observableAnimal } = await server.ssrLoadModule('/src/components/valleyWildlife.ts');
  const state = { tier: 1, time: 0, units: [], sectors: [{ x: 2, y: 2, explored: true }] };
  const deer = { kind: 'deer', x: 220, y: 230, hp: 10, amount: 1 };
  assert(observableAnimal(state, deer));
  const wolf = { ...deer, kind: 'wolf' };
  assert(!observableAnimal(state, wolf));
  assert(observableAnimal({ ...state, time: 63 }, wolf));
  assert(observableAnimal(state, { ...wolf, attacked: true }));
  assert(observableAnimal({ ...state, units: [{ x: 221, y: 231, hp: 50 }] }, wolf));
  assert(!observableAnimal(state, { ...deer, x: 301 }));
  assert(!observableAnimal(state, { ...deer, kind: 'tree' }));
  assert(observableAnimal(state, { ...deer, hp: 0 }));
  assert(!observableAnimal(state, { ...deer, hp: 0, amount: 0 }));
  for (const [kind, spec] of Object.entries(species)) {
    const bytes = await readFile('public/art/3d/' + spec.file + '.glb');
    const { scene } = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
    const instance = clone(scene),
      pose = bindAnimal(instance, kind);
    const feet = [],
      point = new Vector3(),
      rest = new Vector3();
    const bounds = new Box3().setFromObject(instance, true);
    assert(
      Math.abs(bounds.min.y) < 0.012 && Math.abs(bounds.max.y - spec.height) < 0.06,
      kind + ' bind pose',
    );
    let maxRestError = 0,
      count = 0;
    instance.traverse((part) => {
      if (!(part instanceof SkinnedMesh)) return;
      const { position, skinWeight } = part.geometry.attributes;
      assert.equal(part.skeleton.bones.length, kind === 'mammoth' ? 24 : 19);
      const indices = [];
      for (let i = 0; i < position.count; i++) {
        const sum =
          skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i);
        assert(Math.abs(sum - 1) < 0.0001);
        rest.fromBufferAttribute(position, i);
        part.getVertexPosition(i, point);
        maxRestError = Math.max(maxRestError, point.distanceTo(rest));
        if (point.y < 0.012) indices.push(i);
        count++;
      }
      if (indices.length) feet.push([part, indices]);
    });
    assert(count > 1000 && feet.length > 0 && maxRestError < 0.0002);
    const head = instance.getObjectByName('Head');
    const original = scene.getObjectByName('Head').quaternion.clone();
    let maxAir = 0,
      minGround = 0,
      motion = 0;
    for (let gait = 0; gait < 3; gait++) {
      for (let i = 0; i < 60; i++) {
        pose(i / 10, i / 60, gait > 0 ? 1 : 0, gait === 2 ? 1 : 0);
        instance.updateMatrixWorld(true);
        let ground = Infinity;
        for (const [part, indices] of feet)
          for (const j of indices) {
            part.getVertexPosition(j, point);
            ground = Math.min(ground, point.y);
          }
        assert(Number.isFinite(ground));
        minGround = Math.min(minGround, ground);
        maxAir = Math.max(maxAir, ground);
        motion = Math.max(motion, head.quaternion.angleTo(original));
      }
    }
    assert(motion > 0.03 && scene.getObjectByName('Head').quaternion.equals(original));
    console.log(kind, count, 'vertices, ground range (m)', minGround.toFixed(4), maxAir.toFixed(4));
    assert(minGround > -0.025 && maxAir < 0.045, kind + ' ground contact');
    disposeAnimal(instance, false);
    disposeAnimal(scene);
  }

  // Exercise scene lifecycle and hit testing against the same GLBs without a web server.
  const { Scene, PerspectiveCamera, PlaneGeometry, MeshBasicMaterial, Raycaster } =
    await import('three');
  const { createWildlife } = await server.ssrLoadModule('/src/components/valleyWildlife.ts');
  const { createGame } = await server.ssrLoadModule('/src/game/engine.ts');
  const game = createGame(6842, 'guided');
  game.entities = [{ ...deer, id: 'observed', x: 250, y: 250, amount: 2, maxHp: 30 }];
  game.words.O_04 = { retention: 100 };
  const scene = new Scene(),
    camera = new PerspectiveCamera(40, 1, 0.1, 90);
  camera.position.set(250, 4, 258);
  camera.lookAt(250, 1, 250);
  const geo = new PlaneGeometry(),
    mat = new MeshBasicMaterial();
  const fauna = createWildlife(scene, camera, () => 0, geo, mat);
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
    const file = url.pathname.split('/').at(-1);
    return new Response(await readFile('public/art/3d/' + file));
  };
  try {
    const animal = game.entities[0];
    const ray = new Raycaster(new Vector3(250, 8, 250), new Vector3(0, -1, 0));
    const snapshot = JSON.stringify(game);
    await fauna.update(game, animal.id);
    fauna.animate(0.016);
    assert.equal(JSON.stringify(game), snapshot, 'The renderer mutated the game');
    assert(scene.getObjectByName('Head')?.isBone, 'The final model replaced its placeholder');
    assert.equal(fauna.pick(ray, game)?.id, animal.id);
    game.time += 0.5;
    game.entities[0] = { ...animal, x: 253 };
    await fauna.update(game, animal.id);
    for (let i = 0; i < 15; i++) fauna.animate(0.05);
    assert(Math.abs(fauna.position(animal.id).x - 253) < 0.02);
    assert(
      scene.getObjectByName('Wildlife').children.some((o) => o.isInstancedMesh && o.count > 0),
    );
    ray.ray.origin.x = 253;
    game.entities[0].hp = 0;
    await fauna.update(game);
    for (let i = 0; i < 10; i++) fauna.animate(0.05);
    assert.equal(fauna.pick(ray, game)?.id, animal.id, 'Carcass remains selectable');
    game.entities[0].amount = 0;
    await fauna.update(game);
    assert.equal(fauna.position(animal.id), undefined);
    assert.equal(fauna.pick(ray, game), null);
    game.entities = [{ ...animal, id: 'birth' }];
    await fauna.update(game);
    fauna.animate(0.05);
    assert.equal(fauna.position('birth').x, 250);
    game.entities[0].x = 301;
    await fauna.update(game);
    assert.equal(fauna.position('birth'), undefined);
  } finally {
    globalThis.fetch = originalFetch;
    delete globalThis.document;
    fauna.dispose();
    geo.dispose();
    mat.dispose();
  }
  assert.equal(scene.children.length, 0);
  console.log('Visibility, selection, tracking, footprints, carcass, spawn and teardown OK');
} finally {
  await server.close();
}
