import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const models = [
  ['Uomo adulto', 'person-prototype.glb'],
  ['Donna adulta', 'person-female.glb'],
  ['Bambino', 'person-child.glb'],
  ['Uomo anziano', 'person-elder.glb'],
  ['Donna anziana', 'person-elder-female.glb'],
  ['Rig scheletrico — sperimentale', 'person-rig-study.glb'],
] as const;

export default function CharacterStudio() {
  const host = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(0);
  const [action, setAction] = useState('idle');
  const [status, setStatus] = useState('Caricamento…');
  const [triangles, setTriangles] = useState(0);
  const actionRef = useRef(action);
  useEffect(() => { actionRef.current = action; }, [action]);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
    catch { setStatus('WebGL non disponibile'); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    element.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x26352f);
    scene.add(new THREE.HemisphereLight(0xffeed9, 0x667d86, 2));
    const key = new THREE.DirectionalLight(0xffe1b5, 3);
    key.position.set(3, 5, 4); key.castShadow = true; scene.add(key);
    const rim = new THREE.DirectionalLight(0xb6d5ff, 1.5);
    rim.position.set(-3, 3, -4); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(5, 64), new THREE.MeshStandardMaterial({ color: 0x48564b, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 40);
    camera.position.set(2.6, 1.7, 4.1);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.95, 0); controls.enableDamping = true; controls.enablePan = false;
    controls.minDistance = 1.2; controls.maxDistance = 7; controls.update();
    let disposed = false;
    let model: THREE.Group | null = null;
    let skeletonHelper: THREE.SkeletonHelper | null = null;
    const axe = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.014,.019,.46,8), new THREE.MeshStandardMaterial({color:0x785331}));
    shaft.position.y = .18; axe.add(shaft);
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(.075,0), new THREE.MeshStandardMaterial({color:0x777b75,roughness:1}));
    stone.scale.set(1.5,.7,.45); stone.position.set(.045,.39,0); axe.add(stone);
    axe.visible = false; scene.add(axe);
    const cargo = new THREE.Group();
    const wood = new THREE.CylinderGeometry(.045,.055,.48,7);
    const bark = new THREE.MeshStandardMaterial({color:0x795536,roughness:1});
    for(let i=0;i<5;i++){
      const log = new THREE.Mesh(wood,bark);
      log.rotation.z=Math.PI/2;
      log.position.set(0,Math.floor(i/3)*.085,(i%3-1)*.09);
      cargo.add(log);
    }
    cargo.visible=false; scene.add(cargo);
    const cargo = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({color:0x765637,roughness:1});
    for(let i=0;i<3;i++){
      const log = new THREE.Mesh(new THREE.CylinderGeometry(.045,.055,.48,8),wood);
      log.rotation.z=Math.PI/2; log.position.set(0,i===2?.07:0,(i-1)*.075); cargo.add(log);
    }
    cargo.visible=false; scene.add(cargo);
    const restRotations = new Map<string, THREE.Quaternion>();
    const release = (root: THREE.Object3D) => root.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(m => m.dispose());
      }
    });
    setStatus('Caricamento…');
    new GLTFLoader().loadAsync(new URL('art/3d/' + models[selected][1] + '?v=e5593ee', document.baseURI).href).then(gltf => {
      if (disposed) { release(gltf.scene); return; }
      model = gltf.scene;
      let count = 0;
      model.traverse(obj => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          count += (obj.geometry.index?.count ?? obj.geometry.getAttribute('position').count) / 3;
        }
      });
      model.traverse(obj => { if (obj instanceof THREE.Bone) restRotations.set(obj.name, obj.quaternion.clone()); });
      scene.add(model);
      if (selected === 5 && restRotations.size) {
        skeletonHelper = new THREE.SkeletonHelper(model);
        skeletonHelper.visible = new URLSearchParams(location.search).get('bones') === '1';
        scene.add(skeletonHelper);
      }
      setTriangles(Math.round(count)); setStatus('');
    }).catch(() => { if (!disposed) setStatus('Asset non disponibile'); });
    const resize = () => {
      const w = Math.max(1, element.clientWidth), h = Math.max(1, element.clientHeight);
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize); observer.observe(element); resize();
    let frame = 0;
    const animate = (now: number) => {
      const t = now / 1000;
      if (model) for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
        const swing = actionRef.current === 'walk' ? Math.sin(t * 9) * sign : 0;
        const work = actionRef.current === 'work' ? Math.sin(t * 5 + sign) : 0;
        for (const [joint, angle] of [['Hip', swing * .32], ['Knee', Math.max(0, -swing) * .4], ['Shoulder', -swing * .24 + work * .35], ['Elbow', actionRef.current === 'work' ? -.55 + work * .2 : -.05]] as const) {
          const pivot = model.getObjectByName(joint + '_' + side);
          if (pivot) {
            const rest = restRotations.get(pivot.name);
            if (rest) pivot.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), angle));
            else pivot.rotation.x = angle;
          }
        }
      }
      axe.visible = false; cargo.visible = false;
      cargo.visible = false;
      if (model && selected === 5) {
        const walking = actionRef.current === 'walk' || actionRef.current === 'carry';
        const working = actionRef.current === 'work';
        const pose = (name: string, x: number, y: number, z: number) => {
          const bone = model?.getObjectByName(name);
          const rest = restRotations.get(name);
          if (bone && rest) bone.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)));
        };
        const chopping = actionRef.current === 'chop';
        const idle = !walking && !working && !chopping && actionRef.current !== 'mine' && actionRef.current !== 'gather' && actionRef.current !== 'build' && actionRef.current !== 'sow' && actionRef.current !== 'till';
        const breath = Math.sin(t * 2.1);
        const glance = Math.sin(t * 0.47) * 0.12;
        const shift = Math.sin(t * 0.73);
        const phase = t * 9;
        model.position.y = walking ? 0.018 * (1 - Math.cos(phase * 2)) : 0;
        pose('Pelvis', walking ? 0.035 * Math.cos(phase * 2) : 0, walking ? 0.065 * Math.sin(phase) : 0, walking ? 0.045 * Math.cos(phase) : 0);
        pose('Spine', working ? 0.14 + Math.sin(t*5)*0.045 : 0.012*Math.sin(t*2), 0, walking ? -0.035*Math.cos(phase) : 0);
        pose('Chest', 0.018*Math.sin(t*2), walking ? -0.085*Math.sin(phase) : 0, 0);
        pose('Head', working ? 0.09 : idle ? 0.025 * Math.sin(t * 0.61) : 0, idle ? glance : 0.025*Math.sin(t*0.8), idle ? 0.025 * shift : 0);
        if (idle) {
          pose('Pelvis', 0, 0.025 * shift, 0.025 * shift);
          pose('Spine', 0.015 * breath, 0, -0.018 * shift);
          pose('Chest', 0.025 * breath, 0.018 * shift, 0);
        }
        for (const [side, sign] of [['L',1],['R',-1]] as const) {
          const swing = Math.sin(phase)*sign;
          const cycle = ((phase / (Math.PI * 2) + (side === 'L' ? 0 : 0.5)) % 1 + 1) % 1;
          const swingPhase = Math.max(0, (cycle - 0.60) / 0.40);
          const lift = cycle > 0.60 ? Math.sin(Math.PI * swingPhase) : 0;
          const hip = cycle < 0.60 ? THREE.MathUtils.lerp(-0.30, 0.30, cycle / 0.60) : THREE.MathUtils.lerp(0.30, -0.30, swingPhase);
          pose('Hip_'+side, walking ? hip : 0,0,0);
          pose('Knee_'+side, walking ? 0.10 + lift * 0.65 : 0,0,0);
          pose('Foot_'+side, walking ? -0.13*swing - lift * 0.16 : 0,0,0);
          pose('Hand_'+side, working ? 0.08*Math.sin(t*5+sign) : idle ? 0.025*Math.sin(t*1.3+sign) : 0,0,0);
          if (idle) {
            pose('Shoulder_'+side, 0.025*breath + 0.035*Math.sin(t*0.9+sign),0,sign*0.025);
            pose('Elbow_'+side, 0.10 + 0.045*Math.sin(t*0.8+sign),0,0);
          }
        }
      }
      if (model && selected === 5 && actionRef.current === 'chop') {
        const cycle = (t % 1.65) / 1.65;
        const strike = cycle < .58 ? THREE.MathUtils.smoothstep(cycle,0,.58) : 1-THREE.MathUtils.smoothstep(cycle,.58,.82);
        const set = (name:string,x:number,y:number,z:number) => {
          const bone = model?.getObjectByName(name), rest = restRotations.get(name);
          if (bone && rest) bone.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)));
        };
        set('Shoulder_R',-0.45-1.55*strike,0,.18);
        set('Elbow_R',.35+.65*strike,0,0);
        set('Shoulder_L',-.35-.4*strike,0,-.18);
        set('Spine',.22*(1-strike),.12*strike,0);
        set('Knee_L',.15*(1-strike),0,0);
        set('Knee_R',.15*(1-strike),0,0);
        model.updateMatrixWorld(true);
        const hand = model.getObjectByName('Hand_R');
        if (hand) { hand.getWorldPosition(axe.position); hand.getWorldQuaternion(axe.quaternion); axe.visible = true; }
      }
      if (model && selected === 5 && actionRef.current === 'mine') {
        const cycle = (t % 1.9) / 1.9;
        const raise = cycle < .62 ? THREE.MathUtils.smoothstep(cycle,0,.62) : 1-THREE.MathUtils.smoothstep(cycle,.62,.78);
        const set = (name:string,x:number,y:number,z:number) => {
          const bone = model?.getObjectByName(name), rest = restRotations.get(name);
          if (bone && rest) bone.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)));
        };
        set('Shoulder_R',-.65-1.35*raise,0,.15);
        set('Elbow_R',.45+.55*raise,0,0);
        set('Shoulder_L',-.6-1.1*raise,0,-.15);
        set('Elbow_L',.65+.3*raise,0,0);
        set('Spine',.38*(1-raise),0,0);
        set('Pelvis',.08*(1-raise),0,0);
        set('Knee_L',.24*(1-raise),0,0);
        set('Knee_R',.24*(1-raise),0,0);
        model.updateMatrixWorld(true);
        const hand = model.getObjectByName('Hand_R');
        if (hand) { hand.getWorldPosition(axe.position); hand.getWorldQuaternion(axe.quaternion); axe.visible = true; }
      }
      if (model && selected === 5 && actionRef.current === 'gather') {
        const cycle = (t % 3.2) / 3.2;
        const crouch = THREE.MathUtils.smoothstep(cycle,0,.28) * (1-THREE.MathUtils.smoothstep(cycle,.65,.95));
        const reach = crouch * (.8+.2*Math.sin(t*8));
        const set = (name:string,x:number,y:number,z:number) => {
          const bone = model?.getObjectByName(name), rest = restRotations.get(name);
          if (bone && rest) bone.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)));
        };
        set('Hip_L',-.65*crouch,0,0); set('Hip_R',-.65*crouch,0,0);
        set('Knee_L',1.15*crouch,0,0); set('Knee_R',1.15*crouch,0,0);
        set('Foot_L',-.5*crouch,0,0); set('Foot_R',-.5*crouch,0,0);
        set('Spine',.35*crouch,0,0); set('Head',.18*crouch,0,0);
        set('Shoulder_R',-.7*reach,0,.08); set('Elbow_R',.15+.35*(1-crouch),0,0);
        set('Shoulder_L',-.4*crouch,0,-.1); set('Elbow_L',.45*crouch,0,0);
        model.position.y = -.19*crouch;
      }
      if (model && selected === 5 && actionRef.current === 'build') {
        const cycle = (t % 5.4) / 5.4;
        const place = THREE.MathUtils.smoothstep(cycle,0,.14)*(1-THREE.MathUtils.smoothstep(cycle,.23,.35));
        const hammer = THREE.MathUtils.smoothstep(cycle,.35,.43)*(1-THREE.MathUtils.smoothstep(cycle,.78,.88));
        const hit = hammer*(.5+.5*Math.cos(t*12));
        const set = (name:string,x:number,y:number,z:number) => {
          const bone = model?.getObjectByName(name), rest = restRotations.get(name);
          if (bone && rest) bone.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)));
        };
        set('Hip_L',-.25*place,0,0); set('Hip_R',-.25*place,0,0);
        set('Knee_L',.45*place,0,0); set('Knee_R',.45*place,0,0);
        set('Spine',.28*place+.12*hammer,0,0);
        set('Head',.12*place+.08*hammer,0,0);
        set('Shoulder_L',-.65*place-.55*hammer,0,-.12);
        set('Elbow_L',.55*place+.65*hammer,0,0);
        set('Shoulder_R',-.65*place-.45*hammer-.65*hit,0,.12);
        set('Elbow_R',.55*place+.35*hammer+.6*hit,0,0);
        model.position.y = -.07*place;
      }
      if (model && selected === 5 && actionRef.current === 'carry') {
        const set = (name:string,x:number,y:number,z:number) => {
          const bone = model?.getObjectByName(name), rest = restRotations.get(name);
          if (bone && rest) bone.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)));
        };
        set('Shoulder_L',-.45,0,-.12); set('Shoulder_R',-.45,0,.12);
        set('Elbow_L',1.05,0,0); set('Elbow_R',1.05,0,0);
        set('Spine',.08,0,0);
        model.updateMatrixWorld(true);
        const left=model.getObjectByName('Hand_L'), right=model.getObjectByName('Hand_R');
        if(left && right){
          const l=left.getWorldPosition(new THREE.Vector3()), r=right.getWorldPosition(new THREE.Vector3());
          cargo.position.copy(l).add(r).multiplyScalar(.5);
          cargo.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),r.sub(l).normalize());
          cargo.visible=true;
        }
      }
      if (model && selected === 5 && actionRef.current === 'carry') {
        const set = (name:string,x:number,y:number,z:number) => {
          const bone = model?.getObjectByName(name), rest = restRotations.get(name);
          if (bone && rest) bone.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)));
        };
        set('Spine',.10,0,0);
        set('Shoulder_L',-.48,0,-.12); set('Shoulder_R',-.48,0,.12);
        set('Elbow_L',.95,0,0); set('Elbow_R',.95,0,0);
        model.updateMatrixWorld(true);
        const left=model.getObjectByName('Hand_L'), right=model.getObjectByName('Hand_R');
        if(left && right){
          const l=left.getWorldPosition(new THREE.Vector3()), r=right.getWorldPosition(new THREE.Vector3());
          cargo.position.copy(l).add(r).multiplyScalar(.5);
          cargo.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),r.sub(l).normalize());
          cargo.visible=true;
        }
      }
      if (model && selected === 5 && ['sow','till'].includes(actionRef.current)) {
        const sow = actionRef.current === 'sow';
        const cycle = (t % (sow ? 3.6 : 2.2)) / (sow ? 3.6 : 2.2);
        const bend = THREE.MathUtils.smoothstep(cycle,0,.25)*(1-THREE.MathUtils.smoothstep(cycle,.72,1));
        const gesture = Math.sin(cycle*Math.PI*2);
        const set = (name:string,x:number,y:number,z:number) => {
          const bone = model?.getObjectByName(name), rest = restRotations.get(name);
          if (bone && rest) bone.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)));
        };
        set('Hip_L',-.35*bend,0,0); set('Hip_R',-.35*bend,0,0);
        set('Knee_L',.65*bend,0,0); set('Knee_R',.65*bend,0,0);
        set('Foot_L',-.25*bend,0,0); set('Foot_R',-.25*bend,0,0);
        set('Spine',.36*bend,0,sow?.08*bend:0);
        set('Head',.15*bend,0,0);
        set('Shoulder_R',-.65*bend-(sow?.25:.55)*gesture,0,.12);
        set('Elbow_R',.35+.35*(1-bend),0,0);
        set('Shoulder_L',sow?-.25:-.65*bend-.55*gesture,0,-.12);
        set('Elbow_L',sow?.8:.45,0,0);
        model.position.y=-.11*bend;
      }
      if (model && selected === 5 && actionRef.current === 'sow') {
        const cycle = (t % 4.8) / 4.8;
        const bend = THREE.MathUtils.smoothstep(cycle,0,.22)*(1-THREE.MathUtils.smoothstep(cycle,.76,1));
        const scatter = THREE.MathUtils.smoothstep(cycle,.25,.40)*(1-THREE.MathUtils.smoothstep(cycle,.58,.75));
        const set = (name:string,x:number,y:number,z:number) => {
          const bone = model?.getObjectByName(name), rest = restRotations.get(name);
          if (bone && rest) bone.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)));
        };
        set('Hip_L',-.32*bend,0,0); set('Hip_R',-.32*bend,0,0);
        set('Knee_L',.62*bend,0,0); set('Knee_R',.62*bend,0,0);
        set('Foot_L',-.3*bend,0,0); set('Foot_R',-.3*bend,0,0);
        set('Spine',.28*bend,.12*scatter,0);
        set('Head',.16*bend,0,0);
        set('Shoulder_L',-.35*bend,0,-.12); set('Elbow_L',.85*bend,0,0);
        set('Shoulder_R',-.6*bend-.35*scatter,0,.12+.5*scatter);
        set('Elbow_R',.65*bend-.5*scatter,0,0);
        set('Hand_R',0,.3*scatter,.2*scatter);
        model.position.y=-.09*bend;
      }
      controls.update(); renderer.render(scene, camera); frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => { disposed = true; cancelAnimationFrame(frame); observer.disconnect(); controls.dispose(); skeletonHelper?.dispose(); release(scene); renderer.dispose(); renderer.domElement.remove(); };
  }, [selected]);
  return <main style={{height:'100dvh',display:'flex',flexDirection:'column',background:'#17241e',color:'#eee7d8',padding:12,boxSizing:'border-box'}}>
    <header style={{display:'flex',gap:12,alignItems:'center',flexWrap:'wrap'}}>
      <strong>LINGUS · Character Studio</strong>
      <select aria-label="Personaggio" value={selected} onChange={e=>setSelected(Number(e.target.value))}>{models.map(([name],i)=><option key={name} value={i}>{name}</option>)}</select>
      <select aria-label="Animazione" value={action} onChange={e=>setAction(e.target.value)}><option value="idle">Riposo</option><option value="walk">Camminata</option><option value="work">Lavoro</option><option value="chop">Taglio legna (rig)</option><option value="mine">Estrazione pietra (rig)</option><option value="gather">Raccolta vegetali (rig)</option><option value="build">Costruzione (rig)</option><option value="carry">Trasporto legna (rig)</option><option value="sow">Semina (rig)</option><option value="sow">Semina (rig)</option><option value="till">Preparazione terreno (rig)</option><option value="carry">Trasporto legna (rig)</option></select>
      <span>{status || triangles.toLocaleString() + ' triangoli'}</span>
    </header>
    <div ref={host} style={{flex:1,minHeight:0,overflow:'hidden',touchAction:'none'}}/>
  </main>;
}
