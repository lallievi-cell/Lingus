import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { GameState, Target } from '../game/types';
import { getWorldSize, isWorldPointRevealed } from '../game/worldDimensions';
import type { MapOrderFeedback } from './mapOrderFeedback';
import { ACTION_NAMES } from '../game/content';
import { observablePerson } from './valleyPeople';
import { visibleUnitName, lifeStageLabel } from './unitReadability';
import { observableAnimal } from './valleyWildlife';
import { entityTargetPresentation } from './targetPresentation';
import { Users, Binoculars, Compass, Crosshair, House, Maximize2, Minus, Plus } from 'lucide-react';
import './ThreeTerrainPreview.css';
import { createThreeTerrainScene } from './threeTerrainScene';

export function ThreeTerrainPreview({
  state,
  onSelect,
  selectedTarget,
  orderFeedback,
  focusRequest,
}: {
  focusRequest?: { x: number; y: number; nonce: number };
  state: GameState;
  onSelect?: (target: Target) => void;
  selectedTarget?: Target | null;
  orderFeedback?: MapOrderFeedback | null;
}) {
  const latest = useRef({ state, onSelect });
  useEffect(() => {
    latest.current = { state, onSelect };
  }, [state, onSelect]);
  const host = useRef<HTMLDivElement>(null);
  // A new frontier changes geometry. Retain the camera when rebuilding that terrain.
  const geometryKey = state.sectors
    .filter((s) => state.tier >= 4 || s.explored)
    .map((s) => s.id)
    .join('|');
  const savedView = useRef<{ eye: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const focusPoint = useRef<((x: number, y: number) => void) | null>(null);
  const [localTarget, setLocalTarget] = useState<Target | null>(null);
  const selection = onSelect ? selectedTarget : localTarget;
  const visible = state.entities.filter((e) => observableAnimal(state, e));
  const selectedAnimal =
    selection?.type === 'entity' ? visible.find((e) => e.id === selection.id) : undefined;
  const animalInfo = selectedAnimal && entityTargetPresentation(state, selectedAnimal);
  const liveScene = useRef<ReturnType<typeof createThreeTerrainScene> | null>(null);
  const redraw = useRef<(() => void) | null>(null);
  const cameraHome = useRef<(() => void) | null>(null);
  const cameraNorth = useRef<(() => void) | null>(null);
  const cameraZoom = useRef<((distance: number) => void) | null>(null);
  const compass = useRef<HTMLSpanElement>(null);
  const followId = useRef<string | null>(null);
  const [following, setFollowing] = useState(false);
  const people = state.units.filter((u) => observablePerson(state, u));
  const person = selection?.type === 'unit' ? people.find((u) => u.id === selection.id) : undefined;
  const selectedId = person?.id ?? selectedAnimal?.id;
  const observation = person
    ? {
        label: visibleUnitName(state, person),
        stage:
          lifeStageLabel(person) +
          ' · ' +
          (person.age < 1 ? 'Riposa' : (ACTION_NAMES[person.action] ?? 'In attività')),
      }
    : animalInfo;
  const stopFollowing = () => {
    followId.current = null;
    setFollowing(false);
  };
  useEffect(() => {
    if (followId.current !== selectedId) stopFollowing();
  }, [selectedId]);
  const beginFollow = (id: string, distance: number) => {
    followId.current = id;
    setFollowing(true);
    cameraZoom.current?.(distance);
  };
  const nextPerson = () => {
    if (!people.length) return;
    const index = people.findIndex((u) => u.id === selectedId);
    const next =
      index === -1
        ? (people.find((u) => u.age >= 1 && !['sleeping', 'idle'].includes(u.action)) ??
          people.find((u) => u.age >= 1) ??
          people[0])
        : people[(index + 1) % people.length];
    (onSelect ?? setLocalTarget)({ type: 'unit', id: next.id, x: next.x, y: next.y });
    beginFollow(next.id, 5);
  };
  const nextAnimal = () => {
    if (!visible.length) return;
    const order = visible
      .slice()
      .sort((a, b) => Number(a.hp <= 0) - Number(b.hp <= 0) || a.id.localeCompare(b.id));
    const current = order.findIndex((e) => e.id === selectedId);
    const next =
      current === -1
        ? order.reduce((a, b) =>
            (a.hp > 0 && b.hp <= 0) ||
            Math.hypot(a.x - state.home.x, a.y - state.home.y) <=
              Math.hypot(b.x - state.home.x, b.y - state.home.y)
              ? a
              : b,
          )
        : order[(current + 1) % order.length];
    const target: Target = { type: 'entity', id: next.id, x: next.x, y: next.y };
    (onSelect ?? setLocalTarget)(target);
    beginFollow(next.id, next.kind === 'mammoth' ? 14 : 8);
  };

  useEffect(() => {
    liveScene.current?.updateUnits(state);
    liveScene.current?.updateSelection(selection ?? null, state);
    liveScene.current?.updateOrderFeedback(orderFeedback ?? null, state);
    redraw.current?.();
  }, [state, selection, orderFeedback]);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setUnavailable(true);
      return;
    }
    const terrain = createThreeTerrainScene(latest.current.state);
    terrain.updateUnits(latest.current.state);
    terrain.updateSelection(selection ?? null, latest.current.state);
    terrain.updateOrderFeedback(orderFeedback ?? null, latest.current.state);
    liveScene.current = terrain;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    element.appendChild(renderer.domElement);
    const controls = new OrbitControls(terrain.camera, renderer.domElement);
    controls.target.set(latest.current.state.home.x, 0, latest.current.state.home.y);
    if (savedView.current) {
      controls.target.copy(savedView.current.target);
      terrain.camera.position.copy(savedView.current.eye);
    }
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.minDistance = 4.3;
    controls.maxDistance = 260;
    controls.zoomSpeed = 0.85;
    controls.enablePan = true;
    controls.screenSpacePanning = false;
    controls.panSpeed = 1;
    controls.touches.ONE = THREE.TOUCH.PAN;
    controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
    controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
    controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
    controls.minPolarAngle = THREE.MathUtils.degToRad(20);
    controls.maxPolarAngle = THREE.MathUtils.degToRad(55);
    controls.update();
    let homeFocus: THREE.Vector3 | null = null;
    let zoomGoal: number | null = null;
    focusPoint.current = (x, y) => {
      stopFollowing();
      homeFocus = new THREE.Vector3(x, terrain.groundHeight(x, y), y);
      zoomGoal = Math.min(22, controls.getDistance());
    };
    cameraHome.current = () => {
      followId.current = null;
      setFollowing(false);
      const home = latest.current.state.home;
      homeFocus = new THREE.Vector3(home.x, 0, home.y);
      zoomGoal = 48;
    };
    cameraNorth.current = () => {
      const offset = terrain.camera.position.clone().sub(controls.target);
      terrain.camera.position
        .copy(controls.target)
        .add(new THREE.Vector3(0, offset.y, Math.hypot(offset.x, offset.z)));
      controls.update();
      redraw.current?.();
    };
    cameraZoom.current = (distance) => {
      if (followId.current) homeFocus = null;
      zoomGoal = THREE.MathUtils.clamp(distance, controls.minDistance, controls.maxDistance);
    };
    const stopFocus = () => {
      homeFocus = null;
      zoomGoal = null;
    };
    controls.addEventListener('start', stopFocus);

    // Opt-in until the extra render targets are validated on mobile.
    let composer: EffectComposer | null = null;
    let ao: SSAOPass | null = null;
    let output: OutputPass | null = null;
    if (new URLSearchParams(window.location.search).get('ao') === '1') {
      try {
        composer = new EffectComposer(renderer);
        composer.setPixelRatio(1);
        composer.addPass(new RenderPass(terrain.scene, terrain.camera));
        ao = new SSAOPass(terrain.scene, terrain.camera, 1, 1, 16);
        ao.kernelRadius = 5;
        ao.minDistance = 0.005;
        ao.maxDistance = 0.08;
        composer.addPass(ao);
        output = new OutputPass();
        composer.addPass(output);
      } catch {
        ao?.dispose();
        output?.dispose();
        composer?.dispose();
        composer = null;
      }
    }
    const diagnostics = new URLSearchParams(window.location.search).get('stats') === '1';
    const stats = document.createElement('div');
    stats.style.cssText =
      'position:absolute;right:8px;top:8px;z-index:5;pointer-events:none;background:rgba(12,24,20,.86);color:#e5efdc;padding:8px 10px;border-radius:6px;font:11px/1.5 monospace;white-space:pre';
    if (diagnostics) element.appendChild(stats);
    let sampleStart = performance.now();
    let frameCount = 0;
    let renderCount = 0;
    let renderMs = 0;
    let lastCalls = 0;
    let lastTriangles = 0;
    let dirty = true;
    const drawScene = () => {
      dirty = false;
      const start = performance.now();
      if (diagnostics) {
        renderer.info.autoReset = false;
        renderer.info.reset();
      }
      if (composer) composer.render();
      else renderer.render(terrain.scene, terrain.camera);
      if (diagnostics) {
        renderCount++;
        renderMs += performance.now() - start;
        lastCalls = renderer.info.render.calls;
        lastTriangles = renderer.info.render.triangles;
      }
    };
    const render = () => {
      const width = Math.max(1, element.clientWidth);
      const height = Math.max(1, element.clientHeight);
      renderer.setSize(width, height);
      terrain.camera.aspect = width / height;
      terrain.camera.updateProjectionMatrix();
      composer?.setSize(width, height);
      drawScene();
    };
    let frame = 0;
    let previousFrame = performance.now();
    let cameraFrame = previousFrame;
    const animate = () => {
      const now = performance.now();
      if (diagnostics) {
        frameCount++;
        const elapsed = now - sampleStart;
        if (elapsed >= 1000) {
          const fps = (frameCount * 1000) / elapsed;
          stats.textContent = [
            'LINGUS · RENDER STATS',
            'RAF: ' + fps.toFixed(1) + ' fps · ' + (elapsed / frameCount).toFixed(1) + ' ms',
            'Draws/s: ' + ((renderCount * 1000) / elapsed).toFixed(1),
            'CPU submit: ' + (renderMs / Math.max(1, renderCount)).toFixed(1) + ' ms',
            'Calls: ' + lastCalls.toLocaleString(),
            'Triangles: ' + lastTriangles.toLocaleString(),
            'Canvas: ' + renderer.domElement.width + ' × ' + renderer.domElement.height,
            'SSAO: ' + (composer ? 'ON' : 'OFF'),
          ].join('\n');
          sampleStart = now;
          frameCount = 0;
          renderCount = 0;
          renderMs = 0;
        }
      }
      const elapsed = Math.min(0.1, (now - previousFrame) / 1000);
      previousFrame = now;
      const dt = Math.min(0.1, Math.max(0, (now - cameraFrame) / 1000));
      cameraFrame = now;
      controls.dampingFactor = 1 - Math.exp(-8 * dt);
      let focusing = false;
      if (homeFocus) {
        const delta = homeFocus.clone().sub(controls.target);
        if (delta.length() < 0.15) {
          homeFocus = null;
        } else {
          delta.multiplyScalar(1 - Math.exp(-6 * dt));
          focusing = true;
        }
        controls.target.add(delta);
        terrain.camera.position.add(delta);
      }
      let followChanged = false;
      if (followId.current) {
        const target =
          terrain.personPosition(followId.current) ?? terrain.animalPosition(followId.current);
        if (target) {
          const blend = 1 - Math.exp(-8 * dt);
          const dx = (target.x - controls.target.x) * blend;
          const dz = (target.z - controls.target.z) * blend;
          controls.target.x += dx;
          controls.target.z += dz;
          terrain.camera.position.x += dx;
          terrain.camera.position.z += dz;
          followChanged = Math.abs(dx) + Math.abs(dz) > 0.0001;
        } else {
          followId.current = null;
          setFollowing(false);
        }
      }
      let zoomChanged = false;
      if (zoomGoal !== null) {
        const offset = terrain.camera.position.clone().sub(controls.target);
        const distance = offset.length();
        const next = THREE.MathUtils.lerp(distance, zoomGoal, 1 - Math.exp(-7 * dt));
        if (distance > 0)
          terrain.camera.position.copy(controls.target).add(offset.multiplyScalar(next / distance));
        zoomChanged = true;
        if (Math.abs(next - zoomGoal) < 0.03) zoomGoal = null;
      }
      const cameraChanged = controls.update();
      if (compass.current)
        compass.current.style.transform = 'rotate(' + -controls.getAzimuthalAngle() + 'rad)';
      const size = getWorldSize(latest.current.state);
      const x = THREE.MathUtils.clamp(controls.target.x, 0, size);
      const z = THREE.MathUtils.clamp(controls.target.z, 0, size);
      const clamped = x !== controls.target.x || z !== controls.target.z;
      terrain.camera.position.x += x - controls.target.x;
      terrain.camera.position.z += z - controls.target.z;
      controls.target.x = x;
      controls.target.z = z;
      // Keep both focus and eye above the actual relief, even at close zoom.
      const tracked =
        followId.current &&
        terrain.animalPosition(followId.current) &&
        latest.current.state.entities.find((e) => e.id === followId.current);
      const watchedPerson =
        followId.current &&
        terrain.personPosition(followId.current) &&
        latest.current.state.units.find((u) => u.id === followId.current);
      const lift = watchedPerson
        ? watchedPerson.action === 'sleeping' || watchedPerson.age < 1
          ? 0.25
          : watchedPerson.age < 4
            ? 0.62
            : 0.9
        : tracked && tracked.hp > 0
          ? tracked.kind === 'mammoth'
            ? 1.65
            : tracked.kind === 'deer'
              ? 1
              : 0.65
          : 0;
      const targetFloor = terrain.groundHeight(x, z) + lift;
      const targetLift = targetFloor - controls.target.y;
      const verticalStep = targetLift * (1 - Math.exp(-10 * dt));
      controls.target.y += verticalStep;
      terrain.camera.position.y += verticalStep;
      const eyeFloor =
        terrain.groundHeight(terrain.camera.position.x, terrain.camera.position.z) + 2.2;
      const eyeLift = Math.max(0, eyeFloor - terrain.camera.position.y);
      terrain.camera.position.y += eyeLift;
      terrain.camera.lookAt(controls.target);

      const changed = terrain.animateUnits(elapsed);
      if (
        dirty ||
        changed ||
        cameraChanged ||
        clamped ||
        focusing ||
        followChanged ||
        zoomChanged ||
        Math.abs(verticalStep) > 0.001 ||
        eyeLift > 0
      )
        drawScene();
      frame = window.requestAnimationFrame(animate);
    };
    // Coalesce React simulation updates into the next animation frame.
    redraw.current = () => {
      dirty = true;
    };
    animate();
    const observer = new ResizeObserver(render);
    observer.observe(element);
    const onContextLost = (event: Event) => {
      event.preventDefault();
      setUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    let down: { x: number; y: number; id: number } | null = null;
    const pointers = new Set<number>();
    const pointerDown = (event: PointerEvent) => {
      pointers.add(event.pointerId);
      down =
        pointers.size === 1 ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null;
    };
    const pointerMove = (event: PointerEvent) => {
      if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 7) {
        down = null;
        if (followId.current) {
          followId.current = null;
          setFollowing(false);
        }
      }
    };
    const pointerUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      const start = down;
      down = null;
      if (
        event.button !== 0 ||
        !start ||
        start.id !== event.pointerId ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7
      )
        return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2(
          ((event.clientX - rect.left) / rect.width) * 2 - 1,
          -((event.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        terrain.camera,
      );
      const picked = terrain.pick(ray, latest.current.state);
      if (picked) (latest.current.onSelect ?? setLocalTarget)(picked);
    };
    const cancel = () => {
      down = null;
      pointers.clear();
    };
    renderer.domElement.addEventListener('pointerdown', pointerDown);
    renderer.domElement.addEventListener('pointerup', pointerUp);
    renderer.domElement.addEventListener('pointermove', pointerMove);
    renderer.domElement.addEventListener('pointercancel', cancel);
    render();
    let mounted = true;
    void terrain.assetsReady.then(() => {
      if (mounted) render();
    });

    return () => {
      savedView.current = { eye: terrain.camera.position.clone(), target: controls.target.clone() };
      focusPoint.current = null;
      mounted = false;
      liveScene.current = null;
      redraw.current = null;
      cameraHome.current = null;
      cameraNorth.current = null;
      cameraZoom.current = null;
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      controls.removeEventListener('start', stopFocus);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', pointerDown);
      renderer.domElement.removeEventListener('pointerup', pointerUp);
      renderer.domElement.removeEventListener('pointermove', pointerMove);
      renderer.domElement.removeEventListener('pointercancel', cancel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      ao?.dispose();
      output?.dispose();
      composer?.dispose();
      terrain.dispose();
      renderer.dispose();
      stats.remove();
      renderer.domElement.remove();
    };
  }, [geometryKey]);

  useEffect(() => {
    if (focusRequest && isWorldPointRevealed(latest.current.state, focusRequest.x, focusRequest.y))
      focusPoint.current?.(focusRequest.x, focusRequest.y);
  }, [focusRequest]);
  const followLabel = selectedAnimal ? 'animale' : 'abitante';

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div
        ref={host}
        role="img"
        aria-label="Valle in 3D"
        style={{ width: '100%', height: '100%' }}
      />
      {!unavailable && (
        <div className="valley-tools">
          {observation && (
            <div className="valley-observation">
              <strong>{observation.label}</strong>
              <span>
                {following && !person ? 'In osservazione · ' : ''}
                {observation.stage}
              </span>
            </div>
          )}
          <div className="valley-views">
            <button
              type="button"
              disabled={!people.length}
              onClick={nextPerson}
              title="Inquadra il prossimo abitante"
            >
              <Users size={17} /> Abitanti
            </button>
            <button
              type="button"
              disabled={!visible.length}
              onClick={nextAnimal}
              title="Inquadra il prossimo animale scoperto"
            >
              <Binoculars size={17} /> Fauna
            </button>
            {selectedId && (
              <button
                type="button"
                aria-pressed={following}
                aria-label={(following ? 'Smetti di seguire ' : 'Segui ') + followLabel}
                onClick={() =>
                  following
                    ? stopFollowing()
                    : beginFollow(
                        selectedId,
                        person ? 5 : selectedAnimal?.kind === 'mammoth' ? 14 : 9,
                      )
                }
              >
                <Crosshair size={19} />
              </button>
            )}
          </div>
          <div className="valley-nav">
            <button
              type="button"
              aria-label="Vicino"
              title="Vicino"
              onClick={() => cameraZoom.current?.(9)}
            >
              <Plus size={18} />
            </button>
            <button
              type="button"
              aria-label="Villaggio"
              title="Scala villaggio"
              onClick={() => cameraZoom.current?.(48)}
            >
              <Minus size={18} />
            </button>
            <button
              type="button"
              aria-label="Territorio"
              title="Territorio"
              onClick={() => cameraZoom.current?.(210)}
            >
              <Maximize2 size={16} />
            </button>
            <button
              type="button"
              aria-label="Orienta la mappa a nord"
              onClick={() => cameraNorth.current?.()}
            >
              <span ref={compass}>
                <Compass size={18} />
              </span>
            </button>
            <button
              type="button"
              aria-label="Torna al villaggio"
              onClick={() => cameraHome.current?.()}
            >
              <House size={18} />
            </button>
          </div>
        </div>
      )}
      {unavailable && (
        <p role="status" style={{ position: 'absolute', inset: '45% 10%', color: '#24372d' }}>
          Vista 3D non disponibile. Torna alla mappa 2D.
        </p>
      )}
    </div>
  );
}
