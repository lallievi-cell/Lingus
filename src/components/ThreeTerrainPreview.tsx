import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { GameState, Target } from '../game/types';
import { getWorldSize } from '../game/worldDimensions';
import type { MapOrderFeedback } from './mapOrderFeedback';
import { createThreeTerrainScene } from './threeTerrainScene';

export function ThreeTerrainPreview({ state, onSelect, selectedTarget, orderFeedback }: { state: GameState; onSelect?: (target: Target) => void; selectedTarget?: Target | null; orderFeedback?: MapOrderFeedback | null }) {
  const latest = useRef({ state, onSelect });
  useEffect(() => { latest.current = { state, onSelect }; }, [state, onSelect]);
  const host = useRef<HTMLDivElement>(null);
  const initialState = useRef(state);
  const liveScene = useRef<ReturnType<typeof createThreeTerrainScene> | null>(null);
  const redraw = useRef<(() => void) | null>(null);
  const cameraHome = useRef<(() => void) | null>(null);
  const cameraNorth = useRef<(() => void) | null>(null);
  const cameraZoom = useRef<((distance:number)=>void) | null>(null);
  const compass = useRef<HTMLSpanElement>(null);
  const followId = useRef<string | null>(null);
  const [following,setFollowing] = useState(false);
  const selectedUnitId = selectedTarget?.type === 'unit' ? selectedTarget.id : null;
  useEffect(()=>{followId.current=null;setFollowing(false);},[selectedUnitId]);

  useEffect(() => {
    liveScene.current?.updateUnits(state);
    liveScene.current?.updateSelection(selectedTarget ?? null, state);
    liveScene.current?.updateOrderFeedback(orderFeedback ?? null, state);
    redraw.current?.();
  }, [state, selectedTarget, orderFeedback]);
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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    element.appendChild(renderer.domElement);
    const controls = new OrbitControls(terrain.camera, renderer.domElement);
    controls.target.set(initialState.current.home.x, 0, initialState.current.home.y);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.minDistance = 6;
    controls.maxDistance = 260;
    controls.zoomSpeed = .85;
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
    cameraHome.current=()=>{
      followId.current=null;setFollowing(false);
      const home=latest.current.state.home;
      homeFocus=new THREE.Vector3(home.x,0,home.y);
      zoomGoal=48;
    };
    cameraNorth.current=()=>{
      const offset=terrain.camera.position.clone().sub(controls.target);
      terrain.camera.position.copy(controls.target).add(new THREE.Vector3(0,offset.y,Math.hypot(offset.x,offset.z)));
      controls.update();redraw.current?.();
    };
    cameraZoom.current=(distance)=>{zoomGoal=THREE.MathUtils.clamp(distance,controls.minDistance,controls.maxDistance);};
    const stopFocus=()=>{homeFocus=null;zoomGoal=null;};
    controls.addEventListener('start',stopFocus);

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
    stats.style.cssText = 'position:absolute;right:8px;top:8px;z-index:5;pointer-events:none;background:rgba(12,24,20,.86);color:#e5efdc;padding:8px 10px;border-radius:6px;font:11px/1.5 monospace;white-space:pre';
    if (diagnostics) element.appendChild(stats);
    let sampleStart = performance.now();
    let frameCount = 0;
    let renderCount = 0;
    let renderMs = 0;
    let lastCalls = 0;
    let lastTriangles = 0;
    const drawScene = () => {
      const start = performance.now();
      if (diagnostics) { renderer.info.autoReset = false; renderer.info.reset(); }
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
          const fps = frameCount * 1000 / elapsed;
          stats.textContent = [
            'LINGUS · RENDER STATS',
            'RAF: ' + fps.toFixed(1) + ' fps · ' + (elapsed / frameCount).toFixed(1) + ' ms',
            'Draws/s: ' + (renderCount * 1000 / elapsed).toFixed(1),
            'CPU submit: ' + (renderMs / Math.max(1, renderCount)).toFixed(1) + ' ms',
            'Calls: ' + lastCalls.toLocaleString(),
            'Triangles: ' + lastTriangles.toLocaleString(),
            'Canvas: ' + renderer.domElement.width + ' × ' + renderer.domElement.height,
            'SSAO: ' + (composer ? 'ON' : 'OFF'),
          ].join('\n');
          sampleStart = now; frameCount = 0; renderCount = 0; renderMs = 0;
        }
      }
      const changed = terrain.animateUnits((now - previousFrame) / 1000);
      previousFrame = now;
      const dt = Math.min(.05, Math.max(0, (now - cameraFrame) / 1000));
      cameraFrame = now;
      controls.dampingFactor = 1 - Math.exp(-8 * dt);
      let focusing=false;
      if(homeFocus){
        const delta=homeFocus.clone().sub(controls.target);
        if(delta.length()<.15){homeFocus=null;}
        else{delta.multiplyScalar(1-Math.exp(-6*dt));focusing=true;}
        controls.target.add(delta);terrain.camera.position.add(delta);
      }
      let followChanged=false;
      if(followId.current){
        const unit=latest.current.state.units.find(u=>u.id===followId.current && u.hp>0);
        if(unit){
          const blend=1-Math.exp(-5*dt);
          const dx=(unit.x-controls.target.x)*blend;
          const dz=(unit.y-controls.target.z)*blend;
          controls.target.x+=dx;controls.target.z+=dz;
          terrain.camera.position.x+=dx;terrain.camera.position.z+=dz;
          followChanged=Math.abs(dx)+Math.abs(dz)>.0001;
        }else{followId.current=null;setFollowing(false);}
      }
      let zoomChanged=false;
      if(zoomGoal!==null){
        const offset=terrain.camera.position.clone().sub(controls.target);
        const distance=offset.length();
        const next=THREE.MathUtils.lerp(distance,zoomGoal,1-Math.exp(-7*dt));
        if(distance>0)terrain.camera.position.copy(controls.target).add(offset.multiplyScalar(next/distance));
        zoomChanged=true;
        if(Math.abs(next-zoomGoal)<.03)zoomGoal=null;
      }
      const cameraChanged = controls.update();
      if(compass.current)compass.current.style.transform='rotate('+(-controls.getAzimuthalAngle())+'rad)';
      const size = getWorldSize(latest.current.state);
      const x = THREE.MathUtils.clamp(controls.target.x,0,size);
      const z = THREE.MathUtils.clamp(controls.target.z,0,size);
      const clamped = x !== controls.target.x || z !== controls.target.z;
      terrain.camera.position.x += x-controls.target.x;
      terrain.camera.position.z += z-controls.target.z;
      controls.target.x=x; controls.target.z=z;
      // Keep both focus and eye above the actual relief, even at close zoom.
      const targetFloor=terrain.groundHeight(x,z);
      const targetLift=targetFloor-controls.target.y;
      const verticalStep=targetLift*(1-Math.exp(-10*dt));
      controls.target.y+=verticalStep;
      terrain.camera.position.y+=verticalStep;
      const eyeFloor=terrain.groundHeight(terrain.camera.position.x,terrain.camera.position.z)+2.2;
      const eyeLift=Math.max(0,eyeFloor-terrain.camera.position.y);
      terrain.camera.position.y+=eyeLift;
      terrain.camera.lookAt(controls.target);

      if (changed || cameraChanged || clamped || focusing || followChanged || zoomChanged || Math.abs(verticalStep)>.001 || eyeLift>0) drawScene();
      frame = window.requestAnimationFrame(animate);
    };
    const draw = drawScene;
    redraw.current = draw;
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
      down = pointers.size === 1 ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null;
    };
    const pointerMove = (event:PointerEvent) => {
      if(down && Math.hypot(event.clientX-down.x,event.clientY-down.y)>7){
        down=null;
        if(followId.current){followId.current=null;setFollowing(false);}
      }
    };
    const pointerUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      const start = down;
      down = null;
      if (event.button !== 0 || !start || start.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      ), terrain.camera);
      const picked = terrain.pick(ray, latest.current.state);
      if (picked) latest.current.onSelect?.(picked);
    };
    const cancel = () => { down = null; pointers.clear(); };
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
      mounted = false;
      liveScene.current = null;
      redraw.current = null;
      cameraHome.current = null; cameraNorth.current = null; cameraZoom.current=null;
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      controls.removeEventListener('start',stopFocus);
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
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div
        ref={host}
        role="img"
        aria-label="Anteprima tecnica tridimensionale della valle"
        style={{ width: '100%', height: '100%' }}
      />
      {!unavailable && <div style={{position:'absolute',left:12,bottom:66,display:'flex',gap:4,zIndex:4,background:'#24372d',border:'1px solid #b6aa90',borderRadius:10,padding:3}}>
        {([{label:'Vicino',distance:9},{label:'Villaggio',distance:48},{label:'Territorio',distance:210}]).map(p=><button key={p.label} type="button" onClick={()=>cameraZoom.current?.(p.distance)} style={{minHeight:40,padding:'0 9px',border:0,borderRadius:6,background:'transparent',color:'#eee7d8',fontSize:12}}>{p.label}</button>)}
      </div>}
      {!unavailable && <div style={{position:'absolute',right:12,bottom:12,display:'flex',gap:8,zIndex:4}}>
        {selectedUnitId && <button type="button" aria-pressed={following} aria-label={following?'Smetti di seguire abitante':'Segui abitante'} onClick={()=>{followId.current=following?null:selectedUnitId;setFollowing(!following);}} style={{width:46,height:46,border:'1px solid #b6aa90',borderRadius:12,background:following?'#b89a61':'#24372d',color:following?'#24372d':'#eee7d8',display:'grid',placeItems:'center'}}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/></svg>
        </button>}
        <button type="button" aria-label="Orienta la mappa a nord" title="Orienta a nord" onClick={()=>cameraNorth.current?.()} style={{width:46,height:46,border:'1px solid #b6aa90',borderRadius:12,background:'#24372d',color:'#eee7d8',display:'grid',placeItems:'center',boxShadow:'0 2px 8px #0005'}}>
          <span ref={compass} aria-hidden="true" style={{display:'block',fontSize:20,lineHeight:1}}>▲<span style={{display:'block',fontSize:10}}>N</span></span>
        </button>
        <button type="button" aria-label="Torna al villaggio" title="Torna al villaggio" onClick={()=>cameraHome.current?.()} style={{width:46,height:46,border:'1px solid #b6aa90',borderRadius:12,background:'#24372d',color:'#eee7d8',display:'grid',placeItems:'center',boxShadow:'0 2px 8px #0005'}}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 11 12 3l9 8M6 10v11h12V10M10 21v-7h4v7"/></svg>
        </button>
      </div>}
      {unavailable && <p role="status">Anteprima 3D non disponibile su questo dispositivo.</p>}
    </div>
  );
}
