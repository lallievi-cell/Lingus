import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { GameState } from '../game/types';
import { createThreeTerrainScene } from './threeTerrainScene';

export function ThreeTerrainPreview({ state }: { state: GameState }) {
  const host = useRef<HTMLDivElement>(null);
  const initialState = useRef(state);
  const liveScene = useRef<ReturnType<typeof createThreeTerrainScene> | null>(null);
  const redraw = useRef<(() => void) | null>(null);

  useEffect(() => {
    liveScene.current?.updateUnits(state);
    redraw.current?.();
  }, [state]);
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
    const terrain = createThreeTerrainScene(initialState.current);
    liveScene.current = terrain;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    element.appendChild(renderer.domElement);
    const controls = new OrbitControls(terrain.camera, renderer.domElement);
    controls.target.set(initialState.current.home.x, 0, initialState.current.home.y);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.minDistance = 12;
    controls.maxDistance = 260;
    controls.minPolarAngle = Math.PI / 8;
    controls.maxPolarAngle = Math.PI / 2.5;
    controls.enablePan = false;
    controls.update();

    const render = () => {
      const width = Math.max(1, element.clientWidth);
      const height = Math.max(1, element.clientHeight);
      renderer.setSize(width, height);
      terrain.camera.aspect = width / height;
      terrain.camera.updateProjectionMatrix();
      renderer.render(terrain.scene, terrain.camera);
    };
    let frame = 0;
    const animate = () => {
      controls.update();
      frame = window.requestAnimationFrame(animate);
    };
    const draw = () => renderer.render(terrain.scene, terrain.camera);
    redraw.current = draw;
    controls.addEventListener('change', draw);
    animate();
    const observer = new ResizeObserver(render);
    observer.observe(element);
    const onContextLost = (event: Event) => {
      event.preventDefault();
      setUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    render();
    let mounted = true;
    void terrain.assetsReady.then(() => {
      if (mounted) render();
    });

    return () => {
      mounted = false;
      liveScene.current = null;
      redraw.current = null;
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      controls.removeEventListener('change', draw);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      terrain.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div
        ref={host}
        role="img"
        aria-label="Anteprima tecnica tridimensionale della valle"
        style={{ width: '100%', height: '100%' }}
      />
      {unavailable && <p role="status">Anteprima 3D non disponibile su questo dispositivo.</p>}
    </div>
  );
}
