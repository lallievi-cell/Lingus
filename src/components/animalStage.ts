import * as THREE from 'three';
import { createModelStage } from './modelStage';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { animalUrl, bindAnimal, disposeAnimal, species, type Species } from './animalMotion';

export const variants = [
  { name: 'Standard', scale: 1, width: 1, tint: 0xffffff },
  { name: 'Snello', scale: 0.93, width: 0.91, tint: 0xd8d5c8 },
  { name: 'Robusto', scale: 1.07, width: 1.1, tint: 0xe8c9a7 },
];
export const gaits = ['Riposo', 'Passo', 'Corsa'] as const;
export type StageOptions = {
  selected: Species;
  compare: boolean;
  variant: number;
  gait: number;
  paused: boolean;
  slow: boolean;
  bones: boolean;
};
export type StageStats = { height: number; triangles: number; joints: number };

export function createAnimalStage(
  el: HTMLDivElement,
  initial: StageOptions,
  report: (stats: StageStats | null, error?: boolean) => void,
) {
  const { camera, renderer, scene, controls, sun, plinth } = createModelStage(el);
  const loader = new GLTFLoader();
  let disposed = false,
    frame = 0,
    options = initial,
    revision = 0,
    dirty = true;
  function prepare(model: THREE.Group, kind: Species) {
    const pose = bindAnimal(model, kind);
    const coats = new Map<THREE.MeshStandardMaterial, THREE.Color>();
    let triangles = 0,
      joints = 0;
    model.traverse((o) => {
      if (o instanceof THREE.Bone) joints++;
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (
          m instanceof THREE.MeshStandardMaterial &&
          /coat|wool|ruff|saddle|underside/i.test(m.name)
        )
          coats.set(m, m.color.clone());
      }
    });
    const bounds = new THREE.Box3().setFromObject(model, true);
    const helper = new THREE.SkeletonHelper(model);
    helper.renderOrder = 20;
    const mat = helper.material as THREE.LineBasicMaterial;
    mat.vertexColors = false;
    mat.color.setHex(0xffdf7a);
    mat.depthTest = false;
    mat.depthWrite = false;
    mat.toneMapped = false;
    const anchor = new THREE.Group();
    anchor.add(model);
    scene.add(anchor, helper);
    anchor.visible = helper.visible = false;
    return { kind, model, pose, coats, joints, triangles, bounds, anchor, helper, cycle: 0 };
  }
  type Entry = ReturnType<typeof prepare>;
  const cache = new Map<Species, Promise<Entry>>(),
    ready = new Set<Entry>();
  let shown: Entry[] = [],
    aspect = 1;
  function request(kind: Species) {
    const cached = cache.get(kind);
    if (cached) return cached;
    const pending = loader
      .loadAsync(animalUrl(kind))
      .then(({ scene: model }) => {
        try {
          if (disposed) throw new Error('Unmounted');
          const entry = prepare(model, kind);
          ready.add(entry);
          return entry;
        } catch (error) {
          disposeAnimal(model);
          throw error;
        }
      })
      .catch((error) => {
        cache.delete(kind);
        throw error;
      });
    cache.set(kind, pending);
    return pending;
  }
  function arrange() {
    if (!shown.length) return;
    const v = variants[options.variant],
      compact = options.compare && aspect < 1.05;
    const area = new THREE.Box3();
    let triangles = 0,
      joints = 0;
    for (const a of shown) {
      const { model, kind, anchor, bounds } = a;
      const color = new THREE.Color(v.tint);
      a.coats.forEach((base, m) => m.color.copy(base).multiply(color));
      model.scale.set(v.scale * v.width, v.scale, v.scale);
      const center = bounds.getCenter(new THREE.Vector3());
      model.position.set(
        -center.x * v.width * v.scale,
        -bounds.min.y * v.scale,
        -center.z * v.scale,
      );
      anchor.visible = true;
      anchor.rotation.y = options.compare ? -0.86 : -0.98;
      const index = shown.indexOf(a);
      const [x, z] = compact
        ? { deer: [-2.12, -1.48], wolf: [-1.8, 1.85], alpha: [1.36, 1.85], mammoth: [1.14, -1.48] }[
            kind
          ]
        : options.compare
          ? [
              [-5.0, 0],
              [-2.45, 0],
              [0.15, 0],
              [4.0, 0],
            ][index]
          : [0, 0];
      anchor.position.set(x * v.scale, 0, z * v.scale);
      anchor.updateMatrixWorld(true);
      area.union(bounds.clone().applyMatrix4(model.matrixWorld));
      triangles += a.triangles;
      joints += a.joints;
    }
    const size = area.getSize(new THREE.Vector3()),
      center = area.getCenter(new THREE.Vector3());
    const theta = compact ? 0.56 : options.compare ? 0.245 : 0.21;
    const width = size.x,
      height = size.y * Math.cos(theta) + size.z * Math.sin(theta);
    const span = Math.max(width / aspect, height) * (options.compare ? 1.09 : 1.12);
    camera.left = (-span * aspect) / 2;
    camera.right = -camera.left;
    camera.top = span / 2;
    camera.bottom = -camera.top;
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    camera.position
      .copy(center)
      .add(new THREE.Vector3(0, Math.sin(theta) * 24, Math.cos(theta) * 24));
    controls.update();
    const radius = options.compare
      ? (compact ? 5.65 : 7.65) * v.scale
      : Math.max(size.x, size.z) * 0.635;
    plinth.scale.set(radius, 1, radius);
    const range = options.compare ? 10 : Math.max(2.3, radius * 1.4);
    Object.assign(sun.shadow.camera, { left: -range, right: range, top: range, bottom: -range });
    sun.shadow.camera.updateProjectionMatrix();
    dirty = true;
    report({ height: size.y, joints, triangles });
  }
  const show = async () => {
    const current = ++revision;
    report(null);
    for (const a of shown) a.anchor.visible = a.helper.visible = false;
    shown = [];
    try {
      const list = await Promise.all(
        (options.compare ? (Object.keys(species) as Species[]) : [options.selected]).map(request),
      );
      if (disposed || revision !== current) return;
      shown = list;
      arrange();
    } catch {
      if (!disposed && revision === current) report(null, true);
    }
  };
  const resize = () => {
    const w = Math.max(1, el.clientWidth),
      h = Math.max(1, el.clientHeight);
    renderer.setSize(w, h);
    aspect = w / h;
    arrange();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(el);
  resize();
  void show();
  let time = 0,
    last = performance.now(),
    move = initial.gait === 0 ? 0 : 1,
    run = initial.gait === 2 ? 1 : 0;

  const animate = (now: number) => {
    const dt = options.paused
      ? 0
      : Math.max(0, Math.min(0.08, (now - last) / 1000)) * (options.slow ? 0.32 : 1);
    last = now;
    time += dt;
    const blend = 1 - Math.exp(-7 * dt);
    move = THREE.MathUtils.lerp(move, options.gait > 0 ? 1 : 0, blend);
    run = THREE.MathUtils.lerp(run, options.gait === 2 ? 1 : 0, blend);
    if (controls.update() || dt > 0 || dirty) {
      shown.forEach((a, i) => {
        a.helper.visible = options.bones;
        a.cycle = (a.cycle + dt * species[a.kind].cadence * move * (1 + run * 0.98)) % 1;
        a.pose(time + i * 1.87, a.cycle, move, run, run);
      });
      renderer.render(scene, camera);
      dirty = false;
    }
    frame = requestAnimationFrame(animate);
  };
  controls.addEventListener('change', () => {
    dirty = true;
  });
  frame = requestAnimationFrame(animate);
  return {
    change(next: StageOptions) {
      const prev = options;
      options = next;
      dirty = true;
      if (next.selected !== prev.selected || next.compare !== prev.compare) void show();
      else if (next.variant !== prev.variant) arrange();
    },
    reset: arrange,
    retry: show,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      for (const a of ready) {
        a.helper.dispose();
        disposeAnimal(a.model);
      }
      ready.clear();
      cache.clear();
      disposeAnimal(plinth);
      sun.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
